import { makeMessagesSocket } from './messages-send.js'
import { decodeTelegramMessage, isServiceMessage } from '../Utils/decode-wa-message.js'
import { tgRemoteJid } from '../WABinary/jid-utils.js'
import { decodeCallback } from '../Utils/messages.js'

// makeMessagesRecvSocket — sama kayak Baileys src/Socket/messages-recv.ts.
// Update Telegram diterjemahkan jadi event BaileysEventMap
// WhiskeySockets/Baileys, nama + bentuk payload-nya sama:
// connection.update, creds.update, chats.upsert, contacts.upsert,
// messages.upsert, messages.update, messages.reaction,
// groups.upsert, groups.update, group-participants.update,
// chats.delete. Pesan di messages.upsert itu WAMessage mentah.
export const makeMessagesRecvSocket = config => {
	// Thread asal pesan: message_thread_id, atau kalau itu kosong
	// tapi pesannya di dalam topic, id pesan forum_topic_created
	// yang di-reply (id itu = thread id-nya, mis. 217).
	const threadOf = msg =>
		msg?.message_thread_id ||
		(msg?.is_topic_message && msg.reply_to_message?.forum_topic_created ? msg.reply_to_message.message_id : undefined)
	const attach = bot => {
		const handle = msg => {
			if (!msg?.chat) return
			// Topic forum: thread dicatat internal socket (bukan di
			// WAMessage), supaya balasan masuk topic yang sama.
			// Pesan service tidak jadi thread terakhir (topic baru
			// dibuat tidak boleh membajak balasan topic lain).
			sock.rememberThread(msg.chat.id, msg.message_id, threadOf(msg), !isServiceMessage(msg))
			if (isServiceMessage(msg)) {
				const id = tgRemoteJid(msg.chat)
				if (msg.new_chat_members?.length) {
					sock.ev.emit('group-participants.update', {
						id,
						author: `${msg.from?.id ?? msg.chat.id}@telegram`,
						participants: msg.new_chat_members.map(u => `${u.id}@telegram`),
						action: 'add'
					})
				}
				if (msg.left_chat_member) {
					sock.ev.emit('group-participants.update', {
						id,
						author: `${msg.from?.id ?? msg.chat.id}@telegram`,
						participants: [`${msg.left_chat_member.id}@telegram`],
						action: 'remove'
					})
				}
				if (msg.new_chat_title) sock.ev.emit('groups.update', [{ id, subject: msg.new_chat_title }])
				return
			}
			const m = decodeTelegramMessage(msg)
			sock.ev.emit('messages.upsert', { messages: [m], type: 'notify' })
			if (m.key.remoteJid.endsWith('@g.us')) {
				sock.groupsSeen.set(m.key.remoteJid, { id: m.key.remoteJid, subject: msg.chat.title || '', participants: sock.groupsSeen.get(m.key.remoteJid)?.participants || [] })
			}
			sock.ev.emit('chats.upsert', [{
				id: m.key.remoteJid,
				name: msg.chat.title || m.pushName || '',
				conversationTimestamp: m.messageTimestamp,
				unreadCount: 0
			}])
			const contactId = m.key.participant || m.key.remoteJid
			sock.ev.emit('contacts.upsert', [{ id: contactId, name: m.pushName, notify: m.pushName }])
		}
		bot.on('message', ctx => handle(ctx.message))
		bot.on('channel_post', ctx => handle(ctx.channelPost || ctx.message))
		bot.on('edited_channel_post', ctx => {
			const raw = ctx.editedChannelPost || ctx.message
			if (raw?.chat) sock.rememberThread(raw.chat.id, raw.message_id, threadOf(raw))
			const m = decodeTelegramMessage(raw)
			sock.ev.emit('messages.update', [{ key: m.key, update: { message: m.message, messageTimestamp: m.messageTimestamp } }])
		})
		bot.on('chat_member', ctx => {
			const u = ctx.chatMember || ctx.update?.chat_member
			if (!u?.chat) return
			const status = u.new_chat_member?.status
			const action = status === 'left' || status === 'kicked' ? 'remove' : status === 'administrator' ? 'promote' : status === 'member' ? 'add' : null
			if (!action) return
			sock.ev.emit('group-participants.update', {
				id: tgRemoteJid(u.chat),
				author: `${u.from?.id ?? u.chat.id}@telegram`,
				participants: [`${u.new_chat_member.user.id}@telegram`],
				action
			})
		})
		bot.on('chat_join_request', ctx => {
			const u = ctx.chatJoinRequest || ctx.update?.chat_join_request
			if (!u?.chat) return
			const id = tgRemoteJid(u.chat)
			const participant = `${u.from.id}@telegram`
			sock.joinRequests.set(`${id}:${participant}`, { id, participant, user: u.from })
			sock.ev.emit('group.join-request', { id, author: participant, participants: [participant], action: 'request' })
		})
		bot.on('poll_answer', ctx => {
			const a = ctx.pollAnswer || ctx.update?.poll_answer
			if (!a) return
			sock.ev.emit('messages.update', [{
				key: { remoteJid: `${a.user?.id ?? a.voter_chat?.id}@telegram`, fromMe: false, id: String(a.poll_id || '') },
				update: { pollUpdates: [{ pollUpdateMessageKey: { id: String(a.poll_id || '') }, vote: { selectedOptions: a.option_ids || [] }, senderTimestampMs: Date.now() }] }
			}])
		})
		bot.on('poll', ctx => {
			const poll = ctx.poll || ctx.update?.poll
			if (!poll) return
			sock.ev.emit('messages.update', [{
				key: { remoteJid: '', fromMe: false, id: String(poll.id || '') },
				update: { pollUpdates: [{ vote: { selectedOptions: (poll.options || []).map(o => o.voter_count) }, senderTimestampMs: Date.now() }] }
			}])
		})
		bot.on('message_reaction_count', ctx => {
			const r = ctx.messageReactionCount || ctx.update?.message_reaction_count
			if (!r) return
			const key = { remoteJid: tgRemoteJid(r.chat), fromMe: false, id: String(r.message_id) }
			sock.ev.emit('messages.reaction', (r.reactions || []).map(x => ({ key, reaction: { text: x.type?.emoji || '', key, senderTimestampMs: Date.now() } })))
		})
		bot.on('edited_message', ctx => {
			const raw = ctx.editedMessage || ctx.message
			if (raw?.chat) sock.rememberThread(raw.chat.id, raw.message_id, threadOf(raw))
			const m = decodeTelegramMessage(raw)
			sock.ev.emit('messages.update', [{ key: m.key, update: { message: m.message, messageTimestamp: m.messageTimestamp } }])
		})
		bot.on('callback_query', async ctx => {
			const cb = ctx.callbackQuery
			const msg = cb?.message
			if (!msg || !cb?.id) {
				await ctx.answerCbQuery().catch(() => {})
				return
			}
			// Jangan jawab kosong duluan: handler boleh jawab pop-up
			// lewat conn.answerCallbackQuery(callbackQueryId, teks,
			// { show_alert: true }). Kalau tidak dijawab 3 detik,
			// socket menjawab kosong sendiri (spinner berhenti).
			sock.registerCallbackQuery(cb.id, (text, extra) => ctx.answerCbQuery(text, extra))
			sock.rememberThread(msg.chat.id, msg.message_id, threadOf(msg))
			// Tombol ditekan = buttonsResponseMessage, sama kayak WhatsApp.
			const data = decodeCallback(cb.data || '')
			const isGroup = ['group', 'supergroup'].includes(msg.chat.type)
			const m = {
				key: {
					remoteJid: tgRemoteJid(msg.chat),
					fromMe: false,
					id: String(msg.message_id || ''),
					...(isGroup ? { participant: `${cb.from?.id}@telegram` } : {})
				},
				messageTimestamp: Math.floor(Date.now() / 1000),
				pushName: [cb.from?.first_name, cb.from?.last_name].filter(Boolean).join(' ') || cb.from?.username || '',
				broadcast: false,
				message: {
					buttonsResponseMessage: {
						selectedButtonId: data,
						selectedDisplayText: data,
						// Ekstra buat pop-up: id callback Telegram,
						// dijawab conn.answerCallbackQuery(id, ...).
						callbackQueryId: String(cb.id),
						type: 1,
						contextInfo: {
							stanzaId: String(msg.message_id || ''),
							participant: `${msg.from?.id ?? msg.chat.id}@telegram`,
							remoteJid: tgRemoteJid(msg.chat),
							quotedMessage: decodeTelegramMessage(msg).message
						}
					}
				}
			}
			sock.ev.emit('messages.upsert', { messages: [m], type: 'notify' })
		})
		bot.on('message_reaction', ctx => {
			const r = ctx.messageReaction || ctx.update?.message_reaction
			if (!r) return
			const key = { remoteJid: tgRemoteJid(r.chat), fromMe: false, id: String(r.message_id) }
			sock.ev.emit('messages.reaction', [{
				key,
				reaction: { text: r.new_reaction?.[0]?.emoji || '', key, senderTimestampMs: Date.now() }
			}])
		})
		bot.on('my_chat_member', ctx => {
			const u = ctx.myChatMember || ctx.update?.my_chat_member
			if (!u?.chat) return
			const status = u.new_chat_member?.status
			if (status === 'member' || status === 'administrator') {
				sock.ev.emit('groups.upsert', [{ id: tgRemoteJid(u.chat), subject: u.chat.title || '', participants: [] }])
			} else if (status === 'left' || status === 'kicked') {
				sock.ev.emit('chats.delete', [tgRemoteJid(u.chat)])
			}
		})
	}
	const sock = makeMessagesSocket(config, attach)
	return sock
}

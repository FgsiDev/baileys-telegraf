import { makeMessagesSocket } from './messages-send.js'
import { serializeTelegramMessage, isServiceMessage } from '../Utils/decode-wa-message.js'
import { tgRemoteJid } from '../WABinary/jid-utils.js'
import { decodeCallback } from '../Utils/messages.js'

// makeMessagesRecvSocket — sama kayak Baileys src/Socket/messages-recv.ts:
// pesan masuk di-emit ke conn.ev dengan nama event yang sama.
// Config cuma token + allowedUpdates: tidak ada slash-command
// registration, platformText, owner, atau prefix di sini. Pesan
// (termasuk /start dan tombol callback) diteruskan apa adanya,
// handler/simple.js yang mutusin.
export const makeMessagesRecvSocket = config => {
	const attach = bot => {
		const handle = async (msg, type = 'notify') => {
			if (!msg?.chat) return
			if (msg.forum_topic_created?.name) sock.topicNames.set(`${msg.chat.id}:${msg.message_thread_id}`, msg.forum_topic_created.name)
			if (isServiceMessage(msg)) {
				if (msg.new_chat_members?.length) {
					sock.ev.emit('group.join-request', { id: tgRemoteJid(msg.chat), participants: msg.new_chat_members.map(u => `${u.id}@telegram`) })
				}
				return
			}
			const m = serializeTelegramMessage(msg, {
				downloadFile: sock.downloadFile,
				reply: (chat, content, opts) => sock.sendMessage(chat, typeof content === 'string' ? { text: content } : content, opts)
			})
			m.topicName = sock.topicNames.get(`${msg.chat.id}:${msg.message_thread_id}`) || ''
			sock.ev.emit('messages.upsert', { messages: [m], type })
			sock.ev.emit('chats.upsert', [{ id: m.chat, name: m.chatTitle }])
			if (m.sender) sock.ev.emit('contacts.upsert', [{ id: m.sender, name: m.pushName }])
		}
		bot.on('message', ctx => handle(ctx.message))
		bot.on('edited_message', ctx => {
			const m = serializeTelegramMessage(ctx.editedMessage || ctx.message, { downloadFile: sock.downloadFile })
			sock.ev.emit('messages.update', [{ key: m.key, update: { message: m.message } }])
		})
		bot.on('callback_query', async ctx => {
			const data = decodeCallback(ctx.callbackQuery?.data || '')
			if (data.startsWith('section:')) {
				await ctx.answerCbQuery(data.replace('section:', ''), { show_alert: true }).catch(() => {})
				return
			}
			await ctx.answerCbQuery().catch(() => {})
			const msg = ctx.callbackQuery?.message
			if (!msg) return
			// Callback diteruskan apa adanya, tanpa ditambah prefix.
			await handle({ ...msg, message_id: msg.message_id, from: ctx.callbackQuery.from, text: data })
		})
		bot.on('message_reaction', ctx => {
			const r = ctx.messageReaction || ctx.update?.message_reaction
			if (!r) return
			sock.ev.emit('messages.reaction', [{
				key: { remoteJid: tgRemoteJid(r.chat), id: String(r.message_id), participant: `${r.user?.id}@telegram`, platform: 'telegram' },
				reaction: { text: r.new_reaction?.[0]?.emoji || '', key: { remoteJid: tgRemoteJid(r.chat), id: String(r.message_id) } }
			}])
		})
		bot.on('my_chat_member', async ctx => {
			const u = ctx.myChatMember || ctx.update?.my_chat_member
			if (u?.new_chat_member?.status === 'member' || u?.new_chat_member?.status === 'administrator') {
				sock.ev.emit('groups.upsert', [{ id: tgRemoteJid(u.chat), subject: u.chat.title || '' }])
			}
		})
	}
	const sock = makeMessagesSocket(config, attach)
	return sock
}

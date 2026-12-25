import { makeMessagesSocket } from './messages-send.js'
import { serializeTelegramMessage, isServiceMessage } from '../Utils/decode-wa-message.js'
import { tgRemoteJid } from '../WABinary/jid-utils.js'
import { decodeCallback } from '../Utils/messages.js'

// makeMessagesRecvSocket — sama kayak Baileys src/Socket/messages-recv.ts:
// pesan masuk di-emit ke conn.ev dengan nama event yang sama.
export const makeMessagesRecvSocket = config => {
	const sock = makeMessagesSocket(config)
	const collectCommands = () => {
		const member = [{ command: 'start', description: 'Mulai' }, { command: 'platform', description: 'Platform aktif' }, { command: 'menu', description: 'Menu' }]
		const owner = []
		const seen = new Set(member.map(c => c.command))
		const push = (list, cmd) => {
			const name = String(cmd || '').toLowerCase().replace(/[^a-z0-9_]/g, '')
			if (name && !seen.has(name)) {
				seen.add(name)
				list.push({ command: name.slice(0, 32), description: name.slice(0, 256) })
			}
		}
		for (const c of config.commands || []) push(c.owner ? owner : member, c.command || c)
		for (const p of config.plugins || []) {
			const cmds = Array.isArray(p.command) ? p.command : [p.command]
			for (const cmd of cmds) push(p.settings?.owner ? owner : member, cmd)
		}
		return { member, owner }
	}
	const setCommands = async (telegram, list, scope) => {
		for (const size of [100, 99, 90, 75, 50, 25]) {
			try {
				await telegram.setMyCommands(list.slice(0, size), scope ? { scope } : undefined)
				return Math.min(list.length, size)
			} catch (e) {
				if (!String(e.message || e).includes('BOT_COMMANDS_TOO_MUCH')) throw e
			}
		}
		return 0
	}
	const registerSlashCommands = async () => {
		if (!sock.telegram || !(config.commands?.length || config.plugins?.length)) return
		const { member, owner } = collectCommands()
		const n = await setCommands(sock.telegram, member).catch(() => 0)
		let o = 0
		for (const id of config.ownerIds || []) {
			o = await setCommands(sock.telegram, [...owner, ...member], { type: 'chat', chat_id: Number(id) }).catch(() => 0)
		}
		config.logger?.info?.(`Telegram slash command terdaftar: ${n} buat member, ${o} di chat owner.`)
	}
	const platformReply = async (chatId, threadId) => {
		const text = config.platformText
		if (!text) return false
		await sock.telegram.sendMessage(chatId, text, {
			...(threadId ? { message_thread_id: threadId } : {}),
			reply_markup: { inline_keyboard: [[{ text: 'Platform aktif', callback_data: 'platform:info' }]] }
		})
		return true
	}

	const attach = bot => {
		const handle = async (msg, type = 'notify') => {
			if (!msg?.chat) return
			if (msg.forum_topic_created?.name) sock.topicNames.set(`${msg.chat.id}:${msg.message_thread_id}`, msg.forum_topic_created.name)
			if (isServiceMessage(msg)) {
				if (msg.new_chat_members?.length) {
					sock.ev.emit('group.join-request', { id: tgRemoteJid(msg.chat), participants: msg.new_chat_members.map(u => `${u.id}@telegram`) })
					await platformReply(msg.chat.id, msg.message_thread_id).catch(() => {})
				}
				return
			}
			const m = serializeTelegramMessage(msg, {
				config,
				downloadFile: sock.downloadFile,
				reply: (chat, content, opts) => sock.sendMessage(chat, typeof content === 'string' ? { text: content } : content, opts)
			})
			m.topicName = sock.topicNames.get(`${msg.chat.id}:${msg.message_thread_id}`) || ''
			if (config.platformText && ['/start', '/platform'].includes(m.body.split('@')[0].trim())) {
				if (await platformReply(msg.chat.id, msg.message_thread_id).catch(() => false)) return
			}
			sock.ev.emit('messages.upsert', { messages: [m], type })
			sock.ev.emit('chats.upsert', [{ id: m.chat, name: m.chatTitle }])
			if (m.sender) sock.ev.emit('contacts.upsert', [{ id: m.sender, name: m.pushName }])
		}
		bot.on('message', ctx => handle(ctx.message))
		bot.on('edited_message', ctx => {
			const m = serializeTelegramMessage(ctx.editedMessage || ctx.message, { config, downloadFile: sock.downloadFile })
			sock.ev.emit('messages.update', [{ key: m.key, update: { message: m.message } }])
		})
		bot.on('callback_query', async ctx => {
			const data = decodeCallback(ctx.callbackQuery?.data || '')
			if (data === 'platform:info' || data.startsWith('section:')) {
				await ctx.answerCbQuery(config.platformText || data.replace('section:', ''), { show_alert: true }).catch(() => {})
				return
			}
			await ctx.answerCbQuery().catch(() => {})
			const msg = ctx.callbackQuery?.message
			if (!msg) return
			await handle({ ...msg, message_id: msg.message_id, from: ctx.callbackQuery.from, text: data.startsWith('/') || data.startsWith('.') ? data : `.${data}` })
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
				await platformReply(u.chat.id).catch(() => {})
			}
		})
	}
	config.onBot = (bot, s) => {
		attach(bot)
		setTimeout(registerSlashCommands, 500).unref?.()
	}
	return Object.assign(sock, { registerSlashCommands, collectSlashCommands: collectCommands })
}

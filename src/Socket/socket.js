import { makeEventBuffer } from '../Utils/event-buffer.js'
import { unsupported } from '../Utils/generics.js'
import { parseTgChat } from '../WABinary/jid-utils.js'

// makeSocket — layer paling bawah, sama kayak Baileys src/Socket/socket.ts.
// Isinya: ev, user, connection, launch/stop, presence, profile, query.
export const makeSocket = (config, onBot) => {
	const ev = makeEventBuffer()
	let bot = null
	let me = null
	let launched = false
	const threads = new Map() // message_id -> message_thread_id (internal, tidak masuk WAMessage)

	const telegram = () => {
		if (!bot?.telegram) throw new Error('Telegram belum launch: panggil conn.launch() dulu / isi token')
		return bot.telegram
	}

	const launch = async () => {
		if (launched) return bot
		if (!bot) {
			if (!config.token) throw new Error('token kosong: new TelegrafAdapter({ token })')
			const { Telegraf } = await import('telegraf')
			bot = new Telegraf(config.token)
		}
		if (onBot) onBot(bot, sock)
		me = await telegram().getMe().catch(() => null)
		if (me) {
			sock.user = { id: `${me.id}@telegram`, name: me.first_name, username: me.username }
			ev.emit('creds.update', { me: sock.user })
		}
		ev.emit('connection.update', { connection: 'connecting' })
		// Telegraf launch() baru resolve pas bot stop, jadi jangan di-await penuh.
		const p = bot.launch({ allowedUpdates: config.allowedUpdates })
		if (p?.catch) p.catch(e => ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: e } }))
		launched = true
		ev.emit('connection.update', { connection: 'open' })
		return bot
	}
	const end = async () => {
		try {
			bot?.stop?.('end')
		} catch {}
		launched = false
		ev.emit('connection.update', { connection: 'close' })
	}

	const sock = {
		ev,
		user: null,
		authState: { creds: { me: null }, keys: { get: async () => ({}), set: async () => {} } },
		get bot() {
			return bot
		},
		get telegram() {
			return bot?.telegram
		},
		launch,
		end,
		logout: end,
		threads,
		generateMessageTag: () => String(Date.now()),
		sendPresenceUpdate: async (type, chat) => {
			const action = { composing: 'typing', recording: 'record_voice', available: 'typing', unavailable: 'typing', paused: 'typing' }[type] || 'typing'
			return telegram().sendChatAction(parseTgChat(chat).chatId, action)
		},
		presenceSubscribe: async () => {},
		readMessages: async () => {},
		profilePictureUrl: async jid => {
			const id = parseTgChat(jid).chatId
			const photos = await telegram().getUserProfilePhotos(id, 0, 1).catch(() => null)
			const fileId = photos?.photos?.[0]?.at(-1)?.file_id
			if (!fileId) return undefined
			const link = await telegram().getFileLink(fileId)
			return String(link)
		},
		updateProfileName: async name => telegram().setMyName(name),
		updateProfileStatus: async status => telegram().setMyShortDescription(String(status).slice(0, 120)),
		updateProfilePicture: unsupported('updateProfilePicture'),
		removeProfilePicture: unsupported('removeProfilePicture'),
		fetchStatus: async jid => {
			const chat = await telegram().getChat(parseTgChat(jid).chatId).catch(() => null)
			return chat ? { status: chat.bio || chat.description || '', setAt: new Date() } : undefined
		},
		onWhatsApp: async (...ids) => {
			const out = []
			for (const id of ids.flat()) {
				const chatId = parseTgChat(id).chatId
				const chat = await telegram().getChat(chatId).catch(() => null)
				out.push({ jid: `${chatId}@telegram`, exists: !!chat })
			}
			return out
		},
		updateBlockStatus: unsupported('updateBlockStatus'),
		fetchBlocklist: async () => [],
		getUSyncDevices: async () => [],
		query: unsupported('query'),
		sendNode: unsupported('sendNode'),
		requestPairingCode: unsupported('requestPairingCode'),
		waUploadToServer: unsupported('waUploadToServer')
	}
	return sock
}

import { makeEventBuffer } from '../Utils/event-buffer.js'
import { unsupported } from '../Utils/generics.js'
import { parseTgChat, threadExtra } from '../WABinary/jid-utils.js'

// makeSocket — layer paling bawah, sama kayak Baileys src/Socket/socket.ts.
// Isinya: ev, user, connection, launch/stop, presence, profile, query.
export const makeSocket = config => {
	const ev = makeEventBuffer()
	const logger = config.logger || console
	let bot = config.bot || null
	let me = null
	let launched = false
	const topicNames = new Map()

	const telegram = () => {
		if (!bot?.telegram) throw new Error('Telegram belum launch: panggil conn.launch() dulu / isi token')
		return bot.telegram
	}
	const downloadFile = async fileId => {
		const link = await telegram().getFileLink(fileId)
		const res = await fetch(link)
		return Buffer.from(await res.arrayBuffer())
	}

	const launch = async () => {
		if (launched) return bot
		if (!bot) {
			const Telegraf = config.Telegraf || (await import('telegraf')).Telegraf
			if (!config.token) throw new Error('token kosong: isi config.token / telegraf({ token })')
			bot = new Telegraf(config.token)
		}
		if (config.onBot) config.onBot(bot, sock)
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
		logger.info?.(`Telegram connected: @${me?.username || 'bot'}`)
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
		platform: 'telegram',
		get bot() {
			return bot
		},
		get telegram() {
			return bot?.telegram
		},
		launch,
		end,
		logout: end,
		downloadFile,
		topicNames,
		generateMessageTag: () => String(Date.now()),
		sendPresenceUpdate: async (type, chat) => {
			const action = { composing: 'typing', recording: 'record_voice', available: 'typing', unavailable: 'typing', paused: 'typing' }[type] || 'typing'
			return telegram().sendChatAction(parseTgChat(chat).chatId, action, threadExtra(chat))
		},
		presenceSubscribe: async () => {},
		readMessages: async () => {},
		profilePictureUrl: async jid => {
			const id = String(jid).split('@')[0].replace('tg:', '')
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
			const chat = await telegram().getChat(String(jid).split('@')[0].replace('tg:', '')).catch(() => null)
			return chat ? { status: chat.bio || chat.description || '', setAt: new Date() } : undefined
		},
		onWhatsApp: async (...ids) => {
			const out = []
			for (const id of ids.flat()) {
				const chatId = String(id).split('@')[0].replace('tg:', '')
				const chat = await telegram().getChat(chatId).catch(() => null)
				out.push({ jid: `${chatId}@telegram`, exists: !!chat })
			}
			return out
		},
		onTelegram: async (...ids) => sock.onWhatsApp(...ids),
		updateBlockStatus: unsupported('updateBlockStatus'),
		fetchBlocklist: async () => [],
		getUSyncDevices: async () => [],
		query: unsupported('query'),
		sendNode: unsupported('sendNode'),
		requestPairingCode: unsupported('requestPairingCode'),
		waUploadToServer: unsupported('waUploadToServer'),
		signalRepository: null,
		ws: { isOpen: true, close: end }
	}
	sock.onWhatsApp = sock.onWhatsApp
	return sock
}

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
	const threads = new Map() // '<chat_id>:<message_id>' (+ message_id lama) -> message_thread_id (internal, tidak masuk WAMessage)
	const lastThreads = new Map() // chat_id -> message_thread_id terakhir yang aktif di grup itu
	// Catat thread asal pesan. Balasan { quoted } harus masuk topic
	// yang sama; kirim tanpa quoted (plugin conn.sendMessage(m.chat)
	// polos, edit fallback, presence) ikut thread terakhir grup itu,
	// bukan nyasar ke General/topic lain.
	const rememberThread = (chat, messageId, thread, sticky = true) => {
		if (!thread) return
		const chatId = parseTgChat(chat).chatId
		if (messageId) {
			threads.set(`${chatId}:${messageId}`, thread)
			threads.set(String(messageId), thread)
		}
		if (sticky) lastThreads.set(String(chatId), thread)
	}
	const threadFor = (chat, options = {}) => {
		const chatId = parseTgChat(chat).chatId
		const quoted = options.quoted || {}
		const quotedId = quoted.key?.id || quoted.id
		return (
			options.message_thread_id ||
			options.threadId ||
			options.topicId ||
			quoted.message_thread_id ||
			quoted.key?.message_thread_id ||
			(quotedId ? threads.get(`${chatId}:${quotedId}`) || threads.get(String(quotedId)) : undefined) ||
			lastThreads.get(String(chatId))
		)
	}
	// Callback query tombol yang belum dijawab. Pop-up Telegram
	// (answerCallbackQuery show_alert) cuma bisa dikirim sebagai
	// jawaban callback tombol yang ditekan, jadi jangan dijawab
	// kosong duluan: kasih handler kesempatan jawab pakai
	// conn.answerCallbackQuery(id, teks, { show_alert: true }).
	// Tidak butuh permission admin/owner, cukup id callback-nya.
	// Kalau 3 detik tidak ada yang jawab, dijawab kosong biar
	// spinner tombol di client berhenti.
	const pendingCallbacks = new Map()
	const registerCallbackQuery = (id, answer) => {
		if (!id || typeof answer !== 'function') return
		const timer = setTimeout(() => {
			if (pendingCallbacks.delete(String(id))) answer().catch(() => {})
		}, 3000)
		timer.unref?.()
		pendingCallbacks.set(String(id), { answer, timer })
	}
	const answerCallbackQuery = async (idOrMessage, text, options = {}) => {
		const id =
			typeof idOrMessage === 'string' || typeof idOrMessage === 'number'
				? String(idOrMessage)
				: idOrMessage?.message?.buttonsResponseMessage?.callbackQueryId ||
					idOrMessage?.buttonsResponseMessage?.callbackQueryId ||
					idOrMessage?.callbackQueryId
		if (!id) throw new Error('answerCallbackQuery: callbackQueryId kosong')
		const showAlert = options === true || options?.show_alert === true || options?.showAlert === true
		const extra = { ...(typeof options === 'object' ? options : {}), show_alert: showAlert }
		delete extra.showAlert
		// Bot API: teks answerCallbackQuery maksimal 200 char.
		const body = text ? String(text).slice(0, 200) : undefined
		const pending = pendingCallbacks.get(String(id))
		if (pending) {
			pendingCallbacks.delete(String(id))
			clearTimeout(pending.timer)
			return pending.answer(body, extra)
		}
		return telegram().answerCbQuery(String(id), body, extra)
	}
	// Pop Telegram ada 2 macam, bisa diatur:
	// - 'atas'   = notifikasi kecil di atas (toast), show_alert false
	// - 'tengah' = dialog alert di tengah layar, show_alert true
	// conn.setAlertPop(m, teks, 'atas' | 'tengah')
	// conn.setAlertPop(m, teks, { type: 'tengah', cache_time, url })
	// conn.setAlertPop('atas') = atur default-nya saja, return default baru.
	// Tanpa type ikut default (awal 'tengah'). Sama kayak
	// answerCallbackQuery: cuma bisa sebagai jawaban tombol ditekan,
	// tidak butuh permission admin/owner.
	const ALERT_POP_TYPES = {
		atas: false, top: false, toast: false, notif: false, notification: false,
		tengah: true, center: true, centre: true, alert: true, dialog: true, pop: true, popup: true
	}
	let alertPopDefault = 'tengah'
	const alertPopType = (value, fallback = alertPopDefault) => {
		if (value === true) return 'tengah'
		if (value === false) return 'atas'
		const key = String(value ?? '').trim().toLowerCase()
		if (!key) return fallback
		if (!(key in ALERT_POP_TYPES)) throw new Error(`setAlertPop: type "${value}" tidak dikenal, pakai "atas" atau "tengah"`)
		return ALERT_POP_TYPES[key] ? 'tengah' : 'atas'
	}
	const setAlertPop = async (idOrMessage, text, options = {}) => {
		// conn.setAlertPop('atas' | 'tengah' | { type }) = atur default saja
		if (text === undefined && (typeof idOrMessage === 'string' || typeof idOrMessage === 'boolean' ||
			(idOrMessage && typeof idOrMessage === 'object' && ('type' in idOrMessage || 'mode' in idOrMessage) && !idOrMessage.message && !idOrMessage.callbackQueryId))) {
			alertPopDefault = alertPopType(typeof idOrMessage === 'object' ? (idOrMessage.type ?? idOrMessage.mode) : idOrMessage)
			return alertPopDefault
		}
		const opts = typeof options === 'string' || typeof options === 'boolean' ? { type: options } : { ...(options || {}) }
		const type = alertPopType(opts.type ?? opts.mode ?? opts.pop ?? (opts.show_alert ?? opts.showAlert), alertPopDefault)
		delete opts.type
		delete opts.mode
		delete opts.pop
		delete opts.showAlert
		return answerCallbackQuery(idOrMessage, text, { ...opts, show_alert: ALERT_POP_TYPES[type] })
	}
	const getAlertPop = () => alertPopDefault
	const groupsSeen = new Map() // remoteJid -> metadata ringkas grup yang pernah kelihatan
	const chatsSeen = new Map()
	const blocklist = new Set()
	const privacy = {}
	const joinRequests = new Map()

	const telegram = () => {
		if (!bot?.telegram) throw new Error('Telegram belum launch: panggil conn.launch() dulu / isi token')
		return bot.telegram
	}

	const launch = async () => {
		if (launched) return bot
		if (!bot) {
			if (!config.token) throw new Error('token kosong: new TelegrafAdapter({ token })')
			// 3 mode: token saja = resmi; +apiRoot = server lokal
			// sudah jalan; +apiId/apiHash = server lokal di-download
			// + dijalankan otomatis, apiRoot default localhost:8081.
			let apiRoot = config.apiRoot
			if (config.apiId && config.apiHash) {
				const { ensureLocalBotApi } = await import('../Utils/local-bot-api.js')
				apiRoot = await ensureLocalBotApi({ apiRoot, apiId: config.apiId, apiHash: config.apiHash, fileMaxAgeDays: config.fileMaxAgeDays })
			}
			const { Telegraf } = await import('telegraf')
			bot = new Telegraf(config.token, apiRoot ? { telegram: { apiRoot } } : undefined)
		}
		if (onBot) onBot(bot, sock)
		me = await telegram().getMe().catch(() => null)
		if (me) {
			sock.user = { id: `${me.id}@telegram`, name: me.first_name, username: me.username }
			ev.emit('creds.update', { me: sock.user })
		}
		ev.emit('connection.update', { connection: 'connecting' })
		// Telegraf launch() baru resolve pas bot stop, jadi jangan di-await penuh.
		// dropPendingUpdates diteruskan apa adanya ke Telegraf launch():
		// true = Telegram buang update lama yang belum ke-confirm,
		// jadi perintah lama tidak ke-replay tiap bot restart.
		const p = bot.launch({ allowedUpdates: config.allowedUpdates, dropPendingUpdates: config.dropPendingUpdates === true })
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
		// conn.on/off/once = jalan pintas conn.ev.on/off/once, event-nya sama.
		on: (event, handler) => ev.on(event, handler),
		off: (event, handler) => ev.off(event, handler),
		once: (event, handler) => ev.once(event, handler),
		process: handler => ev.process(handler),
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
		lastThreads,
		rememberThread,
		threadFor,
		pendingCallbacks,
		registerCallbackQuery,
		// Ekstra di luar Baileys: jawab tombol Telegram, show_alert
		// true = pop-up. id dari buttonsResponseMessage.callbackQueryId.
		answerCallbackQuery,
		answerCbQuery: answerCallbackQuery,
		// Pop 2 macam bisa diatur: 'atas' (toast) / 'tengah' (dialog).
		// setAlertPop(m, teks, 'atas'|'tengah'|{ type, cache_time, url }),
		// setAlertPop('atas') atur default saja, getAlertPop() baca default.
		setAlertPop,
		getAlertPop,
		groupsSeen,
		chatsSeen,
		blocklist,
		privacy,
		joinRequests,
		generateMessageTag: () => String(Date.now()),
		sendPresenceUpdate: async (type, chat, options = {}) => {
			const action = { composing: 'typing', recording: 'record_voice', available: 'typing', unavailable: 'typing', paused: 'typing' }[type] || 'typing'
			const thread = threadFor(chat, options)
			return telegram().sendChatAction(parseTgChat(chat).chatId, action, thread ? { message_thread_id: thread } : undefined)
		},
		presenceSubscribe: async () => {},
		readMessages: async keys => {
			// Bot API tidak ada read-receipt: akalin jadi messages.update.
			for (const key of keys || []) ev.emit('messages.update', [{ key, update: { status: 4 } }])
		},
		sendReceipt: async () => {},
		sendReceipts: async () => {},
		fetchMessageHistory: async () => [],
		assertSessions: async () => true,
		getPrivacyTokens: async () => [],
		cleanDirtyBits: async () => {},
		executeInitQueries: async () => {},
		profilePictureUrl: async jid => {
			const id = parseTgChat(jid).chatId
			const photos = await telegram().getUserProfilePhotos(id, 0, 1).catch(() => null)
			const fileId = photos?.photos?.[0]?.at(-1)?.file_id
			if (!fileId) return undefined
			const link = await telegram().getFileLink(fileId)
			return String(link)
		},
		// Slash command Telegram (menu "/"): diteruskan apa adanya ke
		// Bot API setMyCommands. commands = [{ command, description }],
		// scope opsional mis. { type: 'chat', chat_id } buat owner saja.
		setMyCommands: async (commands, scope) =>
			telegram().setMyCommands(commands, scope ? { scope } : undefined),
		getMyCommands: async scope =>
			telegram().getMyCommands(scope ? { scope } : undefined),
		deleteMyCommands: async scope =>
			telegram().deleteMyCommands(scope ? { scope } : undefined),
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
		updateBlockStatus: async (jid, action) => {
			// Telegram bot tidak bisa block user: dicatat lokal + event,
			// handler yang mutusin mau diapain.
			if (action === 'block') blocklist.add(jid)
			else blocklist.delete(jid)
			ev.emit('blocklist.update', { blocklist: [...blocklist], type: action })
		},
		fetchBlocklist: async () => [...blocklist],
		getUSyncDevices: async () => [],
		query: unsupported('query'),
		sendNode: unsupported('sendNode'),
		waUploadToServer: unsupported('waUploadToServer'),
		// Nama function Baileys yang memang tidak ada padanannya di
		// Bot API: tetap ada di conn, throw jelas pas dipanggil.
		requestPairingCode: unsupported('requestPairingCode'),
		sendRetryRequest: unsupported('sendRetryRequest'),
		updateMemberLabel: unsupported('updateMemberLabel'),
		newsletterCreate: unsupported('newsletterCreate'),
		newsletterFollow: unsupported('newsletterFollow'),
		newsletterUnfollow: unsupported('newsletterUnfollow'),
		newsletterMetadata: unsupported('newsletterMetadata'),
		newsletterReactMessage: unsupported('newsletterReactMessage'),
		communityCreate: unsupported('communityCreate'),
		communityLeave: unsupported('communityLeave'),
		communityFetchAllParticipating: async () => ({}),
		getCatalog: unsupported('getCatalog'),
		getCollections: unsupported('getCollections'),
		getOrderDetails: unsupported('getOrderDetails'),
		offerCall: unsupported('offerCall'),
		rejectCall: unsupported('rejectCall')
	}
	return sock
}

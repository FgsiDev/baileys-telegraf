import { tgChatWithThread, tgRemoteJid } from '../WABinary/jid-utils.js'

// Pesan Telegram -> WAMessage bentuk Baileys (+ field m.* buat handler bot).
const SERVICE_KEYS = [
	'forum_topic_created', 'forum_topic_edited', 'forum_topic_closed', 'forum_topic_reopened',
	'general_forum_topic_hidden', 'general_forum_topic_unhidden', 'new_chat_members',
	'left_chat_member', 'new_chat_title', 'new_chat_photo', 'delete_chat_photo',
	'group_chat_created', 'supergroup_chat_created', 'channel_chat_created',
	'migrate_to_chat_id', 'migrate_from_chat_id', 'pinned_message', 'video_chat_started',
	'video_chat_ended', 'video_chat_participants_invited', 'message_auto_delete_timer_changed'
]
export const isServiceMessage = msg => !!msg && SERVICE_KEYS.some(k => msg[k] !== undefined)

export const mediaOf = msg => {
	if (!msg) return null
	if (msg.photo?.length) {
		const p = msg.photo[msg.photo.length - 1]
		return { type: 'imageMessage', fileId: p.file_id, mimetype: 'image/jpeg', fileName: 'photo.jpg', width: p.width, height: p.height }
	}
	if (msg.video) return { type: 'videoMessage', fileId: msg.video.file_id, mimetype: msg.video.mime_type || 'video/mp4', fileName: msg.video.file_name || 'video.mp4', seconds: msg.video.duration, width: msg.video.width, height: msg.video.height }
	if (msg.video_note) return { type: 'videoMessage', fileId: msg.video_note.file_id, mimetype: 'video/mp4', fileName: 'video_note.mp4', seconds: msg.video_note.duration }
	if (msg.animation) return { type: 'videoMessage', fileId: msg.animation.file_id, mimetype: msg.animation.mime_type || 'video/mp4', fileName: msg.animation.file_name || 'animation.mp4', gifPlayback: true }
	if (msg.audio) return { type: 'audioMessage', fileId: msg.audio.file_id, mimetype: msg.audio.mime_type || 'audio/mpeg', fileName: msg.audio.file_name || 'audio.mp3', seconds: msg.audio.duration }
	if (msg.voice) return { type: 'audioMessage', fileId: msg.voice.file_id, mimetype: msg.voice.mime_type || 'audio/ogg', fileName: 'voice.ogg', seconds: msg.voice.duration, ptt: true }
	if (msg.document) return { type: 'documentMessage', fileId: msg.document.file_id, mimetype: msg.document.mime_type || 'application/octet-stream', fileName: msg.document.file_name || 'file' }
	if (msg.sticker) return { type: 'stickerMessage', fileId: msg.sticker.file_id, mimetype: msg.sticker.is_animated ? 'application/x-tgsticker' : msg.sticker.is_video ? 'video/webm' : 'image/webp', fileName: 'sticker.webp' }
	return null
}

const bodyOf = msg => msg?.text || msg?.caption || ''

export const serializeTelegramMessage = (msg, ctx = {}) => {
	const { config = {}, downloadFile, reply } = ctx
	const chat = msg.chat || {}
	const isGroup = ['group', 'supergroup'].includes(chat.type)
	const threadId = msg.message_thread_id || undefined
	const remoteJid = tgRemoteJid(chat)
	const tgChat = tgChatWithThread(`tg:${chat.id}`, msg.is_topic_message ? threadId : undefined)
	const isAnonymousAdmin = isGroup && !!msg.sender_chat && String(msg.sender_chat.id) === String(chat.id)
	const senderId = isAnonymousAdmin ? chat.id : msg.from?.id ?? chat.id
	const sender = `${senderId}@telegram`
	const ownerIds = new Set((config.ownerIds || []).map(String))
	const isOwner = ownerIds.has(String(msg.from?.id)) || (isAnonymousAdmin && config.anonymousAdminOwner === true)
	const media = mediaOf(msg)
	// Slash grup datang '/menu@NamaBot': raw WA-nya dibersihkan sekalian
	const body = bodyOf(msg).replace(/^(\/[a-zA-Z0-9_]+)@[A-Za-z0-9_]+/, '$1')
	const prefixes = config.prefixes || ['.', '!', '#', '/', '+']
	let prefix = ''
	let command = ''
	let args = []
	const clean = body
	for (const p of prefixes) {
		if (clean.startsWith(p) && clean.length > p.length) {
			prefix = p
			const rest = clean.slice(p.length).trim()
			const split = rest.split(/\s+/)
			command = (split[0] || '').toLowerCase()
			args = split.slice(1)
			break
		}
	}
	const type = media?.type || (msg.location ? 'locationMessage' : msg.contact ? 'contactMessage' : msg.poll ? 'pollCreationMessage' : 'conversation')
	const inner = media
		? { caption: msg.caption || '', mimetype: media.mimetype, fileName: media.fileName, fileLength: media.fileLength, seconds: media.seconds, width: media.width, height: media.height, url: media.fileId }
		: type === 'locationMessage'
			? { degreesLatitude: msg.location.latitude, degreesLongitude: msg.location.longitude }
			: type === 'contactMessage'
				? { displayName: [msg.contact.first_name, msg.contact.last_name].filter(Boolean).join(' '), vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:${msg.contact.first_name || ''}\nTEL:${msg.contact.phone_number || ''}\nEND:VCARD` }
				: type === 'pollCreationMessage'
					? { name: msg.poll.question, options: (msg.poll.options || []).map(o => ({ optionName: o.text })) }
					: undefined
	const quotedMsg = isServiceMessage(msg.reply_to_message) ? null : msg.reply_to_message || msg.external_reply || null
	let quoted
	let contextInfo
	if (quotedMsg) {
		const qMedia = mediaOf(quotedMsg)
		const qBody = bodyOf(quotedMsg)
		const qSender = `${quotedMsg.from?.id ?? chat.id}@telegram`
		const quotedMessage = qMedia
			? { [qMedia.type]: { caption: quotedMsg.caption || '', mimetype: qMedia.mimetype, fileName: qMedia.fileName, url: qMedia.fileId } }
			: { extendedTextMessage: { text: qBody } }
		// contextInfo persis WhatsApp: serialize/simple.js lama membaca
		// quoted dari sini, tanpa tahu ini Telegram.
		contextInfo = {
			stanzaId: String(quotedMsg.message_id || ''),
			participant: qSender,
			remoteJid,
			quotedMessage
		}
		quoted = {
			key: { remoteJid, id: String(quotedMsg.message_id || ''), fromMe: !!quotedMsg.from?.is_bot, participant: qSender, platform: 'telegram', ...(threadId ? { threadId } : {}) },
			message: quotedMessage,
			sender: qSender,
			body: qBody,
			isMedia: !!qMedia,
			mimetype: qMedia?.mimetype || '',
			fileName: qMedia?.fileName || '',
			download: async () => (qMedia && downloadFile ? downloadFile(qMedia.fileId) : null)
		}
	}
	const mentionedJid = (msg.entities || [])
		.filter(e => e.type === 'text_mention' && e.user?.id)
		.map(e => `${e.user.id}@telegram`)
	if (mentionedJid.length) contextInfo = { ...(contextInfo || {}), mentionedJid }
	// Raw bentuk WAMessage Baileys: text jadi extendedTextMessage,
	// media jadi <type>Message + contextInfo, sama kayak WhatsApp.
	const message =
		media || inner
			? { [type]: { ...inner, ...(contextInfo ? { contextInfo } : {}) } }
			: { extendedTextMessage: { text: body, ...(contextInfo ? { contextInfo } : {}) } }
	const m = {
		// Metadata platform nempel di key: serialize lama menyalin key
		// apa adanya, jadi handler tetap bisa baca m.key.platform dll
		// tanpa serialize-nya diubah.
		key: { remoteJid, id: String(msg.message_id || ''), fromMe: false, participant: sender, platform: 'telegram', chatId: String(chat.id), isAnonymousAdmin, isOwner, isPublicChat: config.public === true, ...(threadId ? { threadId, message_thread_id: threadId } : {}) },
		messageTimestamp: msg.date || Math.floor(Date.now() / 1000),
		pushName: isAnonymousAdmin ? msg.sender_chat?.title || chat.title || 'Admin grup' : [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') || msg.from?.username || '',
		message,
		// field handler bot (sama kayak serialize MilaAIT)
		id: String(msg.message_id || ''),
		chat: remoteJid,
		baseChat: remoteJid,
		tgChat,
		chatId: String(chat.id),
		threadId,
		messageThreadId: threadId,
		topicId: threadId,
		isTopicMessage: !!msg.is_topic_message,
		isForum: !!chat.is_forum,
		chatType: chat.type,
		chatTitle: chat.title || '',
		sender,
		senderRaw: sender,
		isGroup,
		fromMe: false,
		isAnonymousAdmin,
		isAdmin: isAnonymousAdmin,
		isOwner,
		isPublicChat: config.public === true,
		isBot: !isAnonymousAdmin && !!msg.from?.is_bot,
		pushname: '',
		timesTamp: msg.date || Math.floor(Date.now() / 1000),
		type,
		msg: inner || { text: body },
		isMedia: !!media,
		mimetype: media?.mimetype || '',
		fileName: media?.fileName || '',
		mentions: (msg.entities || []).filter(e => e.type === 'mention').map(e => body.slice(e.offset, e.offset + e.length)),
		body,
		quoted,
		isQuoted: !!quoted,
		prefix,
		command,
		cmd: prefix + command,
		args,
		text: args.join(' '),
		urls: body.match(/https?:\/\/\S+/g) || [],
		raw: msg,
		platform: 'telegram',
		download: async () => (media && downloadFile ? downloadFile(media.fileId) : null)
	}
	m.pushname = m.pushName
	m.textV1 = m.text
	m.bodyV1 = body
	m.textV2 = m.text
	m.bodyV2 = body
	if (reply) m.reply = content => reply(remoteJid, content, { quoted: m })
	return m
}

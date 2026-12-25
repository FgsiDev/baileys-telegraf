import { tgRemoteJid } from '../WABinary/jid-utils.js'

// Telegram update -> WAMessage mentah, bentuknya sama kayak yang
// di-emit WhiskeySockets/Baileys di messages.upsert:
//   { key: { remoteJid, fromMe, id, participant? },
//     messageTimestamp, pushName, broadcast, message: { ... } }
// Tidak ada field tambahan apa pun di luar itu. Parsing teks,
// command, quoted, media — semua dari message-nya sendiri, sama
// kayak Baileys WhatsApp.
const SERVICE_KEYS = [
	'forum_topic_created', 'forum_topic_edited', 'forum_topic_closed', 'forum_topic_reopened',
	'general_forum_topic_hidden', 'general_forum_topic_unhidden', 'new_chat_members',
	'left_chat_member', 'new_chat_title', 'new_chat_photo', 'delete_chat_photo',
	'group_chat_created', 'supergroup_chat_created', 'channel_chat_created',
	'migrate_to_chat_id', 'migrate_from_chat_id', 'pinned_message', 'video_chat_started',
	'video_chat_ended', 'video_chat_participants_invited', 'message_auto_delete_timer_changed'
]
export const isServiceMessage = msg => !!msg && SERVICE_KEYS.some(k => msg[k] !== undefined)

// Media Telegram -> isi <type>Message WhatsApp. `url` diisi file_id
// Telegram (bukan URL publik): downloadMediaMessage yang mengambilnya
// lewat Bot API, sama kayak Baileys mengambil media dari url+mediaKey.
export const mediaOf = msg => {
	if (!msg) return null
	if (msg.photo?.length) {
		const p = msg.photo[msg.photo.length - 1]
		return { type: 'imageMessage', url: p.file_id, mimetype: 'image/jpeg', width: p.width, height: p.height, fileLength: p.file_size }
	}
	if (msg.video) return { type: 'videoMessage', url: msg.video.file_id, mimetype: msg.video.mime_type || 'video/mp4', seconds: msg.video.duration, width: msg.video.width, height: msg.video.height, caption: msg.caption || '', fileLength: msg.video.file_size }
	if (msg.video_note) return { type: 'videoMessage', url: msg.video_note.file_id, mimetype: 'video/mp4', seconds: msg.video_note.duration }
	if (msg.animation) return { type: 'videoMessage', url: msg.animation.file_id, mimetype: msg.animation.mime_type || 'video/mp4', seconds: msg.animation.duration, width: msg.animation.width, height: msg.animation.height, gifPlayback: true, caption: msg.caption || '' }
	if (msg.audio) return { type: 'audioMessage', url: msg.audio.file_id, mimetype: msg.audio.mime_type || 'audio/mpeg', seconds: msg.audio.duration }
	if (msg.voice) return { type: 'audioMessage', url: msg.voice.file_id, mimetype: msg.voice.mime_type || 'audio/ogg', seconds: msg.voice.duration, ptt: true }
	if (msg.document) return { type: 'documentMessage', url: msg.document.file_id, mimetype: msg.document.mime_type || 'application/octet-stream', fileName: msg.document.file_name || 'file', caption: msg.caption || '' }
	if (msg.sticker) return { type: 'stickerMessage', url: msg.sticker.file_id, mimetype: msg.sticker.is_animated ? 'application/x-tgsticker' : msg.sticker.is_video ? 'video/webm' : 'image/webp', width: msg.sticker.width, height: msg.sticker.height }
	return null
}

const innerOf = msg => {
	const media = mediaOf(msg)
	if (media) {
		const { type, ...inner } = media
		if (type === 'imageMessage') inner.caption = msg.caption || ''
		return { type, inner }
	}
	if (msg.location) return { type: 'locationMessage', inner: { degreesLatitude: msg.location.latitude, degreesLongitude: msg.location.longitude } }
	if (msg.venue) return { type: 'locationMessage', inner: { degreesLatitude: msg.venue.location.latitude, degreesLongitude: msg.venue.location.longitude, name: msg.venue.title, address: msg.venue.address } }
	if (msg.contact) {
		const name = [msg.contact.first_name, msg.contact.last_name].filter(Boolean).join(' ')
		return { type: 'contactMessage', inner: { displayName: name, vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:${name}\nTEL:${msg.contact.phone_number || ''}\nEND:VCARD` } }
	}
	if (msg.dice) return { type: 'extendedTextMessage', inner: { text: `${msg.dice.emoji || '🎲'} ${msg.dice.value}` } }
	if (msg.game) return { type: 'extendedTextMessage', inner: { text: [msg.game.title, msg.game.description].filter(Boolean).join('\n') } }
	if (msg.invoice) return { type: 'orderMessage', inner: { title: msg.invoice.title, description: msg.invoice.description, totalAmount1000: msg.invoice.total_amount * 10, currencyCode: msg.invoice.currency } }
	if (msg.successful_payment) return { type: 'extendedTextMessage', inner: { text: `💳 ${msg.successful_payment.total_amount / 100} ${msg.successful_payment.currency}` } }
	if (msg.paid_media) return { type: 'extendedTextMessage', inner: { text: msg.caption || '[paid media]' } }
	if (msg.checklist) return { type: 'extendedTextMessage', inner: { text: [msg.checklist.title, ...(msg.checklist.tasks || []).map(t => `${t.completed_by ? '☑' : '☐'} ${t.text}`)].join('\n') } }
	if (msg.story) return { type: 'extendedTextMessage', inner: { text: '[story]' } }
	if (msg.giveaway) return { type: 'extendedTextMessage', inner: { text: '[giveaway]' } }
	if (msg.users_shared) return { type: 'extendedTextMessage', inner: { text: (msg.users_shared.users || []).map(u => u.user_id).join(', ') } }
	if (msg.chat_shared) return { type: 'extendedTextMessage', inner: { text: String(msg.chat_shared.chat_id || '') } }
	if (msg.web_app_data) return { type: 'extendedTextMessage', inner: { text: msg.web_app_data.data || '' } }
	if (msg.proximity_alert_triggered) return { type: 'locationMessage', inner: { degreesLatitude: msg.proximity_alert_triggered.traveler?.location?.latitude, degreesLongitude: msg.proximity_alert_triggered.traveler?.location?.longitude } }
	if (msg.poll) return { type: 'pollCreationMessage', inner: { name: msg.poll.question, options: (msg.poll.options || []).map(o => ({ optionName: o.text })), selectableOptionsCount: msg.poll.allows_multiple_answers ? 0 : 1 } }
	return null
}

const messageOf = msg => {
	const remoteJid = tgRemoteJid(msg.chat || {})
	const quotedMsg = isServiceMessage(msg.reply_to_message) ? null : msg.reply_to_message || msg.external_reply || null
	let contextInfo
	if (quotedMsg) {
		contextInfo = {
			stanzaId: String(quotedMsg.message_id || ''),
			participant: `${quotedMsg.from?.id ?? msg.chat?.id}@telegram`,
			remoteJid,
			quotedMessage: messageOf(quotedMsg)
		}
	}
	const mentionedJid = (msg.entities || msg.caption_entities || [])
		.filter(e => e.type === 'text_mention' && e.user?.id)
		.map(e => `${e.user.id}@telegram`)
	if (mentionedJid.length) contextInfo = { ...(contextInfo || {}), mentionedJid }
	const found = innerOf(msg)
	if (found) return { [found.type]: { ...found.inner, ...(contextInfo ? { contextInfo } : {}) } }
	const text = msg.text ?? msg.caption ?? ''
	// Sama kayak WhatsApp: teks polos = conversation, teks dengan
	// quote/mention = extendedTextMessage + contextInfo.
	return contextInfo ? { extendedTextMessage: { text, contextInfo } } : { conversation: text }
}

export const decodeTelegramMessage = msg => {
	const chat = msg.chat || {}
	const isGroup = ['group', 'supergroup', 'channel'].includes(chat.type)
	const anonymous = isGroup && !!msg.sender_chat && String(msg.sender_chat.id) === String(chat.id)
	const channelPost = chat.type === 'channel'
	const senderId = anonymous || channelPost ? chat.id : msg.from?.id ?? chat.id
	return {
		key: {
			remoteJid: tgRemoteJid(chat),
			fromMe: false,
			id: String(msg.message_id || ''),
			...(isGroup ? { participant: `${senderId}@telegram` } : {})
		},
		messageTimestamp: msg.date || Math.floor(Date.now() / 1000),
		pushName: anonymous
			? msg.sender_chat?.title || chat.title || ''
			: [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') || msg.from?.username || '',
		broadcast: false,
		message: messageOf(msg)
	}
}

// jid-utils versi Telegram. Alamat dibuat bentuk WhatsApp supaya
// serialize/simple.js bot lama jalan tanpa konfigurasi platform:
//   grup    '<chat_id>@g.us'        (chat_id Telegram negatif)
//   pribadi '<chat_id>@telegram'
//   user    '<user_id>@telegram'
// Topic forum tidak muat di jid: thread-nya nempel di key.threadId,
// sendMessage(..., { quoted }) / { threadId } yang meneruskannya.
// Alamat lama 'tg:<chat_id>[:<thread_id>]' tetap diterima di semua function.
export const parseTgChat = chat => {
	const s = String(chat ?? '')
	let m = s.match(/^tg:(-?\d+)(?::(\d+))?$/)
	if (m) return { chatId: m[1], threadId: m[2] ? Number(m[2]) : undefined }
	m = s.match(/^(-?\d+)@(?:g\.us|telegram|s\.whatsapp\.net|c\.us)$/)
	if (m) return { chatId: m[1], threadId: undefined }
	if (/^-?\d+$/.test(s)) return { chatId: s, threadId: undefined }
	m = s.match(/^(-?\d+):(\d+)$/)
	if (m) return { chatId: m[1], threadId: Number(m[2]) }
	return { chatId: s, threadId: undefined }
}
// remoteJid bentuk WA dari chat Telegram mentah.
export const tgRemoteJid = chat =>
	['group', 'supergroup'].includes(chat?.type) || String(chat?.id ?? chat).startsWith('-')
		? `${chat?.id ?? chat}@g.us`
		: `${chat?.id ?? chat}@telegram`
export const isTelegramChat = chat =>
	typeof chat === 'string' &&
	(chat.startsWith('tg:') || chat.endsWith('@telegram') || /^-\d+@g\.us$/.test(chat))
export const tgChatWithThread = (chat, threadId) => {
	const { chatId } = parseTgChat(chat)
	return threadId ? `tg:${chatId}:${threadId}` : `tg:${chatId}`
}
export const threadExtra = (chat, options = {}) => {
	const threadId =
		options.threadId ??
		options.message_thread_id ??
		options.quoted?.key?.threadId ??
		options.quoted?.threadId ??
		parseTgChat(chat).threadId
	return threadId ? { message_thread_id: Number(threadId) } : {}
}
export const jidDecode = jid => {
	if (!jid || typeof jid !== 'string') return undefined
	if (jid.startsWith('tg:')) {
		const { chatId, threadId } = parseTgChat(jid)
		return { user: chatId, server: 'telegram', threadId }
	}
	const [user, server] = jid.split('@')
	if (!server) return undefined
	return { user: user.split(':')[0], server }
}
export const jidEncode = (user, server = 'telegram') => `${user}@${server}`
export const jidNormalizedUser = jid => {
	const d = jidDecode(jid)
	return d ? `${d.user}@${d.server}` : jid
}
export const isJidGroup = jid => typeof jid === 'string' && jid.endsWith('@g.us')
export const isJidUser = jid => typeof jid === 'string' && jid.endsWith('@telegram')
export const isLidUser = () => false
export const isPnUser = isJidUser
export const areJidsSameUser = (a, b) => jidNormalizedUser(a) === jidNormalizedUser(b)

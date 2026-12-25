// jid-utils versi Telegram: alamat chat 'tg:<chat_id>[:<thread_id>]',
// user '<user_id>@telegram'. Nama function sama kayak Baileys.
export const parseTgChat = chat => {
	const s = String(chat ?? '')
	const m = s.match(/^tg:(-?\d+)(?::(\d+))?$/)
	if (m) return { chatId: m[1], threadId: m[2] ? Number(m[2]) : undefined }
	if (/^-?\d+$/.test(s)) return { chatId: s, threadId: undefined }
	const m2 = s.match(/^(-?\d+):(\d+)$/)
	if (m2) return { chatId: m2[1], threadId: Number(m2[2]) }
	return { chatId: s, threadId: undefined }
}
export const tgChatWithThread = (chat, threadId) => {
	const { chatId } = parseTgChat(chat)
	return threadId ? `tg:${chatId}:${threadId}` : `tg:${chatId}`
}
export const threadExtra = (chat, options = {}) => {
	const threadId = options.threadId ?? options.message_thread_id ?? parseTgChat(chat).threadId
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
export const isJidGroup = jid => typeof jid === 'string' && jid.startsWith('tg:-')
export const isJidUser = jid => typeof jid === 'string' && jid.endsWith('@telegram')
export const isLidUser = () => false
export const isPnUser = isJidUser
export const areJidsSameUser = (a, b) => jidNormalizedUser(a) === jidNormalizedUser(b)

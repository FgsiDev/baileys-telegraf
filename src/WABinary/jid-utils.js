// JID versi Telegram, bentuknya sama kayak WABinary/jid-utils Baileys:
//   grup    '<chat_id>@g.us'    (chat_id Telegram negatif)
//   pribadi '<chat_id>@telegram'
//   user    '<user_id>@telegram'
// Topic forum tidak muat di JID dan tidak ditempel ke WAMessage:
// thread dicatat internal socket, balasan { quoted } yang meneruskannya.
export const parseTgChat = chat => {
	const s = String(chat ?? '')
	const m = s.match(/^(-?\d+)@(?:g\.us|telegram|s\.whatsapp\.net|c\.us)$/)
	if (m) return { chatId: m[1] }
	if (/^-?\d+$/.test(s)) return { chatId: s }
	return { chatId: s }
}
export const tgRemoteJid = chat =>
	['group', 'supergroup'].includes(chat?.type) || String(chat?.id ?? chat).startsWith('-')
		? `${chat?.id ?? chat}@g.us`
		: `${chat?.id ?? chat}@telegram`
export const isTelegramChat = chat =>
	typeof chat === 'string' && (chat.endsWith('@telegram') || /^-\d+@g\.us$/.test(chat))
export const jidDecode = jid => {
	if (!jid || typeof jid !== 'string') return undefined
	const [user, server] = jid.split('@')
	if (!server) return undefined
	return { user: user.split(':')[0], server }
}
export const jidEncode = (user, server = 's.whatsapp.net') => `${user}@${server}`
export const jidNormalizedUser = jid => {
	const d = jidDecode(jid)
	return d ? `${d.user}@${d.server}` : jid
}
export const isJidGroup = jid => typeof jid === 'string' && jid.endsWith('@g.us')
export const isJidUser = jid => typeof jid === 'string' && (jid.endsWith('@telegram') || jid.endsWith('@s.whatsapp.net'))
export const isLidUser = () => false
export const isPnUser = jid => typeof jid === 'string' && jid.endsWith('@s.whatsapp.net')
export const areJidsSameUser = (a, b) => jidNormalizedUser(a) === jidNormalizedUser(b)

export const isJidBroadcast = jid => typeof jid === 'string' && jid.endsWith('@broadcast')
export const isJidNewsletter = jid => typeof jid === 'string' && jid.endsWith('@newsletter')
export const isJidStatusBroadcast = jid => jid === 'status@broadcast'
export const isJidMetaAI = () => false
export const jidWithDevice = (jid, device) => {
	const d = jidDecode(jid)
	return d ? `${d.user}:${device}@${d.server}` : jid
}
export const jidWithoutDevice = jidNormalizedUser
export const transferDevice = jidNormalizedUser

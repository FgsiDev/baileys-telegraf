// downloadMediaMessage — sama kayak Utils/messages-media Baileys:
// ambil isi media dari WAMessage. Di Telegram file_id-nya ada di
// message.<type>Message.url, diambil lewat Bot API.
//   const buf = await downloadMediaMessage(m, 'buffer', {}, { telegram: conn.telegram })
export const downloadMediaMessage = async (message, type = 'buffer', _options = {}, ctx = {}) => {
	const telegram = ctx.telegram || (type && typeof type === 'object' ? type : null)
	const inner = Object.values(message?.message || {})[0] || {}
	const fileId = inner.url
	if (!fileId || !telegram) return null
	const link = await telegram.getFileLink(fileId)
	const res = await fetch(link)
	return Buffer.from(await res.arrayBuffer())
}
export const downloadContentFromMessage = downloadMediaMessage

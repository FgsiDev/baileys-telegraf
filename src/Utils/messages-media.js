import { Readable } from 'stream'

// downloadMediaMessage — sama kayak Utils/messages-media Baileys:
// ambil isi media dari WAMessage. Di Telegram file_id-nya ada di
// message.<type>Message.url, diambil lewat Bot API.
//   const buf = await downloadMediaMessage(m, 'buffer', {}, { telegram: conn.telegram })
//   const stream = await downloadMediaMessage(m, 'stream', {}, { telegram: conn.telegram })
export const downloadMediaMessage = async (message, type = 'buffer', _options = {}, ctx = {}) => {
	const telegram = ctx.telegram || (type && typeof type === 'object' ? type : null)
	const inner = Object.values(message?.message || {})[0] || {}
	const fileId = inner.url
	if (!fileId || !telegram) return null
	// Local Bot API Server (--local): file_path = path absolut di disk
	// server yang sama, baca langsung tanpa HTTP. Server resmi:
	// file_path relatif, ambil lewat getFileLink seperti biasa.
	const file = await telegram.getFile(fileId).catch(() => null)
	if (file?.file_path?.startsWith('/')) {
		const { readFile } = await import('fs/promises')
		const buf = await readFile(file.file_path).catch(() => null)
		if (buf) return type === 'stream' ? Readable.from(buf) : buf
	}
	const link = await telegram.getFileLink(fileId)
	const res = await fetch(link)
	const buf = Buffer.from(await res.arrayBuffer())
	return type === 'stream' ? Readable.from(buf) : buf
}
export const downloadContentFromMessage = async (message, _type, ctx = {}) =>
	downloadMediaMessage(message, 'stream', {}, ctx)
export const downloadAndSaveMediaMessage = async (message, filename, ctx = {}) => {
	const { writeFile } = await import('fs/promises')
	const buf = await downloadMediaMessage(message, 'buffer', {}, ctx)
	if (buf) await writeFile(filename, buf)
	return filename
}

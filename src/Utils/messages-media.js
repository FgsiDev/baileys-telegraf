// downloadMediaMessage versi Telegram: ambil file lewat Bot API.
export const downloadMediaMessage = async (message, telegram) => {
	if (typeof message?.download === 'function') {
		const buf = await message.download()
		if (buf) return buf
	}
	const inner = message?.msg || Object.values(message?.message || {})[0] || {}
	const fileId =
		inner.url ||
		message?.raw?.photo?.at(-1)?.file_id ||
		message?.raw?.video?.file_id ||
		message?.raw?.document?.file_id ||
		message?.raw?.audio?.file_id ||
		message?.raw?.voice?.file_id ||
		message?.raw?.sticker?.file_id
	if (!fileId || !telegram) return null
	const link = await telegram.getFileLink(fileId)
	const res = await fetch(link)
	return Buffer.from(await res.arrayBuffer())
}
export const downloadContentFromMessage = downloadMediaMessage

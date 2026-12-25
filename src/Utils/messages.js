// Format WA -> HTML Telegram + button WA -> inline keyboard.
export const escapeHtml = s =>
	String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export const formatWaText = text => {
	const parts = String(text ?? '').split(/```([\s\S]*?)```/)
	return parts
		.map((part, i) => {
			if (i % 2 === 1) return `<pre>${escapeHtml(part)}</pre>`
			return escapeHtml(part)
				.replace(/`([^`\n]+)`/g, '<code>$1</code>')
				.replace(/\*([^*\n]+)\*/g, '<b>$1</b>')
				.replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,!?])/g, '$1<i>$2</i>')
				.replace(/~([^~\n]+)~/g, '<s>$1</s>')
				.replace(/^&gt; ?(.*)$/gm, '<blockquote>$1</blockquote>')
		})
		.join('')
}

const callbackStore = new Map()
let callbackSeq = 0
export const encodeCallback = data => {
	const s = String(data ?? '')
	if (Buffer.byteLength(s) <= 64) return s
	const key = `cb:${++callbackSeq}:${Date.now().toString(36)}`
	callbackStore.set(key, s)
	if (callbackStore.size > 5000) callbackStore.delete(callbackStore.keys().next().value)
	return key
}
export const decodeCallback = data => callbackStore.get(data) || data

const label = b => b?.displayText || b?.text || b?.title || b?.buttonText?.displayText || 'Button'

// nativeFlow / buttons / template / list -> inline keyboard Telegram
export const buttonsToKeyboard = buttons => {
	const rows = []
	let short = []
	const flush = () => {
		if (short.length) rows.push(short)
		short = []
	}
	for (const b of buttons || []) {
		let params = {}
		try {
			params = typeof b?.buttonParamsJson === 'string' ? JSON.parse(b.buttonParamsJson) : b?.buttonParamsJson || {}
		} catch {}
		const name = b?.name || b?.type
		if (name === 'cta_url' || b?.url) {
			flush()
			rows.push([{ text: label(b), url: params.url || b.url }])
		} else if (name === 'cta_copy' || b?.copy_text || params.copy_code) {
			flush()
			rows.push([{ text: label(b), copy_text: { text: String(params.copy_code || b.copy_text?.text || b.copy_text || '') } }])
		} else if (name === 'cta_call' || params.phone_number) {
			flush()
			rows.push([{ text: label(b), copy_text: { text: String(params.phone_number) } }])
		} else if (name === 'single_select' || params.sections) {
			flush()
			for (const section of params.sections || b.sections || []) {
				if (section.title) rows.push([{ text: section.title, callback_data: encodeCallback(`section:${section.title}`) }])
				for (const row of section.rows || []) {
					rows.push([{ text: row.title || row.id, callback_data: encodeCallback(row.id || row.title) }])
				}
			}
		} else {
			const id = params.id || b?.buttonId || b?.id || label(b)
			short.push({ text: label(b), callback_data: encodeCallback(id) })
			if (short.length >= 3) flush()
		}
	}
	flush()
	return rows.length ? { inline_keyboard: rows } : undefined
}


export const unwrapWaMessage = message => {
	let m = message || {}
	for (let i = 0; i < 8; i++) {
		const inner =
			m.ephemeralMessage?.message ||
			m.viewOnceMessage?.message ||
			m.viewOnceMessageV2?.message ||
			m.viewOnceMessageV2Extension?.message ||
			m.deviceSentMessage?.message ||
			m.botForwardedMessage?.message ||
			m.groupMentionedMessage?.message ||
			m.documentWithCaptionMessage?.message ||
			m.spoilerMessage?.message
		if (!inner) break
		m = inner
	}
	return m
}

// Nama util sama kayak Utils/messages Baileys.
export const getContentType = content => Object.keys(content || {})[0]
export const extractMessageContent = content => unwrapWaMessage(content)
export const normalizeMessageContent = content => unwrapWaMessage(content)
export const getDevice = () => 'telegram'
export const generateWAMessageFromContent = (jid, message, options = {}) => ({
	key: { remoteJid: jid, fromMe: true, id: options.messageId || String(Date.now()) },
	messageTimestamp: Math.floor(Date.now() / 1000),
	pushName: '',
	broadcast: false,
	message
})
export const generateWAMessage = async (jid, content, options = {}) => {
	const text = content?.text || content?.caption || ''
	const message = content?.image
		? { imageMessage: { url: content.image.url || '', caption: text } }
		: content?.video
			? { videoMessage: { url: content.video.url || '', caption: text } }
			: content?.document
				? { documentMessage: { url: content.document.url || '', fileName: content.fileName || 'file', caption: text } }
				: { conversation: text }
	return generateWAMessageFromContent(jid, message, options)
}
// prepareWAMessageMedia Baileys upload ke server WA; di Telegram
// media cukup url/file_id, jadi diakalin bentuknya saja.
export const prepareWAMessageMedia = async (media = {}) => {
	if (media.image) return { imageMessage: { url: media.image.url || '', mimetype: 'image/jpeg' } }
	if (media.video) return { videoMessage: { url: media.video.url || '', mimetype: 'video/mp4' } }
	if (media.document) return { documentMessage: { url: media.document.url || '', fileName: media.fileName || 'file' } }
	if (media.audio) return { audioMessage: { url: media.audio.url || '', mimetype: 'audio/mpeg' } }
	if (media.sticker) return { stickerMessage: { url: media.sticker.url || '', mimetype: 'image/webp' } }
	return {}
}

// --- richResponseMessage Meta AI -> teks Telegram ---
// Cara yang sama kayak lib/telegram.js kemarin: unifiedResponse
// di-decode, tiap primitive GenAI diterjemahkan jadi teks (label
// warna jadi kotak emoji terdekat + hex, markdown/code tetap,
// gambar/link jadi link, pill saran jadi tombol inline).
const COLOR_EMOJI = [
	[[255, 0, 0], '🟥'], [[255, 165, 0], '🟧'], [[255, 255, 0], '🟨'],
	[[0, 200, 0], '🟩'], [[0, 0, 255], '🟦'], [[128, 0, 128], '🟪'],
	[[165, 42, 42], '🟫'], [[0, 0, 0], '⬛'], [[255, 255, 255], '⬜'],
	[[255, 105, 180], '🩷'], [[0, 255, 255], '🩵'], [[128, 128, 128], '🩶']
]
const colorEmoji = hex => {
	const m = String(hex || '').match(/^#?([0-9a-f]{6})/i)
	if (!m) return '🏷️'
	const [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16))
	let best = '🏷️', dist = Infinity
	for (const [[cr, cg, cb], e] of COLOR_EMOJI) {
		const d = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2
		if (d < dist) { dist = d; best = e }
	}
	return best
}
const richTextOf = v => {
	if (!v) return ''
	if (typeof v === 'string') return v
	if (Array.isArray(v)) return v.map(richTextOf).filter(Boolean).join('')
	return v.text || v.content || v.markdown || v.messageText || ''
}
export const richResponseToTelegram = rich => {
	let data = {}
	try {
		const raw = rich?.unifiedResponse?.data
		if (raw) data = JSON.parse(Buffer.from(String(raw), 'base64').toString('utf8'))
	} catch {}
	const lines = []
	const pills = []
	const seen = new Set()
	const push = t => {
		t = String(t ?? '').trim()
		if (t && !seen.has(t)) { seen.add(t); lines.push(t) }
	}
	const walk = (node, depth = 0) => {
		if (!node || depth > 12) return
		if (Array.isArray(node)) return node.forEach(n => walk(n, depth + 1))
		if (typeof node !== 'object') return
		const type = node.__typename || ''
		if (/LabelPrimitive/.test(type) && node.text) {
			const hex = node.background_color_override || node.backgroundColor || ''
			push(`${colorEmoji(hex)} *${node.text}*${hex ? ` \`${String(hex).slice(0, 7)}\`` : ''}`)
			return
		}
		if (/CodeUXPrimitive/.test(type)) {
			const code = richTextOf(node.code_blocks || node.code || node.text)
			if (code) push('```' + (node.language || '') + '\n' + code + '\n```')
			return
		}
		if (/FollowUpSuggestionPill/.test(type)) {
			const t = richTextOf(node.text || node.suggestion || node.title)
			if (t) pills.push(t)
			// pill bisa bersarang di primitive lain, lanjut walk anaknya
		}
		if (/ImagePrimitive|ImaginePrimitive|ReelPrimitive/.test(type)) {
			const url = node.url || node.image_url || node.media_url || node.thumbnail_url
			const cap = richTextOf(node.caption || node.text || node.title)
			if (cap) push(cap)
			if (url) push(String(url))
			return
		}
		if (/SearchCitation|InlineLink/.test(type)) {
			const t = richTextOf(node.title || node.text)
			if (t || node.url) push([t, node.url].filter(Boolean).join(' — '))
			return
		}
		// Primitive teks umum + fallback: ambil field teks yang dikenal.
		const own = richTextOf(node.text || node.markdown || node.messageText || node.content)
		if (own && /Primitive|Text|Markdown/.test(type)) push(own)
		else if (node.title && /Primitive|Card|Item/.test(type)) {
			push([`*${richTextOf(node.title)}*`, richTextOf(node.description || node.subtitle)].filter(Boolean).join('\n'))
		}
		for (const [k, v] of Object.entries(node)) {
			if (['__typename', 'text', 'background_color_override', 'text_color_override'].includes(k)) continue
			if (v && typeof v === 'object') walk(v, depth + 1)
		}
	}
	walk(data.sections || [])
	walk(data.footer_sections || [])
	for (const sub of rich?.submessages || []) push(sub.messageText || richTextOf(sub.text))
	const keyboard = pills.length
		? { inline_keyboard: pills.slice(0, 10).map(t => [{ text: t.slice(0, 64), callback_data: encodeCallback(t) }]) }
		: undefined
	return { text: lines.join('\n'), keyboard }
}

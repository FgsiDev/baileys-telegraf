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

export const richResponseText = message => {
	const subs = message?.submessages || []
	const texts = subs.map(s => s?.messageText || s?.text || '').filter(Boolean)
	return texts.join('\n')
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

import { makeGroupsSocket } from './groups.js'
import { parseTgChat } from '../WABinary/jid-utils.js'
import { buttonsToKeyboard, formatWaText, richResponseToTelegram, unwrapWaMessage } from '../Utils/messages.js'
import { chunk } from '../Utils/generics.js'

// makeMessagesSocket — sendMessage / relayMessage sama kayak Baileys
// src/Socket/messages-send.ts, isinya diterjemahkan ke Bot API Telegram.
export const makeMessagesSocket = (config, onBot) => {
	const sock = makeGroupsSocket(config, onBot)
	const tg = () => {
		if (!sock.telegram) throw new Error('Telegram belum launch')
		return sock.telegram
	}
	// Thread tujuan: eksplisit > thread pesan yang di-quote >
	// thread terakhir aktif di grup itu. Yang terakhir ini yang
	// bikin conn.sendMessage(m.chat, { text }) tanpa quoted
	// (plugin, fallback edit, error) tetap di topic asal pesan,
	// bukan nyasar General/topic lain.
	const extra = (chat, options = {}) => {
		const thread = sock.threadFor(chat, options)
		return {
			...(thread ? { message_thread_id: thread } : {}),
			...(options.quoted?.key?.id || options.quoted?.id
				? { reply_parameters: { message_id: Number(options.quoted.key?.id || options.quoted.id) } }
				: {}),
		}
	}
	const mediaSource = v => {
		if (!v) return v
		if (Buffer.isBuffer(v)) return { source: v }
		if (typeof v.pipe === 'function') return { source: v }
		if (v.url && /^https?:\/\//.test(v.url)) return v.url
		if (v.url) return v.url // file_id Telegram
		if (v.source) return v
		return v
	}
	const keyOf = (chat, sent, message, thread) => {
		// Pesan terkirim dicatat thread-nya: edit/follow-up yang
		// quote msg.key ini (mis. plugin pingwa) tetap di topic itu.
		sock.rememberThread(chat, sent?.message_id, sent?.message_thread_id || thread)
		return {
			key: { remoteJid: chat, fromMe: true, id: String(sent?.message_id || '') },
			messageTimestamp: sent?.date || Math.floor(Date.now() / 1000),
			pushName: sock.user?.name || '',
			broadcast: false,
			message: message || { conversation: sent?.text || sent?.caption || '' }
		}
	}

	const sendText = async (chat, text, options = {}) => {
		let last
		const ex = extra(chat, options)
		for (const part of chunk(String(text ?? '').match(/[\s\S]{1,4096}/g) || [''], 1)) {
			last = await tg().sendMessage(parseTgChat(chat).chatId, withMentions(formatWaText(part[0] ?? part), options._mentions), {
				parse_mode: 'HTML',
				...ex,
				...(options._keyboard ? { reply_markup: options._keyboard } : {}),
				...(options._linkPreview ? { link_preview_options: options._linkPreview } : {})
			})
		}
		return keyOf(chat, last, undefined, ex.message_thread_id)
	}
	// (withMentions dipakai sendText di atas — function declaration
	// di-hoist lewat const? tidak, jadi definisinya sebelum sendText
	// di file ini secara urutan baca; runtime aman karena sendText
	// baru dipanggil sesudah socket jadi.)
	// mentions Baileys ['999@telegram'] -> link tg://user?id=999 di teks
	const withMentions = (text, mentions) => {
		let out = String(text ?? '')
		for (const jid of mentions || []) {
			const id = String(jid).split('@')[0]
			if (out.includes(`@${id}`)) out = out.replaceAll(`@${id}`, `<a href="tg://user?id=${id}">@${id}</a>`)
		}
		return out
	}


	const sendMessage = async (chat, content = {}, options = {}) => {
		const chatId = parseTgChat(chat).chatId
		const ex = extra(chat, options)
		if (content.react) {
			const id = Number(content.react.key?.id || options.quoted?.key?.id)
			await tg().setMessageReaction(chatId, id, content.react.text ? [{ type: 'emoji', emoji: content.react.text }] : [])
			return keyOf(chat, { message_id: id })
		}
		if (content.delete) {
			await tg().deleteMessage(chatId, Number(content.delete.id || content.delete.key?.id))
			return keyOf(chat, {})
		}
		if (content.edit) {
			const sent = await tg().editMessageText(chatId, Number(content.edit.id || content.edit.key?.id), undefined, formatWaText(content.text || ''), { parse_mode: 'HTML' })
			return keyOf(chat, sent === true ? {} : sent)
		}
		if (content.richResponse || content.richResponseMessage) {
			const rich = richResponseToTelegram(content.richResponse || content.richResponseMessage)
			return sendText(chat, rich.text || '[rich]', { ...options, _keyboard: rich.keyboard })
		}
		if (content.poll) {
			const sent = await tg().sendPoll(chatId, content.poll.name, (content.poll.values || []).map(v => ({ text: String(v) })), {
				is_anonymous: false,
				allows_multiple_answers: (content.poll.selectableCount || 1) > 1,
				...ex
			})
			return keyOf(chat, sent, undefined, ex.message_thread_id)
		}
		if (content.location) {
			const sent = content.location.name
				? await tg().sendVenue(chatId, content.location.degreesLatitude, content.location.degreesLongitude, content.location.name, content.location.address || '', ex)
				: await tg().sendLocation(chatId, content.location.degreesLatitude, content.location.degreesLongitude, ex)
			return keyOf(chat, sent, undefined, ex.message_thread_id)
		}
		if (content.contacts) {
			let last
			for (const c of content.contacts.contacts || []) {
				const tel = (c.vcard || '').match(/TEL[^:]*:([+\d ]+)/)?.[1] || ''
				last = await tg().sendContact(chatId, tel, c.displayName || 'Kontak', ex)
			}
			return keyOf(chat, last, undefined, ex.message_thread_id)
		}
		if (content.forward) {
			const fwd = content.forward
			const fromChat = parseTgChat(fwd.key?.remoteJid || chat).chatId
			const sent = await tg().forwardMessage(chatId, fromChat, Number(fwd.key?.id || fwd.id), ex)
			return keyOf(chat, sent, undefined, ex.message_thread_id)
		}
		if (content.pin) {
			await tg().pinChatMessage(chatId, Number(content.pin.id || content.pin.key?.id), { disable_notification: true })
			return keyOf(chat, {})
		}
		if (content.unpin) {
			await tg().unpinChatMessage(chatId, Number(content.unpin.id || content.unpin.key?.id) || undefined)
			return keyOf(chat, {})
		}
		if (content.album?.length) {
			const medias = content.album.map(item => {
				const kind = item.image ? 'photo' : item.video ? 'video' : item.audio ? 'audio' : 'document'
				return { type: kind, media: mediaSource(item.image || item.video || item.audio || item.document), ...(item.caption ? { caption: formatWaText(item.caption), parse_mode: 'HTML' } : {}) }
			})
			const sent = await tg().sendMediaGroup(chatId, medias, ex)
			return keyOf(chat, Array.isArray(sent) ? sent.at(-1) : sent, undefined, ex.message_thread_id)
		}
		if (content.event) {
			const e = content.event
			return sendText(chat, [e.name, e.description, e.startTime ? new Date(Number(e.startTime) * 1000).toLocaleString('id-ID') : '', e.location?.name].filter(Boolean).join('\n'), options)
		}
		if (content.product || content.order) {
			const pr = content.product || content.order
			const text = [pr.title || pr.name, pr.description, pr.price ? `${pr.currency || ''} ${pr.price}` : ''].filter(Boolean).join('\n')
			return sendText(chat, text, { ...options, _keyboard: pr.url ? { inline_keyboard: [[{ text: 'Lihat', url: pr.url }]] } : undefined })
		}
		if (content.disappearingMessagesInChat !== undefined) {
			// Tidak ada Bot API-nya: diterima, tidak error, handler jalan terus.
			return keyOf(chat, {})
		}
		const keyboard = buttonsToKeyboard(
			content.buttons || content.templateButtons || content.interactiveButtons ||
			(content.sections ? [{ name: 'single_select', buttonParamsJson: JSON.stringify({ sections: content.sections }) }] : [])
		)
		const adReply = content.contextInfo?.externalAdReply
		const adKeyboard = !keyboard && adReply?.sourceUrl
			? { inline_keyboard: [[{ text: adReply.title || 'Sumber', url: adReply.sourceUrl }]] }
			: undefined
		const caption = content.caption || content.text || ''
		const mediaEx = {
			...ex,
			...(keyboard || adKeyboard || options._keyboard ? { reply_markup: keyboard || adKeyboard || options._keyboard } : {}),
			...(caption ? { caption: withMentions(formatWaText(caption), content.mentions).slice(0, 1024), parse_mode: 'HTML' } : {}),
			...(content.viewOnce ? { has_spoiler: true } : {})
		}
		if (content.image) return keyOf(chat, await tg().sendPhoto(chatId, mediaSource(content.image), mediaEx), undefined, mediaEx.message_thread_id)
		if (content.video && content.gifPlayback) return keyOf(chat, await tg().sendAnimation(chatId, mediaSource(content.video), mediaEx), undefined, mediaEx.message_thread_id)
		if (content.video) return keyOf(chat, await tg().sendVideo(chatId, mediaSource(content.video), { ...mediaEx, ...(content.width ? { width: content.width } : {}), ...(content.height ? { height: content.height } : {}), ...(content.seconds ? { duration: content.seconds } : {}), supports_streaming: true }), undefined, mediaEx.message_thread_id)
		if (content.audio) return keyOf(chat, content.ptt ? await tg().sendVoice(chatId, mediaSource(content.audio), mediaEx) : await tg().sendAudio(chatId, mediaSource(content.audio), mediaEx), undefined, mediaEx.message_thread_id)
		if (content.document) return keyOf(chat, await tg().sendDocument(chatId, mediaSource(content.document), mediaEx), undefined, mediaEx.message_thread_id) // fileName/mimetype ikut mediaSource
		if (content.sticker) return keyOf(chat, await tg().sendSticker(chatId, mediaSource(content.sticker), ex), undefined, mediaEx.message_thread_id)
		return sendText(chat, content.text || '', {
			...options,
			...(keyboard || adKeyboard ? { _keyboard: keyboard || adKeyboard } : {}),
			...(content.mentions ? { _mentions: content.mentions } : {}),
			...(adReply?.sourceUrl ? { _linkPreview: { url: adReply.sourceUrl, prefer_large_media: true } } : {})
		})
	}


	// relayMessage: proto WA (interactive/buttons/list/template/carousel/poll/
	// lokasi/kontak/event/invite/media) -> format Telegram.
	const relayMessage = async (chat, message, options = {}) => {
		const m = unwrapWaMessage(message)
		const chatId = parseTgChat(chat).chatId
		const ex = extra(chat, options)
		if (m.conversation || m.extendedTextMessage) {
			const text = m.conversation || m.extendedTextMessage.text || ''
			const ad = m.extendedTextMessage?.contextInfo?.externalAdReply
			const keyboard = ad?.sourceUrl ? { inline_keyboard: [[{ text: ad.title || 'Sumber', url: ad.sourceUrl }]] } : undefined
			return sendText(chat, text, { ...options, _keyboard: keyboard })
		}
		if (m.richResponseMessage) {
			const rich = richResponseToTelegram(m.richResponseMessage)
			return sendText(chat, rich.text || '[rich]', { ...options, _keyboard: rich.keyboard })
		}
		const interactive = m.interactiveMessage || m.buttonsMessage || m.templateMessage?.hydratedTemplate || m.listMessage
		if (interactive) {
			if (interactive.carouselMessage?.cards?.length) {
				let last
				for (const card of interactive.carouselMessage.cards) last = await relayMessage(chat, { interactiveMessage: card }, options)
				return last
			}
			const header = interactive.header || {}
			const body = interactive.body?.text || interactive.contentText || interactive.description || interactive.text || ''
			const footer = interactive.footer?.text || interactive.footerText || ''
			const title = header.title || interactive.title || ''
			const buttons =
				interactive.nativeFlowMessage?.buttons ||
				interactive.buttons ||
				interactive.hydratedButtons ||
				(interactive.sections ? [{ name: 'single_select', buttonParamsJson: JSON.stringify({ sections: interactive.sections }) }] : [])
			const keyboard = buttonsToKeyboard(buttons)
			const text = [title, body, footer].filter(Boolean).join('\n\n')
			if (header.imageMessage?.url || header.videoMessage?.url || header.documentMessage?.url) {
				const kind = header.imageMessage ? 'image' : header.videoMessage ? 'video' : 'document'
				return sendMessage(chat, { [kind]: { url: header[`${kind}Message`].url }, caption: text }, { ...options, _keyboard: keyboard })
			}
			return sendText(chat, text || ' ', { ...options, _keyboard: keyboard })
		}
		const poll = m.pollCreationMessage || m.pollCreationMessageV2 || m.pollCreationMessageV3 || m.pollCreationMessageV6
		if (poll) {
			return sendMessage(chat, { poll: { name: poll.name, values: (poll.options || []).map(o => o.optionName || o.text), selectableCount: poll.selectableOptionsCount } }, options)
		}
		if (m.locationMessage || m.liveLocationMessage) {
			const l = m.locationMessage || m.liveLocationMessage
			return sendMessage(chat, { location: { degreesLatitude: l.degreesLatitude, degreesLongitude: l.degreesLongitude, name: l.name, address: l.address } }, options)
		}
		if (m.contactMessage || m.contactsArrayMessage) {
			const contacts = m.contactsArrayMessage?.contacts || [m.contactMessage]
			return sendMessage(chat, { contacts: { contacts } }, options)
		}
		if (m.groupInviteMessage) {
			const g = m.groupInviteMessage
			return sendText(chat, g.caption || g.groupName || 'Undangan grup', {
				...options,
				_keyboard: g.inviteCode ? { inline_keyboard: [[{ text: 'Gabung', url: `https://chat.whatsapp.com/${g.inviteCode}` }]] } : undefined
			})
		}
		if (m.eventMessage || m.eventInviteMessage) {
			const e = m.eventMessage || m.eventInviteMessage
			return sendText(chat, [e.name, e.description, e.startTime ? new Date(Number(e.startTime) * 1000).toLocaleString('id-ID') : ''].filter(Boolean).join('\n'), options)
		}
		if (m.reactionMessage) {
			return sendMessage(chat, { react: { key: m.reactionMessage.key, text: m.reactionMessage.text } }, options)
		}
		if (m.protocolMessage) {
			const p = m.protocolMessage
			if (p.type === 14 || p.editedMessage) return sendText(chat, unwrapWaMessage(p.editedMessage || {}).conversation || '', options)
			if (p.key) return sendMessage(chat, { delete: p.key }, options)
		}
		if (m.pinInChatMessage) {
			await tg().pinChatMessage(chatId, Number(m.pinInChatMessage.key?.id))
			return keyOf(chat, {})
		}
		for (const kind of ['image', 'video', 'audio', 'document', 'sticker']) {
			const inner = m[`${kind}Message`]
			if (inner) {
				// Media WA terenkripsi tidak bisa diambil Telegram: fallback caption/thumbnail.
				if (inner.url && !String(inner.url).includes('mmg.whatsapp.net')) {
					return sendMessage(chat, { [kind]: { url: inner.url }, caption: inner.caption || '' }, options)
				}
				return sendText(chat, inner.caption || inner.fileName || `[${kind}]`, options)
			}
		}
		if (m.productMessage || m.orderMessage) {
			const pr = m.productMessage?.product || m.orderMessage || {}
			return sendMessage(chat, { product: { title: pr.title, description: pr.description, price: pr.priceAmount1000 ? pr.priceAmount1000 / 1000 : pr.totalAmount1000 ? pr.totalAmount1000 / 1000 : '', currency: pr.currencyCode, url: pr.url } }, options)
		}
		if (m.albumMessage) {
			const items = (m.albumMessage.expectedImageCount || 0) + (m.albumMessage.expectedVideoCount || 0)
			return sendText(chat, m.albumMessage.caption || `[album ${items} media]`, options)
		}
		if (m.stickerPackMessage) return sendText(chat, m.stickerPackMessage.name || '[sticker pack]', options)
		const responseText =
			m.buttonsResponseMessage?.selectedDisplayText ||
			m.listResponseMessage?.title ||
			m.templateButtonReplyMessage?.selectedDisplayText ||
			m.interactiveResponseMessage?.body?.text ||
			m.pollUpdateMessage?.pollCreationMessageKey?.id ||
			m.requestPhoneNumberMessage?.text ||
			m.paymentInviteMessage?.noteMessage?.extendedTextMessage?.text ||
			m.invoiceMessage?.note ||
			m.scheduledCallCreationMessage?.title ||
			m.keepInChatMessage?.key?.id
		if (responseText) return sendText(chat, String(responseText), options)
		// Format proto apa pun yang belum dikenal: ambil teks pertama
		// yang ketemu, jangan sampai handler crash / pesan hilang.
		const anyText = JSON.stringify(m).match(/"(?:text|caption|title|description|name|contentText)":"([^"]+)"/)?.[1]
		return sendText(chat, anyText || '[pesan]', options)
	}

	// Ekstra di luar Baileys (diizinkan fgsi): Meta AI rich di
	// Telegram jadi teks terformat, sama kayak lib/telegram.js
	// kemarin. Terima teks biasa atau objek richResponse.
	const sendMessageMetaAI = async (chat, text, options = {}) => {
		if (text && typeof text === 'object')
			return sendMessage(chat, { richResponse: text.richResponseMessage || text }, options)
		return sendText(chat, String(text ?? ''), options)
	}

	return Object.assign(sock, {
		sendMessage,
		sendMessageMetaAI,
		sendMetaAI: sendMessageMetaAI,
		relayMessage,
		relayMessages: async (chat, messages, options = {}) => {
			let last
			for (const m of messages || []) last = await relayMessage(chat, m, options)
			return last
		}
	})
}

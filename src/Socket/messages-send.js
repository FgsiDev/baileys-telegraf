import { makeGroupsSocket } from './groups.js'
import { parseTgChat } from '../WABinary/jid-utils.js'
import { buttonsToKeyboard, formatWaText, unwrapWaMessage } from '../Utils/messages.js'
import { chunk } from '../Utils/generics.js'

// makeMessagesSocket — sendMessage / relayMessage sama kayak Baileys
// src/Socket/messages-send.ts, isinya diterjemahkan ke Bot API Telegram.
export const makeMessagesSocket = (config, onBot) => {
	const sock = makeGroupsSocket(config, onBot)
	const tg = () => {
		if (!sock.telegram) throw new Error('Telegram belum launch')
		return sock.telegram
	}
	const extra = (chat, options = {}) => ({
		...(sock.threads.get(String(options.quoted?.key?.id || '')) ? { message_thread_id: sock.threads.get(String(options.quoted.key.id)) } : {}),
		...(options.quoted?.key?.id || options.quoted?.id
			? { reply_parameters: { message_id: Number(options.quoted.key?.id || options.quoted.id) } }
			: {}),
	})
	const mediaSource = v => {
		if (!v) return v
		if (Buffer.isBuffer(v)) return { source: v }
		if (v.url) return v.url
		if (v.source) return v
		return v
	}
	const keyOf = (chat, sent, message) => ({
		key: { remoteJid: chat, fromMe: true, id: String(sent?.message_id || '') },
		messageTimestamp: sent?.date || Math.floor(Date.now() / 1000),
		pushName: sock.user?.name || '',
		broadcast: false,
		message: message || { conversation: sent?.text || sent?.caption || '' }
	})

	const sendText = async (chat, text, options = {}) => {
		let last
		for (const part of chunk(String(text ?? '').match(/[\s\S]{1,4096}/g) || [''], 1)) {
			last = await tg().sendMessage(parseTgChat(chat).chatId, formatWaText(part[0] ?? part), {
				parse_mode: 'HTML',
				...extra(chat, options),
				...(options._keyboard ? { _keyboard: options._keyboard } : {})
			})
		}
		return keyOf(chat, last)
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
		if (content.poll) {
			const sent = await tg().sendPoll(chatId, content.poll.name, (content.poll.values || []).map(v => ({ text: String(v) })), {
				is_anonymous: false,
				allows_multiple_answers: (content.poll.selectableCount || 1) > 1,
				...ex
			})
			return keyOf(chat, sent)
		}
		if (content.location) {
			const sent = content.location.name
				? await tg().sendVenue(chatId, content.location.degreesLatitude, content.location.degreesLongitude, content.location.name, content.location.address || '', ex)
				: await tg().sendLocation(chatId, content.location.degreesLatitude, content.location.degreesLongitude, ex)
			return keyOf(chat, sent)
		}
		if (content.contacts) {
			let last
			for (const c of content.contacts.contacts || []) {
				const tel = (c.vcard || '').match(/TEL[^:]*:([+\d ]+)/)?.[1] || ''
				last = await tg().sendContact(chatId, tel, c.displayName || 'Kontak', ex)
			}
			return keyOf(chat, last)
		}
		const keyboard = buttonsToKeyboard(content.buttons || content.templateButtons || (content.sections ? [{ name: 'single_select', buttonParamsJson: JSON.stringify({ sections: content.sections }) }] : []))
		const caption = content.caption || content.text || ''
		const mediaEx = { ...ex, ...(keyboard || options._keyboard ? { _keyboard: keyboard || options._keyboard } : {}), ...(caption ? { caption: formatWaText(caption).slice(0, 1024), parse_mode: 'HTML' } : {}) }
		if (content.image) return keyOf(chat, await tg().sendPhoto(chatId, mediaSource(content.image), mediaEx))
		if (content.video) return keyOf(chat, await tg().sendVideo(chatId, mediaSource(content.video), mediaEx))
		if (content.audio) return keyOf(chat, content.ptt ? await tg().sendVoice(chatId, mediaSource(content.audio), mediaEx) : await tg().sendAudio(chatId, mediaSource(content.audio), mediaEx))
		if (content.document) return keyOf(chat, await tg().sendDocument(chatId, mediaSource(content.document), mediaEx))
		if (content.sticker) return keyOf(chat, await tg().sendSticker(chatId, mediaSource(content.sticker), ex))
		return sendText(chat, content.text || '', { ...options, ...(keyboard ? { _keyboard: keyboard } : {}) })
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
		return sendText(chat, m.conversation || '[pesan]', options)
	}

	return Object.assign(sock, {
		sendMessage,
		relayMessage,
		relayMessages: async (chat, messages, options = {}) => {
			let last
			for (const m of messages || []) last = await relayMessage(chat, m, options)
			return last
		}
	})
}

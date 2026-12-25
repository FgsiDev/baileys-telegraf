import { makeSocket } from './socket.js'
import { parseTgChat } from '../WABinary/jid-utils.js'

// makeChatsSocket — sama kayak Baileys src/Socket/chats.ts.
// Yang tidak ada di Bot API (archive/mute/label/privacy/kontak)
// diakalin catat lokal di socket + event Baileys yang sama,
// jadi handler tetap jalan tanpa cabang platform.
export const makeChatsSocket = (config, onBot) => {
	const sock = makeSocket(config, onBot)
	const tg = () => {
		if (!sock.telegram) throw new Error('Telegram belum launch')
		return sock.telegram
	}
	const contacts = new Map()
	const labels = new Map()
	const privacySet = (key, value) => {
		sock.privacy[key] = value
		return true
	}
	return Object.assign(sock, {
		contacts,
		labels,
		chatModify: async (mod, chat, _lastMessages) => {
			const chatId = parseTgChat(chat).chatId
			if (mod?.pin) return tg().pinChatMessage(chatId, Number(mod.pin), { disable_notification: true })
			if (mod?.unpin) return tg().unpinChatMessage(chatId)
			if (mod?.delete) {
				sock.chatsSeen.delete(chat)
				sock.ev.emit('chats.delete', [chat])
				return true
			}
			if (mod?.clear) return true
			const update = { id: chat }
			if ('archive' in (mod || {})) update.archived = !!mod.archive
			if ('mute' in (mod || {})) update.muteEndTime = mod.mute ? Date.now() + Number(mod.mute) : 0
			if ('markRead' in (mod || {})) update.unreadCount = mod.markRead ? 0 : 1
			if (mod?.star) update.starred = mod.star
			sock.chatsSeen.set(chat, { ...(sock.chatsSeen.get(chat) || { id: chat }), ...update })
			sock.ev.emit('chats.update', [update])
			return true
		},
		addOrEditContact: async (jid, contact) => {
			const c = { id: jid, name: contact?.fullName || contact?.firstName || '', notify: contact?.firstName || '' }
			contacts.set(jid, c)
			sock.ev.emit('contacts.upsert', [c])
			return c
		},
		removeContact: async jid => {
			contacts.delete(jid)
			sock.ev.emit('contacts.update', [{ id: jid, name: '', notify: '' }])
			return true
		},
		addLabel: async (_jid, label) => {
			labels.set(label?.id || label?.name, label)
			sock.ev.emit('labels.edit', { label })
			return label
		},
		addChatLabel: async (jid, labelId) => {
			sock.ev.emit('labels.association', { type: 'add', association: { type: 'label_jid', chatId: jid, labelId } })
			return true
		},
		removeChatLabel: async (jid, labelId) => {
			sock.ev.emit('labels.association', { type: 'remove', association: { type: 'label_jid', chatId: jid, labelId } })
			return true
		},
		resyncAppState: async () => {},
		fetchPrivacySettings: async () => ({ ...sock.privacy }),
		updatePrivacySetting: async (key, value) => privacySet(key, value),
		updateLastSeenPrivacy: async value => privacySet('last', value),
		updateOnlinePrivacy: async value => privacySet('online', value),
		updateProfilePicturePrivacy: async value => privacySet('profile', value),
		updateStatusPrivacy: async value => privacySet('status', value),
		updateReadReceiptsPrivacy: async value => privacySet('readreceipts', value),
		updateGroupsAddPrivacy: async value => privacySet('groupadd', value),
		updateDefaultDisappearingMode: async seconds => privacySet('disappearing_mode', seconds),
		fetchDisappearingDuration: async () => Number(sock.privacy.disappearing_mode || 0)
	})
}

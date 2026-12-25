import { makeSocket } from './socket.js'
import { parseTgChat } from '../WABinary/jid-utils.js'
import { unsupported } from '../Utils/generics.js'

// makeChatsSocket — sama kayak Baileys src/Socket/chats.ts.
export const makeChatsSocket = (config, onBot) => {
	const sock = makeSocket(config, onBot)
	const tg = () => {
		if (!sock.telegram) throw new Error('Telegram belum launch')
		return sock.telegram
	}
	return Object.assign(sock, {
		chatModify: async (mod, chat) => {
			if (mod?.pin) return tg().pinChatMessage(parseTgChat(chat).chatId, Number(mod.pin))
			if (mod?.unpin) return tg().unpinChatMessage(parseTgChat(chat).chatId)
			return true
		},
		archiveChat: async () => true,
		unarchiveChat: async () => true,
		star: async () => true,
		addOrEditContact: unsupported('addOrEditContact'),
		removeContact: unsupported('removeContact'),
		addLabel: unsupported('addLabel'),
		addChatLabel: unsupported('addChatLabel'),
		removeChatLabel: unsupported('removeChatLabel'),
		resyncAppState: async () => {},
		fetchPrivacySettings: async () => ({}),
		updatePrivacySetting: unsupported('updatePrivacySetting'),
		setStatus: async status => sock.updateProfileStatus(status)
	})
}

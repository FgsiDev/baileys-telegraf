import { makeChatsSocket } from './chats.js'
import { parseTgChat, tgRemoteJid, threadExtra } from '../WABinary/jid-utils.js'

// makeGroupsSocket — sama kayak Baileys src/Socket/groups.ts.
export const makeGroupsSocket = (config, onBot) => {
	const sock = makeChatsSocket(config, onBot)
	const tg = () => {
		if (!sock.telegram) throw new Error('Telegram belum launch')
		return sock.telegram
	}
	const cache = new Map()

	const groupMetadata = async chat => {
		const { chatId } = parseTgChat(chat)
		if (cache.has(chatId)) return cache.get(chatId)
		const info = await tg().getChat(chatId)
		const admins = await tg().getChatAdministrators(chatId).catch(() => [])
		const participants = admins.map(a => ({
			id: `${a.user.id}@telegram`,
			admin: a.status === 'creator' ? 'superadmin' : 'admin',
			name: [a.user.first_name, a.user.last_name].filter(Boolean).join(' ')
		}))
		const meta = {
			id: tgRemoteJid(chatId),
			subject: info.title || '',
			desc: info.description || '',
			owner: participants.find(p => p.admin === 'superadmin')?.id,
			participants,
			size: info.member_count,
			isForum: !!info.is_forum,
			inviteLink: info.invite_link,
			username: info.username,
			announce: false,
			restrict: false
		}
		cache.set(chatId, meta)
		setTimeout(() => cache.delete(chatId), 60_000).unref?.()
		return meta
	}

	return Object.assign(sock, {
		groupMetadata,
		groupFetchAllParticipating: async () => ({}),
		groupCreate: async (subject, participants = []) => {
			throw new Error('groupCreate tidak didukung Bot API Telegram: buat grup manual lalu masukkan bot')
		},
		groupLeave: async chat => tg().leaveChat(parseTgChat(chat).chatId),
		groupUpdateSubject: async (chat, subject) => tg().setChatTitle(parseTgChat(chat).chatId, subject),
		groupUpdateDescription: async (chat, desc) => tg().setChatDescription(parseTgChat(chat).chatId, desc),
		groupSettingUpdate: async (chat, setting) => {
			const chatId = parseTgChat(chat).chatId
			if (setting === 'announcement' || setting === 'locked') {
				return tg().setChatPermissions(chatId, { can_send_messages: false })
			}
			return tg().setChatPermissions(chatId, { can_send_messages: true, can_send_polls: true, can_send_other_messages: true })
		},
		groupToggleEphemeral: async () => true,
		groupParticipantsUpdate: async (chat, participants, action) => {
			const chatId = parseTgChat(chat).chatId
			const out = []
			for (const p of participants || []) {
				const userId = String(p).split('@')[0]
				try {
					if (action === 'remove') await tg().banChatMember(chatId, userId)
					else if (action === 'promote') await tg().promoteChatMember(chatId, userId, { can_manage_chat: true, can_delete_messages: true, can_invite_users: true })
					else if (action === 'demote') await tg().promoteChatMember(chatId, userId, { can_manage_chat: false })
					else if (action === 'add') throw new Error('add member tidak didukung Bot API Telegram')
					out.push({ status: '200', jid: p })
				} catch (e) {
					out.push({ status: '403', jid: p, error: e.message })
				}
			}
			return out
		},
		groupInviteCode: async chat => {
			const chatId = parseTgChat(chat).chatId
			const info = await tg().getChat(chatId).catch(() => null)
			if (info?.invite_link) return info.invite_link
			if (info?.username) return `https://t.me/${info.username}`
			return tg().exportChatInviteLink(chatId)
		},
		groupRevokeInvite: async chat => tg().exportChatInviteLink(parseTgChat(chat).chatId),
		groupAcceptInvite: async () => {
			throw new Error('groupAcceptInvite tidak didukung Bot API Telegram')
		},
		groupRequestParticipantsList: async () => [],
		groupRequestParticipantsUpdate: async () => [],
		// Forum topic (bot harus admin + Manage Topics)
		createForumTopic: async (chat, name, options = {}) => {
			const topic = await tg().createForumTopic(parseTgChat(chat).chatId, name, options)
			return { ...topic, chat: tgRemoteJid(parseTgChat(chat).chatId), threadId: topic.message_thread_id, tgChat: `tg:${parseTgChat(chat).chatId}:${topic.message_thread_id}` }
		},
		editForumTopic: async (chat, name) => tg().editForumTopic(parseTgChat(chat).chatId, threadExtra(chat).message_thread_id, { name }),
		closeForumTopic: async chat => tg().closeForumTopic(parseTgChat(chat).chatId, threadExtra(chat).message_thread_id),
		reopenForumTopic: async chat => tg().reopenForumTopic(parseTgChat(chat).chatId, threadExtra(chat).message_thread_id),
		deleteForumTopic: async chat => tg().deleteForumTopic(parseTgChat(chat).chatId, threadExtra(chat).message_thread_id),
		unpinAllForumTopicMessages: async chat => tg().unpinAllForumTopicMessages(parseTgChat(chat).chatId, threadExtra(chat).message_thread_id),
		editGeneralForumTopic: async (chat, name) => tg().editGeneralForumTopic(parseTgChat(chat).chatId, name),
		closeGeneralForumTopic: async chat => tg().closeGeneralForumTopic(parseTgChat(chat).chatId),
		reopenGeneralForumTopic: async chat => tg().reopenGeneralForumTopic(parseTgChat(chat).chatId),
		hideGeneralForumTopic: async chat => tg().hideGeneralForumTopic(parseTgChat(chat).chatId),
		unhideGeneralForumTopic: async chat => tg().unhideGeneralForumTopic(parseTgChat(chat).chatId)
	})
}

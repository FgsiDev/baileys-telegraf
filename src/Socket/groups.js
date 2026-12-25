import { makeChatsSocket } from './chats.js'
import { parseTgChat, tgRemoteJid } from '../WABinary/jid-utils.js'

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
			admin: a.status === 'creator' ? 'superadmin' : 'admin'
		}))
		const meta = {
			id: tgRemoteJid(chatId),
			subject: info.title || '',
			subjectOwner: participants.find(p => p.admin === 'superadmin')?.id,
			size: info.member_count,
			owner: participants.find(p => p.admin === 'superadmin')?.id,
			desc: info.description || '',
			restrict: false,
			announce: false,
			participants
		}
		cache.set(chatId, meta)
		sock.groupsSeen.set(meta.id, meta)
		setTimeout(() => cache.delete(chatId), 60_000).unref?.()
		return meta
	}

	return Object.assign(sock, {
		groupMetadata,
		groupFetchAllParticipating: async () => Object.fromEntries(sock.groupsSeen),
		groupGetInviteInfo: async code => {
			const info = await tg().getChat(code).catch(() => null)
			if (!info) throw new Error('groupGetInviteInfo: invite tidak ditemukan / bot bukan member')
			return { id: tgRemoteJid(info.id), subject: info.title || '', desc: info.description || '', size: info.member_count, participants: [] }
		},
		groupJoinApprovalMode: async (chat, mode) => {
			// Bot API tidak ada toggle-nya: catat lokal, join request
			// tetap masuk lewat event group.join-request.
			sock.groupsSeen.set(chat, { ...(sock.groupsSeen.get(chat) || { id: chat }), joinApprovalMode: mode })
			return true
		},
		groupMemberAddMode: async (chat, mode) => {
			sock.groupsSeen.set(chat, { ...(sock.groupsSeen.get(chat) || { id: chat }), memberAddMode: mode })
			return true
		},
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
		groupRequestParticipantsList: async () => [...(sock.joinRequests?.values() || [])],
		groupRequestParticipantsUpdate: async (chat, participants, action) => {
			const chatId = parseTgChat(chat).chatId
			const out = []
			for (const participant of participants || []) {
				const userId = String(participant).split('@')[0]
				try {
					if (action === 'approve') await tg().approveChatJoinRequest(chatId, userId)
					else await tg().declineChatJoinRequest(chatId, userId)
					sock.joinRequests?.delete(`${chat}:${participant}`)
					out.push({ status: '200', jid: participant })
				} catch (e) {
					out.push({ status: '403', jid: participant, error: e.message })
				}
			}
			return out
		}
	})
}

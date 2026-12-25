// Config adapter cuma dua: token + allowedUpdates.
export const DEFAULT_CONNECTION_CONFIG = {
	token: '',
	allowedUpdates: [
		'message', 'edited_message', 'channel_post', 'edited_channel_post',
		'callback_query', 'my_chat_member', 'chat_member', 'chat_join_request',
		'message_reaction', 'message_reaction_count', 'poll', 'poll_answer'
	]
}

export const TELEGRAM_LIMITS = {
	text: 4096,
	caption: 1024,
	callbackData: 64
}

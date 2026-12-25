// Config adapter cuma dua: token + allowedUpdates. Tidak ada owner,
// prefix, public, commands, plugins, platformText, atau apa pun lagi —
// itu urusan handler/simple.js di atasnya, bukan adapter.
export const DEFAULT_CONNECTION_CONFIG = {
	token: '',
	allowedUpdates: ['message', 'edited_message', 'callback_query', 'my_chat_member', 'message_reaction']
}

export const TELEGRAM_LIMITS = {
	text: 4096,
	caption: 1024,
	callbackData: 64
}

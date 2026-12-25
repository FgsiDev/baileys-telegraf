// Sama seperti Baileys: DEFAULT_CONNECTION_CONFIG digabung dengan config user
// di Socket/index.js. Bedanya cuma isi: ini Telegram, bukan WhatsApp.
export const DEFAULT_CONNECTION_CONFIG = {
	adapters: [],
	token: '',
	ownerIds: [],
	public: false,
	anonymousAdminOwner: false,
	commands: [],
	plugins: [],
	platformText: '',
	prefixes: ['.', '!', '#', '/', '+'],
	logger: console,
	browser: ['baileys-telegraf', 'Telegraf', '1.0.0'],
	printQRInTerminal: false,
	syncFullHistory: false,
	markOnlineOnConnect: true,
	allowedUpdates: ['message', 'edited_message', 'callback_query', 'my_chat_member', 'message_reaction']
}

export const TELEGRAM_LIMITS = {
	text: 4096,
	caption: 1024,
	commands: 100,
	callbackData: 64
}

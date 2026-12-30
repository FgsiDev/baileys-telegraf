// Config adapter cuma token + allowedUpdates + dropPendingUpdates +
// apiRoot + apiId + apiHash. 3 mode: token saja = resmi;
// +apiRoot = server lokal sudah jalan; +apiId/apiHash = server
// lokal di-download + dijalankan otomatis (file >20MB bisa).
// (dropPendingUpdates: true = update lama yang belum ke-confirm
// dibuang pas launch, jadi pesan lama tidak ke-replay tiap restart).
export const DEFAULT_CONNECTION_CONFIG = {
	token: '',
	allowedUpdates: [
		'message', 'edited_message', 'channel_post', 'edited_channel_post',
		'callback_query', 'my_chat_member', 'chat_member', 'chat_join_request',
		'message_reaction', 'message_reaction_count', 'poll', 'poll_answer'
	],
	dropPendingUpdates: false,
	apiRoot: '',
	apiId: '',
	apiHash: '',
	// Umur maksimal file media server lokal (hari), 0 = tidak dibersihkan.
	fileMaxAgeDays: 1
}

export const TELEGRAM_LIMITS = {
	text: 4096,
	caption: 1024,
	callbackData: 64
}

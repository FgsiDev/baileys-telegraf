// Adapter Telegraf — instance dibuat dulu, lalu dihubungkan ke
// makeWASocket lewat opsi adapters:
//
//   const telegrafB = new TelegrafAdapter({ token })
//   const conn = makeWASocket({ adapters: [telegrafB] })
//
// Config cuma token + allowedUpdates + dropPendingUpdates + apiRoot
// + apiId + apiHash, opsi lain dibuang. 3 mode jalur Telegram:
// 1. token saja            = api.telegram.org resmi (file <=20MB)
// 2. token + apiRoot       = Local Bot API Server sudah jalan sendiri
// 3. token + apiId/apiHash = library download + jalanin server lokal
//    otomatis (apiRoot default http://localhost:8081, file >20MB bisa)
// conn.ev event-nya sama kayak WhiskeySockets/Baileys dan pesan
// masuknya WAMessage mentah, tanpa field tambahan apa pun.
export class TelegrafAdapter {
	constructor(options = {}) {
		this.name = 'telegraf'
		this.platform = 'telegram'
		this.options = {}
		if (options.token !== undefined) this.options.token = options.token
		if (options.allowedUpdates !== undefined) this.options.allowedUpdates = options.allowedUpdates
		if (options.dropPendingUpdates !== undefined) this.options.dropPendingUpdates = options.dropPendingUpdates === true
		if (options.apiRoot !== undefined) this.options.apiRoot = options.apiRoot
		if (options.apiId !== undefined) this.options.apiId = options.apiId
		if (options.apiHash !== undefined) this.options.apiHash = options.apiHash
		if (options.fileMaxAgeDays !== undefined) this.options.fileMaxAgeDays = options.fileMaxAgeDays
	}
	apply(config = {}) {
		const out = { platform: 'telegram' }
		const token = this.options.token ?? config.token
		const allowedUpdates = this.options.allowedUpdates ?? config.allowedUpdates
		const dropPendingUpdates = this.options.dropPendingUpdates ?? config.dropPendingUpdates
		const apiRoot = this.options.apiRoot ?? config.apiRoot
		const apiId = this.options.apiId ?? config.apiId
		const apiHash = this.options.apiHash ?? config.apiHash
		const fileMaxAgeDays = this.options.fileMaxAgeDays ?? config.fileMaxAgeDays
		if (token !== undefined) out.token = token
		if (allowedUpdates !== undefined) out.allowedUpdates = allowedUpdates
		if (dropPendingUpdates !== undefined) out.dropPendingUpdates = dropPendingUpdates === true
		if (apiRoot !== undefined) out.apiRoot = apiRoot
		if (apiId !== undefined) out.apiId = apiId
		if (apiHash !== undefined) out.apiHash = apiHash
		if (fileMaxAgeDays !== undefined) out.fileMaxAgeDays = fileMaxAgeDays
		return out
	}
}
export const BaileysTelegraf = TelegrafAdapter
export const TelegrafB = TelegrafAdapter
export const telegraf = options => new TelegrafAdapter(options || {})
telegraf.adapterName = 'telegraf'
export default telegraf

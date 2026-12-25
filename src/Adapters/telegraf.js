// Adapter Telegraf — instance dibuat dulu, lalu dihubungkan ke
// makeWASocket lewat opsi adapters:
//
//   const telegrafB = new TelegrafAdapter({ token })
//   const conn = makeWASocket({ adapters: [telegrafB] })
//
// Config cuma token + allowedUpdates, opsi lain dibuang.
// conn.ev event-nya sama kayak WhiskeySockets/Baileys dan pesan
// masuknya WAMessage mentah, tanpa field tambahan apa pun.
export class TelegrafAdapter {
	constructor(options = {}) {
		this.name = 'telegraf'
		this.platform = 'telegram'
		this.options = {}
		if (options.token !== undefined) this.options.token = options.token
		if (options.allowedUpdates !== undefined) this.options.allowedUpdates = options.allowedUpdates
	}
	apply(config = {}) {
		const out = { platform: 'telegram' }
		const token = this.options.token ?? config.token
		const allowedUpdates = this.options.allowedUpdates ?? config.allowedUpdates
		if (token !== undefined) out.token = token
		if (allowedUpdates !== undefined) out.allowedUpdates = allowedUpdates
		return out
	}
}
export const BaileysTelegraf = TelegrafAdapter
export const TelegrafB = TelegrafAdapter
export const telegraf = options => new TelegrafAdapter(options || {})
telegraf.adapterName = 'telegraf'
export default telegraf

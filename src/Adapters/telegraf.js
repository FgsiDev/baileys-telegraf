// Adapter Telegraf — dibuat sebagai instance, lalu dihubungkan ke
// makeWASocket (WhatsApp) atau makeWASocket adapter ini sendiri:
//
//   const telegrafB = new TelegrafAdapter({ token })
//   const conn = makeWASocket({ auth, adapters: [telegrafB] })
//
// Config cuma token + allowedUpdates. Tanpa owner, tanpa prefix,
// tanpa public/commands/plugins/platformText — opsi lain yang
// dikasih dibuang, tidak disimpan. Owner/prefix itu urusan
// handler/simple.js, adapter cuma kasih pesan raw format WhatsApp.
// Di fork Baileys fgsi itu WhatsApp + Telegram satu conn; di repo ini
// (tanpa WhatsApp) conn-nya Telegram saja. Dua-duanya event + function
// sama kayak Baileys, pesan masuk raw bentuk WAMessage, jadi
// serialize/simple.js lama jalan tanpa konfigurasi platform.
// Adapter lain (discord, dst) tinggal ikut bentuk yang sama:
// { name, platform, options, apply(config) }
export class TelegrafAdapter {
	constructor(options = {}) {
		this.name = 'telegraf'
		this.platform = 'telegram'
		this.options = {}
		if (options.token !== undefined) this.options.token = options.token
		if (options.allowedUpdates !== undefined) this.options.allowedUpdates = options.allowedUpdates
	}
	apply(config = {}) {
		// Yang diteruskan cuma token + allowedUpdates, sisanya dibuang.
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
// Factory tetap jalan: adapters: [telegraf] / [telegraf({ token })]
export const telegraf = options => new TelegrafAdapter(options || {})
telegraf.adapterName = 'telegraf'
export default telegraf

// Adapter Telegraf — dibuat sebagai instance, lalu dihubungkan ke
// makeWASocket (WhatsApp) atau makeWASocket adapter ini sendiri:
//
//   const telegrafB = new TelegrafAdapter({ token, ownerIds })
//   const conn = makeWASocket({ auth, adapters: [telegrafB] })
//
// Di fork Baileys fgsi itu WhatsApp + Telegram satu conn; di repo ini
// (tanpa WhatsApp) conn-nya Telegram saja. Dua-duanya event + function
// sama kayak Baileys, pesan masuk raw bentuk WAMessage, jadi
// serialize/simple.js lama jalan tanpa konfigurasi platform.
// Adapter lain (discord, dst) tinggal ikut bentuk yang sama:
// { name, platform, options, apply(config), create(config) }
export class TelegrafAdapter {
	constructor(options = {}) {
		this.name = 'telegraf'
		this.platform = 'telegram'
		this.options = options
	}
	apply(config = {}) {
		return { ...config, ...this.options, platform: 'telegram' }
	}
}
export const BaileysTelegraf = TelegrafAdapter
export const TelegrafB = TelegrafAdapter
// Factory lama tetap jalan: adapters: [telegraf] / [telegraf({ token })]
export const telegraf = options => new TelegrafAdapter(options || {})
telegraf.adapterName = 'telegraf'
export default telegraf

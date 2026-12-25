import { DEFAULT_CONNECTION_CONFIG } from '../Defaults/index.js'
import { makeMessagesRecvSocket } from './messages-recv.js'

// makeWASocket — cara pakai sama kayak Baileys pada umumnya, bedanya
// ada opsi baru: adapters: [telegrafB]
//   const telegrafB = new TelegrafAdapter({ token })
//   const conn = makeWASocket({ adapters: [telegrafB] })
// Config adapter cuma token + allowedUpdates; opsi lain dibuang.
const makeWASocket = (config = {}) => {
	const adapters = config.adapters || []
	if (!adapters.length) {
		throw new Error('adapters kosong: pasang adapter dulu, mis. adapters: [telegraf]')
	}
	let newConfig = { ...DEFAULT_CONNECTION_CONFIG }
	// token/allowedUpdates boleh juga di makeWASocket langsung,
	// adapter yang menang kalau dua-duanya diisi.
	if (config.token !== undefined) newConfig.token = config.token
	if (config.allowedUpdates !== undefined) newConfig.allowedUpdates = config.allowedUpdates
	for (const adapter of adapters) {
		if (adapter === 'telegraf') {
			newConfig = { ...newConfig, platform: 'telegram' }
		} else if (typeof adapter === 'function' && adapter.adapterName === 'telegraf') {
			newConfig = { ...DEFAULT_CONNECTION_CONFIG, ...adapter().apply(newConfig) }
		} else if (adapter?.apply) {
			// instance TelegrafAdapter / descriptor
			newConfig = { ...DEFAULT_CONNECTION_CONFIG, ...adapter.apply(newConfig) }
		} else {
			throw new Error(`adapter tidak dikenal: ${adapter?.name || adapter}`)
		}
	}
	if (newConfig.platform !== 'telegram') {
		throw new Error('adapter ini cuma Telegram: adapters: [telegraf]')
	}
	return makeMessagesRecvSocket(newConfig)
}

export default makeWASocket

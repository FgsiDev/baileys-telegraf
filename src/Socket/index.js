import { DEFAULT_CONNECTION_CONFIG } from '../Defaults/index.js'
import { makeMessagesRecvSocket } from './messages-recv.js'

// makeWASocket — cara pakai sama kayak Baileys pada umumnya, bedanya
// ada opsi baru: adapters: [telegrafB]
//   const telegrafB = new TelegrafAdapter({ token, ownerIds })
//   const conn = makeWASocket({ adapters: [telegrafB] })
const makeWASocket = (config = {}) => {
	let newConfig = { ...DEFAULT_CONNECTION_CONFIG, ...config }
	const adapters = config.adapters || []
	if (!adapters.length) {
		throw new Error('adapters kosong: pasang adapter dulu, mis. adapters: [telegraf]')
	}
	for (const adapter of adapters) {
		if (adapter === 'telegraf') {
			newConfig.platform = 'telegram'
		} else if (typeof adapter === 'function' && adapter.adapterName === 'telegraf') {
			newConfig = adapter().apply(newConfig)
		} else if (adapter?.apply) { // instance TelegrafAdapter / descriptor
			newConfig = adapter.apply(newConfig)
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

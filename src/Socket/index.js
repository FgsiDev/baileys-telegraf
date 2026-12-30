import { DEFAULT_CONNECTION_CONFIG } from '../Defaults/index.js'
import { makeMessagesRecvSocket } from './messages-recv.js'

// makeWASocket — cara pakai sama kayak Baileys pada umumnya.
// Repo ini tersendiri (pisah dari Baileys WhatsApp), jadi adapter
// tidak wajib: token langsung juga bisa.
//   const conn = makeWASocket({ token })
// atau pakai instance adapter:
//   const telegrafB = new TelegrafAdapter({ token })
//   const conn = makeWASocket({ adapters: [telegrafB] })
// Config cuma token + allowedUpdates + dropPendingUpdates + apiRoot
// + apiId + apiHash; opsi lain dibuang.
const makeWASocket = (config = {}) => {
	const adapters = config.adapters || []
	if (!adapters.length && !config.token) {
		throw new Error('token kosong: makeWASocket({ token }) atau adapters: [telegrafB]')
	}
	let newConfig = { ...DEFAULT_CONNECTION_CONFIG }
	// Semua config boleh juga di makeWASocket langsung,
	// adapter yang menang kalau dua-duanya diisi.
	if (config.token !== undefined) newConfig.token = config.token
	if (config.allowedUpdates !== undefined) newConfig.allowedUpdates = config.allowedUpdates
	if (config.dropPendingUpdates !== undefined) newConfig.dropPendingUpdates = config.dropPendingUpdates === true
	if (config.apiRoot !== undefined) newConfig.apiRoot = config.apiRoot
	if (config.apiId !== undefined) newConfig.apiId = config.apiId
	if (config.apiHash !== undefined) newConfig.apiHash = config.apiHash
	if (config.fileMaxAgeDays !== undefined) newConfig.fileMaxAgeDays = config.fileMaxAgeDays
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
	if (!adapters.length) newConfig.platform = 'telegram'
	if (newConfig.platform !== 'telegram') {
		throw new Error('adapter ini cuma Telegram: adapters: [telegraf]')
	}
	return makeMessagesRecvSocket(newConfig)
}

export default makeWASocket

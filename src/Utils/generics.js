import { randomBytes } from 'crypto'
export const unixTimestampSeconds = (date = new Date()) => Math.floor(date.getTime() / 1000)
export const generateMessageID = () => randomBytes(8).toString('hex').toUpperCase()
export const generateMessageIDV2 = () => generateMessageID()
export const delay = ms => new Promise(r => setTimeout(r, ms))
export const chunk = (arr, size) => {
	const out = []
	for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
	return out
}
export const unsupported = name => async () => {
	throw new Error(`${name} tidak didukung di Telegram adapter (baileys-telegraf)`)
}

// Nama sama kayak Utils Baileys, isinya akal-akalan Telegram:
// tidak ada Signal/app-state di Bot API, jadi auth cuma wadah kosong.
export const BufferJSON = {
	replacer: (_k, v) => (Buffer.isBuffer(v) || v?.type === 'Buffer' ? { type: 'Buffer', data: Buffer.from(v.data || v).toString('base64') } : v),
	reviver: (_k, v) => (v?.type === 'Buffer' && typeof v.data === 'string' ? Buffer.from(v.data, 'base64') : v)
}
export const initAuthCreds = () => ({
	noiseKey: { private: Buffer.alloc(32), public: Buffer.alloc(32) },
	pairingEphemeralKeyPair: { private: Buffer.alloc(32), public: Buffer.alloc(32) },
	signedIdentityKey: { private: Buffer.alloc(32), public: Buffer.alloc(32) },
	signedPreKey: { keyPair: { private: Buffer.alloc(32), public: Buffer.alloc(32) }, signature: Buffer.alloc(64), keyId: 1 },
	registrationId: 0, advSecretKey: '', processedHistoryMessages: [], nextPreKeyId: 1,
	firstUnuploadedPreKeyId: 1, serverHasPreKeys: false, account: undefined, me: undefined,
	accountSettings: { unarchiveChats: false }, deviceId: '', phoneId: '', identityId: Buffer.alloc(20),
	registered: false, backupToken: Buffer.alloc(20), registration: {}, pairingCode: undefined,
	lastPropHash: undefined, routingInfo: undefined
})
export const makeCacheableSignalKeyStore = (store = {}) => ({
	get: async (type, ids) => {
		const out = {}
		for (const id of ids || []) out[id] = await store.get?.(type, [id]).then?.(v => v?.[id]).catch?.(() => undefined)
		return out
	},
	set: async data => store.set?.(data),
	clear: async () => store.clear?.()
})
export const toBuffer = v => (Buffer.isBuffer(v) ? v : Buffer.from(v || []))
export const getKeyAuthor = (key, meId) => key?.participant || (key?.fromMe ? meId : key?.remoteJid)

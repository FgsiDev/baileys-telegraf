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

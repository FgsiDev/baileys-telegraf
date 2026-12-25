import makeWASocket, { TelegrafAdapter } from '../src/index.js'

// Tersendiri, tanpa adapter: token langsung.
// const telegrafB = new TelegrafAdapter({ token: process.env.BOT_TOKEN })
// const conn = makeWASocket({ adapters: [telegrafB] })
const conn = makeWASocket({ token: process.env.BOT_TOKEN, dropPendingUpdates: true })

conn.ev.on('connection.update', ({ connection }) => console.log('connection', connection))
conn.on('messages.upsert', async ({ messages }) => {
	const m = messages[0]
	const text = m.message.conversation || m.message.extendedTextMessage?.text || ''
	if (text === '/menu') {
		await conn.sendMessage(m.key.remoteJid, { text: '*Menu*' }, { quoted: m })
	}
})

await conn.launch()

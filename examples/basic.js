import makeWASocket, { TelegrafAdapter } from '../src/index.js'

const telegrafB = new TelegrafAdapter({
	token: process.env.TELEGRAM_BOT_TOKEN
	// allowedUpdates: ['message', 'callback_query']
})
const conn = makeWASocket({ adapters: [telegrafB] })

conn.ev.on('connection.update', ({ connection }) => console.log('connection', connection))
conn.ev.on('messages.upsert', async ({ messages }) => {
	const m = messages[0]
	const text = m.message.conversation || m.message.extendedTextMessage?.text || ''
	if (text === '/menu') {
		await conn.sendMessage(m.key.remoteJid, { text: '*Menu*' }, { quoted: m })
	}
})

await conn.launch()

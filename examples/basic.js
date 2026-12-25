import makeWASocket, { telegraf } from '../src/index.js'

const conn = makeWASocket({
	adapters: [telegraf],
	token: process.env.TELEGRAM_BOT_TOKEN,
	ownerIds: [123456789],
	public: true
})

conn.ev.on('connection.update', ({ connection }) => console.log('connection', connection))
conn.ev.on('messages.upsert', async ({ messages }) => {
	const m = messages[0]
	if (m.command === 'menu') await m.reply('*Menu* Mila')
})

await conn.launch()

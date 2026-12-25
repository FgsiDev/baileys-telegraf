import makeWASocket, { TelegrafAdapter } from '../src/index.js'

// Adapter dibuat dulu, lalu dihubungkan ke makeWASocket.
// Di fork Baileys fgsi: makeWASocket({ auth, adapters: [telegrafB] })
// = WhatsApp + Telegram satu conn. Di repo ini Telegram saja.
const telegrafB = new TelegrafAdapter({
	token: process.env.TELEGRAM_BOT_TOKEN,
	ownerIds: [123456789],
	public: true
})
const conn = makeWASocket({ adapters: [telegrafB] })

conn.ev.on('connection.update', ({ connection }) => console.log('connection', connection))
conn.ev.on('messages.upsert', async ({ messages }) => {
	const m = messages[0]
	// m raw bentuk WAMessage WhatsApp: m.key.remoteJid '-1001@g.us'
	// (grup) / '123@telegram' (pribadi), m.message.extendedTextMessage,
	// quoted di contextInfo — serialize/simple.js lama jalan apa adanya.
	if (m.command === 'menu') await m.reply('*Menu* Mila')
})

await conn.launch()

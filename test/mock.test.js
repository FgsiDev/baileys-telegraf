import test from 'node:test'
import assert from 'node:assert'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import makeWASocket, { TelegrafAdapter, DEFAULT_CONNECTION_CONFIG } from '../src/index.js'

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)))

// Telegraf asli tidak di-install di test: src disalin ke tmp +
// node_modules/telegraf stub, jadi launch() jalan tanpa token asli
// dan config yang sampai ke Telegraf bisa dicek persis.
const loadWithStub = async () => {
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'baileys-telegraf-'))
	fs.cpSync(path.join(root, 'src'), path.join(tmp, 'src'), { recursive: true })
	const stubDir = path.join(tmp, 'node_modules', 'telegraf')
	fs.mkdirSync(stubDir, { recursive: true })
	fs.writeFileSync(path.join(stubDir, 'package.json'), JSON.stringify({ name: 'telegraf', type: 'module', main: 'index.js', exports: { '.': './index.js' } }))
	fs.writeFileSync(path.join(stubDir, 'index.js'), `
export class Telegraf {
	constructor(token) {
		this.token = token
		this.handlers = {}
		this.calls = []
		const calls = this.calls
		this.telegram = new Proxy({
			getMe: async () => ({ id: 1, first_name: 'Mila', username: 'milaait_bot' }),
			getChat: async () => ({ id: -1001, title: 'Grup', is_forum: true, invite_link: 'https://t.me/+abc' }),
			getChatAdministrators: async () => [{ status: 'creator', user: { id: 999, first_name: 'Fgsi' } }],
			getFileLink: async () => 'data:,x'
		}, { get: (t, k) => t[k] || (async (...args) => { calls.push([k, ...args]); return { message_id: 42, date: 1700000000 } }) })
		globalThis.__telegrafStub = this
	}
	on(event, fn) { this.handlers[event] = fn }
	async launch(opts) { this.launchOpts = opts }
	stop() {}
}
`)
	const mod = await import(pathToFileURL(path.join(tmp, 'src', 'index.js')).href)
	return { ...mod, tmp }
}

test('config cuma token + allowedUpdates, opsi lain dibuang', () => {
	assert.deepEqual(Object.keys(DEFAULT_CONNECTION_CONFIG).sort(), ['allowedUpdates', 'token'])
	const a = new TelegrafAdapter({
		token: 'x',
		allowedUpdates: ['message'],
		ownerIds: [999],
		public: true,
		prefixes: ['.'],
		commands: [{ command: 'menu' }],
		plugins: [],
		platformText: 'halo',
		anonymousAdminOwner: true,
		logger: console,
		bot: {},
		Telegraf: class {}
	})
	assert.deepEqual(a.options, { token: 'x', allowedUpdates: ['message'] })
	assert.deepEqual(a.apply({ ownerIds: [1], public: true, prefixes: ['!'] }), {
		platform: 'telegram',
		token: 'x',
		allowedUpdates: ['message']
	})
})

test('adapters:[telegrafB] + conn.ev messages.upsert, tanpa owner/prefix', async () => {
	const { default: makeSocket, TelegrafAdapter: Adapter } = await loadWithStub()
	const telegrafB = new Adapter({ token: 'x', allowedUpdates: ['message', 'callback_query'], ownerIds: [999], prefixes: ['.'] })
	const conn = makeSocket({ adapters: [telegrafB], ownerIds: [999], public: true })
	const seen = []
	conn.ev.on('messages.upsert', ({ messages }) => seen.push(messages[0]))
	conn.ev.on('connection.update', u => seen.push(u.connection))
	await conn.launch()
	const bot = globalThis.__telegrafStub
	assert.equal(bot.token, 'x')
	assert.deepEqual(bot.launchOpts, { allowedUpdates: ['message', 'callback_query'] })
	assert.equal(conn.user.id, '1@telegram')
	assert.equal(conn.registerSlashCommands, undefined)
	// admin anonim di topic
	await bot.handlers.message({ message: {
		message_id: 7,
		date: 1700000000,
		from: { id: 1087968824, is_bot: true, first_name: 'Group' },
		sender_chat: { id: -1001, title: 'Grup' },
		chat: { id: -1001, title: 'Grup', type: 'supergroup', is_forum: true },
		message_thread_id: 217,
		is_topic_message: true,
		text: '/menu@milaait_bot halo',
		reply_to_message: { message_id: 217, forum_topic_created: { name: 'Bot Test' }, chat: { id: -1001, type: 'supergroup' } }
	} })
	const m = seen.find(x => x?.key)
	assert.equal(m.chat, '-1001@g.us')
	assert.equal(m.key.remoteJid, '-1001@g.us')
	assert.equal(m.key.platform, 'telegram')
	assert.equal(m.key.threadId, 217)
	assert.equal(m.message.extendedTextMessage.text, '/menu halo')
	assert.equal(m.body, '/menu halo')
	assert.equal(m.pushName, 'Grup')
	// tanpa owner/prefix: field-nya memang tidak ada, handler yang parsing
	for (const k of ['isOwner', 'isPublicChat', 'prefix', 'command', 'cmd', 'args', 'text']) {
		assert.equal(k in m, false, k)
		assert.equal(k in m.key, false, `key.${k}`)
	}
	assert.equal(m.isAnonymousAdmin, true)
	assert.equal(m.isBot, false)
	assert.equal(m.quoted, undefined)
	assert.equal(typeof m.download, 'function')
	await m.reply('*halo*')
	await conn.sendButtons(m.chat, { text: 'pilih', buttons: [{ name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: 'Buka', url: 'https://fgsi.loc.cc' }) }] })
	await conn.relayMessage(m.chat, { pollCreationMessage: { name: 'gas?', options: [{ optionName: 'ya' }, { optionName: 'gk' }] } })
	assert.equal(await conn.groupInviteCode(m.chat), 'https://t.me/+abc')
	const meta = await conn.groupMetadata(m.chat)
	assert.equal(meta.participants[0].admin, 'superadmin')
	assert.ok(bot.calls.some(c => c[0] === 'sendMessage' && String(c[2]).includes('<b>halo</b>')))
	assert.ok(bot.calls.some(c => c[0] === 'sendPoll'))
	assert.ok(!bot.calls.some(c => c[0] === 'setMyCommands'))
	// callback diteruskan apa adanya, tanpa ditambah prefix
	await bot.handlers.callback_query({
		callbackQuery: { data: 'menu', from: { id: 999, first_name: 'Fgsi' }, message: { message_id: 9, chat: { id: -1001, type: 'supergroup' } } },
		answerCbQuery: async () => {}
	})
	assert.equal(seen.filter(x => x?.key).at(-1).body, 'menu')
	await assert.rejects(() => conn.query({}), /tidak didukung/)
})

test('tanpa adapters error jelas', () => {
	assert.throws(() => makeWASocket({ token: 'x' }), /adapters/)
})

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
			getMe: async () => ({ id: 1, first_name: 'Bot', username: 'test_bot' }),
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

test('config cuma token + allowedUpdates + dropPendingUpdates + apiRoot + apiId + apiHash, opsi lain dibuang', () => {
	assert.deepEqual(Object.keys(DEFAULT_CONNECTION_CONFIG).sort(), ['allowedUpdates', 'apiHash', 'apiId', 'apiRoot', 'dropPendingUpdates', 'fileMaxAgeDays', 'token'])
	assert.equal(DEFAULT_CONNECTION_CONFIG.dropPendingUpdates, false)
	const a = new TelegrafAdapter({
		token: 'x',
		allowedUpdates: ['message'],
		dropPendingUpdates: true,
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
	assert.deepEqual(a.options, { token: 'x', allowedUpdates: ['message'], dropPendingUpdates: true })
	assert.deepEqual(a.apply({ ownerIds: [1], public: true, prefixes: ['!'] }), {
		platform: 'telegram',
		token: 'x',
		allowedUpdates: ['message'],
		dropPendingUpdates: true
	})
	// dropPendingUpdates dari config makeWASocket ikut kalau adapter tidak isi;
	// adapter yang menang kalau dua-duanya diisi
	assert.equal(new TelegrafAdapter({ token: 'x' }).apply({ dropPendingUpdates: true }).dropPendingUpdates, true)
	assert.equal(new TelegrafAdapter({ token: 'x', dropPendingUpdates: false }).apply({ dropPendingUpdates: true }).dropPendingUpdates, false)
})

test('adapters:[telegrafB] + conn.ev messages.upsert WAMessage mentah', async () => {
	const { default: makeSocket, TelegrafAdapter: Adapter } = await loadWithStub()
	const telegrafB = new Adapter({ token: 'x', allowedUpdates: ['message', 'callback_query'], dropPendingUpdates: true, ownerIds: [999], prefixes: ['.'] })
	const conn = makeSocket({ adapters: [telegrafB], ownerIds: [999], public: true })
	const seen = []
	conn.ev.on('messages.upsert', ({ messages }) => seen.push(messages[0]))
	conn.ev.on('connection.update', u => seen.push(u.connection))
	await conn.launch()
	const bot = globalThis.__telegrafStub
	assert.equal(bot.token, 'x')
	assert.deepEqual(bot.launchOpts, { allowedUpdates: ['message', 'callback_query'], dropPendingUpdates: true })
	assert.equal(conn.user.id, '1@telegram')
	assert.equal(conn.registerSlashCommands, undefined)
	// slash command: setMyCommands diteruskan ke Bot API, scope owner ikut
	await conn.setMyCommands([{ command: 'menu', description: 'Menu' }])
	await conn.setMyCommands([{ command: 'eval', description: 'Owner' }], { type: 'chat', chat_id: 999 })
	assert.ok(bot.calls.some(c => c[0] === 'setMyCommands' && c[1][0].command === 'menu' && c[2] === undefined))
	assert.ok(bot.calls.some(c => c[0] === 'setMyCommands' && c[1][0].command === 'eval' && c[2]?.scope?.chat_id === 999))
	// admin anonim di topic
	await bot.handlers.message({ message: {
		message_id: 7,
		date: 1700000000,
		from: { id: 1087968824, is_bot: true, first_name: 'Group' },
		sender_chat: { id: -1001, title: 'Grup' },
		chat: { id: -1001, title: 'Grup', type: 'supergroup', is_forum: true },
		message_thread_id: 217,
		is_topic_message: true,
		text: '/menu@test_bot halo',
		reply_to_message: { message_id: 217, forum_topic_created: { name: 'Bot Test' }, chat: { id: -1001, type: 'supergroup' } }
	} })
	const m = seen.find(x => x?.key)
	// WAMessage mentah gaya WhiskeySockets: cuma field Baileys, tidak lebih
	assert.deepEqual(Object.keys(m).sort(), ['broadcast', 'key', 'message', 'messageTimestamp', 'pushName'])
	assert.deepEqual(m.key, { remoteJid: '-1001@g.us', fromMe: false, id: '7', participant: '-1001@telegram' })
	// teks apa adanya, tidak dibersihkan/diparsing adapter
	assert.deepEqual(m.message, { conversation: '/menu@test_bot halo' })
	assert.equal(m.pushName, 'Grup')
	for (const k of ['body', 'chat', 'sender', 'quoted', 'reply', 'download', 'isGroup', 'isAdmin', 'isBot', 'platform', 'raw', 'prefix', 'command']) {
		assert.equal(k in m, false, k)
	}
	assert.equal(conn.sendButtons, undefined)
	// event tetap gaya WA, ekstra boleh (kata fgsi 2026-12-25): rich Meta AI
	assert.equal(typeof conn.sendMessageMetaAI, 'function')
	const sent = await conn.sendMessage(m.key.remoteJid, { text: '*halo*', buttons: [{ name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: 'Buka', url: 'https://example.com' }) }] }, { quoted: m })
	assert.deepEqual(Object.keys(sent).sort(), ['broadcast', 'key', 'message', 'messageTimestamp', 'pushName'])
	// balasan masuk topic yang sama lewat catatan internal socket
	assert.ok(bot.calls.some(c => c[0] === 'sendMessage' && c[3]?.message_thread_id === 217 && String(c[2]).includes('<b>halo</b>')))
	// kirim tanpa quoted (plugin conn.sendMessage(m.chat) polos)
	// tetap di topic asal 217, bukan nyasar General/topic lain
	await conn.sendMessage(m.key.remoteJid, { text: 'tanpa quoted' })
	assert.ok(bot.calls.some(c => c[0] === 'sendMessage' && c[3]?.message_thread_id === 217 && String(c[2]).includes('tanpa quoted')))
	// presence tanpa quoted juga di topic yang sama
	await conn.sendPresenceUpdate('composing', m.key.remoteJid)
	assert.ok(bot.calls.some(c => c[0] === 'sendChatAction' && c[3]?.message_thread_id === 217))
	// pesan topic tanpa message_thread_id: thread diambil dari
	// id pesan forum_topic_created yang di-reply (217)
	await bot.handlers.message({ message: {
		message_id: 8,
		date: 1700000000,
		from: { id: 999, first_name: 'Fgsi' },
		chat: { id: -1001, title: 'Grup', type: 'supergroup', is_forum: true },
		is_topic_message: true,
		text: '.pingwa',
		reply_to_message: { message_id: 217, forum_topic_created: { name: 'Bot Test' }, chat: { id: -1001, type: 'supergroup' } }
	} })
	await conn.sendMessage('-1001@g.us', { text: 'hasil pingwa' })
	assert.ok(bot.calls.some(c => c[0] === 'sendMessage' && c[3]?.message_thread_id === 217 && String(c[2]).includes('hasil pingwa')))
	// thread eksplisit menang atas thread terakhir
	await conn.sendMessage('-1001@g.us', { text: 'topic lain' }, { message_thread_id: 5 })
	assert.ok(bot.calls.some(c => c[0] === 'sendMessage' && c[3]?.message_thread_id === 5 && String(c[2]).includes('topic lain')))
	await conn.relayMessage(m.key.remoteJid, { pollCreationMessage: { name: 'gas?', options: [{ optionName: 'ya' }, { optionName: 'gk' }] } })
	assert.equal(await conn.groupInviteCode(m.key.remoteJid), 'https://t.me/+abc')
	const meta = await conn.groupMetadata(m.key.remoteJid)
	assert.equal(meta.participants[0].admin, 'superadmin')
	assert.equal('isForum' in meta, false)
	assert.ok(bot.calls.some(c => c[0] === 'sendPoll'))
	// library tidak daftar slash sendiri: cuma 2 panggilan manual di atas
	assert.equal(bot.calls.filter(c => c[0] === 'setMyCommands').length, 2)
	// tombol ditekan = buttonsResponseMessage mentah + callbackQueryId
	// buat pop-up; callback tidak dijawab kosong duluan
	const cbAnswers = []
	await bot.handlers.callback_query({
		callbackQuery: { id: 'cb1', data: 'platform_aktif', from: { id: 999, first_name: 'Fgsi' }, message: { message_id: 9, chat: { id: -1001, type: 'supergroup' } } },
		answerCbQuery: async (...args) => cbAnswers.push(args)
	})
	const btnMsg = seen.filter(x => x?.key).at(-1)
	assert.equal(btnMsg.message.buttonsResponseMessage.selectedButtonId, 'platform_aktif')
	assert.equal(btnMsg.message.buttonsResponseMessage.callbackQueryId, 'cb1')
	assert.equal(cbAnswers.length, 0)
	// pop-up: show_alert true, tanpa permission admin/owner
	await conn.answerCallbackQuery(btnMsg, 'Platform aktif: WhatsApp + Telegram', { show_alert: true })
	assert.deepEqual(cbAnswers, [['Platform aktif: WhatsApp + Telegram', { show_alert: true }]])
	// jawab dua kali tidak dobel ke ctx: jatuh ke Bot API langsung
	await conn.answerCbQuery('cb1', 'lagi', true)
	assert.equal(cbAnswers.length, 1)
	assert.ok(bot.calls.some(c => c[0] === 'answerCbQuery' && c[1] === 'cb1' && c[3]?.show_alert === true))
	// setAlertPop 2 macam: 'atas' toast show_alert false,
	// 'tengah' dialog show_alert true, bisa diatur default-nya
	assert.equal(conn.getAlertPop(), 'tengah')
	await conn.setAlertPop('cb2', 'pop atas', 'atas')
	assert.ok(bot.calls.some(c => c[0] === 'answerCbQuery' && c[1] === 'cb2' && c[2] === 'pop atas' && c[3]?.show_alert === false))
	await conn.setAlertPop(btnMsg, 'pop tengah', { type: 'tengah', cache_time: 5 })
	assert.ok(bot.calls.some(c => c[0] === 'answerCbQuery' && c[1] === 'cb1' && c[2] === 'pop tengah' && c[3]?.show_alert === true && c[3]?.cache_time === 5 && !('type' in c[3])))
	assert.equal(await conn.setAlertPop('atas'), 'atas')
	assert.equal(conn.getAlertPop(), 'atas')
	await conn.setAlertPop('cb3', 'ikut default')
	assert.ok(bot.calls.some(c => c[0] === 'answerCbQuery' && c[1] === 'cb3' && c[3]?.show_alert === false))
	await conn.setAlertPop('cb4', 'alias top', 'top')
	assert.ok(bot.calls.some(c => c[0] === 'answerCbQuery' && c[1] === 'cb4' && c[3]?.show_alert === false))
	await assert.rejects(() => conn.setAlertPop('cb5', 'x', 'bawah'), /atas.*tengah/)
	await conn.setAlertPop('tengah')
	await assert.rejects(() => conn.query({}), /tidak didukung/)
})

test('tanpa adapter: token langsung, conn.on, format lain', async () => {
	assert.throws(() => makeWASocket({}), /token/)
	const { default: makeSocket } = await loadWithStub()
	const conn = makeSocket({ token: 'x', dropPendingUpdates: true })
	const seen = []
	conn.on('messages.upsert', ({ messages }) => seen.push(messages[0]))
	await conn.launch()
	const bot = globalThis.__telegrafStub
	assert.equal(bot.launchOpts.dropPendingUpdates, true)
	// dice + channel post masuk WAMessage mentah
	await bot.handlers.message({ message: { message_id: 11, date: 1700000000, from: { id: 999, first_name: 'Fgsi' }, chat: { id: -1001, type: 'supergroup' }, dice: { emoji: '🎲', value: 6 } } })
	assert.equal(seen.at(-1).message.extendedTextMessage.text, '🎲 6')
	await bot.handlers.channel_post({ channelPost: { message_id: 12, date: 1700000000, chat: { id: -1002, type: 'channel', title: 'Chan' }, text: 'halo channel' } })
	assert.equal(seen.at(-1).key.remoteJid, '-1002@g.us')
	assert.equal(seen.at(-1).message.conversation, 'halo channel')
	// join request -> group.join-request + approve
	let joinReq
	conn.on('group.join-request', u => { joinReq = u })
	await bot.handlers.chat_join_request({ chatJoinRequest: { chat: { id: -1001, type: 'supergroup' }, from: { id: 555 } } })
	assert.equal(joinReq.participants[0], '555@telegram')
	assert.equal((await conn.groupRequestParticipantsList()).length, 1)
	await conn.groupRequestParticipantsUpdate('-1001@g.us', ['555@telegram'], 'approve')
	assert.ok(bot.calls.some(c => c[0] === 'approveChatJoinRequest'))
	// sendMessage format: album, forward, mentions, viewOnce, gif
	await conn.sendMessage('-1001@g.us', { album: [{ image: { url: 'https://example.com/a.jpg' } }, { video: { url: 'https://example.com/b.mp4' } }] })
	assert.ok(bot.calls.some(c => c[0] === 'sendMediaGroup'))
	await conn.sendMessage('-1001@g.us', { text: 'halo @999', mentions: ['999@telegram'], buttons: [{ buttonId: 'menu', buttonText: { displayText: 'Menu' } }] })
	const mentionCall = bot.calls.find(c => c[0] === 'sendMessage' && String(c[2]).includes('tg://user?id=999'))
	assert.ok(mentionCall)
	assert.ok(mentionCall[3]?.reply_markup?.inline_keyboard)
	await conn.sendMessage('-1001@g.us', { image: { url: 'https://example.com/a.jpg' }, viewOnce: true })
	assert.ok(bot.calls.some(c => c[0] === 'sendPhoto' && c[3]?.has_spoiler === true))
	await conn.sendMessage('-1001@g.us', { video: { url: 'https://example.com/a.mp4' }, gifPlayback: true })
	assert.ok(bot.calls.some(c => c[0] === 'sendAnimation'))
	// function nama Baileys lain ada
	for (const fn of ['chatModify', 'addOrEditContact', 'fetchPrivacySettings', 'updateLastSeenPrivacy', 'groupFetchAllParticipating', 'groupJoinApprovalMode', 'fetchBlocklist', 'updateBlockStatus', 'newsletterCreate']) {
		assert.equal(typeof conn[fn], 'function', fn)
	}
	await conn.updateBlockStatus('999@telegram', 'block')
	assert.deepEqual(await conn.fetchBlocklist(), ['999@telegram'])
})

test('richResponse Meta AI (richcolor) jadi teks, bukan [pesan]', async () => {
	const { default: makeSock, richResponseToTelegram } = await loadWithStub()
	const conn = makeSock({ token: 'x' })
	await conn.launch()
	const bot = globalThis.__telegrafStub
	const colors = [['Merah', '#FF0000FF'], ['Biru', '#0000FFFF']]
	const rich = {
		messageType: 1,
		unifiedResponse: {
			data: Buffer.from(JSON.stringify({
				__typename: 'GenAIUnifiedResponse',
				sections: [
					...colors.map(([name, hex]) => ({
						view_model: { primitive: { __typename: 'GenAILabelPrimitive', text: name, background_color_override: hex } }
					})),
					{ view_model: { primitive: { __typename: 'GenAIMarkdownTextUXPrimitive', text: 'halo *dunia*' } } },
					{ view_model: { primitive: { __typename: 'GenAIFollowUpSuggestionPillPrimitive', text: 'lanjut?' } } }
				]
			})).toString('base64')
		}
	}
	assert.match(richResponseToTelegram(rich).text, /Merah/)
	await conn.relayMessage('-1001@g.us', { botForwardedMessage: { message: { richResponseMessage: rich } } }, {})
	const call = bot.calls.filter(c => c[0] === 'sendMessage').at(-1)
	assert.match(call[2], /Merah/)
	assert.match(call[2], /#FF0000/)
	assert.match(call[2], /halo/)
	assert.doesNotMatch(call[2], /\[pesan\]/)
	assert.equal(call[3].reply_markup.inline_keyboard[0][0].text, 'lanjut?')
	// sendMessageMetaAI ekstra: teks biasa + objek rich
	await conn.sendMessageMetaAI('-1001@g.us', 'jawaban ai')
	assert.match(bot.calls.filter(c => c[0] === 'sendMessage').at(-1)[2], /jawaban ai/)
	await conn.sendMessage('-1001@g.us', { richResponse: rich })
	assert.match(bot.calls.filter(c => c[0] === 'sendMessage').at(-1)[2], /Biru/)
})

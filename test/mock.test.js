import test from 'node:test'
import assert from 'node:assert'
import makeWASocket, { TelegrafAdapter } from '../src/index.js'

const makeMockBot = () => {
	const handlers = {}
	const calls = []
	const telegram = new Proxy(
		{
			getMe: async () => ({ id: 1, first_name: 'Mila', username: 'milaait_bot' }),
			getChat: async () => ({ id: -1001, title: 'Grup', is_forum: true, invite_link: 'https://t.me/+abc' }),
			getChatAdministrators: async () => [{ status: 'creator', user: { id: 999, first_name: 'Fgsi' } }],
			getFileLink: async () => 'data:,x',
			setMyCommands: async list => {
				if (list.length > 99) throw new Error('BOT_COMMANDS_TOO_MUCH')
				calls.push(['setMyCommands', list.length])
				return true
			}
		},
		{
			get: (t, k) =>
				t[k] ||
				(async (...args) => {
					calls.push([k, ...args])
					return { message_id: 42, date: 1700000000 }
				})
		}
	)
	return {
		telegram,
		calls,
		handlers,
		on: (event, fn) => (handlers[event] = fn),
		launch: async () => {},
		stop: () => {}
	}
}

test('adapters:[telegraf] + conn.ev messages.upsert + sendMessage/relay/buttons', async () => {
	const bot = makeMockBot()
	const telegrafB = new TelegrafAdapter({
		token: 'x',
		bot,
		ownerIds: [999],
		commands: Array.from({ length: 120 }, (_, i) => ({ command: `cmd${i}` }))
	})
	const conn = makeWASocket({ adapters: [telegrafB] })
	const seen = []
	conn.ev.on('messages.upsert', ({ messages }) => seen.push(messages[0]))
	conn.ev.on('connection.update', u => seen.push(u.connection))
	await conn.launch()
	assert.equal(conn.user.id, '1@telegram')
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
	assert.equal(m.pushName, 'Grup')
	assert.equal(m.command, 'menu')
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
	await conn.registerSlashCommands()
	assert.ok(bot.calls.some(c => c[0] === 'sendMessage' && String(c[2]).includes('<b>halo</b>')))
	assert.ok(bot.calls.some(c => c[0] === 'sendPoll'))
	await assert.rejects(() => conn.query({}), /tidak didukung/)
})

test('tanpa adapters error jelas', () => {
	assert.throws(() => makeWASocket({ token: 'x' }), /adapters/)
})

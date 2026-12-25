# baileys-telegraf

Baileys-style socket for Telegram — adapter Telegraf yang meniru Baileys:
function sama (`makeWASocket`, `conn.ev`, `conn.sendMessage`,
`conn.relayMessage`, `conn.groupMetadata`, ...), event sama
(`connection.update`, `messages.upsert`, `messages.update`,
`messages.reaction`, ...), pure ESM, bukan TypeScript.

Adapter ini cuma sebagian kecil function utama WhatsApp yang ada
padanannya di Telegram Bot API. Utils Baileys dipakai sebagian
(event-buffer, messages/format+button, decode-wa-message/serialize,
messages-media, jid-utils). Nama file adapter bebas:
`src/Adapters/telegraf.js`.

Topics: `baileys` `telegraf` `telegram` `telegram-bot` `whatsapp`
`adapter` `socket` `bot`

## Install

```bash
npm install baileys-telegraf
# atau langsung dari GitHub:
npm install github:FgsiDev/baileys-telegraf
```

## Pakai

Cara pakainya sama kayak Baileys pada umumnya, bedanya ada opsi baru
`adapters: [telegraf]`:

```js
import makeWASocket, { telegraf } from 'baileys-telegraf'

const conn = makeWASocket({
	adapters: [telegraf],
	token: process.env.TELEGRAM_BOT_TOKEN, // dari @BotFather
	ownerIds: [123456789],
	public: true
	// atau: adapters: [telegraf({ token, ownerIds })]
})

conn.ev.on('connection.update', ({ connection }) => console.log(connection))

conn.ev.on('messages.upsert', async ({ messages }) => {
	const m = messages[0]
	// m.chat = 'tg:<chat_id>' (topic forum: 'tg:<chat_id>:<thread_id>')
	// m.sender = '<user_id>@telegram'
	// m.body / m.prefix / m.command / m.args / m.text / m.quoted / m.reply
	if (m.command === 'menu') await m.reply('*Menu*\n- .menu')
})

await conn.launch()
await conn.sendMessage('tg:-1001234567890', { text: '*halo* dari Baileys' })
```

Matikan Privacy Mode bot di @BotFather (`/setprivacy` → Disable) supaya
bot bisa baca semua pesan grup.

## Function utama

- `conn.ev.on(...)` — event sama kayak Baileys, termasuk `ev.process`
- `conn.sendMessage(chat, content, options)` — teks (format WA
  `*bold* _italic_ ~coret~` jadi HTML Telegram), image/video/audio/
  document/sticker/animation, react, delete, edit, poll, location,
  contacts, album, buttons/sections
- `conn.relayMessage(chat, protoMessage)` — interactive/buttons/list/
  template/carousel jadi inline keyboard (`cta_url`, `cta_copy`,
  `cta_call`, `single_select`), poll jadi poll asli, lokasi, kontak,
  event, group invite, rich response, reaction/edit/revoke/pin,
  wrapper ephemeral/viewOnce dibuka
- `conn.sendButtons`, `sendInteractiveMessage`, `sendPollMessage`,
  `sendAlbumMessage`, `sendGroupV4Invite`, `sendMessageMetaAI`
- `conn.groupMetadata`, `groupParticipantsUpdate` (remove/promote/
  demote), `groupInviteCode`, `groupRevokeInvite`, `groupLeave`,
  `groupUpdateSubject/Description`, `groupSettingUpdate`
- Forum topic: `createForumTopic`, `edit/close/reopen/deleteForumTopic`
  + varian General; balasan otomatis masuk topic yang sama
- `conn.sendPresenceUpdate`, `readMessages`, `profilePictureUrl`,
  `updateProfileName/Status`, `fetchStatus`, `onWhatsApp`/`onTelegram`
- `conn.downloadMediaMessage(m)`, `m.download()`, `m.quoted.download()`
  (selalu function, `null` kalau bukan media)
- Slash command: kasih `commands`/`plugins` di config, didaftarkan
  otomatis via `setMyCommands` (owner cuma di chat pribadi owner,
  menyusut sendiri kalau `BOT_COMMANDS_TOO_MUCH`)
- `platformText`: `/start` + `/platform` + bot/member baru masuk grup
  dibalas teks + tombol pop-up
- Admin anonim grup dikenali (`m.isAnonymousAdmin`, bukan bot,
  bukan owner kecuali `anonymousAdminOwner: true`)

Method WhatsApp yang tidak ada padanannya di Bot API (pairing/QR,
app-state, newsletter, panggilan, add member grup, media WA
terenkripsi) throw error jelas, bukan pura-pura jalan.

## Struktur

```
src/
  index.js               makeWASocket + export
  Adapters/telegraf.js   adapter: adapters: [telegraf]
  Socket/                socket, chats, groups, messages-send, messages-recv
  Utils/                 event-buffer, messages, decode-wa-message,
                         messages-media, generics (sebagian utils Baileys)
  WABinary/jid-utils.js  alamat tg:<chat>[:<thread>], <id>@telegram
  Defaults/ Types/
```

Adapter lain (Discord, dst) tinggal ikut bentuk yang sama:
`{ name, platform, apply(config) }`, dipasang lewat `adapters: [...]`.

Di fork Baileys fgsi, adapter yang sama juga bisa nempel langsung:
`makeWASocket({ auth, adapters: [telegraf({ token })] })` — WhatsApp +
Telegram dua platform, satu `conn`, event tetap sama, `sendMessage`
routing per alamat (`tg:` ke Telegram, jid WA ke WhatsApp).

## Credit

Dibuat oleh **fgsi** ([@FgsiDev](https://github.com/FgsiDev)).
Terinspirasi dari [Baileys](https://github.com/WhiskeySockets/Baileys)
dan [Telegraf](https://github.com/telegraf/telegraf).

## License

MIT © fgsi — lihat [LICENSE](LICENSE).

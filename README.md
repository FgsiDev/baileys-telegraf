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

Adapter dibuat sebagai instance dulu, lalu dihubungkan ke
`makeWASocket` lewat opsi baru `adapters`:

```js
import makeWASocket, { TelegrafAdapter } from 'baileys-telegraf'

const telegrafB = new TelegrafAdapter({
	token: process.env.TELEGRAM_BOT_TOKEN,
	ownerIds: [123456789],
	public: true
})
const conn = makeWASocket({ adapters: [telegrafB] })

conn.ev.on('connection.update', ({ connection }) => console.log(connection))

conn.ev.on('messages.upsert', async ({ messages }) => {
	const m = messages[0]
	// m raw bentuk WAMessage WhatsApp, sama persis kayak dari Baileys:
	// m.key.remoteJid '-1001234567890@g.us' (grup) / '123@telegram'
	// (pribadi), m.key.participant '<user_id>@telegram',
	// m.message.extendedTextMessage.text, quoted di
	// m.message.*.contextInfo.quotedMessage, m.pushName,
	// m.messageTimestamp. Metadata platform nempel di m.key
	// (platform/threadId/isAnonymousAdmin/isOwner), jadi
	// serialize/simple.js lama jalan tanpa konfigurasi platform.
	if (m.command === 'menu') await m.reply('*Menu*\n- .menu')
})

await conn.launch()
await conn.sendMessage('-1001234567890@g.us', { text: '*halo* dari Baileys' })
```

Di fork Baileys fgsi bentuknya sama, tinggal tambah `auth`:
`makeWASocket({ auth, adapters: [telegrafB] })` = WhatsApp + Telegram
satu `conn`, event tetap sama, `sendMessage` routing per alamat
(grup Telegram negatif `@g.us` / `@telegram` ke Telegram, alamat WA
ke WhatsApp). Alamat lama `tg:<chat_id>[:<thread_id>]` tetap diterima.
Factory lama `adapters: [telegraf]` / `[telegraf({ token })]` juga
tetap jalan.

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
  Adapters/telegraf.js   class TelegrafAdapter
  Socket/                socket, chats, groups, messages-send, messages-recv
  Utils/                 event-buffer, messages, decode-wa-message,
                         messages-media, generics (sebagian utils Baileys)
  WABinary/jid-utils.js  alamat tg:<chat>[:<thread>], <id>@telegram
  Defaults/ Types/
```

Adapter lain (Discord, dst) tinggal ikut bentuk yang sama:
`{ name, platform, apply(config) }`, dipasang lewat `adapters: [...]`.

Di fork Baileys fgsi, adapter yang sama juga bisa nempel langsung:
`makeWASocket({ auth, adapters: [telegrafB] })` — WhatsApp +
Telegram dua platform, satu `conn`, event tetap sama, `sendMessage`
routing per alamat (`tg:` ke Telegram, jid WA ke WhatsApp).

## Credit

Dibuat oleh **fgsi** ([@FgsiDev](https://github.com/FgsiDev)).
Terinspirasi dari [Baileys](https://github.com/WhiskeySockets/Baileys)
dan [Telegraf](https://github.com/telegraf/telegraf).

## License

MIT © fgsi — lihat [LICENSE](LICENSE).

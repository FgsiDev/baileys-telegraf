# baileys-telegraf

Socket Telegram (Telegraf) dengan gaya
[WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys):
`makeWASocket`, `conn.ev`, `conn.sendMessage`, `conn.relayMessage`,
`conn.groupMetadata`, dan event `BaileysEventMap` yang sama.
Pure ESM, bukan TypeScript.

Pesan masuknya **WAMessage mentah**, persis bentuk Baileys WhatsApp,
tanpa field tambahan apa pun:

```js
{
  key: { remoteJid: '-1001234567890@g.us', fromMe: false, id: '7', participant: '999@telegram' },
  messageTimestamp: 1700000000,
  pushName: 'Fgsi',
  broadcast: false,
  message: { conversation: '/menu' }
}
```

Teks polos jadi `message.conversation`, quote/mention jadi
`message.extendedTextMessage` + `contextInfo`, media jadi
`message.imageMessage` / `videoMessage` / dst, tombol ditekan jadi
`message.buttonsResponseMessage`. Tidak ada parsing command/prefix/
owner di adapter — itu urusan kode di atasnya, sama kayak Baileys.

Topics: `baileys` `telegraf` `telegram` `telegram-bot` `whatsapp`
`adapter` `socket` `bot`

## Install

```bash
npm install baileys-telegraf
# atau langsung dari GitHub:
npm install github:FgsiDev/baileys-telegraf
```

## Pakai

```js
import makeWASocket, { TelegrafAdapter } from 'baileys-telegraf'

// Repo ini tersendiri, pisah dari Baileys WhatsApp: adapter tidak
// wajib, token langsung bisa. Config cuma token + allowedUpdates +
// dropPendingUpdates + apiRoot + apiId + apiHash. 3 mode jalur:
// 1. token saja = api.telegram.org resmi (download file <=20MB)
// 2. token + apiRoot 'http://localhost:8081' = Local Bot API
//    Server yang sudah kamu jalankan sendiri (file >20MB bisa)
// 3. token + apiId + apiHash (dari my.telegram.org) = library
//    download binary telegram-bot-api + jalanin server lokalnya
//    otomatis, apiRoot default http://localhost:8081.
//    Sebelum pindah ke local, logout bot dari resmi sekali:
//    curl https://api.telegram.org/bot<TOKEN>/logOut
// fileMaxAgeDays: umur maksimal file media server lokal di
// tg-data (hari, default 1, isi 0 = tidak dibersihkan otomatis).
// dropPendingUpdates: true = update lama yang
// belum ke-confirm dibuang pas launch, jadi pesan/perintah lama
// tidak ke-replay tiap bot restart (default false).
const conn = makeWASocket({ token: process.env.BOT_TOKEN, dropPendingUpdates: true })
// atau pakai instance adapter:
// const telegrafB = new TelegrafAdapter({ token: process.env.BOT_TOKEN, dropPendingUpdates: true })
// const conn = makeWASocket({ adapters: [telegrafB] })

conn.ev.on('connection.update', ({ connection }) => console.log(connection))

// conn.on = conn.ev.on
conn.on('messages.upsert', async ({ messages }) => {
  const m = messages[0]
  const text = m.message.conversation || m.message.extendedTextMessage?.text || ''
  if (text === '/menu') {
    await conn.sendMessage(m.key.remoteJid, { text: '*Menu*' }, { quoted: m })
  }
})

await conn.launch()

// Slash command Telegram (menu "/"): daftarkan sesudah launch.
// Scope opsional, mis. { type: 'chat', chat_id } buat owner saja.
await conn.setMyCommands([{ command: 'menu', description: 'Menu' }])
```

Alamat: grup `'<chat_id>@g.us'` (chat_id Telegram negatif), pribadi
dan user `'<id>@telegram'`. Balasan `{ quoted: m }` di grup forum
masuk topic yang sama (thread dicatat internal socket, tidak
ditempel ke WAMessage). Kirim tanpa `quoted` ke grup itu juga ikut
topic terakhir yang aktif di grup tersebut, jadi plugin yang cuma
`conn.sendMessage(m.chat, { text })` tidak nyasar ke topic lain.
Mau topic tertentu: `{ message_thread_id: 217 }` di options.

Matikan Privacy Mode bot di @BotFather (`/setprivacy` → Disable)
supaya bot bisa baca semua pesan grup.

## Event

Nama + payload sama kayak `BaileysEventMap` WhiskeySockets:

- `connection.update` — `{ connection: 'connecting' | 'open' | 'close' }`
- `creds.update`
- `messages.upsert` — `{ messages: WAMessage[], type: 'notify' }`
- `messages.update`, `messages.reaction`
- `chats.upsert`, `chats.delete`, `contacts.upsert`
- `groups.upsert`, `groups.update`, `group-participants.update`

`conn.ev.process(handler)` juga ada, sama kayak Baileys.
`conn.on` / `conn.off` / `conn.once` = jalan pintas `conn.ev.*`,
event-nya tetap sama, tanpa adapter. `channel_post` masuk
`messages.upsert`, join request masuk `group.join-request`,
poll answer masuk `messages.update`.

## Function

Function utama Baileys yang ada padanannya di Telegram Bot API:

- `conn.sendMessage(jid, content, options)` — `text` (format WA
  `*bold* _italic_ ~coret~` jadi HTML Telegram), `image` / `video`
  (`gifPlayback` jadi animation) / `audio` (`ptt` jadi voice) /
  `document` / `sticker`, `caption`, `mentions`, `viewOnce` (jadi
  spoiler), `album`, `forward`, `pin`/`unpin`, `event`, `product`/
  `order`, `react`, `delete`, `edit`, `poll`, `location`, `contacts`,
  `buttons` / `templateButtons` / `interactiveButtons` / `sections`,
  `contextInfo.externalAdReply`
- `conn.relayMessage(jid, protoMessage, options)` — interactive /
  buttons / list / template / carousel jadi inline keyboard, poll
  jadi poll asli, lokasi, kontak, event, group invite, reaction /
  edit / revoke / pin, wrapper ephemeral/viewOnce dibuka,
  `richResponseMessage` Meta AI (botForwarded) diterjemahkan jadi
  teks Telegram: label warna jadi kotak emoji + hex, markdown/code
  tetap, gambar/link jadi link, pill saran jadi tombol inline
- Ekstra di luar Baileys: `conn.sendMessageMetaAI(jid, text|rich,
  options)` / `conn.sendMetaAI`, dan `sendMessage` menerima
  `{ richResponse }`. Event tetap gaya WhatsApp (`conn.ev`)
- Pop-up tombol: tombol ditekan masuk `buttonsResponseMessage`
  plus `callbackQueryId`; jawab pakai
  `conn.answerCallbackQuery(m, teks, { show_alert: true })`
  (alias `answerCbQuery`) buat pop-up Telegram. Tidak butuh
  permission admin/owner, cukup callback tombolnya. Kalau tidak
  dijawab 3 detik, dijawab kosong sendiri biar spinner berhenti
- Pop 2 macam bisa diatur pakai `conn.setAlertPop(m, teks, type)`:
  `'atas'` = notifikasi kecil di atas (toast, `show_alert: false`),
  `'tengah'` = dialog alert di tengah layar (`show_alert: true`).
  Bentuk lengkap `conn.setAlertPop(m, teks, { type: 'tengah',
  cache_time, url })`; tanpa type ikut default (awal `'tengah'`).
  `conn.setAlertPop('atas')` mengatur default-nya saja,
  `conn.getAlertPop()` membaca default yang aktif. Alias type:
  `top`/`toast` = atas, `center`/`alert`/`dialog` = tengah
- `conn.groupMetadata`, `groupFetchAllParticipating`,
  `groupParticipantsUpdate`, `groupInviteCode`, `groupRevokeInvite`,
  `groupGetInviteInfo`, `groupLeave`, `groupUpdateSubject`,
  `groupUpdateDescription`, `groupSettingUpdate`,
  `groupRequestParticipantsList/Update` (approve/decline join request)
- `conn.sendPresenceUpdate`, `readMessages`, `profilePictureUrl`,
  `updateProfileName`, `updateProfileStatus`, `fetchStatus`,
  `onWhatsApp`, `chatModify` (pin/archive/mute/markRead/delete),
  `addOrEditContact`, label, privacy (`fetchPrivacySettings`,
  `updateLastSeenPrivacy`, dst), `fetchBlocklist`/`updateBlockStatus`
  (dicatat lokal + event, Bot API tidak bisa block user)
- Util nama Baileys: `getContentType`, `extractMessageContent`,
  `generateWAMessage`, `prepareWAMessageMedia`, `downloadMediaMessage`
  (`'buffer'`/`'stream'`), `jidDecode`, `isJidGroup`, `BufferJSON`,
  `initAuthCreds`
- `downloadMediaMessage(m, 'buffer', {}, { telegram: conn.telegram })`
  dari `baileys-telegraf` — media diambil lewat Bot API dari
  `message.<type>Message.url` (file_id Telegram)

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
                         messages-media, generics
  WABinary/jid-utils.js
  Defaults/ Types/
```

Adapter lain (Discord, dst) tinggal ikut bentuk yang sama:
`{ name, platform, apply(config) }`, dipasang lewat `adapters: [...]`.

## Credit

Dibuat oleh **fgsi** ([@FgsiDev](https://github.com/FgsiDev)).
Terinspirasi dari [Baileys](https://github.com/WhiskeySockets/Baileys)
dan [Telegraf](https://github.com/telegraf/telegraf).

## License

MIT © fgsi — lihat [LICENSE](LICENSE).

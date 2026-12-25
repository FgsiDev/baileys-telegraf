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

// Config cuma token + allowedUpdates.
const telegrafB = new TelegrafAdapter({
  token: process.env.TELEGRAM_BOT_TOKEN
  // allowedUpdates: ['message', 'callback_query']
})
const conn = makeWASocket({ adapters: [telegrafB] })

conn.ev.on('connection.update', ({ connection }) => console.log(connection))

conn.ev.on('messages.upsert', async ({ messages }) => {
  const m = messages[0]
  const text = m.message.conversation || m.message.extendedTextMessage?.text || ''
  if (text === '/menu') {
    await conn.sendMessage(m.key.remoteJid, { text: '*Menu*' }, { quoted: m })
  }
})

await conn.launch()
```

Alamat: grup `'<chat_id>@g.us'` (chat_id Telegram negatif), pribadi
dan user `'<id>@telegram'`. Balasan `{ quoted: m }` di grup forum
masuk topic yang sama (thread dicatat internal socket, tidak
ditempel ke WAMessage).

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

## Function

Function utama Baileys yang ada padanannya di Telegram Bot API:

- `conn.sendMessage(jid, content, options)` — `text` (format WA
  `*bold* _italic_ ~coret~` jadi HTML Telegram), `image` / `video` /
  `audio` / `document` / `sticker`, `caption`, `react`, `delete`,
  `edit`, `poll`, `location`, `contacts`, `buttons` /
  `templateButtons` / `sections`
- `conn.relayMessage(jid, protoMessage, options)` — interactive /
  buttons / list / template / carousel jadi inline keyboard, poll
  jadi poll asli, lokasi, kontak, event, group invite, reaction /
  edit / revoke / pin, wrapper ephemeral/viewOnce dibuka
- `conn.groupMetadata`, `groupParticipantsUpdate`,
  `groupInviteCode`, `groupRevokeInvite`, `groupLeave`,
  `groupUpdateSubject`, `groupUpdateDescription`,
  `groupSettingUpdate`
- `conn.sendPresenceUpdate`, `readMessages`, `profilePictureUrl`,
  `updateProfileName`, `updateProfileStatus`, `fetchStatus`,
  `onWhatsApp`, `chatModify`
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

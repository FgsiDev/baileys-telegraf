/**
 * Tipe (JSDoc) — nama & bentuknya meniru Baileys 1:1, isinya Telegram.
 * @typedef {Object} UserFacingSocketConfig
 * @property {Array} [adapters] mis. [telegraf] / [telegraf({ token })] / ['telegraf']
 * @property {string} [token] token bot dari @BotFather
 * @property {Array<string|number>} [ownerIds]
 * @property {boolean} [public]
 * @property {boolean} [anonymousAdminOwner]
 * @property {Array} [commands] daftar slash command
 * @property {Array} [plugins] plugin {command, settings:{owner}} buat slash command
 * @property {string} [platformText]
 * @property {Object} [logger]
 * @property {Object} [bot] instance Telegraf siap pakai (buat test / custom)
 * @property {Function} [Telegraf] class Telegraf (buat test / custom)
 *
 * @typedef {Object} WAMessageKey
 * @property {string} remoteJid  'tg:<chat_id>' atau 'tg:<chat_id>:<thread_id>'
 * @property {string} id
 * @property {boolean} fromMe
 * @property {string} [participant] '<user_id>@telegram'
 *
 * @typedef {Object} WAMessage
 * @property {WAMessageKey} key
 * @property {Object} message    conversation / extendedTextMessage / imageMessage / dst
 * @property {number} messageTimestamp
 * @property {string} [pushName]
 */
export const WA_MESSAGE_STUB_TYPE = { GROUP_CREATE: 1, GROUP_PARTICIPANT_ADD: 27, GROUP_PARTICIPANT_LEAVE: 28 }
export const ALL_WA_PATCH_NAMES = []

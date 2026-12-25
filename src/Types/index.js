/**
 * Tipe (JSDoc) — nama & bentuknya meniru Baileys 1:1, isinya Telegram.
 * Config adapter cuma token + allowedUpdates, tidak ada yang lain.
 * @typedef {Object} UserFacingSocketConfig
 * @property {Array} [adapters] mis. [telegrafB] / [telegraf({ token })]
 * @property {string} [token] token bot dari @BotFather
 * @property {Array<string>} [allowedUpdates] diteruskan ke bot.launch()
 *
 * @typedef {Object} WAMessageKey
 * @property {string} remoteJid  '<chat_id>@g.us' (grup) / '<chat_id>@telegram' (pribadi)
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

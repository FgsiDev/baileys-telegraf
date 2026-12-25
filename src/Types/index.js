/**
 * Bentuknya meniru WhiskeySockets/Baileys. Config cuma token +
 * allowedUpdates + dropPendingUpdates.
 * @typedef {Object} UserFacingSocketConfig
 * @property {Array} [adapters]
 * @property {string} [token]
 * @property {Array<string>} [allowedUpdates]
 * @property {boolean} [dropPendingUpdates] true = buang update lama pas launch
 *
 * @typedef {Object} WAMessageKey
 * @property {string} remoteJid '<chat_id>@g.us' / '<chat_id>@telegram'
 * @property {boolean} fromMe
 * @property {string} id
 * @property {string} [participant] '<user_id>@telegram', grup saja
 *
 * @typedef {Object} WAMessage
 * @property {WAMessageKey} key
 * @property {number} messageTimestamp
 * @property {string} pushName
 * @property {boolean} broadcast
 * @property {Object} message conversation / extendedTextMessage /
 *   imageMessage / buttonsResponseMessage / dst
 */
export const WA_MESSAGE_STUB_TYPE = { GROUP_CREATE: 1, GROUP_PARTICIPANT_ADD: 27, GROUP_PARTICIPANT_LEAVE: 28 }
export const ALL_WA_PATCH_NAMES = []

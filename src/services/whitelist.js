'use strict';

const WHITELIST_HEADERS = ['ID Telegram', 'Nombre (referencia)'];

let whitelistSheet = null;

async function initializeWhitelistSheet(sharedDoc) {
  whitelistSheet = sharedDoc.sheetsByTitle['Lista Blanca'];

  if (!whitelistSheet) {
    whitelistSheet = await sharedDoc.addSheet({ title: 'Lista Blanca' });
    await whitelistSheet.setHeaderRow(WHITELIST_HEADERS);
    console.log('📋 Hoja "Lista Blanca" creada.');
  } else {
    await whitelistSheet.loadHeaderRow();
  }
}

/**
 * Verifica si un Telegram ID está autorizado en la Lista Blanca.
 * @param {string|number} telegramId
 * @returns {boolean}
 */
async function isWhitelisted(telegramId) {
  if (!whitelistSheet) {
    throw new Error('Hoja de Lista Blanca no inicializada.');
  }

  const rows = await whitelistSheet.getRows();
  return rows.some((row) => String(row.get('ID Telegram')).trim() === String(telegramId));
}

module.exports = { initializeWhitelistSheet, isWhitelisted };

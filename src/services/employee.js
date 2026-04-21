'use strict';

const { GoogleSpreadsheet } = require('google-spreadsheet');
const { JWT } = require('google-auth-library');

// Cabeceras para la hoja de Empleados
const EMPLOYEE_HEADERS = ['Nombre', 'ID Telegram'];

let doc = null;
let employeeSheet = null;

/**
 * Inicializa la hoja "Empleados" en el mismo documento de Google Sheets.
 * Reutiliza la conexión existente del documento.
 * @param {GoogleSpreadsheet} sharedDoc - Instancia del documento ya autenticada
 */
async function initializeEmployeeSheet(sharedDoc) {
  doc = sharedDoc;

  // Buscar o crear la hoja de Empleados
  employeeSheet = doc.sheetsByTitle['Empleados'];
  if (!employeeSheet) {
    employeeSheet = await doc.addSheet({ title: 'Empleados' });
    console.log('📋 Hoja "Empleados" creada.');
  }

  await ensureEmployeeHeaders();
}

/**
 * Verifica que la hoja "Empleados" tenga los encabezados correctos.
 * Solo los agrega si la hoja está vacía.
 */
async function ensureEmployeeHeaders() {
  try {
    await employeeSheet.loadHeaderRow();
    // Los headers ya existen, no hacemos nada
  } catch {
    // La hoja está vacía → crear headers
    await employeeSheet.setHeaderRow(EMPLOYEE_HEADERS);
    console.log('📝 Headers de "Empleados" creados.');
  }
}

/**
 * Busca un empleado por su ID de Telegram.
 * @param {string|number} telegramId
 * @returns {Object|null} Fila del empleado o null si no existe
 */
async function getEmployeeByTelegramId(telegramId) {
  if (!employeeSheet) {
    throw new Error('Hoja de empleados no inicializada.');
  }

  const rows = await employeeSheet.getRows();
  const found = rows.find((row) => String(row.get('ID Telegram')) === String(telegramId));
  return found || null;
}

/**
 * Registra un nuevo empleado en la hoja "Empleados".
 * Verifica que no exista antes de insertar.
 * @param {string} name - Nombre completo del empleado
 * @param {string|number} telegramId - ID de Telegram
 * @returns {Object} La fila recién creada
 */
async function registerEmployee(name, telegramId) {
  if (!employeeSheet) {
    throw new Error('Hoja de empleados no inicializada.');
  }

  // Evitar duplicados
  const existing = await getEmployeeByTelegramId(telegramId);
  if (existing) {
    throw new Error(`El empleado con ID ${telegramId} ya está registrado.`);
  }

  const row = await employeeSheet.addRow({
    Nombre: String(name),
    'ID Telegram': String(telegramId),
  });

  return row;
}

module.exports = { initializeEmployeeSheet, getEmployeeByTelegramId, registerEmployee, ensureEmployeeHeaders };

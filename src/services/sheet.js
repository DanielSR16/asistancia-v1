'use strict';

const moment = require('moment-timezone');

const TIMEZONE = 'America/Mexico_City';

// Cabeceras para la hoja de Asistencia
const ATTENDANCE_HEADERS = [
  'Nombre Empleado',
  'ID Telegram',
  'Sucursal',
  'Acción',
  'Hora UTC',
  'Latitud',
  'Longitud',
];

let attendanceSheet = null;

/**
 * Inicializa la hoja "Asistencia" usando un documento de Google Sheets ya autenticado.
 * Crea la hoja si no existe y agrega los headers si está vacía.
 * @param {GoogleSpreadsheet} sharedDoc - Instancia del documento ya cargada
 */
async function initializeAttendanceSheet(sharedDoc) {
  attendanceSheet = sharedDoc.sheetsByTitle['Asistencia'];

  if (!attendanceSheet) {
    attendanceSheet = await sharedDoc.addSheet({ title: 'Asistencia' });
    console.log('📋 Hoja "Asistencia" creada.');
  }

  await ensureSheetHeaders();
}

/**
 * Verifica que la hoja "Asistencia" tenga los encabezados correctos.
 * Solo los agrega si la hoja está vacía.
 */
async function ensureSheetHeaders() {
  try {
    await attendanceSheet.loadHeaderRow();
    // Los headers ya existen, no hacemos nada
  } catch {
    // La hoja está vacía → crear headers
    await attendanceSheet.setHeaderRow(ATTENDANCE_HEADERS);
    console.log('📝 Headers de "Asistencia" creados.');
  }
}

/**
 * Guarda un registro de entrada o salida en la hoja "Asistencia".
 * @param {string} employeeName - Nombre del empleado
 * @param {string|number} telegramId - ID de Telegram
 * @param {string} action - 'ENTRADA' o 'SALIDA'
 * @param {string} branchName - Nombre de la sucursal
 * @param {number} lat - Latitud registrada
 * @param {number} lng - Longitud registrada
 * @param {string} utcTime - Timestamp en UTC (formato YYYY-MM-DD HH:mm:ss)
 */
async function saveAttendanceRecord(employeeName, telegramId, action, branchName, lat, lng, utcTime) {
  if (!attendanceSheet) {
    throw new Error('La hoja de asistencia no está inicializada.');
  }

  await attendanceSheet.addRow({
    'Nombre Empleado': String(employeeName),
    'ID Telegram': String(telegramId),
    'Sucursal': String(branchName),
    'Acción': String(action),
    'Hora UTC': String(utcTime),
    'Latitud': String(lat),
    'Longitud': String(lng),
  });
}

/**
 * Devuelve las acciones que el empleado ya realizó hoy (en hora local México).
 * @param {string|number} telegramId
 * @returns {string[]} Array de acciones, ej: ['ENTRADA'], ['ENTRADA', 'SALIDA']
 */
async function getActionsToday(telegramId) {
  if (!attendanceSheet) {
    throw new Error('La hoja de asistencia no está inicializada.');
  }

  const todayLocal = moment.utc().tz(TIMEZONE).format('DD/MM/YYYY');
  const rows = await attendanceSheet.getRows();

  return rows
    .filter((row) => {
      if (String(row.get('ID Telegram')) !== String(telegramId)) return false;
      const utcTime = row.get('Hora UTC');
      if (!utcTime) return false;
      const localDate = moment.utc(utcTime, 'YYYY-MM-DD HH:mm:ss').tz(TIMEZONE).format('DD/MM/YYYY');
      return localDate === todayLocal;
    })
    .map((row) => row.get('Acción'));
}

module.exports = { initializeAttendanceSheet, saveAttendanceRecord, ensureSheetHeaders, getActionsToday };

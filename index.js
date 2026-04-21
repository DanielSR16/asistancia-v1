'use strict';

require('dotenv').config();

const { Telegraf, session } = require('telegraf');
const { GoogleSpreadsheet } = require('google-spreadsheet');
const { JWT } = require('google-auth-library');

const { initializeAttendanceSheet } = require('./src/services/sheet');
const { initializeEmployeeSheet } = require('./src/services/employee');
const { initializeWhitelistSheet } = require('./src/services/whitelist');
const { registerHandlers } = require('./src/bot/handlers');

// ---------------------------------------------------------------------------
// Validar variables de entorno obligatorias al arrancar
// ---------------------------------------------------------------------------
const REQUIRED_ENV = [
  'TELEGRAM_BOT_TOKEN',
  'GOOGLE_SHEET_ID',
  'GOOGLE_SERVICE_ACCOUNT_EMAIL',
  'GOOGLE_PRIVATE_KEY',
];

for (const key of REQUIRED_ENV) {
  if (!process.env[key]) {
    console.error(`❌ Variable de entorno requerida no encontrada: ${key}`);
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// Construir sucursales desde variables individuales (BRANCH_1_NAME, etc.)
// ---------------------------------------------------------------------------
function loadBranches() {
  const branches = {};
  let index = 1;

  while (process.env[`BRANCH_${index}_NAME`]) {
    const name   = process.env[`BRANCH_${index}_NAME`];
    const lat    = parseFloat(process.env[`BRANCH_${index}_LAT`]);
    const lng    = parseFloat(process.env[`BRANCH_${index}_LNG`]);
    const radius = parseInt(process.env[`BRANCH_${index}_RADIUS`], 10);

    if (isNaN(lat) || isNaN(lng) || isNaN(radius)) {
      console.error(`❌ Sucursal ${index} (${name}) tiene valores inválidos. Verifica LAT, LNG y RADIUS.`);
      process.exit(1);
    }

    branches[`sucursal_${index}`] = { name, lat, lng, radius };
    index++;
  }

  if (Object.keys(branches).length === 0) {
    console.error('❌ No se encontraron sucursales. Define al menos BRANCH_1_NAME, BRANCH_1_LAT, BRANCH_1_LNG y BRANCH_1_RADIUS.');
    process.exit(1);
  }

  return branches;
}

const BRANCHES = loadBranches();
console.log(`🏢 ${Object.keys(BRANCHES).length} sucursal(es) cargada(s).`);

// ---------------------------------------------------------------------------
// Inicializar el bot de Telegram
// ---------------------------------------------------------------------------
const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);

// Sesión en memoria para trackear estado por usuario (nombre pendiente, acción pendiente)
bot.use(session({ defaultSession: () => ({ awaitingName: false, pendingAction: null }) }));

// ---------------------------------------------------------------------------
// Conectar a Google Sheets y compartir el documento entre ambos servicios
// ---------------------------------------------------------------------------
let sheetsReady = false;

async function initSheets() {
  // Normalizar \n literales que pueden venir del .env
  const formattedKey = process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n');

  const auth = new JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: formattedKey,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  // Una sola instancia compartida entre sheetsService y employeeService
  const doc = new GoogleSpreadsheet(process.env.GOOGLE_SHEET_ID, auth);
  await doc.loadInfo();
  console.log(`✅ Conectado a Google Sheets: "${doc.title}"`);

  await initializeAttendanceSheet(doc);
  await initializeEmployeeSheet(doc);
  await initializeWhitelistSheet(doc);

  sheetsReady = true;
  console.log('✅ Google Sheets listo.');
}

// ---------------------------------------------------------------------------
// Middleware: bloquear mensajes hasta que Sheets esté listo
// ---------------------------------------------------------------------------
bot.use(async (ctx, next) => {
  if (!sheetsReady) {
    return ctx.reply('⏳ El bot se está inicializando. Intenta de nuevo en unos segundos.');
  }
  return next();
});

// ---------------------------------------------------------------------------
// Registrar todos los handlers desde src/handlers.js
// ---------------------------------------------------------------------------
registerHandlers(bot, BRANCHES);

// ---------------------------------------------------------------------------
// Manejador global de errores del bot
// ---------------------------------------------------------------------------
bot.catch((err, ctx) => {
  console.error(`❌ Error no manejado [${ctx.updateType}]:`, err.message);
  ctx.reply('❌ Ocurrió un error inesperado. Por favor intenta de nuevo.').catch(() => {});
});

// ---------------------------------------------------------------------------
// Arrancar el bot
// ---------------------------------------------------------------------------
async function main() {
  try {
    console.log('🚀 Iniciando bot de asistencia...');
    await initSheets();
    await bot.launch();
    console.log('✅ Bot de Telegram corriendo.');
  } catch (err) {
    console.error('❌ Error al iniciar el bot:', err.message);
    process.exit(1);
  }
}

// Cierre limpio al recibir señales del sistema (necesario en Docker/Cloud Run)
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));

main();

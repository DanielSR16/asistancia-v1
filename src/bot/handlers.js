'use strict';

const moment = require('moment-timezone');

const { validateLocationWithinBranch, getNearestBranch } = require('../utils/geolocation');
const { saveAttendanceRecord, getActionsToday } = require('../services/sheet');
const { getEmployeeByTelegramId, registerEmployee } = require('../services/employee');
const { isWhitelisted } = require('../services/whitelist');

// ---------------------------------------------------------------------------
// Helper: teclado de un solo botón para solicitar ubicación GPS
// ---------------------------------------------------------------------------
function locationKeyboard() {
  return {
    reply_markup: {
      keyboard: [[{ text: '📍 Compartir Ubicación', request_location: true }]],
      resize_keyboard: true,
      one_time_keyboard: true,
    },
  };
}

// ---------------------------------------------------------------------------
// /start — Ver perfil si ya está registrado; iniciar registro si es nuevo
// ---------------------------------------------------------------------------
async function handleStart(ctx) {
  const telegramId = ctx.from.id;

  try {
    const authorized = await isWhitelisted(telegramId);
    if (!authorized) {
      return ctx.reply(
        '⛔ No tienes acceso a este bot.\n\nContacta a tu administrador para que te agregue a la lista de empleados autorizados.'
      );
    }

    const employee = await getEmployeeByTelegramId(telegramId);

    if (employee) {
      return ctx.reply(
        `👋 ¡Hola de nuevo, *${employee.get('Nombre')}*!\n\n` +
          `🪪 Tu ID Telegram: \`${telegramId}\`\n\n` +
          `Usa /entrada o /salida para registrar tu asistencia.\n` +
          `Usa /ayuda para ver todos los comandos.`,
        { parse_mode: 'Markdown' }
      );
    }

    // Nuevo empleado → pedir nombre y marcar sesión como esperando registro
    ctx.session.awaitingName = true;
    return ctx.reply('¡Hola! No reconozco tu nombre. ¿Cuál es tu nombre completo?');
  } catch (err) {
    console.error('Error en /start:', err.message);
    return ctx.reply('❌ Ocurrió un error. Inténtalo de nuevo.');
  }
}

// ---------------------------------------------------------------------------
// /entrada — Solicitar ubicación para registrar entrada
// ---------------------------------------------------------------------------
async function handleEntrada(ctx) {
  const telegramId = ctx.from.id;

  try {
    const authorized = await isWhitelisted(telegramId);
    if (!authorized) {
      return ctx.reply('⛔ No tienes acceso a este bot. Contacta a tu administrador.');
    }

    const employee = await getEmployeeByTelegramId(telegramId);
    if (!employee) {
      return ctx.reply('❌ No estás registrado. Usa /start para registrarte primero.');
    }

    const actionsToday = await getActionsToday(telegramId);
    if (actionsToday.includes('ENTRADA')) {
      return ctx.reply('⚠️ Ya registraste tu *entrada* hoy. Solo puedes hacerlo una vez por día.', {
        parse_mode: 'Markdown',
      });
    }

    ctx.session.pendingAction = 'ENTRADA';
    return ctx.reply(
      '📍 Comparte tu ubicación actual para registrar *entrada*. Toca el botón de abajo.',
      { parse_mode: 'Markdown', ...locationKeyboard() }
    );
  } catch (err) {
    console.error('Error en /entrada:', err.message);
    return ctx.reply('❌ Ocurrió un error. Inténtalo de nuevo.');
  }
}

// ---------------------------------------------------------------------------
// /salida — Solicitar ubicación para registrar salida
// ---------------------------------------------------------------------------
async function handleSalida(ctx) {
  const telegramId = ctx.from.id;

  try {
    const authorized = await isWhitelisted(telegramId);
    if (!authorized) {
      return ctx.reply('⛔ No tienes acceso a este bot. Contacta a tu administrador.');
    }

    const employee = await getEmployeeByTelegramId(telegramId);
    if (!employee) {
      return ctx.reply('❌ No estás registrado. Usa /start para registrarte primero.');
    }

    const actionsToday = await getActionsToday(telegramId);
    if (!actionsToday.includes('ENTRADA')) {
      return ctx.reply('⚠️ Primero debes registrar tu *entrada* antes de marcar la salida.', {
        parse_mode: 'Markdown',
      });
    }
    if (actionsToday.includes('SALIDA')) {
      return ctx.reply('⚠️ Ya registraste tu *salida* hoy. Solo puedes hacerlo una vez por día.', {
        parse_mode: 'Markdown',
      });
    }

    ctx.session.pendingAction = 'SALIDA';
    return ctx.reply(
      '📍 Comparte tu ubicación actual para registrar *salida*. Toca el botón de abajo.',
      { parse_mode: 'Markdown', ...locationKeyboard() }
    );
  } catch (err) {
    console.error('Error en /salida:', err.message);
    return ctx.reply('❌ Ocurrió un error. Inténtalo de nuevo.');
  }
}

// ---------------------------------------------------------------------------
// /ayuda — Guía de uso completa
// ---------------------------------------------------------------------------
function handleAyuda(ctx) {
  return ctx.reply(
    `📖 *Guía de uso del Bot de Asistencia*\n\n` +
      `*Comandos disponibles:*\n\n` +
      `▶️ /start — Registrarse o ver tu perfil\n` +
      `🟢 /entrada — Registrar entrada al trabajo\n` +
      `🔴 /salida — Registrar salida del trabajo\n` +
      `🪪 /miid — Ver tu ID de Telegram\n` +
      `❓ /ayuda — Mostrar esta guía\n\n` +
      `*¿Cómo funciona?*\n` +
      `1. Usa /start la primera vez para registrar tu nombre completo.\n` +
      `2. Usa /entrada al llegar a tu sucursal o /salida al salir.\n` +
      `3. El bot te pedirá compartir tu ubicación GPS.\n` +
      `4. Si estás dentro del radio permitido, se registrará tu asistencia.\n` +
      `5. Si estás fuera, recibirás la distancia a la sucursal más cercana.\n\n` +
      `📌 *Importante:* Debes estar físicamente en tu sucursal al registrar.`,
    { parse_mode: 'Markdown' }
  );
}

// ---------------------------------------------------------------------------
// /miid — Mostrar el Telegram ID del usuario (útil para que el admin lo registre)
// ---------------------------------------------------------------------------
function handleMiId(ctx) {
  const telegramId = ctx.from.id;
  const nombre = ctx.from.first_name || 'Usuario';

  return ctx.reply(
    `🪪 *Tu ID de Telegram*\n\n` +
      `Nombre: *${nombre}*\n` +
      `ID: \`${telegramId}\`\n\n` +
      `Comparte este ID con tu administrador para que te dé acceso al bot.`,
    { parse_mode: 'Markdown' }
  );
}

// ---------------------------------------------------------------------------
// Mensajes de texto — Flujo de registro de nombre
// ---------------------------------------------------------------------------
async function handleText(ctx) {
  if (!ctx.session.awaitingName) {
    return ctx.reply('No entendí ese mensaje. Usa /ayuda para ver los comandos disponibles.');
  }

  const name = ctx.message.text.trim();
  const telegramId = ctx.from.id;

  // El nombre debe tener al menos dos palabras
  if (!name || name.split(' ').filter(Boolean).length < 2) {
    return ctx.reply('Por favor ingresa tu *nombre completo* (nombre y apellido).', {
      parse_mode: 'Markdown',
    });
  }

  try {
    await registerEmployee(name, telegramId);
    ctx.session.awaitingName = false;

    return ctx.reply(
      `✅ *Registro completado!*\n\n👤 Nombre: *${name}*\n🪪 ID Telegram: \`${telegramId}\`\n\n` +
        `Ya puedes usar /entrada y /salida para registrar tu asistencia.`,
      { parse_mode: 'Markdown' }
    );
  } catch (err) {
    console.error('Error al registrar empleado:', err.message);

    if (err.message.includes('ya está registrado')) {
      ctx.session.awaitingName = false;
      return ctx.reply('⚠️ Ya estás registrado. Usa /start para ver tu perfil.');
    }

    return ctx.reply('❌ Error al registrar. Intenta de nuevo con tu nombre completo.');
  }
}

// ---------------------------------------------------------------------------
// Ubicación compartida — Validar contra sucursales y guardar asistencia
// BRANCHES se inyecta desde index.js para mantener la config centralizada
// ---------------------------------------------------------------------------
function createLocationHandler(branches) {
  return async function handleLocation(ctx) {
    const telegramId = ctx.from.id;
    const action = ctx.session.pendingAction;

    if (!action) {
      return ctx.reply('❌ No hay ninguna acción pendiente. Usa /entrada o /salida primero.');
    }

    const { latitude, longitude } = ctx.message.location;

    // Validar que las coordenadas tengan valores dentro de rangos válidos
    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      latitude < -90 || latitude > 90 ||
      longitude < -180 || longitude > 180
    ) {
      return ctx.reply('❌ La ubicación recibida no es válida. Intenta de nuevo.');
    }

    try {
      const employee = await getEmployeeByTelegramId(telegramId);
      if (!employee) {
        ctx.session.pendingAction = null;
        return ctx.reply('❌ No estás registrado. Usa /start para registrarte primero.');
      }

      const employeeName = employee.get('Nombre');
      const results = validateLocationWithinBranch(latitude, longitude, branches);
      const matchedBranch = results.find((r) => r.isWithin);

      if (matchedBranch) {
        // Empleado DENTRO de una sucursal → guardar registro
        const utcTime = moment.utc().format('YYYY-MM-DD HH:mm:ss');
        const localTime = moment.utc(utcTime).tz('America/Mexico_City').format('DD/MM/YYYY HH:mm:ss');

        await saveAttendanceRecord(
          employeeName,
          telegramId,
          action,
          matchedBranch.name,
          latitude,
          longitude,
          utcTime
        );

        ctx.session.pendingAction = null;

        return ctx.reply(
          `✅ *${action} REGISTRADA*\n\n` +
            `👤 ${employeeName}\n` +
            `🏢 ${matchedBranch.name}\n` +
            `⏰ ${localTime}\n` +
            `📍 ${matchedBranch.distance}m del punto de control`,
          { parse_mode: 'Markdown', reply_markup: { remove_keyboard: true } }
        );
      } else {
        // Empleado FUERA de todas las sucursales → mostrar la más cercana
        const nearest = getNearestBranch(results);
        ctx.session.pendingAction = null;

        return ctx.reply(
          `❌ *NO ESTÁS DENTRO DE LAS COORDENADAS*\n\n` +
            `📍 Sucursal más cercana: *${nearest.name}*\n` +
            `📏 Distancia: *${nearest.distance}m* (radio: ${nearest.radius}m)\n\n` +
            `Por favor dirígete a tu sucursal.`,
          { parse_mode: 'Markdown', reply_markup: { remove_keyboard: true } }
        );
      }
    } catch (err) {
      console.error('Error al procesar ubicación:', err.message);
      ctx.session.pendingAction = null;
      return ctx.reply('❌ Ocurrió un error al procesar tu ubicación. Intenta de nuevo.');
    }
  };
}

// ---------------------------------------------------------------------------
// Registra todos los handlers en la instancia del bot
// @param {Telegraf} bot
// @param {Object} branches - Sucursales parseadas desde BRANCHES
// ---------------------------------------------------------------------------
function registerHandlers(bot, branches) {
  bot.command('start', handleStart);
  bot.command('entrada', handleEntrada);
  bot.command('salida', handleSalida);
  bot.command('ayuda', handleAyuda);
  bot.command('miid', handleMiId);
  bot.on('text', handleText);
  bot.on('location', createLocationHandler(branches));
}

module.exports = { registerHandlers };

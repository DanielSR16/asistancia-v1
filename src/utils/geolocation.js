'use strict';

const EARTH_RADIUS_METERS = 6371000;

/**
 * Convierte grados a radianes
 */
function toRadians(degrees) {
  return degrees * (Math.PI / 180);
}

/**
 * Calcula la distancia entre dos coordenadas GPS usando la fórmula de Haversine.
 * @param {number} lat1 - Latitud del punto 1
 * @param {number} lon1 - Longitud del punto 1
 * @param {number} lat2 - Latitud del punto 2
 * @param {number} lon2 - Longitud del punto 2
 * @returns {number} Distancia en metros
 */
function calculateDistance(lat1, lon1, lat2, lon2) {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

/**
 * Valida si el usuario está dentro del radio de alguna sucursal.
 * Devuelve un array con la distancia y estado de cada sucursal.
 * @param {number} userLat - Latitud del usuario
 * @param {number} userLon - Longitud del usuario
 * @param {Object} branches - Objeto con las sucursales configuradas
 * @returns {Array<{key, name, distance, radius, isWithin}>}
 */
function validateLocationWithinBranch(userLat, userLon, branches) {
  return Object.entries(branches).map(([key, branch]) => {
    const distance = calculateDistance(userLat, userLon, branch.lat, branch.lng);
    return {
      key,
      name: branch.name,
      distance,
      radius: branch.radius,
      isWithin: distance <= branch.radius,
    };
  });
}

/**
 * Devuelve la sucursal más cercana de un array de resultados de validación.
 * @param {Array} results - Resultado de validateLocationWithinBranch
 * @returns {Object} La sucursal más cercana
 */
function getNearestBranch(results) {
  return results.reduce((nearest, current) =>
    current.distance < nearest.distance ? current : nearest
  );
}

module.exports = { calculateDistance, validateLocationWithinBranch, getNearestBranch };

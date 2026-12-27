// Astronomía básica (fórmulas de baja precisión del Astronomical Almanac).
// Marco del mundo: plano de la eclíptica = XZ, norte eclíptico = +Y.
// La dirección Tierra→Sol de longitud eclíptica L es (sin L, 0, cos L).
export const DEG = Math.PI / 180;
export const EPS = 23.4393 * DEG;          // inclinación del eje terrestre
export const R_EARTH_KM = 6371;
const mod = (x, m) => ((x % m) + m) % m;

export function astro(ms) {
  const d = ms / 86400000 + 2440587.5 - 2451545.0;      // días desde J2000
  const q = mod(280.460 + 0.9856474 * d, 360);
  const g = mod(357.528 + 0.9856003 * d, 360) * DEG;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * DEG;   // longitud eclíptica del Sol
  const gmst = mod(280.46061837 + 360.98564736629 * d, 360) * DEG;        // ángulo de rotación terrestre
  const Mm = mod(134.963 + 13.064993 * d, 360) * DEG;
  const F = mod(93.272 + 13.229350 * d, 360) * DEG;
  const lonM = (mod(218.316 + 13.176396 * d, 360) + 6.289 * Math.sin(Mm)) * DEG;
  const latM = 5.128 * DEG * Math.sin(F);
  const distKm = 385001 - 20905 * Math.cos(Mm);
  return {
    L, gmst, lonM, latM, distKm,
    decl: Math.asin(Math.sin(EPS) * Math.sin(L)),
    elong: mod(lonM - L, 2 * Math.PI)       // 0 = luna nueva, π = luna llena
  };
}

export function eclDir(lon, lat = 0) {
  return [Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat)];
}

export function moonPhaseName(elong) {
  const deg = elong / DEG;
  const names = ['Luna nueva', 'Creciente', 'Cuarto creciente', 'Gibosa creciente',
                 'Luna llena', 'Gibosa menguante', 'Cuarto menguante', 'Menguante'];
  return names[Math.floor(((deg + 22.5) % 360) / 45)];
}

export function season(L) {
  const deg = mod(L / DEG, 360);
  if (deg < 90) return 'Primavera (norte) · Otoño (sur)';
  if (deg < 180) return 'Verano (norte) · Invierno (sur)';
  if (deg < 270) return 'Otoño (norte) · Primavera (sur)';
  return 'Invierno (norte) · Verano (sur)';
}

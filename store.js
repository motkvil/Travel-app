// Datos, Firebase (login + Firestore), fronteras y utilidades del editor.
import { BLOG as DEMO_BLOG, TRIPS as DEMO_TRIPS } from './trips.js';

const FB = 'https://www.gstatic.com/firebasejs/13.5.1/';
const CFG = {
  apiKey: 'AIzaSyAdwjTGNC2UT8luS93EjGgER7usy5vO1S0',
  authDomain: 'travelapp-fd6ca.firebaseapp.com',
  projectId: 'travelapp-fd6ca',
  storageBucket: 'travelapp-fd6ca.firebasestorage.app',
  messagingSenderId: '141502057522',
  appId: '1:141502057522:web:c4a9133c09bfb9356b402b'
};

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
let fbP = null;
export function fbInit() {
  if (!fbP) fbP = (async () => {
    const [app, auth, fs] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
    const a = app.initializeApp(CFG);
    return { auth: auth.getAuth(a), db: fs.getFirestore(a), A: auth, F: fs };
  })();
  return fbP;
}

/* ---------- fronteras (también sirven para país / continente) ---------- */
let bP = null;
export const loadBorders = () => (bP = bP || fetch('./borders.json').then((r) => r.json()));
export async function countryByA2(a2) {
  const data = await loadBorders();
  const e = data.find((x) => x[1] === String(a2).toUpperCase());
  return e ? { iso: e[0], continent: e[2] } : { iso: '', continent: '' };
}
export const flagOf = (a2) => /^[A-Za-z]{2}$/.test(a2 || '') ? String.fromCodePoint(...[...a2.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : '🏳️';

/* ---------- carga inicial ---------- */
const arr = (v) => Array.isArray(v) ? v : [];
const num = (v, d = 0) => Number.isFinite(+v) ? +v : d;
function norm(t) {
  const b = t.budget || {};
  return {
    ...t,
    _db: true,
    lat: num(t.lat), lon: num(t.lon), days: num(t.days, 1), rating: num(t.rating, 4), hue: num(t.hue, 30),
    tags: arr(t.tags), highlights: arr(t.highlights), food: arr(t.food), tips: arr(t.tips),
    budget: { aloj: num(b.aloj), comida: num(b.comida), transp: num(b.transp), activ: num(b.activ) },
    emoji: t.emoji || '📍', photos: t.thumb ? [t.thumb] : []
  };
}
export async function loadData() {
  try {
    const { db, F } = await withTimeout(fbInit(), 12000);
    const [ts, site] = await withTimeout(Promise.all([F.getDocs(F.collection(db, 'trips')), F.getDoc(F.doc(db, 'config', 'site'))]), 12000);
    const blog = { ...DEMO_BLOG, ...(site.exists() ? site.data() : {}) };
    const trips = ts.docs.map((d) => norm({ ...d.data(), id: d.id }));
    if (trips.length) return { trips, blog: { ...blog, demo: false }, source: 'firebase' };
    return { trips: DEMO_TRIPS, blog: { ...blog, demo: true }, source: 'empty' };
  } catch (e) {
    console.warn('Firebase no disponible, uso los viajes de ejemplo', e);
    return { trips: DEMO_TRIPS, blog: DEMO_BLOG, source: 'offline' };
  }
}

/* ---------- sesión ---------- */
export async function onAuth(cb) {
  try { const { auth, A } = await fbInit(); A.onAuthStateChanged(auth, cb); } catch (e) { cb(null); }
}
export const OWNER_EMAIL = 'motokoviloria@gmail.com';
// Acepta correo o teléfono. El teléfono se convierte en un correo interno (sin SMS, gratis).
export const loginId = (v) => {
  const t = String(v || '').trim();
  if (t.includes('@')) return t.toLowerCase();
  let d = t.replace(/\D/g, '');
  if (d.length === 9) d = '34' + d;            // móvil español sin prefijo
  return d.length >= 8 ? `${d}@telefono.viaje` : '';
};
export async function login(idOrEmail, pw) {
  const { auth, A } = await fbInit();
  const email = loginId(idOrEmail);
  if (!email) throw new Error('invalid-email');
  return A.signInWithEmailAndPassword(auth, email, pw);
}
export async function register(idOrEmail, pw) {
  const { auth, A } = await fbInit();
  const email = loginId(idOrEmail);
  if (!email) throw new Error('invalid-email');
  return A.createUserWithEmailAndPassword(auth, email, pw);
}
// ¿Puede escribir? El dueño siempre; el resto, si hay un documento admins/<su uid> (lo crea Vili en la consola).
export async function isAdmin(user) {
  if (!user) return false;
  if (user.email === OWNER_EMAIL) return true;
  try { const { db, F } = await fbInit(); return (await F.getDoc(F.doc(db, 'admins', user.uid))).exists(); } catch { return false; }
}
export async function logout() { const { auth, A } = await fbInit(); return A.signOut(auth); }
export const friendlyErr = (e) => {
  const c = (e && (e.code || e.message)) || '';
  if (/permission/i.test(c)) return 'Sin permiso: entra con la cuenta de administración.';
  if (/email-already-in-use/.test(c)) return 'Ese teléfono ya tiene cuenta. Pulsa «Ya tengo cuenta».';
  if (/weak-password/.test(c)) return 'La contraseña necesita al menos 6 caracteres.';
  if (/invalid-email/.test(c)) return 'Escribe un teléfono válido (con 9 cifras o con prefijo).';
  if (/invalid-credential|wrong-password|user-not-found/.test(c)) return 'Teléfono o contraseña incorrectos. Si no tienes cuenta, pulsa «Crear mi cuenta».';
  if (/too-many/.test(c)) return 'Demasiados intentos. Espera un rato.';
  if (/network/.test(c)) return 'Sin conexión.';
  return 'Error: ' + c;
};

/* ---------- fotos ---------- */
function drawScaled(img, max, q) {
  const w0 = img.width || img.naturalWidth, h0 = img.height || img.naturalHeight, k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q);
}
export async function processImage(file) {
  let img;
  try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }); }
  let data = '', q = 0.74, max = 1400;
  for (let i = 0; i < 6; i++) { data = drawScaled(img, max, q); if (data.length < 600000) break; q -= 0.08; max = Math.round(max * 0.85); }
  return { data, thumb: drawScaled(img, 240, 0.7) };
}
export async function loadPhotos(tripId) {
  const { db, F } = await fbInit();
  const s = await F.getDocs(F.query(F.collection(db, 'photos'), F.where('tripId', '==', tripId)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.order || 0) - (b.order || 0));
}

/* ---------- guardar / borrar ---------- */
const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'viaje';
export async function saveTrip(trip, { existing = [], removeIds = [], added = [] }) {
  const { db, F } = await fbInit();
  const id = trip.id || `${slug(trip.name)}-${Date.now().toString(36)}`;
  const keep = existing.filter((p) => !removeIds.includes(p.id));
  for (const pid of removeIds) await F.deleteDoc(F.doc(db, 'photos', pid));
  let order = keep.length ? Math.max(...keep.map((p) => p.order || 0)) + 1 : 0;
  let firstThumb = keep.length ? (trip.thumb || '') : '';
  for (const a of added) {
    await F.addDoc(F.collection(db, 'photos'), { tripId: id, order: order++, data: a.data, createdAt: Date.now() });
    if (!firstThumb) firstThumb = a.thumb;
  }
  const clean = { ...trip, id, thumb: firstThumb };
  delete clean.photos; delete clean._db;
  for (const k of Object.keys(clean)) if (clean[k] === undefined) delete clean[k];
  await F.setDoc(F.doc(db, 'trips', id), clean);
  return id;
}
export async function deleteTrip(id) {
  const { db, F } = await fbInit();
  for (const p of await loadPhotos(id)) await F.deleteDoc(F.doc(db, 'photos', p.id));
  await F.deleteDoc(F.doc(db, 'trips', id));
}
export async function saveSite(site) { const { db, F } = await fbInit(); await F.setDoc(F.doc(db, 'config', 'site'), site); }

/* ---------- buscador de lugares (Open-Meteo, sin clave) ---------- */
export async function geocode(q) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=es&format=json`);
  if (!r.ok) throw new Error('geocoding');
  const j = await r.json();
  return (j.results || []).map((x) => ({ name: x.name, region: x.admin1 || '', country: x.country || '', cc: x.country_code || '', lat: x.latitude, lon: x.longitude }));
}
export const seasonOf = (iso, lat) => {
  const m = new Date(iso + 'T12:00:00Z').getUTCMonth() + 1;
  let s = m === 12 || m <= 2 ? 0 : m <= 5 ? 1 : m <= 8 ? 2 : 3;  // 0 invierno,1 primavera,2 verano,3 otoño (hemisferio norte)
  if (lat < 0) s = (s + 2) % 4;
  return ['Invierno', 'Primavera', 'Verano', 'Otoño'][s];
};

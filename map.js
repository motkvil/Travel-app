// Mapa plano de calles (Leaflet + teselas de CARTO/OpenStreetMap), cargado solo cuando se pide.
let LP = null;
function loadLeaflet() {
  if (LP) return LP;
  LP = new Promise((res, rej) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css';
    document.head.appendChild(css);
    const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js';
    s.onload = () => res(window.L); s.onerror = () => { LP = null; rej(new Error('leaflet')); };
    document.head.appendChild(s);
  });
  return LP;
}
const DEG = Math.PI / 180;
function gc(a, b, n = 48) {            // círculo máximo entre dos puntos {lat,lon}
  const v = (p) => [Math.cos(p.lat * DEG) * Math.cos(p.lon * DEG), Math.cos(p.lat * DEG) * Math.sin(p.lon * DEG), Math.sin(p.lat * DEG)];
  const A = v(a), B = v(b), d = Math.acos(Math.min(1, Math.max(-1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
  if (d < 1e-6) return [[a.lat, a.lon]];
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s1 = Math.sin((1 - t) * d) / Math.sin(d), s2 = Math.sin(t * d) / Math.sin(d);
    const x = s1 * A[0] + s2 * B[0], y = s1 * A[1] + s2 * B[1], z = s1 * A[2] + s2 * B[2];
    out.push([Math.atan2(z, Math.hypot(x, y)) / DEG, Math.atan2(y, x) / DEG]);
  }
  return out;
}

export async function openMap({ visited, trip, onOpen }) {
  const root = document.createElement('div'); root.className = 'mv';
  root.innerHTML = `<div class="mvh"><b class="mvt"></b><div class="seg"><button data-m="leg">Este tramo</button><button data-m="all">Toda la ruta</button></div><button class="mvx" aria-label="Cerrar">✕</button></div><div class="mvmap"><p class="note" style="padding:20px">Cargando el mapa…</p></div>`;
  document.body.appendChild(root);
  const close = () => { try { map && map.remove(); } catch (e) { /* nada */ } root.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  root.querySelector('.mvx').onclick = close;
  let map = null;
  let L;
  try { L = await loadLeaflet(); }
  catch { root.querySelector('.mvmap').innerHTML = '<p class="err" style="padding:20px">No pude cargar el mapa de calles. Revisa tu conexión.</p>'; return; }
  const el = root.querySelector('.mvmap'); el.innerHTML = '';
  map = L.map(el, { zoomControl: true, attributionControl: true });
  L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
    maxZoom: 19, subdomains: 'abcd', attribution: '© OpenStreetMap contributors © CARTO'
  }).addTo(map);
  const layer = L.layerGroup().addTo(map);
  const vi = visited.indexOf(trip), prev = vi > 0 ? visited[vi - 1] : null;
  const mk = (t, n, sel, permanent) => {
    const m = L.circleMarker([t.lat, t.lon], { radius: sel ? 9 : 7, color: sel ? '#ffffff' : '#7a4a00', weight: sel ? 3 : 2, fillColor: '#ffb347', fillOpacity: 1 }).addTo(layer);
    const tip = document.createElement('span'); tip.textContent = (n ? n + ' · ' : '') + t.name;
    m.bindTooltip(tip, { permanent, direction: 'top', offset: [0, -8], className: 'mvtip' });
    m.on('click', () => { close(); onOpen(t); });
    return m;
  };
  const draw = (mode) => {
    layer.clearLayers();
    root.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === mode));
    let pts = [];
    if (mode === 'leg' && prev) {
      pts = gc(prev, trip);
      L.polyline(pts, { color: '#ff8f1f', weight: 5, opacity: 0.9 }).addTo(layer);
      mk(prev, vi, false, true); mk(trip, vi + 1, true, true);
      root.querySelector('.mvt').textContent = `${prev.name} → ${trip.name}`;
    } else if (mode === 'all') {
      visited.forEach((t, i) => { if (i) { const g = gc(visited[i - 1], t, 40); pts.push(...g); L.polyline(g, { color: '#ff8f1f', weight: 3, opacity: 0.75 }).addTo(layer); } });
      visited.forEach((t, i) => mk(t, i + 1, t === trip, false));
      if (!pts.length) pts = visited.map((t) => [t.lat, t.lon]);
      root.querySelector('.mvt').textContent = 'Toda la ruta';
    } else {
      mk(trip, vi + 1, true, true); pts = [[trip.lat, trip.lon]];
      root.querySelector('.mvt').textContent = trip.name;
    }
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 14 }); else map.setView(pts[0], 11);
  };
  root.querySelector('.seg').onclick = (e) => { const m = e.target.dataset && e.target.dataset.m; if (m) draw(m); };
  if (!prev) root.querySelector('.seg [data-m=leg]').textContent = 'Este lugar';
  draw('leg');
  setTimeout(() => map.invalidateSize(), 50);
}

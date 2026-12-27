// ============================================================
//  Globo VECTORIAL: segundo estilo, plano y ligero (canvas 2D, sin WebGL).
//  Misma interfaz que el 3D: volar a un viaje, resaltar el tramo, inicio, pines clicables.
// ============================================================
import { geoOrthographic, geoPath, geoGraticule10, geoDistance, geoInterpolate } from './lib/d3geo.min.js';

const D2R = Math.PI / 180, RAD2DEG = 180 / Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (u) => u * u * (3 - 2 * u);
const wrap = (l) => ((l + 540) % 360) - 180;

export function createVector(o) {
  const T = o.trips;
  const visited = T.filter((t) => t.status === 'visited');            // ya vienen ordenadas por fecha
  const visIso = new Set(visited.map((t) => t.iso)), wishIso = new Set(T.filter((t) => t.status === 'wish').map((t) => t.iso));

  const cv = document.createElement('canvas');
  cv.id = 'gl2';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;cursor:grab';
  o.anchor.after(cv);
  const ctx = cv.getContext('2d');
  // segunda capa (ruta, pines, etiquetas): barata, se repinta sin tocar el globo
  const cv2 = document.createElement('canvas');
  cv2.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none';
  cv.after(cv2);
  const ctx2 = cv2.getContext('2d');
  let W = 0, H = 0, DPR = 1, DPR2 = 1;

  const proj = geoOrthographic().clipAngle(90).precision(1);
  const path = geoPath(proj, ctx), path2 = geoPath(proj, ctx2);
  const grat = geoGraticule10();

  const opt = { countries: true, route: true, labels: true, grid: true, spin: false };
  let rot = [10, 25], z = 1, sel = -1, hiLeg = -1, flight = null, drag = null, pinch = null;
  let ox = 0, oy = 0, dirty = true, countries = [], routeProg = 0;
  let last = performance.now(), lastBase = 0, lastTop = 0, pinScr = [], lastView = [0, 0, 1, 0, 0], topNeeded = true;

  /* ---------- ruta: arcos de círculo máximo, muestreados una sola vez ---------- */
  const legs = [];
  for (let i = 1; i < visited.length; i++) {
    const a = [visited[i - 1].lon, visited[i - 1].lat], b = [visited[i].lon, visited[i].lat];
    const it = geoInterpolate(a, b), n = Math.max(6, Math.ceil(geoDistance(a, b) * RAD2DEG / 2));
    const pts = []; for (let k = 0; k <= n; k++) pts.push(it(k / n));
    legs.push(pts);
  }
  const allPts = legs.flat();

  function resize() {
    const d = window.devicePixelRatio || 1; DPR = Math.min(d, 1.5); DPR2 = Math.min(d, 2); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    cv2.width = Math.round(W * DPR2); cv2.height = Math.round(H * DPR2); ctx2.setTransform(DPR2, 0, 0, DPR2, 0, 0); dirty = true; topNeeded = true;
  }
  resize();

  // versión simplificada de cada anillo (para vistas lejanas, donde los detalles finos no se ven)
  const area = (r) => { let a = 0; for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return a / 2; };
  const dec = (r, tol) => {
    const o = [r[0]]; let l = r[0];
    for (let i = 1; i < r.length - 1; i++) { const p = r[i]; if (Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) >= tol) { o.push(p); l = p; } }
    o.push(r[r.length - 1]);
    if (o.length < 4) return r;
    // d3 decide qué es «dentro» por el sentido del anillo: si al simplificar cambia o se deforma, se usa el original
    const a0 = area(r), a1 = area(o);
    return a0 * a1 > 0 && a1 / a0 > 0.7 && a1 / a0 < 1.3 ? o : r;
  };

  const selfX = (r) => {
    const n = r.length - 1;
    const ccw = (a, b, c) => (c[1] - a[1]) * (b[0] - a[0]) > (b[1] - a[1]) * (c[0] - a[0]);
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const a = r[i], b = r[i + 1], c = r[j], d = r[j + 1];
      if (ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d)) return true;
    }
    return false;
  };

  function setBorders(data) {
    countries = [];
    for (const [a3, , , polys] of data) {
      if (a3 === 'ATA') continue;
      const ps = [];
      for (const poly of polys) {
        const rings = poly.map((r) => { const c = []; for (let i = 0; i < r.length; i += 2) c.push([r[i], r[i + 1]]); return c; });
        // islotes degenerados o con el contorno cruzado sobre sí mismo: d3 los interpreta como «toda la esfera»
        if (Math.abs(area(rings[0])) < 1e-3 || rings.some((r) => r.length <= 80 && selfX(r))) continue;
        let a = 1e9, b = -1e9, c2 = 1e9, d = -1e9;
        for (const p of rings[0]) { if (p[0] < a) a = p[0]; if (p[0] > b) b = p[0]; if (p[1] < c2) c2 = p[1]; if (p[1] > d) d = p[1]; }
        const cl = (a <= 0 && b >= 0) || (c2 <= 0 && d >= 0) ? 1 : Math.cos(Math.min(Math.abs(c2), Math.abs(d)) * D2R);
        const rad = Math.min(Math.PI, Math.hypot((b - a) * (c2 <= 0 && d >= 0 ? 1 : cl), d - c2) / 2 * D2R + 0.01);
        ps.push({ s: Math.max(b - a, d - c2), c: [(a + b) / 2, (c2 + d) / 2], rad,
          f: { type: 'Polygon', coordinates: rings }, fl: { type: 'Polygon', coordinates: rings.map((r) => dec(r, 0.25)) } });
      }
      countries.push({ a3, ps });
    }
    dirty = true; wake();
  }

  const tOff = () => {
    const open = o.panelOpen(), mob = o.isMobile();
    return [open && !mob ? 200 : 0, open && mob ? H * 0.22 : 0];
  };

  /* ---------- dibujo ---------- */
  const wcache = new Map();
  const tw = (s, font) => { const k = font + s; let w = wcache.get(k); if (w === undefined) { ctx.font = font; w = ctx.measureText(s).width; wcache.set(k, w); } return w; };

  const setView = (v) => { const R = Math.min(W, H) * 0.40 * v[2]; proj.scale(R).translate([W / 2 - v[3], H / 2 - v[4]]).rotate([-v[0], -v[1]]); return R; };

  function drawBase() {
    const R = setView(lastView), cx = W / 2 - lastView[3], cy = H / 2 - lastView[4];
    ctx.clearRect(0, 0, W, H);
    const bgG = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
    bgG.addColorStop(0, '#0a1226'); bgG.addColorStop(1, '#03060f');
    ctx.fillStyle = bgG; ctx.fillRect(0, 0, W, H);
    // halo plano alrededor del globo
    if (R < 2500) {
      const g = ctx.createRadialGradient(cx, cy, R * 0.98, cx, cy, R * 1.16);
      g.addColorStop(0, 'rgba(90,150,255,.26)'); g.addColorStop(1, 'rgba(90,150,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.16, 0, 7); ctx.fill();
    }
    ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = '#0d1a3a'; ctx.fill();
    if (opt.grid) { ctx.beginPath(); path(grat); ctx.strokeStyle = 'rgba(120,160,255,.10)'; ctx.lineWidth = 0.6; ctx.stroke(); }

    if (opt.countries) {
      const minS = 1.4 / (R * D2R);                   // polígonos más pequeños que ~1.4 px se omiten
      const low = R * 0.25 * D2R < 2, cen = [lastView[0], lastView[1]];
      // Polígonos pequeños: se trazan a mano (d3 puede confundir su interior con «toda la esfera»); los grandes los recorta d3
      const s0 = Math.sin(cen[1] * D2R), c0 = Math.cos(cen[1] * D2R), l0 = cen[0] * D2R;
      const small = (rings) => {
        for (const r of rings) {
          let pen = false;
          for (const pt of r) {
            const ph = pt[1] * D2R;
            if (s0 * Math.sin(ph) + c0 * Math.cos(ph) * Math.cos(pt[0] * D2R - l0) < 0) { pen = false; continue; }
            const q = proj(pt);
            if (pen) ctx.lineTo(q[0], q[1]); else { ctx.moveTo(q[0], q[1]); pen = true; }
          }
          if (pen) ctx.closePath();
        }
      };
      ctx.lineJoin = 'round';
      for (const c of countries) {
        const v = visIso.has(c.a3), w = wishIso.has(c.a3);
        ctx.beginPath(); let any = false;
        for (const p of c.ps) { if (p.s < minS || geoDistance(cen, p.c) - p.rad > 1.6) continue; if (p.rad < 0.1) small(low ? p.fl.coordinates : p.f.coordinates); else path(low ? p.fl : p.f); any = true; }
        if (!any) continue;
        ctx.fillStyle = v ? '#c98a3a' : w ? '#2f5f9e' : '#1c2c54'; ctx.fill();
        ctx.strokeStyle = v ? 'rgba(255,205,120,.75)' : w ? 'rgba(150,210,255,.55)' : 'rgba(8,14,32,.85)';
        ctx.lineWidth = v || w ? 0.9 : 0.55; ctx.stroke();
      }
    }
    ctx.beginPath(); path({ type: 'Sphere' }); ctx.strokeStyle = 'rgba(140,180,255,.5)'; ctx.lineWidth = 1.2; ctx.stroke();

  }

  function drawTop(now) {
    setView(lastView);
    const ctx = ctx2, path = path2, rot = lastView;
    ctx.clearRect(0, 0, W, H);
    // ruta: se dibuja sola y luego queda con trazo animado; el tramo seleccionado se resalta
    if (opt.route && legs.length) {
      const pr = ease(routeProg) * legs.length, ph = (now / 1000 * 36) % 28;
      const seg = (k) => {
        const f = clamp(pr - k, 0, 1); if (f <= 0) return null;
        const L = legs[k], m = Math.max(2, Math.ceil(f * (L.length - 1)) + 1);
        return { type: 'LineString', coordinates: L.slice(0, m) };
      };
      ctx.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        for (let k = 0; k < legs.length; k++) {
          const hi = k === hiLeg; if ((pass === 1) !== hi) continue;
          const g = seg(k); if (!g) continue;
          ctx.beginPath(); path(g);
          ctx.globalAlpha = hiLeg < 0 || hi ? 1 : 0.3;
          if (hi) { ctx.setLineDash([]); ctx.strokeStyle = '#ffdc8c'; ctx.lineWidth = 3.2; }
          else { ctx.setLineDash([8, 6]); ctx.lineDashOffset = -ph; ctx.strokeStyle = '#ffc46b'; ctx.lineWidth = 1.8; }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1; ctx.setLineDash([]);
      if (routeProg >= 1 && allPts.length) {
        const q = allPts[Math.floor(((now / 14000) % 1) * (allPts.length - 1))], p = proj(q);
        if (p && geoDistance([rot[0], rot[1]], q) < 1.5) { ctx.beginPath(); ctx.arc(p[0], p[1], 3.2, 0, 7); ctx.fillStyle = '#fff3d6'; ctx.fill(); }
      }
    }

    // pines
    const cen = [rot[0], rot[1]], pulse = (now % 1400) / 1400, pl = [];
    pinScr = new Array(T.length).fill(null);
    for (let i = 0; i < T.length; i++) {
      const t = T[i];
      if (geoDistance(cen, [t.lon, t.lat]) > 1.45) continue;
      const p = proj([t.lon, t.lat]); if (!p || p[0] < -40 || p[0] > W + 40 || p[1] < -40 || p[1] > H + 40) continue;
      pinScr[i] = p;
      const v = t.status === 'visited', col = v ? '#ffb454' : '#5aa9ff', s = i === sel;
      if (s) { ctx.beginPath(); ctx.arc(p[0], p[1], 8 + pulse * 14, 0, 7); ctx.fillStyle = col; ctx.globalAlpha = 0.5 * (1 - pulse); ctx.fill(); ctx.globalAlpha = 1; }
      ctx.beginPath(); ctx.arc(p[0], p[1], s ? 9 : 6.5, 0, 7); ctx.fillStyle = col + '38'; ctx.fill();
      ctx.beginPath(); ctx.arc(p[0], p[1], s ? 5.2 : 3.8, 0, 7); ctx.fillStyle = col; ctx.fill();
      ctx.strokeStyle = '#070b17'; ctx.lineWidth = 1.5; ctx.stroke();
      pl.push({ i, x: p[0], y: p[1], pr: s ? 0 : v ? 1 : 2 });
    }
    // etiquetas sin pisarse (prioridad: seleccionada, visitadas, por visitar)
    if (opt.labels) {
      pl.sort((a, b) => a.pr - b.pr);
      const placed = [];
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
      for (const c of pl) {
        const s = c.i === sel, font = (s ? '600 13px' : '500 11.5px') + ' system-ui,sans-serif', name = T[c.i].name, w = tw(name, font);
        const r = { x: c.x + 10, y: c.y - 8, w, h: 16 };
        if (placed.some((q) => r.x < q.x + q.w + 4 && r.x + r.w + 4 > q.x && r.y < q.y + q.h && r.y + r.h > q.y)) continue;
        placed.push(r);
        ctx.font = font; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,9,20,.85)'; ctx.strokeText(name, r.x, c.y);
        ctx.fillStyle = s ? '#fff' : 'rgba(222,233,255,.88)'; ctx.fillText(name, r.x, c.y);
      }
    }
  }

  /* ---------- vuelos ---------- */
  function flyTo(lon, lat, zt, dur) {
    const d = geoDistance([rot[0], rot[1]], [lon, lat]);
    flight = { t0: performance.now(), dur: dur * 1000, from: [wrap(rot[0]), rot[1]], fz: z, to: [lon, lat], tz: zt, dip: Math.min(0.32, d * 0.22) };
    opt.spin = false; wake();
  }
  function flyToTrip(t, prev) {
    const mob = o.isMobile();
    if (prev) {
      const a = [prev.lon, prev.lat], b = [t.lon, t.lat], ang = geoDistance(a, b);
      if (ang * 6371 < 2500) {
        // tramo corto: se acerca hasta encuadrar los dos puntos
        const m = geoInterpolate(a, b)(0.5), [tox, toy] = tOff();
        const fit = 0.34 * Math.min(W - 2 * tox, H - 2 * toy), R0 = Math.min(W, H) * 0.40;
        flyTo(m[0], m[1], clamp(fit / (Math.sin(ang / 2) * R0), 1.25, 9), 2.6);
        return;
      }
    }
    flyTo(t.lon, t.lat, mob ? 1.3 : 1.35, 2.2);
  }
  const home = () => flyTo(10, 25, 1, 2.4);

  /* ---------- bucle ---------- */
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    let busy = false;
    if (flight) {
      const u = Math.min((now - flight.t0) / flight.dur, 1), e = ease(u);
      rot[0] = flight.from[0] + (((flight.to[0] - flight.from[0] + 540) % 360) - 180) * e;
      rot[1] = flight.from[1] + (flight.to[1] - flight.from[1]) * e;
      z = Math.exp(Math.log(flight.fz) + (Math.log(flight.tz) - Math.log(flight.fz)) * e) * (1 - flight.dip * Math.sin(Math.PI * e));
      if (u >= 1) { z = flight.tz; flight = null; }
      busy = true;
    } else if (opt.spin && !drag && !pinch) rot[0] = wrap(rot[0] + dt * 0.9);
    if (drag || pinch) busy = true;
    const [tx, ty] = tOff();
    if (Math.abs(tx - ox) > 0.3 || Math.abs(ty - oy) > 0.3) { ox += (tx - ox) * Math.min(1, dt * 5); oy += (ty - oy) * Math.min(1, dt * 5); busy = true; }
    else { ox = tx; oy = ty; }
    if (routeProg < 1) routeProg = Math.min(1, routeProg + dt / 4.5);
    // el globo (lo caro) solo se repinta si la vista cambia: a tope al arrastrar/volar, ~12 fps con giro lento
    const view = [rot[0], rot[1], z, ox, oy];
    const changed = dirty || view.some((v, k) => v !== lastView[k]);
    let pending = false;
    if (changed) { if (now - lastBase >= (busy ? 0 : 80)) { lastView = view; lastBase = now; dirty = false; topNeeded = true; drawBase(); } else pending = true; }
    // capa de ruta y pines: barata, 15-30 fps solo si hay algo animado
    const topAnim = opt.route || sel >= 0;
    if (topNeeded || (topAnim && now - lastTop >= (routeProg < 1 ? 33 : 83))) { lastTop = now; topNeeded = false; drawTop(now); }
    // cuándo toca el siguiente fotograma: 0 = ya (rAF), >0 = ms de espera, -1 = nada que animar (el bucle se duerme)
    if (busy) return 0;
    if (routeProg < 1) return 33;
    if (pending) return 40;
    if (opt.spin || topAnim) return 80;
    return -1;
  }

  let running = false;
  function loop(now) {
    const w = frame(now);
    if (w === 0) requestAnimationFrame(loop);
    else if (w > 0) setTimeout(() => requestAnimationFrame(loop), w);
    else running = false;
  }
  function wake() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(loop); }

  /* ---------- interacción ---------- */
  const ptrs = new Map();
  const Rnow = () => Math.min(W, H) * 0.40 * z;
  cv.addEventListener('pointerdown', (e) => {
    try { cv.setPointerCapture(e.pointerId); } catch (x) { /* nada */ }
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    flight = null; o.onUser(); wake();
    if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, r: [rot[0], rot[1]], moved: false };
    else if (ptrs.size === 2) { drag = null; const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z }; }
    cv.style.cursor = 'grabbing';
  });
  cv.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && ptrs.size >= 2) { const [a, b] = [...ptrs.values()]; z = clamp(pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, 0.6, 16); dirty = true; return; }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
    if (!drag.moved) return;
    const k = RAD2DEG / Rnow();
    rot[0] = wrap(drag.r[0] - dx * k); rot[1] = clamp(drag.r[1] + dy * k, -85, 85); dirty = true;
  });
  const up = (e) => {
    cv.style.cursor = 'grab';
    if (drag && !drag.moved && ptrs.size === 1 && e.type === 'pointerup') {
      let best = -1, bd = 28;
      pinScr.forEach((p, i) => { if (!p) return; const d = Math.hypot(p[0] - e.clientX, p[1] - e.clientY); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) o.onPick(best);
    }
    ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (ptrs.size === 0) drag = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); flight = null; o.onUser(); z = clamp(z * Math.exp(-e.deltaY * 0.0012), 0.6, 16); dirty = true; wake(); }, { passive: false });

  return {
    canvas: cv, opt, resize: () => { resize(); wake(); },
    setBorders,
    setOpt(k, v) { opt[k] = v; dirty = true; topNeeded = true; wake(); },
    select(i, leg) { sel = i; hiLeg = leg; topNeeded = true; wake(); },
    flyToTrip, home, wake, start: wake,
    state: () => ({ rot: [...rot], z, sel, hiLeg, flying: !!flight, routeProg, countries: countries.length }),
    jump(lon, lat, zz) { flight = null; rot = [lon, lat]; if (zz) z = zz; routeProg = 1; dirty = true; topNeeded = true; wake(); }
  };
}

// Editor de viajes (solo funciona con sesión iniciada; las reglas de Firestore lo exigen igualmente).
import * as S from './store.js?v=11';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lines = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);

export function renderLoginBox(box, { onDone, author = '' }) {
  let mode = 'login';
  try { mode = localStorage.getItem('diarioHasAccount') ? 'login' : 'register'; } catch { /* nada */ }
  const draw = () => {
    const reg = mode === 'register';
    box.innerHTML = `<h4>${author ? `¿Eres ${esc(author)}?` : 'Acceso de la autora'}</h4>
      <p class="note" style="margin:0 0 10px">${reg ? 'Crea tu cuenta para poder añadir tus viajes.' : 'Inicia sesión para añadir tus viajes.'}</p>
      <div class="f"><label>${reg ? 'Teléfono' : 'Teléfono o correo'}</label><input id="lgE" type="text" autocomplete="username" ${reg ? 'inputmode="tel"' : ''} placeholder="${reg ? 'Tu número de móvil' : 'Móvil o correo'}"></div>
      <div class="f"><label>Contraseña</label><input id="lgP" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" placeholder="${reg ? 'Mínimo 6 caracteres' : ''}"></div>
      ${reg ? '<div class="f"><label>Repite la contraseña</label><input id="lgP2" type="password" autocomplete="new-password"></div>' : ''}
      <button class="btn main" id="lgGo" style="width:100%">${reg ? 'Crear mi cuenta' : 'Entrar'}</button>
      <p class="err" id="lgErr"></p>
      <p class="note" style="text-align:center"><a href="#" id="lgSw" style="color:var(--warm)">${reg ? 'Ya tengo cuenta · Iniciar sesión' : 'No tengo cuenta · Crear mi cuenta'}</a></p>`;
    const go = async () => {
      const err = box.querySelector('#lgErr'), b = box.querySelector('#lgGo'), id = box.querySelector('#lgE').value, pw = box.querySelector('#lgP').value;
      err.textContent = '';
      if (reg && pw !== box.querySelector('#lgP2').value) { err.textContent = 'Las contraseñas no coinciden.'; return; }
      b.disabled = true; b.textContent = reg ? 'Creando…' : 'Entrando…';
      try {
        await (reg ? S.register(id, pw) : S.login(id, pw));
        try { localStorage.setItem('diarioHasAccount', '1'); } catch { /* nada */ }
        onDone();
      } catch (e) { err.textContent = S.friendlyErr(e); b.disabled = false; b.textContent = reg ? 'Crear mi cuenta' : 'Entrar'; }
    };
    box.querySelector('#lgGo').onclick = go;
    box.querySelector(reg ? '#lgP2' : '#lgP').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    box.querySelector('#lgSw').onclick = (e) => { e.preventDefault(); mode = reg ? 'login' : 'register'; draw(); };
  };
  draw();
}

export function renderSiteForm(box, blog, { onSaved }) {
  box.innerHTML = `<h4>Datos del blog</h4>
    <div class="f"><label>Título</label><input id="sT" value="${esc(blog.title)}"></div>
    <div class="f"><label>Subtítulo</label><input id="sS" value="${esc(blog.subtitle)}"></div>
    <div class="f"><label>Nombre de la autora</label><input id="sA" value="${esc(blog.author)}"></div>
    <div class="f"><label>Instagram</label><input id="sI" value="${esc(blog.instagram)}"></div>
    <button class="btn main" id="sGo" style="width:100%">Guardar datos del blog</button><p class="err" id="sErr"></p>`;
  box.querySelector('#sGo').onclick = async () => {
    const b = box.querySelector('#sGo'); b.disabled = true; b.textContent = 'Guardando…';
    try {
      await S.saveSite({ title: box.querySelector('#sT').value.trim(), subtitle: box.querySelector('#sS').value.trim(), author: box.querySelector('#sA').value.trim(), instagram: box.querySelector('#sI').value.trim() });
      onSaved();
    } catch (e) { box.querySelector('#sErr').textContent = S.friendlyErr(e); b.disabled = false; b.textContent = 'Guardar datos del blog'; }
  };
}

export async function openEditor(ctx, trip) {
  const { body, BUDGET_LABELS, onSaved, onCancel } = ctx;
  const isNew = !trip || !trip._db;
  const t = isNew ? { status: 'visited', rating: 4.5, days: 3, hue: Math.floor(Math.random() * 360), emoji: '📍', budget: {}, tags: [], highlights: [], food: [], tips: [] } : trip;
  let existing = [], removeIds = [], added = [];
  if (!isNew) { try { existing = await S.loadPhotos(t.id); } catch { /* sin fotos */ } }
  const val = (k) => esc(t[k] ?? '');
  const bud = t.budget || {};
  body.innerHTML = `
  <button class="back2" id="edCancel">← Cancelar</button>
  <h2 class="dtitle" style="font-size:22px;margin:6px 0 12px">${isNew ? 'Nuevo viaje' : 'Editar viaje'}</h2>
  <div class="f"><label>Tipo</label><select id="edStatus"><option value="visited">Ya fui</option><option value="wish">Quiero ir</option></select></div>
  <div class="f"><label>Buscar lugar</label><div class="row"><input id="edQ" placeholder="Ej. Lisboa, Kioto, Cusco…"><button class="btn" id="edQb" style="flex:none">Buscar</button></div><div id="edRes"></div></div>
  <div class="row">
    <div class="f"><label>Lugar</label><input id="edName" value="${val('name')}"></div>
    <div class="f"><label>País</label><input id="edCountry" value="${val('country')}"></div>
  </div>
  <div class="row">
    <div class="f"><label>Latitud</label><input id="edLat" type="number" step="any" value="${t.lat ?? ''}"></div>
    <div class="f"><label>Longitud</label><input id="edLon" type="number" step="any" value="${t.lon ?? ''}"></div>
  </div>
  <p class="note" id="edGeo">${isNew ? 'Busca el lugar para rellenar país, bandera y coordenadas.' : `${esc(t.cc)} ${esc(t.continent)} · ${esc(t.iso)}`}</p>
  <div id="edVisited">
    <div class="row">
      <div class="f"><label>Fecha de inicio</label><input id="edStart" type="date" value="${val('start')}"></div>
      <div class="f"><label>Días</label><input id="edDays" type="number" min="1" value="${t.days ?? 3}"></div>
    </div>
    <div class="row">
      <div class="f"><label>Nota</label><select id="edRating">${[5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1].map((r) => `<option value="${r}" ${r === t.rating ? 'selected' : ''}>${r.toLocaleString('es-ES')} ★</option>`).join('')}</select></div>
      <div class="f"><label>Época</label><select id="edSeason">${['Primavera', 'Verano', 'Otoño', 'Invierno'].map((s) => `<option ${s === t.season ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    </div>
    <div class="row">
      <div class="f"><label>Con quién</label><input id="edWith" value="${val('withWho')}" placeholder="En solitario, en pareja…"></div>
      <div class="f"><label>Emoji</label><input id="edEmoji" value="${val('emoji')}" maxlength="4"></div>
    </div>
    <div class="f"><label>Etiquetas (separadas por comas)</label><input id="edTags" value="${esc((t.tags || []).join(', '))}"></div>
    <div class="f"><label>Resumen</label><textarea id="edSummary" rows="3">${val('summary')}</textarea></div>
    <div class="f"><label>Lo mejor (una por línea)</label><textarea id="edHi" rows="3">${esc((t.highlights || []).join('\n'))}</textarea></div>
    <div class="f"><label>Qué comí (una por línea)</label><textarea id="edFood" rows="3">${esc((t.food || []).join('\n'))}</textarea></div>
    <div class="f"><label>Consejos (uno por línea)</label><textarea id="edTips" rows="3">${esc((t.tips || []).join('\n'))}</textarea></div>
    <h4>Presupuesto (€)</h4>
    <div class="row4">${Object.keys(BUDGET_LABELS).map((k) => `<div class="f"><label>${BUDGET_LABELS[k]}</label><input data-b="${k}" type="number" min="0" value="${bud[k] ?? 0}"></div>`).join('')}</div>
  </div>
  <div id="edWish" style="display:none">
    <div class="f"><label>Por qué quiero ir</label><textarea id="edWhy" rows="3">${val('why')}</textarea></div>
    <div class="row">
      <div class="f"><label>Cuándo</label><input id="edWhen" value="${val('whenIdea')}" placeholder="2027"></div>
      <div class="f"><label>Presupuesto (€)</label><input id="edEst" type="number" min="0" value="${t.budgetEst ?? ''}"></div>
    </div>
  </div>
  <h4>Fotos</h4>
  <div class="photos" id="edPh"></div>
  <label class="btn" style="display:block;text-align:center;margin-top:8px;cursor:pointer">＋ Añadir fotos<input id="edFiles" type="file" accept="image/*" multiple hidden></label>
  <p class="note">Se reducen solas a ~1400 px para que quepan en la base de datos gratuita.</p>
  <button class="btn main" id="edSave" style="width:100%;margin-top:14px">Guardar viaje</button>
  <p class="err" id="edErr"></p>`;

  const $q = (s) => body.querySelector(s);
  const st = $q('#edStatus'); st.value = t.status || 'visited';
  const syncSt = () => { $q('#edVisited').style.display = st.value === 'visited' ? '' : 'none'; $q('#edWish').style.display = st.value === 'wish' ? '' : 'none'; };
  st.onchange = syncSt; syncSt();
  $q('#edCancel').onclick = onCancel;

  // país / continente / bandera
  const geo = { cc: t.cc || '', iso: t.iso || '', continent: t.continent || '' };
  $q('#edQb').onclick = async () => {
    const q = $q('#edQ').value.trim(); if (!q) return;
    const res = $q('#edRes'); res.innerHTML = '<p class="note">Buscando…</p>';
    try {
      const r = await S.geocode(q);
      res.innerHTML = r.length ? r.map((x, i) => `<div class="res" data-r="${i}">${S.flagOf(x.cc)} <b>${esc(x.name)}</b> <span>${esc([x.region, x.country].filter(Boolean).join(', '))}</span></div>`).join('') : '<p class="note">Sin resultados.</p>';
      res.onclick = async (e) => {
        const el = e.target.closest('.res'); if (!el) return; const x = r[+el.dataset.r];
        const info = await S.countryByA2(x.cc);
        Object.assign(geo, { cc: S.flagOf(x.cc), iso: info.iso, continent: info.continent });
        $q('#edName').value = x.name; $q('#edCountry').value = x.country; $q('#edLat').value = x.lat.toFixed(4); $q('#edLon').value = x.lon.toFixed(4);
        $q('#edGeo').textContent = `${geo.cc} ${geo.continent} · ${geo.iso || 'sin código de país'}`;
        if ($q('#edStart').value) $q('#edSeason').value = S.seasonOf($q('#edStart').value, x.lat);
        res.innerHTML = '';
      };
    } catch { res.innerHTML = '<p class="err">No pude buscar ahora. Rellena latitud y longitud a mano.</p>'; }
  };
  $q('#edQ').onkeydown = (e) => { if (e.key === 'Enter') $q('#edQb').click(); };
  $q('#edStart').onchange = () => { const la = parseFloat($q('#edLat').value); if ($q('#edStart').value && Number.isFinite(la)) $q('#edSeason').value = S.seasonOf($q('#edStart').value, la); };

  // fotos
  const drawPh = () => {
    const keep = existing.filter((p) => !removeIds.includes(p.id));
    $q('#edPh').innerHTML = keep.map((p) => `<div class="ph"><img src="${p.data}" alt=""><button data-rm="${p.id}" aria-label="Quitar">✕</button></div>`).join('')
      + added.map((a, i) => `<div class="ph"><img src="${a.thumb}" alt=""><button data-add="${i}" aria-label="Quitar">✕</button></div>`).join('');
  };
  drawPh();
  $q('#edPh').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.rm) removeIds.push(b.dataset.rm); else added.splice(+b.dataset.add, 1);
    drawPh();
  };
  $q('#edFiles').onchange = async (e) => {
    const files = [...e.target.files]; e.target.value = '';
    const btn = $q('#edSave'); btn.disabled = true; btn.textContent = 'Procesando fotos…';
    for (const f of files) { try { added.push(await S.processImage(f)); drawPh(); } catch { $q('#edErr').textContent = 'No pude leer una de las fotos.'; } }
    btn.disabled = false; btn.textContent = 'Guardar viaje';
  };

  $q('#edSave').onclick = async () => {
    const err = $q('#edErr'); err.textContent = '';
    const name = $q('#edName').value.trim(), lat = parseFloat($q('#edLat').value), lon = parseFloat($q('#edLon').value);
    if (!name) { err.textContent = 'Falta el nombre del lugar.'; return; }
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) { err.textContent = 'Latitud o longitud no válidas. Usa el buscador.'; return; }
    const out = { ...(isNew ? {} : t), status: st.value, name, country: $q('#edCountry').value.trim(), lat, lon, cc: geo.cc || '🏳️', iso: geo.iso, continent: geo.continent || 'Otros' };
    if (!out.country) { err.textContent = 'Falta el país.'; return; }
    if (st.value === 'visited') {
      const start = $q('#edStart').value;
      if (!start) { err.textContent = 'Falta la fecha de inicio.'; return; }
      const budget = {}; body.querySelectorAll('[data-b]').forEach((i) => { budget[i.dataset.b] = Math.max(0, parseFloat(i.value) || 0); });
      Object.assign(out, {
        start, days: Math.max(1, parseInt($q('#edDays').value) || 1), rating: parseFloat($q('#edRating').value), season: $q('#edSeason').value,
        withWho: $q('#edWith').value.trim() || 'En solitario', emoji: $q('#edEmoji').value.trim() || '📍', hue: t.hue ?? 30,
        tags: $q('#edTags').value.split(',').map((x) => x.trim().replace(/^#/, '')).filter(Boolean),
        summary: $q('#edSummary').value.trim(), highlights: lines($q('#edHi').value), food: lines($q('#edFood').value), tips: lines($q('#edTips').value), budget
      });
    } else {
      Object.assign(out, { why: $q('#edWhy').value.trim(), whenIdea: $q('#edWhen').value.trim() || '—', budgetEst: Math.max(0, parseFloat($q('#edEst').value) || 0), emoji: $q('#edEmoji')?.value?.trim() || t.emoji || '📍', hue: t.hue ?? 200 });
    }
    const btn = $q('#edSave'); btn.disabled = true; btn.textContent = 'Guardando…';
    try { const id = await S.saveTrip(out, { existing, removeIds, added }); onSaved(id); }
    catch (e) { err.textContent = S.friendlyErr(e); btn.disabled = false; btn.textContent = 'Guardar viaje'; }
  };
}

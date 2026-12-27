import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { Lensflare, LensflareElement } from 'three/addons/objects/Lensflare.js';
import { astro, eclDir, DEG, EPS } from './astro.js';
import { BUDGET_LABELS, BUDGET_COLORS } from './trips.js';
import * as ST from './store.js?v=10';
import * as AD from './admin.js?v=10';
import * as MP from './map.js?v=10';
import * as SH from './shaders.js';

const $ = (id) => document.getElementById(id);
const showErr = (m) => { const e = $('err'); e.style.display = 'flex'; e.textContent = m; };

ST.loadData().then((d) => boot(d)).catch((err) => { console.error(err); showErr('No se pudo iniciar: ' + (err && err.message || err)); });

async function boot(DATA) {
  const TRIPS = DATA.trips, BLOG = DATA.blog;
  // estilo del globo: 'vector' (plano y ligero, sin WebGL) o '3d' (realista). ?estilo=vector lo fija desde la URL.
  const VEC = (() => { try { const q = new URLSearchParams(location.search).get('estilo'); if (q) { localStorage.setItem('diarioEstilo', q === 'vector' ? 'vector' : '3d'); history.replaceState(null, '', location.pathname + location.hash); } return localStorage.getItem('diarioEstilo') === 'vector'; } catch (e) { return false; } })();
  const VM = VEC ? await import('./vector.js?v=10') : null;
  let V = null;
  /* ---------- renderer, escena, cámara ---------- */
  const canvas = $('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const PR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(PR);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.05, 9000);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 1.06;
  controls.maxDistance = 500;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.15;
  controls.enablePan = false;

  /* ---------- texturas ---------- */
  const mgr = new THREE.LoadingManager();
  mgr.onProgress = (u, i, n) => { $('loadBar').style.width = (i / n * 100) + '%'; };
  mgr.onLoad = () => { $('loadBar').style.width = '100%'; setTimeout(() => $('load').classList.add('gone'), 250); };
  mgr.onError = (u) => console.warn('No cargó', u);
  const tl = new THREE.TextureLoader(mgr);
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const tex = (f, srgb) => {
    if (VEC) return new THREE.Texture();      // en modo vectorial no se descargan texturas
    const t = tl.load('./tex/' + f);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = aniso;
    return t;
  };
  const T = {
    day: tex('earth_atmos_2048.jpg', true),
    night: tex('earth_lights_2048.png', true),
    spec: tex('earth_specular_2048.jpg'),
    normal: tex('earth_normal_2048.jpg'),
    cloud: tex('earth_clouds_density.png'),
    flare0: tex('lensflare0.png', true),
    flare3: tex('lensflare3.png', true)
  };

  /* ---------- uniforms compartidos ---------- */
  const SUN_I = 1.65;
  const sunDir = new THREE.Vector3(0, 0, 1);

  /* ---------- cielo: Vía Láctea + estrellas ---------- */
  const galPole = new THREE.Vector3(...eclDir(180 * DEG, 29.8 * DEG)).normalize();
  const galCenter = new THREE.Vector3(...eclDir(266.4 * DEG, -5.6 * DEG)).normalize();
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SH.skyVert, fragmentShader: SH.skyFrag, side: THREE.BackSide, depthWrite: false,
    uniforms: { uPole: { value: galPole }, uCenter: { value: galCenter }, uAmount: { value: 0.6 } }
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 32), skyMat);
  sky.renderOrder = -2; sky.frustumCulled = false;
  scene.add(sky);

  const starGroup = (() => {
    const N = 7000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
    let i = 0;
    const rnd = (() => { let s = 1234567; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();
    while (i < N) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      const d = new THREE.Vector3(r * Math.cos(a), u, r * Math.sin(a));
      const b = d.dot(galPole);
      if (rnd() > 0.22 + 0.78 * Math.exp(-b * b / (2 * 0.22 * 0.22))) continue;
      pos.set([d.x * 2500, d.y * 2500, d.z * 2500], i * 3);
      const t = rnd();
      const c = new THREE.Color().setRGB(1.0 - t * 0.35, 0.78 + t * 0.12 + (t > 0.5 ? 0.1 : 0), 0.62 + t * 0.45);
      const br = 0.25 + 0.75 * Math.pow(rnd(), 2.5);
      col.set([c.r * br, c.g * br, c.b * br], i * 3);
      size[i] = 1.2 + Math.pow(rnd(), 14) * 4.5;
      i++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const m = new THREE.ShaderMaterial({
      vertexShader: SH.starVert, fragmentShader: SH.starFrag, transparent: false, depthWrite: false,
      blending: THREE.AdditiveBlending, uniforms: { uPR: { value: PR }, uAmount: { value: 1.6 } }
    });
    const p = new THREE.Points(g, m);
    p.renderOrder = -1; p.frustumCulled = false;
    scene.add(p);
    return p;
  })();

  /* ---------- Tierra ---------- */
  const tilt = new THREE.Group();
  tilt.rotation.z = -EPS;
  scene.add(tilt);
  const spin = new THREE.Group();
  tilt.add(spin);

  const earthMat = new THREE.ShaderMaterial({
    vertexShader: SH.surfaceVert, fragmentShader: SH.earthFrag,
    uniforms: {
      uDay: { value: T.day }, uNight: { value: T.night }, uSpec: { value: T.spec },
      uNormal: { value: T.normal }, uCloud: { value: T.cloud },
      uSun: { value: sunDir }, uSunI: { value: SUN_I }, uBump: { value: 1 }, uLights: { value: 1 }, uShadow: { value: 1 }
    }
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 256, 128), earthMat);
  spin.add(earth);

  const cloudMat = new THREE.ShaderMaterial({
    vertexShader: SH.surfaceVert, fragmentShader: SH.cloudFrag, transparent: true, depthWrite: false,
    uniforms: { uCloud: { value: T.cloud }, uSun: { value: sunDir }, uSunI: { value: SUN_I } }
  });
  const cloudSpin = new THREE.Group();
  spin.add(cloudSpin);
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.008, 192, 96), cloudMat);
  cloudSpin.add(clouds);

  // Atmósfera (dispersión Rayleigh + Mie)
  const RA = 1.035;
  const atmoMat = new THREE.ShaderMaterial({
    vertexShader: SH.atmoVert, fragmentShader: SH.atmoFrag, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.FrontSide,
    uniforms: { uSun: { value: sunDir }, uIntensity: { value: 9 }, uRA: { value: RA } }
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(RA, 128, 64), atmoMat);
  scene.add(atmo);

  // Cuadrícula geográfica
  const ll = (lat, lon, r = 1.0025) => new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)).multiplyScalar(r);
  const grid = new THREE.Group();
  (() => {
    const soft = [], hard = [];
    const circle = (lat, out) => { for (let i = 0; i < 180; i++) out.push(ll(lat, i / 180 * 2 * Math.PI), ll(lat, (i + 1) / 180 * 2 * Math.PI)); };
    const merid = (lon, out) => { for (let i = 0; i < 90; i++) out.push(ll(-Math.PI / 2 + i / 90 * Math.PI, lon), ll(-Math.PI / 2 + (i + 1) / 90 * Math.PI, lon)); };
    for (let la = -75; la <= 75; la += 15) if (la !== 0) circle(la * DEG, soft);
    for (let lo = 0; lo < 360; lo += 15) if (lo !== 0 && lo !== 180) merid(lo * DEG, soft);
    circle(0, hard); circle(EPS, hard); circle(-EPS, hard); circle((90 * DEG) - EPS, hard); circle(-(90 * DEG) + EPS, hard);
    merid(0, hard); merid(Math.PI, hard);
    const mk = (pts, color, op) => new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }));
    grid.add(mk(soft, 0x7fb6ff, 0.22), mk(hard, 0xffc36b, 0.55));
  })();
  grid.visible = false;
  spin.add(grid);
  /* ---------- fronteras y países coloreados ---------- */
  const bCanvas = document.createElement('canvas'); bCanvas.width = VEC ? 16 : 4096; bCanvas.height = VEC ? 8 : 2048;
  const bTex = new THREE.CanvasTexture(bCanvas);
  bTex.colorSpace = THREE.SRGBColorSpace; bTex.anisotropy = aniso;
  const bordersMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uMap: { value: bTex }, uSun: { value: sunDir } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform sampler2D uMap; uniform vec3 uSun; varying vec2 vUv; varying vec3 vN; void main(){ vec4 c=texture2D(uMap,vUv); float d=dot(normalize(vN),uSun); float k=0.5+0.5*smoothstep(-0.15,0.3,d); gl_FragColor=vec4(c.rgb,c.a*k); }'
  });
  const bordersMesh = new THREE.Mesh(new THREE.SphereGeometry(1.0015, 128, 64), bordersMat);
  bordersMesh.renderOrder = 1;
  spin.add(bordersMesh);
  (VEC ? Promise.resolve([]) : ST.loadBorders()).then((data) => {
    const g = bCanvas.getContext('2d'), W = bCanvas.width, Hh = bCanvas.height;
    const vis = new Set(TRIPS.filter((t) => t.status === 'visited').map((t) => t.iso));
    const wsh = new Set(TRIPS.filter((t) => t.status === 'wish').map((t) => t.iso));
    const paths = [];
    for (const [iso, , , polys] of data) {
      if (iso === 'ATA') continue;
      const p = new Path2D();
      for (const poly of polys) for (const ring of poly) {
        for (let k = 0; k < ring.length; k += 2) {
          const x = (ring[k] + 180) / 360 * W, y = (90 - ring[k + 1]) / 180 * Hh;
          k ? p.lineTo(x, y) : p.moveTo(x, y);
        }
        p.closePath();
      }
      paths.push([iso, p]);
    }
    g.lineJoin = 'round';
    for (const [iso, p] of paths) {
      if (vis.has(iso)) { g.fillStyle = 'rgba(255,170,60,0.34)'; g.fill(p, 'evenodd'); }
      else if (wsh.has(iso)) { g.fillStyle = 'rgba(110,185,255,0.20)'; g.fill(p, 'evenodd'); }
    }
    g.strokeStyle = 'rgba(255,255,255,0.30)'; g.lineWidth = 1.3;
    for (const [, p] of paths) g.stroke(p);
    g.lineWidth = 2.6;
    for (const [iso, p] of paths) {
      if (vis.has(iso)) { g.strokeStyle = 'rgba(255,205,120,0.95)'; g.stroke(p); }
      else if (wsh.has(iso)) { g.strokeStyle = 'rgba(150,210,255,0.85)'; g.stroke(p); }
    }
    bTex.needsUpdate = true;
  }).catch((e) => console.warn('fronteras', e));

  /* ---------- viajes: datos derivados ---------- */
  const visited = TRIPS.filter((t) => t.status === 'visited').sort((a, b) => a.start.localeCompare(b.start));
  const wishes = TRIPS.filter((t) => t.status === 'wish');
  const ALL = [...visited, ...wishes];
  const idxOf = Object.fromEntries(ALL.map((t, i) => [t.id, i]));
  const hav = (a, b) => {
    const R = 6371, dLa = (b.lat - a.lat) * DEG, dLo = (b.lon - a.lon) * DEG;
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(dLo / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  let kmTotal = 0;
  for (let i = 1; i < visited.length; i++) kmTotal += hav(visited[i - 1], visited[i]);
  const total = (t) => Object.values(t.budget || {}).reduce((a, b) => a + b, 0);
  const S = {
    countries: new Set(visited.map((t) => t.country)).size,
    places: visited.length,
    km: Math.round(kmTotal),
    days: visited.reduce((a, t) => a + t.days, 0),
    spend: visited.reduce((a, t) => a + total(t), 0)
  };
  const E = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (n) => Math.round(n).toLocaleString('es-ES');
  const fmtDate = (iso) => { const s = new Date(iso + 'T12:00:00Z').toLocaleDateString('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' }); return s.charAt(0).toUpperCase() + s.slice(1); };
  const starStr = (r) => { const f = Math.floor(r), h = r - f >= 0.5; return '★'.repeat(f) + (h ? '½' : '') + '☆'.repeat(5 - f - (h ? 1 : 0)); };
  const bg = (t) => (t.photos && t.photos[0])
    ? `background-image:url('${t.photos[0]}')`
    : `background-image:linear-gradient(135deg,hsl(${t.hue},68%,46%),hsl(${(t.hue + 45) % 360},62%,22%))`;

  /* ---------- pines 3D ---------- */
  const mkDot = (fill, ring, dashed) => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, fill + 'ff'); gr.addColorStop(0.28, fill + 'e6'); gr.addColorStop(0.55, fill + '40'); gr.addColorStop(1, fill + '00');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    if (ring) {
      g.strokeStyle = ring; g.lineWidth = 7; if (dashed) g.setLineDash([12, 9]);
      g.beginPath(); g.arc(64, 64, 34, 0, Math.PI * 2); g.stroke();
    }
    return new THREE.CanvasTexture(c);
  };
  const pinPos = ALL.map((t) => ll(t.lat * DEG, t.lon * DEG, 1.004));
  const mkPoints = (list, tx, size) => {
    const pts = new THREE.Points(new THREE.BufferGeometry().setFromPoints(list.map((t) => pinPos[idxOf[t.id]])),
      new THREE.PointsMaterial({ size, sizeAttenuation: false, map: tx, transparent: true, depthWrite: false, alphaTest: 0.01 }));
    pts.renderOrder = 5;
    spin.add(pts); return pts;
  };
  const visPts = mkPoints(visited, mkDot('#ffb347', null), 26);
  const wishPts = mkPoints(wishes, mkDot('#7fc4ff', '#bfe3ff', false), 30);
  const selTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.stroke();
    return new THREE.CanvasTexture(c);
  })();
  const selPt = new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]),
    new THREE.PointsMaterial({ size: 40, sizeAttenuation: false, map: selTex, transparent: true, depthWrite: false, alphaTest: 0.01 }));
  selPt.visible = false; selPt.renderOrder = 6; spin.add(selPt);

  /* ---------- ruta entre viajes (arcos de círculo máximo, con tubo fino) ---------- */
  const routeGroup = new THREE.Group(); spin.add(routeGroup);
  const TUBE_R0 = 0.0042;
  const tubes = [], allPts = [], legMats = [];
  const routeR = { value: 0.0042 };   // grosor del tubo; se ajusta con el zoom en cada fotograma
  const COL_BASE = new THREE.Color(1.0, 0.70, 0.32), COL_HI = new THREE.Color(1.0, 0.86, 0.55);
  const highlightLeg = (k) => legMats.forEach((mt, j) => { mt.uniforms.uColor.value.copy(j === k ? COL_HI : COL_BASE); mt.uniforms.uOp.value = k < 0 ? 0.9 : (j === k ? 1 : 0.45); });
  (() => {
    for (let i = 1; i < visited.length; i++) {
      const a = pinPos[idxOf[visited[i - 1].id]].clone().normalize(), b = pinPos[idxOf[visited[i].id]].clone().normalize();
      const ang = a.angleTo(b), N = Math.max(16, Math.round(ang * 40));
      const pts = [];
      for (let k = 0; k <= N; k++) {
        const u = k / N;
        const v = new THREE.Vector3().copy(a).lerp(b, u).normalize();
        pts.push(v.multiplyScalar(1.006 + Math.max(0.012, 0.16 * ang / Math.PI) * Math.sin(Math.PI * u)));
      }
      allPts.push(...pts);
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N * 2, TUBE_R0, 6, false);
      g.setDrawRange(0, 0);
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uR: routeR, uColor: { value: COL_BASE.clone() }, uOp: { value: 0.9 } },
        vertexShader: `uniform float uR; void main(){ vec3 c = position - normal * ${TUBE_R0.toFixed(5)}; vec3 p = c + normal * uR; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
        fragmentShader: 'uniform vec3 uColor; uniform float uOp; void main(){ gl_FragColor = vec4(uColor * uOp, 1.0); }'
      });
      legMats.push(mat);
      const m = new THREE.Mesh(g, mat); m.renderOrder = 4; m.frustumCulled = false;
      routeGroup.add(m); tubes.push(m);
    }
  })();
  const runner = new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]),
    new THREE.PointsMaterial({ size: 22, sizeAttenuation: false, map: mkDot('#fff3d6', null), transparent: true, depthWrite: false, alphaTest: 0.01 }));
  runner.renderOrder = 7; runner.visible = false; routeGroup.add(runner);
  let routeProg = 0, routeDone = false;

  /* ---------- etiquetas HTML ---------- */
  const labelsEl = $('labels');
  const labelEls = ALL.map((t, i) => {
    const d = document.createElement('div'); d.className = 'pin' + (t.status === 'wish' ? ' wish' : '');
    d.textContent = `${t.cc} ${t.name}`;
    d.addEventListener('click', (e) => { e.stopPropagation(); select(i, true); });
    labelsEl.appendChild(d); return d;
  });

  /* ---------- sol ---------- */
  const SUN_DIST = 420;
  const sunAnchor = new THREE.Object3D(); scene.add(sunAnchor);
  sunAnchor.add(new THREE.Mesh(new THREE.SphereGeometry(2.4, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(60, 52, 38) })));
  const flare = new Lensflare();
  flare.addElement(new LensflareElement(T.flare0, 260, 0, new THREE.Color(0.9, 0.75, 0.55)));
  flare.addElement(new LensflareElement(T.flare3, 50, 0.45, new THREE.Color(0.5, 0.65, 1.0)));
  flare.addElement(new LensflareElement(T.flare3, 90, 0.65, new THREE.Color(0.9, 0.6, 0.35)));
  flare.addElement(new LensflareElement(T.flare3, 36, 0.85, new THREE.Color(0.6, 0.9, 0.7)));
  sunAnchor.add(flare);

  /* ---------- post-proceso ---------- */
  const rt = new THREE.WebGLRenderTarget(innerWidth * PR, innerHeight * PR, { type: THREE.HalfFloatType, samples: 0 });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(PR); composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.65, 1.0);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(new FXAAPass());

  /* ---------- tiempo y luz ---------- */
  let simMs = Date.now(), liveSun = false;   // liveSun=false → siempre de día en el destino
  let focusLon = null;                        // longitud del destino seleccionado
  const H = 3600e3;
  function targetMs() {
    const now = Date.now();
    if (liveSun || focusLon === null) return now;
    const d0 = now - (now % 86400e3);
    return d0 + (12 - focusLon / 15) * H;
  }
  let tm = null;
  const retime = () => {
    const diff = ((targetMs() - simMs + 12 * H) % (24 * H) + 24 * H) % (24 * H) - 12 * H;
    tm = { t0: performance.now(), dur: 2200, from: simMs, to: simMs + diff };
  };
  let A = astro(simMs);
  const tmpQ = new THREE.Quaternion();
  function applyTime() {
    A = astro(simMs);
    sunDir.set(...eclDir(A.L)).normalize();
    spin.rotation.y = A.gmst - Math.PI / 2;
    cloudSpin.rotation.y = ((simMs / 1000) * 1.2e-6) % (2 * Math.PI);
    sunAnchor.position.copy(sunDir).multiplyScalar(SUN_DIST);
  }

  /* ---------- interfaz ---------- */
  $('ttl').textContent = BLOG.title; $('sub').textContent = BLOG.subtitle;
  document.title = BLOG.title;
  if (!BLOG.demo) $('demo').remove(); else { $('demo').firstElementChild.textContent = DATA.source === 'offline' ? 'Sin conexión con la base de datos · viajes de ejemplo' : 'Viajes de ejemplo · la autora los sustituye al añadir los suyos'; $('demoX').onclick = () => $('demo').remove(); }
  const statsEl = $('stats');
  statsEl.innerHTML = [
    [S.countries, 'países', ''], [S.places, 'destinos', ''], [nf(S.km), 'km en ruta', 'x'], [S.days, 'días fuera', 'x'], [nf(S.spend) + ' €', 'gastados', 'x']
  ].map(([v, l, c]) => `<div class="st ${c}"><b>${v}</b><span>${l}</span></div>`).join('');

  const side = $('side'), body = $('body'), tabsEl = $('tabs');
  let tab = 'trips', sel = -1, filter = 'all', yearFilter = '';
  const TABS = [['trips', 'Viajes'], ['data', 'Datos'], ['set', 'Ajustes']];
  tabsEl.innerHTML = TABS.map(([k, l]) => `<button data-k="${k}">${l}</button>`).join('') + '<button class="home" data-k="home" title="Ver todo el mundo" aria-label="Ver todo el mundo">🌍</button>';
  tabsEl.onclick = (e) => { const k = e.target.dataset && e.target.dataset.k; if (k === 'home') { goHome(); } else if (k) { stopTour(); tab = k; sel = -1; hideSel(); render(); } };
  const isMobile = () => innerWidth <= 760;
  let panelOpen = true;
  function setPanel(v) { panelOpen = v; if (V) V.wake(); side.classList.toggle('closed', !v); $('fab').textContent = v ? '✕' : '☰ Viajes'; }
  $('fab').onclick = () => setPanel(!panelOpen);
  setPanel(panelOpen);

  const cardHTML = (t) => {
    const i = idxOf[t.id];
    const sub = t.status === 'wish' ? `${E(t.country)} · idea para ${E(t.whenIdea)}` : `${E(t.country)} · ${fmtDate(t.start)}`;
    return `<div class="card" data-i="${i}"><div class="thumb" style="${bg(t)}">${t.photos && t.photos[0] ? '' : E(t.emoji)}</div>
      <div><h3>${E(t.cc)} ${E(t.name)}</h3><small>${sub}</small>${t.status === 'wish' ? '' : `<span class="stars">${starStr(t.rating)}</span>`}</div>
      ${t.status === 'wish' ? '<span class="wishmark">Por visitar</span>' : ''}</div>`;
  };

  let adminUser = null, isAdm = false;
  let installEv = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEv = e; if (tab === 'set' && sel < 0) render(); });
  addEventListener('appinstalled', () => { installEv = null; if (tab === 'set' && sel < 0) render(); });
  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const reloadTo = (id) => { try { if (id) sessionStorage.setItem('openTrip', id); } catch (e) { /* nada */ } location.reload(); };
  const lightbox = (src) => {
    const d = document.createElement('div'); d.className = 'lb2'; d.innerHTML = `<img src="${src}" alt="">`;
    d.onclick = () => d.remove(); document.body.appendChild(d);
  };
  const edCtx = () => ({ body, BUDGET_LABELS, onSaved: (id) => reloadTo(id), onCancel: () => { render(); } });

  function renderTrips() {
    const years = [...new Set(visited.map((t) => t.start.slice(0, 4)))].sort().reverse();
    const chips = [['all', 'Todos'], ['visited', 'Visitados'], ['wish', 'Por visitar']];
    let list = ALL;
    if (filter === 'visited') list = visited.slice().reverse();
    else if (filter === 'wish') list = wishes;
    else list = [...visited.slice().reverse(), ...wishes];
    if (yearFilter) list = list.filter((t) => t.status === 'visited' && t.start.startsWith(yearFilter));
    body.innerHTML = `<div class="chips">${chips.map(([k, l]) => `<button class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
      <div class="chips">${years.map((y) => `<button class="chip ${yearFilter === y ? 'on' : ''}" data-y="${y}">${y}</button>`).join('')}</div>
      <button class="btn main" id="tour" style="width:100%;margin-bottom:12px">${touring ? '■ Parar el recorrido' : '▶ Recorrer la ruta en orden'}</button>
      ${isAdm ? '<button class="btn main" id="newTrip" style="width:100%;margin-bottom:12px">＋ Añadir viaje</button>' : ''}
      ${list.map(cardHTML).join('') || '<p class="note">Nada con ese filtro.</p>'}
      ${adminUser ? '' : '<p class="note" style="text-align:center;margin-top:14px"><a href="#" id="goAdmin" style="color:var(--dim)">🔒 Acceso de la autora</a></p>'}`;
  }

  function renderDetail(i) {
    const t = ALL[i];
    const v = t.status === 'visited';
    const vi = visited.indexOf(t);
    let h = `<div class="hero" style="${bg(t)}">${t.photos && t.photos[0] ? '' : E(t.emoji)}<button class="back" id="back">← Todos</button></div>
      <h2 class="dtitle">${E(t.cc)} ${E(t.name)}</h2>
      <div class="dsub">${E(t.country)} · ${v ? fmtDate(t.start) : 'Por visitar, idea para ' + E(t.whenIdea)}</div>`;
    if (v) {
      const tot = total(t);
      h += `<div><span class="stars" style="font-size:15px">${starStr(t.rating)}</span> <span style="color:var(--dim);font-size:12px">${t.rating.toLocaleString('es-ES', { minimumFractionDigits: 1 })}/5</span></div>
        <div style="margin:8px 0">${t.tags.map((x) => `<span class="tag">#${E(x)}</span>`).join('')}</div>
        <p style="margin:6px 0 0">${E(t.summary)}</p>
        <div class="facts"><div class="fact"><b>${t.days}</b><span>días</span></div><div class="fact"><b>${nf(tot)} €</b><span>total</span></div><div class="fact"><b>${nf(tot / t.days)} €</b><span>al día</span></div>
        <div class="fact"><b>${E(t.season)}</b><span>época</span></div><div class="fact"><b>${E(t.withWho)}</b><span>compañía</span></div><div class="fact"><b>${nf(vi > 0 ? hav(visited[vi - 1], t) : 0)}</b><span>km desde el anterior</span></div></div>
        <h4>Lo mejor</h4><ul class="l">${t.highlights.map((x) => `<li data-i="✦">${E(x)}</li>`).join('')}</ul>
        <h4>Qué comí</h4><ul class="l">${t.food.map((x) => `<li data-i="🍴">${E(x)}</li>`).join('')}</ul>
        <h4>Consejos</h4><ul class="l">${t.tips.map((x) => `<li data-i="💡">${E(x)}</li>`).join('')}</ul>
        <h4>Presupuesto</h4><div class="stack">${Object.keys(BUDGET_LABELS).map((k) => `<i style="width:${t.budget[k] / tot * 100}%;background:${BUDGET_COLORS[k]}"></i>`).join('')}</div>
        <div class="leg">${Object.keys(BUDGET_LABELS).map((k) => `<span><u style="background:${BUDGET_COLORS[k]}"></u>${BUDGET_LABELS[k]} <b>${nf(t.budget[k])} €</b></span>`).join('')}</div>`;
    } else {
      h += `<p style="margin:6px 0 0">${E(t.why)}</p>
        <div class="facts"><div class="fact"><b>${E(t.whenIdea)}</b><span>cuándo</span></div><div class="fact"><b>~${nf(t.budgetEst)} €</b><span>presupuesto</span></div><div class="fact"><b>${E(t.continent)}</b><span>continente</span></div></div>`;
    }
    const pool = v ? visited : wishes, pi = pool.indexOf(t);
    h += `<div id="gal" class="gal"></div>`;
    if (v) h += `<button class="btn" id="seeMap" style="width:100%;margin-top:12px">🗺 Ver en mapa de calles</button>`;
    if (isAdm && t._db) h += `<div class="nav"><button class="btn" id="edTrip">✎ Editar</button><button class="btn" id="delTrip">🗑 Borrar</button></div>`;
    h += `<div class="nav"><button class="btn" id="prev" ${pi <= 0 ? 'disabled style="opacity:.4"' : ''}>← Anterior</button><button class="btn" id="next" ${pi >= pool.length - 1 ? 'disabled style="opacity:.4"' : ''}>Siguiente →</button></div>`;
    body.innerHTML = h;
    body.scrollTop = 0;
    if (t._db) ST.loadPhotos(t.id).then((ph) => {
      if (sel !== i || !ph.length) return;
      const hero = body.querySelector('.hero'); if (hero) { hero.style.backgroundImage = `url('${ph[0].data}')`; hero.firstChild.textContent = ''; }
      const g = $('gal'); if (g) { g.innerHTML = ph.map((p) => `<img src="${p.data}" alt="" loading="lazy">`).join(''); g.onclick = (e) => { if (e.target.tagName === 'IMG') lightbox(e.target.src); }; }
    }).catch(() => {});
    const sm = $('seeMap'); if (sm) sm.onclick = () => MP.openMap({ visited, trip: t, onOpen: (tr) => select(idxOf[tr.id], true) });
    const ed = $('edTrip'); if (ed) ed.onclick = () => AD.openEditor(edCtx(), t);
    const dl = $('delTrip'); if (dl) dl.onclick = async () => {
      if (!dl.dataset.armed) { dl.dataset.armed = '1'; dl.textContent = '¿Seguro? Pulsa otra vez'; setTimeout(() => { if (dl.isConnected) { delete dl.dataset.armed; dl.textContent = '🗑 Borrar'; } }, 4000); return; }
      dl.disabled = true; dl.textContent = 'Borrando…';
      try { await ST.deleteTrip(t.id); reloadTo(''); } catch (e) { dl.textContent = ST.friendlyErr(e); }
    };
    $('back').onclick = () => { stopTour(); sel = -1; hideSel(); render(); };
    const step = (d) => { const n = pool[pi + d]; if (n) select(idxOf[n.id], true); };
    $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
  }

  function renderData() {
    const maxT = Math.max(...visited.map(total));
    const byYear = {}; visited.forEach((t) => { const y = t.start.slice(0, 4); byYear[y] = (byYear[y] || 0) + 1; });
    const maxY = Math.max(...Object.values(byYear));
    const bud = Object.fromEntries(Object.keys(BUDGET_LABELS).map((k) => [k, visited.reduce((a, t) => a + t.budget[k], 0)]));
    const cont = {}; visited.forEach((t) => { cont[t.continent] = (cont[t.continent] || 0) + 1; });
    const top = visited.slice().sort((a, b) => b.rating - a.rating || a.start.localeCompare(b.start)).slice(0, 3);
    const avgRate = visited.reduce((a, t) => a + t.rating, 0) / visited.length;
    body.innerHTML = `
      <h4>Resumen</h4>
      <div class="facts"><div class="fact"><b>${S.countries}</b><span>países</span></div><div class="fact"><b>${S.places}</b><span>destinos</span></div><div class="fact"><b>${S.days}</b><span>días</span></div>
      <div class="fact"><b>${nf(S.km)}</b><span>km</span></div><div class="fact"><b>${(S.km / 40075).toLocaleString('es-ES', { maximumFractionDigits: 1 })}×</b><span>vueltas al mundo</span></div><div class="fact"><b>${avgRate.toLocaleString('es-ES', { maximumFractionDigits: 1 })}★</b><span>nota media</span></div></div>
      <h4>Gasto por viaje</h4>
      ${visited.map((t) => `<div class="bar" data-i="${idxOf[t.id]}" style="cursor:pointer"><span>${E(t.name)}</span><div class="t"><i style="width:${total(t) / maxT * 100}%"></i></div><span>${nf(total(t))} €</span></div>`).join('')}
      <h4>Reparto del gasto</h4>
      <div class="stack">${Object.keys(bud).map((k) => `<i style="width:${bud[k] / S.spend * 100}%;background:${BUDGET_COLORS[k]}"></i>`).join('')}</div>
      <div class="leg">${Object.keys(bud).map((k) => `<span><u style="background:${BUDGET_COLORS[k]}"></u>${BUDGET_LABELS[k]} <b>${Math.round(bud[k] / S.spend * 100)} %</b></span>`).join('')}</div>
      <h4>Viajes por año</h4>
      <div class="cols">${Object.keys(byYear).sort().map((y) => `<div><b>${byYear[y]}</b><i style="height:${byYear[y] / maxY * 70}%"></i>${y}</div>`).join('')}</div>
      <h4>Continentes</h4>
      <div class="leg">${Object.entries(cont).map(([k, v]) => `<span>${E(k)} <b>${v}</b></span>`).join('')}</div>
      <h4>Los mejor valorados</h4>
      ${top.map(cardHTML).join('')}`;
  }

  function renderSet() {
    const ck = (k, d) => ((V ? V.opt[k] : d) ? 'checked' : '');
    body.innerHTML = `<h4>Estilo del globo</h4>
      <select id="style"><option value="3d" ${VEC ? '' : 'selected'}>Realista 3D</option><option value="vector" ${VEC ? 'selected' : ''}>Vectorial ligero</option></select>
      <p class="note">${VEC ? 'Plano y ligero: casi no gasta batería ni calienta el equipo.' : 'El vectorial es plano y ligero; mejor si el equipo va justo.'}</p>
      <h4>Capas</h4>
      <label class="tg"><input type="checkbox" data-k="countries" checked> Fronteras y países coloreados</label>
      <label class="tg"><input type="checkbox" data-k="route" checked> Ruta entre destinos</label>
      <label class="tg"><input type="checkbox" data-k="labels" checked> Etiquetas de los destinos</label>
      ${VEC ? '' : `<label class="tg"><input type="checkbox" data-k="clouds" checked> Nubes</label>
      <label class="tg"><input type="checkbox" data-k="atmo" checked> Atmósfera</label>
      <label class="tg"><input type="checkbox" data-k="stars" checked> Estrellas</label>`}
      <label class="tg"><input type="checkbox" data-k="grid" ${ck('grid', false)}> Meridianos y paralelos</label>
      <label class="tg"><input type="checkbox" data-k="spin" ${V ? ck('spin') : controls.autoRotate ? 'checked' : ''}> Giro automático</label>
      ${VEC ? '' : `<h4>Luz</h4>
      <select id="light"><option value="day" ${liveSun ? '' : 'selected'}>Siempre de día en el destino</option><option value="live" ${liveSun ? 'selected' : ''}>Hora real del Sol</option></select>
      <p class="note">Con «hora real» se ve la noche y las luces de las ciudades como ahora mismo.</p>`}
      <div id="inst"></div>
      <h4>Leyenda</h4>
      <p class="note"><span style="color:#ffb347">●</span> País visitado · <span style="color:#7fc4ff">●</span> por visitar. La línea dorada une los viajes por orden de fecha.</p>
      <h4>Autora</h4>
      <p class="note">${E(BLOG.author)}${BLOG.instagram ? ' · ' + E(BLOG.instagram) : ''}</p>
      <div id="adm"></div>`;
    const inst = $('inst');
    if (!isStandalone()) {
      if (installEv) { inst.innerHTML = '<h4>Instalar</h4><button class="btn main" id="doInst" style="width:100%">📲 Instalar la app</button>'; $('doInst').onclick = async () => { installEv.prompt(); await installEv.userChoice; installEv = null; render(); }; }
      else if (/iphone|ipad/i.test(navigator.userAgent)) inst.innerHTML = '<h4>Instalar</h4><p class="note">En iPhone: toca el botón Compartir y elige «Añadir a pantalla de inicio».</p>';
      else inst.innerHTML = '<h4>Instalar</h4><p class="note">Desde el menú del navegador (⋮), elige «Instalar app» o «Añadir a pantalla de inicio».</p>';
    }
    const adm = $('adm');
    if (adminUser) {
      const who = E(adminUser.email.endsWith('@telefono.viaje') ? '+' + adminUser.email.split('@')[0] : adminUser.email);
      if (isAdm) {
        adm.innerHTML = `<p class="note">Sesión iniciada: <b>${who}</b></p><div id="siteForm"></div><button class="btn" id="logout" style="width:100%;margin-top:12px">Cerrar sesión</button>`;
        AD.renderSiteForm($('siteForm'), BLOG, { onSaved: () => reloadTo('') });
      } else {
        adm.innerHTML = `<h4>Cuenta creada</h4><p class="note">Sesión iniciada: <b>${who}</b>. Falta que Vili active tu acceso para editar. Envíale este código:</p>
          <div class="code" id="uidBox">${E(adminUser.uid)}</div><button class="btn" id="copyUid" style="width:100%;margin-top:8px">Copiar código</button>
          <button class="btn" id="logout" style="width:100%;margin-top:8px">Cerrar sesión</button>`;
        $('copyUid').onclick = () => { try { navigator.clipboard.writeText(adminUser.uid); $('copyUid').textContent = 'Copiado ✓'; } catch (e) { /* nada */ } };
      }
    } else AD.renderLoginBox(adm, { author: BLOG.author, onDone: () => {} });
  }
  const toggles = { countries: (v) => bordersMesh.visible = v, route: (v) => routeGroup.visible = v, labels: (v) => labelsOn = v, clouds: (v) => { clouds.visible = v; earthMat.uniforms.uShadow.value = v ? 1 : 0; }, atmo: (v) => atmo.visible = v, stars: (v) => { sky.visible = v; starGroup.visible = v; }, grid: (v) => grid.visible = v, spin: (v) => controls.autoRotate = v };
  let labelsOn = true;
  const togState = {};
  body.addEventListener('change', (e) => {
    const k = e.target.dataset && e.target.dataset.k;
    if (e.target.id === 'style') { try { localStorage.setItem('diarioEstilo', e.target.value); } catch (x) { /* nada */ } location.reload(); return; }
    if (k && V && k in V.opt) { togState[k] = e.target.checked; V.setOpt(k, e.target.checked); }
    else if (k && toggles[k]) { togState[k] = e.target.checked; toggles[k](e.target.checked); }
    if (e.target.id === 'light') { liveSun = e.target.value === 'live'; retime(); }
  });
  function render() {
    tabsEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === tab));
    if (sel >= 0) renderDetail(sel);
    else if (tab === 'trips') renderTrips(); else if (tab === 'data') renderData(); else renderSet();
    if (tab === 'set' && sel < 0) Object.entries(togState).forEach(([k, v]) => { const el = body.querySelector(`[data-k="${k}"]`); if (el) el.checked = v; });
  }
  body.addEventListener('click', (e) => {
    const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; yearFilter = ''; render(); return; }
    const y = e.target.closest('[data-y]'); if (y) { yearFilter = yearFilter === y.dataset.y ? '' : y.dataset.y; render(); return; }
    if (e.target.id === 'tour') { touring ? stopTour() : startTour(); return; }
    if (e.target.id === 'newTrip') { AD.openEditor(edCtx(), null); return; }
    if (e.target.id === 'logout') { ST.logout(); return; }
    if (e.target.id === 'goAdmin') { e.preventDefault(); tab = 'set'; render(); return; }
    if (body.querySelector('#edSave')) return;
    const c = e.target.closest('[data-i]'); if (c && c.dataset.i !== undefined && /^\d+$/.test(c.dataset.i)) { stopTour(); select(+c.dataset.i, true); }
  });

  /* ---------- selección y vuelo ---------- */
  let flight = null, vOffX = 0, vOffY = 0;
  const ease = (u) => u * u * (3 - 2 * u);
  function fly(getTarget, dur = 2.2) {
    flight = { t0: performance.now(), dur: dur * 1000, from: camera.position.clone(), get: getTarget };
    controls.autoRotate = false;
  }
  function hideSel() { if (V) V.select(-1, -1); selPt.visible = false; focusLon = null; highlightLeg(-1); retime(); labelEls.forEach((l) => l.classList.remove('sel')); }
  function select(i, doFly) {
    sel = i; const t = ALL[i]; $('hint').style.display = 'none';
    focusLon = t.lon; retime();
    selPt.geometry.setFromPoints([pinPos[i].clone().multiplyScalar(1.001)]); selPt.visible = true;
    labelEls.forEach((l, k) => l.classList.toggle('sel', k === i));
    if (!panelOpen) setPanel(true);
    render();
    const vi = visited.indexOf(t), prevT = vi > 0 ? visited[vi - 1] : null;
    highlightLeg(prevT ? vi - 1 : -1);
    if (V) V.select(i, prevT ? vi - 1 : -1);
    if (doFly && V) V.flyToTrip(t, prevT);
    else if (doFly) {
      const dist = isMobile() ? 2.8 : 2.4;
      if (prevT && hav(prevT, t) < 2500) {
        // tramo corto: la cámara se acerca hasta encuadrar los dos puntos
        const a = pinPos[idxOf[prevT.id]].clone().normalize(), b = pinPos[i].clone().normalize();
        const half = a.angleTo(b) / 2;
        const D = Math.min(dist, Math.max(1.12, (Math.cos(half) + Math.sin(half) / Math.tan(11 * DEG)) * (isMobile() ? 1.2 : 1)));
        const mid = a.clone().add(b).normalize();
        fly(() => spin.localToWorld(mid.clone()).normalize().multiplyScalar(D), 2.6);
      } else fly(() => spin.localToWorld(pinPos[i].clone()).normalize().multiplyScalar(dist));
    }
  }

  function goHome() {
    stopTour(); sel = -1; hideSel(); tab = 'trips'; render();
    if (isMobile()) setPanel(true);
    if (V) V.home(); else fly(() => spin.localToWorld(ll(25 * DEG, 10 * DEG, 1)).normalize().multiplyScalar(isMobile() ? 5.2 : 4.4), 2.4);
  }
  $('legend').querySelector('button').onclick = goHome;

  /* ---------- recorrido automático ---------- */
  let touring = false, tourT = null, tourI = 0;
  function startTour() {
    if (!visited.length) return;
    touring = true; tourI = 0; if (tab === 'trips' && sel < 0) render();
    const go = () => {
      if (!touring) return;
      select(idxOf[visited[tourI].id], true);
      tourT = setTimeout(() => { tourI++; if (tourI >= visited.length) { stopTour(); return; } go(); }, 5200);
    };
    go();
  }
  function stopTour() { touring = false; clearTimeout(tourT); if (sel < 0 && tab === 'trips') renderTrips(); }

  /* ---------- clic en el globo ---------- */
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY, performance.now()]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null;
    if (moved > 6) return;
    const r = canvas.getBoundingClientRect();
    let best = -1, bd = 28;
    ALL.forEach((t, i) => {
      v3.copy(pinPos[i]); spin.localToWorld(v3);
      if (v3.clone().normalize().dot(camera.position.clone().sub(v3).normalize()) < 0.12) return;
      const p = v3.clone().project(camera);
      const dx = (p.x * 0.5 + 0.5) * r.width - (e.clientX - r.left), dy = (-p.y * 0.5 + 0.5) * r.height - (e.clientY - r.top);
      const d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = i; }
    });
    if (best >= 0) { stopTour(); select(best, true); }
  });
  controls.addEventListener('start', () => { if (controls.autoRotate) { controls.autoRotate = false; const c = body.querySelector('[data-k="spin"]'); if (c) c.checked = false; togState.spin = false; } flight = null; if (touring) stopTour(); });

  /* ---------- bucle ---------- */
  const v3 = new THREE.Vector3();
  let last = performance.now();
  function frame(now) {
    if (VEC) return;                      // el modo vectorial tiene su propio bucle (V.start)
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1); last = now;

    // tiempo: transición suave (sincronizada con el vuelo) hacia la hora objetivo por el camino corto
    if (tm) {
      const u = Math.min((now - tm.t0) / tm.dur, 1);
      simMs = tm.from + (tm.to - tm.from) * ease(u);
      if (u >= 1) tm = null;
    } else simMs = targetMs();
    applyTime();

    // ruta que se dibuja sola
    if (routeProg < 1 || !routeDone) {
      routeProg = Math.min(1, routeProg + dt / 4.5);
      const L = tubes.length, pr = ease(routeProg) * L;
      tubes.forEach((m, k) => { const cnt = m.geometry.index.count, f = Math.min(1, Math.max(0, pr - k)); m.geometry.setDrawRange(0, Math.floor(cnt * f / 3) * 3); });
      if (routeProg >= 1) routeDone = true;
    }
    if (routeDone && allPts.length) {
      runner.visible = true;
      const q = ((now / 14000) % 1) * (allPts.length - 1);
      runner.geometry.setFromPoints([allPts[Math.floor(q)]]);
    }

    if (flight) {
      const u = Math.min((now - flight.t0) / flight.dur, 1), e = ease(u);
      const to = flight.get();
      const fromDir = flight.from.clone().normalize(), toDir = to.clone().normalize();
      tmpQ.identity().slerp(new THREE.Quaternion().setFromUnitVectors(fromDir, toDir), e);
      const d = flight.from.length() + (to.length() - flight.from.length()) * e;
      camera.position.copy(fromDir.applyQuaternion(tmpQ).multiplyScalar(d));
      if (u >= 1) flight = null;
    }
    const dist = camera.position.length();
    controls.rotateSpeed = THREE.MathUtils.clamp((dist - 1) * 0.45, 0.06, 1);
    routeR.value = THREE.MathUtils.clamp(0.0042 * (dist - 1.0), 0.0008, 0.0046);
    camera.near = THREE.MathUtils.clamp((dist - 1.0) * 0.12, 0.004, 6);

    // desplaza la escena para que el destino no quede tapado por el panel
    const tx = panelOpen && !isMobile() ? 200 : 0, ty = panelOpen && isMobile() ? innerHeight * 0.22 : 0;
    vOffX += (tx - vOffX) * Math.min(1, dt * 5); vOffY += (ty - vOffY) * Math.min(1, dt * 5);
    camera.setViewOffset(innerWidth, innerHeight, vOffX, vOffY, innerWidth, innerHeight);
    camera.updateProjectionMatrix();
    controls.update();

    // marcador seleccionado: pulso
    if (selPt.visible) { const k = (now % 1400) / 1400; selPt.material.size = 34 + 18 * k; selPt.material.opacity = 1 - k * 0.85; }

    // etiquetas: solo las visibles y sin pisarse (prioridad: seleccionada, visitadas, por visitar)
    const w = innerWidth, h = innerHeight;
    const cand = [];
    for (let i = 0; i < ALL.length; i++) {
      const el = labelEls[i];
      if (!labelsOn || dist > 8) { el.classList.remove('on'); continue; }
      v3.copy(pinPos[i]); spin.localToWorld(v3);
      const facing = v3.clone().normalize().dot(camera.position.clone().sub(v3).normalize());
      const p = v3.clone().project(camera);
      const ok = facing > 0.2 && p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
      if (!ok) { el.classList.remove('on'); continue; }
      cand.push({ i, el, x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, pr: i === sel ? 0 : ALL[i].status === 'visited' ? 1 : 2 });
    }
    cand.sort((a, b) => a.pr - b.pr);
    const placed = [];
    for (const c of cand) {
      const bw = (c.el._w || (c.el._w = c.el.offsetWidth || 90)) / 2 + 6;
      const clash = placed.some((q) => Math.abs(q.x - c.x) < q.bw + bw && Math.abs(q.y - c.y) < 26);
      c.el.classList.toggle('on', !clash);
      if (!clash) { placed.push({ x: c.x, y: c.y, bw }); c.el.style.transform = `translate(${c.x}px, ${c.y}px) translate(-50%,-165%)`; }
    }

    composer.render();
  }

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    if (V) V.resize();
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
  });

  if (VEC) {
    canvas.style.display = 'none'; $('labels').style.display = 'none';
    V = VM.createVector({
      anchor: canvas, trips: ALL, isMobile: () => isMobile(), panelOpen: () => panelOpen,
      onPick: (i) => { stopTour(); select(i, true); },
      onUser: () => { if (V.opt.spin) { V.setOpt('spin', false); const c = body.querySelector('[data-k="spin"]'); if (c) c.checked = false; togState.spin = false; } if (touring) stopTour(); }
    });
    V.start();
    ST.loadBorders().then((d) => V.setBorders(d)).catch((e) => console.warn('fronteras', e))
      .finally(() => { $('loadBar').style.width = '100%'; setTimeout(() => $('load').classList.add('gone'), 250); });
  }
  ST.onAuth(async (u) => { adminUser = u; isAdm = await ST.isAdmin(u); if (!document.getElementById('edSave')) render(); });
  render();
  applyTime();
  camera.position.copy(new THREE.Vector3(...eclDir(A.L + 0.75, 0.22)).multiplyScalar(4.2));
  // vista inicial: Europa/África de cara
  { const p = spin.localToWorld(ll(25 * DEG, 10 * DEG, 1).clone()).normalize(); camera.position.copy(p.multiplyScalar(isMobile() ? 6.2 : 4.4)); }
  controls.update();
  requestAnimationFrame(frame);
  try { const ot = sessionStorage.getItem('openTrip'); if (ot) { sessionStorage.removeItem('openTrip'); if (idxOf[ot] !== undefined) select(idxOf[ot], true); } } catch (e) { /* nada */ }

  window.travelApp = {
    get V() { return V; },
    select: (i) => { select(i, false); },
    setCam: (x, y, z) => { camera.position.set(x, y, z); controls.autoRotate = false; flight = null; },
    setLive: (b) => { liveSun = b; retime(); },
    setProg: (p) => { routeProg = p; },
    setAdmin: (e) => { adminUser = e ? { email: e, uid: 'UID-DE-PRUEBA-123' } : null; isAdm = e === 'x@y.z'; render(); }, newTrip: () => AD.openEditor(edCtx(), null), setPanel, camera, spin, THREE, ALL, get vis() { return visited; }
  };
}

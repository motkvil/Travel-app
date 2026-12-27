// GLSL de la Tierra, nubes, atmósfera, Luna, cielo y estrellas.
// Todo se calcula en espacio mundo; la luz solar entra por el uniform uSun (dirección Tierra→Sol).

export const surfaceVert = /* glsl */`
varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vWorld; varying vec3 vL;
void main(){
  vUv = uv;
  vL = normalize(normal);
  vec3 n = normalize(normal);
  mat3 m = mat3(modelMatrix);
  vN = normalize(m * n);
  vec3 e = cross(vec3(0.,1.,0.), n);                 // "este" local
  float l = length(e);
  e = l > 1e-4 ? e / l : vec3(0.,0.,-1.);
  vE = normalize(m * e);
  vec4 w = modelMatrix * vec4(position, 1.);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;


export const cloudChunk = /* glsl */`
float h3(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float cloudD(sampler2D t, vec2 uv, vec3 L){
  float base = texture2D(t, uv).r * 1.7;
  float n = n3(L * 40.) * 0.5 + n3(L * 90.) * 0.3 + n3(L * 210.) * 0.2;
  float v = base + (n - 0.5) * 0.85 * smoothstep(0.03, 0.45, base);
  return smoothstep(0.08, 0.95, v);
}`;

export const earthFrag = /* glsl */`
precision highp float;
uniform sampler2D uDay, uNight, uSpec, uNormal, uCloud;
uniform vec3 uSun; uniform float uSunI, uBump, uLights, uShadow;
varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vWorld; varying vec3 vL;
${cloudChunk}
void main(){
  vec3 N = normalize(vN);
  vec3 E = normalize(vE - N * dot(vE, N));
  vec3 Nn = cross(N, E);
  vec3 tn = texture2D(uNormal, vUv).xyz * 2. - 1.;
  vec3 Np = normalize(E * tn.x * 0.85 * uBump - Nn * tn.y * 0.85 * uBump + N * tn.z);
  vec3 V = normalize(cameraPosition - vWorld);

  float ndlG = dot(N, uSun);
  float ndl  = dot(Np, uSun);
  float dayMix = smoothstep(-0.10, 0.14, ndlG);

  vec3 day = texture2D(uDay, vUv).rgb;
  float water = texture2D(uSpec, vUv).r;

  // sombra de las nubes sobre el suelo (desplazamiento según la altura del sol)
  float cosLat = max(length(N.xz), 0.2);
  vec2 sunT = vec2(dot(uSun, E), dot(uSun, Nn)) / max(ndlG, 0.25);
  float cl = cloudD(uCloud, vUv, vL);
  float cs = cloudD(uCloud, vUv - sunT * vec2(0.0013 / cosLat, 0.0026), vL) * uShadow;

  float lit = max(ndl, 0.);
  vec3 col = day * (uSunI * lit * (1. - 0.55 * cs)) * dayMix + day * vec3(0.012, 0.016, 0.026);

  // océano: reflejo del sol y reflejo fresnel del cielo
  vec3 H = normalize(uSun + V);
  vec3 Nw = normalize(mix(Np, N, water * 0.85));
  float glint = pow(max(dot(Nw, H), 0.), 70.) * water * dayMix * (1. - cl * 0.9);
  float fres = pow(1. - max(dot(N, V), 0.), 4.);
  col += vec3(1.0, 0.93, 0.8) * min(glint, 1.0) * 0.42;
  col += vec3(0.20, 0.42, 0.90) * fres * 0.45 * water * dayMix * (0.3 + 0.7 * max(ndlG, 0.));

  // tinte del atardecer cerca del terminador
  float tw = exp(-pow(ndlG / 0.11, 2.));
  col *= mix(vec3(1.), vec3(1.0, 0.62, 0.42), tw * 0.75 * dayMix);

  // luces nocturnas, tapadas por las nubes
  float nightMask = 1. - smoothstep(-0.18, 0.04, ndlG);
  vec3 lights = texture2D(uNight, vUv).rgb * vec3(1.45, 1.05, 0.65);
  col += lights * nightMask * (1. - cl * 0.85) * uLights * 2.6;

  gl_FragColor = vec4(col, 1.);
}`;

export const cloudFrag = /* glsl */`
precision highp float;
uniform sampler2D uCloud; uniform vec3 uSun; uniform float uSunI;
varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vWorld; varying vec3 vL;
${cloudChunk}
void main(){
  vec3 N = normalize(vN);
  float d = cloudD(uCloud, vUv, vL);
  float ndl = dot(N, uSun);
  float day = smoothstep(-0.14, 0.22, ndl);
  float tw = exp(-pow(ndl / 0.13, 2.));
  vec3 sunC = mix(vec3(1.), vec3(1.0, 0.52, 0.30), tw * 0.85);
  float lit = day * (0.18 + 0.82 * max(ndl, 0.));
  vec3 col = sunC * (uSunI * 0.95 * lit) * (0.70 + 0.30 * d) + vec3(0.004, 0.006, 0.010);
  gl_FragColor = vec4(col, d * 0.90);
}`;

export const atmoVert = /* glsl */`
varying vec3 vWorld;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// Dispersión simple de Rayleigh + Mie con ray-marching (altura de escala exagerada para que se vea).
export const atmoFrag = /* glsl */`
precision highp float;
uniform vec3 uSun; uniform float uIntensity; uniform float uRA;
varying vec3 vWorld;
const float R = 1.0;
const float HR = 0.0042;      // altura de escala Rayleigh
const float HM = 0.0014;      // altura de escala Mie
const vec3  bR = vec3(5.8, 13.5, 33.1) * 1.9;     // Rayleigh (por radio terrestre, escala de altura exagerada)
const float bM = 18.0;
const float G = 0.76;
const float PI = 3.14159265;
vec2 raySphere(vec3 ro, vec3 rd, float r){
  float b = dot(ro, rd); float c = dot(ro, ro) - r * r; float h = b * b - c;
  if(h < 0.) return vec2(1e5, -1e5);
  h = sqrt(h); return vec2(-b - h, -b + h);
}
void main(){
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorld - cameraPosition);
  vec2 ta = raySphere(ro, rd, uRA);
  if(ta.y < 0.) discard;
  float t0 = max(ta.x, 0.);
  float t1 = ta.y;
  vec2 tp = raySphere(ro, rd, R);
  if(tp.x > 0.) t1 = min(t1, tp.x);
  const int NS = 28; const int NL = 7;
  float ds = (t1 - t0) / float(NS);
  vec3 sumR = vec3(0.), sumM = vec3(0.);
  float odR = 0., odM = 0.;
  for(int i = 0; i < NS; i++){
    vec3 p = ro + rd * (t0 + ds * (float(i) + 0.5));
    float h = max(length(p) - R, 0.);
    float dR = exp(-h / HR) * ds;
    float dM = exp(-h / HM) * ds;
    odR += dR; odM += dM;
    vec2 ts = raySphere(p, uSun, R);
    if(ts.x > 0. && ts.y > 0.) continue;               // en la sombra del planeta
    float dl = raySphere(p, uSun, uRA).y / float(NL);
    float lR = 0., lM = 0.;
    for(int j = 0; j < NL; j++){
      vec3 q = p + uSun * dl * (float(j) + 0.5);
      float hq = max(length(q) - R, 0.);
      lR += exp(-hq / HR) * dl; lM += exp(-hq / HM) * dl;
    }
    vec3 tau = 0.42 * (bR * (odR + lR) + bM * 1.1 * (odM + lM));
    vec3 att = exp(-tau);
    sumR += dR * att; sumM += dM * att;
  }
  float mu = dot(rd, uSun);
  float pR = 3. / (16. * PI) * (1. + mu * mu);
  float pM = 3. / (8. * PI) * ((1. - G * G) * (1. + mu * mu)) / ((2. + G * G) * pow(1. + G * G - 2. * G * mu, 1.5));
  vec3 col = uIntensity * (sumR * bR * pR + sumM * bM * pM);
  if(tp.x > 0.) col *= 0.20;          // sobre el disco del planeta la bruma es mucho más tenue que en el borde
  gl_FragColor = vec4(col, 1.);
}`;

export const moonFrag = /* glsl */`
precision highp float;
uniform sampler2D uMap; uniform vec3 uSun; uniform float uSunI, uDepthK;
varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vWorld;
void main(){
  vec3 N = normalize(vN);
  vec3 alb = texture2D(uMap, vUv).rgb;
  float ndl = max(dot(N, uSun), 0.);
  // sombra de la Tierra (eclipse lunar): cilindro/cono detrás de la Tierra
  float t = dot(vWorld, uSun);
  float shade = 1.;
  vec3 tint = vec3(0.);
  if(t < 0.){
    float r = length(vWorld - uSun * t);
    float x = -t;
    float ru = max(1. - x * 0.0046 * uDepthK, 0.05);
    float rp = 1. + x * 0.0046 * uDepthK;
    shade = smoothstep(ru - 0.10, rp + 0.05, r);
    float inUmbra = 1. - smoothstep(ru - 0.25, ru + 0.12, r);
    tint = vec3(0.55, 0.13, 0.03) * inUmbra * 0.10;
  }
  vec3 col = alb * (uSunI * 0.9 * ndl * shade + 0.012) + tint * step(0.001, ndl + 0.001);
  gl_FragColor = vec4(col, 1.);
}`;

export const skyVert = /* glsl */`
varying vec3 vDir;
void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

// Vía Láctea procedural: banda galáctica orientada respecto a la eclíptica.
export const skyFrag = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform vec3 uPole; uniform vec3 uCenter; uniform float uAmount;
float hash(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                 mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                 mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ float a = .5, s = 0.; for(int i = 0; i < 6; i++){ s += a * vn(p); p = p * 2.03 + 11.7; a *= .5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float b = dot(d, uPole);
  vec3 side = cross(uPole, uCenter);
  float l = atan(dot(d, side), dot(d, uCenter));          // longitud galáctica
  float band = exp(-b * b / (2. * 0.115 * 0.115));
  float core = exp(-(l * l) / (2. * 0.9 * 0.9)) * exp(-b * b / (2. * 0.2 * 0.2));
  float clouds = fbm(d * 5.0);
  float fine = fbm(d * 22.0);
  float dust = smoothstep(0.35, 0.75, fbm(d * 9.0 + 3.0));
  float dens = band * (0.30 + 0.9 * clouds) * (1. - 0.75 * dust * smoothstep(0.0, 0.6, band));
  vec3 cool = vec3(0.30, 0.38, 0.62);
  vec3 warm = vec3(1.00, 0.78, 0.52);
  vec3 col = mix(cool, warm, clamp(core * 1.4, 0., 1.)) * (dens * 0.20 + core * 0.20 * (0.15 + 1.3 * clouds * clouds));
  col += cool * band * fine * fine * 0.10;
  col += vec3(0.02, 0.03, 0.06) * fbm(d * 2.0) * 0.5;   // tenue fondo
  gl_FragColor = vec4(col * uAmount, 1.);
}`;

export const starVert = /* glsl */`
attribute float aSize; attribute vec3 aColor; varying vec3 vC; uniform float uPR;
void main(){
  vC = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uPR;
}`;
export const starFrag = /* glsl */`
precision highp float; varying vec3 vC; uniform float uAmount;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d); a *= a;
  gl_FragColor = vec4(vC * a * uAmount, 1.);
}`;

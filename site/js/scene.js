// Scène WebGL2 : le relief du titre (une rangée de barres = 80 ms de musique) arrive de l'horizon
// et passe sous la pochette à l'instant exact où on l'entend. Le carrousel, c'est la file d'attente.
import { calme } from './base.js';
import { relief } from './pouls.js';

const COLS = 47, PASSE = 16, FUTUR = 84, ROWS = PASSE + FUTUR, DZ = 0.25, IMG = 2, BANDES = 16, IPS = 25;
const FOV = 40 * Math.PI / 180, HAUT = 1.78, TAILLE = 1.72, SEG = 20;

const VS_FOND = `#version 300 es
out vec2 p;
void main(){ p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, 1, 1); }`;

const FS_FOND = `#version 300 es
precision highp float;
in vec2 p; out vec4 o;
uniform vec3 uC; uniform float uT, uH, uA, uB, uM;
float r(vec2 v){ return fract(sin(dot(v, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 v){ vec2 i = floor(v), f = fract(v); f = f * f * (3. - 2. * f); return mix(mix(r(i), r(i + vec2(1, 0)), f.x), mix(r(i + vec2(0, 1)), r(i + 1.), f.x), f.y); }
float fb(vec2 v){ return .55 * n(v) + .28 * n(v * 2.1 + 4.) + .17 * n(v * 4.3 + 9.); }
void main(){
  float h = p.y - uH; vec2 q = vec2(p.x * uA, p.y);
  vec3 nuit = uC * uC * .28 + uC * .05;
  float lueur = exp(-abs(h) * (h > 0. ? 1.7 : 5.)) * (.72 + .5 * uB);
  vec3 c = mix(nuit, uC * 1.25, min(lueur, 1.15) * (.55 + .45 * exp(-q.x * q.x * .22)));
  if (h > 0.) {
    float w = fb(vec2(q.x * .9 + uT * .05, q.y * .7 - uT * .04));
    float voile = pow(fb(vec2(q.x * 1.7 + w * 1.6 - uT * .03, uT * .05)), 2.6) * exp(-h * .9);
    c += uC * voile * (1.5 + 2.2 * uM) + uC * .35 * w * w;
  } else c *= mix(1., .5, smoothstep(0., .8, -h));
  // Le ciel retombe dans le noir : seule la ligne d'horizon et les voiles éclairent
  c *= h > 0. ? mix(.92, .16, smoothstep(0., .85, h)) + .10 * uB : .8;
  c += (r(gl_FragCoord.xy + fract(uT)) - .5) / 110.;
  o = vec4(c, 1);
}`;

const VS_BARRE = `#version 300 es
layout(location=0) in vec3 a; layout(location=1) in vec3 aN; layout(location=2) in float aH;
uniform mat4 uVP; uniform float uF, uAmp, uOnde, uL;
out vec3 vN; out float vH, vD, vNow, vY, vX;
void main(){
  int c = gl_InstanceID % ${COLS}, l = gl_InstanceID / ${COLS};
  float rg = float(l - ${PASSE}) - uF;
  float x = (float(c) - ${((COLS - 1) / 2).toFixed(1)}) * uL, z = -rg * ${DZ.toFixed(3)};
  float av = smoothstep(-${PASSE.toFixed(1)}, -1., rg);
  float h = aH * uAmp * (rg < 0. ? mix(.12, .62, av * av) : 1.);
  float d = length(vec2(x, z));
  h += .9 * exp(-pow((d - uOnde * 11.) * 1.1, 2.)) * smoothstep(1.6, .2, uOnde) * step(0., uOnde);
  vec3 w = vec3(x + a.x * uL * .72, a.y * (.025 + h * 1.42), z + a.z * ${(DZ * 0.62).toFixed(3)});
  vN = aN; vH = h; vD = -z; vNow = exp(-abs(rg) * .8); vY = a.y; vX = x;
  gl_Position = uVP * vec4(w, 1);
}`;

const FS_BARRE = `#version 300 es
precision highp float;
in vec3 vN; in float vH, vD, vNow, vY, vX; out vec4 o;
uniform vec3 uC; uniform float uB;
void main(){
  vec3 vif = mix(uC * 1.75, vec3(1), .1 + .3 * vH * vH);
  float f = vN.y > .5 ? 1. : vN.z > .5 ? .5 * mix(.35, 1., vY) : .3 * mix(.3, 1., vY);
  float e = clamp(vH * 1.1, 0., 1.);
  vec3 c = uC * (.13 + .52 * f) * (.55 + .45 * vY) + vif * e * f * .72;
  c += mix(vif, vec3(1), .65) * vNow * f * clamp(vH * 1.6 + .06, 0., 1.);
  vec3 loin = uC * 1.02 * (.72 + .5 * uB) * (.55 + .45 * exp(-vX * vX * .012));
  o = vec4(mix(c, loin, smoothstep(7., 20., vD) * .94), 1);
}`;

const VS_POCH = `#version 300 es
layout(location=0) in vec2 a;
uniform mat4 uVP; uniform vec4 uP; uniform vec3 uR; uniform float uK; out vec2 u;
void main(){
  u = vec2(a.x, 1. - a.y);
  vec3 v = vec3((a - .5) * uP.w, sin(a.x * 3.14159) * uK);
  float cy = cos(uR.y), sy = sin(uR.y), cx = cos(uR.x), sx = sin(uR.x);
  v = vec3(v.x, v.y * cx - v.z * sx, v.y * sx + v.z * cx);
  v = vec3(v.x * cy + v.z * sy, v.y, -v.x * sy + v.z * cy);
  gl_Position = uVP * vec4(v + uP.xyz, 1);
}`;

const FS_POCH = `#version 300 es
precision highp float;
in vec2 u; out vec4 o; uniform sampler2D uS; uniform vec3 uC; uniform float uD, uO, uG;
void main(){
  if (uG > 0.) { float d = length(u - .5) * 2.; o = vec4(uC * 1.6 * pow(max(0., 1. - d), 2.2) * uG, 0); return; }
  vec2 q = abs(u - .5) - .465; float s = length(max(q, 0.)) - .035, w = fwidth(s);
  float al = (1. - smoothstep(-w, w, s)) * uO;
  if (al < .004) discard;
  vec3 c = mix(texture(uS, u).rgb, uC * uC * .4, uD);
  o = vec4(c * al, al);
}`;

function programme(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(t);
    gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const nom = gl.getActiveUniform(p, i).name;
    u[nom] = gl.getUniformLocation(p, nom);
  }
  return { p, u };
}

const norm = v => { const l = Math.hypot(...v); return v.map(k => k / l); };
const VIOLET = [.42, .17, .86];
const rvb = h => [1, 3, 5].map((i, k) => ((parseInt(h.slice(i, i + 2), 16) / 255) ** 1.25 * 1.18) * .36 + VIOLET[k] * .64);
const doux = t => 1 - 2 ** (-10 * Math.min(1, Math.max(0, t)));
const borne = (v, a, b) => Math.min(b, Math.max(a, v));

function vueProjection(o, vise, a) {
  const f = 1 / Math.tan(FOV / 2), n = .1, l = 60;
  const z = norm([o[0] - vise[0], o[1] - vise[1], o[2] - vise[2]]), x = norm([z[2], 0, -z[0]]);
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const d = v => -(v[0] * o[0] + v[1] * o[1] + v[2] * o[2]);
  const V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1];
  const P = [f / a, 0, 0, 0, 0, f, 0, 0, 0, 0, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0];
  const M = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) M[c * 4 + r] += P[k * 4 + r] * V[c * 4 + k];
  return M;
}

export function creerScene(canvas, titres, { image, choisir, activer, survoler, vertical }) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  let liste = [], N = 1;
  const T = c => titres[liste[c].i];
  let fond, barre, poch;
  try {
    fond = programme(gl, VS_FOND, FS_FOND);
    barre = programme(gl, VS_BARRE, FS_BARRE);
    poch = programme(gl, VS_POCH, FS_POCH);
  } catch (e) { console.error(e); return null; }

  // Géométrie : un cube sans dessous ni arrière, et une plaque souple pour les pochettes
  const cube = [];
  const face = (nn, p) => { for (const i of [0, 1, 2, 0, 2, 3]) cube.push(...p[i], ...nn); };
  face([0, 1, 0], [[-.5, 1, .5], [.5, 1, .5], [.5, 1, -.5], [-.5, 1, -.5]]);
  face([0, 0, 1], [[-.5, 0, .5], [.5, 0, .5], [.5, 1, .5], [-.5, 1, .5]]);
  face([1, 0, 0], [[.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [.5, 1, .5]]);
  face([-1, 0, 0], [[-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, .5], [-.5, 1, -.5]]);
  const tampon = (d, usage = gl.STATIC_DRAW) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, usage);
    return b;
  };
  const vide = gl.createVertexArray(), vaoB = gl.createVertexArray(), vaoP = gl.createVertexArray();
  gl.bindVertexArray(vaoB);
  tampon(new Float32Array(cube));
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  const hauteurs = new Float32Array(COLS * ROWS), bufH = tampon(hauteurs, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, 1);
  gl.bindVertexArray(vaoP);
  const plaque = [];
  for (let i = 0; i <= SEG; i++) plaque.push(i / SEG, 0, i / SEG, 1);
  tampon(new Float32Array(plaque));
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  // Textures : la vignette d'abord, puis la pleine résolution près du centre
  const tex = titres.map(() => ({ t: null, niveau: 0, vu: 0, attend: [] }));
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  function charger(i, niveau) {
    const x = tex[i];
    if (x.niveau >= niveau) return;
    x.niveau = niveau;
    const im = new Image();
    im.src = image(titres[i], niveau === 1);
    im.decode().then(() => {
      if (niveau < x.niveau && x.t) return;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      if (x.t) gl.deleteTexture(x.t);
      x.t = t;
      x.vu ||= performance.now();
      for (const f of x.attend.splice(0)) f();
      reveiller();
    }).catch(() => { x.niveau = Math.min(x.niveau, niveau - 1); });
  }

  function remplir(d, base) {
    const nb = d ? d.length / BANDES : 0;
    for (let l = 0; l < ROWS; l++) {
      const f = (base + l - PASSE) * IMG;
      for (let c = 0; c < COLS; c++) {
        let v = 0;
        if (f >= 0 && f + 1 < nb) {
          const u = Math.abs(c - (COLS - 1) / 2) / (COLS / 2) * (BANDES - 1.01), b = u | 0, k = u - b, o = f * BANDES + b;
          v = (Math.max(d[o], d[o + BANDES]) * (1 - k) + Math.max(d[o + 1], d[o + BANDES + 1]) * k) / 255;
        }
        hauteurs[l * COLS + c] = v;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, bufH);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, hauteurs);
  }

  const bandes = new Float32Array(BANDES), abonnes = [], survol = { i: -1 };
  let pos = 0, vit = 0, but = 0, focus = 0, tenu = null, L = 1, H = 1, qualite = 1, VP = null, visible = true, enMarche = false;
  let coul = [...VIOLET], amp = 0, affiche = -1, baseVue = NaN, derive = 0, basses = 0, aigus = 0, onde = -1, avant = 0, lent = 16, essai = null, fige = false;
  let souris = [0, 0], cam = [0, 0], source = { u: -1, temps: () => 0, joue: false }, centreVu = 1, entree = -1e9;
  const debut = performance.now();
  const mod = i => ((i % N) + N) % N;
  const ecart = i => { const d = mod(i - pos); return d > N / 2 ? d - N : d; };

  function place(i, t) {
    const d = ecart(i), a = Math.abs(d), s = Math.sign(d), serre = L / H < .8 ? .8 : 1;
    // À l'ouverture, les voisines sortent de derrière la pochette du centre
    const e = calme.matches || a < .5 ? 1 : doux((t - entree - 260 - Math.min(a, 8) * 60) / 1200);
    const m = Math.min(a, 1), r = Math.max(a - 1, 0);
    return {
      a,
      x: s * (m * 1.6 + r * .86) * serre * e,
      y: HAUT - m * .1 + (calme.matches ? 0 : Math.sin(t / 1700 + i) * .018),
      z: .15 - m * 1.25 - r * .42,
      ry: -s * m * 1.02 * e,
      taille: TAILLE * (1 - m * .1),
      o: borne(7.2 - a, 0, 1) * Math.min(1, e * 1.6),
    };
  }
  function versEcran(p) {
    const w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15];
    const x = (VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12]) / w, y = (VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13]) / w;
    return [(x * .5 + .5) * L, (.5 - y * .5) * H];
  }
  function sous(x, y) {
    if (!VP) return -1;
    const t = performance.now();
    const proches = liste.map((_, i) => ({ i, q: place(i, t) })).filter(k => k.q.a < 6).sort((a, b) => a.q.a - b.q.a);
    for (const { i, q } of proches) {
      const c = Math.cos(q.ry), s = Math.sin(q.ry), h = q.taille / 2;
      const pts = [-h, h].flatMap(u => [-h, h].map(v => versEcran([q.x + u * c, q.y + v, q.z - u * s])));
      const X = pts.map(k => k[0]), Y = pts.map(k => k[1]);
      if (x >= Math.min(...X) && x <= Math.max(...X) && y >= Math.min(...Y) && y <= Math.max(...Y)) return i;
    }
    return -1;
  }
  function aller(i, prevenir = true) {
    i = mod(i);
    but = Math.round(pos + ecart(i));
    if (focus !== i) { focus = i; if (prevenir) survoler?.(liste[i]); }
    reveiller();
  }

  // Glisser, molette horizontale, clic
  const etroit = () => L < 700;
  const pas = () => etroit() ? L * .55 : Math.min(L * .24, 330);
  canvas.addEventListener('pointerdown', e => {
    if (e.button) return;
    tenu = { x: e.clientX, y: e.clientY, lx: e.clientX, p: pos, dx: 0, v: 0, axe: null, t: e.timeStamp };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    if (e.pointerType === 'mouse') souris = [(e.clientX - r.left) / L * 2 - 1, (e.clientY - r.top) / H * 2 - 1];
    if (!tenu) {
      survol.i = sous(e.clientX - r.left, e.clientY - r.top);
      canvas.style.cursor = survol.i >= 0 ? 'pointer' : 'grab';
      return;
    }
    const dy = e.clientY - tenu.y;
    if (!tenu.axe && Math.hypot(e.clientX - tenu.x, dy) > 7) tenu.axe = e.pointerType !== 'mouse' && Math.abs(dy) > Math.abs(e.clientX - tenu.x) ? 'y' : 'x';
    if (tenu.axe === 'y') { vertical?.bouge(Math.max(0, dy)); return; }
    tenu.dx = e.clientX - tenu.x;
    tenu.v = tenu.v * .7 + (e.clientX - tenu.lx) * .3;
    tenu.lx = e.clientX;
    if (Math.abs(tenu.dx) > 6) {
      canvas.style.cursor = 'grabbing';
      but = tenu.p - tenu.dx / pas();
      const f = mod(Math.round(but));
      if (f !== focus) { focus = f; survoler?.(liste[f]); }
    }
  });
  const lacher = e => {
    if (!tenu) return;
    const k = tenu;
    tenu = null;
    canvas.style.cursor = 'grab';
    if (k.axe === 'y') { vertical?.fin(e.clientY - k.y, (e.clientY - k.y) / Math.max(1, e.timeStamp - k.t)); return; }
    if (Math.abs(k.dx) > 6) { const m = etroit() ? 1 : Math.max(1, Math.round(Math.abs(k.dx) / pas())), d = Math.round(k.p); aller(borne(Math.round(but - borne(k.v / 26, -.8, .8)), d - m, d + m)); choisir(liste[focus]); return; }
    if (e.type === 'pointercancel') { aller(focus); return; }
    const r = canvas.getBoundingClientRect(), i = sous(e.clientX - r.left, e.clientY - r.top);
    if (i === focus) activer(); else if (i >= 0) { aller(i); choisir(liste[i]); }
  };
  canvas.addEventListener('pointerup', lacher);
  canvas.addEventListener('pointercancel', lacher);
  canvas.addEventListener('pointerleave', () => { survol.i = -1; });
  let cumul = 0, dernier = 0;
  canvas.addEventListener('wheel', e => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    if (e.timeStamp - dernier > 250) cumul = 0;
    dernier = e.timeStamp;
    cumul += e.deltaX;
    if (Math.abs(cumul) > 70) { aller(focus + Math.sign(cumul)); choisir(liste[focus]); cumul = 0; }
  }, { passive: false });

  function tailler() {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    L = r.width; H = r.height;
    const dpr = Math.min(devicePixelRatio || 1, L < 700 ? 1.75 : 2) * qualite;
    canvas.width = Math.round(L * dpr);
    canvas.height = Math.round(H * dpr);
    reveiller();
  }
  new ResizeObserver(tailler).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; reveiller(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => reveiller());
  canvas.addEventListener('webglcontextlost', () => { visible = false; document.body.classList.add('sans-gl'); });
  const camera = A => ({ D: Math.max(5.7, 3.9 / A), vise: [0, A < .8 ? .78 : 1.02, 0] });

  function dessiner(t) {
    if (!visible || document.hidden || !liste.length) { enMarche = false; avant = 0; return; }
    const dt = avant ? Math.min(.05, (t - avant) / 1000) : .016;
    if (avant) {
      lent += (Math.min(100, t - avant) - lent) * .03;
      // Appareil trop lent : on baisse la définition, et on revient en arrière si ça ne change rien
      if (!fige && t - debut > 4000) {
        if (!essai && lent > 27 && qualite > .55) { essai = { t, lent, qualite }; qualite *= .78; tailler(); }
        else if (essai && t - essai.t > 2500) { if (lent > essai.lent * .85) { qualite = essai.qualite; fige = true; tailler(); } essai = null; }
      }
    }
    avant = t;
    const joue = source.u === liste[focus].u, bouge = !calme.matches;

    // Ressort du carrousel
    if (bouge) {
      const k = tenu ? 260 : 74, a = tenu ? 30 : 14.5;
      vit += ((but - pos) * k - vit * a) * dt;
      pos += vit * dt;
    } else { vit = 0; pos = but; }

    // Relief : le titre écouté en temps réel, sinon le passage le plus fort du titre au centre
    const ici = liste[focus].i, d = relief(ici);
    if (affiche !== ici) {
      amp += (0 - amp) * Math.min(1, dt * 11);
      if (amp < .03 && d) { affiche = ici; derive = T(focus).fort; baseVue = NaN; }
    } else amp += ((joue ? 1 : .62) * doux((t - entree - 300) / 1500) - amp) * Math.min(1, dt * 4.2);
    if (!joue && bouge) { derive += dt * .8; if (derive > T(focus).duree - 4) derive = 0; }
    const s = joue ? source.temps() : derive, f = s * IPS / IMG, base = Math.floor(f);
    if (base !== baseVue && affiche >= 0) { remplir(relief(affiche), base); baseVue = base; }
    let g = 0, h = 0;
    if (d && affiche === ici && (joue ? source.joue : bouge)) {
      const o = Math.min(Math.floor(s * IPS), d.length / BANDES - 1) * BANDES;
      for (let b = 0; b < BANDES; b++) {
        const v = d[o + b] / 255 * (joue ? 1 : .35);
        bandes[b] += (v - bandes[b]) * (v > bandes[b] ? .6 : Math.min(1, dt * 9));
      }
      g = (bandes[0] + bandes[1] + bandes[2]) / 3;
      h = (bandes[8] + bandes[10] + bandes[12]) / 3;
    } else for (let b = 0; b < BANDES; b++) bandes[b] *= .9;
    basses += (g - basses) * (g > basses ? .55 : Math.min(1, dt * 7));
    aigus += (h - aigus) * Math.min(1, dt * 6);
    if (onde >= 0) { onde += dt; if (onde > 1.7) onde = -1; }
    const vers = rvb(T(focus).couleur);
    for (let i = 0; i < 3; i++) coul[i] += (vers[i] - coul[i]) * Math.min(1, dt * 3.4);

    // Caméra
    const A = L / H, { D, vise } = camera(A);
    for (let i = 0; i < 2; i++) cam[i] += ((bouge ? souris[i] : 0) - cam[i]) * Math.min(1, dt * 3);
    const oeil = [cam[0] * .55, 2.05 - cam[1] * .22, D - basses * .1];
    VP = vueProjection(oeil, vise, A);
    const horizon = (oeil[1] - vise[1]) / oeil[2] / Math.tan(FOV / 2);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(fond.p); gl.bindVertexArray(vide);
    gl.uniform3fv(fond.u.uC, coul);
    gl.uniform1f(fond.u.uT, bouge ? (t - debut) / 1000 : 20);
    gl.uniform1f(fond.u.uH, horizon); gl.uniform1f(fond.u.uA, A); gl.uniform1f(fond.u.uB, basses); gl.uniform1f(fond.u.uM, aigus);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(barre.p); gl.bindVertexArray(vaoB);
    gl.uniformMatrix4fv(barre.u.uVP, false, VP);
    gl.uniform1f(barre.u.uF, f - base); gl.uniform1f(barre.u.uAmp, amp); gl.uniform1f(barre.u.uOnde, onde);
    gl.uniform1f(barre.u.uL, .34); gl.uniform3fv(barre.u.uC, coul); gl.uniform1f(barre.u.uB, basses);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 24, COLS * ROWS);

    // Pochettes, de la plus lointaine à la plus proche
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.useProgram(poch.p); gl.bindVertexArray(vaoP);
    gl.uniformMatrix4fv(poch.u.uVP, false, VP); gl.uniform3fv(poch.u.uC, coul); gl.uniform1i(poch.u.uS, 0);
    const plaques = liste.map((_, i) => ({ i, q: place(i, t) })).filter(k => k.q.a < 7.2).sort((a, b) => b.q.a - a.q.a);
    for (const { i, q } of plaques) {
      charger(liste[i].i, q.a < 2.6 ? 2 : 1);
      const x = tex[liste[i].i], centre = Math.max(0, 1 - q.a);
      if (q.a < .5) {
        gl.uniform1f(poch.u.uG, (.3 + basses * .75) * (1 - q.a * 2) * q.o + .0001);
        gl.uniform1f(poch.u.uK, 0); gl.uniform3f(poch.u.uR, 0, 0, 0);
        gl.uniform4f(poch.u.uP, q.x, q.y, q.z - .3, TAILLE * (2.7 + basses * .5));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2);
      }
      if (!x.t) continue;
      gl.bindTexture(gl.TEXTURE_2D, x.t);
      gl.uniform1f(poch.u.uG, 0);
      gl.uniform1f(poch.u.uO, q.o * (q.a < .5 ? centreVu : 1) * Math.min(1, (t - x.vu) / 200));
      gl.uniform1f(poch.u.uD, Math.max(0, borne((q.a - .15) * .5, 0, .74) - (survol.i === i && q.a > .5 ? .3 : 0)));
      gl.uniform1f(poch.u.uK, borne(-vit * .05, -.5, .5) * (.4 + Math.min(1, q.a)));
      gl.uniform3f(poch.u.uR, centre * cam[1] * .1, q.ry + centre * cam[0] * .16, 0);
      gl.uniform4f(poch.u.uP, q.x, q.y + centre * basses * .05, q.z + centre * basses * .16, q.taille * (1 + centre * basses * .035));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2);
    }
    gl.depthMask(true);
    gl.bindVertexArray(null);
    for (const fn of abonnes) fn(bandes, dt);
    requestAnimationFrame(dessiner);
  }
  function reveiller() {
    if (enMarche || !visible || document.hidden) return;
    enMarche = true; avant = 0;
    requestAnimationFrame(dessiner);
  }
  tailler();
  reveiller();

  const prete = i => new Promise(f => { if (tex[i].t && tex[i].niveau === 2) f(); else { tex[i].attend.push(f); charger(i, 2); setTimeout(f, 1500); } });
  return {
    /** La file a changé : on garde la pochette du centre à sa place, puis on glisse vers la nouvelle. */
    definir(l, p, saut) {
      const u = liste[focus]?.u, k = u === undefined || saut ? -1 : l.findIndex(e => e.u === u);
      liste = l; N = Math.max(1, l.length);
      if (k < 0) { pos = but = focus = p; vit = 0; if (saut) coul = rvb(T(p).couleur); }
      else { pos += k - but; but = focus = k; aller(p, false); }
      baseVue = NaN;
      reveiller();
    },
    source(x) { source = x; reveiller(); },
    ouvrir() { entree = performance.now(); amp = 0; affiche = -1; tailler(); },
    prete: () => prete(liste[focus].i),
    centre(v) { centreVu = v ? 1 : 0; },
    /** Rectangle à l'écran de la pochette du centre, caméra au repos : c'est là qu'elle se pose. */
    cadre() {
      const r = canvas.getBoundingClientRect(), A = r.width / r.height, { D, vise } = camera(A), V = vueProjection([0, 2.05, D], vise, A), h = TAILLE / 2;
      const e = (x, y) => { const w = V[3] * x + V[7] * y + V[11] * .15 + V[15]; return [((V[0] * x + V[4] * y + V[8] * .15 + V[12]) / w * .5 + .5) * r.width + r.left, (.5 - (V[1] * x + V[5] * y + V[9] * .15 + V[13]) / w * .5) * r.height + r.top]; };
      const [x0, y0] = e(-h, HAUT + h), [x1, y1] = e(h, HAUT - h);
      return new DOMRect(x0, y0, x1 - x0, y1 - y0);
    },
    impulsion() { if (!calme.matches) onde = 0; },
    chaqueImage(fn) { abonnes.push(fn); },
  };
}

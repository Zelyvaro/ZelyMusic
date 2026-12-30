// Lumière vivante derrière toute l'interface : des nappes violettes teintées par la pochette, poussées par les basses.
// Dessinée en petit puis agrandie : elle est floue par nature et ne coûte presque rien.
import { $, calme, quand } from './base.js';
import { titres } from './donnees.js';
import { courant } from './lecteur.js';
import { chaqueImage, reveiller, son } from './pouls.js';

const FS = `precision highp float;
uniform vec2 uR; uniform float uT, uB, uM, uE; uniform vec3 uC;
float r(vec2 v){ return fract(sin(dot(v, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 v){ vec2 i = floor(v), f = fract(v); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(r(i), r(i+vec2(1,0)), f.x), mix(r(i+vec2(0,1)), r(i+1.), f.x), f.y); }
float fb(vec2 v){ return .6*n(v) + .28*n(v*2.03+7.1) + .12*n(v*4.1+3.7); }
void main(){
  vec2 u = gl_FragCoord.xy / uR; float a = uR.x / uR.y;
  vec3 violet = vec3(.40,.22,.95), bleu = vec3(.16,.34,.98);
  vec3 c = vec3(.014,.009,.032);
  float w = fb(vec2(u.x*a*1.3 + uT*.06, u.y*1.7 - uT*.10));
  float f = fb(vec2(u.x*a*2.1 - uT*.05 + w*1.4, u.y*2.2 - uT*.16 + 4.));
  // Nappe basse : c'est le caisson, elle monte avec les basses
  float bas = exp(-u.y * (5.2 - 2.4*uB)) * (.25 + 1.1*f);
  c += mix(mix(violet, bleu, u.x), uC*1.2, .34) * bas * (.42 + 1.25*uB);
  // Halo haut gauche, sur les aigus
  float hg = exp(-2.6 * length((u - vec2(.02, 1.04)) * vec2(1.25*min(a,1.6)/1.6, 1.)));
  c += violet * hg * (.22 + .55*uM) * (.6 + .8*w);
  float hd = exp(-3.4 * length((u - vec2(1.02, .78)) * vec2(1.2, 1.)));
  c += mix(bleu, uC, .55) * hd * (.10 + .34*uE) * (.5 + f);
  c += (r(gl_FragCoord.xy + fract(uT)) - .5) / 160.;
  gl_FragColor = vec4(c, 1);
}`;

export function allumer() {
  const toile = $('lumiere');
  const gl = toile.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return;
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0, 1); }'], [gl.FRAGMENT_SHADER, FS]]) {
    const sh = gl.createShader(t);
    gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(p)); return; }
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['uR', 'uT', 'uB', 'uM', 'uE', 'uC'].map(n => [n, gl.getUniformLocation(p, n)]));
  const c = [.4, .22, .95];
  let temps = 40, elan = 0;
  const peindre = dt => {
    if (document.body.classList.contains('plein-ouvert')) return;
    const i = courant(), v = i >= 0 ? [1, 3, 5].map(k => parseInt(titres[i].couleur.slice(k, k + 2), 16) / 255 * 1.5) : [.4, .22, .95];
    for (let k = 0; k < 3; k++) c[k] += (v[k] - c[k]) * Math.min(1, dt * 2.6);
    elan += ((son.joue ? 1 : 0) - elan) * Math.min(1, dt * 2);
    if (!calme.matches) temps += dt * (elan * (.9 + son.basses * 2.2) + .1);
    gl.uniform2f(u.uR, toile.width, toile.height);
    gl.uniform1f(u.uT, temps); gl.uniform1f(u.uB, son.basses); gl.uniform1f(u.uM, son.aigus); gl.uniform1f(u.uE, son.energie);
    gl.uniform3fv(u.uC, c);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const tailler = () => {
    toile.width = Math.max(64, Math.round(innerWidth / 5)); toile.height = Math.max(64, Math.round(innerHeight / 5));
    gl.viewport(0, 0, toile.width, toile.height);
    peindre(0);
  };
  tailler();
  addEventListener('resize', tailler);
  chaqueImage(peindre);
  quand('titre lecture', () => reveiller(1800));
}

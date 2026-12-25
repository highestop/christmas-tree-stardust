import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as S from './shaders.js';
import { Player } from './music.js';

const $ = (id) => document.getElementById(id);
const zh = /^zh/i.test(navigator.language);
const ISSUES_URL = 'https://github.com/highestop/christmas-tree-stardust/issues';
const T = zh
  ? { hint: '点一下听音乐，滑动转动圣诞树', canvas: '旋转的圣诞树，点击后散成礼物与星光，再聚成爱心', sound: '音乐', fail: '当前浏览器没有启用 WebGL，换一个浏览器或打开硬件加速后再试。', title: '圣诞快乐', note: `仅作为个人娱乐，不作为商业用途，<a href="${ISSUES_URL}" target="_blank" rel="noopener noreferrer">如有侵权请联系删除</a>` }
  : { hint: 'Tap for music, swipe to turn the tree', canvas: 'A turning Christmas tree that bursts into gifts and gathers into a heart', sound: 'Music', fail: 'WebGL is not available. Try another browser or turn on hardware acceleration.', title: 'Merry Christmas', note: `For personal entertainment &amp; non-commercial use only · <a href="${ISSUES_URL}" target="_blank" rel="noopener noreferrer">Contact for removal</a>` };
document.documentElement.lang = zh ? 'zh-CN' : 'en';
document.title = T.title;
const canvas = $('c'), hint = $('hint'), sound = $('sound');
canvas.setAttribute('aria-label', T.canvas);
sound.setAttribute('aria-label', T.sound);
hint.textContent = T.hint;
$('note').innerHTML = T.note;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (e) {
  $('fail').textContent = T.fail;
  $('fail').hidden = false;
  throw e;
}

// Seeded so the tree is composed the same way on every visit.
let seed = 20261225;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rr = (a, b) => a + (b - a) * rnd();
const pick = (a) => a[Math.floor(rnd() * a.length)];
const lin = (hex) => new THREE.Color(hex);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.min(innerWidth, innerHeight) < 600;

const H = 10;
const coneR = (y) => 0.22 + 3.75 * Math.pow(Math.max(0, 1 - y / H), 0.92);
const scatterPoint = (R, h) => {
  const a = rnd() * Math.PI * 2, r = R * Math.sqrt(rnd());
  return [Math.cos(a) * r, 5.4 + rr(-h, h), Math.sin(a) * r];
};

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x030204);
const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 120);

const U = {
  uTime: { value: 0 }, uRot: { value: 0 }, uHeartRot: { value: 0 }, uP: { value: 0 }, uPLag: { value: 0 },
  uStagger: { value: 0.35 }, uFrom: { value: 1 }, uTo: { value: 0 }, uBurst: { value: 0 },
  uBeat: { value: 0 }, uBeatLag: { value: 0 }, uScale: { value: 1 }, uNote: { value: 0 }, uGrow: { value: 0 }, uWarm: { value: 0 }, uClear: { value: 0 },
};

/* ---------- star dust ---------- */
let streaks;
function starPoint() {
  // Random point in a five-pointed star, denser toward the outline.
  const k = Math.floor(rnd() * 10), pt = (i) => {
    const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.42 : 0.98;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  const [ax, ay] = pt(k), [bx, by] = pt(k + 1), t = rnd(), s = Math.pow(rnd(), 0.28);
  return [(ax + (bx - ax) * t) * s, (ay + (by - ay) * t) * s, (1 - s) * rr(-0.45, 0.45) + rr(-0.05, 0.05)];
}
const heartEdge = Array.from({ length: 90 }, (_, i) => {
  const t = (i / 90) * Math.PI * 2;
  return [16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)];
});
function heartPoint() {
  // Even fill by rejection, puffed in z by distance to the outline.
  const k = 0.285;
  for (;;) {
    const x = rr(-16, 16), y = rr(-17, 12.5);
    let inside = false, near = 1e9;
    for (let i = 0, j = 89; i < 90; j = i++) {
      const [ax, ay] = heartEdge[i], [bx, by] = heartEdge[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      near = Math.min(near, Math.hypot(ax - x, ay - y));
    }
    if (!inside || (near > 2 && rnd() < 0.3)) continue;
    const z = Math.sqrt(Math.min(1, near / 8)) * 6 * (rnd() < 0.5 ? -1 : 1) * Math.pow(rnd(), 0.4);
    return [x * k, (y + 1.5) * k, z * k];
  }
}
{
  const plan = [[0, 4600], [1, 3000], [2, 1300], [3, 1500], [0, small ? 0 : 2200]];
  const n = plan.reduce((s, [, c]) => s + c, 0);
  const at = { aTree: [], aScatter: [], aHeart: [], aCol: [], aHeartCol: [], aInfo: [] };
  const push = (k, v) => { for (const x of v) at[k].push(x); };
  const sparkle = ['#dff4ff', '#8fd0ea', '#ffe3bd', '#d7a4ef', '#6fc7c4'].map(lin);
  const heartCols = ['#ff6a3a', '#ff4b3e', '#ff8a52', '#ff3d5c', '#ffb27a'].map(lin);
  for (const [kind, count] of plan) for (let i = 0; i < count; i++) {
    let p, c, size, w = 0;
    if (kind === 0) {
      const y = H * (1 - Math.sqrt(1 - rnd() * 0.985)), a = rnd() * Math.PI * 2, r = coneR(y) * rr(0.84, 1.08);
      p = [Math.cos(a) * r, y + rr(-0.1, 0.1), Math.sin(a) * r];
      c = pick(sparkle).clone().multiplyScalar(rr(0.4, 1.4));
      size = rr(0.045, 0.09);
    } else if (kind === 1) {
      w = i / count;
      const y = 1.35 + w * 8.35, a = w * Math.PI * 2 * 7.2, r = coneR(y) * 1.13 + 0.16;
      p = [Math.cos(a) * r, y + Math.sin(a * 2) * 0.04, Math.sin(a) * r];
      c = lin('#8fe6c4').multiplyScalar(0.8);
      size = 0.13;
    } else if (kind === 2) {
      const s = starPoint();
      p = [s[0], s[1] + H + 0.45, s[2]];
      c = pick([lin('#ffb765'), lin('#ffcf8c'), lin('#ff9f4a')]).multiplyScalar(0.62);
      size = rr(0.07, 0.12);
    } else {
      const a = rnd() * Math.PI * 2, y = rr(-0.5, 12.5), r = coneR(Math.min(y, H)) + rr(0.8, 5.5);
      p = [Math.cos(a) * r, y, Math.sin(a) * r];
      c = lin('#4fb3a4').multiplyScalar(rr(0.5, 1.3));
      size = rr(0.07, 0.13);
    }
    let h = heartPoint(), hc = pick(heartCols).clone().multiplyScalar(rr(0.55, 1.2));
    if (rnd() < 0.09) { const s = scatterPoint(13, 8); h = [s[0], s[1] - 5.9, s[2]]; hc.multiplyScalar(0.7); }
    push('aTree', p); push('aScatter', scatterPoint(19, 10)); push('aHeart', h);
    push('aCol', c.toArray()); push('aHeartCol', hc.toArray()); push('aInfo', [rnd(), size, kind, w]);
  }
  const mat = (defines) => new THREE.ShaderMaterial({
    uniforms: U, defines, vertexShader: S.dustVert, fragmentShader: S.dustFrag,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  });
  const g = new THREE.BufferGeometry(), l = new THREE.BufferGeometry();
  for (const [k, v] of Object.entries(at)) {
    const size = k === 'aInfo' ? 4 : 3;
    g.setAttribute(k, new THREE.Float32BufferAttribute(v, size));
    const twice = new Float32Array(v.length * 2);
    for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) twice[i * 2 * size + j] = twice[(i * 2 + 1) * size + j] = v[i * size + j];
    l.setAttribute(k, new THREE.BufferAttribute(twice, size));
  }
  g.setAttribute('position', g.attributes.aTree);
  l.setAttribute('position', l.attributes.aTree);
  l.setAttribute('aEnd', new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => i % 2), 1));
  const points = new THREE.Points(g, mat({}));
  streaks = new THREE.LineSegments(l, mat({ STREAK: 1 }));
  for (const o of [points, streaks]) { o.frustumCulled = false; o.renderOrder = 5; scene.add(o); }
}

/* ---------- ornaments, gifts, needles ---------- */
const part = (geo, v) => {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(v), 1));
  return g;
};
const box = (w, h, d, y = 0) => new THREE.BoxGeometry(w, h, d).translate(0, y, 0);
const loop = (sx) => new THREE.TorusGeometry(0.15, 0.035, 5, 14).scale(1, 0.8, 1.6).rotateZ(-sx * 0.55).translate(sx * 0.15, 0.62, 0);
const SHAPES = {
  gift: mergeGeometries([
    part(new RoundedBoxGeometry(1, 0.84, 1, 1, 0.04).translate(0, -0.06, 0), 0),
    part(box(1.08, 0.2, 1.08, 0.39), 0),
    part(box(1.1, 1.0, 0.18, 0), 1), part(box(0.18, 1.0, 1.1, 0), 1),
    part(loop(1), 1), part(loop(-1), 1),
  ]),
  ball: mergeGeometries([part(new THREE.IcosahedronGeometry(0.5, 3), 0), part(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 8).translate(0, 0.53, 0), 1)]),
  cone: part(new THREE.ConeGeometry(0.36, 1.25, 9), 0),
  cube: part(new RoundedBoxGeometry(0.95, 0.85, 0.95, 2, 0.17), 0),
  gem: part(new THREE.OctahedronGeometry(0.55), 0),
  needle: part(new THREE.ConeGeometry(0.5, 1, 4, 1, true), 0),
};
{ // icosahedron faces are flat by default; baubles need smooth normals
  const b = SHAPES.ball, p = b.attributes.position, nn = b.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) if (b.attributes.aPart.getX(i) === 0) { v.fromBufferAttribute(p, i).normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
}
const PAL = Object.fromEntries(Object.entries({
  cream: '#f3c998', pink: '#d8107f', violet: '#8a2cc0', indigo: '#4a2aa0', teal: '#12a596', blue: '#1488c4', red: '#d3123f', blush: '#f0a0a8',
}).map(([k, v]) => [k, lin(v)]));
const PAIRS = [['pink', 'cream'], ['violet', 'blush'], ['indigo', 'cream'], ['teal', 'cream'], ['blue', 'violet'], ['cream', 'pink'], ['cream', 'violet'], ['violet', 'cream'], ['pink', 'violet']];
const Y = new THREE.Vector3(0, 1, 0);

function props(shape, items, { gloss = 0.25, needle = false } = {}) {
  const g = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(SHAPES[shape].attributes)) g.setAttribute(k, a);
  g.instanceCount = items.length;
  const set = (name, size, f) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap(f)), size));
  set('iTree', 3, (o) => o.p); set('iScatter', 3, (o) => o.s || [0, 0, 0]);
  set('iColA', 3, (o) => o.a.toArray()); set('iColB', 3, (o) => (o.b || o.a).toArray());
  set('iScale', 3, (o) => o.k); set('iQuat', 4, (o) => o.q.toArray());
  set('iSpin', 4, () => { const v = new THREE.Vector3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize(); return [v.x, v.y, v.z, rr(0.15, 0.7)]; });
  set('iSeed', 1, () => [rnd()]);
  const defines = { GLOSS: gloss.toFixed(2) };
  if (needle) defines.NEEDLE = 1;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, defines, vertexShader: S.propVert, fragmentShader: S.propFrag, side: needle ? THREE.DoubleSide : THREE.FrontSide }));
  m.frustumCulled = false;
  scene.add(m);
  return m;
}
{
  const bag = { gift: [], ball: [], cone: [], cube: [], gem: [] };
  const N = 640;
  for (let i = 0; i < N; i++) {
    const y = 0.55 + (H - 0.75) * (1 - Math.sqrt(1 - (i + 0.5) / N)), a = i * 2.39996 + rr(-0.25, 0.25);
    const u = rnd(), shape = u < 0.36 ? 'gift' : u < 0.68 ? 'ball' : u < 0.77 ? 'cone' : u < 0.92 ? 'cube' : 'gem';
    const grow = 0.72 + 0.28 * (1 - y / H);
    const k = { gift: rr(0.26, 0.42), ball: rr(0.2, 0.4), cone: rr(0.24, 0.4), cube: rr(0.24, 0.42), gem: rr(0.2, 0.32) }[shape] * grow;
    const r = coneR(y) * rr(0.97, 1.05) + k * 0.25;
    const pair = shape === 'cube' ? ['cream', 'cream'] : shape === 'gift' ? pick(PAIRS) : [pick(['cream', 'pink', 'violet', 'teal', 'blue', 'red', 'indigo', 'cream']), 'cream'];
    const tilt = shape === 'cone' ? 0.12 : 0.35;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-tilt, tilt), -a + Math.PI / 2 + rr(-0.5, 0.5), rr(-tilt, tilt)));
    bag[shape].push({ p: [Math.cos(a) * r, y, Math.sin(a) * r], s: scatterPoint(17.5, 9), a: PAL[pair[0]], b: PAL[pair[1]], k: [k, k, k], q });
  }
  // Presents around the base: a front ring of large ones, a looser one behind it.
  const ring = (n, R, lo, hi, off) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + off) / n) * Math.PI * 2 + rr(-0.06, 0.06), k = rr(lo, hi), tall = rr(0.85, 1.1), pair = PAIRS[(i * 4 + 5 * (R > 3.8)) % PAIRS.length];
      const q = new THREE.Quaternion().setFromAxisAngle(Y, -a + Math.PI / 2 + rr(-0.35, 0.35));
      bag.gift.push({ p: [Math.cos(a) * R, -0.55 + k * tall * 0.5, Math.sin(a) * R], s: scatterPoint(16, 8), a: PAL[pair[0]], b: PAL[pair[1]], k: [k, k * tall, k], q });
    }
  };
  ring(15, 4.05, 0.95, 1.4, 0.2);
  ring(15, 3.35, 0.7, 1.0, 0.7);
  for (const [s, items] of Object.entries(bag)) props(s, items, { gloss: s === 'ball' ? 0.9 : 0.12 });

  // Swept strokes for foliage: each needle runs around and down the cone.
  const blues = ['#1b6f9e', '#2592c4', '#14507f', '#1c84a0', '#33addb', '#0f3b66'].map(lin), needles = [];
  const dir = new THREE.Vector3();
  for (let i = 0; i < (small ? 5200 : 7600); i++) {
    const y = 0.05 + H * (1 - Math.sqrt(1 - rnd() * 0.997)), a = rnd() * Math.PI * 2, R = coneR(y), r = R * Math.pow(rr(0.45, 1), 0.6);
    dir.set(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(-0.95);
    dir.x += Math.cos(a) * 0.38; dir.z += Math.sin(a) * 0.38; dir.y = -rr(0.3, 0.55);
    const len = (0.35 + R * 0.36) * rr(0.7, 1.3);
    needles.push({ p: [Math.cos(a) * r, y, Math.sin(a) * r], a: pick(blues), k: [0.075, len, 0.075], q: new THREE.Quaternion().setFromUnitVectors(Y, dir.normalize()) });
  }
  props('needle', needles, { gloss: 0.05, needle: true });
}
// Dark core so the far side does not show through the foliage.
const core = new THREE.Mesh(new THREE.ConeGeometry(3.05, 9.2, 32).translate(0, 4.6, 0), new THREE.MeshBasicMaterial({ color: 0x050d18 }));
scene.add(core);

/* ---------- atmosphere ---------- */
const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uAspect: { value: 1 }, uAurora: { value: 0 }, uShift: { value: new THREE.Vector2() } },
  vertexShader: S.skyVert, fragmentShader: S.skyFrag, depthTest: false, depthWrite: false,
}));
sky.frustumCulled = false;
sky.renderOrder = -10;
scene.add(sky);
const glow = (color, size, pow, y, z) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: { uColor: { value: lin(color) }, uPow: { value: pow } }, vertexShader: S.glowVert, fragmentShader: S.glowFrag,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }));
  m.scale.setScalar(size); m.position.set(0, y, z); scene.add(m);
  return m;
};
const halo = glow('#000', 34, 1.7, 6.5, -9);
const starGlow = glow('#000', 6.5, 2.6, H + 0.45, 0.2);
const floor = glow('#000', 17, 1.6, -0.75, 0);
floor.rotation.x = -Math.PI / 2;
{
  const n = 620, pos = [], s = [];
  for (let i = 0; i < n; i++) {
    pos.push(rr(-20, 20), rr(0, 26), rr(-14, 15));
    s.push(rnd(), Math.pow(rnd(), 4) * 0.24 + 0.05, rr(0.25, 0.75), rnd() < 0.45 ? 1 : 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: S.snowVert, fragmentShader: S.snowFrag, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  m.frustumCulled = false; m.renderOrder = 6;
  scene.add(m);
}
const meteor = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.3), new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color() }, uA: { value: 0 } }, vertexShader: S.glowVert, fragmentShader: S.meteorFrag,
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
}));
scene.add(meteor);
const shot = { t: -2.5, dur: 1.1, from: new THREE.Vector3(), dir: new THREE.Vector3() };
function aimMeteor() {
  const left = Math.random() < 0.6, a = -rr(0.35, 0.6), halfW = 9.5 * Math.min(camera.aspect, 1.9);
  shot.from.set((left ? -1 : 1) * halfW * (0.35 + Math.random() * 0.6), 15 + Math.random() * 1.5, -5);
  shot.dir.set(left ? Math.cos(a) : -Math.cos(a), Math.sin(a), 0);
  meteor.rotation.z = Math.atan2(shot.dir.y, shot.dir.x);
  meteor.material.uniforms.uColor.value.set(Math.random() < 0.6 ? '#ffb877' : '#7fc4e0');
}
aimMeteor();

/* ---------- post ---------- */
const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.5, 0.6);
composer.addPass(bloom);
const grade = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uTime: U.uTime, uAspect: { value: 1 } }, vertexShader: S.glowVert, fragmentShader: S.gradeFrag }));
composer.addPass(grade);

let ratio = Math.min(devicePixelRatio || 1, 2), fit = 24.6;
function resize() {
  const w = innerWidth, h = innerHeight;
  camera.aspect = w / h;
  fit = Math.max(24.6, 5.35 / (Math.tan((35 * Math.PI) / 360) * camera.aspect) + 2); // keep the presents inside narrow screens
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(ratio);
  composer.setSize(w, h);
  U.uScale.value = (h * ratio) / (2 * Math.tan((35 * Math.PI) / 360));
  grade.uniforms.uAspect.value = sky.material.uniforms.uAspect.value = camera.aspect;
}
addEventListener('resize', resize);

/* ---------- show: tree -> scatter -> heart -> tree ---------- */
const NAMES = ['tree', 'scatter', 'heart'];
const DUR = [2.1, 1.7, 1.5], HOLD = [11, 4.6, 8.4];
const player = new Player();
let state = 0, moving = true, p = 0, held = 0, queued = false, clock = 0, beatAt = -1, beatN = -1, flash = 0;
const BEAT = 1.24;
function go(next, quiet) {
  U.uFrom.value = state;
  U.uTo.value = next;
  U.uBurst.value = next === 1 ? 1 : 0;
  U.uStagger.value = next === 1 ? 0.22 : 0.45;
  state = next; moving = true; p = 0; held = 0; beatAt = -1; beatN = -1;
  if (next === 1) flash = 1;
  if (!quiet) player.fx(NAMES[next]);
}
function advance() {
  if (moving && p < 0.55) { queued = true; return; }
  go((state + 1) % 3);
}
U.uFrom.value = 1; // opening: stardust gathers into the tree

const pulse = (t) => (t < 0 ? 0 : (t / 0.09) * Math.exp(1 - t / 0.09));
const beatAtTime = (t) => { if (t < 0) return 0; const x = t % BEAT; return pulse(x) + 0.55 * pulse(x - 0.27); };
const smooth = (a, b, dt, k) => a + (b - a) * (1 - Math.exp(-dt * k));

const LEVEL = 0.07, LOW = -0.05, HIGH = 0.95; // camera pitch, radians: resting, lowest, looking down
let pitch = LEVEL, lift = 0;
let vel = calm ? 0.06 : 0.22, spin = 0, nudge = 0, zoom = 1, px = 0, py = 0, cx = 0, cy = 0, dist = 26, grow = 0, kTree = 0, kHeart = 0;
const haloCol = { tree: lin('#0c1f22'), scatter: lin('#081a1c'), heart: lin('#2c100b') };

function step(dt) {
  clock += dt;
  U.uTime.value = clock;
  if (moving) {
    p = Math.min(1, p + dt / DUR[state]);
    if (p === 1) { moving = false; if (queued) { queued = false; advance(); } }
  } else {
    held += dt;
    if (held > HOLD[state] && !drag && !(calm && !player.rig)) advance();
  }
  U.uP.value = p;
  U.uPLag.value = Math.max(0, p - 0.045 / DUR[state]);

  // Heartbeat
  if (state === 2 && p > 0.92) {
    if (beatAt < 0) beatAt = clock;
    const n = Math.floor((clock - beatAt) / BEAT);
    if (n !== beatN) { beatN = n; player.fx('beat'); }
  }
  const b = state === 2 && beatAt >= 0 ? clock - beatAt : -1;
  U.uBeat.value = b < 0 ? smooth(U.uBeat.value, 0, dt, 10) : beatAtTime(b);
  U.uBeatLag.value = b < 0 ? U.uBeat.value : beatAtTime(b - 0.045);
  streaks.visible = moving || state === 2;

  while (player.struck()) U.uNote.value = 1;
  U.uNote.value = smooth(U.uNote.value, 0, dt, 3.2);
  flash = smooth(flash, 0, dt, 5);

  // Rotation: idle spin plus whatever momentum a drag left behind
  if (!drag) { spin = smooth(spin, 0, dt, 1.8); nudge = smooth(nudge, 0, dt, 1.5); lift = smooth(lift, 0, dt, 3); tilt(lift * dt); }
  U.uRot.value += (vel * (state === 1 ? 1.5 : 1) + (drag ? 0 : spin)) * dt;
  U.uHeartRot.value = Math.sin(clock * 0.7) * 0.32 + nudge;

  // Tree body: collapses at once on burst, regrows bottom-up while the dust arrives
  grow = state === 0 ? (moving ? Math.max(0, (p - 0.38) / 0.62) : 1) : Math.max(0, grow - dt * 4.5);
  U.uGrow.value = grow;
  const c = Math.min(1, Math.max(0, grow * 1.6 - 0.5));
  core.visible = c > 0.01;
  core.scale.set(c, c, c);

  kTree = smooth(kTree, state === 0 ? (moving ? Math.max(0, p - 0.45) * 1.8 : 1) : 0, dt, state === 0 ? 6 : 9);
  kHeart = smooth(kHeart, state === 2 ? 1 : 0, dt, 3);
  U.uClear.value = kHeart;
  U.uWarm.value = kHeart * (1 + U.uBeat.value * 0.5);
  halo.material.uniforms.uColor.value.copy(haloCol.scatter).lerp(haloCol.tree, kTree).lerp(haloCol.heart, kHeart).multiplyScalar(0.62 + kHeart * U.uBeat.value * 0.25);
  starGlow.material.uniforms.uColor.value.set('#ffa64d').multiplyScalar(kTree * (0.55 + U.uNote.value * 0.3 + Math.sin(clock * 1.3) * 0.05));
  floor.material.uniforms.uColor.value.set('#10255a').multiplyScalar(kTree * 0.55);
  bloom.strength = 0.3 + flash * 0.25 + kHeart * 0.08;

  // Aurora stays in the sky while the tree turns; it only shifts a little with the camera
  const su = sky.material.uniforms;
  su.uTime.value += dt * (calm ? 0.25 : 1);
  su.uAurora.value = smooth(su.uAurora.value, [1, 0.8, 0.5][state], dt, 1.2);
  su.uShift.value.set(cx * 0.02, (LEVEL - pitch) * 0.12);

  // Meteor
  shot.t += dt;
  const m = shot.t / shot.dur;
  if (m > 1) { shot.t = -(3 + Math.random() * 5); aimMeteor(); }
  meteor.visible = m > 0;
  if (m > 0) {
    meteor.position.copy(shot.from).addScaledVector(shot.dir, m * 11);
    meteor.material.uniforms.uA.value = Math.sin(m * Math.PI) * 1.2;
  }

  // Camera
  cx = smooth(cx, px, dt, 2.5); cy = smooth(cy, py, dt, 2.5);
  dist = smooth(dist, fit * zoom * [1, 0.93, 0.96][state] * (1 + flash * 0.05), dt, 2.4);
  const look = pitch + (LEVEL - pitch) * kHeart * 0.8 - cy * 0.045; // the heart reads best from the front
  camera.position.set(cx * 1.6, 5 + Math.sin(look) * dist, Math.cos(look) * dist);
  camera.lookAt(0, 5.0, 0);
  halo.quaternion.copy(camera.quaternion);
  starGlow.quaternion.copy(camera.quaternion);
}

/* ---------- input ---------- */
let drag = null;
const pointers = new Map();
let pinch = 0;
const tilt = (d) => { pitch = Math.min(HIGH, Math.max(LOW, pitch + d)); };
const setZoom = (z) => { zoom = Math.min(1.5, Math.max(0.55, z)); };
function wake() {
  hint.classList.remove('on');
  if (!player.rig) setSound(true);
}
function setSound(on) {
  on ? player.start() : player.setOn(false);
  sound.setAttribute('aria-pressed', String(on));
}
canvas.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  pointers.set(e.pointerId, e);
  canvas.setPointerCapture(e.pointerId);
  if (pointers.size === 1) { drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: 0 }; spin = lift = 0; canvas.classList.add('drag'); }
  else { pinch = 0; if (drag) drag.moved = 99; }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') { px = (e.clientX / innerWidth) * 2 - 1; py = (e.clientY / innerHeight) * 2 - 1; }
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, e);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (pinch) setZoom((zoom * pinch) / d);
    pinch = d;
  } else if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, k = 5.5 / Math.min(innerWidth, 900), dt = Math.max(1, e.timeStamp - drag.t) / 1000;
    drag.x = e.clientX; drag.y = e.clientY; drag.t = e.timeStamp; drag.moved += Math.hypot(dx, dy);
    if (drag.moved < 8) return; // still a tap
    U.uRot.value += dx * k;
    tilt(dy * k * 0.6);
    hint.classList.remove('on');
    nudge = Math.max(-1.1, Math.min(1.1, nudge + dx * 0.005));
    spin = Math.max(-7, Math.min(7, spin * 0.6 + ((dx * k) / dt) * 0.4));
    lift = Math.max(-2, Math.min(2, lift * 0.6 + ((dy * k * 0.6) / dt) * 0.4));
  }
});
const release = (e) => {
  if (!pointers.delete(e.pointerId)) return;
  if (pointers.size) return;
  if (drag && e.timeStamp - drag.t > 80) spin = lift = 0; // held still before letting go: no throw
  const tap = drag && drag.moved < 8 && e.type === 'pointerup';
  drag = null;
  canvas.classList.remove('drag');
  if (tap) { wake(); advance(); }
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(zoom * Math.exp(e.deltaY * 0.0011)); }, { passive: false });
sound.addEventListener('click', () => { hint.classList.remove('on'); setSound(!player.on); });
addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if ((e.key === ' ' || e.key === 'Enter') && e.target !== sound && !e.target.closest?.('a')) { e.preventDefault(); wake(); advance(); }
  else if (e.key.toLowerCase() === 'm') sound.click();
  else if (e.key === 'ArrowLeft') spin = -2.5;
  else if (e.key === 'ArrowRight') spin = 2.5;
  else if (e.key === 'ArrowUp') lift = -0.9;
  else if (e.key === 'ArrowDown') lift = 0.9;
});

/* ---------- loop ---------- */
let last = 0, slow = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  last = now;
  step(Math.min(raw, 0.05));
  composer.render();
  // Drop resolution a notch if the device cannot keep up.
  if (raw < 0.25) { slow += raw; frames++; }
  if (frames === 50) {
    if (slow / frames > 0.024 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.8); resize(); }
    slow = frames = 0;
  }
}
document.addEventListener('visibilitychange', () => player.hold(document.hidden));
resize();
setTimeout(() => { if (!player.rig) hint.classList.add('on'); }, 3000);
if (DEBUG) {
  window.dbg = { step: (s) => { for (let t = 0; t < s - 1e-6; t += 1 / 60) step(1 / 60); composer.render(); }, go, advance, player, U, info: () => ({ state, p, moving, ratio, pitch, spin }) };
  if (location.hash === '#live') requestAnimationFrame(frame);
} else requestAnimationFrame(frame);

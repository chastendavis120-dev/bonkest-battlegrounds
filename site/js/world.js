import * as THREE from 'three';
import { V, G, clamp, rand } from './util.js';
import { debris, puff } from './fx.js';

// The arena is a grid of blocks. Anything standing in it can be broken, and
// anything left without support falls down. Blocks grow back after a while.
export const CELL = 1.5, NX = 56, NY = 13, NZ = 56, HALF = 42;
const REGROW = 70;
export const arena = new THREE.Group();
const grid = new Int16Array(NX * NY * NZ).fill(-1);
const blocks = [];
const meshes = {};
const key = (x, y, z) => x + NX * (z + NZ * y);
const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < NX && y < NY && z < NZ;
const cx = i => (i + .5) * CELL - HALF, cy = i => (i + .5) * CELL;
const ci = w => Math.floor((w + HALF) / CELL);
let growing = [], dirtyCheck = 0;

function tex(draw, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const grime = (g, s, n = 90) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(60,30,40,${Math.random() * .06})`; g.fillRect(rand(s), rand(s), rand(24), rand(10)); } };
const wallT = () => tex((g, s) => {
  g.fillStyle = '#f4efe9'; g.fillRect(0, 0, s, s);
  for (let r = 0; r < 6; r++) for (let c = -1; c < 4; c++) {
    const w = s / 3, h = s / 6, k = 235 + Math.random() * 20;
    g.fillStyle = `rgb(${k},${k - 6},${k - 10})`; g.fillRect(c * w + (r % 2) * w / 2 + 1.5, r * h + 1.5, w - 3, h - 3);
  }
  grime(g, s); g.strokeStyle = 'rgba(70,40,50,.25)'; g.lineWidth = 3; g.strokeRect(0, 0, s, s);
});
const winPaint = (lit) => (g, s) => {
  g.fillStyle = '#efe9e2'; g.fillRect(0, 0, s, s); grime(g, s, 40);
  g.fillStyle = '#fffaf0'; g.fillRect(18, 14, s - 36, s - 30);
  const gr = g.createLinearGradient(0, 20, 0, s - 22);
  lit ? (gr.addColorStop(0, '#ffe9a3'), gr.addColorStop(1, '#ffb255')) : (gr.addColorStop(0, '#8fc6cf'), gr.addColorStop(1, '#2c5a6b'));
  g.fillStyle = gr; g.fillRect(26, 22, s - 52, s - 46);
  g.fillStyle = '#fffaf0'; g.fillRect(s / 2 - 3, 20, 6, s - 44); g.fillRect(24, s / 2 - 6, s - 48, 5);
  g.fillStyle = '#d9cfc4'; g.fillRect(12, s - 18, s - 24, 9);
};
const glowPaint = (g, s) => { g.fillStyle = '#000'; g.fillRect(0, 0, s, s); g.fillStyle = '#c98434'; g.fillRect(26, 22, s - 52, s - 46); g.fillStyle = '#000'; g.fillRect(s / 2 - 3, 20, 6, s - 44); g.fillRect(24, s / 2 - 6, s - 48, 5); };
const roofT = () => tex((g, s) => { g.fillStyle = '#eee'; g.fillRect(0, 0, s, s); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#dedede' : '#f6f6f6'; g.fillRect(0, i * s / 4, s, s / 4 - 2); } grime(g, s, 60); });
const leafT = () => tex((g, s) => { g.fillStyle = '#ddd'; g.fillRect(0, 0, s, s); for (let i = 0; i < 160; i++) { g.fillStyle = Math.random() < .5 ? '#fff' : '#b9b9b9'; g.beginPath(); g.arc(rand(s), rand(s), rand(3, 9), 0, 7); g.fill(); } });
const crateT = () => tex((g, s) => { g.fillStyle = '#e8d2b0'; g.fillRect(0, 0, s, s); g.strokeStyle = '#9c7448'; g.lineWidth = 12; g.strokeRect(6, 6, s - 12, s - 12); g.beginPath(); g.moveTo(8, 8); g.lineTo(s - 8, s - 8); g.stroke(); });

const kinds = {
  wall: () => new THREE.MeshLambertMaterial({ map: wallT() }),
  win: () => new THREE.MeshLambertMaterial({ map: tex(winPaint(false)) }),
  lit: () => new THREE.MeshLambertMaterial({ map: tex(winPaint(true)), emissiveMap: tex(glowPaint), emissive: 0xffffff }),
  roof: () => new THREE.MeshLambertMaterial({ map: roofT() }),
  leaf: () => new THREE.MeshLambertMaterial({ map: leafT() }),
  trunk: () => new THREE.MeshLambertMaterial({ color: 0xffffff }),
  crate: () => new THREE.MeshLambertMaterial({ map: crateT() }),
};
const put = (x, y, z, kind, color) => {
  if (!inside(x, y, z) || grid[key(x, y, z)] >= 0) return;
  grid[key(x, y, z)] = blocks.length;
  blocks.push({ x, y, z, kind, color: new THREE.Color(color), alive: true, t: 0 });
};

function building(x0, z0, w, d, h, wall, trim, roof) {
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
    const ex = i === 0 || i === w - 1, ez = j === 0 || j === d - 1;
    if (!ex && !ez) continue;
    const along = ex ? j : i, mid = Math.floor((ex ? d : w) / 2), corner = ex && ez;
    if (!corner && along === mid && y < 2) continue;                  // doorway
    const band = y === 0 || y === h - 1;
    const isWin = !corner && !band && along % 2 === 1 && y % 2 === 1;
    put(x0 + i, y, z0 + j, isWin ? ((i * 7 + j * 13 + y * 5) % 3 ? 'lit' : 'win') : 'wall', band || corner ? trim : wall);
  }
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) put(x0 + i, h, z0 + j, 'roof', roof);
}
function tree(x, z, c) {
  put(x, 0, z, 'trunk', '#7a4a34'); put(x, 1, z, 'trunk', '#7a4a34');
  for (const [a, b, e] of [[0, 2, 0], [1, 2, 0], [-1, 2, 0], [0, 2, 1], [0, 2, -1], [0, 3, 0]]) put(x + a, b, z + e, 'leaf', c);
}
function layout() {
  const c = { coral: '#e8745a', cream: '#f3dcb4', teal: '#4aa6a0', must: '#e6ab3f', brick: '#b8523f', rose: '#d98a86', slate: '#6a7f94', white: '#f2ebe0', ink: '#3d4a5e', red: '#c94a38', green: '#3f8f77' };
  building(4, 4, 9, 8, 6, c.coral, c.cream, c.ink); building(43, 4, 9, 9, 8, c.teal, c.white, c.red);
  building(4, 43, 8, 9, 7, c.must, c.white, c.green); building(43, 44, 9, 8, 5, c.rose, c.ink, c.ink);
  building(17, 3, 7, 7, 9, c.cream, c.brick, c.brick); building(30, 4, 8, 6, 5, c.slate, c.white, c.must);
  building(46, 18, 7, 7, 10, c.brick, c.cream, c.ink); building(45, 30, 7, 8, 5, c.cream, c.teal, c.teal);
  building(31, 46, 7, 7, 8, c.coral, c.ink, c.ink); building(18, 46, 8, 6, 4, c.teal, c.cream, c.red);
  building(3, 18, 6, 8, 5, c.rose, c.white, c.red); building(4, 31, 7, 7, 9, c.slate, c.cream, c.brick);
  building(13, 14, 4, 4, 3, c.must, c.red, c.red); building(39, 13, 4, 4, 3, c.white, c.teal, c.teal);
  building(13, 38, 4, 4, 3, c.white, c.coral, c.coral); building(39, 39, 4, 4, 3, c.must, c.green, c.green);
  const g = ['#5f9e4a', '#7fb04a', '#d9803a', '#e39a3c', '#4c8a52'];
  [[20, 14], [27, 13], [35, 15], [42, 21], [43, 27], [41, 35], [35, 42], [27, 43], [20, 41], [13, 34], [12, 27], [13, 21], [15, 6], [27, 7], [41, 8], [14, 50], [28, 50], [40, 50]].forEach(([x, z], i) => tree(x, z, g[i % g.length]));
  [[22, 17], [23, 17], [22, 17, 1], [36, 38], [37, 38], [37, 39], [37, 38, 1], [18, 30], [18, 31], [38, 24], [6, 7, 7], [47, 8, 9], [48, 21, 11], [33, 49, 9], [8, 46, 8]].forEach(([x, z, y = 0]) => put(x, y, z, 'crate', '#ffffff'));
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V();
const place = (b, s = 1) => {
  const thin = b.kind === 'trunk' ? .42 : 1;
  M.compose(V(cx(b.x), cy(b.y) - (1 - s) * CELL / 2, cx(b.z)), Q, S.set(thin * s, s, thin * s));
  const m = meshes[b.kind]; m.setMatrixAt(b.i, M); m.instanceMatrix.needsUpdate = true;
};

function groundTex() {
  const s = 2048, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), k = s / (HALF * 2);
  const W = m => (m + HALF) * k;
  g.fillStyle = '#8d8f97'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,240,220' : '40,40,70'},${Math.random() * .07})`; g.fillRect(rand(s), rand(s), rand(8), rand(8)); }
  // pavement slabs around the plaza
  g.strokeStyle = 'rgba(50,45,70,.18)'; g.lineWidth = 2;
  for (let i = -HALF; i <= HALF; i += 1.5) { g.beginPath(); g.moveTo(W(i), 0); g.lineTo(W(i), s); g.moveTo(0, W(i)); g.lineTo(s, W(i)); g.stroke(); }
  // roads
  g.fillStyle = '#4b4e5c'; for (const a of [-1, 1]) { g.fillRect(W(-3), a < 0 ? 0 : W(14), 6 * k, 28 * k); g.fillRect(a < 0 ? 0 : W(14), W(-3), 28 * k, 6 * k); }
  g.fillStyle = '#ffe9b0'; for (let i = 16; i < HALF; i += 3) for (const a of [-1, 1]) { g.fillRect(W(-.12), W(a * i - .7), .24 * k, 1.4 * k); g.fillRect(W(a * i - .7), W(-.12), 1.4 * k, .24 * k); }
  // plaza
  const ring = (r, col, w) => { g.beginPath(); g.arc(s / 2, s / 2, r * k, 0, 7); if (w) { g.strokeStyle = col; g.lineWidth = w * k; g.stroke(); } else { g.fillStyle = col; g.fill(); } };
  ring(14, '#e9c79a'); ring(13.6, '#cf6f54', .7); ring(10, '#f2d9ae');
  for (let i = 0; i < 24; i++) { g.save(); g.translate(s / 2, s / 2); g.rotate(i * Math.PI / 12); g.fillStyle = i % 2 ? '#e3b67f' : '#eecb98'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 9.6 * k, -Math.PI / 24, Math.PI / 24); g.fill(); g.restore(); }
  ring(6, '#3f8f8b', .5); ring(3.2, '#f2d9ae'); ring(3.2, '#cf6f54', .35); ring(1.5, '#cf6f54'); ring(.8, '#f7e6c4');
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(90,40,40,${Math.random() * .05})`; g.fillRect(s / 2 + rand(-14, 14) * k, s / 2 + rand(-14, 14) * k, rand(14), rand(5)); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

let craters = [], craterI = 0;
export function crater(p, r) {
  if (p.y > 1.2) return;
  const m = craters[craterI++ % craters.length];
  m.position.set(p.x, .02 + (craterI % 20) * .002, p.z); m.scale.setScalar(r); m.rotation.z = rand(6); m.visible = true; m.userData.t = 25;
}

export function buildWorld(shadows) {
  layout();
  const count = {}; for (const b of blocks) b.i = (count[b.kind] = (count[b.kind] || 0) + 1) - 1;
  const box = new THREE.BoxGeometry(CELL, CELL, CELL);
  for (const k in count) {
    const m = meshes[k] = new THREE.InstancedMesh(box, kinds[k](), count[k]);
    m.frustumCulled = false; m.castShadow = m.receiveShadow = shadows; arena.add(m);
  }
  for (const b of blocks) { place(b); meshes[b.kind].setColorAt(b.i, b.color.clone().offsetHSL(0, 0, rand(-.025, .025))); }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshLambertMaterial({ map: groundTex() }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = shadows; arena.add(ground);
  const far = new THREE.Mesh(new THREE.CircleGeometry(260, 40), new THREE.MeshLambertMaterial({ color: 0x5d5a6d })); far.rotation.x = -Math.PI / 2; far.position.y = -.06; arena.add(far);
  // edge of the arena
  const rail = new THREE.MeshLambertMaterial({ color: 0xcf6f54 }), post = new THREE.MeshLambertMaterial({ color: 0xf2d9ae });
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, r = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + .6, .35, .35), rail); r.position.set(Math.sin(a) * (HALF + .2), 1.1, Math.cos(a) * (HALF + .2)); r.rotation.y = a; arena.add(r);
    const w = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + .6, .55, .5), post); w.position.set(r.position.x, .27, r.position.z); w.rotation.y = a; arena.add(w);
  }
  // skyline outside
  const N = 150, sky = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), N), col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2 + rand(-.02, .02), d = rand(62, 150), h = rand(8, 20) + d * .22 * rand(.4, 1.2);
    M.compose(V(Math.sin(a) * d, h / 2, Math.cos(a) * d), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rand(3)), V(rand(8, 17), h, rand(8, 17)));
    if (Math.cos(a) * d > 40 && Math.abs(Math.sin(a) * d) < 34) M.makeScale(0, 0, 0);   // keep the rooftop clear
    sky.setMatrixAt(i, M); sky.setColorAt(i, col.setHSL(rand(.93, 1.06) % 1, .3, rand(.33, .5)));
  }
  sky.frustumCulled = false; arena.add(sky);
  const ct = tex((g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(25,14,30,.9)'); gr.addColorStop(.55, 'rgba(40,24,40,.65)'); gr.addColorStop(1, 'rgba(40,24,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(20,10,25,.8)'; for (let i = 0; i < 11; i++) { const a = i * .57 + rand(.3); g.lineWidth = rand(1.5, 4); g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2 + Math.cos(a) * s * .24, s / 2 + Math.sin(a) * s * .24); g.lineTo(s / 2 + Math.cos(a + .2) * s * .46, s / 2 + Math.sin(a + .2) * s * .46); g.stroke(); } }, 256);
  for (let i = 0; i < 20; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.userData.t = 0; arena.add(m); craters.push(m);
  }
}

const solid = (x, y, z) => { if (!inside(x, y, z)) return false; const i = grid[key(x, y, z)]; return i >= 0 && blocks[i].alive; };
export const solidAt = p => solid(ci(p.x), Math.floor(p.y / CELL), ci(p.z));

function kill(b, from, toward) {
  b.alive = false; b.t = G.time + REGROW + b.y * .5; place(b, 0);
  const p = V(cx(b.x), cy(b.y), cx(b.z)), v = toward ? toward.clone().sub(p).normalize().multiplyScalar(9) : p.clone().sub(from).normalize().multiplyScalar(rand(4, 10));
  debris(p, v, b.color, b.kind === 'leaf' ? .3 : .5);
}
// Break every block within r of p. Returns how many broke.
export function smash(p, r, toward) {
  const R = r + .5, out = []; let n = 0;
  for (let x = ci(p.x - R); x <= ci(p.x + R); x++) for (let y = Math.floor((p.y - R) / CELL); y <= Math.floor((p.y + R) / CELL); y++) for (let z = ci(p.z - R); z <= ci(p.z + R); z++) {
    if (!solid(x, y, z)) continue;
    const d = Math.hypot(cx(x) - p.x, cy(y) - p.y, cx(z) - p.z);
    if (d < R + .25) out.push(blocks[grid[key(x, y, z)]]);
  }
  for (const b of out) { kill(b, p, toward); n++; }
  if (n) { dirtyCheck = .12; if (n > 2) puff(p, Math.min(26, n * 2), 0xd9c4ae, r); }
  return n;
}
// Anything not connected to the ground comes down.
function collapse() {
  const seen = new Uint8Array(blocks.length), q = [];
  blocks.forEach((b, i) => { if (b.alive && b.y === 0) { seen[i] = 1; q.push(i); } });
  while (q.length) {
    const b = blocks[q.pop()];
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      if (!solid(b.x + dx, b.y + dy, b.z + dz)) continue;
      const i = grid[key(b.x + dx, b.y + dy, b.z + dz)]; if (!seen[i]) { seen[i] = 1; q.push(i); }
    }
  }
  let n = 0, mid = V();
  blocks.forEach((b, i) => { if (b.alive && !seen[i]) { b.alive = false; b.t = G.time + REGROW + b.y * .5; place(b, 0); const p = V(cx(b.x), cy(b.y), cx(b.z)); mid.add(p); n++; debris(p, V(rand(-1, 1), rand(-2, 0), rand(-1, 1)), b.color, 1.1, n < 90 ? 1 : 0); } });
  if (n > 6) { mid.divideScalar(n); puff(mid, 24, 0xd9c4ae, 4); G.sfx?.('crumble', mid); G.shake = Math.max(G.shake, .25); }
}
export function updateWorld(dt) {
  if (dirtyCheck > 0 && (dirtyCheck -= dt) <= 0) collapse();
  for (const m of craters) if (m.visible) { m.userData.t -= dt; m.material.opacity = clamp(m.userData.t / 4, 0, 1); if (m.userData.t <= 0) m.visible = false; }
  if ((updateWorld.n = (updateWorld.n || 0) + 1) % 20 === 0) for (const b of blocks) {
    if (b.alive || G.time < b.t) continue;
    if (b.y && !solid(b.x, b.y - 1, b.z) && !solid(b.x + 1, b.y, b.z) && !solid(b.x - 1, b.y, b.z) && !solid(b.x, b.y, b.z + 1) && !solid(b.x, b.y, b.z - 1)) continue;
    let near = false; for (const e of G.ents.values()) if (Math.abs(e.pos.x - cx(b.x)) < 1.5 && Math.abs(e.pos.z - cx(b.z)) < 1.5 && Math.abs(e.pos.y + .9 - cy(b.y)) < 2.2) near = true;
    if (near) continue;
    b.alive = true; growing.push([b, 0]);
  }
  growing = growing.filter(g => { g[1] = Math.min(1, g[1] + dt * 3); if (g[0].alive) place(g[0], g[1]); return g[1] < 1 && g[0].alive; });
}
export function resetWorld() { for (const b of blocks) if (!b.alive) { b.alive = true; place(b); } growing = []; for (const m of craters) m.visible = false; }
export const broken = () => blocks.map((b, i) => b.alive ? -1 : i).filter(i => i >= 0);
export const applyBroken = list => { for (const i of list) { const b = blocks[i]; if (b && b.alive) { b.alive = false; b.t = G.time + REGROW * .7; place(b, 0); } } };

// Distance along a ray to the first block or the ground.
export function rayWorld(o, d, max = 60) {
  const p = o.clone(), s = .2, step = d.clone().multiplyScalar(s);
  for (let t = 0; t < max; t += s) { if (p.y <= 0 || solidAt(p)) return t; p.add(step); }
  return max;
}
const overlaps = (p, r, h) => {
  for (let x = ci(p.x - r); x <= ci(p.x + r); x++) for (let z = ci(p.z - r); z <= ci(p.z + r); z++) for (let y = Math.floor((p.y + .02) / CELL); y <= Math.floor((p.y + h) / CELL); y++) if (solid(x, y, z)) return true;
  return false;
};
// Moves a body and slides it along walls. Returns what it touched.
export function moveBody(p, v, dt, r = .35, h = 1.7) {
  const out = { wall: false, ground: false }, n = Math.max(1, Math.ceil(v.length() * dt / .4)), st = dt / n;
  const stuck = overlaps(p, r, h); if (stuck) { p.y += 4 * dt; }
  for (let i = 0; i < n; i++) {
    for (const a of ['x', 'z']) { const o = p[a]; p[a] = clamp(o + v[a] * st, -HALF + .5, HALF - .5); if (!stuck && overlaps(p, r, h)) { p[a] = o; out.wall = true; } }
    const o = p.y; p.y += v.y * st;
    if (p.y <= 0) { p.y = 0; out.ground = true; v.y = Math.max(0, v.y); }
    else if (!stuck && overlaps(p, r, h)) { p.y = o; if (v.y < 0) { const top = Math.floor((o + .05) / CELL) * CELL; if (o - top < .35 && o - top > -.06) p.y = top; out.ground = true; } v.y = 0; }
  }
  return out;
}

import * as THREE from 'three';
import { V, UP, G, clamp, lerp, damp, rand } from './util.js';
import { CHARS } from './chars.js';
import { spark } from './fx.js';

// Characters are built from simple shapes and posed in code, so the same body
// works for a laptop player (animated) and a headset player (real hands).
const merge = list => {
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]] of list) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...(typeof s === 'number' ? [s, s, s] : s))));
    c.set(color); const a = g.attributes.position; pos.push(...a.array); nor.push(...g.attributes.normal.array); for (let i = 0; i < a.count; i++) col.push(c.r, c.g, c.b);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return o;
};
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), sph = (r, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b), cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n), cone = (r, h, n = 6) => new THREE.ConeGeometry(r, h, n), tor = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 28, arc), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 5, 12), lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 18);
// a limb runs from y=0 to y=1 and is stretched between two joints
const limb = (r1, r2, c, extra = []) => merge([[cyl(r2, r1, 1, 12), c, [0, .5, 0]], [sph(r1, 10, 8), c, [0, 0, 0], [0, 0, 0], [1, .28, 1]], ...extra]);

const DESIGNS = {
  bonkest() {
    const skin = '#f0b98d', hair = '#7df0c2', navy = '#22305c', cuff = '#f3ead9', dark = '#171d38';
    const spikes = []; for (let i = 0; i < 15; i++) { const a = i / 15 * 6.283, up = i % 3; spikes.push([cone(.065, .24 + up * .04), hair, [Math.cos(a) * .12, .27 + up * .035, Math.sin(a) * .11 + .02], [Math.sin(a) * .9, 0, -Math.cos(a) * .9]]); }
    return {
      head: [[sph(.165, 20, 16), skin, [0, .14, 0], [0, 0, 0], [.95, 1.08, 1]], [sph(.172, 16, 10), hair, [0, .19, .025], [0, 0, 0], [1, .92, 1]], ...spikes, [cone(.07, .26), hair, [0, .4, 0]], [cap(.022, .05), '#c98b62', [0, .075, -.158], [0, 0, 1.57]], [sph(.028, 8, 6), skin, [0, .12, -.17]], [box(.36, .035, .3), dark, [0, .165, -.01]], [cyl(.062, .062, .05, 16), dark, [.072, .165, -.155], [1.57, 0, 0]], [cyl(.062, .062, .05, 16), dark, [-.072, .165, -.155], [1.57, 0, 0]]],
      headGlow: [[cyl(.048, .048, .056, 16), '#2f8cff', [-.072, .165, -.158], [1.57, 0, 0]], [cyl(.048, .048, .056, 16), '#ff3048', [.072, .165, -.158], [1.57, 0, 0]], [tor(.2, .014, Math.PI), '#2f8cff', [0, .58, 0], [1.57, 0, 1.57]], [tor(.2, .014, Math.PI), '#ff3048', [0, .58, 0], [1.57, 0, -1.57]]],
      torso: [[lathe([[.001, 0], [.15, .01], [.17, .12], [.2, .3], [.21, .42], [.15, .5], [.001, .52]]), navy, [0, 0, 0], [0, 0, 0], [1, 1, .72]], [cyl(.12, .15, .12, 14), '#2d3f78', [0, .5, .01]], [box(.026, .46, .03), cuff, [0, .25, -.145]], [box(.3, .05, .24), '#e8b93a', [0, .02, 0]], [box(.1, .1, .02), '#2f8cff', [-.1, .36, -.148], [0, 0, .78]], [box(.1, .1, .02), '#ff3048', [.1, .36, -.148], [0, 0, .78]]],
      upper: limb(.075, .068, navy), fore: limb(.068, .06, navy, [[cyl(.072, .07, .16), cuff, [0, .86, 0]]]), hand: merge([[sph(.066, 12, 10), skin, [0, 0, 0], [0, 0, 0], [.9, 1.05, .8]], [cap(.02, .04), skin, [.05, .02, -.02]]]),
      thigh: limb(.1, .085, '#e9e2d3'), shin: limb(.088, .075, '#e9e2d3'), foot: merge([[box(.12, .09, .27), '#ff6a4a', [0, .045, -.05]], [box(.13, .03, .29), '#fff7e8', [0, .012, -.05]]]),
    };
  },
  bessal() {
    const clay = '#b9583a', dk = '#8a3b28', rim = '#d98a5c', cloth = '#3a2f3f';
    const cracks = (y, r) => { const o = []; for (let i = 0; i < 7; i++) { const a = -2.6 + i * .74; o.push([box(.018, .15, .012), '#ffb02e', [Math.sin(a) * r, y + (i % 2) * .09, -Math.cos(a) * r * .86], [0, -a, (i % 2 ? .6 : -.6)]]); } return o; };
    return {
      head: [[lathe([[.001, 0], [.1, 0], [.17, .1], [.18, .2], [.13, .3], [.12, .33], [.16, .36], [.16, .4], [.1, .4], [.09, .34], [.001, .3]]), clay], [tor(.155, .022), rim, [0, .385, 0], [1.57, 0, 0]], [tor(.178, .014), dk, [0, .19, 0], [1.57, 0, 0]], [cone(.04, .16, 5), dk, [-.17, .3, 0], [0, 0, .7]], [cone(.04, .16, 5), dk, [.17, .3, 0], [0, 0, -.7]]],
      headGlow: [[box(.075, .03, .02), '#ffe08a', [-.068, .185, -.168], [0, .35, -.35]], [box(.075, .03, .02), '#ffe08a', [.068, .185, -.168], [0, -.35, .35]], [box(.1, .018, .02), '#ff7a2a', [0, .1, -.158]], [cyl(.09, .09, .02), '#ff8a2e', [0, .365, 0]], [cone(.05, .2, 7), '#ffb02e', [0, .47, 0]], [cone(.03, .14, 6), '#ff6a1f', [.05, .43, .02]], [cone(.03, .13, 6), '#ff6a1f', [-.05, .43, .01]]],
      torso: [[lathe([[.001, -.02], [.12, 0], [.2, .12], [.27, .3], [.25, .42], [.14, .5], [.001, .52]]), clay, [0, 0, 0], [0, 0, 0], [1, 1, .84]], [tor(.235, .026), rim, [0, .19, 0], [1.57, 0, 0], [1, .84, 1]], [tor(.14, .03), rim, [0, .5, 0], [1.57, 0, 0]], [cyl(.16, .19, .12), cloth, [0, .02, 0]]],
      torsoGlow: cracks(.32, .262),
      upper: limb(.085, .07, dk, [[sph(.12, 12, 8), clay, [0, .02, 0]]]), fore: limb(.085, .11, clay, [[cyl(.118, .118, .07), rim, [0, .9, 0]], [cyl(.1, .1, .05), rim, [0, .2, 0]]]), hand: merge([[box(.16, .15, .15), clay], [box(.17, .05, .16), dk, [0, .03, -.005]]]),
      thigh: limb(.11, .1, cloth), shin: limb(.095, .09, dk), foot: merge([[box(.16, .11, .28), clay, [0, .055, -.05]], [box(.17, .03, .29), rim, [0, .015, -.05]]]),
    };
  },
  jackpot() {
    const gold = '#f2b321', red = '#c8322f', green = '#177a5b', cream = '#fff4dc', dark = '#2a2230';
    return {
      head: [[box(.36, .38, .28), red, [0, .19, 0]], [box(.39, .05, .31), gold, [0, .385, 0]], [box(.39, .05, .31), gold, [0, .015, 0]], [box(.31, .15, .02), dark, [0, .23, -.142]], [box(.085, .12, .02), cream, [-.098, .23, -.148]], [box(.085, .12, .02), cream, [0, .23, -.148]], [box(.085, .12, .02), cream, [.098, .23, -.148]], [box(.24, .035, .03), dark, [0, .09, -.142]], [cyl(.015, .015, .2, 8), '#d8d8de', [.215, .25, 0]], [box(.05, .05, .06), dark, [.2, .15, 0]], [cyl(.115, .16, .17), dark, [0, .5, 0]], [cyl(.24, .24, .02, 20), dark, [0, .418, 0]], [cyl(.152, .165, .04), gold, [0, .45, 0]]],
      headGlow: [...[-.098, 0, .098].flatMap(x => [[box(.055, .02, .02), '#ff3b30', [x, .272, -.153]], [box(.02, .075, .02), '#ff3b30', [x + .008, .232, -.153], [0, 0, -.35]]]), [sph(.036, 10, 8), '#ff4a3a', [.215, .37, 0]], [sph(.022, 8, 6), '#ffe08a', [-.13, .345, -.142]], [sph(.022, 8, 6), '#ffe08a', [0, .345, -.142]], [sph(.022, 8, 6), '#ffe08a', [.13, .345, -.142]]],
      torso: [[lathe([[.001, 0], [.18, .01], [.2, .15], [.215, .32], [.2, .44], [.12, .5], [.001, .52]]), gold, [0, 0, 0], [0, 0, 0], [1, 1, .75]], [box(.13, .34, .03), cream, [0, .32, -.148]], [box(.07, .36, .03), green, [-.085, .31, -.155], [0, 0, .2]], [box(.07, .36, .03), green, [.085, .31, -.155], [0, 0, -.2]], [cone(.05, .09, 4), red, [-.045, .47, -.165], [0, 0, -1.57]], [cone(.05, .09, 4), red, [.045, .47, -.165], [0, 0, 1.57]], [sph(.018, 8, 6), dark, [0, .3, -.17]], [sph(.018, 8, 6), dark, [0, .2, -.165]]],
      upper: limb(.082, .07, gold), fore: limb(.07, .066, gold, [[cyl(.076, .076, .1), green, [0, .85, 0]]]), hand: merge([[sph(.07, 12, 10), cream, [0, 0, 0], [0, 0, 0], [.9, 1.05, .85]], [cap(.022, .04), cream, [.05, .02, -.02]]]),
      thigh: limb(.105, .085, dark), shin: limb(.086, .075, dark), foot: merge([[box(.12, .08, .28), '#fff4dc', [0, .04, -.05]], [box(.125, .05, .12), dark, [0, .05, -.14]]]),
    };
  },
  dummy() {
    const sack = '#d8b27a', dk = '#a87b48', wood = '#7d5233', straw = '#f0cf6a';
    const st = (x, y, z, n = 7) => Array.from({ length: n }, (_, i) => [cone(.014, .13, 4), straw, [x + rand(-.05, .05), y, z + rand(-.05, .05)], [rand(-.6, .6) + (y < .2 ? 3.1 : 0), 0, rand(-.6, .6)]]);
    return {
      head: [[sph(.18, 16, 12), sack, [0, .15, 0]], [cyl(.085, .1, .06), dk, [0, 0, 0]], [box(.09, .02, .02), '#3a2a2a', [-.065, .18, -.168], [0, 0, .78]], [box(.09, .02, .02), '#3a2a2a', [-.065, .18, -.168], [0, 0, -.78]], [box(.09, .02, .02), '#3a2a2a', [.065, .18, -.168], [0, 0, .78]], [box(.09, .02, .02), '#3a2a2a', [.065, .18, -.168], [0, 0, -.78]], [box(.13, .016, .02), '#3a2a2a', [0, .085, -.168]], ...st(0, .34, 0, 9)],
      torso: [[lathe([[.001, -.02], [.16, 0], [.21, .15], [.23, .32], [.17, .46], [.08, .5], [.001, .5]]), sack, [0, 0, 0], [0, 0, 0], [1, 1, .8]], [cyl(.15, .15, .02, 24), '#fff4dc', [0, .28, -.178], [1.5, 0, 0]], [cyl(.105, .105, .024, 24), '#d8402f', [0, .28, -.18], [1.5, 0, 0]], [cyl(.055, .055, .028, 24), '#fff4dc', [0, .28, -.182], [1.5, 0, 0]], [cyl(.024, .024, .032, 16), '#d8402f', [0, .28, -.184], [1.5, 0, 0]], [tor(.2, .02), dk, [0, .06, 0], [1.57, 0, 0], [1, .8, 1]]],
      upper: limb(.07, .065, sack), fore: limb(.065, .06, sack, [[cyl(.07, .07, .03), dk, [0, .88, 0]]]), hand: merge([[sph(.05, 8, 6), dk], ...st(0, .06, 0, 5)]),
      thigh: limb(.085, .08, sack), shin: limb(.08, .07, sack, [[cyl(.078, .078, .03), dk, [0, .9, 0]]]), foot: merge([[box(.13, .08, .2), wood, [0, .04, -.02]]]),
    };
  },
};
const cache = {};
const design = id => cache[id] ||= (() => { const d = DESIGNS[id](); for (const k of ['head', 'headGlow', 'torso', 'torsoGlow']) if (d[k]) d[k] = merge(d[k]); return d; })();

const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(20,10,30,.55)'); r.addColorStop(1, 'rgba(20,10,30,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const Y = V(0, 1, 0), t1 = V(), t2 = V();
// two-bone joint solver: where the elbow or knee goes
function bend(a, b, l1, l2, hint, out) {
  t1.copy(b).sub(a); let d = t1.length(); const max = l1 + l2 - .004; if (d > max) { b.copy(a).addScaledVector(t1, max / d); d = max; }
  t1.normalize(); const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d || .01), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  t2.copy(hint).addScaledVector(t1, -hint.dot(t1)).normalize(); return out.copy(a).addScaledVector(t1, x).addScaledVector(t2, h);
}
const span = (m, a, b) => { m.position.copy(a); t1.copy(b).sub(a); const l = t1.length(); m.quaternion.setFromUnitVectors(Y, t1.divideScalar(l || 1)); m.scale.set(1, Math.max(.01, l), 1); };

export const EYE = 1.64;
export class Avatar {
  constructor(id, tag = true) {
    this.id = id; const d = design(id); this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x000000 }); this.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    const mk = (g, m = this.mat) => { const o = new THREE.Mesh(g, m); o.castShadow = !G.vr; this.body.add(o); return o; };
    this.head = mk(d.head); if (d.headGlow) { const h = new THREE.Mesh(d.headGlow, this.glow); this.head.add(h); }
    this.torso = mk(d.torso); if (d.torsoGlow) this.torso.add(new THREE.Mesh(d.torsoGlow, this.glow));
    this.arms = [0, 1].map(() => ({ u: mk(d.upper), f: mk(d.fore), h: mk(d.hand) })); this.legs = [0, 1].map(() => ({ u: mk(d.thigh), f: mk(d.shin), h: mk(d.foot) }));
    this.sh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); this.sh.rotation.x = -Math.PI / 2; this.root.add(this.sh);
    this.hands = [V(-.25, .95, -.1), V(.25, .95, -.1)]; this.want = [V(), V()]; this.feet = [V(-.1, 0, 0), V(.1, 0, 0)]; this.ph = rand(6); this.lean = 0; this.twist = 0; this.fl = 0; this.w = 0;
    if (tag) { const c = this.tc = document.createElement('canvas'); c.width = 256; c.height = 72; this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); this.tag.scale.set(1.3, .366, 1); this.tag.position.y = 2.3; this.root.add(this.tag); }
  }
  label(name, hp, awake) {
    const k = name + Math.ceil(hp) + awake; if (!this.tag || k === this.lk) return; this.lk = k; const g = this.tc.getContext('2d'); g.clearRect(0, 0, 256, 72);
    g.font = '600 26px Rubik,sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = '#1c1a2b'; g.strokeText(name, 128, 30, 244); g.fillStyle = awake ? '#ffd23f' : '#fff'; g.fillText(name, 128, 30, 244);
    g.fillStyle = '#1c1a2b'; g.beginPath(); g.roundRect(28, 44, 200, 20, 6); g.fill(); g.fillStyle = hp > 50 ? '#59d36b' : hp > 25 ? '#ffc52e' : '#ff4a4a'; g.beginPath(); g.roundRect(32, 48, Math.max(0, 192 * hp / 100), 12, 4); g.fill(); this.tag.material.map.needsUpdate = true;
  }
  handWorld(i, out = V()) { return this.body.localToWorld(out.copy(this.hands[i])); }
  // e: anything with pos, yaw, pitch, vel, anim, animT, animD and flags
  update(dt, e) {
    const r = this.root, b = this.body; r.position.copy(e.pos); r.rotation.y = e.yaw; const T = G.time, a = e.anim, k = clamp(e.animT / (e.animD || 1), 0, 1);
    const s = Math.sin(e.yaw), c = Math.cos(e.yaw), lx = e.vel.x * c - e.vel.z * s, lz = e.vel.x * s + e.vel.z * c, sp = Math.hypot(lx, lz), air = !e.ground;
    let lean = clamp(lz * -.028, -.25, .25), twist = 0, spin = 0, crouch = 0, tilt = 0; const W = this.want, H = this.head;
    const br = Math.sin(T * 2.2 + this.ph) * .012; this.ph += Math.min(sp, 14) * dt * 1.55; const sw = Math.sin(this.ph), am = clamp(sp / 6, 0, 1);
    W[0].set(-.29, .8 + br + am * .12, -.08 + sw * .28 * am - am * .06); W[1].set(.29, .8 + br + am * .12, -.08 - sw * .28 * am - am * .06);
    if (air) { W[0].set(-.42, 1.2, -.1); W[1].set(.42, 1.2, -.1); }
    const F = this.feet; for (const i of [0, 1]) { const q = this.ph + i * Math.PI, st = Math.min(.42, sp * .07); F[i].set((i ? .11 : -.11) + lx / (sp || 1) * Math.sin(q) * st, Math.max(0, Math.cos(q)) * .2 * am, lz / (sp || 1) * Math.sin(q) * st); if (air) F[i].set(i ? .13 : -.13, .12 + i * .16, i ? .14 : -.12); }
    const pop = Math.sin(Math.min(1, k * 1.6) * Math.PI);
    if (e.stun > 0) { W[0].set(-.3, .75, -.05); W[1].set(.3, .75, -.05); tilt = Math.sin(T * 3) * .06; lean = -.18; crouch = .08; }
    else if (a === 'p0') { W[1].set(.06, 1.36, -.2 - pop * .5); W[0].set(-.2, 1.25, -.2); twist = pop * .5; } else if (a === 'p1') { W[0].set(-.06, 1.36, -.2 - pop * .5); W[1].set(.2, 1.25, -.2); twist = -pop * .5; }
    else if (a === 'p2') { W[1].set(.35 - pop * .4, 1.2 + pop * .3, -.15 - pop * .4); W[0].set(-.2, 1.25, -.2); twist = pop * .8; } else if (a === 'p3') { F[1].set(.05, .1 + pop * 1.0, -pop * .8); lean = -pop * .3; W[0].set(-.4, 1.2, 0); W[1].set(.4, 1.1, .1); }
    else if (a === 'castL') { W[0].set(-.12, 1.38, -.56); W[1].set(.25, 1.05, -.1); twist = -.35; } else if (a === 'castR') { W[1].set(.12, 1.38, -.56); W[0].set(-.25, 1.05, -.1); twist = .35; }
    else if (a === 'cast2') { W[0].set(-.16, 1.34, -.5); W[1].set(.16, 1.34, -.5); crouch = .06; } else if (a === 'raise') { W[0].set(-.35, 1.85, -.05); W[1].set(.35, 1.85, -.05); lean = -.1; }
    else if (a === 'spin') { spin = k * Math.PI * 2; F[1].set(.45, .95, -.3); W[0].set(-.5, 1.2, 0); W[1].set(.4, 1.1, .2); tilt = .2; crouch = .05; }
    else if (a === 'barrage') { const q = T * 34; W[0].set(-.12 + Math.sin(q * .7) * .1, 1.3 + Math.cos(q * 1.3) * .13, -.28 - Math.max(0, Math.sin(q)) * .36); W[1].set(.12 + Math.sin(q * .6) * .1, 1.3 + Math.sin(q * 1.1) * .13, -.28 - Math.max(0, -Math.sin(q)) * .36); twist = Math.sin(q) * .25; lean = .15; }
    else if (a === 'upper') { const u = clamp((k - .22) / .3, 0, 1); W[1].set(lerp(.27, .08, u), lerp(.8, 1.95, u), lerp(-.12, -.42, u)); W[0].set(-.24, 1.2, -.22); twist = lerp(-.3, .55, u); crouch = (1 - u) * .16; lean = u ? -.12 : .12; } else if (a === 'smash') { const u = k < .4 ? k / .4 : 1 - (k - .4) / .25; W[0].set(-.14, lerp(.7, 1.85, clamp(u, 0, 1)), -.4); W[1].set(.14, lerp(.7, 1.85, clamp(u, 0, 1)), -.4); crouch = k > .55 ? .22 : 0; lean = k > .55 ? .35 : -.15; }
    else if (a === 'stomp') { F[0].set(-.12, k < .45 ? k * 1.8 : 0, -.12); crouch = k > .45 ? .16 : 0; W[0].set(-.5, 1.1, 0); W[1].set(.5, 1.1, 0); } else if (a === 'dive') { lean = .9; W[0].set(-.12, 1.5, -.5); W[1].set(.12, 1.5, -.5); } else if (a === 'counter') { W[1].set(.02, 1.56, -.4); W[0].set(.13, 1.33, -.4); crouch = .08; } else if (a === 'draw') { W[0].set(-.08, 1.42, -.58); W[1].set(.14, 1.44, -.24); twist = -.3; } else if (a === 'charge') { W[0].set(-.05, 1.32 + br * 2, -.38); W[1].set(.05, 1.36 + br * 2, -.38); crouch = .1; } else if (a === 'plow') { lean = .5; W[0].set(-.22, 1.3, -.42); W[1].set(.22, 1.3, -.42); }
    if (e.fp) {                                            // first person: keep the hands where you can see them
      if (!a && !e.block && !(e.stun > 0)) { W[0].set(-.27, 1.41 + br + Math.abs(sw) * .03 * am, -.46 + sw * .07 * am); W[1].set(.27, 1.41 + br + Math.abs(sw) * .03 * am, -.46 - sw * .07 * am); }
      if (a === 'raise') { W[0].set(-.42, 1.7, -.42); W[1].set(.42, 1.7, -.42); } if (a === 'spin') { spin = 0; F[1].set(.12, .15 + pop * 1.15, -.35 - pop * .6); W[0].set(-.32, 1.42, -.4); W[1].set(.34, 1.4, -.4); } if (a === 'upper') { const u = clamp((k - .2) / .3, 0, 1); W[1].set(lerp(.3, .07, u), lerp(1.2, 1.93, u), lerp(-.38, -.56, u)); W[0].set(-.27, 1.41, -.44); } if (a === 'castL') W[1].set(.27, 1.38, -.42); if (a === 'castR') W[0].set(-.27, 1.38, -.42); if (a === 'counter') { W[1].set(.04, 1.56, -.56); W[0].set(.2, 1.4, -.54); } if (a === 'draw') { W[0].set(-.12, 1.5, -.6); W[1].set(.17, 1.5, -.38); } if (a === 'charge') { W[0].set(-.06, 1.47, -.46); W[1].set(.06, 1.5, -.46); } if (['barrage', 'p0', 'p1', 'p2'].includes(a)) { W[0].y += .16; W[1].y += .16; W[0].z -= .06; W[1].z -= .06; } lean = 0; crouch = 0; tilt = 0;
    }
    if (e.held) { W[0].set(-.45, 1.1 + Math.sin(T * 14) * .15, .2); W[1].set(.45, 1.1 - Math.sin(T * 14) * .15, .2); lean = -.35; F[0].set(-.12, .1, .2 + Math.sin(T * 12) * .15); F[1].set(.12, .1, .2 - Math.sin(T * 12) * .15); }
    if (e.block) { W[0].set(.13, 1.42, -.36); W[1].set(-.13, 1.42, -.38); crouch = .1; lean = .08; if (e.fp) { W[0].set(.1, 1.54, -.4); W[1].set(-.1, 1.55, -.44); crouch = lean = 0; } }
    this.fall = lerp(this.fall || 0, e.dead ? 1 : 0, damp(9, dt)); b.rotation.set(this.fall * 1.5, spin, tilt); b.position.set(0, this.fall * .18, 0);
    for (const o of [this.head, this.torso, this.legs[0].u, this.legs[0].f, this.legs[0].h]) o.visible = !e.fp; for (const o of [this.legs[1].u, this.legs[1].f, this.legs[1].h]) o.visible = !e.fp || a === 'p3' || a === 'spin'; if (!e.dead) this.cut = false; for (const A of this.arms) A.u.visible = A.f.visible = A.h.visible = !this.cut && !(e.fp && e.dead);
    if (e.fp) { b.rotation.set(e.pitch, 0, 0); b.position.set(0, EYE - Math.cos(e.pitch) * EYE, -Math.sin(e.pitch) * EYE); }
    this.lean = lerp(this.lean, lean, damp(12, dt)); this.twist = lerp(this.twist, twist, damp(20, dt)); if (e.wobble) { this.w = e.wobble; e.wobble = 0; } this.w *= Math.exp(-dt * 4);
    const wob = Math.sin(T * 18) * this.w, hipY = .9 - crouch, sL = Math.sin(this.lean), cL = Math.cos(this.lean); let hy = hipY + .52 * cL, hz = -.52 * sL, hx = wob * .3;
    let hq = null, X = 0, Zz = 0;
    if (e.pose) { const p = e.pose; hx = p.h.x; hy = Math.max(.5, p.h.y - .19); hz = p.h.z; hq = p.q; X = hx; Zz = hz + .06; W[0].copy(p.l); W[1].copy(p.r); }
    const top = V(hx, hy, hz), hip = e.pose ? V(X, Math.max(.35, hy - .53), Zz) : V(0, hipY, 0);
    span(this.torso, hip, top); this.torso.scale.y = Math.max(.6, top.distanceTo(hip) / .52); this.torso.rotateY(this.twist);
    H.position.copy(top); if (hq) H.quaternion.copy(hq); else H.rotation.set(clamp(e.pitch || 0, -.7, .7) * .7 + this.lean * -.3 + this.w * .4, 0, wob * .5);
    const tw = this.twist, right = V(Math.cos(tw), 0, -Math.sin(tw)); const quick = (a === 'barrage' || e.pose) ? 1 : damp(a?.[0] === 'p' ? 34 : 18, dt);
    for (const i of [0, 1]) {
      const sgn = i ? 1 : -1, A = this.arms[i], S = top.clone().addScaledVector(right, sgn * (this.id === 'bessal' ? .27 : .23)); S.y -= .08; const h = this.hands[i].lerp(W[i], quick);
      const el = bend(S, h, .3, .3, V(sgn * .35, -.6, .8), V()); span(A.u, S, el); span(A.f, el, h); A.h.position.copy(h); A.h.quaternion.copy(A.f.quaternion);
      const lg = this.legs[i], P = V(hip.x + sgn * .1, hip.y, hip.z), f = F[i].clone(); f.x += X; f.z += Zz; const an = f.clone().setY(f.y + .08), kn = bend(P, an, .44, .44, V(sgn * .15, 0, -1), V()); span(lg.u, P, kn); span(lg.f, kn, an); lg.h.position.copy(an).setY(an.y - .08); lg.h.rotation.x = -f.y * .7;
    }
    this.sh.position.y = -e.pos.y + .025 + (e.floor || 0); this.sh.visible = !e.dead; this.sh.scale.setScalar(clamp(1.1 - (e.pos.y - (e.floor || 0)) * .1, .3, 1.1));
    this.fl = Math.max(0, this.fl - dt * 5); const aw = e.awake ? .16 + Math.sin(T * 8) * .06 : 0, cc = this.cc ||= new THREE.Color((CHARS[this.id] || {}).color || '#fff'); this.mat.emissive.copy(cc).multiplyScalar(aw); this.mat.emissive.r += this.fl; this.mat.emissive.g += this.fl * .7; this.mat.emissive.b += this.fl * .6;
    if (e.awake && !e.dead && Math.random() < dt * 40) { const q = rand(6.28); spark(e.pos.clone().add(V(Math.cos(q) * .5, rand(.1, 1.4), Math.sin(q) * .5)), V(0, rand(1, 2.6), 0), Math.random() < .5 ? CHARS[this.id].color : CHARS[this.id].accent, .2, .6); }
  }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); this.glow.dispose(); this.tag?.material.map.dispose(); }
}

import * as THREE from 'three';
import { V, UP, G, clamp, rand, fwd, arr, vec, num, toast, lerp, seeded } from './util.js';
import { CHARS, AWAKE_TIME, CHAMBER, CHARGE, WAR_TIME, WAR_RANGE, MELEE } from './chars.js';
import { net } from './net.js';
import { smash, crater, rayWorld, solidAt } from './world.js';
import { Orb, BLUE, RED, PURPLE, GOLD, LAVA, burst, spark, ring, slash, blast, flash, inward, puff, debris, fxRoot, floatText } from './fx.js';
import { sfx, song, BUILD } from './audio.js';

/* ================= hits, health and awakening ================= */
export const mid = e => e.pos.clone().setY(e.pos.y + 1.05);
export const anim = (e, n, d = .35) => { e.anim = n; e.animT = 0; e.animD = d; };
const others = c => [...G.ents.values()].filter(e => e !== c && !e.dead);
const gain = (e, n) => { if (!e.awake && !e.dead) { const was = e.aw; e.aw = Math.min(100, e.aw + n); if (was < 100 && e.aw >= 100 && e === G.me) { toast('Awakening ready', 2.5); sfx('ready'); } } };

export function boom(p, r, toward) {                       // break the map, for everyone
  const n = smash(p, r, toward); if (n) { net.send({ k: 'b', p: arr(p), r }); sfx(n > 4 ? 'crumble' : 'crack', p); } return n;
}
// h: d damage, k knockback, s stun seconds, y special type, m move id
export function hit(from, to, h) {
  if (from === G.me && h.d) gain(from, h.d * .85);
  if (to.own) applyHit(to, h, from.id); else net.send({ k: 'h', to: to.id, h });
}
export function applyHit(e, h, by) {
  if (!e || e.dead || e.safe > 0 || e.war) return; const src = G.ents.get(by);
  if (e.counter > 0 && src && MELEE.has(h.m)) { e.counter = 0; e.lock = 0; e.safe = Math.max(e.safe, .35); act(e, 'counterhit', src, 0); return; }
  if (e.charge && by !== e.id && (h.d || h.y)) breakCharge(e);
  const special = ['grab', 'stop', 'rel', 'break', 'cut'].includes(h.y);
  if (e.block && !special) { h = { ...h, d: h.d * .2, k: h.k && h.k.map(x => x * .15), s: 0, y: h.y === 'pull' || h.y === 'orb' ? null : h.y }; e.suck = null; e.en = Math.max(0, e.en - 6); sfx('block', e.pos); ring(mid(e), fwd(e.yaw), 0xffffff, .3, 1, .2); }
  if (h.nk && e.hp - h.d < 1) { e.hp = Math.min(e.hp + 9, 14); e.doom = by; h = { ...h, d: 0 }; }      // Slices heals you so the last slash can finish it
  if (h.y === 'cut') { if (e.doom === by) e.hp = 0; e.doom = null; }
  e.hp -= h.d || 0; gain(e, (h.d || 0) * .6); e.hurt = G.time; e.lastBy = by; if (h.s) e.fl = Math.max(e.fl, h.s);
  if (h.y === 'pull' && src) { const to = src.pos.clone().addScaledVector(fwd(src.yaw), 1.7).setY(src.pos.y + .1); e.fling = { v: to.sub(e.pos).divideScalar(.42), t: .42 }; e.fling.v.y += 1.5; e.vel.set(0, 0, 0); }
  else if (h.y === 'orb') e.suck = { by, t: .4 };                      // held by a Pull Max sphere
  else if (h.y === 'grab') e.grab = { by, t: h.s || 3.4, up: h.u || 0 };
  else if (h.y === 'break') { e.brk = G.time + .9; e.auto = e.stick = e.fling = e.path = null; e.lock = 0; }
  else if (h.y === 'stop') { e.stunBy = by; e.stun = Math.max(e.stun, h.s); if (e === G.me) sfx('stop'); }
  else if (h.y === 'steal') e.en = Math.max(0, e.en - 25);
  if (h.y === 'rel') e.grab = null;
  if (h.k) { const k = vec(h.k); if (h.y === 'rel') e.vel.set(0, 0, 0); e.vel.multiplyScalar(.3).add(k); if (k.length() > 5) { e.fl = Math.max(e.fl, .35); e.ground = false; } }
  if (e === G.me && h.d > 1) { G.shake = Math.max(G.shake, Math.min(.6, h.d * .02)); G.haptic?.(Math.min(1, .2 + h.d * .03), 70); }
  if (e.hp <= 0) { e.hp = 0; const m = { k: 'x', id: e.id, by, m: h.m || '' }; net.send(m); died(m); }
}
export function died({ id, by, m }) {
  const e = G.ents.get(id), k = G.ents.get(by); if (!e) return;
  if (m === 'slices') cutArms(e); e.charge = null; e.charging = false; e.doom = null; e.koAt = performance.now(); e.dead = true; e.deadT = 0; e.awake = false; e.grab = e.suck = null; e.stun = 0; if (e.own) e.aw *= .5;
  burst(mid(e), 0xffffff, 26, 7, .35, .6); ring(mid(e), UP, 0xffd23f, .4, 3, .5); sfx('ko', e.pos);
  if (k && k !== e) { if (k === G.me) { k.kills++; if (m === 'pullmax') k.orbKill = true; gain(k, 20); toast('Knocked out ' + e.name, 1.6); } }
  G.feed.push([(k && k !== e ? k.name + ' knocked out ' : 'Down goes ') + e.name, 5]);
}
// Slices ends with both arms popping off, like a toy. They get them back when they respawn.
function cutArms(e) {
  const a = e.avatar; a.cut = true; const L = a.arms.map((A, i) => { const g = new THREE.Group(); for (const m of [A.u, A.f, A.h]) { const q = m.clone(); m.getWorldPosition(q.position); m.getWorldQuaternion(q.quaternion); q.visible = true; g.add(q); } const c = g.children[1].position.clone(); g.children.forEach(q => q.position.sub(c)); g.position.copy(c); fxRoot.add(g); return { g, v: V(i ? 3 : -3, 6, 0).applyAxisAngle(UP, e.yaw).add(V(rand(-1, 1), 0, rand(-1, 1))), w: rand(5, 9) * (i ? -1 : 1) }; });
  slash(mid(e), 0xffffff, 4.5, .35); slash(mid(e), RED, 4.5, .35); sfx('blackspark', e.pos); G.fx.push(timed(2.6, (t, dt, k) => { for (const o of L) { o.v.y -= 18 * dt; o.g.position.addScaledVector(o.v, dt); if (o.g.position.y < .12) { o.g.position.y = .12; o.v.y *= -.35; o.v.x *= .7; o.v.z *= .7; o.w *= .6; } o.g.rotation.z += o.w * dt; o.g.rotation.x += o.w * .6 * dt; o.g.scale.setScalar(1 - Math.max(0, k - .8) * 5 + .001); } }, () => L.forEach(o => o.g.removeFromParent())));
}
export function awaken(e) {
  if (e.awake || e.aw < 100 || !canAct(e)) return false;
  e.block = false;
  e.awake = true; e.awT = AWAKE_TIME; e.cd = [0, 0, 0, 0]; e.hp = Math.min(100, e.hp + 25); e.safe = Math.max(e.safe, 1); return true;
}
// everyone sees this when a player's awakening flag turns on
export function awakenFx(e) { const c = CHARS[e.char]; anim(e, 'raise', 1); sfx('awake', e.pos); G.fx.push(timed(1, (t, dt, k) => { inward(mid(e), Math.random() < .5 ? c.color : c.accent, 2.6, 4); if (k >= .85 && !e.popped) { e.popped = 1; blast(mid(e), c.color, 3.2); ring(e.pos.clone().setY(e.pos.y + .1), UP, c.accent, .5, 7, .7); } }, () => { e.popped = 0; })); G.feed.push([e.name + ': ' + c.awkName + '!', 4]); }

/* ================= targeting ================= */
export function pickTarget(c, o, d, range, ang = .3) {
  let best = null, bs = 1e9; for (const e of others(c)) { const v = mid(e).sub(o), l = v.length(); if (l > range) continue; const a = v.angleTo(d) - Math.atan2(.6, l); if (a > ang) continue; const s = Math.max(0, a) * 12 + l * .12; if (s < bs) { bs = s; best = e; } } return best;
}
export const front = (c, range, half = 1.1) => { const f = fwd(c.yaw); let best = null, bd = range; for (const e of others(c)) { const v = e.pos.clone().sub(c.pos); if (Math.abs(v.y) > 2.2) continue; v.y = 0; const d = v.length(); if (d < bd && (d < .7 || v.angleTo(f) < half)) { bd = d; best = e; } } return best; };
// distance from a point to a body, treated as an upright capsule
export const gap = (p, e) => { const y = clamp(p.y, e.pos.y + .35, e.pos.y + 1.5); return Math.hypot(p.x - e.pos.x, p.y - y, p.z - e.pos.z) - .36; };
function area(c, p, r, dmg, kb, m, o = {}) { for (const e of others(c)) { const d = gap(p, e); if (d > r) continue; const k = mid(e).sub(p).setY(0).normalize().multiplyScalar(kb); k.y = o.up ?? kb * .45; hit(c, e, { d: dmg * (1 - .5 * clamp(d / r, 0, 1)), k: arr(k), s: o.s || .25, m }); } }
function timed(d, up, end) { let t = 0; return { update(dt) { t += dt; const r = up(t, dt, Math.min(1, t / d)); return r !== false && t < d; }, end }; }
const later = (d, f) => { let t = 0; G.fx.push({ update(dt) { t += dt; if (t >= d) { f(); return false; } } }); };
const fx = (...a) => { const f = timed(...a); G.fx.push(f); return f; };
export const canAct = e => !e.dead && !(e.stun > 0) && !e.grab && !(e.brk > G.time) && !e.war;
export const free = e => canAct(e) && !e.lock && !e.block;
const lock = (c, t) => { c.lock = Math.max(c.lock || 0, t); };

/* ================= projectiles ================= */
const metal = new THREE.MeshLambertMaterial({ color: 0xdfe3ec, emissive: 0x3a4150 }), goldM = new THREE.MeshLambertMaterial({ color: 0xffc52e, emissive: 0x7a4b00 });
const coinG = new THREE.CylinderGeometry(1, 1, .22, 16), ballG = new THREE.SphereGeometry(1, 18, 14);
function look(kind, color, r) {
  if (kind === 'orb') { const o = new Orb(color, r); return { at: p => o.at(p), tick: dt => o.tick(dt), end: () => o.dispose(), o }; }
  const g = new THREE.Group(); let m;
  if (kind === 'coin') m = new THREE.Mesh(coinG, goldM); else if (kind === 'ball') m = new THREE.Mesh(ballG, metal);
  if (kind === 'arrow') m = arrowMesh();
  g.add(m); g.scale.setScalar(kind === 'arrow' ? 1.5 : r); fxRoot.add(g); const s = kind === 'arrow' ? 0 : rand(6, 14);
  return { at: (p, v) => { g.position.copy(p); if (kind === 'arrow') g.quaternion.setFromUnitVectors(V(0, 0, -1), v.clone().normalize()); }, tick: dt => { if (s) { m.rotation.x += dt * s; m.rotation.z += dt * s * .7; } }, end: () => { fxRoot.remove(g); } };
}
function shoot(c, auth, o) {
  const p = o.p.clone(), v = o.v.clone(), L = look(o.look, o.color, o.size || o.r), seen = new Map(); let t = 0, bo = o.bounce || 0, carve = 0, done = false; L.at(p, v);
  const finish = () => { done = true; o.onEnd?.(p.clone()); if (o.boomR) { if (auth) boom(p, o.boomR); } };
  const f = {
    p, v, update(dt) {
      t += dt; L.tick(dt); const n = Math.max(1, Math.ceil(v.length() * dt / .45)), st = dt / n;
      for (let i = 0; i < n && !done; i++) {
        v.y -= (o.grav || 0) * st; const prev = p.clone(); p.addScaledVector(v, st); if (o.step?.(p, v, st) === false) { done = true; break; }
        if (auth) for (const e of others(c)) { if (gap(p, e) > o.r) continue; if (G.time - (seen.get(e.id) ?? -1e6) < (o.again || 99)) continue; seen.set(e.id, G.time); const k = v.clone().setY(0).normalize().multiplyScalar(o.kb || 0); k.y = o.up ?? (o.kb || 0) * .3; hit(c, e, { d: o.dmg, k: arr(k), s: .3, m: o.m }); burst(p, o.color, 10, 4, .3, .3); sfx('punch', p); if (!o.pierce) finish(); if (o.bounce && o.again) v.multiplyScalar(-1).add(V(rand(-3, 3), 0, rand(-3, 3))); }
        else if (!o.pierce && !o.again) for (const e of others(c)) if (gap(p, e) < o.r) finish();
        if (done) break;
        const low = p.y < (o.floorR ?? Math.min(o.r, .4)), wall = solidAt(p) || Math.abs(p.x) > 43 || Math.abs(p.z) > 43;
        if (o.carve) { if ((carve -= st) <= 0) { carve = .05; if (auth) boom(p, o.carve); } if (low && v.y < 0) { v.y = 0; p.y = Math.max(p.y, .4); } if (Math.abs(p.x) > 43 || Math.abs(p.z) > 43) done = true; }
        else if (low || wall) {
          if (bo-- > 0) { if (low) { p.y = prev.y + .02; v.y = Math.abs(v.y) * .85 + 1; } else { const a = prev.clone(); a.x = p.x; const bx = solidAt(a) || Math.abs(p.x) > 43; a.copy(prev); a.z = p.z; const bz = solidAt(a) || Math.abs(p.z) > 43; if (auth) boom(p, o.chip || .5); if (bx || !bz) v.x *= -1; if (bz || !bx) v.z *= -1; p.copy(prev); } o.onBounce?.(p); }
          else finish();
        }
      }
      if (!done) { L.at(p, v); o.trail?.(p, dt); if (t > o.life) finish(); } return !done;
    }, end: () => L.end(),
  }; G.fx.push(f); return f;
}

/* ================= the moves =================
   Each runs on every player's screen. auth is true only for the player who
   used it: that screen decides what got hit and what broke.
   p: o origin, d direction, t target, s random seed, h hand (0 left, 1 right) */
const orbAt = (c, i, col, r, d = .3) => { const o = new Orb(col, .02); fx(d, (t, dt, k) => { o.tick(dt); o.set(undefined, r * Math.min(1, k * 1.6)).at(handPos(c, i)); }, () => o.dispose()); };
export const handPos = (c, i) => c === G.me && G.vrHand ? G.vrHand(i) : c.avatar.handWorld(i);

export const MOVES = {
  /* ---- The Bonkest ---- */
  pull(c, p, auth) {
    anim(c, 'castL', .5); sfx('pull', c.pos); if (!p.vr) orbAt(c, 0, BLUE, .17); const t = p.t, end = t ? null : p.o.clone().addScaledVector(p.d, Math.min(14, rayWorld(p.o, p.d, 14)));
    fx(.42, () => { const a = t ? mid(t) : end, b = handPos(c, 0); for (let i = 0; i < 4; i++) { const k = Math.random(), q = a.clone().lerp(b, k), s = k * 20 + G.time * 18; q.x += Math.cos(s) * .28; q.y += Math.sin(s) * .28; spark(q, b.clone().sub(a).multiplyScalar(1.6), BLUE, .26, .3); } });
    ring(t ? mid(t) : end, p.d, BLUE, 1.6, .2, .35); if (auth) { if (t) hit(c, t, { d: 8, y: 'pull', s: .5, m: 'pull' }); else boom(end, 1.4, c.pos.clone().setY(1.2)); }
  },
  push(c, p, auth) {
    anim(c, 'castR', .45); sfx('push', c.pos); const at = c.pos.clone(), R = 5.5, m = new THREE.Mesh(domeG, domeM.clone()), got = new Set(); m.position.copy(at); m.material.uniforms.c.value.set(RED); fxRoot.add(m);
    flash(mid(c), RED, 90); ring(at.clone().setY(at.y + .12), UP, RED, .6, R * 1.15, .45); ring(at.clone().setY(at.y + .16), UP, 0xffffff, .3, R, .35); G.shake = Math.max(G.shake, .2); if (auth) boom(at.clone().setY(at.y + 1.2), 2.6);
    fx(.55, (t, dt, k) => {
      const r = R * (1 - (1 - Math.min(1, t / .22)) ** 3) + .01; m.scale.setScalar(r); m.material.uniforms.t.value = t * 3; m.material.uniforms.a.value = Math.min(1, (1 - k) * 1.8);
      for (let i = 0; i < 4; i++) { const a = rand(6.28); spark(at.clone().add(V(Math.cos(a) * r, rand(.2, 1.6), Math.sin(a) * r)), V(Math.cos(a) * 9, rand(2), Math.sin(a) * 9), RED, .4, .3); }
      if (auth) for (const e of others(c)) if (!got.has(e.id) && gap(at.clone().setY(at.y + 1), e) < r) { got.add(e.id); const v = e.pos.clone().sub(at).setY(0); if (v.length() < .1) v.copy(fwd(c.yaw)); v.normalize().multiplyScalar(25); v.y = 6.5; hit(c, e, { d: 12, k: arr(v), s: .5, m: 'push' }); burst(mid(e), RED, 14, 6, .35, .35); sfx('thud', e.pos); }
    }, () => { m.removeFromParent(); m.material.dispose(); });
  },
  uppercut(c, p, auth) {
    anim(c, 'upper', .55); sfx('whoosh', c.pos); const f = fwd(c.yaw); if (auth) { c.fling = { v: f.clone().multiplyScalar(13), t: .14 }; lock(c, .45); }
    later(.17, () => {
      if (c.dead || c.stun > 0 || c.grab) return; const t = auth && (p.t && !p.t.dead && c.pos.distanceTo(p.t.pos) < 2.8 ? p.t : front(c, 2.6, 1.3)), q = c.pos.clone().addScaledVector(f, 1.1);
      for (let i = 0; i < 26; i++) { const k = i / 26; spark(q.clone().add(V(Math.sin(k * 9) * .35, .3 + k * 2.6, Math.cos(k * 9) * .35)), V(rand(-1, 1), rand(4, 9), rand(-1, 1)), k < .5 ? BLUE : RED, .45, .45); } ring(q.clone().setY(c.pos.y + 1.7), UP, 0xffffff, .2, 1.7, .3); puff(q.clone().setY(c.pos.y + .2), 6, 0xcbb7a4, .8);
      if (!auth) return; boom(q.clone().setY(c.pos.y + 2.9), .9); if (t) { hit(c, t, { d: 17, k: [f.x * 3, 14, f.z * 3], s: .75, m: 'uppercut' }); sfx('thud', t.pos); ring(mid(t), UP, 0xfff1c4, .2, 1.8, .25); G.shake = Math.max(G.shake, .25); }
      if (!(G.vr && c === G.me)) { c.vel.y = 8.5; c.ground = false; }          // rise with them (not in a headset, it would make you dizzy)
    });
  },
  barrage(c, p, auth) {
    anim(c, 'spin', .38); sfx('whoosh', c.pos); let n = 0, on = false, t0 = p.t; if (!(G.vr && c === G.me)) ring(mid(c), UP, 0xffffff, .4, 2.2, .3); if (auth) lock(c, 3.4);
    if (auth && t0) c.stick = { id: t0.id, t: 3.4 };
    fx(3.4, (t, dt) => {
      if (c.dead || c.stun > 0 || c.grab || c.brk > G.time) return false;
      if (t > .3 && !on) { on = true; anim(c, 'barrage', 3.1); if (auth) for (const e of others(c)) if (gap(mid(c), e) < 2.4) { hit(c, e, { d: 9, s: .6, m: 'barrage' }); sfx('thud', e.pos); burst(mid(e), 0xffffff, 14, 6, .35, .3); } }
      if (on && t - .35 > n * .1) { n++; const f = fwd(c.yaw), q = c.pos.clone().addScaledVector(f, rand(.7, 1.5)).add(V(rand(-.4, .4), rand(.8, 1.6), rand(-.4, .4))); ring(q, f, n % 2 ? 0xfff1c4 : 0xffffff, .1, .55, .16); sfx('punch', q, .6); if (auth) { const e = front(c, 2.7, 1.2); if (e) hit(c, e, { d: 1.1, s: .35, m: 'barrage' }); if (n % 4 === 0) boom(c.pos.clone().addScaledVector(f, 1.3).setY(c.pos.y + 1), .5); } }
    }, () => { if (c.anim === 'barrage') anim(c, 'p2', .3); if (auth) { c.lock = 0; c.stick = null; } });
  },
  pullmax(c, p, auth) {
    anim(c, 'raise', .7); sfx('pull', c.pos); if (auth) c.orbKill = false; const o = new Orb(BLUE, .3), D = 7; const inside = new Set(); let a0 = c.yaw, dm = 0, wh = 0, stay = null, st = 0;
    const f = {
      o, linger: false, by: c.id, update(dt) {
        st += dt; o.tick(dt); if (this.gone) return false;
        if (this.linger) { o.set(undefined, 1.7 + Math.sin(G.time * 10) * .12).at(stay); inward(stay, BLUE, 5, 3); return st < 3.05; }
        const k = clamp(st / 1.6, 0, 1), r = lerp(1.2, 5.2, k), a = a0 + st * 3.6; o.set(undefined, lerp(.3, 1.7, k)).at(V(c.pos.x - Math.sin(a) * r, c.pos.y + 1.5 + Math.sin(st * 2) * .4, c.pos.z - Math.cos(a) * r)); inward(o.pos, BLUE, 3.4, 3); spark(o.pos.clone(), V(0, .3, 0), BLUE, 1.5, .35);
        if ((wh -= dt) < 0) { wh = .9; sfx('orbit', o.pos); }
        if (auth && (dm += dt) > .12) {
          dm = 0; boom(o.pos, o.r * .95);
          // anyone near gets dragged in and carried; once inside they take damage until it ends
          for (const e of others(c)) { const g = gap(o.pos, e); if (g < o.r + .6) inside.add(e.id); const caught = inside.has(e.id) && g < o.r + 3; if (g < 9) hit(c, e, { d: caught ? 2.8 : 0, y: 'orb', s: .3, m: 'pullmax' }); }
        }
        if (c.dead) return false;
        if (st >= D) { if (auth && c.orbKill) { this.hold(o.pos.clone()); net.send({ k: 'lg', p: arr(o.pos) }); toast('The sphere is frozen. Hit it with Push Max!', 3); return true; } return false; }
      }, hold(q) { this.linger = true; stay = q; st = 0; sfx('ready', q); ring(q, UP, BLUE, .5, 5, .6); }, end() { burst(o.pos, BLUE, 24, 5, .4, .5); o.dispose(); G.orbs.delete(f); },
    }; G.orbs.add(f); G.fx.push(f);
  },
  pushmax(c, p, auth) {
    anim(c, 'castR', .35); sfx('push', c.pos); flash(p.o, RED, 60); ring(p.o, p.d, RED, .1, 1, .2); let d = p.d.clone();
    if (auth) for (const f of G.orbs) if (f.linger) { const v = f.o.pos.clone().sub(p.o); if (v.angleTo(d) < .35) d = v.normalize(); }
    shoot(c, auth, { p: p.o, v: d.multiplyScalar(72), look: 'orb', color: RED, r: .45, size: .26, dmg: 20, kb: 30, up: 8, life: .85, boomR: 2.4, m: 'pushmax', trail: q => { for (let i = 0; i < 3; i++) spark(q, V(rand(-1, 1), rand(-1, 1), rand(-1, 1)), RED, .4, .3); }, step(q) { if (auth) for (const f of G.orbs) if (f.linger && f.o.pos.distanceTo(q) < f.o.r + .5) { const at = f.o.pos.clone(); f.gone = true; sing(c, at, true); net.send({ k: 'sg', p: arr(at) }); return false; } }, onEnd: q => { blast(q, RED, 2.4); sfx('boom', q, .8); } });
  },
  purple(c, p, auth) {
    anim(c, 'cast2', .8); sfx('pull', c.pos); if (auth) lock(c, .6); const go = d => { const o = p.vr ? p.o : c.pos.clone().add(V(0, 1.35, 0)).addScaledVector(d, 2.3); blast(o, PURPLE, 1.6); sfx('bigboom', o, .8); let k = 0; shoot(c, auth, { p: o, v: d.clone().multiplyScalar(27), look: 'orb', color: PURPLE, r: 1.5, size: 1.35, dmg: 46, kb: 20, up: 8, pierce: true, carve: 2.2, life: 2.3, m: 'purple', trail(q) { if (++k % 4 === 0) ring(q, d, PURPLE, 1.2, 2.8, .35); inward(q, PURPLE, 3, 3); spark(q, V(rand(-2, 2), rand(-2, 2), rand(-2, 2)), PURPLE, 1.6, .4); G.shake = Math.max(G.shake, .12); }, onEnd: q => { blast(q, PURPLE, 5); sfx('boom', q); if (auth) boom(q, 4); } }); };
    if (p.vr) return go(p.d);
    const a = new Orb(BLUE, .2), b = new Orb(RED, .2); fx(.55, (t, dt, k) => { const f = fwd(c.yaw), r = V(-f.z, 0, f.x), q = c.pos.clone().add(V(0, 1.4, 0)).addScaledVector(f, .9), w = (1 - k) * .9; a.at(q.clone().addScaledVector(r, w)); b.at(q.clone().addScaledVector(r, -w)); a.set(undefined, .18 + k * .2); b.set(undefined, .18 + k * .2); a.tick(dt); b.tick(dt); inward(q, k > .7 ? PURPLE : k % .1 < .05 ? BLUE : RED, 1.5, 2); }, () => { a.dispose(); b.dispose(); if (!c.dead) go(auth && c.aimNow ? c.aimNow() : p.d); });
  },
  stop(c, p, auth) {
    const got = new Set(); let chk = 0; dome(c, auth, { R: 11, D: 5, color: 0x8ce6ff, inside(at, R, T, dt) { if (auth && T > .2 && (chk -= dt) < 0) { chk = .15; for (const e of others(c)) if (!got.has(e.id) && e.pos.distanceTo(at) < R) { got.add(e.id); hit(c, e, { d: 4, y: 'stop', s: 5 - T, m: 'stop' }); } } } });
  },

  /* ---- The Bessal ---- */
devil(c, p, auth) {                                      // p.s 1 = used in the air
    const f = p.d.clone().setY(0).normalize();
    if (p.s % 2) {
      anim(c, 'dive', .7); sfx('whoosh', c.pos); if (auth) { c.fling = null; c.vel.set(f.x * 9, -27, f.z * 9); lock(c, .6); } let done = false;
      fx(.8, t => { for (let i = 0; i < 2; i++) spark(mid(c), V(rand(-1, 1), rand(2, 5), rand(-1, 1)), RED, .5, .3); if (t < .06 || !c.ground) return; done = true; return false; }, () => {
        if (!done || c.dead) return; const q = c.pos.clone().addScaledVector(f, .6); crater(q, 3); puff(q, 10, 0xcbb7a4, 2); ring(q.clone().setY(q.y + .1), UP, RED, .4, 4.4, .4); burst(q, RED, 34, 8, .3, .5, -12); sfx('boom', q); G.shake = Math.max(G.shake, .35); anim(c, 'smash', .3); if (auth) { c.lock = 0; boom(q.clone().setY(q.y + .5), 2); area(c, q, 3.8, 20, 13, 'devil', { up: 8, s: .5 }); }
      }); return;
    }
    anim(c, 'p1', .3); sfx('whoosh', c.pos); if (auth) { c.fling = { v: f.clone().multiplyScalar(18), t: .3 }; lock(c, .45); } let done = false;
    fx(.36, () => {
      spark(handPos(c, 0), V(rand(-1, 1), rand(-1, 1), rand(-1, 1)), RED, .3, .25); if (!auth || done) return; const e = front(c, 2.1, 1.3); if (!e) { if (solidAt(mid(c).addScaledVector(f, .8))) { done = true; boom(mid(c).addScaledVector(f, 1), 1.3); } return; }
      done = true; c.fling = null; c.vel.set(0, 0, 0); lock(c, .95); c.stick = { id: e.id, t: .75 };
      const blow = (n, d, h) => { if (broke(c) || e.dead || e.pos.distanceTo(c.pos) > 3.6) return; anim(c, n, .2); const q = mid(e).lerp(mid(c), .15).setY(c.pos.y + 1.25); sfx(n === 'p3' ? 'thud' : 'punch', q); ring(q, f, n === 'p3' ? RED : 0xffffff, .1, n === 'p3' ? .9 : .5, .18); burst(q, RED, n === 'p3' ? 26 : 10, 6, .3, .3); net.send({ k: 'fx', n: 'pu', p: arr(q) }); hit(c, e, { d, s: .5, m: 'devil', ...h }); };
      blow('p1', 5); later(.16, () => blow('p0', 4)); later(.3, () => blow('p1', 4)); later(.44, () => blow('p2', 4)); later(.66, () => { const g = fwd(c.yaw); blow('p3', 9, { k: [g.x * 21, 5, g.z * 21] }); c.lock = 0; });
    });
  },
  double(c, p, auth) {                                     // punch one: if it lands you have WINDOW seconds to punch again
    anim(c, 'p1', .32); sfx('whoosh', c.pos); const f = p.d.clone().setY(0).normalize(); if (auth) { c.fling = { v: f.clone().multiplyScalar(17), t: .26 }; lock(c, .4); c.dbl = null; } let done = false;
    fx(.4, () => {
      spark(handPos(c, 0), V(rand(-1, 1), rand(-1, 1), rand(-1, 1)), LAVA, .3, .25); if (!auth || done || broke(c)) return; const e = front(c, 2.1, 1.3);
      if (e) { done = true; c.fling = null; c.vel.set(0, 0, 0); c.lock = 0; hit(c, e, { d: 9, s: .7, m: 'double' }); const q = mid(e).lerp(mid(c), .25).setY(c.pos.y + 1.35); sfx('punch', q); ring(q, f, 0xffffff, .1, 1, .2); burst(q, LAVA, 14, 5, .3, .3); net.send({ k: 'fx', n: 'pu', p: arr(q) }); openWindow(c, e, 0); }
      else if (solidAt(mid(c).addScaledVector(f, .8))) { done = true; boom(mid(c).addScaledVector(f, 1), 1.3); }
    });
  },
  sparkpunch(c, p, auth) {                                   // black and red sparks. p.s: hand + 2 * how many came before
    const i = p.s % 2, n = p.s >> 1, t = p.t; anim(c, i ? 'p0' : 'p1', .4); sfx('swing', c.pos); if (auth) { lock(c, .24); if (t && t.pos.distanceTo(c.pos) > 1.6) c.fling = { v: t.pos.clone().sub(c.pos).setY(0).normalize().multiplyScalar(15), t: .1 }; }
    boltFx(() => handPos(c, i), .5, .6);
    later(.1, () => {
      const q = t ? mid(t).lerp(mid(c), .12).setY(c.pos.y + 1.25) : handPos(c, i), f = fwd(c.yaw); sfx('blackspark', q); flash(q, RED, 130); boltFx(() => q, .45, 1.15); burst(q, RED, 40, 8, .2, .5); ring(q, f, RED, .15, 1.1, .28); debris(q, f.clone().multiplyScalar(6), INKY, .04, 26); G.shake = Math.max(G.shake, c === G.me || t === G.me ? .55 : .2);
      if (!auth || !t || t.dead || broke(c)) return; G.pulse?.(0, 1, 160); G.pulse?.(1, 1, 160);
      if (behind(c, t)) { hit(c, t, { d: n ? 14 : 21, s: .8, m: 'sparkpunch' }); if (n < 3) { openWindow(c, t, n + 1); if (c === G.me) toast('Back hit! ' + (3 - n) + ' more', .6); } }      // on the back: they stay put and you can go again, up to three more times
      else { const k = f.clone().multiplyScalar(18); k.y = 6; hit(c, t, { d: n ? 14 : 21, k: arr(k), s: .6, m: 'sparkpunch' }); }
    });
  },
  bgrab(c, p, auth) { anim(c, 'cast2', .4); sfx('swing', c.pos); if (auth && p.t) hit(c, p.t, { d: 2, y: 'grab', s: 3.4, u: .5, m: 'bslam' }); },   // hand tracking: hold them until you slam
  bslam(c, p, auth) {                                        // slam, then an automatic second slam. p.s 1 = already holding them
    const t = p.t, lift = p.s % 2 ? .06 : .4, down = last => { if (broke(c)) return; const q = c.pos.clone().addScaledVector(fwd(c.yaw), 1.4); crater(q, last ? 2.8 : 2); puff(q, 10, 0xcbb7a4, 2); ring(q.clone().setY(q.y + .1), UP, RED, .4, last ? 4 : 2.8, .4); burst(q, RED, 30, 8, .3, .5, -14); sfx('boom', q); G.shake = Math.max(G.shake, last ? .45 : .3); if (auth) { boom(q.clone().setY(q.y + .4), last ? 2 : 1.4); if (t && !t.dead) hit(c, t, last ? { d: 14, y: 'rel', k: [0, 9, 0], s: .7, m: 'bslam' } : { d: 10, y: 'grab', s: .8, u: .01, m: 'bslam' }); } };
    anim(c, 'smash', lift + .3); if (auth) { lock(c, lift + .75); if (t && !(p.s % 2)) hit(c, t, { d: 2, y: 'grab', s: 1.4, u: 1.6, m: 'bslam' }); }
    later(lift, () => down(false)); later(lift + .16, () => { anim(c, 'smash', .62); if (auth && t && !t.dead && !broke(c)) hit(c, t, { d: 0, y: 'grab', s: 1, u: 1.6, m: 'bslam' }); }); later(lift + .56, () => { down(true); if (auth) c.lock = 0; });
  },
  counter(c, p, auth) { anim(c, 'counter', 1.2); sfx('block', c.pos); if (auth) { c.counter = 1.2; lock(c, 1.2); } let n = 0; fx(1.2, (t, dt) => { if (c.anim !== 'counter') return false; if ((n -= dt) < 0) { n = .2; ring(mid(c), fwd(c.yaw), 0xffd23f, .9, .45, .25); } }); },
  counterhit(c, p, auth) {
    const t = p.t; c.anim = ''; if (!t) return; const f = t.pos.clone().sub(c.pos).setY(0).normalize(), q = mid(t).lerp(mid(c), .3); anim(c, 'p3', .4); sfx('ting', q); sfx('thud', q); flash(q, GOLD, 120); ring(q, f, GOLD, .2, 2, .35); ring(q, f, 0xffffff, .1, 1.1, .2); burst(q, GOLD, 40, 8, .3, .45); G.shake = Math.max(G.shake, .4);
    if (auth) hit(c, t, { d: 18, y: 'break', k: [f.x * 19, 6, f.z * 19], s: .9, m: 'counter' });
  },
  slices(c, p, auth) {                                       // one second of slashes. Nobody dies until the last one
    anim(c, 'castR', 1); sfx('slash', c.pos); const t = p.t, N = 12; let n = 0; if (auth) lock(c, 1);
    const one = i => { if (!t || broke(c)) return; const q = mid(t), o = handPos(c, 1); for (const k of [.35, .7]) slash(o.clone().lerp(q, k), RED, 1.3, .12); slash(q.clone().add(V(rand(-.3, .3), rand(-.5, .5), rand(-.3, .3))), i % 2 ? 0xffffff : RED, rand(2, 3.4), .2); sfx('slash', q, .8); burst(q, RED, 5, 5, .2, .25); if (auth && !t.dead) hit(c, t, i === N ? { d: 5, y: 'cut', s: .3, m: 'slices' } : { d: 3.4, nk: 1, s: .3, m: 'slices' }); };
    fx(1.02, T => { while (n < N && T >= (n + 1) / N) one(++n); });
  },
  flamearrow(c, p, auth) {
    anim(c, 'castL', .35); sfx('flame', c.pos); flash(p.o, LAVA, 60); let k = 0;
    shoot(c, auth, { p: p.o, v: p.d.clone().multiplyScalar(58), look: 'arrow', color: LAVA, r: .55, size: 1, dmg: 8, grav: 1.5, life: 1.5, m: 'flamearrow', trail: q => { for (let i = 0; i < 3; i++) spark(q, V(rand(-1.5, 1.5), rand(-1, 2), rand(-1.5, 1.5)), i ? LAVA : GOLD, .55, .4); if (++k % 5 === 0) ring(q, p.d, LAVA, .2, .8, .2); }, onEnd: q => pillar(c, q, auth) });
  },
  rushdown(c, p, auth) {
    const f = p.d.clone().setY(0).normalize(); anim(c, 'plow', .5); sfx('whoosh', c.pos); let t = null, r = 0; if (auth) { c.fling = { v: f.clone().multiplyScalar(23), t: .42 }; lock(c, .5); }
    fx(.46, () => { spark(mid(c), f.clone().multiplyScalar(-4), RED, .6, .35); if (!auth || t || broke(c)) return; const e = front(c, 2.3, 1.2); if (e) { t = e; c.fling = null; act(c, 'rushhit', e, 0); } }, () => { if (auth && !t) { c.vel.multiplyScalar(.1); c.lock = 0; } });
  },
  rushhit(c, p, auth) {                                      // it connected: carry, kick up, jump after them, slam down
    const t = p.t; if (!t) return; let n = 0, over = false; anim(c, 'plow', 1); sfx('thud', c.pos); if (auth) { hit(c, t, { d: 5, y: 'grab', s: 1.3, m: 'rushdown' }); c.auto = { t: .95, sp: 15.5 }; lock(c, 2); }
    fx(.95, (T, dt) => { if (broke(c) || t.dead) { over = true; return false; } if ((n -= dt) < 0) { n = .08; const g = fwd(c.yaw), q = mid(c).addScaledVector(g, 1.6); puff(q.clone().setY(c.pos.y + .2), 2, 0xcbb7a4, .6); ring(q, g, RED, .3, .8, .15); if (auth) boom(q, 1.3); } }, () => {
      if (auth) c.auto = null; if (over) { if (auth) { c.lock = 0; if (!t.dead) hit(c, t, { d: 0, y: 'rel', m: 'rushdown' }); } return; } const g = fwd(c.yaw); anim(c, 'p3', .35); sfx('thud', c.pos); ring(mid(t), UP, 0xffffff, .2, 1.8, .3); burst(mid(t), RED, 24, 7, .3, .4); if (auth) c.track = { id: t.id, t: .75 }; if (auth) hit(c, t, { d: 8, y: 'rel', k: [g.x * 2, 15.5, g.z * 2], s: 1.5, m: 'rushdown' });
      later(.4, () => { if (broke(c) || t.dead) { if (auth) c.lock = 0; return; } anim(c, 'raise', .3); sfx('whoosh', c.pos); burst(c.pos, 0xffffff, 14, 5, .3, .3); if (auth) c.path = { a: c.pos.clone(), b: t.pos.clone().addScaledVector(g, -1.1).setY(t.pos.y + .5), t: 0, d: .2, h: 0 }; });
      later(.64, () => { if (broke(c) || t.dead) { if (auth) c.lock = 0; return; } anim(c, 'smash', .4); const q = mid(t); sfx('blackspark', q); ring(q, UP, RED, .2, 2.2, .3); burst(q, RED, 30, 8, .3, .4); if (auth) hit(c, t, { d: 17, k: [g.x * 4, -36, g.z * 4], s: .8, m: 'rushdown' }); });
      later(.86, () => { if (auth) c.lock = 0; if (c.dead) return; const q = t.pos.clone(); q.y = Math.max(0, q.y); blast(q.clone().setY(q.y + .3), RED, 3.4); crater(q, 4); puff(q, 12, 0xcbb7a4, 3); sfx('bigboom', q, .8); G.shake = Math.max(G.shake, .5); if (auth) boom(q.clone().setY(q.y + .5), 3); });
    });
  },
  chamber(c, p, auth) {
    let n = 0, w = 0, br = 0; dome(c, auth, { R: 11, D: 7, color: 0xff2238, inside(at, R, T, dt) {
      if ((n -= dt) < 0) { n = .07; const a = rand(6.28), r = Math.sqrt(rand()) * R * .9; slash(at.clone().add(V(Math.cos(a) * r, rand(.4, 5), Math.sin(a) * r)), Math.random() < .3 ? 0xffffff : RED, rand(2, 5)); }
      if (auth && (br -= dt) < 0) { br = .3; const a = rand(6.28), r = Math.sqrt(rand()) * R; boom(at.clone().add(V(Math.cos(a) * r, rand(1, 6), Math.sin(a) * r)), 1.2); }
      if (T > .4 && (w -= dt) < 0) { w = 1; sfx('slash', at); ring(at.clone().setY(at.y + .15), UP, RED, 1, R, .35); for (const e of others(c)) if (e.pos.distanceTo(at) < R) { for (let i = 0; i < 4; i++) slash(mid(e).add(V(rand(-.4, .4), rand(-.6, .6), rand(-.4, .4))), i % 2 ? RED : 0xffffff, rand(2, 3.6), .28); if (auth) hit(c, e, { d: 10, s: .2, m: 'chamber' }); } }
    } });
  },

  /* ---- Jackpot Man ---- */
  coins(c, p, auth) { anim(c, 'castL', .55); for (let i = 0; i < 5; i++) later(i * .08, () => { if (c.dead) return; const d = auth && c.aimNow && !p.vr ? c.aimNow() : p.d; sfx('coin', c.pos); shoot(c, auth, { p: handPos(c, 0), v: d.clone().multiplyScalar(48), look: 'coin', color: GOLD, r: .32, size: .17, dmg: 4.4, kb: 3, life: 1, boomR: .5, m: 'coins', trail: q => spark(q, V(), GOLD, .2, .2), onEnd: q => burst(q, GOLD, 7, 4, .2, .3, -9) }); }); },
  pinball(c, p, auth) { anim(c, 'castR', .35); sfx('ting', c.pos); shoot(c, auth, { p: p.o, v: p.d.clone().multiplyScalar(27), look: 'ball', color: 0xdfe3ec, r: .4, size: .34, dmg: 13, kb: 10, up: 4, bounce: 7, again: .4, pierce: true, grav: 9, life: 3.6, chip: .9, m: 'pinball', trail: q => spark(q, V(), 0xbfd4ff, .3, .25), onBounce: q => { sfx('ting', q); ring(q, UP, GOLD, .2, 1.1, .2); }, onEnd: q => burst(q, 0xdfe3ec, 14, 5, .25, .4) }); },
  cashgrab(c, p, auth) { anim(c, 'castR', .4); const t = p.t; if (!t) return; sfx('win', c.pos, .7); for (let i = 0; i < 26; i++) { const a = mid(t).add(V(rand(-.4, .4), rand(-.5, .5), rand(-.4, .4))); spark(a, mid(c).sub(a).multiplyScalar(rand(1.4, 2.4)).add(V(0, rand(1, 3), 0)), GOLD, .3, .5); } if (auth) { const k = fwd(c.yaw).multiplyScalar(11); k.y = 4; hit(c, t, { d: 12, y: 'steal', k: arr(k), s: .4, m: 'cashgrab' }); c.hp = Math.min(100, c.hp + 10); c.en = Math.min(100, c.en + 25); toast('Stole 10 health and 25 energy', 1.6); } },
  reels(c, p, auth) { anim(c, 'raise', .9); sfx('reel', c.pos); const r = Math.floor(seeded(p.s)() * 5), N = [['HEAL', 0x59d36b], ['SPEED', 0x7fd4ff], ['BOOM', LAVA], ['ENERGY', GOLD], ['LUCKY', PURPLE]]; let k = 0; fx(.85, (t, dt) => { if ((k -= dt) < 0) { k = .12; floatText(mid(c).setY(c.pos.y + 2.5), ['HEAL', 'SPEED', 'BOOM', 'ENERGY', 'LUCKY'][Math.floor(rand(5))], '#cfd6e6', .13); } }, () => { if (c.dead) return; const q = mid(c); sfx('win', c.pos); floatText(q.clone().setY(c.pos.y + 2.5), N[r][0], '#ffd23f', 1.4); burst(q, N[r][1], 50, 6, .4, .7); ring(q, UP, N[r][1], .4, 3, .5); if (r === 2) { blast(q, LAVA, 5); sfx('boom', q); if (auth) { boom(q, 3); area(c, q, 6, 22, 20, 'reels'); } } if (auth) { if (r === 0) c.hp = Math.min(100, c.hp + 30); if (r === 1) c.fast = 7; if (r === 3) c.en = 100; if (r === 4) gain(c, 40); } }); },
  coinstorm(c, p, auth) { anim(c, 'cast2', 2.5); let n = 0; if (auth) c.slow = 2.5; fx(2.5, (t, dt) => { if (c.dead || c.stun > 0) return false; if ((n -= dt) < 0) { n = .055; const d = (auth && c.aimNow ? c.aimNow() : c.aimSeen || p.d).clone().add(V(rand(-.06, .06), rand(-.04, .05), rand(-.06, .06))).normalize(); sfx('coin', c.pos, .7); const o = handPos(c, Math.random() < .5 ? 0 : 1); shoot(c, auth, { p: o, v: d.multiplyScalar(52), look: 'coin', color: GOLD, r: .4, size: .19, dmg: 2, kb: 3.5, up: .5, life: .8, boomR: .7, m: 'coinstorm', onEnd: q => burst(q, GOLD, 5, 4, .2, .25, -9) }); } }); },
  megaball(c, p, auth) { anim(c, 'cast2', .5); sfx('push', c.pos); shoot(c, auth, { p: p.o.clone().addScaledVector(p.d, 2), v: p.d.clone().multiplyScalar(23), look: 'ball', color: 0xdfe3ec, r: 1.25, size: 1.15, floorR: 1.1, dmg: 17, kb: 18, up: 7, bounce: 4, again: .5, pierce: true, grav: 10, life: 3, chip: 2, boomR: 4.2, m: 'megaball', trail: q => spark(q, V(rand(-1, 1), 0, rand(-1, 1)), 0xbfd4ff, 1.2, .3), onBounce: q => { sfx('thud', q); ring(q, UP, GOLD, .8, 3, .3); G.shake = Math.max(G.shake, .15); }, onEnd: q => { blast(q, GOLD, 5); sfx('boom', q); if (auth) area(c, q, 5.5, 22, 18, 'megaball'); } }); },
  goldrush(c, p, auth) { anim(c, 'plow', 2.4); sfx('win', c.pos); if (auth) { c.auto = { t: 2.4, sp: 17 }; lock(c, 2.4); } const seen = new Map(); let n = 0; fx(2.4, (t, dt) => { if (c.dead || c.stun > 0 || c.grab || c.brk > G.time) return false; const f = fwd(c.yaw), q = mid(c).addScaledVector(f, 1); for (let i = 0; i < 3; i++) spark(mid(c).add(V(rand(-.4, .4), rand(-.8, .6), rand(-.4, .4))), f.clone().multiplyScalar(-3), GOLD, .5, .4); if ((n -= dt) < 0) { n = .1; ring(q, f, GOLD, .5, 1.8, .25); if (auth) { boom(q, 1.35); for (const e of others(c)) if (gap(q, e) < 1.5 && G.time - (seen.get(e.id) ?? -9) > .6) { seen.set(e.id, G.time); const k = f.clone().multiplyScalar(18); k.y = 9; hit(c, e, { d: 15, k: arr(k), s: .5, m: 'goldrush' }); sfx('thud', e.pos); burst(mid(e), GOLD, 26, 7, .4, .5, -8); } } } }, () => { if (auth) { c.auto = null; c.lock = 0; } }); },
  lucky777(c, p, auth) { anim(c, 'raise', 1.2); sfx('reel', c.pos); const at = p.o.clone().addScaledVector(p.d, rayWorld(p.o, p.d, 32)); if (p.t) at.copy(p.t.pos); at.x = clamp(at.x, -40, 40); at.z = clamp(at.z, -40, 40); at.y = 0; const g = slotMachine(); fxRoot.add(g); g.rotation.y = c.yaw; fx(1.25, (t, dt, k) => { g.position.copy(at).setY(30 * (1 - k * k)); g.rotation.z = (1 - k) * .4; if (Math.random() < .3) ring(at.clone().setY(.1), UP, GOLD, 7, 6.4, .2); }, () => { blast(at.clone().setY(1), GOLD, 7); crater(at, 6.5); sfx('bigboom', at); sfx('win', at); G.shake = Math.max(G.shake, .7); if (auth) { boom(at.clone().setY(1), 5.5); area(c, at, 7, 44, 20, 'lucky777'); } for (let i = 0; i < 80; i++) spark(at.clone().setY(2), V(rand(-8, 8), rand(5, 15), rand(-8, 8)), GOLD, .5, 1.4, -18); fx(1.6, (t, dt, k) => { g.scale.setScalar(1 - Math.max(0, k - .7) / .3 + .001); }, () => g.removeFromParent()); }); },
};

const domeG = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
const domeM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, a: { value: 1 }, c: { value: new THREE.Color(.55, .9, 1) } }, vertexShader: 'varying vec3 p,n,v;void main(){p=position;vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-m.xyz);gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec3 p,n,v;uniform vec3 c;uniform float t,a;void main(){float f=1.-abs(dot(normalize(n),normalize(v)));float g=smoothstep(.9,1.,sin(p.y*40.-t*5.))+smoothstep(.96,1.,sin(atan(p.x,p.z)*24.+t));vec3 k=mix(c*vec3(.06,.06,.16),c,pow(f,2.5)+g*.4);gl_FragColor=vec4(k,a*(.5+f*.45));}' });
let slotG; function slotMachine() { if (!slotG) { slotG = new THREE.Group(); const L = c => new THREE.MeshLambertMaterial({ color: c }), B = (x, y, z, c, px, py, pz, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m || L(c)); q.position.set(px, py, pz); slotG.add(q); }; B(4, 6, 2.6, 0xc8322f, 0, 3, 0); B(4.4, .5, 3, 0xf2b321, 0, 6.1, 0); B(4.4, .5, 3, 0xf2b321, 0, .25, 0); B(3.4, 1.8, .2, 0x2a2230, 0, 4, 1.3); for (const x of [-1.05, 0, 1.05]) { B(.95, 1.5, .2, 0xfff4dc, x, 4, 1.36); B(.6, .2, .2, 0, x, 4.45, 1.42, new THREE.MeshBasicMaterial({ color: 0xff3b30 })); B(.2, .9, .2, 0, x + .1, 3.95, 1.42, new THREE.MeshBasicMaterial({ color: 0xff3b30 })); } B(2.4, .5, .6, 0xf2b321, 0, 1.6, 1.4); B(.2, 2, .2, 0xd8d8de, 2.3, 4, 0); } return slotG.clone(); }

// The frozen blue sphere turns purple, the song builds, and it blows on the drop.
G.orbs = new Set();
export function sing(c, at, auth) {
  song(); const o = new Orb(BLUE, 1.7).at(at), A = new THREE.Color(BLUE), B = new THREE.Color(PURPLE), C = new THREE.Color(); blast(at, PURPLE, 2.5); const beat = BUILD / 16; let n = 0; G.feed.push(['Run.', 5]);
  fx(BUILD, (t, dt, k) => { C.copy(A).lerp(B, Math.min(1, t * 1.2)); o.set(C, lerp(1.7, 3.1, k * k) + Math.abs(Math.sin(t / beat * Math.PI)) * .22 * (1 + k)).at(at.clone().add(V(rand(-.1, .1) * k, rand(-.1, .1) * k, rand(-.1, .1) * k))); o.tick(dt * (1 + k * 4)); inward(at, Math.random() < .7 ? PURPLE : 0xffffff, 5 + k * 6, 2 + Math.floor(k * 6)); if (t > n * beat) { n++; ring(at, UP, PURPLE, 1.5, 4 + k * 7, .4); flash(at, PURPLE, 40 + k * 120); G.shake = Math.max(G.shake, .06 + k * .16); } },
    () => { o.dispose(); if (G.mode !== 'game') return; for (let i = 0; i < 4; i++) later(i * .09, () => blast(at, i % 2 ? 0xffffff : PURPLE, 13 - i * 2, true)); sfx('bigboom', at, 1.4); G.shake = 1; crater(at.clone().setY(0), 13); if (auth) { boom(at, 15.5); area(c, at, 16, 90, 30, 'purplesong', { up: 14 }); } fx(.8, () => { for (let i = 0; i < 6; i++) spark(at.clone().setY(rand(0, 26)), V(rand(-2, 2), rand(8, 20), rand(-2, 2)), PURPLE, 2.6, .5); }); });
}

/* ---------- helpers for The Bessal ---------- */
const broke = c => c.dead || c.stun > 0 || !!c.grab || c.brk > G.time;                              // something interrupted you
const behind = (c, t) => { const v = c.pos.clone().sub(t.pos).setY(0).normalize(); return v.dot(fwd(t.yaw)) < -.3; };
const act = (c, id, t, s) => { const d = fwd(c.yaw), o = mid(c); net.send({ k: 'c', m: id, o: arr(o), d: arr(d), t: t?.id, s }); MOVES[id](c, { o, d, t, s }, true); };   // run a follow-up move on every screen
function openWindow(c, e, n) { c.dbl = { id: e.id, from: G.time, to: G.time + WINDOW, n }; if (c === G.me) { sfx('ready', c.pos, .8); G.pulse?.(0, .6, 80); G.pulse?.(1, .6, 80); } }
export const slam = (c, t) => act(c, 'bslam', t, 1), letGoOf = (c, t) => hit(c, t, { d: 0, y: 'rel', m: 'bslam' });
export function arrowMesh() { const g = new THREE.Group(), M = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .95 }), sh = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .9, 8), M(0xffe08a)), hd = new THREE.Mesh(new THREE.ConeGeometry(.07, .24, 6), M(0xff7a1f)); sh.rotation.x = hd.rotation.x = -Math.PI / 2; hd.position.z = -.55; g.add(sh, hd); for (const a of [0, 1, 2]) { const f = new THREE.Mesh(new THREE.ConeGeometry(.022, .16, 4), M(0xff4a1a)); f.rotation.x = Math.PI / 2; f.position.set(Math.cos(a * 2.1) * .04, Math.sin(a * 2.1) * .04, .42); g.add(f); } return g; }
export class HeldArrow { constructor() { this.g = arrowMesh(); this.g.scale.setScalar(.75); fxRoot.add(this.g); } at(p, d) { this.g.position.copy(p).addScaledVector(d, .3); this.g.quaternion.setFromUnitVectors(V(0, 0, -1), d); for (let i = 0; i < 2; i++) spark(p.clone().addScaledVector(d, rand(.1, .8)), V(rand(-.3, .3), rand(.3, 1.2), rand(-.3, .3)), i ? LAVA : GOLD, .07, .3); } dispose() { this.g.removeFromParent(); this.g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); } }
const fireM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, a: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float t,a;float h(vec2 q){return fract(sin(dot(q,vec2(12.9,78.2)))*43758.5);}float n(vec2 q){vec2 i=floor(q),f=fract(q);i.x=mod(i.x,12.);vec2 j=vec2(mod(i.x+1.,12.),i.y);f=f*f*(3.-2.*f);return mix(mix(h(i),h(j),f.x),mix(h(i+vec2(0,1)),h(j+vec2(0,1)),f.x),f.y);}void main(){float s=n(vec2(u.x*12.,u.y*7.-t*9.))*.6+n(vec2(u.x*12.,u.y*16.-t*15.))*.4;float f=smoothstep(u.y*.75,u.y*.75+.35,s);vec3 c=mix(vec3(.75,.06,.02),vec3(1.,.42,.05),f);c=mix(c,vec3(1.,.8,.25),smoothstep(.8,1.05,s*(1.35-u.y)));gl_FragColor=vec4(c,a*f*.9);}' });
function pillar(c, q, auth) {                                // where a Flame Arrow lands
  const R = 3.6, HT = 19, at = V(q.x, 0, q.z), mk = r => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r * .8, r, HT, 28, 1, true), fireM.clone()); m.position.copy(at).setY(HT / 2); fxRoot.add(m); return m; }, A = [mk(R), mk(R * .6)]; let d = 0;
  blast(at.clone().setY(1), LAVA, 5); crater(at, 4.6); sfx('bigboom', at); sfx('flame', at); G.shake = Math.max(G.shake, .6); if (auth) { boom(q, 2.4); for (const y of [1, 4, 7, 10, 13]) boom(at.clone().setY(y), 2.6); }
  const burn = dmg => { for (const e of others(c)) if (Math.hypot(e.pos.x - at.x, e.pos.z - at.z) < R + .4 && e.pos.y < HT) hit(c, e, { d: dmg, k: [0, dmg > 9 ? 9 : 3, 0], s: .25, m: 'flamearrow' }); }; if (auth) burn(22);
  fx(1.9, (t, dt, k) => { const g = Math.min(1, t / .16), a = Math.min(1, (1 - k) * 3); A.forEach((m, i) => { m.scale.set(g * (1 - k * .25), g, g * (1 - k * .25)); m.position.y = HT / 2 * g; m.rotation.y += dt * (i ? -2 : 1.4); m.material.uniforms.t.value = t + i * 3; m.material.uniforms.a.value = a; }); for (let i = 0; i < 6; i++) { const b = rand(6.28), r = rand(R); spark(at.clone().add(V(Math.cos(b) * r, rand(0, 6), Math.sin(b) * r)), V(0, rand(8, 18), 0), i % 3 ? LAVA : GOLD, .8, .6); } flash(at.clone().setY(3), LAVA, 90 * a); if (auth && (d += dt) > .3) { d = 0; burn(4); } }, () => A.forEach(m => { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); }));
}

/* ---------- chambers ---------- */
G.domes = new Set();
function dome(c, auth, o) {
  anim(c, 'cast2', .8); sfx('stop', c.pos); const at = c.pos.clone(), m = new THREE.Mesh(domeG, domeM.clone()); m.material.uniforms.c.value.set(o.color); m.position.copy(at); fxRoot.add(m); ring(at.clone().setY(at.y + .1), UP, o.color, .5, o.R * 1.05, .5); const f = { by: c.id, at, kill: false }; G.domes.add(f);
  fx(o.D, (t, dt) => { if (f.kill) return false; m.scale.setScalar(o.R * (1 - (1 - Math.min(1, t / .35)) ** 3) + .01); m.material.uniforms.t.value = t; m.material.uniforms.a.value = Math.min(1, (o.D - t) * 3); o.inside(at, o.R, t, dt); }, () => { G.domes.delete(f); m.removeFromParent(); m.material.dispose(); });
}
const hue = e => e.char === 'bessal' ? 0xff2238 : 0x8ce6ff;
// Charging: everyone sees it. The player charging counts it down in tickChamber.
export function chargeFx(c) {
  c.charging = true; let n = 0, seen = 0; sfx('charge', c.pos);
  fx(CHARGE + .6, (t, dt) => { if (t > .4 && !c.charging) return false; if (c.dead) return false; const k = Math.min(1, t / CHARGE); c.anim = 'charge'; c.animT = 0; c.animD = 1; inward(mid(c), hue(c), 2.6, 3); if ((n -= dt) < 0) { n = .3 - k * .16; ring(c.pos.clone().setY(c.pos.y + .1), UP, hue(c), 4 - k * 2, .4, .4); G.shake = Math.max(G.shake, c === G.me ? .05 + k * .08 : 0); } }, () => { if (c.anim === 'charge') c.anim = ''; });
}
function startCharge(c, i) { c.charge = { i, id: moveOf(c, i).id, t: CHARGE }; lock(c, CHARGE + .3); net.send({ k: 'cg' }); chargeFx(c); }
export function breakCharge(c) { if (!c.charge) return; c.cd[c.charge.i] = 5; c.charge = null; c.charging = false; c.lock = 0; toast('Your chamber was broken!', 1.8); sfx('no'); burst(mid(c), hue(c), 30, 7, .3, .5); }
function openChamber(c, i, id) { c.charge = null; c.charging = false; c.lock = 0; const m = CHARS[c.char].awk[i]; c.cd[i] = m.cd; const o = mid(c), d = fwd(c.yaw); net.send({ k: 'c', m: id, o: arr(o), d: arr(d), s: 0 }); MOVES[id](c, { o, d, s: 0 }, true); }
export function tickChamber(c, dt) {
  if (c.charge && (c.charge.t -= dt) <= 0) {
    // anyone else charging or holding a chamber open nearby? Then it is a war.
    const near = e => e !== c && !e.isDummy && !e.dead && (e.charging && e.pos.distanceTo(c.pos) < WAR_RANGE || [...G.domes].some(f => f.by === e.id && f.at.distanceTo(c.pos) < WAR_RANGE)), foes = [...G.ents.values()].filter(near).map(e => e.id);
    if (foes.length) { const ids = [c.id, ...foes]; net.send({ k: 'war', ids, j: c.id }); startWar(ids, c.id); } else openChamber(c, c.charge.i, c.charge.id);
  }
  const w = c.war; if (!w) return; w.t -= dt; c.lock = Math.max(c.lock, .1); c.safe = Math.max(c.safe, .2);
  if (w.t <= 0 && !w.sent) { w.sent = true; net.send({ k: 'wc', n: w.n }); c.warN = w.n; c.warF = true; }
  if (w.j === c.id && w.t < -.5 && !w.done) { w.done = true; let win = c.id, best = -1; for (const id of [...w.ids].sort()) { const e = G.ents.get(id); if (e && (e.warN || 0) > best) { best = e.warN || 0; win = id; } } net.send({ k: 'wr', id: win, ids: w.ids }); endWar(win, w.ids); }
  if (c.war && w.t < -3) { c.war = null; c.lock = 0; }         // the player deciding it left
}
export const mash = () => { const w = G.me?.war; if (!w || w.t <= 0 || w.t > WAR_TIME - .1) return; w.n++; G.me.warN = w.n; sfx('mash', null, .7); G.pulse?.(1, .5, 30); };
export function startWar(ids, j) {
  const c = G.me; for (const f of G.domes) if (ids.includes(f.by)) f.kill = true; if (ids.includes(c.stunBy)) c.stun = 0; if (G.dummy?.own && ids.includes(G.dummy.stunBy)) G.dummy.stun = 0;
  for (const id of ids) { const e = G.ents.get(id); if (e) { e.warN = 0; e.charging = false; } }
  if (ids.includes(c.id)) { if (c.war && c.war.j <= j) return; const old = c.war; c.war = { ids, j, t: WAR_TIME, n: old?.n || 0, slot: c.charge?.i ?? old?.slot ?? 3, id: c.charge?.id ?? old?.id ?? CHARS[c.char].awk[3].id }; c.charge = null; c.grab = c.fling = c.auto = null; if (old) return; }
  G.feed.push(['CHAMBER WAR!', 5]); sfx('awake', c.pos); warFx(ids);
}
export function endWar(win, ids) {
  G.warOver = true; const c = G.me, e = G.ents.get(win); G.feed.push([(e?.name || 'Someone') + ' won the chamber war', 4]); const w = c.war; if (!w || !ids.includes(c.id)) return; c.war = null; c.lock = 0;
  if (win === c.id) { toast('You won the war!', 2); openChamber(c, w.slot, w.id); } else { c.cd[w.slot] = 8; c.brk = G.time + .5; toast('You lost the war', 2); sfx('no'); }
}
function warFx(ids) {                                        // each player's chamber pushes against the others
  const L = ids.map(id => G.ents.get(id)).filter(Boolean).map(e => { const m = new THREE.Mesh(domeG, domeM.clone()); m.material.uniforms.c.value.set(hue(e)); fxRoot.add(m); return { e, m, r: 1 }; }), C = V(); L.forEach(l => C.add(l.e.pos)); C.divideScalar(L.length || 1).setY(1.6); let n = 0; G.warOver = false; boltFx(() => C.clone().add(V(rand(-1, 1), rand(-1, 2), rand(-1, 1))), WAR_TIME, 3.4);
  fx(WAR_TIME + 1.2, (t, dt) => { if (G.warOver) return false; const sum = L.reduce((a, l) => a + (l.e.warN || 0) + 3, 0); for (const l of L) { const want = 2 + 10 * ((l.e.warN || 0) + 3) / sum; l.r = lerp(l.r, want, 1 - Math.exp(-6 * dt)); l.m.position.copy(l.e.pos); l.m.scale.setScalar(l.r * (1 + Math.sin(t * 22) * .02)); l.m.material.uniforms.t.value = t * 3; l.e.anim = 'cast2'; l.e.animT = 0; l.e.animD = 1; } if ((n -= dt) < 0) { n = .25; ring(C, UP, 0xffffff, .3, 4, .3); flash(C, 0xffffff, 60); sfx('crack', C); G.shake = Math.max(G.shake, .12); } }, () => L.forEach(l => { l.m.removeFromParent(); l.m.material.dispose(); if (l.e.anim === 'cast2') l.e.anim = ''; }));
}

/* ---------- black and red lightning ---------- */
const INKY = new THREE.Color(0x0a0306);
const boltK = new THREE.MeshBasicMaterial({ color: 0x050104, side: THREE.DoubleSide, transparent: true, depthWrite: false }), boltR = new THREE.MeshBasicMaterial({ color: 0xf20d26, side: THREE.DoubleSide, transparent: true, opacity: .9, depthWrite: false });
// jagged bolts bursting out of a point, redrawn many times a second so they crackle
function boltFx(where, life, len) {
  const N = 15, S = 6, thin = new Float32Array(N * S * 36), wide = new Float32Array(N * S * 36), mk = (a, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); const o = new THREE.Mesh(g, m); o.frustumCulled = false; fxRoot.add(o); return o; }, R = mk(wide, boltR), K = mk(thin, boltK); R.renderOrder = 5; K.renderOrder = 6; let n = 0;
  const A = V(), B = V(), D = V(), U = V(), W = V(), quad = (arr, o, w) => { let j = o; for (const X of [U, W]) { const p = [A.clone().addScaledVector(X, w), A.clone().addScaledVector(X, -w), B.clone().addScaledVector(X, w * .7), B.clone().addScaledVector(X, -w * .7)]; for (const i of [0, 1, 2, 2, 1, 3]) { arr[j++] = p[i].x; arr[j++] = p[i].y; arr[j++] = p[i].z; } } };
  fx(life, (t, dt, k) => {
    if ((n -= dt) > 0) return; n = .045; const at = where(), fade = 1 - k * .7;
    for (let b = 0; b < N; b++) {
      A.copy(at); D.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); const L = len * rand(.45, 1) * fade / S;
      for (let s = 0; s < S; s++) { B.copy(A).addScaledVector(D, L).add(V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(L * .75)); U.copy(B).sub(A).cross(V(.3, 1, .2)).normalize(); W.copy(B).sub(A).cross(U).normalize(); const w = .017 * Math.min(1, len) * (1 - s / S * .8) * fade, o = (b * S + s) * 36; quad(thin, o, w); quad(wide, o, w * 2.3); A.copy(B); }
    }
    K.geometry.attributes.position.needsUpdate = R.geometry.attributes.position.needsUpdate = true; for (let i = 0; i < 3; i++) spark(at, V(rand(-5, 5), rand(-3, 6), rand(-5, 5)), RED, .16, .35, -9);
  }, () => { for (const o of [K, R]) { o.removeFromParent(); o.geometry.dispose(); } });
}

/* ================= using a move ================= */
const WINDOW = .5;                                           // seconds to land Double Punch's second hit
export const again = c => !!c.dbl && G.time < c.dbl.to && canAct(c);
export function secondPunch(c, hand = 1) {
  if (!again(c)) return false; const { id, n } = c.dbl, t = G.ents.get(id); c.dbl = null; if (!t || t.dead || t.pos.distanceTo(c.pos) > 3.6) return false; act(c, 'sparkpunch', t, hand + 2 * n); return true;
}
export function reason(c, i) {
  const m = moveOf(c, i); if (!canAct(c)) return 'stuck'; if (c.lock > 0 || c.block) return 'busy'; if (c.cd[i] > 0) return 'cooling'; if (!c.awake && c.en < m.cost) return 'energy'; return '';
}
export const moveOf = (c, i) => CHARS[c.char][c.awake ? 'awk' : 'base'][i];
export function refuse(c, i) { const why = reason(c, i), m = moveOf(c, i); if (!why) return false; if (why === 'energy') toast('Not enough energy', 1); if (why === 'cooling') toast(m.name + ' is recharging', .9); if (why !== 'busy') sfx('no'); return true; }
const GRABS = { bslam: 3.4, cashgrab: 3.6 };
// aim: {o, d}, opt.vr: hands or controllers, opt.near: a target already chosen by hand
export function cast(c, i, aim, opt = {}) {
  const m = moveOf(c, i); if (m.id === 'double' && secondPunch(c, opt.hand ?? 1)) return true; if (refuse(c, i)) return false;
  if (opt.vr || G.vr) { const a = pickTarget(c, aim.o, aim.d, 36, G.handsOn ? .2 : .07); if (a && ![...G.orbs].some(f => f.linger && f.o.pos.clone().sub(aim.o).angleTo(aim.d) < .3)) aim = { o: aim.o, d: mid(a).sub(aim.o).normalize() }; }   // aim help in the headset
  let t = null; if (GRABS[m.id]) { t = opt.near || front(c, GRABS[m.id]); if (!t) { toast('Get closer to grab someone', 1.2); sfx('no'); c.cd[i] = .6; anim(c, 'castR', .3); return false; } }
  else if (m.id === 'pull') t = pickTarget(c, aim.o, aim.d, 28, opt.vr ? .3 : .16); else if (m.id === 'barrage') t = front(c, 5, 1.2); else if (m.id === 'uppercut') t = front(c, 3.8, 1.2); else if (m.id === 'lucky777') t = pickTarget(c, aim.o, aim.d, 32, opt.vr ? .2 : .07);
  else if (m.id === 'slices') { t = front(c, 9, .8); if (!t) { toast('Nobody is close enough', 1); sfx('no'); return false; } }
  if (CHAMBER.has(m.id)) { startCharge(c, i); return true; }
  if (!c.awake) c.en -= m.cost; c.cd[i] = m.cd; const s = m.id === 'devil' ? (c.ground || c.pos.y < .3 ? 0 : 1) : m.id === 'bslam' ? 0 : Math.floor(rand(1e9)), id = m.id === 'bslam' && opt.hold ? 'bgrab' : m.id;
  net.send({ k: 'c', m: id, o: arr(aim.o), d: [aim.d.x, aim.d.y, aim.d.z].map(v => +v.toFixed(3)), t: t?.id, s, v: opt.vr ? 1 : 0 });
  MOVES[id](c, { o: aim.o.clone(), d: aim.d.clone(), t, s, vr: !!opt.vr }, true); return true;
}
export function remoteCast(c, e) {
  if (!Object.hasOwn(MOVES, e.m)) return; const d = vec(e.d); if (d.lengthSq() < .01) return; MOVES[e.m](c, { o: vec(e.o), d: d.normalize(), t: G.ents.get(e.t), s: num(e.s, 1, 0, 1e9), vr: !!e.v }, false);
}

/* ================= basic punches ================= */
export function punch(c) {
  if (secondPunch(c)) return; if (!free(c) || c.pcd > 0) return; c.combo = G.time - (c.lastP || 0) < .9 ? (c.combo + 1) % 4 : 0; c.lastP = G.time; const n = c.combo, last = n === 3; c.pcd = last ? .55 : .24; anim(c, 'p' + n, last ? .36 : .24); sfx('swing', c.pos); const f = fwd(c.yaw), t = front(c, 2.5, 1.1);
  later(.07, () => { if (t && !t.dead) { const k = f.clone().multiplyScalar(last ? 14 : 1.5); k.y = last ? 5 : 0; hit(c, t, { d: last ? 7 : 3.5, k: arr(k), s: last ? .5 : .4, m: 'punch' }); const q = mid(t).lerp(mid(c), .25).setY(c.pos.y + 1.35); ring(q, f, 0xffffff, .1, last ? 1.3 : .7, .18); burst(q, 0xfff1c4, last ? 18 : 8, 5, .28, .25); sfx(last ? 'thud' : 'punch', q); net.send({ k: 'fx', n: 'pu', p: arr(q) }); } else boom(c.pos.clone().addScaledVector(f, 1.2).setY(c.pos.y + 1.1), last ? .8 : .35); });
}
export function vrPunch(c, p, v, hand) {
  if (again(c) && G.time > c.dbl.from + .1 && secondPunch(c, hand)) { c.hcd[hand] = .4; return; }
  if (!canAct(c) || c.lock > 0 || c.hcd[hand] > 0) return; const sp = v.length();
  for (const e of others(c)) if (gap(p, e) < .16) { c.hcd[hand] = .28; const k = v.clone().normalize().multiplyScalar(sp * 2.1); k.y = Math.max(1, k.y); hit(c, e, { d: clamp(2 + sp * 1.3, 3, 11), k: arr(k), s: .4, m: 'punch' }); ring(p, v, 0xffffff, .05, .5 + sp * .1, .18); burst(p, 0xfff1c4, 10, 4, .2, .25); sfx(sp > 4 ? 'thud' : 'punch', p); G.pulse?.(hand, .8, 60); net.send({ k: 'fx', n: 'pu', p: arr(p) }); return; }
  if (sp > 2.6 && solidAt(p)) { c.hcd[hand] = .3; boom(p, .5); G.pulse?.(hand, .6, 50); }
}

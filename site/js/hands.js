import { V, G, clamp, toast } from './util.js';
import { Orb, BLUE, RED, PURPLE, burst, inward } from './fx.js';
import { CHARS } from './chars.js';
import { cast, awaken, moveOf, reason, gap, vrPunch, canAct } from './moves.js';
import { sfx } from './audio.js';

/* Hand signs. Quest reports 25 joints for each hand; everything below is
   measured from those. L = 0, R = 1. All positions are in metres. */
const F = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
export function read(J, side) {          // J(name) -> world position of a joint
  const w = J('wrist'), tips = F.map(f => J(f + '-tip')), prox = F.map(f => J(f + '-phalanx-proximal')), th = J('thumb-tip');
  const st = F.map((f, i) => { const a = prox[i], b = J(f + '-phalanx-intermediate'), c = J(f + '-phalanx-distal'), d = tips[i]; return a.distanceTo(d) / (a.distanceTo(b) + b.distanceTo(c) + c.distanceTo(d) || 1); }); // 1 = straight
  const n = prox[0].clone().sub(w).cross(prox[3].clone().sub(w)).normalize().multiplyScalar(side ? 1 : -1); // out of the palm
  const palm = prox[1].clone().lerp(w, .4), curled = st.filter(s => s < .74).length;
  const ti = th.distanceTo(tips[0]), tm = th.distanceTo(tips[1]), tr = th.distanceTo(tips[2]), tp = th.distanceTo(tips[3]);
  return {
    w, palm, n, knuckle: prox[1], dir: prox[1].clone().sub(w).normalize(), pointDir: tips[0].clone().sub(prox[0]).normalize(), side: prox[0].clone().sub(prox[3]).normalize(),
    fist: curled >= 3 && st[0] < .78, open: st.every(s => s > .84) && ti > .045, ok: ti < .028 && st[1] > .78 && st[2] > .76 && tm > .035,
    two: st[0] > .86 && st[1] > .86 && st[2] < .76 && st[3] < .8, ring: tr < .027 && tr < tp && tm > .028 && ti > .035 && st[0] > .7 && st[1] > .65,
    tip: tips[0], thumb: Math.min(...[prox[0], prox[1], J('index-finger-phalanx-intermediate'), J('middle-finger-phalanx-intermediate')].map(p => th.distanceTo(p))),   // small = thumb is down
    snap: tm < .027 && ti > .032 && st[0] > .7 && st[2] > .66, point: st[0] > .86 && st[1] < .76 && st[2] < .76 && st[3] < .8, pinch: ti < .02,
  };
}

const TURN = 1;            // how far to turn your hand for Pull Max, in radians (1 is about 57 degrees)
const H = [0, 1].map(() => ({ s: 0, t: 0, hold: 0, orb: null, ref: 0, aim: null, was: null, last: V(), v: V(), snapT: 0, ringT: 0, run: 0, up: 0, gun: 0, dir: null }));
let both = { awake: 0, palms: 0, spin: 0, spinQ: null, purple: 0, purpleS: 0 };
const drop = h => { h.s = 0; h.t = 0; h.up = h.gun = 0; h.dir = null; if (h.orb) { h.orb.dispose(); h.orb = null; } };
export function resetHands() { H.forEach(drop); both = { awake: 0, palms: 0, spin: 0, spinQ: null, purple: 0, purpleS: 0 }; }
export const orbState = () => (H[0].orb ? 1 : 0) | (H[1].orb ? 2 : 0) | (both.purple ? 4 : 0);
// progress for the HUD: which slot is being signed and how far along (0..1)
export const progress = i => { const me = G.me; if (!me) return 0; const s = j => H[j].s / 4; if (i === 0) return both.purple ? 0 : s(0); if (i === 1) return both.purple ? 0 : s(1); if (i === 2) return me.awake ? (both.purple ? .6 + both.purpleS * .2 : Math.min(s(0), s(1))) : clamp(Math.max(H[0].ringT, H[1].ringT) / .16, 0, 1); return me.awake ? clamp(both.palms / .5, 0, 1) : clamp(Math.max(H[0].snapT, H[1].snapT) / .16, 0, 1); };
const colors = c => c === 'bonkest' ? [BLUE, RED] : [CHARS[c].color, CHARS[c].accent];

// hands: [left,right] from read(), or null when not tracked. head: {p,f} position and forward.
export function gestures(dt, hands, head) {
  const me = G.me, [l, r] = hands; if (!me) return {}; const out = { block: false, move: null, jump: false };
  const flat = head.f.clone().setY(0).normalize(), rightV = V(-flat.z, 0, flat.x), bonk = me.char === 'bonkest', C = colors(me.char);
  hands.forEach((h, i) => { const q = H[i]; if (!h) { q.v.set(0, 0, 0); q.fresh = true; return; } const now = h.palm.clone().sub(head.base); if (!q.fresh) q.v.lerp(now.clone().sub(q.last).divideScalar(Math.max(dt, .005)), .6); q.fresh = false; q.last.copy(now); });

  // block: forearms crossed in front of you
  if (l && r) { const cross = l.w.clone().sub(r.w).dot(rightV); out.block = cross > .04 && l.w.distanceTo(r.w) < .34 && l.w.y > head.p.y - .6 && l.w.clone().sub(head.p).dot(flat) > .08 && r.w.clone().sub(head.p).dot(flat) > .08; }
  if (!canAct(me)) { resetHands(); return { block: false }; }
  if (out.block) { H.forEach(q => { if (q.s < 3) drop(q); }); return out; }

  // awakening: right fist, left palm resting on its knuckles
  if (l && r && !me.awake && r.fist && !l.fist && Math.min(l.palm.distanceTo(r.knuckle), l.knuckle.distanceTo(r.knuckle)) < .085) { both.awake += dt; if (both.awake > .3) { both.awake = -2; H.forEach(drop); if (!awaken(me)) { toast(me.aw < 100 ? 'Awakening bar is not full yet' : 'Not right now', 1.2); sfx('no'); } } return out; } else both.awake = both.awake < 0 ? Math.min(0, both.awake + dt) : 0;

  // run: index and middle finger up, the other two down, with either hand. You run where you look.
  hands.forEach((h, i) => { const q = H[i]; q.run = h && h.two && q.s === 0 ? Math.min(.5, (q.run || 0) + dt) : 0; }); const running = H.some(q => q.run > .12); if (running) out.move = flat.clone().multiplyScalar(1.15);
  if (l && l.point && H[0].s === 0 && l.pointDir.y > .8) out.jump = true;      // point up to jump

  // purple: once combined it sits on the right hand until you close and open it
  if (both.purple) {
    if (!r) return out; both.purple += dt; const o = H[1].orb; if (o) { o.at(r.palm.clone().addScaledVector(r.n, .2)); o.tick(dt); inward(o.pos, PURPLE, .7, 2); }
    if (both.purpleS === 0 && r.fist) { both.purpleS = 1; sfx('step'); } else if (both.purpleS === 1 && r.open) { const a = aimFrom(r, head); H.forEach(drop); both.purple = both.purpleS = 0; cast(me, 2, a, { vr: bonk }); } else if (both.purple > 9) { H.forEach(drop); both.purple = both.purpleS = 0; }
    return out;
  }

  // OK sign -> fist -> open
  hands.forEach((h, i) => {
    const q = H[i]; if (!h) { if (q.s && (q.t += dt) > 1) drop(q); return; } q.t += dt;
    if (q.s === 0) { q.hold = h.ok ? q.hold + dt : 0; if (q.hold > .07) { q.s = 1; q.t = 0; q.hold = 0; sfx('step'); burst(h.palm, C[i], 5, .6, .05, .3); } }
    else if (q.s === 1) { if (h.fist) { q.s = 2; q.t = 0; sfx('step'); burst(h.palm, C[i], 8, .8, .06, .3); } else if (h.ok) q.t = 0; else if (q.t > 1.6) drop(q); }
    else if (q.s === 2) {
      if (!h.fist && h.open) {
        const why = reason(me, i); if (why && !(me.awake && H[1 - i].s)) { if (why === 'energy') toast('Not enough energy', 1); if (why === 'cooling') toast(moveOf(me, i).name + ' is recharging', 1); sfx('no'); drop(q); return; }
        q.s = 3; q.t = 0; q.orb = new Orb(C[i], .01); sfx('ready'); G.pulse?.(i, .5, 60);
      } else if (h.fist) q.t = Math.min(q.t, 1.2); else if (q.t > 1.8) drop(q);
    }
    if (q.orb) { const held = q.s === 4, R = held ? .045 : .062; q.orb.set(undefined, q.orb.r + (R - q.orb.r) * Math.min(1, dt * 10)).at(h.palm.clone().addScaledVector(h.n, held ? .03 : .1)); q.orb.tick(dt); if (Math.random() < .4) inward(q.orb.pos, C[i], .25, 1); }
  });
  const [a, b] = H;
  // both spheres out: red and blue swap sides and combine
  if (me.awake && a.s >= 3 && b.s >= 3 && l && r) {
    if (reason(me, 2)) { if (a.t < .05 || b.t < .05) { toast(moveOf(me, 2).name + ' is recharging', 1); drop(a); drop(b); } return out; }
    drop(a); b.orb.set(bonk ? PURPLE : C[0], .13); b.s = 3; both.purple = .001; both.purpleS = 0; sfx('push'); burst(b.orb.pos, PURPLE, 40, 3, .15, .5); G.pulse?.(0, 1, 120); G.pulse?.(1, 1, 120); return out;
  }
  const otherBusy = i => me.awake && H[1 - i].s >= 1 && H[1 - i].t < 1.8;
  hands.forEach((h, i) => {
    const q = H[i]; if (!h || q.s < 3) return; if (q.t > 8) return drop(q);
    if (!bonk) { if (q.t > (me.awake ? .3 : .02) && !otherBusy(i)) { const A = aimFrom(h, head, q.orb.pos); drop(q); cast(me, i, A, { vr: true }); } return; }
    if (!me.awake) {                                   // Pull and Push
      const reach = h.palm.clone().sub(head.p).setY(0).length();
      if (q.s === 3) { if (h.fist) { q.s = 4; q.t = 0; q.ref = reach; q.aim = aimFrom(h, head, q.orb.pos); sfx('step'); } }
      else { const moved = (reach - q.ref) * (i ? 1 : -1); if (i ? moved < 0 : moved < 0) q.ref = reach; if (moved > .09 || q.t > 1.1) { const A = i ? aimFrom(h, head, q.orb.pos) : q.aim; drop(q); cast(me, i, A, { vr: true }); } }
    } else if (i === 0) {                              // Pull Max: left palm up, right palm above, twist
      const up = h.n.y > .45, over = r && r.n.y < -.1 && r.palm.y > h.palm.y + .05 && Math.hypot(r.palm.x - h.palm.x, r.palm.z - h.palm.z) < .28 && r.palm.y - h.palm.y < .6;
      if (up && over) { q.t = Math.min(q.t, 2); const m = h.palm.clone().lerp(r.palm, .5), s = r.side.clone().setY(0).normalize(); if (both.spinQ) both.spin += Math.min(.5, both.spinQ.angleTo(s)); both.spinQ = s; const k = clamp(both.spin / TURN, 0, 1), rr = .06 + k * Math.min(.13, h.palm.distanceTo(r.palm) * .42); q.orb.set(undefined, rr).at(m); inward(m, BLUE, .5, 1 + Math.floor(k * 3)); if (Math.random() < .2) sfx('step', null, .3); if (k >= 1) { drop(q); both.spin = 0; both.spinQ = null; cast(me, 0, aimFrom(h, head), { vr: true }); } }
      else { both.spinQ = null; both.spin = Math.max(0, both.spin - dt * .4); }
    } else if (h.point) {                              // Push Max: a finger gun holds it, dropping your thumb fires
      q.t = Math.min(q.t, 2); q.gun += dt; q.up = Math.max(q.up, h.thumb); q.dir = q.dir ? q.dir.lerp(h.pointDir, Math.min(1, dt * 9)).normalize() : h.pointDir.clone();   // smoothed, so the trigger does not jerk your aim
      q.orb.set(undefined, .055 + Math.min(1, q.gun) * .035).at(h.tip.clone().addScaledVector(h.pointDir, q.orb.r + .03)); if (Math.random() < .4) inward(q.orb.pos, C[1], .35, 1);
      if (q.up < .065) { if (q.gun > 1.2) toast('Lift your thumb, then drop it to shoot', .5); }
      else if (q.gun > .15 && h.thumb < Math.max(.045, q.up * .66)) { const A = { o: h.tip.clone().addScaledVector(q.dir, .1), d: q.dir.clone() }; drop(q); cast(me, 1, A, { vr: true }); G.pulse?.(1, 1, 90); }
    }
  });

  // stop sign: both palms pushed out
  if (me.awake && l && r && a.s === 0 && b.s === 0 && l.open && r.open && l.n.dot(flat) > .6 && r.n.dot(flat) > .6 && l.palm.clone().sub(head.p).dot(flat) > .28 && r.palm.clone().sub(head.p).dot(flat) > .28) { both.palms += dt; if (both.palms > .45) { both.palms = -1.5; cast(me, 3, aimFrom(r, head), { vr: true }); } } else both.palms = both.palms < 0 ? Math.min(0, both.palms + dt) : 0;

  hands.forEach((h, i) => {
    const q = H[i]; if (!h) return;
    if (!me.awake && q.s === 0) {
      // grab: close your hand on someone, without swinging it
      if (!bonk && h.fist && q.was === 'open' && q.v.length() < 1.6) for (const e of G.ents.values()) if (e !== me && !e.dead && gap(h.palm, e) < .4) { cast(me, 2, aimFrom(h, head), { vr: true, near: e }); break; }
      // kick barrage: thumb to middle finger
      q.snapT = h.snap ? q.snapT + dt : 0; if (q.snapT > .16) { q.snapT = -1; if (reason(me, 3) !== 'cooling') cast(me, 3, aimFrom(h, head), { vr: true }); }
      // uppercut: thumb to ring finger
      q.ringT = bonk && h.ring ? q.ringT + dt : 0; if (q.ringT > .13) { q.ringT = -1; cast(me, 2, aimFrom(h, head), { vr: true }); }
    } else q.snapT = q.ringT = 0;
    if (h.fist) { if (q.was !== 'fist' && q.was !== 'closing') q.was = 'closing'; else q.was = 'fist'; } else if (!h.ok && !h.snap && !h.ring) q.was = 'open';
    if (q.s === 0 && !q.run && q.v.length() > 1.9) vrPunch(me, h.knuckle, q.v, i);
  });
  return out;
}
// aim along the line from your shoulders through your hand
export function aimFrom(h, head, o) { const p = o ? o.clone() : h.palm.clone(); return { o: p, d: p.clone().sub(head.p.clone().add(V(0, -.2, 0))).normalize() }; }
export const _H = H;

import { V, UP, G, clamp, toast } from './util.js';
import { Orb, BLUE, RED, PURPLE, burst, inward, ring } from './fx.js';
import { CHARS } from './chars.js';
import { cast, awaken, moveOf, reason, refuse, gap, vrPunch, canAct, again, secondPunch, slam, letGoOf, mash, HeldArrow, anim } from './moves.js';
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
    rock: st[0] > .84 && st[3] > .8 && st[1] < .76 && st[2] < .76,                    // index and pinky up, middle and ring down
    two: st[0] > .86 && st[1] > .86 && st[2] < .76 && st[3] < .8, ring: tr < .027 && tr < tp && tm > .028 && ti > .035 && st[0] > .7 && st[1] > .65,
    ti, fold: Math.min(...[J('ring-finger-phalanx-intermediate'), J('ring-finger-phalanx-distal'), prox[2], prox[1]].map(p => th.distanceTo(p))),            // small = thumb folded across the palm
    o: Math.max(...tips.map(p => th.distanceTo(p))) < .046 && Math.min(...tips.map(p => p.distanceTo(palm))) > .052, th,
    tip: tips[0], thumb: Math.min(...[prox[0], prox[1], J('index-finger-phalanx-intermediate'), J('middle-finger-phalanx-intermediate')].map(p => th.distanceTo(p))),   // small = thumb is down
    snap: tm < .027 && ti > .032 && st[0] > .7 && st[2] > .66, point: st[0] > .86 && st[1] < .76 && st[2] < .76 && st[3] < .8, pinch: ti < .02,
  };
}

const TURN = 1;            // how far to turn your hand for Pull Max, in radians (1 is about 57 degrees)
const H = [0, 1].map(() => ({ s: 0, t: 0, hold: 0, orb: null, ref: 0, aim: null, was: null, last: V(), v: V(), snapT: 0, ringT: 0, run: 0, up: 0, gun: 0, dir: null, tu: 0, sl: 0, slT: 0, sw: true, mash: false, openT: 0 }));
let both = { awake: 0, palms: 0, spin: 0, spinQ: null, purple: 0, purpleS: 0 };
const drop = h => { h.s = 0; h.t = 0; h.up = h.gun = 0; h.dir = null; if (h.orb) { h.orb.dispose(); h.orb = null; } };
let arm = null, held = null, arrow = null, circ = 0, plus = 0, clapT = 0;       // The Bessal: armed punch, grabbed person, flame arrow, chamber circle, counter
const endArrow = () => { arrow?.vis?.dispose(); arrow = null; G.drawing = false; if (G.me) { G.me.rooted = false; if (G.me.anim === 'draw') G.me.anim = ''; } };
export function resetHands() { H.forEach(drop); H.forEach(q => { q.tu = q.sl = q.slT = 0; }); arm = held = null; circ = plus = clapT = 0; if (arrow) endArrow(); both = { awake: 0, palms: 0, spin: 0, spinQ: null, purple: 0, purpleS: 0 }; }
export const orbState = () => (H[0].orb ? 1 : 0) | (H[1].orb ? 2 : 0) | (both.purple ? 4 : 0);
// progress for the HUD: which slot is being signed and how far along (0..1)
export const progress = i => { const me = G.me; if (!me) return 0; if (me.char === 'bessal') return bessalProgress(i, me); const s = j => H[j].s / 4; if (i === 0) return both.purple ? 0 : s(0); if (i === 1) return both.purple ? 0 : s(1); if (i === 2) return me.awake ? (both.purple ? .6 + both.purpleS * .2 : Math.min(s(0), s(1))) : clamp(Math.max(H[0].ringT, H[1].ringT) / .16, 0, 1); return me.awake ? clamp(both.palms / .5, 0, 1) : clamp(Math.max(H[0].snapT, H[1].snapT) / .16, 0, 1); };
const colors = c => c === 'bonkest' ? [BLUE, RED] : [CHARS[c].color, CHARS[c].accent];

// hands: [left,right] from read(), or null when not tracked. head: {p,f} position and forward.
export function gestures(dt, hands, head) {
  const me = G.me, [l, r] = hands; if (!me) return {}; const out = { block: false, move: null, jump: false };
  const flat = head.f.clone().setY(0).normalize(), rightV = V(-flat.z, 0, flat.x), bonk = me.char === 'bonkest', C = colors(me.char);
  hands.forEach((h, i) => { const q = H[i]; if (!h) { q.v.set(0, 0, 0); q.fresh = true; return; } const now = h.palm.clone().sub(head.base); if (!q.fresh) q.v.lerp(now.clone().sub(q.last).divideScalar(Math.max(dt, .005)), .6); q.fresh = false; q.last.copy(now); });

  // chamber war: every time a hand closes counts
  if (me.war) { hands.forEach((h, i) => { const q = H[i]; if (!h) return; if (h.fist && q.mash) { q.mash = false; mash(); } else if (!h.fist) q.mash = true; }); return {}; }
  const bes = me.char === 'bessal';
  // The Bessal's counter: two fists making a plus, one arm upright and the other sideways
  if (bes && !me.awake && l && r && canAct(me) && l.fist && r.fist && l.palm.distanceTo(r.palm) < .19) { const a = Math.abs(l.dir.y), b = Math.abs(r.dir.y); if (a > .7 && b < .5 || b > .7 && a < .5) { plus += dt; if (plus > .13) { plus = -1.2; shock(l.palm); cast(me, 3, aimFrom(r, head), { vr: true }); } return out; } }
  plus = plus < 0 ? Math.min(0, plus + dt) : 0;

  // block: forearms crossed in front of you
  if (l && r && !arrow) { const cross = l.w.clone().sub(r.w).dot(rightV); out.block = cross > .04 && l.w.distanceTo(r.w) < .34 && l.w.y > head.p.y - .6 && l.w.clone().sub(head.p).dot(flat) > .08 && r.w.clone().sub(head.p).dot(flat) > .08; }
  if (!canAct(me)) { resetHands(); return { block: false }; }
  if (out.block) { H.forEach(q => { if (q.s < 3) drop(q); }); return out; }

  // awakening: right fist, left palm resting on its knuckles
  if (l && r && !me.awake && r.fist && !l.fist && Math.min(l.palm.distanceTo(r.knuckle), l.knuckle.distanceTo(r.knuckle)) < .085) { both.awake += dt; if (both.awake > .3) { both.awake = -2; H.forEach(drop); if (!awaken(me)) { toast(me.aw < 100 ? 'Awakening bar is not full yet' : 'Not right now', 1.2); sfx('no'); } } return out; } else both.awake = both.awake < 0 ? Math.min(0, both.awake + dt) : 0;

  // run: the rock sign (index and pinky up, middle and ring down) with either hand. You run where you look.
  hands.forEach((h, i) => { const q = H[i]; q.run = h && h.rock && q.s === 0 ? Math.min(.5, (q.run || 0) + dt) : 0; }); const running = H.some(q => q.run > .12); if (running) out.move = flat.clone().multiplyScalar(1.15);
  if (l && l.point && H[0].s === 0 && l.pointDir.y > .8) out.jump = true;      // point up to jump

  if (bes) { bessal(dt, hands, head); return out; }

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


/* ================= The Bessal's signs ================= */
const shock = p => { ring(p, UP, RED, .04, .55, .35); ring(p, V(0, 0, 1), 0xffffff, .03, .3, .25); burst(p, RED, 14, 2.4, .06, .35); sfx('ready'); G.pulse?.(0, .5, 60); G.pulse?.(1, .5, 60); };
function bessalProgress(i, me) { const tu = Math.max(H[0].tu, H[1].tu) > 0 ? .5 : 0, A = id => arm?.id === id ? 1 : 0; return me.awake ? [Math.max(H[0].sl, H[1].sl) > 0 ? .6 : 0, arrow ? (arrow.on ? 1 : .5) : 0, A('rushdown') || tu, clamp(circ / .35, 0, 1)][i] : [A('devil') || tu, A('double'), held ? 1 : 0, clamp(plus / .13, 0, 1)][i]; }
function bessal(dt, hands, head) {
  const me = G.me, [l, r] = hands, aw = me.awake, flat = head.f.clone().setY(0).normalize(), slot = id => ['devil', 'double', 'bslam', 'counter', 'slices', 'flamearrow', 'rushdown', 'chamber'].indexOf(id) % 4;
  const ready = (h, id) => { if (!refuse(me, slot(id))) { arm = { id, t: 3 }; shock(h.palm); } };
  if (arm && ((arm.t -= dt) <= 0 || aw !== (arm.id === 'rushdown'))) arm = null;
  hands.forEach((h, i) => {
    const q = H[i]; if (!h) return; const sp = q.v.length();
    // a real punch: fast, and going forward. The hand has to slow down before the next one counts.
    const swing = q.sw && sp > 1.9 && q.v.dot(flat) > 1; if (swing) q.sw = false; else if (sp < 1) q.sw = true;
    if (held) { /* busy holding someone */ }
    else if (swing && again(me)) { if (secondPunch(me, i)) me.hcd[i] = .35; }
    else if (swing && arm) { const id = arm.id; arm = null; cast(me, slot(id), aimFrom(h, head), { vr: true, hand: i }); me.hcd[i] = .35; }
    else if (!arrow && !arm && !again(me) && !q.run && sp > 1.9) vrPunch(me, h.knuckle, q.v, i);
    // thumbs up, then a fist
    if (h.fist && h.thumb > .07) q.tu = q.tu > 0 ? 1.4 : q.tu - dt < -.14 ? 1.4 : q.tu - dt; else if (q.tu > 0) { q.tu = Math.max(0, q.tu - dt); if (h.fist && h.thumb < .05) { q.tu = 0; ready(h, aw ? 'rushdown' : 'devil'); } } else q.tu = 0;
    if (!aw) {
      q.snapT = h.snap ? q.snapT + dt : 0; if (q.snapT > .14) { q.snapT = -1; ready(h, 'double'); }                                       // thumb to middle finger
      if (!held && h.fist && q.was === 'open' && sp < 1.6) for (const e of G.ents.values()) if (e !== me && !e.dead && gap(h.palm, e) < .4) { if (cast(me, 2, aimFrom(h, head), { vr: true, near: e, hold: true })) held = { e, i, t: 0 }; break; }
    } else {
      // thumb, index and middle out, then the thumb drops
      if (h.two && h.thumb > .078 && h.fold > (q.sl ? q.sl * .62 : .07)) { q.slT += dt; if (q.slT > .1) q.sl = Math.max(q.sl, h.fold); } else if (q.sl) { if (h.two && h.fold < Math.max(.045, q.sl * .62)) { q.sl = q.slT = 0; shock(h.tip); cast(me, 0, aimFrom(h, head), { vr: true }); } else if (!h.two) q.sl = q.slT = 0; } else q.slT = 0;
    }
    q.was = h.fist ? (q.was === 'fist' || q.was === 'closing' ? 'fist' : 'closing') : !h.snap ? 'open' : q.was;
  });
  if (held) {                                              // you have them: swing your hand down to slam
    const h = hands[held.i], q = H[held.i]; held.t += dt; if (held.e.dead || !G.ents.has(held.e.id)) held = null; else if (held.t > .15 && q.v.y < -1.3) { slam(me, held.e); held = null; me.hcd[0] = me.hcd[1] = .8; } else if (held.t > 3.1 || (q.openT = h && h.open ? q.openT + dt : 0) > .3) { letGoOf(me, held.e); held = null; }
  }
  if (aw) {
    // flame arrow: clap, left fist, pinch it with the right hand, let go
    if (!arrow) { clapT = l && r && !l.fist && !r.fist && l.palm.distanceTo(r.palm) < .095 && l.n.dot(r.n) < -.4 ? clapT + dt : 0; if (clapT > .04) { clapT = -1; if (!refuse(me, 1)) { arrow = { on: false, t: 0, off: 0 }; shock(l.palm.clone().lerp(r.palm, .5)); } } }
    else if (!arrow.on) { if ((arrow.t += dt) > 4) endArrow(); else if (l && r && l.fist && r.ti < .032 && Math.min(r.tip.distanceTo(l.palm), r.tip.distanceTo(l.knuckle), r.tip.distanceTo(l.w)) < .14) { arrow.on = true; arrow.vis = new HeldArrow(); me.rooted = true; G.drawing = true; sfx('flame'); G.pulse?.(1, .8, 90); } }
    else {
      if (l && r) { const pull = l.palm.clone().sub(r.tip), d = pull.length() > .13 ? pull.normalize() : aimFrom(l, head).d; arrow.d = arrow.d ? arrow.d.lerp(d, Math.min(1, dt * 12)).normalize() : d; arrow.o = l.palm.clone().addScaledVector(arrow.d, .1); arrow.lost = 0; } else if ((arrow.lost = (arrow.lost || 0) + dt) > 1) return endArrow();
      anim(me, 'draw', 1); if (arrow.o) arrow.vis.at(arrow.o, arrow.d); arrow.off = r && r.ti > .045 ? arrow.off + dt : 0;
      if (arrow.off > .03 && arrow.o) { const A = { o: arrow.o.clone().addScaledVector(arrow.d, .3), d: arrow.d.clone() }; endArrow(); cast(me, 1, A, { vr: true }); G.pulse?.(0, 1, 120); G.pulse?.(1, 1, 120); }
    }
    // slashing chamber: a circle with all your fingers, on one hand or with both together
    const two = l && r && l.th.distanceTo(r.th) < .045 && l.tip.distanceTo(r.tip) < .045 && l.palm.distanceTo(r.palm) > .075; if (!arrow && (two || (l && l.o) || (r && r.o))) { circ += dt; if (circ > .35) { circ = -2; shock((two ? l.tip : r?.o ? r.tip : l.tip).clone()); cast(me, 3, aimFrom(r || l, head), { vr: true }); } } else circ = circ < 0 ? Math.min(0, circ + dt) : 0;
  }
}

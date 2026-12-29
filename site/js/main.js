import * as THREE from 'three';
import { V, UP, G, clamp, lerp, damp, rand, fwd, arr, vec, num, toast, r2 } from './util.js';
import { CHARS, IDS, HOLD } from './chars.js';
import { arena, buildWorld, updateWorld, resetWorld, broken, applyBroken, moveBody, rayWorld, smash, CELL } from './world.js';
import { fxRoot, updateFx, clearFx, partMat, spark, blast, ring, burst, floatText, Orb } from './fx.js';
import { Avatar, EYE } from './avatar.js';
import { unlock, sfx } from './audio.js';
import { net } from './net.js';
import { mid, anim, applyHit, died, awaken, awakenFx, canAct, free, cast, remoteCast, punch, vrPunch, boom, sing, refuse, moveOf, handPos, again, HeldArrow, tickChamber, chargeFx, startWar, endWar, mash, pickTarget, front, hit, MOVES } from './moves.js';
import { read, gestures, resetHands, orbState, _H } from './hands.js';
import { fighterBoard, lobbyBoard, pickBoard } from './boards.js';
import { drawHud, vrHud, panel, veil } from './hud.js';

const $ = i => document.getElementById(i), store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { } } };

/* ================= scene ================= */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);
$('stage').append(renderer.domElement);
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xf2a27c, 60, 230);
const camera = new THREE.PerspectiveCamera(62, 1, .05, 600), rig = new THREE.Group(); rig.add(camera); scene.add(rig, arena, fxRoot, panel, veil);
const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;
float h(vec2 q){return fract(sin(dot(q,vec2(12.9,78.2)))*43758.5);}float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 d=normalize(p);float y=d.y;vec3 a=vec3(1.,.72,.45),b=vec3(.95,.45,.4),c=vec3(.22,.42,.56),e=vec3(.05,.17,.3);vec3 k=mix(a,b,smoothstep(0.,.16,y));k=mix(k,c,smoothstep(.1,.42,y));k=mix(k,e,smoothstep(.4,.95,y));
vec3 s=normalize(vec3(-.55,.2,-.8));float m=max(dot(d,s),0.);k+=vec3(1.,.75,.4)*pow(m,14.)*.35+vec3(1.,.9,.65)*smoothstep(.9965,.9975,m);
vec2 q=d.xz/(max(y,.02)+.18)*1.6;float w=n(q*1.3)*.6+n(q*3.1)*.3+n(q*7.)*.1;k=mix(k,mix(vec3(1.,.78,.62),vec3(.75,.5,.55),smoothstep(.1,.5,y)),smoothstep(.52,.78,w)*smoothstep(.02,.16,y)*.6);gl_FragColor=vec4(k,1.);}` })); scene.add(sky);
scene.add(new THREE.HemisphereLight(0xbfe0ea, 0xb9764f, 1.75)); const sun = new THREE.DirectionalLight(0xffd3a0, 2.9); sun.position.set(-34, 38, -30); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 130 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; scene.add(sun);
buildWorld(true);

/* the rooftop where you pick a fighter and a lobby */
const HUB = V(0, 26, 74), hub = new THREE.Group(); hub.position.copy(HUB); scene.add(hub);
{
  const L = c => new THREE.MeshLambertMaterial({ color: c }), B = (x, y, z, a, b, d, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(a, b, d), m); q.position.set(x, y, z); hub.add(q); return q; }, wall = L(0xb8523f), trim = L(0xf2d9ae), tile = L(0x9d7466);
  B(0, -13.1, 1, 15, 26, 13, wall); B(0, -.05, 1, 15, .1, 13, tile); for (let i = -7; i < 7; i++) B(i + .5, .003, 1, .03, .01, 12.6, L(0x7f5b52));
  B(0, .28, -5.4, 15.2, .56, .3, trim); B(-7.5, .28, 1, .3, .56, 13, trim); B(7.5, .28, 1, .3, .56, 13, trim);
  const bulb = new THREE.MeshBasicMaterial({ color: 0xffe3a0 }), wire = L(0x3a2a33); for (const s of [-1, 1]) { B(s * 5.7, 2, -4.9, .12, 4, .12, wire); B(s * 5.7, 2, 3.5, .12, 4, .12, wire); } for (let i = 0; i <= 22; i++) { const t = i / 22, q = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), bulb); q.position.set(lerp(-5.7, 5.7, t), 4 - Math.sin(t * Math.PI) * .45, -4.9); hub.add(q); }
  for (const [x, z, c] of [[-6.4, -4.2, 0x5f9e4a], [6.5, -4.2, 0xd9803a], [-6.6, .5, 0xd9803a]]) { B(x, .3, z, .8, .6, .8, L(0xe0a86a)); const t = new THREE.Mesh(new THREE.IcosahedronGeometry(.68, 1), L(c)); t.position.set(x, 1.15, z); hub.add(t); }
}
const pickB = fighterBoard(false), lobB = lobbyBoard(), swapB = fighterBoard(true);
pickB.root.position.set(-1.6, 1.78, -3.4); pickB.root.rotation.y = .16; lobB.root.position.set(2.32, 1.78, -3.25); lobB.root.rotation.y = -.3; hub.add(pickB.root, lobB.root);
swapB.root.position.set(-9.4, 1.85, -9.4); swapB.root.rotation.y = Math.PI / 4; arena.add(swapB.root);
const boards = () => G.mode === 'hub' ? [pickB, lobB] : [swapB]; const redraw = () => [pickB, lobB, swapB].forEach(b => b.redraw());
net.onCounts = () => lobB.redraw();

/* ================= players ================= */
function makeEnt(id, o) {
  const e = { id, own: false, isDummy: false, name: 'Player', char: 'bonkest', pos: V(), vel: V(), yaw: 0, pitch: 0, hp: 100, en: 100, aw: 0, awake: false, awT: 0, block: false, stun: 0, grab: null, fling: null, fl: 0, dead: false, deadT: 0, kills: 0, cd: [0, 0, 0, 0], hcd: [0, 0], lock: 0, safe: 0, pcd: 0, combo: 0, anim: '', animT: 0, animD: 1, ground: true, prev: 100, hurt: -99, tp: V(), tyaw: 0, seen: performance.now(), ...o };
  e.avatar = new Avatar(e.isDummy ? 'dummy' : e.char); arena.add(e.avatar.root); G.ents.set(id, e); return e;
}
const dropEnt = id => { const e = G.ents.get(id); if (e) { e.avatar.dispose(); G.ents.delete(id); } };
function setChar(e, c) { if (!CHARS[c] || e.char === c) return; e.char = c; e.avatar.dispose(); e.avatar = new Avatar(c); arena.add(e.avatar.root); if (e.own) { e.awake = false; e.cd = [2, 2, 2, 2]; } }
const captain = () => [net.id, ...net.peers].sort()[0] === net.id;     // one player's screen runs the dummy
function spawn(e) { let best = null, bd = -1; for (let i = 0; i < 9; i++) { const a = rand(6.28), p = V(Math.sin(a) * 9.5, 0, Math.cos(a) * 9.5); if (p.x < -4 && p.z < -4) continue; let d = 99; for (const q of G.ents.values()) if (q !== e && !q.isDummy) d = Math.min(d, q.pos.distanceTo(p)); if (d > bd) { bd = d; best = p; } } best ||= V(0, 0, 9.5); e.pos.copy(best); e.vel.set(0, 0, 0); e.yaw = Math.atan2(best.x, best.z); look.yaw = e.yaw; look.pitch = -.12; if (G.vr) rigYaw = e.yaw - headL.yaw; Object.assign(e, { hp: 100, en: 100, dead: false, stun: 0, grab: null, suck: null, fling: null, fl: 0, lock: 0, dbl: null, brk: 0, counter: 0, charge: null, charging: false, war: null, doom: null, rooted: false, stunBy: null, track: null, auto: null, stick: null, path: null, safe: 1.5, awake: false, cd: [0, 0, 0, 0], block: false, prev: 100 }); }

async function enter(lobby) {
  if (G.joining) return; unlock(); sfx('click');
  if (lobby >= 0) { if (!net.ready) { sfx('no'); return; } G.joining = 'Joining lobby ' + (lobby + 1) + '...'; lobB.redraw(); try { await net.join(lobby); } catch (e) { G.joining = e.message; lobB.redraw(); sfx('no'); setTimeout(() => { G.joining = ''; lobB.redraw(); }, 2500); return; } G.joining = ''; }
  G.lobby = lobby; G.mode = 'game'; clearFx(); resetWorld(); G.feed.length = 0; resetHands();
  G.me = makeEnt(net.id, { own: true, char: G.charId, name: G.name }); spawn(G.me); G.dummy = makeEnt('dummy', { isDummy: true, name: 'Dummy', own: true }); G.dummy.pos.set(0, 0, 0);
  G.me.aimNow = () => (G.vr ? handAim(1) : deskAim()).d; hub.visible = false; redraw(); toast(lobby < 0 ? 'Hit the dummy to fill your awakening bar' : 'Lobby ' + (lobby + 1), 3); if (!G.vr) lockMouse();
}
export function leave(msg) {
  if (G.mode !== 'game') return; endHold(); net.leave(); clearFx(); G.orbs.clear(); G.domes.clear(); for (const id of [...G.ents.keys()]) dropEnt(id); G.me = G.dummy = null; G.mode = 'hub'; hub.visible = true; resetWorld(); resetHands(); hubAlign = true; try { document.exitPointerLock?.(); } catch { } G.joining = msg || ''; if (msg) setTimeout(() => { G.joining = ''; lobB.redraw(); }, 4000); redraw();
}
function press(id) {
  if (!id) return; unlock(); if (id.startsWith('char:')) { G.charId = id.slice(5); store.set('bonk-char', G.charId); sfx('click'); if (G.me) setChar(G.me, G.charId); redraw(); } else if (id === 'solo') enter(-1); else if (id.startsWith('lobby:')) enter(+id.slice(6)); else if (id === 'leave') { sfx('click'); leave(); }
}
function hover(h, src) { const id = h?.id || null; for (const b of boards()) { const v = h?.board === b ? id : null; if (b.hover !== v) { b.hover = v; b.redraw(); if (v) sfx('hover'); } } }

/* ================= multiplayer ================= */
const pack = e => { const s = { n: e.name, c: IDS.indexOf(e.char), p: arr(e.pos), v: arr(e.vel), y: r2(e.yaw), i: r2(e.pitch), hp: Math.round(e.hp), a: e.awake ? 1 : 0, x: e.dead ? 1 : 0, b: e.block ? 1 : 0, t: e.stun > 0 ? 1 : 0, g: e.ground ? 1 : 0, q: e.grab ? 1 : 0, k: e.kills, m: ['p0', 'p1', 'p2', 'p3'].includes(e.anim) || hold ? e.anim : '' }; if (G.drawing) s.m = 'draw'; if (e.charging) s.ch = 1; if (e.war) s.w = e.war.n; if (hold && hold.id !== 'flamearrow') s.o = 1 << hold.hand; if (G.vr && e.pose) { const P = e.pose; s.h = [...arr(P.h), ...P.q.toArray().map(r2), ...arr(P.l), ...arr(P.r)]; s.o = orbState() | (s.o || 0); } if (G.dummy?.own) { const d = G.dummy; s.d = [...arr(d.pos), r2(d.yaw), Math.round(d.hp), d.dead ? 1 : 0, d.stun > 0 ? 1 : 0]; } return s; };
net.onState = (id, s) => {
  if (G.mode !== 'game') return; let e = G.ents.get(id); const fresh = !e; if (fresh) { e = makeEnt(id, { char: IDS[num(s.c, 0, 0, 2) | 0] }); e.pos.copy(vec(s.p)); G.feed.push([String(s.n || 'Player').slice(0, 16) + ' joined', 4]); if (captain()) { const l = broken(); for (let i = 0; i < l.length; i += 500) net.send({ k: 'w', l: l.slice(i, i + 500) }); } }
  e.seen = performance.now(); e.name = String(s.n || 'Player').slice(0, 16); setChar(e, IDS[num(s.c, 0, 0, 2) | 0]); e.tp.copy(vec(s.p)); e.vel.copy(vec(s.v)); e.tyaw = num(s.y, 0, -1e4, 1e4); e.pitch = num(s.i); e.hp = num(s.hp, 100, 0, 100); e.kills = num(s.k, 0, 0, 999) | 0; e.block = !!s.b; e.stun = s.t ? 1 : 0; e.ground = !!s.g; e.held = !!s.q; if (e.dead && !s.x) { e.dead = false; e.prev = e.hp; e.pos.copy(e.tp); } if (s.x) e.dead = true;
  if (s.a && !e.awake) awakenFx(e); e.awake = !!s.a; e.charging = !!s.ch; if (s.w !== undefined) e.warN = num(s.w, 0, 0, 300); if (['castL', 'castR', 'draw'].includes(s.m)) { if (e.anim !== s.m) anim(e, s.m, .3); e.animT = 0; } else if (['p0', 'p1', 'p2', 'p3'].includes(s.m) && e.anim !== s.m && !['barrage', 'upper', 'spin'].includes(e.anim)) anim(e, s.m, .3);
  if (Array.isArray(s.h) && s.h.length === 13) { const h = s.h.map(v => num(v)); e.tpose = { h: V(h[0], h[1], h[2]), q: new THREE.Quaternion(h[3], h[4], h[5], h[6]).normalize(), l: V(h[7], h[8], h[9]), r: V(h[10], h[11], h[12]) }; e.pose ||= e.tpose; } else e.pose = e.tpose = null; e.orbs = num(s.o, 0, 0, 7) | 0;
  if (Array.isArray(s.d) && G.dummy && !captain()) { const d = G.dummy, v = s.d.map(x => num(x)); d.own = false; d.tp.set(v[0], v[1], v[2]); d.tyaw = v[3]; d.hp = v[4]; if (d.dead && !v[5]) { d.prev = d.hp; d.pos.copy(d.tp); } d.dead = !!v[5]; d.stun = v[6] ? 1 : 0; }
};
net.onEvent = (id, e) => {
  if (G.mode !== 'game') return; const c = G.ents.get(id);
  if (e.k === 'h' && e.h && typeof e.h === 'object') { const t = G.ents.get(e.to), h = e.h; if (t?.own) applyHit(t, { d: num(h.d, 0, 0, 100), k: h.k, s: num(h.s, 0, 0, 6), u: num(h.u, 0, 0, 3), nk: h.nk ? 1 : 0, y: h.y, m: String(h.m || '').slice(0, 20) }, id); }
  else if (e.k === 'c' && c) remoteCast(c, e); else if (e.k === 'b') smash(vec(e.p), num(e.r, 1, 0, 12)); else if (e.k === 'x') { const t = G.ents.get(e.id); if (t && !t.own && performance.now() - (t.koAt || -9e9) > 1500) died({ id: t.id, by: e.by, m: e.m }); }
  else if (e.k === 'cg' && c) chargeFx(c); else if (e.k === 'wc' && c) c.warN = num(e.n, 0, 0, 300); else if ((e.k === 'war' || e.k === 'wr') && Array.isArray(e.ids)) { const ids = e.ids.slice(0, 4).map(String).filter(q => G.ents.has(q)); e.k === 'war' ? startWar(ids, String(e.j)) : endWar(String(e.id), ids); }
  else if (e.k === 'lg') { for (const f of G.orbs) if (f.by === id && !f.linger) f.hold(vec(e.p)); } else if (e.k === 'sg' && c) { const at = vec(e.p); for (const f of G.orbs) if (f.linger && f.o.pos.distanceTo(at) < 2) f.gone = true; sing(c, at, false); }
  else if (e.k === 'fx') { const p = vec(e.p); if (e.n === 'pu') { ring(p, UP, 0xffffff, .1, .8, .18); burst(p, 0xfff1c4, 8, 5, .25, .25); sfx('punch', p); } else blast(p, 0xff6a1f, num(e.r, 1, .1, 3)); } else if (e.k === 'w' && Array.isArray(e.l)) applyBroken(e.l.slice(0, 600).filter(Number.isInteger));
};
net.onLeave = id => { const e = G.ents.get(id); if (e) G.feed.push([e.name + ' left', 4]); dropEnt(id); if (G.dummy && captain()) G.dummy.own = true; };
net.onLost = m => leave(m);

/* ================= laptop input ================= */
const keys = {}, look = { yaw: 0, pitch: -.12 }, mouse = { x: 0, y: 0, locked: false, noLock: false, down: false }; let clicked = false, view = 0;
const typing = () => document.activeElement?.tagName === 'INPUT';
const lockMouse = () => { try { const p = renderer.domElement.requestPointerLock?.(); p?.catch?.(() => { mouse.noLock = true; }); } catch { mouse.noLock = true; } setTimeout(() => { if (!document.pointerLockElement && G.mode === 'game' && !G.vr) mouse.noLock = true; }, 600); };
document.addEventListener('pointerlockchange', () => { mouse.locked = !!document.pointerLockElement; if (mouse.locked) mouse.noLock = false; $('paused').hidden = mouse.locked || G.mode !== 'game' || G.vr || mouse.noLock; });
addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; if (G.mode === 'game' && (mouse.locked || mouse.noLock)) { look.yaw -= clamp(e.movementX, -160, 160) * .0024; look.pitch = clamp(look.pitch - clamp(e.movementY, -160, 160) * .0022, -1.25, 1.2); } });
renderer.domElement.addEventListener('pointerdown', e => { unlock(); if (document.activeElement !== document.body) document.activeElement?.blur?.(); if (G.vr) return; mouse.x = e.clientX; mouse.y = e.clientY; if (G.mode === 'hub') { const h = hubRay(); press(h?.id); return; } if (!mouse.locked && !mouse.noLock) { lockMouse(); return; } if (e.button === 0) clicked = true; });
$('paused').onclick = () => { unlock(); lockMouse(); $('paused').hidden = true; };
addEventListener('contextmenu', e => { if (e.target === renderer.domElement) e.preventDefault(); });
addEventListener('keydown', e => {
  if (typing() || e.metaKey || e.ctrlKey) return; keys[e.code] = true; if (e.repeat || G.vr) return; unlock();
  if (G.mode === 'game') { if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (i >= 0) press4(i); if (e.code === 'Space') mash(); if (e.code === 'KeyG') { if (!awaken(G.me) && !G.me.awake) { toast(G.me.aw < 100 ? 'Awakening bar is not full yet' : 'Not right now', 1.2); sfx('no'); } } if (e.code === 'KeyM') leave(); if (e.code === 'ShiftLeft' || e.code === 'KeyQ') dash(); }
});
addEventListener('keyup', e => { keys[e.code] = false; const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (i >= 0 && hold?.from === null) letGo(i); }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; endHold(); });
/* Hold to charge, let go to fire. from: 0 left hand, 1 right hand, null for the keyboard. */
let hold = null;
function press4(slot, from = null) {
  const m = G.me; if (hold) return; const mv = moveOf(m, slot); if (!HOLD.has(mv.id)) { cast(m, slot, from === null ? deskAim() : handAim(from), { hand: from ?? 1 }); return; }
  if (refuse(m, slot)) return; const hand = from ?? (slot === 0 ? 0 : 1); if (mv.id === 'flamearrow') { hold = { slot, from, hand, id: mv.id, t: 0, orb: new HeldArrow() }; m.rooted = true; sfx('flame', m.pos, .5); G.holding = slot; return; } hold = { slot, from, hand, id: mv.id, t: 0, orb: new Orb(slot === 0 ? 0x2f8cff : 0xff3048, .01) }; sfx('ready', m.pos, .6); G.holding = slot;
}
function letGo(slot) { if (!hold || hold.slot !== slot) return; const h = hold; endHold(); cast(G.me, slot, h.from === null ? deskAim() : handAim(h.from), {}); }
function endHold() { if (!hold) return; hold.orb.dispose(); hold = null; G.holding = -1; if (G.me) G.me.rooted = false; if (G.me && !G.me.lock) G.me.anim = ''; }
function runHold(dt) {
  if (!hold) return; const m = G.me; if (!m || !canAct(m) || m.block || moveOf(m, hold.slot).id !== hold.id) { endHold(); return; }
  hold.t += dt; if (hold.id === 'flamearrow') { if (m.anim !== 'draw') anim(m, 'draw', 1); m.animT = 0; const d = hold.from === null ? deskAim().d : VH[hold.from].dir, p = hold.from === null ? handPos(m, 0) : VH[hold.from].pos.clone(); hold.orb.at(p.addScaledVector(d, .12).setY(p.y + .05), d); return; }
  const n = hold.hand ? 'castR' : 'castL'; if (m.anim !== n) anim(m, n, 1); m.animT = 0; const r = hold.id === 'push' ? .1 + Math.min(1, hold.t * 1.4) * .07 : .08 + Math.min(1, hold.t * 1.4) * .05;
  const p = handPos(m, hold.hand), d = hold.from === null ? camDir() : VH[hold.hand].dir; hold.orb.set(undefined, r).at(p.addScaledVector(d, r + .07)); hold.orb.tick(dt); if (Math.random() < .5) { const q = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(.4); spark(hold.orb.pos.clone().add(q), q.multiplyScalar(-2.4), hold.orb.color, .06, .3); } if (hold.from !== null && Math.random() < .2) G.pulse(hold.hand, .15, 20);
}
function dash() { const m = G.me; if (!free(m) || m.dcd > 0 || m.en < 8) return; m.en -= 8; m.dcd = 1; const w = wish(); const d = w.lengthSq() > .01 ? w.normalize() : fwd(m.yaw); m.fling = { v: d.multiplyScalar(19), t: .2 }; sfx('whoosh', m.pos, .6); burst(m.pos.clone().setY(m.pos.y + .3), 0xffe0b8, 10, 3, .3, .3); }
const wish = () => { const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0); const a = fwd(look.yaw).multiplyScalar(f).add(V(Math.cos(look.yaw), 0, -Math.sin(look.yaw)).multiplyScalar(s)); return a.lengthSq() > 1 ? a.normalize() : a; };
const camDir = () => V(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())), camPos = () => camera.getWorldPosition(V());
function deskAim() { const m = G.me, o = m.pos.clone().add(V(0, 1.38, 0)), d = camDir(), p = camPos(), t = pickTarget(m, p, d, 45, .035); let at; if (t) at = mid(t); else { const start = p.clone().addScaledVector(d, .4), l = rayWorld(start, d, 60); at = start.addScaledVector(d, Math.max(2, l)); } const D = at.sub(o).normalize(); return { o: o.addScaledVector(D, .45), d: D }; }
function hubRay() { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(mouse.x / innerWidth * 2 - 1, 1 - mouse.y / innerHeight * 2), camera); return pickBoard(boards(), r.ray.origin, r.ray.direction, 30); }

/* ================= headset input ================= */
let rigYaw = 0, turned = false, hubAlign = true; const hubOff = V(); const headL = { p: V(0, 1.6, 0), q: new THREE.Quaternion(), yaw: 0 }, lastHead = V(), src = [null, null]; let session = null;
const JN = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip', ...['index', 'middle', 'ring', 'pinky'].flatMap(f => ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(j => f + '-finger-' + j))];
const VH = [0, 1].map(i => {                                             // what your own hands look like
  const g = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ color: 0xf0b98d }), js = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), mat, 25), bs = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8), mat, 24), glove = new THREE.Group(); js.frustumCulled = bs.frustumCulled = false; g.add(js, bs);
  const pm = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 12), mat); pm.scale.set(.85, 1, 1.15); const th = new THREE.Mesh(new THREE.CapsuleGeometry(.016, .035, 4, 8), mat); th.position.set(i ? -.04 : .04, .02, -.02); th.rotation.x = 1.2; const cuff = new THREE.MeshLambertMaterial({ color: 0x22305c }), cf = new THREE.Mesh(new THREE.CylinderGeometry(.045, .055, .16, 14), cuff); cf.rotation.x = Math.PI / 2; cf.position.z = .12; glove.add(pm, th, cf); g.add(glove);
  const line = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, 1, 6).translate(0, .5, 0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: .8 })); const dot = new THREE.Mesh(new THREE.SphereGeometry(.018, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd23f })); scene.add(g, line, dot); g.visible = line.visible = dot.visible = false;
  return { g, js, bs, glove, mat, cuff, line, dot, pos: V(0, 1, 0), last: V(), vel: V(), dir: V(0, 0, -1), quat: new THREE.Quaternion(), joints: null, ok: false, down: [], orb: null };
});
G.vrHand = i => G.vr && VH[i].ok ? VH[i].pos.clone() : G.vr ? rig.localToWorld(headL.p.clone().add(V(i ? .2 : -.2, -.35, -.35).applyQuaternion(headL.q))) : G.me.avatar.handWorld(i);
const handAim = i => ({ o: G.vrHand(i).addScaledVector(VH[i].dir, .1), d: VH[i].dir.clone() });
G.pulse = (i, a, ms) => { try { src[i]?.gamepad?.hapticActuators?.[0]?.pulse(a, ms); } catch { } }; G.haptic = (a, ms) => { G.pulse(0, a, ms); G.pulse(1, a, ms); };
const M4 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), S1 = V();
async function enterVR() {
  unlock(); try { session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', 'bounded-floor'] }); } catch (e) { $('vrnote').textContent = 'The headset refused to start VR. ' + (e?.message || ''); return; }
  endHold(); G.vr = true; sun.castShadow = false; renderer.xr.setFramebufferScaleFactor(1); await renderer.xr.setSession(session); partMat.uniforms.h.value = 1100; hubAlign = true; if (G.me) rigYaw = G.me.yaw; $('paused').hidden = true; redraw();
  session.addEventListener('end', () => { G.vr = false; G.handsOn = false; session = null; sun.castShadow = true; rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); camera.position.set(0, 0, 0); for (const h of VH) h.g.visible = h.line.visible = h.dot.visible = false; if (G.me) G.me.pose = null; resetHands(); redraw(); size(); });
}
function vrPose(frame) {
  const ref = renderer.xr.getReferenceSpace(), vp = frame.getViewerPose(ref); if (!vp) return false; const t = vp.transform; headL.p.set(t.position.x, t.position.y, t.position.z); headL.q.set(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w); const f = V(0, 0, -1).applyQuaternion(headL.q); if (Math.hypot(f.x, f.z) > .15) headL.yaw = Math.atan2(-f.x, -f.z);
  const was = G.handsOn; src[0] = src[1] = null; let any = false; for (const s of session.inputSources) { const i = s.handedness === 'left' ? 0 : s.handedness === 'right' ? 1 : -1; if (i < 0) continue; if (!src[i] || s.hand) src[i] = s; if (s.hand) any = true; } G.handsOn = any; if (was !== any) { redraw(); resetHands(); } return true;
}
function vrHands(frame, dt) {
  const ref = renderer.xr.getReferenceSpace(); rig.updateMatrixWorld(true); const ch = CHARS[G.me?.char || G.charId];
  VH.forEach((h, i) => {
    const s = src[i]; h.joints = null; h.ok = false; h.g.visible = false; if (!s) return; h.mat.color.set(ch.skin); h.cuff.color.set(ch.color);
    const ray = s.targetRaySpace && frame.getPose(s.targetRaySpace, ref); if (ray) { const o = ray.transform; Q1.set(o.orientation.x, o.orientation.y, o.orientation.z, o.orientation.w); h.dir.set(0, 0, -1).applyQuaternion(Q1).applyQuaternion(rig.quaternion); h.ro = rig.localToWorld(V(o.position.x, o.position.y, o.position.z)); }
    if (s.hand) {
      const J = {}; let n = 0; for (const name of JN) { const sp = s.hand.get(name), p = sp && frame.getJointPose(sp, ref); if (!p) continue; const q = p.transform.position; J[name] = rig.localToWorld(V(q.x, q.y, q.z)); J[name].r = p.radius || .008; n++; } if (n < 25) return; h.joints = J; h.ok = true; h.pos.copy(J['middle-finger-phalanx-proximal']).lerp(J.wrist, .4); h.glove.visible = false; h.js.visible = h.bs.visible = true;
      let b = 0; JN.forEach((nme, k) => { const p = J[nme], r = Math.max(.007, p.r) * (nme === 'wrist' ? .9 : 1); h.js.setMatrixAt(k, M4.compose(p, Q1.identity(), S1.setScalar(r))); if (!k) return; const from = /metacarpal/.test(nme) ? J.wrist : J[JN[k - 1]], v = p.clone().sub(from), l = v.length() || .001; h.bs.setMatrixAt(b++, M4.compose(from.clone().lerp(p, .5), Q1.setFromUnitVectors(UP, v.divideScalar(l)), S1.set(r * .95, l, r * .95))); }); h.js.instanceMatrix.needsUpdate = h.bs.instanceMatrix.needsUpdate = true; h.g.visible = true; h.g.position.set(0, 0, 0); h.g.quaternion.identity();
    } else if (s.gripSpace) { const p = frame.getPose(s.gripSpace, ref); if (!p) return; const o = p.transform; h.pos.copy(rig.localToWorld(V(o.position.x, o.position.y, o.position.z))); h.quat.set(o.orientation.x, o.orientation.y, o.orientation.z, o.orientation.w).premultiply(rig.quaternion); h.ok = true; h.js.visible = h.bs.visible = false; h.glove.visible = true; h.g.visible = true; h.g.position.copy(h.pos); h.g.quaternion.copy(h.quat); }
    const loc = h.pos.clone().sub(rig.position); if (dt > 0) h.vel.lerp(loc.clone().sub(h.last).divideScalar(Math.max(dt, .005)), .6); h.last.copy(loc);
  });
}
const edge = (h, i, v) => { const w = h.down[i]; h.down[i] = v; return v && !w; };
function vrInput(dt) {
  const m = G.me, out = { move: V(), jump: false, block: false }; let used = [false, false], board = false;
  // point at boards
  let hov = null; VH.forEach((h, i) => { h.line.visible = h.dot.visible = false; if (!h.ok || !h.ro) return; const b = pickBoard(boards(), h.ro, h.dir, G.mode === 'hub' ? 12 : 6); if (!b) return; board = true; h.line.visible = h.dot.visible = true; h.line.position.copy(h.ro); h.line.quaternion.setFromUnitVectors(V(0, 0, -1), h.dir); h.line.scale.set(1, 1, b.d); h.dot.position.copy(b.p); const pr = h.joints ? read(n => h.joints[n], i).pinch : src[i]?.gamepad?.buttons[0]?.value > .5; const e = edge(h, 'sel', pr); used[i] = true; if (b.id) { hov = hov || b; if (e) press(b.id); } }); hover(hov); if (G.mode !== 'game' || !G.me) return out;
  const hands = VH.map((h, i) => h.joints && !used[i] ? read(n => h.joints[n], i) : null), headW = rig.localToWorld(headL.p.clone()), hf = V(0, 0, -1).applyQuaternion(headL.q).applyQuaternion(rig.quaternion);
  if (G.handsOn) { const g = gestures(dt, hands, { p: headW, f: hf, base: rig.position }); out.block = !!g.block; if (g.move) out.move.copy(g.move).multiplyScalar(.8); out.jump = !!g.jump && !(vrInput.j > 0); vrInput.j = g.jump ? .6 : (vrInput.j || 0) - dt; return out; }
  VH.forEach((h, i) => { const gp = src[i]?.gamepad; if (!gp || !h.ok) return; const b = k => (gp.buttons[k]?.value || 0) > .55, ax = gp.axes[2] ?? 0, ay = gp.axes[3] ?? 0;
    const tr = edge(h, 0, b(0)), sq = edge(h, 1, b(1)); if (m.war) { if (tr && i === 1) mash(); return; } if (hold?.from === i && !h.down[hold.slot % 2]) letGo(hold.slot); if (tr && !used[i]) press4(i * 2, i); if (sq) press4(i * 2 + 1, i);
    if (i === 0) { const yaw = rigYaw + headL.yaw, L = Math.hypot(ax, ay); if (L > .15) out.move.copy(fwd(yaw).multiplyScalar(-ay)).add(V(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(ax)); if (b(4)) out.block = true; if (edge(h, 5, b(5))) leave(); if (edge(h, 3, b(3))) dashVR(out.move); }
    else { if (Math.abs(ax) > .7 && !turned) { turned = true; rigYaw -= Math.sign(ax) * Math.PI / 4; } else if (Math.abs(ax) < .4) turned = false; if (edge(h, 4, b(4))) out.jump = true; if (edge(h, 5, b(5))) { if (!awaken(m) && !m.awake) { toast('Awakening bar is not full yet', 1.2); sfx('no'); } } }
    if (G.me && hold?.hand !== i && h.vel.length() > 2) vrPunch(m, h.pos.clone().addScaledVector(h.vel.clone().normalize(), .05), h.vel, i); });
  if (VH[0].ok && VH[1].ok) { const f = hf.clone().setY(0).normalize(), r = V(-f.z, 0, f.x), a = VH[0].pos, b = VH[1].pos; if (a.clone().sub(b).dot(r) > .06 && a.distanceTo(b) < .42 && a.y > headW.y - .65 && a.clone().sub(headW).dot(f) > .1) out.block = true; } return out;
}
const dashVR = w => { const m = G.me; if (!free(m) || m.dcd > 0 || m.en < 8) return; m.en -= 8; m.dcd = 1; m.fling = { v: (w.lengthSq() > .1 ? w.clone().normalize() : fwd(m.yaw)).multiplyScalar(15), t: .2 }; sfx('whoosh', m.pos, .6); };

/* ================= movement ================= */
function physics(e, dt, w, jump, speed) {
  for (const k of ['counter', 'lock', 'safe', 'stun', 'fl', 'pcd', 'dcd', 'fast', 'slow']) e[k] = Math.max(0, (e[k] || 0) - dt); for (let i = 0; i < 4; i++) e.cd[i] = Math.max(0, e.cd[i] - dt); e.hcd[0] -= dt; e.hcd[1] -= dt; e.held = !!e.grab;
  if (e.path) { const p = e.path; p.t += dt; const k = Math.min(1, p.t / p.d); e.pos.lerpVectors(p.a, p.b, k); e.pos.y = lerp(p.a.y, p.b.y, k) + 4 * p.h * k * (1 - k); e.vel.set(0, 0, 0); e.ground = false; if (k >= 1) { e.path = null; e.ground = true; } return; }
  if (e.grab) { const g = e.grab, b = G.ents.get(g.by); g.t -= dt; if (!b || b.dead || g.t <= 0) e.grab = null; else { const to = b.pos.clone().addScaledVector(fwd(b.yaw), 1.45); to.y += g.up || .12; e.pos.lerp(to, damp(26, dt)); e.vel.set(0, 0, 0); e.ground = false; e.yaw = b.yaw + Math.PI; return; } }
  if (e.suck) {                                            // carried around inside a Pull Max sphere
    const f = [...G.orbs].find(o => o.by === e.suck.by && !o.linger && !o.gone); e.suck.t -= dt;
    if (!f || e.dead || e.suck.t <= 0) e.suck = null;
    else { const to = f.o.pos.clone(); to.y = Math.max(0, to.y - 1); e.vel.copy(to.sub(e.pos)).multiplyScalar(17).clampLength(0, 32); e.fling = null; e.ground = false; e.held = true; moveBody(e.pos, e.vel, dt); return; }
  }
  const move = V(); if (!e.dead && !(e.stun > 0) && !(e.fl > 0)) move.copy(w); let sp = speed * (e.fast > 0 ? 1.6 : 1) * (e.slow > 0 ? .5 : 1) * (e.block ? .4 : 1) * (e.lock > 0 && !e.auto ? .35 : 1);
  if (e.rooted || e.war) { move.set(0, 0, 0); jump = false; }
  if (e.auto && !e.dead && !(e.stun > 0)) { e.auto.t -= dt; if (e.auto.t <= 0) e.auto = null; else { move.copy(fwd(e.yaw)); sp = e.auto.sp; } }
  if (e.stick) { const t = G.ents.get(e.stick.id); e.stick.t -= dt; if (!t || t.dead || e.stick.t <= 0) e.stick = null; else { const v = t.pos.clone().sub(e.pos).setY(0), d = v.length(); if (!G.vr && d > .3) look.yaw += Math.atan2(Math.sin(Math.atan2(-v.x, -v.z) - look.yaw), Math.cos(Math.atan2(-v.x, -v.z) - look.yaw)) * damp(12, dt); if (d > 1.35) { move.copy(v.normalize()); sp = Math.min(15, (d - 1.2) * 14); } else move.set(0, 0, 0); } }
  if (e.fling) { e.fling.t -= dt; e.vel.x = e.fling.v.x; e.vel.z = e.fling.v.z; if (e.fling.v.y) e.vel.y = e.fling.v.y; if (e.fling.t <= 0) { e.fling = null; e.vel.multiplyScalar(.25); } }
  else { const a = e.fl > 0 ? (e.ground ? 3 : .6) : e.ground ? 14 : 5; e.vel.x = lerp(e.vel.x, move.x * sp, damp(a, dt)); e.vel.z = lerp(e.vel.z, move.z * sp, damp(a, dt)); }
  if (jump && e.ground && !e.dead && !(e.stun > 0)) { e.vel.y = 9.4; e.ground = false; } e.vel.y -= 23 * dt; const hs = Math.hypot(e.vel.x, e.vel.z), r = moveBody(e.pos, e.vel, dt); e.ground = r.ground;
  if (r.wall && hs > 12 && e.fl > 0) { boom(e.pos.clone().add(V(e.vel.x, 0, e.vel.z).normalize().multiplyScalar(.9)).setY(e.pos.y + 1), 1.4); e.vel.x *= .55; e.vel.z *= .55; applyHit(e, { d: 4, m: 'wall' }, e.lastBy); sfx('thud', e.pos); }
}
function vitals(e, dt) {
  if (e.dead) return; e.en = Math.min(100, e.en + (e.block ? -7 : 11) * dt); if (G.time - e.hurt > 6) e.hp = Math.min(100, e.hp + 3 * dt); if (e.en <= 0) { e.en = 0; e.block = false; }
  if (e.awake) { if (!e.war && !e.charge) e.awT -= dt; e.aw = Math.max(0, e.awT / 40 * 100); if (e.char === 'jackpot') e.hp = Math.min(100, e.hp + 2.5 * dt); if (e.awT <= 0) { e.awake = false; e.aw = 0; e.cd = [1, 1, 1, 1]; toast('Awakening over', 1.5); resetHands(); } } else e.aw = Math.min(100, e.aw + .5 * dt);
}
// The dummy turns slowly, so you can get behind it.
function runDummy(d, dt) {
  if (d.dead) { d.deadT += dt; d.vel.multiplyScalar(.9); if (d.deadT > 2.5) { d.dead = false; d.hp = d.prev = 100; d.pos.set(0, 0, 0); d.vel.set(0, 0, 0); d.fl = d.stun = 0; d.grab = d.suck = null; ring(V(0, .1, 0), UP, 0xffd23f, .3, 2.5, .5); } return; }
  const calm = G.time - d.hurt > 4, home = V(-d.pos.x, 0, -d.pos.z), w = V(); if (calm && home.length() > .3) w.copy(home).normalize(); if (calm) d.hp = Math.min(100, d.hp + 10 * dt); let n = null, bd = 99; for (const e of G.ents.values()) if (!e.isDummy && !e.dead) { const q = e.pos.distanceTo(d.pos); if (q < bd) { bd = q; n = e; } } if (!d.grab) { const a = w.lengthSq() ? Math.atan2(-w.x, -w.z) : n ? Math.atan2(d.pos.x - n.pos.x, d.pos.z - n.pos.z) : d.yaw; if (!(d.fl > 0) && G.time - d.hurt > .8) d.yaw += clamp(Math.atan2(Math.sin(a - d.yaw), Math.cos(a - d.yaw)), -1.3 * dt, 1.3 * dt); } physics(d, dt, w, false, 3);
}

/* ================= main loop ================= */
function size() { if (renderer.xr.isPresenting) return; renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); partMat.uniforms.h.value = innerHeight * renderer.getPixelRatio() * .8; } addEventListener('resize', size);
$('flip').onclick = () => { view = 1 - view; $('flip').textContent = view ? 'Show fighters' : 'Show lobbies'; };
let last = 0, sendT = 0, bob = 0, eyeY = EYE; const shake = V();
function step(now, frame) {
  const dt = Math.min(.05, Math.max(.001, (now - last) / 1000)); last = now; G.time += dt; if (G.toastT > 0) G.toastT -= dt; for (const f of G.feed) f[1] -= dt; while (G.feed.length && G.feed[0][1] <= 0) G.feed.shift();
  const vr = G.vr && frame && vrPose(frame), me = G.me; let inp = { move: V(), jump: false, block: false };
  if (vr) { rig.rotation.set(0, rigYaw, 0); if (!me) { if (hubAlign) { hubAlign = false; rigYaw = -headL.yaw; rig.rotation.y = rigYaw; hubOff.set(headL.p.x, 0, headL.p.z).applyAxisAngle(UP, rigYaw); } rig.position.copy(HUB).sub(hubOff); } vrHands(frame, dt); inp = vrInput(dt); }
  else if (G.mode === 'game' && me) { inp.move = wish(); inp.jump = !!keys.Space; inp.block = !!keys.KeyF; if (clicked) { clicked = false; const h = pickBoard([swapB], camPos(), camDir(), 13); if (h?.id && me.pos.distanceTo(h.p) < 7) press(h.id); else punch(me); } }
  if (G.mode === 'game' && G.me) {
    const m = G.me; if (vr) { m.yaw = rigYaw + headL.yaw; const q = headL.p.clone().sub(lastHead).setY(0).applyAxisAngle(UP, rigYaw); if (q.length() < .5 && !m.grab && !m.path) moveBody(m.pos, V(q.x, 0, q.z).divideScalar(dt), dt); lastHead.copy(headL.p); } else { if (m.track) { const e = G.ents.get(m.track.id), k = damp(14, dt); m.track.t -= dt; if (!e || m.track.t <= 0) { m.track = null; look.pitch = Math.min(look.pitch, .1); } else { const v = mid(e).sub(m.pos).add(V(0, -EYE, 0)), H = Math.hypot(v.x, v.z); if (H > .4) look.yaw += Math.atan2(Math.sin(Math.atan2(-v.x, -v.z) - look.yaw), Math.cos(Math.atan2(-v.x, -v.z) - look.yaw)) * k; look.pitch = lerp(look.pitch, clamp(Math.atan2(v.y, H), -.9, 1), k); } } if (!m.grab) m.yaw = look.yaw; } m.pitch = vr ? 0 : look.pitch;
    m.block = inp.block && canAct(m) && !(m.lock > 0) && m.en > 1; physics(m, dt, inp.move, inp.jump, 6.8); tickChamber(m, dt); if (!vr && m.grab) look.yaw += Math.atan2(Math.sin(m.yaw - look.yaw), Math.cos(m.yaw - look.yaw)) * damp(6, dt); vitals(m, dt);
    if (m.awake && !m.wasA) awakenFx(m); m.wasA = m.awake; if (m.dead) { m.deadT += dt; if (m.deadT > 3.2) spawn(m); }
    if (G.dummy) { if (captain() || G.lobby < 0) G.dummy.own = true; if (G.dummy.own) runDummy(G.dummy, dt); }
    if (vr) { rig.rotation.set(0, rigYaw, 0); rig.position.copy(m.pos).sub(V(headL.p.x, 0, headL.p.z).applyAxisAngle(UP, rigYaw)); if (m.dead) rig.position.y -= .9; vrHands(frame, 0); const inv = p => p.clone().sub(m.pos).applyAxisAngle(UP, -m.yaw); m.pose = { h: V(0, headL.p.y, 0), q: new THREE.Quaternion().setFromAxisAngle(UP, -headL.yaw).multiply(headL.q), l: inv(G.vrHand(0)), r: inv(G.vrHand(1)) }; }
    for (const e of G.ents.values()) {
      e.animT += dt; if (e.animT > e.animD) e.anim = '';
      if (!e.own) { const d = e.pos.distanceTo(e.tp); d > 7 ? e.pos.copy(e.tp) : e.pos.lerp(e.tp, damp(15, dt)); e.yaw += Math.atan2(Math.sin(e.tyaw - e.yaw), Math.cos(e.tyaw - e.yaw)) * damp(15, dt); e.aimSeen = fwd(e.yaw).multiplyScalar(Math.cos(e.pitch)).setY(Math.sin(e.pitch)); if (e.tpose) { const k = damp(18, dt); e.pose.h.lerp(e.tpose.h, k); e.pose.q.slerp(e.tpose.q, k); e.pose.l.lerp(e.tpose.l, k); e.pose.r.lerp(e.tpose.r, k); } if (e.isDummy && captain()) e.own = true; if (!e.isDummy && performance.now() - e.seen > 9000) { net.gone(e.id); continue; } }
      if (e.hp < e.prev - .8) { e.avatar.fl = 1; e.wobble = Math.min(.6, (e.prev - e.hp) * .04 + .1); if (e.prev - e.hp >= 1) floatText(mid(e).setY(e.pos.y + 1.9), String(Math.round(e.prev - e.hp)), e === m ? '#ff6b4a' : '#fff'); } e.prev = e.hp;
      e.fp = !vr && e === m; e.avatar.root.visible = !(vr && e === m); e.avatar.update(dt, e); if (e.avatar.tag) { e.avatar.tag.visible = e !== m && !e.dead; e.avatar.label(e.name, e.hp, e.awake); }
      if (!e.own && e.orbs) for (const i of [0, 1]) if (e.orbs & (i + 1) || e.orbs & 4 && i) { const p = e.avatar.handWorld(i); burst(p, e.orbs & 4 ? 0xa63dff : i ? CHARS[e.char].accent : CHARS[e.char].color, 1, .4, .5, .12); }
    }
    if ((sendT += dt) > .07) { sendT = 0; net.flush(pack(m)); }
  } else if (vr) lastHead.copy(headL.p);
  if (G.mode === 'hub') { pickB.tick(dt); lobB.tick?.(dt); } else if (G.me && G.me.pos.distanceTo(swapB.root.position) < 16) swapB.tick(dt);
  G.again = G.mode === 'game' && G.me && again(G.me) ? CHARS[G.me.char].base.findIndex(q => q.id === 'double') : -1; runHold(dt); G.cam = camera.position; G.camQ = camera.quaternion; updateWorld(dt); updateFx(dt); G.shake = Math.max(0, G.shake - dt * 1.6);
  if (!vr && !G.vr) {
    const c = camera; if (G.mode === 'hub' || !G.me) { const wide = innerWidth / innerHeight > 1.25, half = Math.tan(25 * Math.PI / 180) * c.aspect; if (c.fov !== 50) { c.fov = 50; c.updateProjectionMatrix(); } $('flip').hidden = wide; const px = wide ? .02 : view ? 2.32 : -1.6, need = wide ? 3.95 / half : (view ? 1.6 : 2.1) / half, z = -3.3 + Math.max(3.75, need); const mx = wide ? (mouse.x / innerWidth - .5) * .25 : 0; c.position.lerp(V(px + mx, 1.72, z).add(HUB), c.userData.hub ? damp(8, dt) : 1); c.userData.hub = true; c.lookAt(HUB.x + px + mx * .4, HUB.y + 1.62, HUB.z - 3.4); hover(hubRay()); renderer.domElement.style.cursor = hubRay()?.id ? 'pointer' : 'default'; }
    else { c.userData.hub = false; if (c.fov !== 74) { c.fov = 74; c.updateProjectionMatrix(); } renderer.domElement.style.cursor = 'none'; if (keys.KeyE) look.yaw -= 2.2 * dt; const m = G.me, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(look.pitch, look.yaw, 0, 'YXZ')), sp = m.ground ? Math.min(1, Math.hypot(m.vel.x, m.vel.z) / 7) : 0; bob += dt * 10.5 * sp; eyeY = lerp(eyeY, m.dead ? .45 : EYE, damp(8, dt)); shake.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(G.shake * .09); c.position.copy(m.pos).add(V(0, eyeY + Math.abs(Math.sin(bob)) * .035 * sp, 0)).add(shake); c.quaternion.copy(q); hover(pickBoard([swapB], camPos(), camDir(), 13)); }
  }
  sky.position.copy(vr ? rig.position : camera.position); if (vr) { rig.updateMatrixWorld(true); vrHud(dt, rig.localToWorld(headL.p.clone()), headL.q.clone().premultiply(rig.quaternion)); } else panel.visible = veil.visible = false; drawHud(); renderer.render(scene, camera);
}

/* ================= start ================= */
G.charId = IDS.includes(store.get('bonk-char')) ? store.get('bonk-char') : 'bonkest'; G.name = (store.get('bonk-name') || 'Player ' + Math.floor(rand(100, 999))).slice(0, 14); $('name').value = G.name; $('name').oninput = e => { G.name = e.target.value.trim().slice(0, 14) || 'Player'; store.set('bonk-name', G.name); }; $('name').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('vr').onclick = enterVR; (async () => { let ok = false; try { ok = !!await navigator.xr?.isSessionSupported('immersive-vr'); } catch { } $('vr').hidden = !ok; if (!ok) $('vrnote').textContent = /Quest|OculusBrowser/i.test(navigator.userAgent) ? 'VR is blocked on this page. Open the game from its own https link to play in the headset.' : ''; })();
size(); redraw(); Promise.all([document.fonts?.load('40px "Lilita One"'), document.fonts?.load('500 30px Rubik')]).catch(() => { }).then(redraw); setTimeout(redraw, 2500);
renderer.setAnimationLoop((t, f) => { try { step(t, f); } catch (e) { if (!step.err) { step.err = 1; console.error(e); } } }); net.start();
window.__game = { G, _H, cast, awaken, hit, net, enter, leave, press, look, keys, step, camera, read, gestures, MOVES, renderer, handAim, deskAim, headL, VH };

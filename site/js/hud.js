import * as THREE from 'three';
import { G, V, clamp } from './util.js';
import { CHARS, KEYS, PADS, AWAKE_TIME } from './chars.js';
import { progress } from './hands.js';

const $ = i => document.getElementById(i);
const slots = [...document.querySelectorAll('.move')].map(e => ({ e, n: e.querySelector('b'), c: e.querySelector('i'), t: e.querySelector('u') }));
const set = (el, k, v) => { const p = '_' + k; if (el[p] !== v) { el[p] = v; k === 'text' ? el.textContent = v : k === 'w' ? el.style.transform = `scaleX(${v})` : el.classList.toggle(k, v); } };
const data = () => { const m = G.me, c = CHARS[m.char], S = m.awake ? c.awk : c.base; return { m, c, S, aw: m.awake ? m.awT / AWAKE_TIME : m.aw / 100 }; };

// one meter for charging a chamber and for a chamber war
const meter = m => { if (m.war) { const foe = Math.max(0, ...m.war.ids.filter(i => i !== m.id).map(i => G.ents.get(i)?.warN || 0)), n = m.war.n; return { title: 'Chamber war!', k: (n + 2) / (n + foe + 4), text: m.war.t <= 0 ? 'Time!' : G.vr ? (G.handsOn ? 'Open and close your hands fast!' : 'Mash the right trigger!') : 'Mash Space!', war: true, left: Math.max(0, m.war.t) }; } if (m.charge) return { title: 'Charging your chamber', k: 1 - m.charge.t / 2, text: "Don't get hit" }; return null; };
export function drawHud() {
  const on = G.mode === 'game' && G.me && !G.vr; document.body.classList.toggle('game', !!on); if (!on) return; const { m, c, S, aw } = data();
  set($('hp'), 'w', +(m.hp / 100).toFixed(3)); set($('en'), 'w', +(m.en / 100).toFixed(3)); set($('aw'), 'w', +aw.toFixed(3)); set($('hpn'), 'text', String(Math.ceil(m.hp))); set($('enn'), 'text', String(Math.floor(m.en)));
  set($('awt'), 'text', m.awake ? c.awkName : m.aw >= 100 ? 'Press G to awaken' : 'Awakening'); set($('awbox'), 'ready', !m.awake && m.aw >= 100); set($('awbox'), 'on', m.awake);
  slots.forEach((s, i) => { const q = S[i], cd = m.cd[i]; set(s.n, 'text', q.name); set(s.c, 'w', +clamp(cd / q.cd, 0, 1).toFixed(2)); set(s.t, 'text', G.again === i ? 'AGAIN' : cd > 0 ? cd.toFixed(cd < 1 ? 1 : 0) : ''); set(s.e, 'dim', cd > 0 || (!m.awake && m.en < q.cost)); set(s.e, 'awake', m.awake); set(s.e, 'held', G.holding === i || G.again === i); set(s.e, 'again', G.again === i); });
  set($('toast'), 'text', G.toastT > 0 ? G.toastText : ''); $('blind').style.opacity = m.stun > 0 ? 1 : 0; set($('ko'), 'text', m.dead ? 'Knocked out' + (m.lastBy && G.ents.get(m.lastBy) ? ' by ' + G.ents.get(m.lastBy).name : '') : m.stun > 0 ? 'Stopped' : '');
  const w = meter(m), W = $('war'); W.hidden = !w; if (w) { set($('wt'), 'text', w.title + (w.war ? '  ' + w.left.toFixed(1) : '')); set($('wb'), 'w', +w.k.toFixed(3)); set($('wp'), 'text', w.text); set(W, 'clash', !!w.war); }
  const f = G.feed.slice(-4).map(x => x[0]).join('\n'); set($('feed'), 'text', f);
  set($('score'), 'text', [...G.ents.values()].filter(e => !e.isDummy).sort((a, b) => b.kills - a.kills).map(e => `${e.name}  ${e.kills}`).join('\n'));
}

/* The same HUD for the headset: a panel low in your view. */
const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 400; const g = cv.getContext('2d'), tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
export const panel = new THREE.Mesh(new THREE.PlaneGeometry(.78, .305), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); panel.renderOrder = 60; panel.visible = false;
export const veil = new THREE.Mesh(new THREE.SphereGeometry(.4, 16, 12), new THREE.MeshBasicMaterial({ color: 0x02030a, side: THREE.BackSide, transparent: true, depthTest: false })); veil.renderOrder = 50; veil.visible = false;
const T = '"Lilita One",Impact,sans-serif', bar = (x, y, w, h, k, col) => { g.fillStyle = '#14202c'; g.beginPath(); g.roundRect(x, y, w, h, 9); g.fill(); if (k > .01) { g.fillStyle = col; g.beginPath(); g.roundRect(x + 4, y + 4, Math.max(8, (w - 8) * clamp(k, 0, 1)), h - 8, 6); g.fill(); } };
const tt = (s, x, y, z, c, a = 'center', m) => { g.font = `${z}px ${T}`; g.textAlign = a; g.lineJoin = 'round'; g.lineWidth = z * .22; g.strokeStyle = '#14202c'; g.strokeText(s, x, y, m); g.fillStyle = c; g.fillText(s, x, y, m); }; let acc = 0;
const wc = document.createElement('canvas'); wc.width = 800; wc.height = 260; const wg = wc.getContext('2d'), wx = new THREE.CanvasTexture(wc); wx.colorSpace = THREE.SRGBColorSpace;
export const warP = new THREE.Mesh(new THREE.PlaneGeometry(.72, .234), new THREE.MeshBasicMaterial({ map: wx, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); warP.renderOrder = 61; warP.visible = false; warP.position.set(0, .36, 0); panel.add(warP);
const g2 = c => ({ tt: (s, x, y, z, col) => { c.font = `${z}px ${T}`; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = z * .22; c.strokeStyle = '#14202c'; c.strokeText(s, x, y, 780); c.fillStyle = col; c.fillText(s, x, y, 780); }, bar: (x, y, w, h, k, col, bg) => { c.fillStyle = bg; c.beginPath(); c.roundRect(x, y, w, h, 14); c.fill(); c.fillStyle = col; c.beginPath(); c.roundRect(x + 5, y + 5, Math.max(12, (w - 10) * clamp(k, 0, 1)), h - 10, 10); c.fill(); } });
export function vrHud(dt, headP, headQ) {
  panel.visible = G.vr && G.mode === 'game' && !!G.me; veil.visible = G.vr && G.me?.stun > 0; if (veil.visible) veil.position.copy(headP); if (!panel.visible) return;
  const to = headP.clone().add(V(0, -.36, -.95).applyQuaternion(headQ)); if (panel.position.distanceTo(to) > 1.5) panel.position.copy(to); panel.position.lerp(to, 1 - Math.exp(-14 * dt)); panel.quaternion.slerp(headQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -.32)), 1 - Math.exp(-14 * dt));
  if ((acc += dt) < .08) return; acc = 0; const { m, c, S, aw } = data(); g.clearRect(0, 0, 1024, 400);
  if (G.toastT > 0) tt(G.toastText, 512, 40, 40, '#ffd23f', 'center', 1000); else if (m.dead) tt('Knocked out', 512, 40, 44, '#ff6b4a'); else if (m.stun > 0) tt('Stopped', 512, 40, 44, '#cdefff'); else if (G.feed.length) tt(G.feed.at(-1)[0], 512, 38, 30, '#fff3d6', 'center', 1000);
  bar(12, 64, 494, 46, m.hp / 100, m.hp > 30 ? '#59d36b' : '#ff4a4a'); tt('HP ' + Math.ceil(m.hp), 30, 99, 32, '#fff', 'left'); bar(518, 64, 494, 46, m.en / 100, '#3fb8ff'); tt('Energy ' + Math.floor(m.en), 536, 99, 32, '#fff', 'left');
  const full = !m.awake && m.aw >= 100; bar(12, 122, 1000, 50, aw, m.awake || full ? '#ffd23f' : '#ff8a3a'); tt(m.awake ? c.awkName : full ? (G.handsOn ? 'Awaken: left palm on right fist' : 'Press B to awaken') : 'Awakening', 512, 160, 34, '#fff');
  S.forEach((q, i) => { const x = 12 + i * 252, w = 244, cd = m.cd[i], bad = cd > 0 || (!m.awake && m.en < q.cost), p = G.again === i ? 1 : G.handsOn ? progress(i) : G.holding === i ? 1 : 0; g.fillStyle = m.awake ? '#4a3a12' : '#1f4652'; g.globalAlpha = bad ? .72 : .96; g.beginPath(); g.roundRect(x, 186, w, 200, 18); g.fill(); g.globalAlpha = 1; if (cd > 0) { g.fillStyle = 'rgba(8,16,22,.7)'; const h = 200 * clamp(cd / q.cd, 0, 1); g.beginPath(); g.roundRect(x, 386 - h, w, h, 18); g.fill(); } if (p > 0) { g.fillStyle = c.color; g.beginPath(); g.roundRect(x + 14, 360, (w - 28) * p, 14, 7); g.fill(); } if (p > 0) { g.strokeStyle = c.color; g.lineWidth = 6; g.beginPath(); g.roundRect(x + 3, 189, w - 6, 194, 16); g.stroke(); }
    tt(q.name, x + w / 2, 258, 42, bad ? '#a9c0be' : '#fff3d6', 'center', w - 20); tt(G.again === i ? 'AGAIN!' : cd > 0 ? cd.toFixed(1) : G.handsOn ? q.sign : PADS[i], x + w / 2, 322, 32, cd > 0 ? '#ff8a6a' : '#ffd23f', 'center', w - 20); });
  tx.needsUpdate = true; const w = meter(m); warP.visible = !!w; if (w) { wg.clearRect(0, 0, 800, 260); const o = g2(wg); o.tt(w.title + (w.war ? '  ' + w.left.toFixed(1) : ''), 400, 62, 60, w.war ? '#ffd23f' : '#fff3d6'); o.bar(20, 90, 760, 66, w.k, w.war ? '#ff3d52' : '#8ce6ff', w.war ? '#2f8cff' : '#14202c'); o.tt(w.text, 400, 222, 50, '#fff'); wx.needsUpdate = true; }
}

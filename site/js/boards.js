import * as THREE from 'three';
import { V, G } from './util.js';
import { CHARS, IDS, KEYS, PADS } from './chars.js';
import { Avatar } from './avatar.js';
import { net, LOBBIES, MAX } from './net.js';

// Boards are real objects in the world: you point at them with the mouse, a
// controller or your hand, and press.
const INK = '#14303a', DEEP = '#0e2229', CREAM = '#fff3d6', DIM = '#a9c0be', CORAL = '#ff6b4a', BUTTER = '#ffd23f';
const TITLE = '"Lilita One",Impact,sans-serif', BODY = 'Rubik,system-ui,sans-serif';
const rr = (g, x, y, w, h, r, f) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (f) { g.fillStyle = f; g.fill(); } };
const text = (g, s, x, y, size, col, font = BODY, al = 'left', max) => { g.font = `${font === TITLE ? '' : '500 '}${size}px ${font}`; g.textAlign = al; g.fillStyle = col; g.fillText(s, x, y, max); };
function wrap(g, s, x, y, w, size, col, lh = size * 1.2, lines = 2) { g.font = `500 ${size}px ${BODY}`; g.fillStyle = col; g.textAlign = 'left'; let l = '', n = 0; for (const q of s.split(' ')) { const t = l ? l + ' ' + q : q; if (g.measureText(t).width > w && l && n < lines - 1) { g.fillText(l, x, y + n++ * lh); l = q; } else l = t; } g.fillText(l, x, y + n * lh, w); }

class Board {
  constructor(w, h, px, draw) {
    this.w = w; this.h = h; this.k = px / w; this.draw = draw; this.regions = []; this.hover = null;
    const c = this.c = document.createElement('canvas'); c.width = px; c.height = Math.round(h * this.k); this.g = c.getContext('2d'); this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.root = new THREE.Group(); this.face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false })); this.face.userData.board = this; this.root.add(this.face);
    const wood = new THREE.MeshLambertMaterial({ color: 0xcf6f54 }), post = new THREE.MeshLambertMaterial({ color: 0x7a4a34 }), B = (x, y, z, a, b, d, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(a, b, d), m); q.position.set(x, y, z); this.root.add(q); };
    B(0, h / 2 + .05, -.03, w + .22, .1, .14, wood); B(0, -h / 2 - .05, -.03, w + .22, .1, .14, wood); B(-w / 2 - .05, 0, -.03, .1, h, .14, wood); B(w / 2 + .05, 0, -.03, .1, h, .14, wood); B(0, 0, -.05, w, h, .06, post); for (const s of [-1, 1]) B(s * w * .38, -h / 2 - .4, -.1, .12, .8, .12, post);
  }
  redraw() { this.regions = []; this.draw(this.g, this.c.width, this.c.height, this); this.tex.needsUpdate = true; }
  btn(id, x, y, w, h) { this.regions.push({ id, x, y, w, h }); return this.hover === id; }
  at(uv) { const x = uv.x * this.c.width, y = (1 - uv.y) * this.c.height; return this.regions.find(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)?.id || null; }
}

export function fighterBoard(inMatch) {
  const b = new Board(3.8, 2.85, 1500, (g, W, H, B) => {
    g.fillStyle = INK; g.fillRect(0, 0, W, H); text(g, 'Pick your fighter', 44, 84, 66, CREAM, TITLE);
    if (inMatch) { const h = B.btn('leave', W - 330, 24, 290, 74); rr(g, W - 330, 24, 290, 74, 14, h ? CORAL : '#24505c'); text(g, 'Leave match', W - 185, 74, 36, CREAM, TITLE, 'center'); }
    IDS.forEach((id, i) => {
      const c = CHARS[id], x = 40 + i * 480, y = 116, w = 460, h = 486, on = G.charId === id, hv = B.btn('char:' + id, x, y, w, h);
      rr(g, x, y, w, h, 22, on ? c.color : hv ? '#2c6170' : '#1f4652'); if (on) { rr(g, x + 10, y + 84, w - 20, h - 94, 14, 'rgba(14,34,41,.32)'); } else rr(g, x + 10, y + 84, w - 20, h - 94, 14, DEEP);
      text(g, c.name, x + w / 2, y + 60, 50, on ? DEEP : CREAM, TITLE, 'center', w - 30);
    });
    const c = CHARS[G.charId]; text(g, c.name, 44, 664, 44, c.color, TITLE); text(g, 'Awakening: ' + c.awkName, 774, 664, 44, BUTTER, TITLE, 'left', 690);
    [c.base, c.awk].forEach((set, s) => set.forEach((m, i) => {
      const x = 40 + s * 730, y = 686 + i * 106; rr(g, x, y, 690, 98, 14, s ? '#2a3b2f' : '#1f4652'); rr(g, x + 12, y + 14, 70, 70, 12, s ? BUTTER : c.color); text(g, G.vr ? PADS[i].replace('trigger', 'T').replace('grip', 'G').replace(' ', '') : KEYS[i], x + 47, y + 63, G.vr ? 34 : 46, DEEP, TITLE, 'center');
      text(g, m.name, x + 100, y + 42, 38, CREAM, TITLE); if (G.handsOn) wrap(g, m.hand, x + 100, y + 68, 580, 22, DIM, 23); else text(g, m.info, x + 100, y + 78, 27, DIM, BODY, 'left', 578);
    }));
  });
  b.figs = IDS.map((id, i) => { const a = new Avatar(id, false); b.root.add(a.root); a.root.scale.setScalar(.45); a.sh.visible = false; const e = { pos: V((40 + i * 480 + 230) / b.k - b.w / 2, b.h / 2 - 592 / b.k, .24), yaw: Math.PI, vel: V(), pitch: 0, ground: true, anim: '', animT: 0, animD: 1, id }; const s = new THREE.Mesh(new THREE.BoxGeometry(1.08, .05, .42), new THREE.MeshLambertMaterial({ color: 0xcf6f54 })); s.position.set(e.pos.x, e.pos.y - .025, .2); b.root.add(s); return { a, e, t: 0 }; });
  b.tick = dt => b.figs.forEach(f => { const on = G.charId === f.e.id; f.e.animT += dt; f.t += dt; if (on && f.t > 1.1) { f.t = 0; f.e.anim = f.e.anim === 'p0' ? 'p1' : f.e.anim === 'p1' ? 'p3' : f.e.anim === 'p3' ? 'raise' : 'p0'; f.e.animT = 0; f.e.animD = f.e.anim === 'raise' ? .9 : .4; } if (!on) f.e.anim = ''; f.e.yaw = Math.PI + (on ? Math.sin(G.time * 1.3) * .5 : 0); f.a.update(dt, f.e); f.a.sh.visible = false; });
  return b;
}

export function lobbyBoard() {
  const b = new Board(2.3, 2.85, 908, (g, W, H, B) => {
    g.fillStyle = INK; g.fillRect(0, 0, W, H); text(g, 'Play', 44, 84, 66, CREAM, TITLE);
    const s = B.btn('solo', 40, 116, W - 80, 170); rr(g, 40, 116, W - 80, 170, 22, s ? '#ffdf6e' : BUTTER); text(g, 'Solo', 76, 206, 72, DEEP, TITLE); text(g, 'Just you and the dummy', 78, 256, 32, '#4a3d10');
    for (let i = 0; i < LOBBIES; i++) {
      const y = 310 + i * 164, n = net.counts[i], full = n >= MAX, off = !net.ready, h = B.btn('lobby:' + i, 40, y, W - 80, 148) && !full && !off; rr(g, 40, y, W - 80, 148, 22, h ? '#2c6170' : '#1f4652');
      text(g, 'Lobby ' + (i + 1), 76, y + 66, 50, off ? DIM : CREAM, TITLE); text(g, off ? 'Not connected' : n === null ? 'Checking who is in' : full ? 'Full' : n ? `${n} of ${MAX} players` : 'Empty', 78, y + 114, 31, full ? CORAL : DIM);
      for (let k = 0; k < MAX; k++) { g.beginPath(); g.arc(W - 300 + k * 60, y + 74, 21, 0, 7); g.fillStyle = k < (n || 0) ? CORAL : DEEP; g.fill(); }
    }
    wrap(g, G.joining || net.status || (G.handsOn ? 'Run: rock sign, index finger and pinky up. Jump: point your left finger up. Block: cross your arms.' : 'Up to 4 players in each lobby'), 44, 1010, W - 88, 32, G.joining ? BUTTER : DIM, 40, 3);
  });
  return b;
}
const ray = new THREE.Raycaster();
export function pickBoard(boards, o, d, max = 12) { ray.set(o, d); ray.far = max; let best = null; for (const b of boards) { const h = ray.intersectObject(b.face, false)[0]; if (h && (!best || h.distance < best.d) && d.dot(V(0, 0, 1).applyQuaternion(b.root.getWorldQuaternion(new THREE.Quaternion()))) < 0) best = { board: b, id: b.at(h.uv), d: h.distance, p: h.point }; } return best; }

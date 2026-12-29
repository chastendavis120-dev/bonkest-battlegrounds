import * as THREE from 'three';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const UP = V(0, 1, 0);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const r2 = v => Math.round(v * 100) / 100;
export const arr = v => [r2(v.x), r2(v.y), r2(v.z)];
// Everything that arrives from another player goes through these two.
export const num = (v, d = 0, lo = -500, hi = 500) => Number.isFinite(v) ? clamp(v, lo, hi) : d;
export const vec = a => Array.isArray(a) ? V(num(a[0]), num(a[1]), num(a[2])) : V();
export const fwd = yaw => V(-Math.sin(yaw), 0, -Math.cos(yaw));
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
// Seeded random, so a random roll looks the same on every player's screen.
export const seeded = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Shared game state.
export const G = {
  mode: 'hub', time: 0, ents: new Map(), me: null, dummy: null, fx: [], vr: false, handsOn: false,
  shake: 0, toastText: '', toastT: 0, feed: [], charId: 'bonkest', name: 'Player', lobby: -1, again: -1, holding: -1, drawing: false,
};
export const toast = (t, s = 2) => { G.toastText = t; G.toastT = s; };

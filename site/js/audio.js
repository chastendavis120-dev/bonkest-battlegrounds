import { G, clamp, rand } from './util.js';
// Every sound, including the drop, is synthesised. No audio files.
let ac, out, noise, wet;
export function unlock() {
  if (ac) { ac.resume?.(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C();
  out = ac.createDynamicsCompressor(); const m = ac.createGain(); m.gain.value = .55; out.connect(m); m.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const ir = ac.createBuffer(2, ac.sampleRate * 1.4, ac.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 3; }
  wet = ac.createConvolver(); wet.buffer = ir; const wg = ac.createGain(); wg.gain.value = .25; wet.connect(wg); wg.connect(out);
}
const tone = (to, type, f0, f1, t, d, v, a = .005) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(to); o.start(t); o.stop(t + d + .02); return o; };
const hiss = (to, type, f0, f1, t, d, v, q = 1, a = .005) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f); f.connect(g); g.connect(to); s.start(t, Math.random()); s.stop(t + d + .02); };
const S = {
  punch(o, t) { tone(o, 'sine', 210, 55, t, .13, .7); hiss(o, 'bandpass', 1800, 500, t, .07, .5); }, thud(o, t) { tone(o, 'sine', 130, 38, t, .28, .9); hiss(o, 'lowpass', 900, 200, t, .2, .5); },
  swing(o, t) { hiss(o, 'bandpass', 700, 1900, t, .12, .22, 2, .04); }, step(o, t) { tone(o, 'triangle', 620, 900, t, .1, .2); }, ready(o, t) { tone(o, 'triangle', 520, 1040, t, .22, .25); tone(o, 'sine', 780, 1560, t + .06, .24, .16); },
  pull(o, t) { hiss(o, 'bandpass', 300, 2600, t, .45, .5, 4, .3); tone(o, 'sine', 90, 420, t, .45, .5, .3); }, push(o, t) { hiss(o, 'bandpass', 2600, 200, t, .4, .7, 1.5); tone(o, 'sawtooth', 300, 40, t, .35, .35); },
  whoosh(o, t) { hiss(o, 'bandpass', 500, 2400, t, .3, .5, 1.5, .1); }, boom(o, t) { tone(o, 'sine', 120, 26, t, .7, 1); hiss(o, 'lowpass', 2600, 90, t, .8, .9); }, bigboom(o, t) { tone(o, 'sine', 90, 20, t, 2, 1.2); hiss(o, 'lowpass', 5000, 60, t, 2.2, 1.2); tone(o, 'square', 60, 24, t, .8, .4); },
  crumble(o, t) { for (let i = 0; i < 6; i++) { tone(o, 'sine', rand(70, 130), 35, t + i * .07, .2, .35); hiss(o, 'lowpass', 1200, 200, t + i * .07, .22, .4); } }, crack(o, t) { hiss(o, 'highpass', 1600, 500, t, .12, .4); tone(o, 'triangle', 160, 60, t, .14, .4); },
  coin(o, t) { tone(o, 'square', 1240, 1240, t, .06, .1); tone(o, 'square', 1660, 1660, t + .05, .2, .1); }, ting(o, t) { tone(o, 'triangle', 1900, 1500, t, .2, .25); tone(o, 'sine', 3100, 2900, t, .14, .12); }, reel(o, t) { for (let i = 0; i < 9; i++) tone(o, 'square', 420 + i * 30, 400, t + i * .08, .04, .1); },
  win(o, t) { [523, 659, 784, 1047, 1319].forEach((f, i) => { tone(o, 'square', f, f, t + i * .07, .22, .11); tone(o, 'triangle', f * 2, f * 2, t + i * .07, .22, .1); }); }, slash(o, t) { hiss(o, 'highpass', 6000, 1400, t, .16, .45); tone(o, 'sawtooth', 900, 200, t, .12, .12); },
  awake(o, t) { tone(o, 'sawtooth', 55, 220, t, .9, .4, .6); hiss(o, 'bandpass', 200, 5000, t, .9, .6, 2, .7); tone(o, 'sine', 110, 30, t + .85, 1, 1); hiss(o, 'lowpass', 4000, 100, t + .85, .9, .8); }, stop(o, t) { tone(o, 'sine', 880, 110, t, .8, .5); tone(o, 'sine', 890, 112, t, .8, .5); hiss(o, 'bandpass', 4000, 150, t, .9, .4, 3); },
  flame(o, t) { hiss(o, 'lowpass', 500, 1800, t, 1.1, .7, 1, .15); hiss(o, 'bandpass', 900, 300, t, .9, .4, 1); }, mash(o, t) { tone(o, 'square', 300, 520, t, .05, .16); }, charge(o, t) { tone(o, 'sawtooth', 60, 340, t, 2, .26, 1.6); tone(o, 'sine', 120, 900, t, 2, .22, 1.7); hiss(o, 'bandpass', 200, 4000, t, 2, .3, 3, 1.7); },
  blackspark(o, t) { tone(o, 'sine', 150, 28, t, .55, 1.1); hiss(o, 'lowpass', 3500, 120, t, .4, .9); for (let i = 0; i < 9; i++) { const q = t + i * .04 + rand(.02); hiss(o, 'highpass', rand(2500, 6000), 1800, q, .03, .5, 2); tone(o, 'sawtooth', rand(500, 1500), 90, q, .035, .22); } },
  ko(o, t) { tone(o, 'sawtooth', 400, 50, t, .6, .4); tone(o, 'sine', 100, 28, t, .8, .9); }, block(o, t) { tone(o, 'square', 240, 180, t, .08, .25); hiss(o, 'bandpass', 3000, 2000, t, .06, .4, 3); }, click(o, t) { tone(o, 'triangle', 700, 950, t, .07, .25); }, hover(o, t) { tone(o, 'sine', 500, 540, t, .04, .08); }, no(o, t) { tone(o, 'square', 180, 130, t, .13, .14); }, orbit(o, t) { tone(o, 'sine', 70, 130, t, 1.1, .35, .5); hiss(o, 'bandpass', 300, 900, t, 1.1, .25, 5, .5); },
};
const last = {};
export function sfx(name, p, vol = 1) {
  if (!ac || !S[name]) return; const now = ac.currentTime; if (now - (last[name] || 0) < .035) return; last[name] = now; const g = ac.createGain(), pan = ac.createStereoPanner?.(); let v = vol, x = 0;
  if (p && G.me && G.mode === 'game') { const dx = p.x - G.me.pos.x, dz = p.z - G.me.pos.z, d = Math.hypot(dx, dz); v *= clamp(1.15 - d / 48, .05, 1); x = d > 1 ? clamp((dx * Math.cos(G.me.yaw) - dz * Math.sin(G.me.yaw)) / d, -1, 1) * .7 : 0; }
  g.gain.value = v; if (pan) { pan.pan.value = x; g.connect(pan); pan.connect(out); pan.connect(wet); } else g.connect(out); S[name](g, now); setTimeout(() => { g.disconnect(); pan?.disconnect(); }, 3200);
}
G.sfx = sfx;

// The Purple Ball song: BUILD seconds of build-up, then the beat drops.
export const BUILD = 6;
export function song() {
  if (!ac) return; const t = ac.currentTime + .02, b = BUILD / 16, bus = ac.createGain(); bus.gain.value = .8; bus.connect(out); bus.connect(wet); const D = t + BUILD, scale = [220, 261.6, 329.6, 392, 440, 523.2, 659.2, 784];
  for (let i = 0; i < 60; i++) { const q = t + i * b / 4; if (q > D - b) break; const n = scale[(i * 3 + (i >> 3)) % 8]; tone(bus, 'square', n * (i > 31 ? 2 : 1), n * (i > 31 ? 2 : 1), q, .11, .05 + i * .0015); }
  for (let i = 0; i < 4; i++) for (const f of [110, 164.8, 220].map(x => x * [1, .794, .891, 1.122][i])) tone(bus, 'sawtooth', f, f, t + i * b * 4, b * 4, .045, .2);
  for (let q = 0; q < 15;) { const s = q < 6 ? 1 : q < 10 ? .5 : q < 13 ? .25 : .125; hiss(bus, 'highpass', 1500 + q * 160, 900, t + q * b, .09, .16 + q * .022); tone(bus, 'triangle', 190 + q * 14, 120, t + q * b, .07, .2 + q * .02); q += s; }
  for (let i = 0; i < 12; i += 1) tone(bus, 'sine', 150, 42, t + i * b, .16, .6); hiss(bus, 'bandpass', 300, 9000, t, BUILD - b, .5, 3, BUILD - b * 1.4); tone(bus, 'sawtooth', 110, 1760, t + BUILD / 2, BUILD / 2 - b, .13, BUILD / 2 - b * 1.4);
  // drop
  for (let bar = 0; bar < 5; bar++) {
    const T = D + bar * b * 4; [0, 1.5, 2.75].forEach(x => { tone(bus, 'sine', 170, 38, T + x * b, .24, 1.1); }); hiss(bus, 'highpass', 1700, 800, T + 2 * b, .22, .75); tone(bus, 'triangle', 230, 130, T + 2 * b, .16, .6); for (let h = 0; h < 8; h++) hiss(bus, 'highpass', 8000, 7000, T + h * b / 2, .04, .13);
    const o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(), base = [55, 55, 43.65, 49, 55][bar]; o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = base; o2.frequency.value = base * 1.008; f.type = 'lowpass'; f.Q.value = 11; f.frequency.value = 700; l.type = 'sine'; l.frequency.setValueAtTime(1 / b * 2, T); l.frequency.setValueAtTime(1 / b * 3, T + b * 2); l.frequency.setValueAtTime(1 / b * 4, T + b * 3); lg.gain.value = 600; l.connect(lg); lg.connect(f.frequency); g.gain.setValueAtTime(.42, T); g.gain.setValueAtTime(.42, T + b * 3.8); g.gain.linearRampToValueAtTime(0, T + b * 4); o.connect(f); o2.connect(f); f.connect(g); g.connect(bus); for (const x of [o, o2, l]) { x.start(T); x.stop(T + b * 4 + .02); }
    [[0, 880], [.75, 1046.5], [1.5, 1318.5], [2.5, 1174.7], [3.25, 1046.5]].forEach(([x, n]) => tone(bus, 'square', n, n, T + x * b, .17, .1));
  }
  const E = D + b * 20; bus.gain.setValueAtTime(.8, E - b * 4); bus.gain.linearRampToValueAtTime(.0001, E); setTimeout(() => bus.disconnect(), (E - t + 2) * 1000);
}

import * as THREE from 'three';
import { V, UP, G, rand, clamp } from './util.js';

export const fxRoot = new THREE.Group();
export const BLUE = 0x2f8cff, RED = 0xff3048, PURPLE = 0xa63dff, GOLD = 0xffc52e, LAVA = 0xff6a1f;
const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

/* ---------- glow sprites and energy spheres ---------- */
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const orbGeo = new THREE.SphereGeometry(1, 28, 20);
const orbMat = c => new THREE.ShaderMaterial({
  transparent: true, uniforms: { c: { value: new THREE.Color(c) }, t: { value: 0 }, a: { value: 1 } },
  vertexShader: 'varying vec3 n,v,p;void main(){vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-m.xyz);p=position;gl_Position=projectionMatrix*m;}',
  fragmentShader: `varying vec3 n,v,p;uniform vec3 c;uniform float t,a;
  void main(){float f=1.-max(dot(normalize(n),normalize(v)),0.);
  float s=sin(p.x*7.+t*5.+sin(p.y*6.-t*4.)*2.)*sin(p.z*7.-t*6.+sin(p.x*5.+t*3.)*2.);
  vec3 k=mix(c*.55,c*1.15,smoothstep(-.2,.7,s));k=mix(k,vec3(1.),pow(1.-f,5.)*.85+smoothstep(.75,1.,s)*.5);k+=c*pow(f,2.)*1.3;
  gl_FragColor=vec4(k,a);
  #include <colorspace_fragment>
  }`,
});
export class Orb {
  constructor(color, r = .15) {
    this.g = new THREE.Group(); this.m = new THREE.Mesh(orbGeo, orbMat(color));
    this.s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, ...add })); this.s.scale.setScalar(5); this.g.add(this.m, this.s);
    this.r = r; this.set(color, r); fxRoot.add(this.g);
  }
  set(color, r) { if (color !== undefined) { this.color = color; this.m.material.uniforms.c.value.set(color); this.s.material.color.set(color); } if (r !== undefined) { this.r = r; this.g.scale.setScalar(Math.max(.001, r)); } return this; }
  at(p) { this.g.position.copy(p); return this; }
  get pos() { return this.g.position; }
  tick(dt) { this.m.material.uniforms.t.value += dt; this.s.scale.setScalar(4.6 + Math.sin(G.time * 9) * .4); if (G.cam && !G.vr && this.r > .5) this.alpha(clamp((this.g.position.distanceTo(G.cam) - this.r * 1.3) / 1.6, .12, 1)); }   // see through it when it passes the camera
  alpha(a) { this.m.material.uniforms.a.value = a; this.s.material.opacity = a; }
  dispose() { fxRoot.remove(this.g); this.m.material.dispose(); this.s.material.dispose(); }
}

/* ---------- particles ---------- */
const PN = 2400, pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 3), ps = new Float32Array(PN), pv = new Float32Array(PN * 3), pl = new Float32Array(PN), pm = new Float32Array(PN), pz = new Float32Array(PN), pg = new Float32Array(PN); let pi = 0;
const pgeo = new THREE.BufferGeometry(); pgeo.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pgeo.setAttribute('color', new THREE.BufferAttribute(pc, 3)); pgeo.setAttribute('size', new THREE.BufferAttribute(ps, 1));
export const partMat = new THREE.ShaderMaterial({ ...add, uniforms: { h: { value: 900 }, m: { value: glowTex } }, vertexShader: 'attribute float size;attribute vec3 color;varying vec3 c;uniform float h;void main(){c=color;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(160.,size*h/max(.1,-m.z));gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform sampler2D m;varying vec3 c;void main(){gl_FragColor=vec4(c,1.)*texture2D(m,gl_PointCoord).a;\n#include <colorspace_fragment>\n}' });
const points = new THREE.Points(pgeo, partMat); points.frustumCulled = false; fxRoot.add(points);
const col = new THREE.Color();
export function spark(p, v, color, size = .2, life = .5, grav = 0) {
  const i = pi = (pi + 1) % PN; pp.set([p.x, p.y, p.z], i * 3); pv.set([v.x, v.y, v.z], i * 3); col.set(color); pc.set([col.r, col.g, col.b], i * 3); pz[i] = size; pl[i] = pm[i] = life; pg[i] = grav;
}
const rv = s => V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(s);
export const burst = (p, color, n = 24, speed = 6, size = .3, life = .5, grav = 0) => { for (let i = 0; i < n; i++) spark(p, rv(speed * rand(.3, 1)), color, size * rand(.5, 1.3), life * rand(.6, 1.2), grav); };
export const inward = (p, color, r, n = 3) => { for (let i = 0; i < n; i++) { const o = rv(r); spark(p.clone().add(o), o.multiplyScalar(-2.4), color, .16, .4); } };

/* ---------- dust ---------- */
const dust = []; const dustGeo = new THREE.IcosahedronGeometry(1, 1);
for (let i = 0; i < 44; i++) { const m = new THREE.Mesh(dustGeo, new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); m.visible = false; m.userData = { t: 0, v: V() }; fxRoot.add(m); dust.push(m); } let di = 0;
export function puff(p, n, color = 0xd9c4ae, r = 1) {
  n = Math.min(n, 14); for (let i = 0; i < n; i++) { const m = dust[di++ % dust.length], o = rv(r * .7); m.visible = true; m.material.color.set(color); m.position.copy(p).add(o); m.position.y = Math.max(.2, m.position.y); m.userData.v.copy(o).multiplyScalar(1.4).setY(rand(.4, 1.6)); m.userData.t = m.userData.d = rand(.6, 1.2); m.userData.s = rand(.35, .8) * Math.min(2, .6 + r * .25); }
}

/* ---------- debris ---------- */
const DN = 420, dm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), DN); dm.frustumCulled = false; fxRoot.add(dm);
const ds = Array.from({ length: DN }, () => ({ p: V(0, -50, 0), v: V(), a: V(0, 1, 0), r: 0, w: 0, s: 0, t: 0 })); let dn = 0; const mt = new THREE.Matrix4(), qt = new THREE.Quaternion(), st = V();
for (let i = 0; i < DN; i++) { dm.setMatrixAt(i, mt.makeScale(0, 0, 0)); dm.setColorAt(i, col.set(0xffffff)); }
export function debris(p, v, color, size = .5, n = 3) {
  if (G.vr) n = Math.ceil(n * .6);
  for (let i = 0; i < n; i++) { const k = dn++ % DN, d = ds[k]; d.p.copy(p).add(rv(size > 1 ? 0 : .5)); d.v.copy(v).multiplyScalar(rand(.6, 1.2)).add(rv(1.5)); d.v.y += size > 1 ? 0 : rand(1, 4); d.a.copy(rv(1)); d.w = rand(-9, 9) * (size > 1 ? .15 : 1); d.s = size * rand(.6, 1.2); d.t = rand(1.6, 3); dm.setColorAt(k, color); }
  dm.instanceColor.needsUpdate = true;
}

/* ---------- rings, slashes, flashes ---------- */
const rings = []; const ringGeo = new THREE.RingGeometry(.82, 1, 48), slashGeo = new THREE.PlaneGeometry(1, 1);
for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ ...add, side: THREE.DoubleSide })); m.visible = false; m.userData = {}; fxRoot.add(m); rings.push(m); } let ri = 0;
export function ring(p, normal, color, r0, r1, life = .4) { const m = rings[ri++ % rings.length]; m.geometry = ringGeo; m.visible = true; m.position.copy(p); m.quaternion.setFromUnitVectors(V(0, 0, 1), normal.clone().normalize()); m.material.color.set(color); m.material.map = null; m.material.needsUpdate = true; Object.assign(m.userData, { t: 0, d: life, r0, r1, k: 'r' }); }
export function slash(p, color, len = 3, life = .22) { const m = rings[ri++ % rings.length]; m.geometry = slashGeo; m.visible = true; m.position.copy(p); G.camQ && !G.vr ? m.quaternion.copy(G.camQ).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), rand(3.14))) : m.rotation.set(rand(-1, 1), rand(6), rand(3)); m.material.color.set(color); m.material.map = glowTex; m.material.needsUpdate = true; Object.assign(m.userData, { t: 0, d: life, r0: len, r1: len * 1.3, k: 's' }); }
export const light = new THREE.PointLight(0xffffff, 0, 26, 1.6); fxRoot.add(light);
export const flash = (p, color, power = 60) => { light.position.copy(p); light.color.set(color); light.intensity = power; };

export function blast(p, color, r, big = false) {
  flash(p, color, 40 + r * 25); burst(p, color, big ? 130 : 20 + r * 8, r * (big ? 2.6 : 3), .3 + r * .07, big ? 1.1 : .5, -4); burst(p, 0xffffff, 10 + r * 2, r * 2, .3, .3);
  ring(p, UP, color, r * .2, r * 1.5, big ? .9 : .4); ring(p, V(rand(-.6, .6), rand(.3, 1), rand(-.6, .6)), 0xffffff, r * .1, r * 1.1, big ? .6 : .3);
  const o = new Orb(color, .1).at(p); let t = 0; const d = big ? .9 : .28; G.fx.push({ update(dt) { t += dt; o.tick(dt); o.set(undefined, r * (1 - (1 - t / d) ** 3) * .8); o.alpha(clamp(1 - t / d, 0, 1)); return t < d; }, end() { o.dispose(); } });
  G.shake = Math.max(G.shake, Math.min(1, r * .07) * clamp(1.4 - (G.me ? G.me.pos.distanceTo(p) : 9) / 30, .1, 1));
}

/* ---------- floating numbers ---------- */
const nums = Array.from({ length: 14 }, () => { const c = document.createElement('canvas'); c.width = 160; c.height = 80; const t = new THREE.CanvasTexture(c), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); s.visible = false; s.scale.set(.9, .45, 1); s.renderOrder = 20; s.userData = { c, t: 0 }; fxRoot.add(s); return s; }); let ni = 0;
export function floatText(p, text, color = '#fff', life = 0) { const s = nums[ni++ % nums.length], g = s.userData.c.getContext('2d'); g.clearRect(0, 0, 160, 80); g.font = '54px "Lilita One",Impact,sans-serif'; g.textAlign = 'center'; g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = '#1c1a2b'; g.strokeText(text, 80, 58, 150); g.fillStyle = color; g.fillText(text, 80, 58, 150); s.material.map.needsUpdate = true; s.visible = true; s.position.copy(p); if (!life) s.position.add(V(rand(-.4, .4), rand(.1, .4), rand(-.4, .4))); s.userData.t = life || .8; }

export function updateFx(dt) {
  for (let i = 0; i < PN; i++) { if (pl[i] <= 0) { ps[i] = 0; continue; } pl[i] -= dt; const k = i * 3; pv[k + 1] += pg[i] * dt; pp[k] += pv[k] * dt; pp[k + 1] += pv[k + 1] * dt; pp[k + 2] += pv[k + 2] * dt; ps[i] = Math.max(0, pz[i] * (pl[i] / pm[i])); }
  pgeo.attributes.position.needsUpdate = pgeo.attributes.color.needsUpdate = pgeo.attributes.size.needsUpdate = true;
  for (const m of dust) if (m.visible) { const u = m.userData; u.t -= dt; m.position.addScaledVector(u.v, dt); const k = 1 - u.t / u.d; m.scale.setScalar(u.s * (.5 + k)); m.material.opacity = (1 - k) * .55; if (u.t <= 0) m.visible = false; }
  let any = false;
  ds.forEach((d, i) => { if (d.t <= 0) return; any = true; d.t -= dt; d.v.y -= 20 * dt; d.p.addScaledVector(d.v, dt); d.r += d.w * dt; if (d.p.y < d.s / 2) { d.p.y = d.s / 2; d.v.y *= -.3; d.v.x *= .7; d.v.z *= .7; d.w *= .6; } const s = d.t < .4 ? d.s * Math.max(0, d.t / .4) : d.s; dm.setMatrixAt(i, mt.compose(d.p, qt.setFromAxisAngle(d.a, d.r), st.setScalar(s))); });
  if (any) dm.instanceMatrix.needsUpdate = true;
  for (const m of rings) if (m.visible) { const u = m.userData; u.t += dt; const k = u.t / u.d, r = u.r0 + (u.r1 - u.r0) * (1 - (1 - k) ** 2); u.k === 'r' ? m.scale.setScalar(r) : m.scale.set(r * 1.4, .75 * (1 - k), 1); m.material.opacity = clamp(1 - k, 0, 1); if (k >= 1) m.visible = false; }
  for (const s of nums) if (s.visible) { s.userData.t -= dt; s.position.y += dt * 1.2; s.material.opacity = clamp(s.userData.t * 3, 0, 1); if (s.userData.t <= 0) s.visible = false; }
  light.intensity *= Math.exp(-dt * 7);
  for (let i = G.fx.length - 1; i >= 0; i--) { const f = G.fx[i]; if (f.update(dt) === false) { f.end?.(); const j = G.fx.indexOf(f); if (j >= 0) G.fx.splice(j, 1); } }
}
export const clearFx = () => { for (const f of G.fx) f.end?.(); G.fx.length = 0; };

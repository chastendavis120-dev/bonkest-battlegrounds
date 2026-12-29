import { G, num } from './util.js';
// Two ways to reach other players, one interface.
//  room: used on a claude.ai page.
//  peer: used everywhere else. The first player in a lobby hosts it from their
//        browser and passes messages on, so no server of your own is needed.
export const LOBBIES = 4, MAX = 4;
const q = new URLSearchParams(location.search);
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(36); };
const PREFIX = 'bonkestbg1-' + hash(location.protocol === 'file:' ? 'file' : location.host + location.pathname.replace(/index\.html$/, '')) + '-';
const peerOpts = q.get('peerhost') ? { host: q.get('peerhost'), port: +q.get('peerport') || 9000, path: '/', secure: false, config: { iceServers: [] } } : {};

export const net = {
  kind: 'none', id: 'me', counts: Array(LOBBIES).fill(null), status: 'Connecting', peers: new Set(), inLobby: false,
  onState() { }, onEvent() { }, onLeave() { }, onLost() { }, onCounts() { }, q: [], ready: false,
  async start() {
    let room = null; if (window.claude?.use) { this.status = 'Looking for lobbies'; room = await Promise.race([window.claude.use('room').catch(() => null), new Promise(r => setTimeout(r, 15000, null))]); }
    this.impl = room ? roomNet(room) : window.claude?.use ? null : window.Peer ? peerNet() : null;
    if (!this.impl) { this.kind = 'none'; this.status = 'Online play is not available on this page. Solo still works.'; this.onCounts(); return; }
    this.kind = room ? 'room' : 'peer'; this.impl.start();
  },
  async join(n) { if (!this.impl) throw Error('Online play is not available here'); await this.impl.join(n); this.inLobby = true; },
  leave() { if (this.inLobby) this.impl.leave(); this.inLobby = false; this.peers.clear(); this.q.length = 0; },
  send(ev) { if (this.inLobby) this.q.push(ev); },
  // called ~14 times a second
  flush(state) {
    if (!this.inLobby) return; this.impl.state(state);
    while (this.q.length) { const b = []; let n = 0; while (this.q.length) { const l = JSON.stringify(this.q[0]).length; if (b.length && n + l > 3300) break; n += l; b.push(this.q.shift()); } this.impl.events(b); }
  },
  hear(id, m) { if (id === this.id) return; if (!this.peers.has(id)) { if (this.peers.size >= MAX - 1) return; this.peers.add(id); } if (Array.isArray(m)) m.slice(0, 60).forEach(e => { if (e && typeof e === 'object') this.onEvent(id, e); }); else if (m && typeof m === 'object') this.onState(id, m); },
  gone(id) { if (this.peers.delete(id)) this.onLeave(id); },
};

function roomNet(room) {
  let r = null, off = [], n = -1;
  return {
    start() {
      room.onPeers(({ peers }) => { const c = Array(LOBBIES).fill(0); for (const p of peers) { if (p.sameTab) { net.id = p.peer; continue; } const l = p.presence.l; if (Number.isInteger(l) && c[l] !== undefined) c[l]++; } if (n >= 0) c[n]++; net.counts = c; net.ready = true; net.status = ''; net.onCounts(); }, () => { net.status = 'Online play is not available for this viewer. Solo still works.'; net.onCounts(); });
      room.onConnection(c => { if (!c && net.inLobby) { clearTimeout(this.t); this.t = setTimeout(() => { if (!room.connected() && net.inLobby) net.onLost('Connection lost'); }, 6000); } });
    },
    async join(i) {
      if ((net.counts[i] || 0) >= MAX) throw Error('That lobby is full'); r = await room.join('lobby-' + i); n = i; room.presence({ l: i }).catch(() => { });
      off = [r.on('e', m => { if (!m.sameTab) net.hear(m.peer, m.data); }), r.onPeers(({ peers, updated, joined, left }) => { for (const p of peers) if (p.sameTab) net.id = p.peer; for (const p of [...joined, ...updated]) if (!p.sameTab && p.presence.s) net.hear(p.peer, p.presence.s); for (const p of left) net.gone(p.peer); })];
    },
    leave() { off.forEach(f => f()); off = []; r?.leave(); r = null; n = -1; room.presence({ l: null }).catch(() => { }); },
    state(s) { r?.presence({ s }).catch(() => { }); }, events(b) { r?.emit('e', b).catch(e => { if (e?.code === 'not_permitted' && !this.w) { this.w = 1; G.feed.push(['Ask the owner for Contributor access to fight online', 8]); } }); },
  };
}

function peerNet() {
  let me, host = null, link = null, conns = new Map(), n = -1, dead = false, probe = 0; const waits = new Map();
  const up = () => { net.ready = true; net.status = ''; net.onCounts(); };
  const all = (from, d, skip) => { for (const [id, c] of conns) if (id !== skip && c.open) c.send({ f: from, d }); };
  function open() {
    me = new window.Peer(peerOpts); me.on('open', id => { net.id = id; up(); scan(); }); me.on('disconnected', () => { if (!me.destroyed) setTimeout(() => { try { me.reconnect(); } catch { } }, 1500); });
    me.on('error', e => { if (e.type === 'peer-unavailable') { for (const [id, f] of waits) if (String(e.message).includes(id)) { waits.delete(id); f(null); } } else if (['network', 'server-error', 'socket-error', 'browser-incompatible'].includes(e.type)) { if (!net.id || net.id === 'me') net.ready = false; net.status = 'Cannot reach the lobby server. Solo still works.'; net.onCounts(); } });
  }
  // ask a lobby's host how many are in it; no host means it is empty
  const ask = i => new Promise(res => { const id = PREFIX + i; if (!me?.open) return res(null); const done = v => { waits.delete(id); clearTimeout(t); res(v); }, t = setTimeout(done, 6000, null); waits.set(id, () => done(0)); const c = me.connect(id, { metadata: { ask: 1 }, serialization: 'json' }); c.on('data', d => { done(num(d?.count, 0, 0, MAX)); c.close(); }); });
  async function scan() { clearTimeout(probe); if (!net.inLobby && G.mode === 'hub' && !document.hidden) await Promise.all(net.counts.map((_, i) => ask(i).then(v => { if (v !== null && !net.inLobby) { net.counts[i] = v; net.onCounts(); } }))); probe = setTimeout(scan, 7000); }
  const beHost = i => new Promise((res, rej) => {
    const h = new window.Peer(PREFIX + i, peerOpts), t = setTimeout(() => { h.destroy(); rej(Error('Lobby server did not answer')); }, 9000);
    h.on('open', () => { clearTimeout(t); host = h; res(true); }); h.on('error', e => { if (e.type === 'unavailable-id') { clearTimeout(t); h.destroy(); res(false); } });
    h.on('connection', c => {
      c.on('open', () => { if (c.metadata?.ask) { c.send({ count: conns.size + 1 }); return; } const id = String(c.metadata?.id || c.peer); if (conns.size >= MAX - 1) { c.send({ full: 1 }); setTimeout(() => c.close(), 400); return; } conns.set(id, c); c.send({ ok: 1 }); c.on('data', d => { all(id, d, id); net.hear(id, d); }); const bye = () => { if (conns.get(id) === c) { conns.delete(id); net.gone(id); all(id, { bye: 1 }); } }; c.on('close', bye); c.on('error', bye); });
    }); h.on('disconnected', () => { if (!h.destroyed) setTimeout(() => { try { h.reconnect(); } catch { } }, 1500); });
  });
  const beGuest = i => new Promise((res, rej) => {
    const c = me.connect(PREFIX + i, { metadata: { id: net.id }, serialization: 'json', reliable: true }), t = setTimeout(() => { c.close(); rej(Error('Could not reach that lobby')); }, 9000); waits.set(PREFIX + i, () => { clearTimeout(t); rej(Error('gone')); });
    c.on('data', d => { if (d?.full) { clearTimeout(t); rej(Error('That lobby is full')); return; } if (d?.ok) { clearTimeout(t); waits.delete(PREFIX + i); link = c; res(); return; } if (d?.d?.bye) net.gone(d.f); else if (d?.f) net.hear(d.f, d.d); });
    c.on('close', () => { if (link === c) { link = null; if (!dead) migrate(); } });
  });
  async function connect(i) { for (let k = 0; k < 4; k++) { if (window.__netlog) console.warn('try', k, 'at', Math.round(performance.now())); if (dead) return; if (await beHost(i)) return; try { await beGuest(i); return; } catch (e) { if (window.__netlog) console.warn('guest failed', e.message); if (e.message === 'That lobby is full') throw e; await new Promise(r => setTimeout(r, 400 + Math.random() * 900)); } } throw Error('Could not join that lobby'); }
  // the host left: someone else takes over
  async function migrate() { const ids = [net.id, ...net.peers].sort(); await new Promise(r => setTimeout(r, 300 + ids.indexOf(net.id) * 900)); if (dead) return; const before = [...net.peers]; try { await connect(n); setTimeout(() => { for (const id of before) if (performance.now() - (G.ents.get(id)?.seen || 0) > 4000) net.gone(id); }, 5000); } catch { net.onLost('The lobby closed'); } }
  addEventListener('pagehide', () => { host?.destroy(); me?.destroy(); });
  return {
    start: open, async join(i) { if (!me?.open) throw Error('Still connecting, try again in a second'); dead = false; n = i; await connect(i); }, leave() { dead = true; const l = link; link = null; l?.close(); conns.forEach(c => c.close()); conns.clear(); host?.destroy(); host = null; clearTimeout(probe); probe = setTimeout(scan, 1200); },
    state(s) { host ? all(net.id, s) : link?.open && link.send(s); }, events(b) { host ? all(net.id, b) : link?.open && link.send(b); },
  };
}

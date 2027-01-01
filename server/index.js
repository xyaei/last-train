// Web server and live connections. Run: npm start   (settings: PORT, HOST_KEY, MINUTES, PLAYER_START)
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import zlib from 'zlib'; import { randomBytes, timingSafeEqual } from 'crypto'; import { WebSocketServer } from 'ws'; import { Game } from './engine.js';
const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public'), PORT = +(process.env.PORT || 3000), KEY = process.env.HOST_KEY || randomBytes(6).toString('hex'), MINUTES = Math.min(180, Math.max(1, +(process.env.MINUTES || 60)));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.txt': 'text/plain', '.json': 'application/json', '.bin': 'application/octet-stream', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { try { serve(q, r); } catch (e) { console.error('Request failed:', e.message); if (!r.headersSent) r.writeHead(400); r.end(); } });
function serve(q, r) {
  let u; try { u = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; }
  if (u.includes('\0')) { r.writeHead(400).end(); return; }
  if (u === '/health') { r.writeHead(200).end('ok'); return; }
  if (u === '/host') u = '/host.html'; if (u === '/' || u === '/board') u = '/index.html';
  const f = path.normalize(path.join(PUB, u)); if (!f.startsWith(PUB + path.sep)) { r.writeHead(403).end(); return; }
  fs.stat(f, (e0, st) => { if (e0 || !st.isFile()) { r.writeHead(404).end('Not found'); return; } const tag = `"${st.size}-${st.mtimeMs | 0}"`; if (q.headers['if-none-match'] === tag) { r.writeHead(304, { etag: tag }).end(); return; } const zip = /\.(html|js|css|json|bin)$/.test(f) && /\bgzip\b/.test(q.headers['accept-encoding'] ?? ''), key = f + tag + zip, hit = files.get(key), out = b => r.writeHead(200, { etag: tag, ...(zip ? { 'content-encoding': 'gzip' } : {}), 'content-type': MIME[path.extname(f)] ?? 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache', 'content-security-policy': "default-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss: blob: data:" }).end(b); if (hit) return out(hit); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404).end('Not found'); return; } const put = x => { files.set(key, x); out(x); }; zip ? zlib.gzip(b, (z, x) => z ? out(b) : put(x)) : put(b); }); });
}
const files = new Map(), wss = new WebSocketServer({ server: srv, maxPayload: 8192, perMessageDeflate: false }), boards = new Set(), hosts = new Set();
let game; const send = (p, o) => { const w = p.conn; if (w && w.readyState === 1 && w.bufferedAmount < 2e6) w.send(JSON.stringify(o)); else if (w && w.readyState === 1) w.terminate(); };
const pubState = () => ({ t: 'board', cols: game.cols, phase: game.phase, paused: game.paused, left: game.phase === 'live' ? game.end - game.t : game.phase === 'done' ? 0 : game.minutes * 60000, teams: game.board(), log: game.log.slice(-8), why: game.why, played: game.played, awards: game.phase === 'done' ? game.awards() : undefined, ch: { left: game.ch.filter(c => c.by === null).length, all: game.ch.length } });
let open = process.env.PLAYER_START !== '0'; // while testing, any player may start the match. Set PLAYER_START=0 for the event, or use the switch on the host page
const fresh = () => { game = new Game({ send, minutes: MINUTES, hostOnly: !open }); game.onState = () => { const s = JSON.stringify(pubState()); boards.forEach(w => w.readyState === 1 && w.send(s)); if (hosts.size) { const h = JSON.stringify({ ...pubState(), t: 'host', open, codes: game.teams.filter(t => !t.empty).map(t => ({ id: t.id, name: t.name, code: t.code, ready: t.ready, members: t.members.map(m => ({ id: m.id, name: m.name, on: m.on, solves: m.solves })) })) }); hosts.forEach(w => w.readyState === 1 && w.send(h)); } }; };
fresh();
const reset = () => { for (const q of game.players.values()) send(q, { t: 'kicked', reset: 1 }); fresh(); };
const okKey = k => { const a = Buffer.from(String(k ?? '')), b = Buffer.from(KEY); return a.length === b.length && timingSafeEqual(a, b); };
// Wrong team codes and open connections are limited per address. Behind a proxy, set TRUST_PROXY=1 so each player counts separately.
const ips = new Map(), ipOf = q => (process.env.TRUST_PROXY === '1' && String(q.headers['x-forwarded-for'] ?? '').split(',').pop().trim()) || q.socket.remoteAddress; setInterval(() => ips.forEach((v, k) => { v.miss = 0; if (!v.open) ips.delete(k); }), 60000);
wss.on('connection', (w, req) => {
  const ip = ipOf(req), at = ips.get(ip) ?? { open: 0, miss: 0 }; ips.set(ip, at); if (at.open >= 100) return w.close(); at.open++;
  let p = null, host = false, n = 0, tries = 0, win = Date.now(); w.alive = true; w.on('pong', () => w.alive = true); w.on('error', () => {});
  w.on('message', d => {
    const now = Date.now(); if (now - win > 1000) { win = now; n = 0; } if (++n > 90) return; let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return;
    try {
      if (m.t === 'board') { boards.add(w); w.send(JSON.stringify(pubState())); return; }
      if (m.t === 'host') { if (++tries > 8) return w.close(); if (!okKey(m.key)) return w.send(JSON.stringify({ t: 'err', m: 'Wrong host key.' })); host = true; hosts.add(w); w.send(JSON.stringify({ t: 'hostok' })); game.onState(); return; }
      if (host && m.t === 'cmd') { if (m.c === 'start') game.start(); if (m.c === 'pause') { game.paused = !game.paused; game.flush(); } if (m.c === 'more' && game.phase === 'live') { game.end += 300000; game.news('Five more minutes on the clock.'); } if (m.c === 'end') game.finish('host'); if (m.c === 'kick') game.kick(m.id); if (m.c === 'open') { open = !!m.on; game.hostOnly = !open; game.dirty = true; if (game.phase === 'lobby') game.flush(); } if (m.c === 'reset') reset(); game.onState(); return; }
      if (['create', 'join', 'resume'].includes(m.t)) { if (p && game.players.get(p.id) === p) return; if (++tries > 40) return w.close(); if (m.t === 'join' && at.miss >= 30) return w.send(JSON.stringify({ t: 'err', m: 'Too many wrong codes from this network. Wait a minute.' })); const r = m.t === 'create' ? game.create(w, m.name, m.team) : m.t === 'join' ? game.join(w, m.name, m.code) : game.resume(w, m.token); if (r.miss) at.miss++; if (r.t === 'err') w.send(JSON.stringify({ ...r, resume: m.t === 'resume' })); else p = r; return; }
      if (p && p.conn === w && game.players.get(p.id) === p) { if (m.t === 'again') { if (open && game.phase === 'done') { reset(); game.onState(); } return; } game.handle(p, m); }
    } catch (e) { console.error('Message failed:', m.t, e.message); }
  });
  w.on('close', () => { at.open--; boards.delete(w); hosts.delete(w); if (p && p.conn === w && game.players.get(p.id) === p) game.leave(p); });
});
let last = performance.now(); setInterval(() => { const n = performance.now(); try { game.tick(n - last); } catch (e) { console.error('Tick failed:', e); } last = n; }, 40);
setInterval(() => wss.clients.forEach(w => { if (!w.alive) return w.terminate(); w.alive = false; w.ping(); }), 15000);
srv.listen(PORT, () => { console.log(`Last Train is running: http://localhost:${PORT}`); console.log(`Host controls: http://localhost:${PORT}/host#${KEY}`); console.log(`Big screen: http://localhost:${PORT}/board`); });
process.on('uncaughtException', e => console.error('Unexpected error:', e)); process.on('unhandledRejection', e => console.error('Unexpected error:', e));

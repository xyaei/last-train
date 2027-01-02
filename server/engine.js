// The match. Every rule, score and position check happens here, never in the browser.
import { SOLIDS } from '../shared/solids.js'; import * as Wd from '../shared/world.js';
import { LINES, CARDS, TOOLS, SPEED, USE, PERCH_MS, FLASH_MS, CATCH, LOCK, STAGE, PART } from '../shared/rules.js';
import { LIST, TYPES, make, strong } from './challenges.js';
const { ZONES, SAFE } = Wd;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clean = (s, n) => String(s ?? '').replace(/[^\p{L}\p{N} _.'!?-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, n);
const MIN = 60000;

const pack = m => m ? btoa(String.fromCharCode(...m)) : '', openSpot = (x, z, r = 0.3) => !SOLIDS.some(b => x + r > b[0] && x - r < b[2] && z + r > b[1] && z - r < b[3]);
const ATTACK = { // from how far each creature strikes, how long you see it coming, and how long it rests after
  col: { near: 3, far: 8, ms: 750, cool: 7000 }, op: { near: 1.5, far: 7, ms: 1500, cool: 5000 }, com: { near: 1.5, far: 4.5, ms: 1100, cool: 6000 }, lis: { near: 2, far: 9, ms: 1000, cool: 11000 }, bri: { near: 2, far: 7, ms: 1300, cool: 9000 }, dro: { near: 1.5, far: 5, ms: 1100, cool: 6000 },
};
const ARRIVE = [ // kind, minute it shows up, districts it walks, what every team is told
  ['lis', 3, [4], 'Something blind is in the Data Center. It follows noise, so do not run in there.'], ['com', 6, [0, 1, 5, 11], 'The Commuter is out. If you hear shoes behind you, turn around.'], ['bri', 10, [2, 3, 10], 'A Paper Bride walks the Arcade, the Teal Alleys and the playground. Right click to burn her away.'],
];
import { MONSTERS } from '../shared/rules.js'; const WHO = Object.fromEntries(Object.entries(MONSTERS).map(([k, m]) => [k, m.n.replace(/^A /, 'a ').replace(/^The /, 'the ')]));
const CAUGHT = { col: 'A Collector caught you.', op: 'The Operator found you in the dark.', com: 'The Commuter was right behind you.', lis: 'The Listener heard you.', bri: 'The Paper Bride took your hand.', dro: 'The Drowned pulled you under.' };
const POWERS = Object.keys(CARDS).filter(k => CARDS[k].power), PLAIN = Object.keys(CARDS).filter(k => !CARDS[k].power);
const SOLO = ['simon', 'whack', 'buzzer', 'race', 'pinduel', 'worm', 'siege']; // played alone against the clock or a person. Losing is not guessing, so it never locks the team
const SURFACE = [0, 1, 2, 3, 4, 5, 9, 10, 11];
const boxZone = id => id === 5 ? [7] : id === 4 ? [8] : id === 3 ? [9, 10, 11] : SURFACE;
export class Game {
  constructor({ send, seed = Array.from(crypto.getRandomValues(new Uint32Array(8))).join('-'), minutes = 60, solo = false, rand, hostOnly = false } = {}) {
    Object.assign(this, { send, seed, minutes, solo, hostOnly, t: 0, phase: 'lobby', paused: false, teams: [], players: new Map(), nextId: 1 });
    this.rand = rand ?? (() => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296);
    this.build(); this.cols = LINES.map((_, i) => i); for (let i = 7; i > 0; i--) { const j = this.int(0, i); [this.cols[i], this.cols[j]] = [this.cols[j], this.cols[i]]; } // every match deals the team colors again
  }
  int(a, b) { return a + Math.floor(this.rand() * (b - a + 1)); }
  pick(a) { return a[Math.floor(this.rand() * a.length)]; }
  build() {
    const r = strong('place|' + this.seed);
    this.ch = LIST.map(c => ({ ...c, by: null, solved: new Set(), inst: {}, spot: Wd.stationSpots[c.zone][c.slot] }));
    this.items = []; this.npcs = []; this.notes = []; this.placed = []; this.mon = []; this.log = []; this.toyAt = {}; this.toyWon = new Set();
    const walls = r.shuffle(Wd.freeFaces.filter(f => !f.taken && !f.low)), usedF = [];
    const floor = z => { const c = Wd.floorSpots.filter(f => f.zone === z && f.cy !== Wd.RAIL_ROW); for (let k = 0; ; k++) { const f = r.pick(c), p = { x: f.x + r.int(-10, 10) / 10, z: f.z + r.int(-10, 10) / 10 }; if (k > 80 || (![...this.items, ...this.npcs].some(q => dist(p, q) < 5) && !Wd.LIFTS.some(l => dist(l, p) < 4) && openSpot(p.x, p.z))) return p; } };
    this.floor = floor;
    for (const c of this.ch) {
      if (c.shared && c.type !== 'op') continue; // operations are the same for everyone, so their notes can hang in the city
      const i = this.instance(c);
      for (const it of i.main.items ?? []) this.items.push({ id: this.items.length, ch: c.id, holder: null, since: 0, ...it, ...floor(c.zone) });
      for (const n of i.main.npcs ?? []) this.npcs.push({ id: this.npcs.length, ch: c.id, r: r() * 6.28, ...n, ...floor(c.zone) });
      for (const n of i.main.notes ?? (i.main.manual ? [i.main.manual] : [])) {
        const far = walls.filter(w => w.zone === c.zone && !usedF.includes(w) && dist(w, c.spot) > 10 && !usedF.some(u => dist(u, w) < 6)), few = c.type === 'op' && i.main.notes.length < 3, f = (few ? far.find(w => dist(w, c.spot) < 24) ?? far.sort((a, b) => dist(a, c.spot) - dist(b, c.spot))[0] : far[0]) ?? walls.find(w => w.zone === c.zone && !usedF.includes(w));
        if (n.title && i.main.manual) i.main.hints = [`${i.main.hints[0]} Look near case ${this.ch.filter(q => q.id !== c.id && q.zone === c.zone).sort((a, b) => dist(a.spot, f) - dist(b.spot, f))[0].no}.`, i.main.hints[1]];
        usedF.push(f); this.notes.push({ id: this.notes.length, ch: c.id, manual: !!i.main.manual, title: n.title, text: n.text, x: f.x, z: f.z, nx: f.nx, nz: f.nz });
      }
    }
    this.boxes = Array.from({ length: 6 }, (_, id) => ({ id, ...this.spot(boxZone(id)), at: 0 })); // one of the six is always in the sewer and one in the ward
    this.tools = Array.from({ length: 42 }, (_, id) => ({ id, kind: this.pick(Object.keys(TOOLS)), at: 0, ...this.spot([id % 12]) }));
    this.bikes = Wd.BIKES.map(b => ({ ...b, by: null, r: 0 }));
    this.doors = Wd.DOORS.map(d => ({ id: d.id, x: d.x, z: d.z, at: 0 }));
    ['walled', 'walled', 'b4', 'b4', 'school'].forEach(z => { const zi = ZONES.findIndex(q => q.id === z); this.mon.push({ id: this.mon.length, kind: 'op', zone: zi, ...this.spot([zi]), next: 0, path: null, r: 0 }); });
    this.mon.push({ id: this.mon.length, kind: 'lis', zones: [8], ...this.spot([8]), next: 0, r: 0 }); for (const kind of ['dro', 'dro']) this.mon.push({ id: this.mon.length, kind, zone: 7, ...this.spot([7]), next: 0, r: 0 });
  }
  spot(zs) { for (;;) { const f = this.pick(Wd.floorSpots.filter(f => zs.includes(f.zone) && f.cy !== Wd.RAIL_ROW)), p = { x: f.x + this.rand() * 2.4 - 1.2, z: f.z + this.rand() * 2.4 - 1.2 }; if (!SAFE.some(s => dist(s, p) < 8) && !Wd.LIFTS.some(l => dist(l, p) < 4) && !Wd.HATCHES.some(l => dist(l, p) < 2.5) && openSpot(p.x, p.z)) return p; } }
  instance(c, team) { const k = c.shared && c.type !== 'op' ? team.id : 'all', o = c.inst[k]; if (o) return o; const i = { ...make(c.id, this.seed + '|' + k), at: {}, lock: {}, own: {}, fails: {} }; i.steps.forEach(q => { q.s = {}; q.cl = {}; }); return c.inst[k] = i; }
  step(i, T) { return i.steps[i.at[T] ?? 0]; }

  // ----- people -----
  joinError(t) { return { t: 'err', m: t }; }
  addPlayer(conn, team, name) {
    const n = team.members.length, p = { id: this.nextId++, conn, name, team, x: Wd.SPAWN.x + (n - 1.5) * 1.1 + (team.id % 4) * 4 - 6, z: Wd.SPAWN.z, r: Math.PI, light: 1, token: this.token(), on: true, open: null, tools: [null, null, null], bag: [], stun: 0, safe: 0, imm: 0, energy: 0, bike: null, train: false, perch: null, perchCd: 0, tube: null, tubeUntil: 0, marks: 0, markAt: -1e9, ghost: 0, xray: 0, life: false, genius: false, flashAt: -1e9, loud: 0, loudAt: -1e9, allow: 10, last: this.t, seq: 0, solves: 0, slow: 0, lifted: 0 };
    team.empty = false; team.members.push(p); this.players.set(p.id, p); this.welcome(p); this.dirty = true; return p;
  }
  token() { return Array.from({ length: 4 }, () => Math.floor(this.rand() * 2 ** 32).toString(36).padStart(7, '0')).join(''); }
  create(conn, name, teamName) {
    name = clean(name, 16); teamName = clean(teamName, 20); if (!name || !teamName) return this.joinError('Type your name and a team name.');
    if (this.phase !== 'lobby') return this.joinError(this.phase === 'done' ? 'This match is over. Wait for the host to reset it.' : 'The match has started. You can still join a team that has a free seat.');
    const old = this.teams.find(t => t.empty); if (!old && this.teams.length >= 8) return this.joinError('All 8 teams are taken. Ask a team for its code.');
    if (this.teams.some(t => !t.empty && t.name.toLowerCase() === teamName.toLowerCase())) return this.joinError('That team name is taken.');
    let code; do code = Array.from({ length: 6 }, () => this.pick('ABCDEFGHJKMNPQRSTUVWXYZ'.split(''))).join(''); while (this.teams.some(t => t.code === code));
    const id = old ? old.id : this.teams.length, team = { id, name: teamName, code, score: 0, members: [], ready: false, cards: [], free: 3, frozen: 0, double: false, shield: false, fakes: [], fakeUntil: 0, disguise: null, thief: null, intel: false, dark: 0, spin: 0, bounty: 0, guard: 0, solved: 0, last: 0 };
    this.teams[id] = team; return this.addPlayer(conn, team, name);
  }
  join(conn, name, code) {
    name = clean(name, 16); code = String(code ?? '').toUpperCase().trim(); const team = this.teams.find(t => t.code === code);
    if (!name) return this.joinError('Type your name.'); if (!team) return { ...this.joinError('No team has that code.'), miss: 1 };
    if (this.phase === 'done') return this.joinError('This match is over. Wait for the host to reset it.');
    const gone = team.members.filter(m => !m.on), seat = gone.find(m => m.name.toLowerCase() === name.toLowerCase()) ?? (team.members.length >= 4 ? gone.filter(m => this.t - m.offAt > 20000).sort((a, b) => a.offAt - b.offAt)[0] : null) ?? gone.find(m => m.tube !== null || m.stun > this.t); // leaving and joining again is not a way out of a tube
    if (seat && !team.members.some(m => m !== seat && m.name.toLowerCase() === name.toLowerCase())) { seat.name = name; seat.token = this.token(); return this.resume(conn, seat.token); }
    if (team.members.length >= 4) return this.joinError('That team already has 4 players.'); if (team.members.some(m => m.name.toLowerCase() === name.toLowerCase())) return this.joinError('Someone on that team has that name.');
    const p = this.addPlayer(conn, team, name); for (const c of this.ch) for (const i of Object.values(c.inst)) for (const m of gone) if ((i.own[m.id] ?? 0) > this.t) i.own[p.id] = Math.max(i.own[p.id] ?? 0, i.own[m.id]); return p; // a new name does not skip someone's wait
  }
  resume(conn, token) { const p = typeof token === 'string' && [...this.players.values()].find(p => p.token === token); if (!p) return this.joinError('Your old seat is gone. Join again.'); p.conn = conn; p.on = true; p.open = null; p.last = this.t; this.welcome(p); if (this.phase === 'done') this.send(p, this.results(p, 1)); this.dirty = true; return p; }
  leave(p) { p.on = false; for (const c of this.ch) if (c.rival) for (const i of Object.values(c.inst)) { const S = this.step(i, p.team.id).s, k = p.team.id + ':' + p.id; if (S[k]?.on) { delete S[k]; i.own[p.id] = this.t + LOCK; } } // walking out of a game loses it
    p.open = null; this.dropBag(p); this.offBike(p); p.offAt = this.t; this.dirty = true; if (!p.team.members.some(q => q.on && q.tube === null)) for (const q of p.team.members) if (q.tube !== null) q.tubeUntil = Math.min(q.tubeUntil, this.t + 25000); }
  prune() { for (const p of [...this.players.values()]) if (!p.on && this.t - p.offAt > 45000) { p.team.members = p.team.members.filter(m => m !== p); this.players.delete(p.id); p.team.empty = !p.team.members.length; this.dirty = true; } }
  kick(id) { const p = this.players.get(id); if (!p) return; this.leave(p); p.team.members = p.team.members.filter(m => m !== p); this.players.delete(id); p.team.empty = !p.team.members.length; this.send(p, { t: 'kicked' }); }
  welcome(p) {
    this.send(p, { t: 'welcome', id: p.id, token: p.token, team: p.team.id, code: p.team.code, x: p.x, z: p.z, r: p.r, seq: p.seq, solo: this.solo, map: pack(p.team.map), log: this.log,
      cols: this.cols, ch: this.ch.map(c => ({ id: c.id, no: c.no, sec: c.sec, n: c.steps.length, title: c.title, rival: c.rival, type: c.type, d: c.d, pts: c.pts, zone: c.zone, shared: c.shared, x: c.spot.x, z: c.spot.z, nx: c.spot.nx, nz: c.spot.nz })) });
    this.sendState(p);
  }
  tell(p, m, k = 'info') { this.send(p, { t: 'toast', m, k }); }
  tellTeam(t, m, k) { t.members.forEach(p => p.on && this.tell(p, m, k)); }
  // the log is open to everyone: who took points, who got caught, who closed what
  event(m) { const e = { at: this.elapsed ?? 0, m }; this.log.push(e); if (this.log.length > 80) this.log.shift(); for (const p of this.players.values()) if (p.on) this.send(p, { t: 'log', e }); }
  news(m, k = 'news', quiet) { if (!quiet) this.event(m); for (const p of this.players.values()) if (p.on) this.send(p, { t: 'toast', m, k }); }
  fx(o, near) { for (const p of this.players.values()) if (p.on && (!near || dist(p, near) < 45)) this.send(p, { t: 'fx', ...o }); }
  tp(p, x, z, allow = 9) { p.x = x; p.z = z; p.seq++; p.allow = allow; p.tpAt = this.t; this.send(p, { t: 'tp', x, z, seq: p.seq }); }

  // ----- clock -----
  start() { if (this.phase !== 'lobby') return; this.teams.forEach(t => t.empty = !t.members.length); if (!this.teams.some(t => t.members.length)) return; this.phase = 'live'; this.t0 = this.t; this.end = this.t + this.minutes * MIN; for (const p of this.players.values()) { p.last = this.t; this.send(p, { t: 'go' }); } this.news('The last train leaves in 60 minutes. Good luck.'.replace('60', this.minutes)); this.dirty = true; }
  // why: 'time' the clock ran out, 'host' the host stopped it, 'clear' nothing left to solve
  finish(why = 'time') {
    if (this.phase !== 'live') return; this.why = why; this.played = this.t - this.t0; this.elEnd = this.elapsed; this.phase = 'done'; this.paused = false;
    for (const p of this.players.values()) { p.open = null; this.send(p, { t: 'close' }); } this.dirty = true; this.flush(); for (const p of this.players.values()) if (p.on) this.send(p, this.results(p)); this.onState?.();
  }
  stat(p, k, n = 1) { (p.stat ??= {})[k] = (p.stat[k] ?? 0) + n; }
  awards() {
    const P = [...this.players.values()], top = (k, n, f, min = 1) => { const v = Math.max(0, ...P.map(q => q.stat?.[k] ?? 0)); if (v < min) return null; const W = P.filter(q => (q.stat?.[k] ?? 0) === v); return { k, n, who: W.slice(0, 2).map(q => ({ name: q.name, team: q.team.id })), more: Math.max(0, W.length - 2), x: f(v) }; };
    return [top('solve', 'Lead detective', v => `${v} ${v === 1 ? 'case' : 'cases'} closed`), top('duel', 'Never bet against', v => `Beat ${v} ${v === 1 ? 'opponent' : 'opponents'}`), top('hard', 'Night shift', v => `${v} hard ${v === 1 ? 'case' : 'cases'}`), top('free', 'Left nobody behind', v => `Freed ${v} ${v === 1 ? 'teammate' : 'teammates'}`), top('caught', 'They know your name', v => `Caught ${v} ${v === 1 ? 'time' : 'times'}`), top('wrong', 'Stubborn', v => `${v} wrong answers, still here`, 3)].filter(Boolean).slice(0, 5);
  }
  results(p, again) { const T = p?.team; return { t: 'over', why: this.why, again: again ? 1 : 0, played: this.played, el: this.elEnd, cols: this.cols, cases: this.ch.length, board: this.board(), awards: this.awards(), you: p && { ...(p.stat ?? {}) }, mates: T && T.members.map(q => ({ name: q.name, n: q.stat?.solve ?? 0, pts: q.stat?.pts ?? 0 })).sort((a, b) => b.pts - a.pts) }; }
  get elapsed() { return this.phase === 'live' ? this.t - this.t0 : 0; }
  board() { return this.teams.filter(t => !t.empty).map(t => ({ id: t.id, name: t.name, score: t.score, solved: t.solved, n: t.members.filter(m => m.on).length, frozen: Math.max(0, t.frozen - this.t), last: t.last })).sort((a, b) => b.score - a.score || a.last - b.last); }
  tick(dt) {
    if (this.paused) return; dt = Math.min(dt, 250); this.t += dt; const now = this.t;
    if (this.phase === 'live') {
      if (now >= this.end) return this.finish('time'); const left = this.end - now, W = this.warned ??= new Set(); for (const m of [10, 5, 1]) { if (left > m * MIN) W.delete(m); else if (!W.has(m) && this.minutes > m) { W.add(m); if (left > (m - 1) * MIN) this.news(m === 1 ? 'One minute. The last train is pulling in.' : `${m} minutes until the last train.`, m === 1 ? 'train' : 'news'); } }
      this.train(); this.monsters(dt); this.fuses(); this.perches(); this.captives();
      if ((this.mapT = (this.mapT ?? 0) + dt) > 700) { this.mapT = 0; for (const T of this.teams) { let ch = false; T.map ??= new Uint8Array(Math.ceil(Wd.W * Wd.H / 8)); for (const p of T.members) if (p.on) { const a = Wd.cellOf(p.x), b = Wd.cellOf(p.z); const at = b * Wd.W + a + (p.perch === null ? 0 : 1e5); if (p.cell === at) continue; p.cell = at; for (let y = Math.max(0, b - 7); y <= Math.min(Wd.H - 1, b + 7); y++) for (let x = Math.max(0, a - 7); x <= Math.min(Wd.W - 1, a + 7); x++) { const k = y * Wd.W + x; if (!(T.map[k >> 3] >> (k & 7) & 1) && Math.hypot(Wd.center(x) - p.x, Wd.center(y) - p.z) < (p.perch === null ? 15 : 27)) { T.map[k >> 3] |= 1 << (k & 7); ch = true; } } } if (ch) { const m = pack(T.map); for (const p of T.members) if (p.on) this.send(p, { t: 'map', m }); } } }
      if (!this.liftNews && this.elapsed > 4 * MIN) { this.liftNews = true; this.news('Lifts in the Data Center and the Arcade go down to Sublevel B4. Ten more cases are waiting there.'); }
      const spread = Math.floor((this.t - this.t0) / (7 * MIN)); if (spread !== this.pinged) { if (this.pinged !== undefined && this.teams.length > 1) { const lead = this.board()[0], m = lead && this.teams[lead.id].members.find(q => q.on); if (m && lead.score > 0) { const z = Wd.zoneAt(Wd.cellOf(m.x), Wd.cellOf(m.z)); this.news(`${lead.name} leads and was just seen near ${ZONES[z]?.name ?? 'the main avenue'}.`); } } this.pinged = spread; }
      for (const it of this.items) if (it.holder && now - it.since > 8 * MIN) { const p = this.players.get(it.holder); if (p) { p.bag = p.bag.filter(b => b !== it.id); this.tell(p, `The ${it.name} slipped out of your bag. Evidence can only be carried for 8 minutes. It lies in the same district again.`, 'bad'); } Object.assign(it, { holder: null, ...this.floor(this.ch[it.ch].zone) }); this.dirty = true; }
    }
    if (this.phase === 'lobby') this.prune();
    this.snapT = (this.snapT ?? 0) + dt; if (this.snapT >= 80) { this.snapT = 0; this.snap(); }
    this.stT = (this.stT ?? 0) + dt; if ((this.dirty && this.stT > 180) || this.stT > 1000) this.flush();
  }
  flush() { this.stT = 0; this.dirty = false; for (const p of this.players.values()) if (p.on) this.sendState(p); this.onState?.(); }
  sendState(p) {
    const T = p.team, now = this.t, left = u => Math.max(0, u - now);
    this.send(p, { t: 'state', phase: this.phase, open: !this.hostOnly, paused: this.paused, left: this.phase === 'live' ? this.end - now : this.minutes * MIN, el: this.elapsed, teams: this.board(), me: {
      code: T.code, ready: T.ready, members: T.members.map(m => ({ id: m.id, name: m.name, on: m.on, solving: m.open })), cards: T.cards, free: T.free, double: T.double, shield: T.shield, frozen: left(T.frozen), dark: left(T.dark), spin: left(T.spin), bounty: left(T.bounty), disguise: T.disguise && T.disguise.until > now ? { as: T.disguise.as, left: left(T.disguise.until) } : null,
      tools: p.tools, bag: p.bag.map(i => ({ id: i, name: this.items[i].name, kind: this.items[i].kind })), stun: left(p.stun), grab: p.grab ? { by: p.grab.k, need: p.grab.need, n: p.grab.n, left: Math.max(0, CATCH.grabMs - (now - p.grab.at)) } : null, energy: left(p.energy), bike: p.bike !== null, train: p.train, line: p.line ?? 0, perch: p.perch, perchLeft: p.perch === null ? 0 : left(p.perchUntil), tube: p.tube, tubeLeft: p.tube === null ? 0 : left(p.tubeUntil), marked: p.marks ? left(p.markAt + CATCH.memory) : 0, ghost: left(p.ghost), xray: left(p.xray), life: p.life, genius: p.genius },
      fakes: left(T.fakeUntil) ? T.fakes : [], decoys: this.placed.filter(d => d.kind === 'decoy' && d.team !== T.id && d.until > now).map(d => ({ x: d.x, z: d.z, zone: d.zone })),
      ch: this.ch.map(c => c.solved.has(T.id) ? 1 : c.by !== null ? 2 + c.by : 0), also: this.ch.map(c => { let m = 0; if (c.shared) for (const x of c.solved) if (x !== T.id) m |= 1 << x; return m; }) });
  }
  snap() {
    const now = this.t, P = [...this.players.values()].filter(p => p.on);
    for (const p of P) {
      const far = p.xray > now ? 75 : 0, near = o => dist(o, p) < (far || 48), close = o => dist(o, p) < (far || 26);
      const ps = []; for (const q of P) { if (q === p) continue; const mine = q.team === p.team; if (!mine && !near(q)) continue; let tm = q.team.id; const d = q.team.disguise; if (!mine && d && d.until > now) tm = d.as; ps.push([q.id, +q.x.toFixed(2), +q.z.toFixed(2), +q.r.toFixed(2), tm, q.name, (q.stun > now ? 1 : 0) | (q.bike !== null ? 2 : 0) | (q.open !== null ? 4 : 0) | (q.train ? 8 : 0) | (q.light ? 16 : 0) | (q.perch !== null ? 32 : 0) | (q.tube !== null ? 64 : 0) | (q.grab ? 128 : 0), mine ? 1 : 0, q.team.members.indexOf(q)]); }
      this.send(p, { t: 'snap', now, el: this.elapsed, ps, mon: this.mon.filter(m => near(m) && !(m.gone > now)).map(m => [m.id, m.kind, +m.x.toFixed(2), +m.z.toFixed(2), +m.r.toFixed(2), (m.chase ? 1 : 0) | (m.stun > now || m.held ? 2 : 0) | (m.flee > now ? 4 : 0), ...this.reach(m)]),
        box: this.boxes.filter(b => b.at <= now && close(b)).map(b => [b.id, b.x, b.z]), tl: this.tools.filter(b => b.at <= now && close(b)).map(b => [b.id, b.x, b.z, b.kind]),
        it: this.items.filter(b => !b.holder && !this.ch[b.ch].by && this.ch[b.ch].by !== 0 && close(b)).map(b => [b.id, b.x, b.z, b.kind, b.name]), npc: this.npcs.filter(near).map(n => [n.id, n.x, n.z, n.r, n.c, n.h, n.b]), nt: this.notes.filter(close).map(n => [n.id, n.x, n.z, n.nx, n.nz, n.manual ? 1 : 0, n.title]),
        bk: this.bikes.filter(b => b.by === null && near(b)).map(b => [b.id, +b.x.toFixed(2), +b.z.toFixed(2), b.r]), pl: this.placed.filter(d => d.kind !== 'decoy' && near(d) && (d.kind !== 'trap' || d.team === p.team.id || dist(d, p) < 5)).map(d => [d.id, d.kind, d.x, d.z, d.until - now]) });
    }
  }

  // ----- messages from players -----
  handle(p, m) {
    if (!m || typeof m !== 'object') return; const now = this.t;
    if (m.t === 'begin' && this.phase === 'lobby') { if (!this.hostOnly) { this.start(); this.news(`${p.name} started the match.`); } return; } // testing: no host needed
    if (m.t === 'ready' && this.phase === 'lobby') { p.team.ready = !p.team.ready; this.dirty = true; const T = this.teams.filter(t => t.members.length); if (this.solo || (T.length > 1 && !this.hostOnly && T.every(t => t.ready))) this.start(); return; }
    if (m.t === 'chat') { const s = clean(m.m, 120); if (s && now - (p.chatAt ?? -1e9) > 700) { p.chatAt = now; p.team.members.forEach(q => q.on && this.send(q, { t: 'chat', from: p.name, m: s })); } return; }
    if (this.paused || this.phase !== 'live') return;
    if (m.t === 'pos') return this.move(p, m);
    if (m.t === 'close') { if (p.open !== null && now - (p.graceAt ?? -1e9) > 25000) { p.graceAt = now; p.safe = Math.max(p.safe, now + 5000); } p.open = null; this.dirty = true; return; }
    if (m.t === 'ping' && Number.isFinite(m.x) && Number.isFinite(m.z)) { if (now - (p.pingAt ?? -1e9) > 1500) { p.pingAt = now; p.team.members.forEach(q => q.on && this.send(q, { t: 'ping', x: m.x, z: m.z, from: p.name })); } return; }
    if (m.t === 'card') return this.card(p, m.i, m.at);
    if (p.tube !== null) { if (m.t === 'pull' && now - (p.pullAt ?? -1e9) > 1000) { p.pullAt = now; p.tubeUntil -= CATCH.pull; this.dirty = true; } return; }
    if (p.grab) { if (m.t === 'pull' && now - (p.pullAt ?? -1e9) >= 70) { p.pullAt = now; if (++p.grab.n >= p.grab.need) this.slip(p, 'You tore yourself free. Run.'); } else if (m.t === 'flash') this.flash(p); else if (m.t === 'quit' && this.solo) this.finish('host'); return; }
    if (p.stun > now) return this.tell(p, 'You are frozen.', 'bad');
    if (m.t === 'quit' && this.solo) return this.finish('host'); if (m.t === 'use') return this.use(p, m); if (m.t === 'act') return this.act(p, m); if (m.t === 'ans') return this.answer(p, m); if (m.t === 'clue') return this.clue(p, m);
    if (m.t === 'flash') return this.flash(p); if (m.t === 'tool') return this.tool(p, m.i); if (m.t === 'drop') { if (p.bag.length) { this.dropBag(p); this.tell(p, 'Dropped what you were carrying.'); } this.dirty = true; }
  }
  move(p, m) {
    if (![m.x, m.z, m.r].every(Number.isFinite)) return; const now = this.t; if (m.seq !== p.seq) { if (now - (p.tpAt ?? 0) > 1000) { p.tpAt = now; this.send(p, { t: 'tp', x: p.x, z: p.z, seq: p.seq }); } return; } p.r = m.r; p.light = m.f ? 1 : 0;
    const dt = Math.min(1000, now - p.last); p.last = now; if (p.train || p.perch !== null || p.tube !== null || p.grab) return;
    const v = p.stun > now || p.slow > now ? 0 : p.bike !== null ? SPEED.bike : p.energy > now ? SPEED.energy : SPEED.run; p.allow = Math.min(p.allow + v * 1.3 * dt / 1000, v ? 9 : 0); // short lag bursts are fine, teleports are not
    const d = Math.hypot(m.x - p.x, m.z - p.z);
    if (d > p.allow + 0.01 || !Wd.walkable(m.x, m.z, 0.2) || (d > 1 && !Wd.los(p.x, p.z, m.x, m.z))) return this.tp(p, p.x, p.z, p.allow);
    const ox = p.x, oz = p.z, seg = q => { const k = d ? Math.max(0, Math.min(1, ((q.x - ox) * (m.x - ox) + (q.z - oz) * (m.z - oz)) / (d * d))) : 0; return Math.hypot(q.x - ox - (m.x - ox) * k, q.z - oz - (m.z - oz) * k); }; p.wd = (p.wd ?? 0) + d; p.wt = (p.wt ?? 0) + dt; if (p.wt >= 500) { const v = p.wd / p.wt * 1000, n = p.bike !== null && v > 3 ? 40 : v > 6.8 ? 28 : v > 3 ? 4 : 0; if (n) { p.loud = n; p.loudAt = now; } p.wd = p.wt = 0; } /* noise, measured over half a second */ p.allow -= d; p.x = m.x; p.z = m.z; if (p.bike !== null) { const b = this.bikes[p.bike]; b.x = p.x; b.z = p.z; b.r = p.r; }
    if (p.freeing) { const q = this.players.get(p.freeing.id); if (!q || dist(p, q) > USE + .8) p.freeing = null; }
    if (p.open !== null && dist(p, this.front(this.ch[p.open].spot)) > 5) { p.open = null; this.send(p, { t: 'close' }); this.dirty = true; }
    for (const q of this.placed) if (q.kind === 'trap' && !q.done && q.team !== p.team.id && seg(q) < 0.9 && !(p.team.disguise?.until > now && p.team.disguise.as === q.team)) { q.done = true; q.until = now; p.slow = now + 8000; p.allow = 0; this.offBike(p); this.send(p, { t: 'fx', k: 'trap', ms: 8000 }); this.fx({ k: 'snapsound', x: q.x, z: q.z }, q); this.tellTeam(this.teams[q.team], `Your mousetrap caught ${p.name} from ${p.team.name}.`, 'good'); }
  }
  front(s) { return { x: s.x + s.nx * 1.4, z: s.z + s.nz * 1.4 }; }
  use(p, m) {
    const now = this.t, id = m.id, get = a => Number.isInteger(id) ? a[id] : undefined, ok = (o, r = USE) => o && dist(o, p) < r;
    if (m.k === 'train') { const TR = Wd.RAILS.map((z, line) => ({ ...Wd.trainAt(this.elapsed / 1000, line), z, line })); if (p.train) { const tr = TR[p.line]; if (tr.active && !tr.moving) this.offTrain(p, tr.x); else this.tell(p, 'Wait for the next stop.'); return; } const near = TR.filter(tr => tr.active && !tr.moving && Math.abs(p.z - tr.z) < 7 && Math.abs(p.x - tr.x) < Wd.TRAIN_LEN / 2 + 2), tr = near.find(t => t.line === id) ?? near[0]; if (tr) { this.offBike(p); p.train = true; p.line = tr.line; p.open = null; this.dirty = true; this.tell(p, 'You are on board. Press E at any stop to get off.'); } return; }
    if (p.train) return;
    if (m.k === 'perch') {
      if (p.perch !== null) return this.offPerch(p); const w = get(Wd.PERCHES); if (!ok(w, 4)) return; if (p.perchCd > now) return this.tell(p, `Catch your breath. ${Math.ceil((p.perchCd - now) / 1000)} seconds.`);
      if ([...this.players.values()].some(q => q.perch === w.id)) return this.tell(p, 'Someone is already up there.'); this.offBike(p); this.shutCase(p); this.tp(p, w.px, w.pz); p.perch = w.id; p.perchUntil = now + PERCH_MS; this.dirty = true; return this.send(p, { t: 'fx', k: 'climb' });
    }
    if (p.perch !== null) return;
    if (m.k === 'free') { // hold E: one message at the start, one at the end
      const q = this.players.get(id); if (!q || q === p || !ok(q, USE + .8) || (q.tube === null && q.stun <= now)) return; const ally = q.team === p.team; if (!ally && q.tube === null) return;
      if (!m.done) { p.freeing = p.open === null && p.stun <= now ? { id, at: now, tube: q.tube } : null; return; } const f = p.freeing; p.freeing = null; if (f?.id !== id || f.tube !== q.tube || p.open !== null || p.stun > f.at || now - f.at < CATCH.hold - 300 || now - f.at > CATCH.hold + 2500) return;
      if (q.tube === null) { this.stat(p, 'free'); q.stun = 0; q.safe = now + 8000; this.send(q, { t: 'fx', k: 'freed' }); this.tellTeam(p.team, `${p.name} freed ${q.name}.`, 'good'); this.dirty = true; return; }
      if (!ally) { const n = Math.min(CATCH.ransom, q.team.score), got = p.team.frozen <= now ? n : 0; q.team.score -= n; p.team.score += got; this.tell(p, got ? `You let ${q.name} out for ${got} points.` : `You let ${q.name} out for nothing.`, 'good'); return this.release(q, `${p.name} from ${p.team.name} let you out.${n ? ` It cost your team ${n} points.` : ''}`); }
      this.stat(p, 'free'); return this.release(q, `${p.name} got you out.`);
    }
    if (m.k === 'hatch') { const l = get(Wd.HATCHES); if (!ok(l, 4)) return; const o = Wd.HATCHES[l.to]; this.offBike(p); this.shutCase(p); this.send(p, { t: 'fx', k: 'climb', to: 1 }); if (now - (p.hatchAt ?? -1e9) > 25000) { p.safe = Math.max(p.safe, now + 4000); p.hatchAt = now; } this.tp(p, o.x + o.nx * 1.5, o.z + o.nz * 1.5); return; }
    if (m.k === 'bike') { if (p.bike !== null) { this.offBike(p); this.dirty = true; return; } const b = get(this.bikes); if (ok(b) && b.by === null) { b.by = p.id; p.bike = b.id; this.dirty = true; } return; }
    if (m.k === 'st') { const c = get(this.ch); if (ok(c && this.front(c.spot), 4.2)) this.openCh(p, c); return; }
    if (m.k === 'box') { const b = get(this.boxes); if (!ok(b) || b.at > now) return; if (p.team.cards.length >= 3) return this.tell(p, 'Your team already holds 3 talismans. Use one first.', 'bad'); const late = this.end - now < 11 * MIN, c = this.pick((this.rand() < .5 ? POWERS : PLAIN).filter(k => !(late && k === 'swap'))); p.team.cards.push(c); Object.assign(b, this.spot(boxZone(b.id)), { at: now + 60000 }); this.tellTeam(p.team, `${p.name} found a talisman: ${CARDS[c].n}. ${CARDS[c].d}`, 'card'); this.send(p, { t: 'fx', k: 'card', c }); this.dirty = true; return; }
    if (m.k === 'tool') { const b = get(this.tools); if (!ok(b) || b.at > now) return; const s = p.tools.indexOf(null); if (s < 0) return this.tell(p, 'Your 3 tool slots are full.', 'bad'); p.tools[s] = b.kind; Object.assign(b, this.spot([this.int(0, 11)]), { at: now + 75000, kind: this.pick(Object.keys(TOOLS)) }); this.tell(p, `${TOOLS[p.tools[s]].n}. ${TOOLS[p.tools[s]].d}`, 'good'); this.dirty = true; return; }
    if (m.k === 'item') { const b = get(this.items); if (!ok(b) || b.holder || this.ch[b.ch].by !== null) return; b.holder = p.id; b.since = now; p.bag.push(b.id); { const c = this.ch[b.ch], need = c.type === 'hunt' ? this.instance(c, p.team).main.pub.need : 0, have = need ? this.items.filter(x => x.ch === c.id && x.holder && this.players.get(x.holder)?.team === p.team).length : 0; this.tellTeam(p.team, need ? `${p.name} picked up a ${b.name.toLowerCase()}. ${have} of ${need}${have >= need ? `. Bring them to case ${c.no}.` : '.'}` : `${p.name} picked up a ${b.name}.`, 'good'); } this.dirty = true; return; }
    if (m.k === 'note') { const n = get(this.notes); if (ok(n)) { this.send(p, { t: 'note', title: n.title, text: n.text }); const c = this.ch[n.ch]; if (c.type === 'op' && !c.solved.has(p.team.id)) { const s = this.instance(c, p.team).steps[0].s[p.team.id] ??= {}; if (!s.found?.[n.id]) { (s.found ??= {})[n.id] = { title: n.title, text: n.text }; this.tellTeam(p.team, `${p.name} found "${n.title}". It is in the file of case ${c.no} now.`, 'good'); this.opNews(p.team, c); } } } return; }
    if (m.k === 'npc') { const n = get(this.npcs); if (!ok(n)) return; const c = this.ch[n.ch], T = p.team.id; if (c.by !== null) return this.tell(p, '"Someone already found who you are looking for."'); const i = this.instance(c); const w = this.held(i, p); if (w) return this.tell(p, `"You scared someone here. I am not talking." Wait ${Math.ceil(w / 1000)} seconds.`, 'bad'); if (n.good) return this.solve(p, c); return this.tell(p, this.miss(p, i) ? '"Two of you now? Leave me alone." Your whole team waits a minute.' : '"You have the wrong person." Now nobody here talks to you for a minute.', 'bad'); }
    if (m.k === 'toy') {
      const t = get(Wd.TOYS); if (!ok(t, 4) || now - (this.toyAt[id] ?? -1e9) < 2500) return; this.toyAt[id] = now; this.fx({ k: 'toy', id }, t); p.loud = 24; p.loudAt = now; this.alarm(t.x, t.z, 22, true);
      if (!this.toyWon.has(id)) { this.toyWon.add(id); const s = p.tools.indexOf(null); if (this.rand() < .4 && s >= 0) { p.tools[s] = this.pick(Object.keys(TOOLS)); this.tell(p, `Something fell out: a ${TOOLS[p.tools[s]].n.toLowerCase()}.`, 'good'); this.dirty = true; } else if (this.rand() < .5) { const n = this.pay(p.team, 25, false); if (n) this.tell(p, `Coins rattle loose. ${n} points.`, 'good'); this.dirty = true; } else this.tell(p, 'Nothing falls out. Something heard it, though.'); } return;
    }
    if (m.k === 'lift') { const l = get(Wd.LIFTS); if (!ok(l, 4)) return; const o = Wd.LIFTS[l.to]; this.offBike(p); this.shutCase(p); this.send(p, { t: 'fx', k: 'lift', down: l.id < 2 }); this.tp(p, o.x + o.nx * 1.6, o.z + o.nz * 1.6); return; }
    if (m.k === 'door') { const d = get(this.doors); if (!ok(d)) return; if (d.at > now) return this.tell(p, 'It is open and empty.'); d.at = now + 5 * MIN; const x = this.rand(); if (x < 0.3 && p.tools.includes(null)) { const k = this.pick(Object.keys(TOOLS)); p.tools[p.tools.indexOf(null)] = k; this.tell(p, `Behind the door: a ${TOOLS[k].n.toLowerCase()}.`, 'good'); } else if (x < 0.5) { const n = this.pay(p.team, 50, false); this.tell(p, n ? `Behind the door: a cash box. ${n} points.` : 'Behind the door: a cash box, but your scoring is frozen.', 'good'); } else if (x < 0.6 && p.team.cards.length < 3) { const c = this.pick(this.rand() < .5 ? POWERS : PLAIN); p.team.cards.push(c); this.send(p, { t: 'fx', k: 'card', c }); this.tell(p, `Behind the door: a ${CARDS[c].n} talisman.`, 'card'); } else { this.send(p, { t: 'fx', k: 'scare' }); this.alarm(d.x, d.z, 45); this.tell(p, 'It said do not open. Something heard that.', 'bad'); } this.dirty = true; return; }
    if (m.k === 'player') { const q = this.players.get(id), D = p.team.disguise; if (!ok(q) || q.tube !== null || q.team === p.team || !D || D.until < now || D.as !== q.team.id) return; if (D.done.has(q.id)) return this.tell(p, 'You already picked that pocket.'); D.done.add(q.id); const n = Math.min(75, q.team.score); q.team.score -= n; p.team.score += n; this.tell(p, `Lifted ${n} points from ${q.name}.`, 'good'); this.tell(q, `That was not your teammate. ${n} points are gone.`, 'bad'); this.event(`${p.name} from ${p.team.name} picked ${q.name}'s pocket and took ${n} points from ${q.team.name}.`); this.dirty = true; }
  }
  openCh(p, c) {
    const T = p.team.id, now = this.t; if (c.solved.has(T)) return this.tell(p, 'Your team already solved this one.'); if (c.by !== null) return this.tell(p, `${this.teams[c.by].name} got here first.`, 'bad');
    const i = this.instance(c, p.team); this.offBike(p);
    if (c.type === 'hunt') { const q = i.main, held = this.items.filter(x => x.ch === c.id && x.holder && this.players.get(x.holder)?.team === p.team).length; if (held >= q.pub.need) return this.solve(p, c); q.view = { ...q.pub, held }; }
    if (c.type === 'key' && !p.bag.some(b => this.items[b].ch === c.id) && p.bag.some(b => this.items[b].kind === 'key')) this.tell(p, 'The key you carry has a different room number on its tag.', 'bad');
    if (c.type === 'key') { const mine = p.bag.map(b => this.items[b]).filter(x => x.ch === c.id); if (mine.some(x => x.good)) return this.solve(p, c); if (mine.length) { const w = this.held(i, p); if (w) return this.tell(p, `The handle is still buzzing. Wait ${Math.ceil(w / 1000)} seconds.`, 'bad'); this.miss(p, i); this.alarm(p.x, p.z, 40); return this.tell(p, 'Wrong key. The door alarm is ringing. Try again in a minute.', 'bad'); } }
    p.open = c.id; this.show(p, c, i); this.dirty = true;
  }
  hintsOf(st, T) { return st.type === 'op' ? TYPES.op.hints(st, st.s[T]) : st.hints; }
  // everyone on the team who has this operation open sees the same progress
  opNews(T, c, extra = {}) { const st = this.step(this.instance(c, T), T.id); for (const q of T.members) if (q.on && q.open === c.id) this.send(q, { t: 'rep', id: c.id, o: { view: TYPES.op.view(st, st.s[T.id]), ...extra } }); }
  show(p, c, i, next) { const T = p.team.id, st = this.step(i, T), HH = this.hintsOf(st, T); if (p.genius && HH.some(m => !(st.cl[T] ?? []).some(x => x.m === m))) { p.genius = false; const L = st.cl[T] ??= []; for (const m of HH) if (!L.some(x => x.m === m)) L.push({ m }); } this.send(p, { t: 'open', id: c.id, next, at: i.at[T] ?? 0, steps: i.steps.map(q => q.type), type: st.type, pub: st.type === 'op' ? TYPES.op.view(st, st.s[T]) : st.view ?? st.pub, clues: (st.cl[T] ?? []).map(x => ({ m: x.m })), lock: this.held(i, p), team: (i.lock[T] ?? 0) > this.t ? 1 : 0, warn: SOLO.includes(st.type) ? null : this.mates(i, p).map(q => ({ who: q.name, ms: i.own[q.id] - this.t }))[0] ?? null, brief: c.brief, free: p.team.free }); }
  // how long this player has to wait here: the whole team's lock, or their own
  held(i, p) { return Math.max(0, (i.lock[p.team.id] ?? 0) - this.t, (i.own[p.id] ?? 0) - this.t); }
  mates(i, p) { return p.team.members.filter(q => q !== p && (i.own[q.id] ?? 0) > this.t); }
  // First miss: only that person waits. A second person missing while the first still waits locks the whole team, so nobody can take turns guessing.
  miss(p, i, solo) { const T = p.team.id; if (!solo && this.mates(i, p).length) { i.lock[T] = this.t + LOCK; return true; } i.own[p.id] = this.t + LOCK; return false; }
  cur(p, m, look) { const c = this.ch[p.open]; if (c && dist(p, this.front(c.spot)) > 6) { this.shutCase(p); return null; } if (!c || m.id !== c.id || c.by !== null || c.solved.has(p.team.id)) return null; const i = this.instance(c, p.team), T = p.team.id; if (m.at !== undefined && m.at !== (i.at[T] ?? 0)) return null; const w = this.held(i, p); if (w && !look) { this.send(p, { t: 'res', id: c.id, ok: false, lock: w, team: (i.lock[T] ?? 0) > this.t ? 1 : 0 }); return null; } return { c, i, T, st: this.step(i, T) }; }
  fail(p, c, i, T, extra = {}) {
    const st = this.step(i, T), solo = SOLO.includes(st.type), all = this.miss(p, i, solo); i.fails[T] = (i.fails[T] ?? 0) + 1; this.stat(p, 'wrong'); const busy = p.team.members.filter(q => q !== p && q.on && q.open === c.id && !this.held(i, q)), wipe = ['rogue', 'bomb'].includes(st.type) && (all || !busy.length || extra.late || st.s[T]?.log?.length >= st.pub.n); if (wipe) st.s[T] = {}; delete st.s[T + ':' + p.id]; this.send(p, { t: 'res', id: c.id, ok: false, lock: LOCK, team: all ? 1 : 0, ...extra });
    for (const q of p.team.members) if (q !== p && q.on) { if (all) { if (q.open === c.id) this.send(q, { t: 'res', id: c.id, ok: false, lock: LOCK, team: 1 }); } else if (!solo && q.open === c.id) this.send(q, { t: 'warn', id: c.id, who: p.name, ms: LOCK }); }
    if (wipe && !all) busy.forEach(q => this.show(q, c, i)); // what a teammate is working on only starts over when it has to
    if (st.type === 'elevator') { this.send(p, { t: 'fx', k: 'scare' }); this.alarm(p.x, p.z, 50); } else if (c.d >= 3) { this.alarm(p.x, p.z, 1); if (this.lure(p)) this.tell(p, 'That made a noise. Something is coming to look.', 'bad'); }
  }
  // the closest creature that is allowed here walks over to where the noise was
  lure(p) { const down = p.z > 46 * Wd.CELL, z = Wd.zoneAt(Wd.cellOf(p.x), Wd.cellOf(p.z)), m = this.mon.filter(m => !(m.gone > this.t) && (m.z > 46 * Wd.CELL) === down && (m.kind === 'col' || m.zone === z || m.zones?.includes(z)) && ['col', 'op', 'lis', 'com'].includes(m.kind) && dist(m, p) < 90).sort((a, b) => dist(a, p) - dist(b, p))[0]; if (!m) return false; m.goal = { x: p.x, z: p.z }; m.goalUntil = this.t + 40000; m.path = null; m.next = 0; return true; }
  act(p, m) {
    if (!m.a || typeof m.a !== 'object') return; const op = this.ch[p.open]?.type === 'op'; if (op && m.a.c !== 'q') { if (this.t - (p.opAt ?? -1e9) < 50) return; p.opAt = this.t; } const k = this.cur(p, m, op && m.a.c !== 'q'); if (!k) return; /* after a wrong answer you may keep looking around in an operation */ const { c, i, T, st } = k, A = TYPES[st.type].act; if (!A) return;
    const solo = SOLO.includes(st.type), sk = solo ? T + ':' + p.id : T, s = st.s[sk] ??= {}; if (solo && m.a.start) { if (s.run) { st.s[sk] = {}; return this.fail(p, c, i, T, { m: 'You left in the middle. That counts as a loss.', boom: 1 }); } s.run = 1; } // each player has their own round, and leaving one is a miss
    const o = A(st, m.a, s, this.t);
    if (o.boom) { p.team.score = Math.max(0, p.team.score - 25); this.event(`${p.name} from ${p.team.name} set off a bomb and lost 25 points.`); this.fx({ k: 'boom', x: c.spot.x, z: c.spot.z }, c.spot); this.dirty = true; return this.fail(p, c, i, T, { m: `${o.fail} Boom. You lost 25 points.`, boom: 1, late: o.late }); }
    if (typeof o.out === 'string' || o.miss === 1 || o.over === 1) { this.send(p, { t: 'rep', id: c.id, o }); return this.fail(p, c, i, T, { m: o.out ?? (o.miss === 1 ? 'Missed.' : `You got ${o.pct} percent. You need ${st.pub.need}.`) }); }
    if (o.reset !== undefined) { st.miss = (st.miss ?? 0) + 1; if (st.miss % 3 === 0) { this.alarm(p.x, p.z, 25); this.tell(p, 'The rattling carried down the street.', 'bad'); } }
    if (o.stage) { i.fails[T] = 0; st.cl[T] = []; const n = this.pay(p.team, STAGE, false); this.stat(p, 'pts', n); this.tellTeam(p.team, `${p.name} finished stage ${s.k} of ${st.pub.n}: ${c.title}. ${n} points.`, 'good'); this.opNews(p.team, c, { stage: 1 }); for (const q of p.team.members) if (q.open === c.id) this.send(q, { t: 'clues', id: c.id, clues: [], free: p.team.free }); this.dirty = true; return; }
    if (o.win) return this.solve(p, c); this.send(p, { t: 'rep', id: c.id, o }); if (o.fresh) this.opNews(p.team, c);
  }
  answer(p, m) { const k = this.cur(p, m); if (!k) return; const { c, i, T, st } = k; let ok = false; if (['hunt', 'key', 'missing'].includes(st.type) || m.a === undefined || m.a === null || (typeof m.a === 'string' && !m.a.trim())) return this.tell(p, 'Nothing to check yet.'); /* an empty answer is not a wrong one */ try { ok = !!TYPES[st.type].check(st.sol, m.a, st.s[T] ?? {}, st.pub); } catch { ok = false; } if (ok) return this.solve(p, c); this.fail(p, c, i, T); }
  clue(p, m = {}) {
    const c = this.ch[p.open]; if (!c || c.by !== null) return; const T = p.team, I = this.instance(c, T); if (m.at !== undefined && m.at !== (I.at[T.id] ?? 0)) return; const i = this.step(I, T.id), L = i.cl[T.id] ??= [], real = L.filter(x => !x.f).length, HH = this.hintsOf(i, T.id); if (real >= HH.length) return this.tell(p, 'No more clues for this one.');
    if (T.free > 0) T.free--; else { if (T.score < 50) return this.tell(p, 'A clue costs 50 points and your team does not have that yet.', 'bad'); T.score -= 50; }
    if (T.intel) { T.intel = false; L.push({ m: i.fake, f: 1 }); } else L.push({ m: HH[real] });
    T.members.forEach(q => q.open === c.id && this.send(q, { t: 'clues', id: c.id, clues: L.map(x => ({ m: x.m })), free: T.free })); T.members.forEach(q => q !== p && q.on && this.tell(q, `${p.name} used a team clue. ${T.free ? `${T.free} free left.` : 'The next ones cost 50 points.'}`)); this.dirty = true;
  }
  pay(T, n, solve = true) { const now = this.t; if (T.frozen > now) return 0; if (solve && T.double) { n *= 2; T.double = false; } if (solve && T.thief && T.thief.until > now) { const h = Math.floor(n / 2), o = this.teams[T.thief.by]; o.score += h; n -= h; this.event(`${o.name} stole ${h} points from ${T.name} with a stolen identity.`); this.tellTeam(o, `Identity theft paid off. ${h} points from ${T.name}.`, 'good'); this.tellTeam(T, `${o.name} used your identity and took ${h} points.`, 'bad'); T.thief = null; } T.score += n; T.last = now; return n; }
  solve(p, c) {
    const T = p.team; if (c.solved.has(T.id) || c.by !== null) return; const i = this.instance(c, T), k = i.at[T.id] ?? 0;
    if (k + 1 < i.steps.length) { i.at[T.id] = k + 1; i.lock[T.id] = 0; T.members.forEach(q => delete i.own[q.id]); for (const q of T.members) if (q.on && q.open === c.id) this.show(q, c, i, 1); this.dirty = true; return; } // one step done, the case goes on
    c.solved.add(T.id); if (!c.shared) c.by = T.id; T.solved++; p.solves++; const n = this.pay(T, c.type === 'op' ? c.pts - STAGE * (this.step(i, T.id).pub.n - 1) : c.pts); this.stat(p, 'solve'); this.stat(p, 'pts', n); if (c.rival) this.stat(p, 'duel'); if (c.d >= 3) this.stat(p, 'hard');
    const here = p.open === c.id; for (const q of this.players.values()) if (q.open === c.id && (q.team === T || !c.shared)) { q.open = null; q.safe = Math.max(q.safe, this.t + 8000); this.send(q, { t: 'done', id: c.id, mine: q.team === T, who: p.name, team: T.name, pts: n }); }
    if (!here) this.send(p, { t: 'fx', k: 'win', pts: n });
    if (!c.shared) for (const o of this.teams) if (o !== T && !o.empty && i.at[o.id] > 0) { const m = this.pay(o, PART * i.at[o.id], false); if (m) this.event(`${o.name} keeps ${m} points for the steps they finished in case ${c.no}.`); if (m) this.tellTeam(o, `${T.name} closed ${c.title} first. You keep ${m} points for the steps you finished.`); }
    for (const it of this.items) if (it.ch === c.id) { if (it.holder) { const h = this.players.get(it.holder); if (h) { h.bag = h.bag.filter(b => b !== it.id); if (h !== p) this.tell(h, `The ${it.name.toLowerCase()} is worth nothing now. ${h.team === T ? `${p.name} closed that case.` : `${T.name} closed that case.`}`); } } it.holder = null; }
    this.tellTeam(T, n ? `${p.name} solved ${c.title}. ${n} points.` : `${p.name} solved ${c.title}, but your scoring is frozen.`, n ? 'good' : 'bad'); this.event(`${T.name} closed case ${c.no}${n ? ` and got ${n} points` : ', but their scoring is frozen'}.`); this.dirty = true;
    if (this.ch.every(x => x.by !== null || (x.shared && this.teams.every(t => t.empty || x.solved.has(t.id))))) { this.news('Every case in the city is solved.'); this.finish('clear'); }
  }

  // ----- tools and cards -----
  tool(p, i) {
    const k = p.tools[i], now = this.t; if (!k || p.train) return; const used = () => { p.tools[i] = null; this.dirty = true; }, safe = SAFE.some(s => dist(s, p) < 6), put = (o) => this.placed.push({ id: this.nextId++, team: p.team.id, x: p.x, z: p.z, kind: k, ...o });
    if (k === 'stun') { if (p.perch !== null) return this.tell(p, 'Not from up here.'); if (safe) return this.tell(p, 'Not under the police lamp.', 'bad'); const q = [...this.players.values()].filter(q => q.on && q.team !== p.team && dist(q, p) < 3.6 && !q.train && q.perch === null && q.tube === null && Wd.los(p.x, p.z, q.x, q.z)).sort((a, b) => dist(a, p) - dist(b, p))[0]; if (!q) return this.tell(p, 'Nobody is close enough.'); if (q.imm > now) return this.tell(p, `${q.name} was stunned recently and is immune.`); if (q.open !== null) return this.tell(p, `${q.name} is working on a challenge. Leave them be.`); q.stun = now + 60000; q.imm = now + 240000; this.offBike(q); this.dropBag(q); this.send(q, { t: 'fx', k: 'stun', ms: 60000 }); this.fx({ k: 'zap', x: q.x, z: q.z }, q); this.tell(q, `${p.name} stunned you. Anything you carried is on the floor.`, 'bad'); this.tell(p, `${q.name} is frozen for 60 seconds.`, 'good'); return used(); }
    if (k === 'trap') { if (safe) return this.tell(p, 'Not under the police lamp.', 'bad'); put({ until: now + 10 * MIN }); this.tell(p, 'Mousetrap set.', 'good'); return used(); }
    if (k === 'smoke') { put({ until: now + 14000 }); this.fx({ k: 'smoke', x: p.x, z: p.z }, p); return used(); }
    if (k === 'emp') { put({ until: now + 4000, fuse: 1 }); return used(); }
    if (k === 'decoy') { put({ until: now + 3 * MIN, zone: Math.max(0, Wd.zoneAt(Wd.cellOf(p.x), Wd.cellOf(p.z))) }); this.tell(p, 'A fake marker is on every enemy map.', 'good'); return used(); }
    if (k === 'scramble') { const q = [...this.players.values()].filter(q => q.on && q.team !== p.team).sort((a, b) => dist(a, p) - dist(b, p))[0]; if (!q) return this.tell(p, 'No other team is out here.'); q.team.spin = now + 30000; this.tellTeam(q.team, 'Someone flipped the street signs. Your map is spinning.', 'bad'); this.tell(p, `${q.team.name} is lost for 30 seconds.`, 'good'); return used(); }
    if (k === 'siren') { if (p.z > 46 * Wd.CELL) return this.tell(p, 'No Collector can hear it down here. Use it on the street.'); this.alarm(p.x, p.z, 200); this.tell(p, 'Every Collector is coming here. Run.', 'bad'); return used(); }
    if (k === 'energy') { p.energy = now + 20000; return used(); }
    if (k === 'key') { const c = this.ch.find(c => ['pins', 'key', 'locker'].includes(c.type) && c.d <= 2 && c.by === null && dist(this.front(c.spot), p) < 4.2); if (!c) return this.tell(p, 'Stand at an easy or medium lock, door or safe.'); if (c.solved.has(p.team.id)) return this.tell(p, 'Your team already solved this one.'); this.solve(p, c); if (c.by === null) this.tell(p, 'The key got you past one step.', 'good'); return used(); }
  }
  card(p, i, at) {
    const T = p.team, k = Number.isInteger(i) ? T.cards[i] : null, now = this.t; if (!k) return; const C = CARDS[k], O = Number.isInteger(at) ? this.teams[at] : null;
    if (C.at) { if (!O || O === T || O.empty) return this.tell(p, 'Pick another team.', 'bad'); if (k === 'swap' && this.end - now < 10 * MIN) return this.tell(p, 'Swaps are off in the last 10 minutes.', 'bad'); if (k === 'steal' && O.score < 1) return this.tell(p, `${O.name} has no points to take yet. You keep the talisman.`, 'bad'); if (O.guard > now) return this.tell(p, `${O.name} was just hit. Try again in ${Math.ceil((O.guard - now) / 1000)} seconds.`, 'bad'); }
    T.cards.splice(i, 1); this.dirty = true; T.members.forEach(q => q !== p && q.on && this.tell(q, `${p.name} used ${C.n}.`));
    if (C.at && O.shield) { this.event(`${O.name} blocked ${C.n} from ${T.name}.`); O.shield = false; O.guard = now + 30000; this.tellTeam(O, `Your firewall blocked ${C.n} from ${T.name}.`, 'good'); return this.tellTeam(T, `${O.name} had a firewall up. ${C.n} was blocked.`, 'bad'); }
    if (C.at) O.guard = now + 90000; let note = '';
    if (k === 'steal') { const n = Math.min(100, O.score); O.score -= n; T.score += n; note = `${T.name} took ${n} points from ${O.name}.`; }
    if (k === 'freeze') { O.frozen = now + 3 * MIN; note = `${T.name} froze ${O.name}. No points for 3 minutes.`; }
    if (k === 'jail' && !T.members.some(q => q.tube !== null || q.stun > now)) { T.cards.push('jail'); return this.tell(p, 'Nobody on your team is locked up. You keep the talisman.'); }
    if (!C.at) this.send(p, { t: 'fx', k: 'power', c: k }); else { this.send(p, { t: 'fx', k: 'power', c: k, to: O.id }); }
    if (k === 'double') { T.double = true; this.tellTeam(T, 'Your next solve pays double.', 'good'); }
    if (k === 'swap') { const d = Math.max(-300, Math.min(300, O.score - T.score)); T.score += d; O.score -= d; note = `${T.name} swapped seats with ${O.name}. ${Math.abs(d)} points moved.`; }
    if (k === 'shield') { T.shield = true; this.tellTeam(T, 'Firewall up. The next talisman used on you is blocked.', 'good'); }
    if (k === 'fakes') { O.fakes = Array.from({ length: 14 }, () => { const z = this.pick(SURFACE), s = this.spot([z]); return { x: s.x, z: s.z, zone: z }; }); O.fakeUntil = now + 3 * MIN; this.tellTeam(O, 'Your map looks different. Not every marker is real.', 'bad'); }
    if (k === 'imposter') { T.disguise = { as: O.id, until: now + 2 * MIN, done: new Set() }; this.tellTeam(T, `You look like ${O.name} for 2 minutes. Touch them with E to lift 75 points.`, 'good'); }
    if (k === 'identity') O.thief = { by: T.id, until: now + 5 * MIN }, this.tellTeam(T, `You are using ${O.name}'s identity. Half of their next solve is yours.`, 'good');
    if (k === 'intel') { O.intel = true; this.tellTeam(T, `The next clue ${O.name} buys is a lie.`, 'good'); }
    if (k === 'blackout') { O.dark = now + 60000; note = `${T.name} cut the power to ${O.name}'s map.`; }
    if (k === 'ghost') { p.ghost = now + 40000; this.tell(p, 'Ghost walk. Nothing can see or hear you.', 'good'); }
    if (k === 'xray') { p.xray = now + 45000; this.tell(p, 'You can see through walls.', 'good'); }
    if (k === 'life') { p.life = true; this.tell(p, 'The next grab slides right off you.', 'good'); }
    if (k === 'genius') { p.genius = true; this.tell(p, 'The next step you open shows both clues.', 'good'); }
    if (k === 'blink') { if (p.tube !== null || p.train) { T.cards.push('blink'); return this.tell(p, 'Not from in here.', 'bad'); } const q = T.members.filter(q => q !== p && q.on && q.tube === null && !q.train && q.perch === null).sort((a, b) => dist(a, p) - dist(b, p))[0], s = q ?? this.lampFor(p); this.offBike(p); this.shutCase(p); if (p.perch !== null) p.perchCd = Math.max(p.perchCd, now + 30000); p.perch = null; this.send(p, { t: 'fx', k: 'climb', to: 1 }); this.tp(p, q ? q.x : s.x + 1, q ? q.z : s.z + 1); p.safe = Math.max(p.safe, now + 4000); }
    if (k === 'jail') { let n = 0; for (const q of T.members) if (q.tube !== null) { this.release(q, 'Jailbreak. You are out.'); n++; } else if (q.stun > now) { q.stun = 0; q.safe = now + 8000; n++; } if (!n) { T.cards.push('jail'); return this.tell(p, 'Nobody on your team is locked up. The talisman is still yours.'); } this.tellTeam(T, `${p.name} broke everyone out.`, 'good'); }
    if (k === 'banish') { let n = 0; for (const m of this.mon) if (dist(m, p) < 40 && (m.z > 46 * Wd.CELL) === (p.z > 46 * Wd.CELL)) { m.stun = now + 20000; n++; } this.fx({ k: 'flash', x: p.x, z: p.z, by: p.id }, p); this.tell(p, n ? `${n} creature${n > 1 ? 's' : ''} stunned for 20 seconds.` : 'Nothing was close, but nothing is now either.', 'good'); }
    if (k === 'clues') { T.free += 2; this.tellTeam(T, 'Two more free clues.', 'good'); }
    if (k === 'bounty') { O.bounty = now + 90000; note = `There is a bounty on ${O.name}. The Collectors are coming.`; }
    if (note) this.news(note);
  }
  dropBag(p) { p.bag.forEach((b, k) => { const it = this.items[b]; it.holder = null; const x = p.x + Math.cos(k * 2) * 0.9, z = p.z + Math.sin(k * 2) * 0.9; Object.assign(it, Wd.walkable(x, z, 0.2) ? { x, z } : { x: p.x, z: p.z }); }); p.bag = []; this.dirty = true; }
  shutCase(p) { if (p.open === null) return; p.open = null; this.send(p, { t: 'close' }); this.dirty = true; }
  far(zs) { let best, bd = -1; for (let i = 0; i < 14; i++) { const s = this.spot(zs), d = Math.min(999, ...[...this.players.values()].filter(p => p.on).map(p => dist(p, s))); if (d > 20) return s; if (d > bd) { bd = d; best = s; } } return best; } // never next to a player
  offPerch(p, m) { if (p.perch === null) return; p.perch = null; p.perchCd = this.t + 30000; this.tp(p, p.x, p.z); this.send(p, { t: 'fx', k: 'climb' }); if (m) this.tell(p, m, 'bad'); this.dirty = true; }
  perches() { for (const p of this.players.values()) if (p.perch !== null && (p.perchUntil < this.t || !p.on || p.stun > this.t)) this.offPerch(p, 'The bolts came loose. You are back on the street.'); }
  // the bright burst from a flashlight: every creature in front of you reacts to it
  flash(p) {
    const now = this.t; if (p.train || p.tube !== null || now - p.flashAt < FLASH_MS - 250) return; p.flashAt = now; let n = 0;
    for (const m of this.mon) { const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz) || .01; if (d > 13 || (d > 1.5 && (-Math.sin(p.r) * dx - Math.cos(p.r) * dz) / d < .72) || !Wd.los(p.x, p.z, m.x, m.z)) continue; n++;
      if (m.kind === 'bri') { this.fx({ k: 'burn', x: m.x, z: m.z }, m); Object.assign(m, { gone: now + 35000, way: null }); } else if (m.kind === 'com') { m.flee = now + 14000; m.way = null; m.next = 0; } else m.stun = now + (m.kind === 'dro' ? 5000 : 3000); }
    this.fx({ k: 'flash', x: p.x, z: p.z, by: p.id }, p); if (n) this.dirty = true;
    for (const q of this.players.values()) if (q.grab) { const m = this.mon[q.grab.id]; if (m.stun > now || m.gone > now || m.flee > now) this.slip(q, q === p ? 'The light burned it. Run.' : `${p.name} flashed it. Run.`); }
  }
  // A creature's hand closes on you. You have a few seconds to fight it off before you count as caught.
  grab(p, m) {
    if (m.kind === 'op') p.opSafe = this.t + 60000;
    const now = this.t, again = now - (p.grabAt ?? -1e9) < CATCH.calm; p.fought = again ? p.fought + 1 : 0; p.grabAt = now; p.grab = { id: m.id, k: m.kind, at: now, n: 0, need: Math.min(18, CATCH.press + CATCH.more * p.fought) }; p.freeing = null; this.offBike(p);
    m.r = Math.atan2(p.x - m.x, p.z - m.z); this.send(p, { t: 'fx', k: 'grab', by: m.kind, need: p.grab.need, ms: CATCH.grabMs, x: m.x, z: m.z }); p.team.members.forEach(q => q !== p && q.on && dist(q, p) < 30 && this.tell(q, `Something has ${p.name}. Flash it.`, 'bad')); this.dirty = true;
  }
  // what the players see of an attack: how far along it is and where it goes. 2 means it holds somebody
  reach(m) { const q = [...this.players.values()].find(p => p.grab?.id === m.id); if (q) return [[2, +q.x.toFixed(1), +q.z.toFixed(1)]]; const A = m.act; return A && !(m.stun > this.t) ? [[+Math.min(.99, (this.t - A.at) / A.ms).toFixed(2), +A.x.toFixed(1), +A.z.toFixed(1)]] : []; }
  strike(m, P, looks, now) { // true while the attack goes on. Each one can be stopped or dodged
    const A = m.act, K = m.kind, p = this.players.get(A.id), W = ATTACK[K], u = (now - A.at) / A.ms, off = () => { m.act = null; m.cool = now + W.cool / 2; return false; }; if (!p || !P.includes(p) || p.grab || dist(p, m) > W.far + 2.5 || !Wd.los(m.x, m.z, p.x, p.z)) return off();
    if (K === 'op' && P.some(q => looks(q, m, 30, .5))) return off(); if (K === 'com' && P.some(q => looks(q, m, 26, .62))) return off(); if (K === 'dro' && P.some(q => q.light && looks(q, m, 13, .82))) return off();
    if (K !== 'col' || u < .6) { A.x = p.x; A.z = p.z; } m.r = Math.atan2(A.x - m.x, A.z - m.z); m.chase = true; if (u < 1) return true;
    m.act = null; m.cool = now + W.cool; m.next = 0; if (K === 'lis') { for (const q of P) if (dist(q, m) < 10 && Wd.los(m.x, m.z, q.x, q.z)) { this.send(q, { t: 'fx', k: 'howl', ms: 1300 }); q.loudAt = now; q.loud = Math.max(q.loud ?? 0, 12); } return true; }
    if (K === 'bri') { this.send(p, { t: 'fx', k: 'wrap', ms: 1500 }); this.tell(p, 'Her ribbons have you. Flash your light.', 'bad'); return true; }
    if (K === 'col') { const d = dist(m, A) || 1, s = Math.max(0, d - .9) / d, x = m.x + (A.x - m.x) * s, z = m.z + (A.z - m.z) * s; if (Wd.walkable(x, z) && !SAFE.some(s => dist(s, { x, z }) < 5.5)) { m.x = x; m.z = z; } this.fx({ k: 'snapsound', x, z }, { x, z }); if (dist(p, m) < 1.75) this.grab(p, m); return true; }
    this.grab(p, m); return true;
  }
  slip(p, text) { const m = this.mon[p.grab.id] ?? {}, now = this.t; p.grab = null; p.safe = Math.max(p.safe, now + CATCH.free); p.allow = 0; m.seen = 0; m.last = null; m.skip = { id: p.id, until: now + CATCH.leave }; m.way = null; m.goalUntil = 0; if (!(m.gone > now)) m.stun = Math.max(m.stun ?? 0, now + 4000); this.send(p, { t: 'fx', k: 'slip' }); this.tell(p, text, 'good'); this.dirty = true; }
  grabs() { // still held when the time runs out means caught
    const now = this.t; for (const p of this.players.values()) { const q = p.grab; if (!q) continue; const m = this.mon[q.id]; if (!m || !p.on || p.train || p.tube !== null || p.stun > now) { p.grab = null; continue; } if (m.stun > now || m.gone > now) { this.slip(p, 'It lost its grip. Run.'); continue; } if (now - q.at < CATCH.grabMs) continue; p.grab = null; this.caught(p, q.k); m.seen = 0; m.stun = now + 3000; if (q.k === 'com' || q.k === 'bri') { m.gone = now + 30000; m.way = null; } this.send(p, { t: 'fx', k: 'held' }); }
  }
  offBike(p) { if (p.bike === null) return; const b = this.bikes[p.bike]; b.by = null; b.x = p.x; b.z = p.z; p.bike = null; p.allow = Math.min(p.allow, 4); this.dirty = true; }
  offTrain(p, x) { p.train = false; this.tp(p, Math.max(10, Math.min(Wd.W * Wd.CELL - 10, x + this.rand() * 8 - 4)), Wd.center(21)); this.dirty = true; }
  lampFor(p) { return SAFE.filter(s => (s.z > 46 * Wd.CELL) === (p.z > 46 * Wd.CELL)).sort((a, b) => dist(a, p) - dist(b, p))[0]; }
  // First catch: marked and frozen until a teammate helps. Second catch within five minutes: dragged to a glass tube in the ward.
  caught(p, by) {
    if (p.open !== null) { const c = this.ch[p.open]; delete this.step(this.instance(c, p.team), p.team.id).s[p.team.id + ':' + p.id]; } // being grabbed is not leaving a round
    const now = this.t, T = p.team; if (!p.life) this.stat(p, 'caught'); if (p.life) { p.life = false; p.safe = now + 12000; this.send(p, { t: 'fx', k: 'freed' }); this.tell(p, 'Second skin saved you.', 'good'); this.dirty = true; return; }
    const mates = T.members.filter(q => q !== p && q.on && q.tube === null), again = p.marks && now - p.markAt < CATCH.memory, free = Wd.TUBES.filter(t => ![...this.players.values()].some(q => q.tube === t.id)), n = Math.min(again ? CATCH.take : CATCH.mark, T.score);
    T.score -= n; this.offBike(p); this.shutCase(p); p.perch = null; this.dirty = true;
    if (!again || !free.length) { const ms = mates.length ? CATCH.markMs : 8000; p.marks = 1; p.markAt = now; p.stun = now + ms; p.imm = Math.max(p.imm, now + ms); p.safe = now + ms + 30000; this.send(p, { t: 'fx', k: 'caught', by, ms }); this.event(`${p.name} was caught by ${WHO[by]}.${n ? ` ${T.name} lost ${n} points.` : ''}`); this.tell(p, `${CAUGHT[by]} You lost ${n} points and cannot move.`, 'bad'); mates.forEach(q => this.tell(q, `${p.name} is frozen. Hold E next to them to help.`, 'bad')); return; }
    this.dropBag(p); const t = this.pick(free), ms = mates.length ? CATCH.tubeMs : 25000; p.marks = 0; p.stun = 0; p.tube = t.id; p.tubeUntil = now + ms; p.safe = p.tubeUntil; this.send(p, { t: 'fx', k: 'taken', by, ms }); this.event(`${p.name} was dragged off by ${WHO[by]}.${n ? ` ${T.name} lost ${n} points.` : ''}`); this.tp(p, t.x, t.z); this.tell(p, `${CAUGHT[by]} You lost ${n} points and the evidence you carried.`, 'bad');
    mates.forEach(q => this.tell(q, `${p.name} was taken to the Ward. Follow their dot on the map, then hold E at the glass tube.`, 'bad'));
    if (!mates.length) for (const q of T.members) if (q.tube !== null) q.tubeUntil = Math.min(q.tubeUntil, now + 25000); // nobody left to help, so nobody waits long
  }
  release(p, m) { if (p.tube === null) return; const t = Wd.TUBES[p.tube]; p.tube = null; p.marks = 0; p.safe = this.t + 25000; this.tp(p, t.x + t.nx * 1.6, t.z + t.nz * 1.6); this.send(p, { t: 'fx', k: 'freed' }); this.tell(p, m, 'good'); this.dirty = true; }
  captives() { for (const p of this.players.values()) if (p.tube !== null && p.tubeUntil <= this.t) this.release(p, 'The straps gave way. You are out.'); }
  hurt(p, n, m, to, by) { p.perch = null; const lost = Math.min(n, p.team.score); p.team.score -= lost; p.safe = this.t + 25000; p.open = null; this.offBike(p); this.dropBag(p); this.send(p, { t: 'close' }); this.send(p, { t: 'fx', k: 'caught', by }); this.tp(p, to.x, to.z); this.tell(p, `${m} You lost ${lost} points.`, 'bad'); this.dirty = true; }
  train() {
    const TR = Wd.RAILS.map((z, line) => ({ ...Wd.trainAt(this.elapsed / 1000, line), z })), on = TR.some(t => t.active);
    for (const p of this.players.values()) {
      if (p.train) { const tr = TR[p.line]; if (!p.on) { p.train = false; const s = Wd.STOPS[1]; p.x = s.x; p.z = Wd.center(21); continue; } if (!tr.active || tr.last) { this.offTrain(p, tr.dir > 0 ? Wd.STOPS[2].x : Wd.STOPS[0].x); this.tell(p, 'Last stop. Everyone off.'); } else { p.x = tr.x; p.z = tr.z; } }
      else if (p.on && p.safe < this.t && TR.some(tr => tr.active && tr.moving && Math.abs(p.z - tr.z) < 1.5 && Math.abs(p.x - tr.x) < Wd.TRAIN_LEN / 2)) this.hurt(p, 50, 'The train hit you.', { x: p.x, z: Wd.center(21) });
    }
    if (on && !this.trOn) this.news('Two trains are coming, one from each side. Stay off the tracks.', 'train', 1); this.trOn = on;
  }
  fuses() { const now = this.t; for (const d of this.placed) if (d.kind === 'emp' && d.fuse && d.until <= now) { d.fuse = 0; this.fx({ k: 'emp', x: d.x, z: d.z }, d); for (const p of this.players.values()) if (p.on && p.team.id !== d.team && dist(p, d) < 9) { if (p.open !== null) { const c = this.ch[p.open], i = this.instance(c, p.team), T = p.team.id, q = this.step(i, T); if (q.type === 'bomb') q.s[T] = {}; delete q.s[T + ':' + p.id]; p.open = null; this.send(p, { t: 'close' }); } this.offBike(p); this.send(p, { t: 'fx', k: 'glitch', ms: 10000 }); this.tell(p, 'EMP. Your screen is fried for a moment.', 'bad'); } this.dirty = true; } this.placed = this.placed.filter(d => d.until > now); }
  alarm(x, z, r, soft) { if (!soft) this.fx({ k: 'alarm', x, z }, { x, z }); for (const m of this.mon) if (m.kind === 'col' && (m.z > 46 * Wd.CELL) === (z > 46 * Wd.CELL) && dist(m, { x, z }) < r) { m.goal = { x, z }; m.goalUntil = this.t + 25000; m.path = null; m.next = 0; } }
  monsters(dt) {
    this.grabs(); const now = this.t, el = this.elapsed, want = el < 3.5 * MIN ? 0 : Math.min(6, 2 + Math.floor((el - 3.5 * MIN) / (9 * MIN))), cols = this.mon.filter(m => m.kind === 'col').length, all = [...this.players.values()].filter(p => p.on);
    if (cols < want) { this.mon.push({ id: this.mon.length, kind: 'col', ...this.far([[3, 5, 9, 0, 4, 11][cols % 6]]), r: 0, next: 0 }); this.news(cols < 1 ? 'The Collectors are out. Do not let them catch you.' : 'Another Collector is on the street.', 'bad'); }
    for (const [kind, at, zones, text] of ARRIVE) if (el > at * MIN && !this.mon.some(m => m.kind === kind && !m.zones.includes(8))) { this.mon.push({ id: this.mon.length, kind, zones, ...this.far(zones), r: 0, next: 0, seen: 0 }); this.news(text, 'bad'); }
    const smoke = this.placed.filter(d => d.kind === 'smoke'), P = all.filter(p => !p.train && p.perch === null && p.open === null && p.tube === null && !p.grab && p.ghost < now && p.safe < now && p.stun < now && !SAFE.some(s => dist(s, p) < 6) && !smoke.some(s => dist(s, p) < 6));
    const looks = (p, m, r, k) => { const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz); return d < r && d > .01 && (-Math.sin(p.r) * dx - Math.cos(p.r) * dz) / d > k && Wd.los(p.x, p.z, m.x, m.z); }, zoneOf = p => Wd.zoneAt(Wd.cellOf(p.x), Wd.cellOf(p.z)), under = o => o.z > 46 * Wd.CELL;
    for (const m of this.mon) {
      if (m.gone && m.gone <= now) { m.gone = 0; Object.assign(m, this.far(m.zones)); }
      if (m.stun > now || m.gone > now) { m.chase = false; continue; } if (all.some(p => p.grab?.id === m.id)) { m.chase = true; continue; }
      if (m.act && this.strike(m, P, looks, now)) continue;
      let tgt = null, bd = 1e9, speed = 2.6, home = SURFACE; const K = m.kind, take = (p, d) => { if (d < bd && !(m.drop > now)) { bd = d; tgt = p; } };
      for (const p of P) { const d = dist(p, m); if (under(p) !== under(m) || (m.skip?.id === p.id && m.skip.until > now)) continue;
        if (K === 'op') { if (el > 90000 && zoneOf(p) === m.zone && d < 22 && !(p.opSafe > now) && !this.mon.some(o => o !== m && o.kind === 'op' && o.prey === p.id)) take(p, d); }
        else if (K === 'col') { if ((p.team.bounty > now && d < 140) || (d < 20 && (d < 5 || Wd.los(m.x, m.z, p.x, p.z)))) take(p, d); }
        else if (K === 'com') { if (d < 45) take(p, d); }
        else if (K === 'lis') { if (now - p.loudAt < 900 && d < p.loud) take(p, d); }
        else if (K === 'bri') { if (d < 60 && m.zones.includes(zoneOf(p))) take(p, d); }
        else if (K === 'dro') { if (d < 24 && zoneOf(p) === 7) take(p, d); } }
      if (K === 'op' || K === 'col' || K === 'dro' || K === 'lis') { if (tgt) { m.last = { x: tgt.x, z: tgt.z }; m.seen = now; } else if (m.seen && now - m.seen < 5000) tgt = m.last; }
      m.chase = !!tgt; if (K === 'op') { m.prey = tgt?.id ?? null; if (!tgt && !(m.goalUntil > now) && !all.some(p => looks(p, m, 40, .2)) && (all.some(p => p.open !== null && dist(p, m) < 10) || this.mon.some(o => o !== m && o.kind === 'op' && dist(o, m) < 8))) { Object.assign(m, this.far([m.zone]), { last: null, seen: 0 }); continue; } } /* it never waits behind somebody who is busy, and never doubles up */ if (!tgt && m.goalUntil > now && ['op', 'lis', 'com'].includes(K)) { if (dist(m, m.goal) < 2) m.goalUntil = 0; else tgt = m.goal; } // a noise nearby
      if (K === 'op') { speed = 7.6; home = [m.zone]; if (!tgt || all.some(p => looks(p, m, 30, .5))) { if (tgt) m.r = Math.atan2(tgt.x - m.x, tgt.z - m.z); continue; } }
      if (K === 'col') { if (tgt) speed = 6.3; else if (m.goalUntil > now) { tgt = m.goal; speed = 6; } }
      if (K === 'com') { home = m.zones; if (all.some(p => looks(p, m, 26, .62))) { if (!(m.flee > now)) { m.way = null; m.next = 0; } m.flee = now + 7000; } if (m.flee > now) { tgt = null; m.chase = false; speed = 9; if (!m.way) { let far = null, fd = -1; for (let i = 0; i < 5; i++) { const s = this.spot(home), d = Math.min(99, ...all.map(p => dist(p, s))); if (d > fd) { fd = d; far = s; } } m.way = far; } } else speed = tgt ? 5.6 : 2.4; }
      if (K === 'lis') { home = m.zones; speed = tgt ? 7.9 : 2.2; if (tgt && !tgt.id && dist(tgt, m) < 1.2) { m.chase = true; m.r += dt * .0016; continue; } }
      if (K === 'bri') { home = m.zones; speed = tgt ? 3.3 : 2; }
      if (K === 'dro') { home = [7]; speed = tgt ? 7.2 : 1.8; if (tgt && all.some(p => p.light && looks(p, m, 13, .82))) { m.r = Math.atan2(tgt.x - m.x, tgt.z - m.z); m.held = 1; continue; } m.held = 0; }
      const Z = ATTACK[K]; if (tgt?.id && !(m.cool > now) && !(m.flee > now)) { const d = dist(tgt, m); if (d > Z.near && d < Z.far && Wd.los(m.x, m.z, tgt.x, tgt.z)) { m.act = { id: tgt.id, at: now, ms: Z.ms, x: tgt.x, z: tgt.z }; continue; } }
      if (now >= m.next) { m.next = now + (tgt ? 350 : 1200); if (!tgt && (!m.way || dist(m.way, m) < 3)) m.way = this.spot(home); const g = tgt ?? m.way; m.field = Wd.bfs(g.x, g.z, 1); m.g = g; }
      const cx = Wd.cellOf(m.x), cz = Wd.cellOf(m.z), k = cz * Wd.W + cx, f = m.field; let gx, gz;
      if (!f || f[k] < 0) { m.way = null; m.next = 0; m.goalUntil = 0; if (tgt) { m.drop = now + 6000; m.seen = 0; } continue; }
      if (f[k] <= 1) { gx = tgt?.x ?? m.g.x; gz = tgt?.z ?? m.g.z; } else { let best = k; for (const o of [1, -1, Wd.W, -Wd.W]) if (f[k + o] >= 0 && f[k + o] < f[best]) best = k + o; gx = Wd.center(best % Wd.W); gz = Wd.center(Math.floor(best / Wd.W)); }
      const dx = gx - m.x, dz = gz - m.z, d = Math.hypot(dx, dz), st = Math.min(d, speed * dt / 1000); if (d > 0.05) { const nx = m.x + dx / d * st, nz = m.z + dz / d * st; if (!Wd.walkable(nx, nz)) { m.next = 0; m.way = null; } else if (!SAFE.some(s => dist(s, { x: nx, z: nz }) < 5.5)) { m.x = nx; m.z = nz; } else m.way = null; m.r = Math.atan2(dx, dz); }
      if (tgt?.id) { const p = tgt; if (dist(p, m) < CATCH.reach && p.safe < now && !p.grab) this.grab(p, m); }
    }
  }
}

// The city. Built the same way on the server and in the browser, so neither has to send it.
export const INSET = 0.5; // buildings push this far into the street, so a lane is 3 meters wide
export const CELL = 4, W = 88, H = 64;
export const center = c => (c + 0.5) * CELL;
export const cellOf = v => Math.floor(v / CELL);
export function rng(seed) {
  let a = 2166136261 >>> 0;
  for (const c of String(seed)) a = Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0;
  const f = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return kit(f);
}
export function kit(f) {
  f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
  f.pick = a => a[Math.floor(f() * a.length)];
  f.shuffle = arr => { const x = arr.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  f.sample = (arr, n) => f.shuffle(arr).slice(0, n);
  return f;
}
export const ZONES = [
  { id: 'market', name: 'Market Street', jp: '市場通り', x: [1, 20], y: [1, 20], n: 20, duel: 2, color: '#F2A541' },
  { id: 'walled', name: 'Walled City', jp: '九番城', x: [23, 42], y: [1, 20], n: 19, duel: 1, color: '#C9743B' },
  { id: 'arcade', name: 'Arcade', jp: '遊技場', x: [45, 64], y: [1, 20], n: 16, duel: 2, color: '#E5484D' },
  { id: 'alleys', name: 'Teal Alleys', jp: '青路地', x: [1, 20], y: [23, 42], n: 15, duel: 1, color: '#2BB39A' },
  { id: 'data', name: 'Data Center', jp: '電算室', x: [23, 42], y: [23, 42], n: 17, duel: 1, color: '#5AA9E6' },
  { id: 'dock', name: 'Dockyard', jp: '埠頭', x: [45, 64], y: [23, 42], n: 10, color: '#8FA3AD' },
  { id: 'b4', name: 'Sublevel B4', jp: '地下四階', x: [23, 43], y: [47, 62], n: 10, color: '#9B5DE5' },
  { id: 'sewer', name: 'The Sewer', jp: '下水道', x: [1, 22], y: [46, 62], n: 8, color: '#7FB23A' },
  { id: 'ward', name: 'The Ward', jp: '隔離病棟', x: [44, 64], y: [46, 62], n: 12, color: '#C94F6D' }, // where the creatures bring people
  { id: 'school', name: 'Kurogane School', jp: '黒鉄学校', x: [67, 86], y: [1, 20], n: 11, duel: 1, color: '#7FA8E0' },
  { id: 'play', name: 'Playground', jp: '児童公園', x: [67, 86], y: [24, 33], n: 5, color: '#E8C547' },
  { id: 'bar', name: 'Bar Last Call', jp: '酒場', x: [67, 86], y: [34, 42], n: 7, duel: 2, color: '#C879E8' },
];
// 0 solid, 1 street, 2 roofed lane, 3 hall, 4 basement, 5 sewer, 6 ward
export const grid = new Uint8Array(W * H);
export const at = (cx, cy) => (cx < 0 || cy < 0 || cx >= W || cy >= H) ? 0 : grid[cy * W + cx];
const carve = (x0, y0, x1, y1, k) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) grid[y * W + x] = k; };
export const lowWalls = new Set(); // solid cells drawn as racks or containers, not buildings
const block = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { grid[y * W + x] = 0; lowWalls.add(y * W + x); } };
carve(21, 2, 22, 41, 1); carve(43, 2, 44, 41, 1); carve(2, 21, 63, 23, 1); carve(2, 2, 63, 2, 1); carve(2, 41, 63, 41, 1);
// market: wide shopping streets with small side lanes
for (const y of [6, 13]) carve(2, y, 22, y + 1, 1);
for (const x of [4, 11, 17]) carve(x, 2, x + 1, 22, 1);
carve(8, 9, 10, 9, 1); carve(13, 17, 16, 17, 1); carve(7, 17, 10, 17, 1); carve(14, 9, 16, 9, 1);
// walled city: one cell wide maze under a roof of wires
for (const x of [24, 28, 32, 36, 40]) carve(x, 3, x, 20, 2);
for (const y of [4, 8, 12, 16, 20]) carve(23, y, 42, y, 2);
carve(30, 9, 34, 11, 2);
for (const [x, y] of [[28, 6], [36, 10], [40, 14], [24, 14], [32, 18], [36, 5]]) grid[y * W + x] = 0;
// arcade hall
carve(47, 5, 61, 17, 3); carve(44, 10, 47, 12, 3); carve(53, 17, 55, 21, 3); carve(57, 2, 58, 5, 3);
for (const [x, y] of [[50, 8], [50, 14], [54, 11], [58, 8], [58, 14]]) block(x, y, x, y);
// teal alleys
for (const y of [25, 29, 33, 37]) carve(2, y, 22, y, 1);
for (const [x, a, b] of [[3, 25, 41], [8, 22, 33], [13, 29, 41], [18, 22, 37]]) carve(x, a, x, b, 1);
carve(9, 34, 11, 35, 1); carve(10, 33, 10, 37, 1);
// data center
carve(26, 26, 40, 38, 3); carve(32, 22, 34, 26, 3); carve(22, 32, 26, 33, 3); carve(40, 35, 43, 36, 3); carve(30, 38, 31, 41, 3);
for (const y of [28, 31, 35]) { block(28, y, 31, y); block(34, y, 38, y); }
// dockyard
carve(46, 24, 62, 41, 1); carve(44, 27, 46, 28, 1); carve(44, 36, 46, 37, 1); carve(54, 22, 55, 24, 1);
for (const [x, y, w, h] of [[48, 26, 3, 1], [53, 27, 1, 3], [57, 26, 3, 1], [48, 31, 1, 3], [51, 33, 3, 1], [57, 31, 3, 1], [59, 34, 1, 3], [49, 37, 3, 1], [54, 38, 3, 1]]) block(x, y, x + w - 1, y + h - 1);
// sublevel B4, only reachable by lift
for (const y of [49, 54, 59]) carve(24, y, 42, y, 4);
for (const [x, a, b] of [[24, 49, 59], [30, 49, 54], [36, 54, 59], [42, 49, 59], [33, 50, 53]]) carve(x, a, x, b, 4);
carve(26, 55, 28, 57, 4); carve(38, 50, 40, 52, 4);

// the east side: a street, then the school, the playground and the bar
carve(64, 2, 85, 2, 1); carve(64, 21, 86, 23, 1); carve(64, 41, 85, 41, 1); carve(65, 2, 66, 41, 1);
carve(67, 11, 85, 11, 3); carve(76, 12, 76, 20, 3); for (const x of [69, 75, 81]) { carve(x, 5, x + 3, 8, 3); carve(x + 1, 9, x + 1, 10, 3); } carve(69, 14, 72, 17, 3); carve(70, 12, 70, 13, 3); carve(79, 13, 85, 18, 3); carve(82, 12, 82, 12, 3); carve(77, 16, 78, 16, 3); carve(84, 3, 84, 4, 3);
carve(69, 26, 82, 32, 1); carve(75, 24, 75, 25, 1); carve(67, 29, 68, 29, 1); carve(76, 33, 76, 33, 1);
carve(70, 35, 77, 39, 3); carve(76, 34, 76, 34, 3); carve(67, 37, 69, 37, 3); carve(73, 40, 73, 40, 3); carve(80, 35, 83, 38, 3); carve(78, 36, 79, 36, 3); carve(83, 39, 83, 40, 3);
// the sewer: a ring with cross tunnels, two chambers, and one tunnel that comes out in B4
carve(2, 48, 20, 48, 5); carve(2, 61, 20, 61, 5); carve(2, 48, 2, 61, 5); carve(20, 48, 20, 61, 5); carve(2, 54, 22, 54, 5); carve(23, 54, 23, 54, 4); carve(8, 48, 8, 61, 5); carve(14, 48, 14, 61, 5); carve(10, 57, 12, 59, 5); carve(11, 55, 11, 56, 5); carve(4, 50, 6, 52, 5); carve(3, 51, 3, 51, 5); carve(16, 57, 18, 58, 5); carve(19, 58, 19, 58, 5);
// the ward: hospital corridors round a hall of glass tubes, joined to B4 by a tunnel
for (const y of [49, 55, 61]) carve(46, y, 63, y, 6);
for (const x of [46, 52, 58, 63]) carve(x, 49, x, 61, 6);
carve(53, 51, 57, 53, 6); carve(55, 50, 55, 54, 6); carve(48, 51, 50, 53, 6); carve(49, 50, 49, 50, 6); carve(48, 57, 50, 59, 6); carve(49, 60, 49, 60, 6); carve(54, 57, 56, 59, 6); carve(55, 56, 55, 56, 6); carve(60, 57, 61, 59, 6); carve(60, 60, 60, 60, 6); carve(60, 51, 61, 53, 6); carve(60, 50, 60, 50, 6); carve(44, 54, 45, 54, 6); carve(43, 54, 43, 54, 4);

export const zoneAt = (cx, cy) => { const i = ZONES.findIndex(z => cx >= z.x[0] && cx <= z.x[1] && cy >= z.y[0] && cy <= z.y[1]); return i; };
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const LIFTS = [
  { id: 0, name: 'Data Center lift', cx: 40, cy: 38, to: 2 }, { id: 1, name: 'Arcade lift', cx: 61, cy: 5, to: 3 },
  { id: 2, name: 'Lift to Data Center', cx: 24, cy: 59, to: 0 }, { id: 3, name: 'Lift to Arcade', cx: 42, cy: 49, to: 1 },
].map(l => {
  const d = DIRS.findIndex(([dx, dy]) => !at(l.cx + dx, l.cy + dy));
  const [dx, dy] = DIRS[d];
  return { ...l, x: center(l.cx) + dx * (CELL / 2 - INSET - 0.05), z: center(l.cy) + dy * (CELL / 2 - INSET - 0.05), nx: -dx, nz: -dy };
});
export const SPAWN = { x: center(32) + 2, z: center(21) + 0.5 };
export const SAFE = [[32, 21], [11, 13], [32, 10], [52, 10], [10, 33], [33, 33], [55, 35], [27, 56], [12, 58], [49, 58], [76, 10], [75, 28], [71, 38]].map(([a, b]) => ({ x: center(a), z: center(b) }));

const open = (x, z) => at(cellOf(x), cellOf(z)) > 0;
export function walkable(x, z, r = 0) { r += INSET; return open(x - r, z - r) && open(x + r, z - r) && open(x - r, z + r) && open(x + r, z + r); }
export function los(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.75);
  for (let i = 1; i < n; i++) if (!open(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return false;
  return true;
}
// Every wall face a person can stand in front of
export const faces = [];
for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
  if (!at(cx, cy)) continue;
  DIRS.forEach(([dx, dy], d) => {
    if (at(cx + dx, cy + dy)) return;
    faces.push({ cx, cy, d, x: center(cx) + dx * (CELL / 2 - INSET), z: center(cy) + dy * (CELL / 2 - INSET), nx: -dx, nz: -dy, zone: zoneAt(cx, cy), low: lowWalls.has((cy + dy) * W + cx + dx), kind: at(cx, cy) });
  });
}
// Two night trains on two tracks along the main avenue: line 0 runs east, line 1 runs west. Each comes every 3 minutes, and they pass each other on the way
export const RAIL_ROW = 23, RAIL_Z = center(RAIL_ROW), TRAIN_EVERY = 180, TRAIN_LEN = 42, RAILS = [RAIL_Z, RAIL_Z - 3];
export const STOPS = [6, 33, 59, 80].map((c, i) => ({ x: center(c), name: ['Market stop', 'Central stop', 'Dock stop', 'School stop'][i] }));
const X0 = -60, X1 = W * CELL + 60, V = 20, DWELL = 12;
export function trainAt(t, line = 0) { // t in seconds since the match started
  const first = 90 + line * 12, k = Math.floor((t - first) / TRAIN_EVERY), u = (t - first) - k * TRAIN_EVERY;
  if (k < 0) return { active: false, next: first - t, run: k };
  const dir = line ? -1 : 1, stops = dir > 0 ? STOPS : STOPS.slice().reverse();
  let x = dir > 0 ? X0 : X1, c = 0;
  for (const s of stops) {
    const d = Math.abs(s.x - x) / V;
    if (u < c + d) return { active: true, x: x + dir * V * (u - c), dir, moving: true, stop: -1, run: k };
    c += d; x = s.x;
    if (u < c + DWELL) return { active: true, x, dir, moving: false, stop: STOPS.indexOf(s), leaves: c + DWELL - u, run: k };
    c += DWELL;
  }
  const end = dir > 0 ? X1 : X0, d = Math.abs(end - x) / V;
  if (u < c + d) return { active: true, x: x + dir * V * (u - c), dir, moving: true, stop: -1, last: true, run: k };
  return { active: false, next: TRAIN_EVERY - u, run: k };
}
export const BIKES = [[5, 6], [18, 13], [11, 4], [21, 10], [22, 30], [43, 8], [44, 16], [43, 33], [12, 29], [4, 37], [47, 30], [56, 36], [30, 21], [36, 21], [58, 21], [8, 21], [66, 6], [71, 21], [66, 38]].map(([a, b], id) => ({ id, x: center(a) + 0.9, z: center(b) - 0.9 }));
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const key = f => f.cx + ',' + f.cy + ',' + f.d;
const used = new Set();
for (const l of LIFTS) for (const f of faces) if (near(f, l) < 2.2) used.add(key(f));
// Glass tubes for anyone caught twice
export const TUBES = [53, 54, 56, 57].flatMap(x => [[x, 51, 1], [x, 53, -1]]).map(([x, y, n], id) => ({ id, x: center(x), z: center(y) - n * .85, nx: 0, nz: n, cx: x, cy: y }));
for (const t of TUBES) for (const f of faces) if (near(f, t) < 2.4) used.add(key(f));
// Station spots: spread out inside each district
export const stationSpots = [];
ZONES.forEach((z, zi) => {
  const r = rng('spots' + z.id);
  const cand = r.shuffle(faces.filter(f => f.zone === zi && !used.has(key(f)) && f.cy !== RAIL_ROW));
  const got = [];
  while (got.length < z.n) {
    let best = null, bd = -1;
    for (const f of cand) {
      if (used.has(key(f))) continue;
      const d = got.length ? Math.min(...got.map(g => near(f, g))) : r();
      if (d > bd) { bd = d; best = f; }
    }
    got.push(best); used.add(key(best));
    for (const f of cand) if (f.cx === best.cx && f.cy === best.cy) used.add(key(f));
  }
  stationSpots.push(got);
});
// Ways down and up besides the lifts. Each surface hatch leads to a ladder in the sewer, and the emergency stairs join B4 to the dockyard.
const pickFace = (cx, cy, k) => { const f = faces.filter(f => f.kind === k && !f.low && !used.has(key(f)) && f.cy !== RAIL_ROW && !BIKES.some(b => near(b, f) < 3.2) && !SAFE.some(b => near(b, f) < 4) && !LIFTS.some(b => near(b, f) < 4) && !stationSpots.flat().some(b => near(b, f) < 3)).sort((a, b) => Math.hypot(a.cx - cx, a.cy - cy) - Math.hypot(b.cx - cx, b.cy - cy))[0]; for (const g of faces) if (near(g, f) < 2.2) used.add(key(g)); return f; };
export const HATCHES = [
  ['ladder', 'Market Street', [9, 9, 1], [2, 51, 5]], ['ladder', 'Teal Alleys', [8, 31, 1], [2, 59, 5]], ['ladder', 'Main avenue', [27, 21, 1], [11, 48, 5]], ['ladder', 'Arcade side street', [44, 6, 1], [20, 50, 5]], ['ladder', 'Dockyard', [47, 41, 1], [17, 61, 5]],
  ['stairs', 'Dockyard', [62, 41, 1], [42, 57, 4]], ['ladder', 'Main avenue', [50, 21, 1], [47, 49, 6]], ['stairs', 'Dockyard', [50, 41, 1], [58, 60, 6]],
].flatMap(([kind, name, a, b], i) => [a, b].map((q, e) => ({ ...pickFace(...q), id: i * 2 + e, to: i * 2 + 1 - e, kind, up: e === 1, name: e ? 'Up to ' + (name === 'Main avenue' ? 'the main avenue' : name) : kind === 'stairs' ? 'Emergency stairs to B4' : 'Down to the sewer' })));
// Fire escapes: climb one and nothing on the street can reach you, for a while
export const PERCHES = [[4, 17], [14, 9], [18, 10], [22, 14], [8, 26], [13, 31], [18, 27], [3, 35], [43, 14], [44, 30], [62, 30], [21, 38], [66, 15], [66, 33], [82, 21]].map(([x, y], id) => { const f = pickFace(x, y, 1); return { id, ...f, px: f.x + f.nx * .95, pz: f.z + f.nz * .95 }; });
export const PERCH_Y = 3.75;
// People who challenge you to a game. They stand next to the last stations of a district.
export const RIVALS = ZONES.flatMap((z, zi) => stationSpots[zi].map((s, slot) => ({ s, zone: zi, slot })).slice(z.n - (z.duel ?? 0), z.duel ? z.n : 0)).map(({ s, zone, slot }) => { const at = q => ({ x: s.x + s.nx * 1.05 + s.nz * q, z: s.z + s.nz * 1.05 - s.nx * q }), p = [1.35, -1.35, 1.15, -1.15].map(at).find(p => walkable(p.x, p.z, .35)) ?? at(1.1); return { zone, slot, ...p, r: Math.atan2(-s.nx, -s.nz) }; });
// Free wall faces for notes, manuals, posters and scenery
export const freeFaces = faces.filter(f => !used.has(key(f)) && f.cy !== RAIL_ROW);
export const floorSpots = [];
for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) if (at(cx, cy)) floorSpots.push({ cx, cy, x: center(cx), z: center(cy), zone: zoneAt(cx, cy) });
export const DOORS = (() => { // the "do not open" doors
  const r = rng('doors'), out = [];
  for (const zi of [0, 1, 2, 3, 4, 5, 6, 9]) for (const f of r.shuffle(freeFaces.filter(f => f.zone === zi && !f.low)).slice(0, zi === 6 ? 2 : 1 + (zi % 2))) { out.push({ id: out.length, ...f }); f.taken = true; }
  return out;
})();
const LAMP = new Uint8Array(W * H); for (const f of floorSpots) if (SAFE.some(s => near(s, f) < 6.2)) LAMP[f.cy * W + f.cx] = 1; // creatures walk around the police lamps
// Things you can play with. They make noise, and the first touch sometimes pays.
export const TOYS = [['swing', 71, 27.2, 0], ['swing', 78, 31, 0], ['carousel', 79.5, 28, 0], ['seesaw', 71.5, 30.8, 1.57], ['spring', 74, 31.4, .6], ['spring', 73, 26.4, 2], ['jukebox', 70.0, 35.4, 0], ['piano', 77.1, 38.7, -1.57], ['bell', 77.4, 11.1, -1.57], ['globe', 72.1, 5.4, 0], ['locker', 68.6, 10.85, 0], ['heart', 47.9, 50.8, 0], ['valvewheel', 5, 51, 0]].map(([kind, x, y, r], id) => ({ id, kind, x: (x + .5) * CELL, z: (y + .5) * CELL, r, zone: zoneAt(Math.floor(x + .5), Math.floor(y + .5)) }));
export function bfs(tx, tz, shy) { // distance field to a target, for monsters
  const dist = new Int16Array(W * H).fill(-1), q = [cellOf(tz) * W + cellOf(tx)];
  if (!grid[q[0]]) return dist;
  dist[q[0]] = 0;
  for (let i = 0; i < q.length; i++) for (const o of [1, -1, W, -W]) { const n = q[i] + o; if (grid[n] && dist[n] < 0 && !(shy && LAMP[n])) { dist[n] = dist[q[i]] + 1; q.push(n); } }
  return dist;
}

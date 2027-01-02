/** #277: snow banked by the wind against what you've built. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import { winterMark } from '../../src/sim/winter-days';
import type { Structure } from '../../src/sim/state';
import { Tile } from '../../src/sim/world';
import { Blown, Drifts, type Site } from '../src/drifts';
import { BODY } from '../src/eye';
import { S } from '../src/kit';
import { CUTS, Land } from '../src/land';
import type { Textures } from '../src/paint';

const CALM = { snow: 0, rain: 0, wind: 0.14 }, WIND = { snow: 0, rain: 0, wind: 0.75 }, SNOW = { snow: 0.5, rain: 0, wind: 0.3 }, BLIZZARD = { snow: 1, rain: 0, wind: 1 }, RAIN = { snow: 0, rain: 1, wind: 0.35 };
vi.setConfig({ testTimeout: 90_000 }); // it reckons whole winters of wind: half a minute each where several tests share a slow machine
const DAY = 1440, START = 40 * DAY, HOUR = 60;
const st = (id: number, type: string, x: number, y: number, over: Partial<Structure> = {}) => ({ id, type, x, y, progress: 9999, built: true, fuel: 0, lastCheck: 0, ...over }) as Structure;
/** The land, worked out once for each map: it takes a second or two, and most of these tests stand on the same one. */
const lands = new Map<number, Land>(), land = (g: Game) => { let L = lands.get(g.world.seed); if (!L) lands.set(g.world.seed, L = new Land(g.world, {} as Textures)); return L; };
/** Level open ground for a camp: a patch of meadow well away from the water. */
const field = () => {
  const g = new Game(newGame('drifts', 0, [])), w = g.world, L = land(g); g.s.structures = [];
  let best = [0, 0], most = Infinity;
  for (let y = 12; y < w.h - 12; y++) for (let x = 12; x < w.w - 12; x++) { let c = 0; for (let j = -8; j <= 8; j += 2) for (let i = -8; i <= 8; i += 2) c += [Tile.Water, Tile.Deep, Tile.Creek].includes(g.tileAt(x + i, y + j)) ? 99 : Math.abs(L.relief.at(x + i, y + j) - L.relief.at(x, y)); if (c < most) { most = c; best = [x, y]; } }
  return { g, L, x: best[0], y: best[1] };
};
/** A camp out there with its shelter's body lying this way, in a storm that has gone on for so long. */
const camp = (type = 'cabin', dir: [number, number] = [-1, 0], hours = 36, more: Partial<Site> = {}, others: [string, number, number][] = [], run = '') => {
  const f = field(), l = Math.hypot(...dir), d: [number, number] = [dir[0] / l, dir[1] / l]; f.g.s.minute = START + hours * HOUR;
  f.g.s.structures = [st(1, type, f.x, f.y), ...others.map(([t, dx, dy], i) => st(2 + i, t, f.x + dx, f.y + dy))];
  f.L.setSeason(f.g.season); const site: Site = { dirOf: () => d, fires: [], pile: () => null, built: 1, ...more }, drifts = new Drifts(f.g, f.L, site, run, (m) => (m >= START ? BLIZZARD : CALM)); drifts.watch();
  /** How high it lies so many metres out from the doorstep's middle: `b` back along the body, `a` across it. */
  const at = (a: number, b: number) => drifts.at(f.x + 0.5 + (d[0] * b - d[1] * a) / S, f.y + 0.5 + (d[1] * b + d[0] * a) / S);
  /** And so many metres from the body's middle, east and south. */
  const B = BODY[type], mid = B ? (B.near + B.far) / 2 : 0, east = (x: number, z = 0) => drifts.at(f.x + 0.5 + (d[0] * mid + x) / S, f.y + 0.5 + (d[1] * mid + z) / S);
  return { ...f, site, drifts, at, east, B };
};
beforeEach(() => { vi.unstubAllGlobals(); vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

describe('#277: how much the wind has banked up', () => {
  const g = () => { const g = new Game(newGame('drifts', 0, [])); g.s.minute = START; return g; };
  /** So many hours of each kind of weather, and then how much there is. */
  const after = (...spells: [typeof CALM, number][]) => { let t = START; const till = spells.map(([a, h]) => [a, (t += h * HOUR)] as const); return new Blown(g(), (m) => (m < START ? CALM : till.find(([, e]) => m < e)?.[0] ?? CALM)).high(0, t); };

  it('comes with driven snow: most of it in a blizzard that lasts, a little in ordinary snow, less again in wind', () => {
    const b = [6, 12, 24, 48].map((h) => after([BLIZZARD, h])); b.forEach((v, i) => expect(v).toBeGreaterThan(i ? b[i - 1] : 0.25)); expect(b[2]).toBeGreaterThan(0.8); expect(b[3]).toBeLessThanOrEqual(1);
    const s = after([SNOW, 24]); expect(s).toBeGreaterThan(0.08); expect(s).toBeLessThan(b[2] / 3); expect(after([WIND, 24])).toBeLessThan(s); expect(after([CALM, 48])).toBe(0);
  });
  it('stays when the storm is over, and settles and shrinks over days', () => {
    const b = after([BLIZZARD, 24]), day = after([BLIZZARD, 24], [CALM, 24]), week = after([BLIZZARD, 24], [CALM, 24 * 7]), month = after([BLIZZARD, 24], [CALM, 24 * 30]);
    expect(day).toBeGreaterThan(b * 0.88); expect(day).toBeLessThan(b); expect(week).toBeGreaterThan(0.35); expect(week).toBeLessThan(day * 0.8); expect(month).toBeLessThan(0.08);
    expect(after([BLIZZARD, 24], [RAIN, 24])).toBeLessThan(day * 0.6);
  });
  it('is none before there is snow on the ground, and goes in the thaw', () => {
    const early = g(); early.s.minute = 6 * DAY; expect(new Blown(early, () => BLIZZARD).high(0)).toBe(0);
    let tried = 0;
    for (const seed of ['drifts', 'thaw-a', 'thaw-b']) {
      const h = new Game(newGame(seed, 0, [])); let day = 30; while (day < 140 && winterMark(h.s.seed, day, h.sky) !== 'thaw') day++; if (day >= 140) continue;
      const m = (day - 1) * DAY, blown = new Blown(h, (t) => (t < m && t > m - 2 * DAY ? BLIZZARD : CALM)); expect(blown.high(0, m)).toBeGreaterThan(0.8); expect(blown.high(0, m + 2.5 * DAY)).toBeLessThan(0.12); tried++;
    }
    expect(tried).toBeGreaterThan(0);
  });
  it('is only what has come since the thing was put up, and the same however often it is asked', () => {
    const G = g(), air = (m: number) => (m >= START && m < START + 24 * HOUR ? BLIZZARD : CALM), a = new Blown(G, air), b = new Blown(G, air), t = START + 60 * HOUR;
    expect(a.high(START + 24 * HOUR, t)).toBeLessThan(0.001); expect(a.high(START + 12 * HOUR, t)).toBeGreaterThan(0.4); expect(a.high(START + 12 * HOUR, t)).toBeLessThan(a.high(START, t));
    for (let m = START; m < t; m += 137) b.high(0, m); expect(b.high(0, t)).toBe(a.high(0, t)); expect(new Blown(G).high(0, 90 * DAY)).toBe(new Blown(G).high(0, 90 * DAY));
  });
});

describe('#277: where it lies', () => {
  it('is highest a stride out from the windward wall, with a hollow close in and a long slope to windward', () => {
    const { east, B } = camp(), wall = (B.far - B.near) / 2, out = Array.from({ length: 40 }, (_, i) => east(wall + i * 0.1, 1.6)), top = Math.max(...out), at = out.indexOf(top) * 0.1; // (its door is on this side: beside that)
    expect(top).toBeGreaterThan(0.35); expect(top).toBeLessThan(0.85); expect(at).toBeGreaterThan(0.7); expect(at).toBeLessThan(1.7); expect(out[0], 'the hollow').toBeLessThan(top * 0.45); expect(out[39], 'gone').toBeLessThan(0.03);
    for (let i = Math.round(at * 10) + 2; i < 40; i++) expect(out[i]).toBeLessThanOrEqual(out[i - 1] + 0.012);
  });
  it('trails off to the lee, lower and narrower, whichever way the shelter faces', () => {
    for (const dir of [[-1, 0], [0, 1], [1, 0], [-1, 1], [1, 1]] as [number, number][]) for (const type of ['cabin', 'aframe', 'leanto', 'quinzhee', 'debris']) {
      const c = camp(type, dir), what = `${type} ${dir}`, along = (x0: number, x1: number) => { let m = 0; for (let x = x0; x <= x1; x += 0.25) for (let z = -3; z <= 3; z += 0.25) m = Math.max(m, c.east(x, z)); return m; };
      const ward = along(0, 6), lee = along(-7, -c.B.half - 0.8), end = along(-14, -10.5); expect(ward, what).toBeGreaterThan(type === 'cabin' ? 0.4 : 0.2); if (dir[0] < 0.5) expect(lee, what).toBeGreaterThan(0.12); /* its own door is there */ expect(lee, what).toBeLessThan(ward); expect(end, what).toBe(0);
    }
  });
  it('never fills a doorway, or a fire, or runs out over the water', () => {
    for (const [type, half] of [['cabin', 0.7], ['aframe', 0.7], ['quinzhee', 0.5], ['debris', 0.5], ['leanto', 1.3]] as const) for (const dir of [[-1, 0], [0, 1], [-1, 1], [1, 0]] as [number, number][]) {
      const { at, B } = camp(type, dir); for (let a = -half; a <= half; a += 0.1) for (let b = B.near; b > -2.6; b -= 0.2) expect(at(a, b), `${type} ${dir} ${a.toFixed(1)},${b.toFixed(1)}`).toBeLessThan(0.02);
    }
    const f = field(), fire = { x: (f.x + 0.5) * S + 2, z: (f.y + 0.5) * S + 2.4 }, c = camp('cabin', [-1, 0], 36, { fires: [{ at: fire }] }), bare = camp();
    let had = 0; for (let a = 0; a < 6.28; a += 0.3) for (let r = 0; r < 1.5; r += 0.25) { const x = (fire.x + Math.cos(a) * r) / S, y = (fire.z + Math.sin(a) * r) / S; expect(c.drifts.at(x, y)).toBe(0); had = Math.max(had, bare.drifts.at(x, y)); } expect(had, 'it would have').toBeGreaterThan(0.1);
    // On the shore: nothing over the lake.
    const g = new Game(newGame('drifts', 0, [])), L = land(g), w = g.world; g.s.minute = START + 36 * HOUR; const near: [number, number][] = [];
    for (let y = 6; y < w.h - 6; y++) for (let x = 6; x < w.w - 6; x++) if (!([Tile.Water, Tile.Deep, Tile.Creek].includes(g.tileAt(x, y))) && g.tileAt(x - 2, y) === Tile.Water && near.length < 12) near.push([x, y]);
    g.s.structures = near.map(([x, y], i) => st(i, 'aframe', x, y)); const D = new Drifts(g, L, { dirOf: () => [0, -1], fires: [], pile: () => null, built: 1 }, '', () => BLIZZARD); D.watch();
    let wet = 0; for (const [x, y] of near) for (let j = -4; j <= 4; j += 0.25) for (let i = -4; i <= 4; i += 0.25) if (L.relief.at(x + i, y + j) < 0.2) { wet++; expect(D.at(x + i, y + j)).toBe(0); } expect(wet).toBeGreaterThan(50);
  });
  it('lies in a small way by the woodpile, the cache, the rack and a cairn, and not by things on the ice or not yet built', () => {
    const f = field(), high = (type: string, over = {}) => { const g = f.g; g.s.minute = START + 36 * HOUR; g.s.structures = [st(1, type, f.x, f.y, over)]; const D = new Drifts(g, f.L, { dirOf: () => [-1, 0], fires: [], pile: () => null, built: 1 }, '', (m) => (m >= START ? BLIZZARD : CALM)); D.watch(); let m = 0; for (let j = -2; j <= 2; j += 0.125) for (let i = -2; i <= 2; i += 0.125) m = Math.max(m, D.at(f.x + 0.5 + i, f.y + 0.5 + j)); return m; };
    for (const t of ['cache', 'rack', 'cairn']) { expect(high(t), t).toBeGreaterThan(0.06); expect(high(t), t).toBeLessThan(0.3); }
    for (const t of ['tipup', 'snare', 'gillnet', 'campfire']) expect(high(t), t).toBe(0); expect(high('cabin', { built: false })).toBe(0);
    const p = { x: (f.x + 0.5) * S, z: (f.y + 0.5) * S }; f.g.s.structures = []; const D = new Drifts(f.g, f.L, { dirOf: () => [-1, 0], fires: [], pile: (n) => (n === 'wood' ? p : null), built: 1 }, '', (m) => (m >= START ? BLIZZARD : CALM)); D.watch();
    expect(D.at((p.x + 1.7) / S, p.z / S)).toBeGreaterThan(0.08);
  });
  it('has no steps in it: a foot moved a hand\'s breadth never rises more than a few centimetres', () => {
    for (const dir of [[-1, 0], [-1, 1]] as [number, number][]) { const { east, B } = camp('cabin', dir, 60), body = (B.far - B.near) / 2 + 0.5; let worst = 0; for (let z = -7; z <= 7; z += 0.2) for (let x = -11; x < 7; x += 0.1) if (Math.hypot(x, z) > body * 1.45) worst = Math.max(worst, Math.abs(east(x + 0.1, z) - east(x, z))); expect(worst).toBeLessThan(0.1); expect(worst).toBeGreaterThan(0.01); }
  });
});

describe('#277: drawn as the ground is', () => {
  it('is the ground\'s own snow, just where feet go, and runs out into it', () => {
    const { drifts: D, L } = camp('cabin', [-1, 1]), m = D.mesh, p = m.geometry.attributes.position, c = m.geometry.attributes.cover, n = m.geometry.attributes.normal, ix = m.geometry.index!;
    expect(m.material).toBe(L.ground); expect(m.visible).toBe(true); expect(m.receiveShadow).toBe(true); expect(ix.count / 3).toBeGreaterThan(400); expect(ix.count / 3).toBeLessThan(6000);
    let rim = 0, full = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / S, y = p.getZ(i) / S, up = p.getY(i) - L.relief.at(x, y), sum = c.getX(i) + c.getY(i) + c.getZ(i) + c.getW(i); expect(Math.abs(up - D.at(x, y))).toBeLessThan(0.02); expect(sum).toBeGreaterThan(3.99); expect(sum).toBeLessThan(5.01); expect(n.getY(i)).toBeGreaterThan(0.4);
      if (up <= 0) { rim++; expect(sum).toBeCloseTo(4, 3); } if (up > 0.1) { full++; expect(sum).toBeCloseTo(5, 3); }
    }
    expect(rim).toBeGreaterThan(50); expect(full).toBeGreaterThan(300);
    // Halfway along each triangle's sides too: it's cut the way feet are told.
    for (let k = 0; k < ix.count; k += 3) for (let e = 0; e < 3; e++) { const a = ix.getX(k + e), b = ix.getX(k + (e + 1) % 3), x = (p.getX(a) + p.getX(b)) / 2 / S, y = (p.getZ(a) + p.getZ(b)) / 2 / S; expect(Math.abs((p.getY(a) + p.getY(b)) / 2 - L.relief.at(x, y) - D.at(x, y))).toBeLessThan(0.02); expect(D.finer(x, y) || D.at(x, y) === 0).toBe(true); }
    // Up is up, on every one of them.
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(); for (let k = 0; k < ix.count; k += 3) { A.fromBufferAttribute(p, ix.getX(k)); B.fromBufferAttribute(p, ix.getX(k + 1)); C.fromBufferAttribute(p, ix.getX(k + 2)); expect(B.sub(A).cross(C.sub(A)).y).toBeGreaterThan(0); }
  });
  it('is made again only when there is more or less of it to see, and not at all while there is none', () => {
    const { drifts: D, g } = camp('cabin', [-1, 0], 0); expect(D.mesh.visible).toBe(false); expect(D.rev).toBe(0); expect(D.finer(g.s.structures[0].x, g.s.structures[0].y)).toBe(false);
    let revs = 0; for (let h = 0; h < 48; h++) for (let q = 0; q < 6; q++) { g.s.minute += 10; const was = D.rev; D.watch(); D.watch(); expect(D.rev - was).toBeLessThan(2); revs += D.rev - was; } expect(D.mesh.visible).toBe(true); expect(revs).toBeGreaterThan(10); expect(revs).toBeLessThan(40);
    g.s.structures = []; D['site'].built++; D.watch(); expect(D.mesh.visible).toBe(false);
  });
  it('comes back the same after a reload, against something put up in mid-storm too', () => {
    const kept = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } });
    const c = camp('cabin', [-1, 0], 30, {}, [], 'run-d'), g = c.g; c.drifts.watch(); g.s.minute += HOUR; g.s.structures.push(st(9, 'cache', c.x + 5, c.y)); c.site.built++; c.drifts.watch(); g.s.minute += 9 * HOUR; c.drifts.watch();
    const again = new Drifts(g, c.L, c.site, 'run-d', (m) => (m >= START ? BLIZZARD : CALM)); again.watch(); const P = (D: Drifts) => [...D.mesh.geometry.attributes.position.array]; expect(P(again)).toEqual(P(c.drifts)); expect(P(again).length).toBeGreaterThan(1000);
    const old = new Drifts(g, c.L, c.site, 'another', (m) => (m >= START ? BLIZZARD : CALM)); old.watch(); let more = 0; for (let i = -1; i < 2; i += 0.1) more = Math.max(more, old.at(c.x + 5.5 + i, c.y + 0.5) - again.at(c.x + 5.5 + i, c.y + 0.5)); expect(more, 'one it knows nothing of has stood there all along').toBeGreaterThan(0.01);
    vi.stubGlobal('localStorage', { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } }); const shut = new Drifts(g, c.L, c.site, 'run-d', () => BLIZZARD); shut.watch(); expect(shut.mesh.visible).toBe(true);
  });
});

describe('snow pushed down where it has drifted', () => {
  it('can be drawn by someone else a square at a time: on its own triangles, and put back just as it was', () => {
    const c = camp('cabin'), W = c.g.world.w * 2, ix = c.drifts.mesh.geometry.index!, was = Uint32Array.from(ix.array), all = [...(c.drifts as unknown as { squares: Set<number> }).squares], on = all.filter((s) => c.drifts.has(s)); expect(on.length).toBeGreaterThan(20);
    const P = new Float32Array(12 * (CUTS + 1) ** 2); let high = 0;
    for (const s of on) {
      c.drifts.points(s, P); const i = s % W, j = Math.floor(s / W);
      for (let b = 0; b <= CUTS; b++) for (let a = 0; a <= CUTS; a++) { const x = Math.min(i + a / CUTS, i + 0.99999) / 2, y = Math.min(j + b / CUTS, j + 0.99999) / 2, h = P[(b * (CUTS + 1) + a) * 12], lies = c.drifts.at(x, y); expect(Math.abs(h - c.L.relief.at(x, y) - lies), `${a},${b}`).toBeLessThan(0.03); high = Math.max(high, lies); }
    }
    expect(high).toBeGreaterThan(0.15);
    for (const s of all) c.drifts.hole(s, true); expect(ix.array.some((v) => v !== 0)).toBe(false); for (const s of all) c.drifts.hole(s, false); expect(Uint32Array.from(ix.array)).toEqual(was);
  });
});

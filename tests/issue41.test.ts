import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, fillDefaults, hashSeed, START_MINUTE, type Structure } from '../src/sim/state';
import { generateWorld, Tile, WORLD_GEN, WORLD_SIZE, type World } from '../src/sim/world';
import { siteProfile, siteRead } from '../src/sim/camp';
import { dayClimate } from '../src/sim/climate';
import * as B from '../src/sim/balance';

/** #41 the bigger map, #42 build sites. */
const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican'];
const hashWorld = (w: World) => {
  let h = 2166136261;
  const mix = (n: number) => { h ^= n; h = Math.imul(h, 16777619) >>> 0; };
  for (const t of w.tiles) mix(t);
  for (const o of w.objects) { mix(o.id); mix(o.x); mix(o.y); mix(o.amount); for (const c of o.type) mix(c.charCodeAt(0)); }
  for (const d of w.drops) { mix(d.x); mix(d.y); }
  return `${(h >>> 0).toString(16)} ${w.objects.length}`;
};
/** Connected groups of tiles that pass `is`, by size. */
const groups = (w: World, is: (t: Tile) => boolean) => {
  const seen = new Uint8Array(w.w * w.h), out: number[] = [];
  for (let i = 0; i < seen.length; i++) {
    if (seen[i] || !is(w.tiles[i] as Tile)) continue;
    let n = 0; const st = [i]; seen[i] = 1;
    while (st.length) {
      const j = st.pop()!; n++;
      const x = j % w.w, y = Math.floor(j / w.w);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = ny * w.w + nx;
        if (nx < 0 || ny < 0 || nx >= w.w || ny >= w.h || seen[k] || !is(w.tiles[k] as Tile)) continue;
        seen[k] = 1; st.push(k);
      }
    }
    out.push(n);
  }
  return out;
};
const SEEDS = [11, 22, 33, 44, 55, 66];

describe('#41 a bigger map', () => {
  it('new runs play on 160×160; a save from before keeps its 96×96 world, unchanged', () => {
    const g = new Game(newGame('i41', 0, KIT));
    expect(g.s.worldGen).toBe(WORLD_GEN);
    expect([g.world.w, g.world.h]).toEqual([160, 160]);
    const old = newGame('alpha', 0, KIT);
    delete old.worldGen;
    fillDefaults(old);
    const og = new Game(old);
    expect([og.world.w, og.world.h]).toEqual([WORLD_SIZE[1], WORLD_SIZE[1]]);
    // Golden: the 96×96 generator must keep making exactly the worlds old runs were played on.
    expect(hashWorld(generateWorld(hashSeed('alpha'), 1))).toBe('6e176405 2903');
    expect(hashWorld(generateWorld(hashSeed('heron-hollow-711~abc'), 1))).toBe('a0579e81 2798');
  });

  it('is deterministic', () => {
    expect(hashWorld(generateWorld(42, 2))).toBe(hashWorld(generateWorld(42, 2)));
  });

  it('has two or more lakes and creeks on every map', () => {
    for (const seed of SEEDS) {
      const w = generateWorld(seed, 2);
      expect(groups(w, (t) => t === Tile.Water || t === Tile.Deep).filter((n) => n >= 150).length, `seed ${seed} lakes`).toBeGreaterThanOrEqual(2);
      expect(groups(w, (t) => t === Tile.Creek).filter((n) => n >= 8).length, `seed ${seed} creeks`).toBeGreaterThanOrEqual(2);
    }
  });

  it('regions differ: the densest woods hold at least twice the trees of the thinnest', () => {
    for (const seed of SEEDS) {
      const w = generateWorld(seed, 2);
      const per: number[] = [];
      for (let y = 6; y + 12 < w.h; y += 12) for (let x = 6; x + 12 < w.w; x += 12) {
        let forest = 0;
        for (let j = y; j < y + 12; j++) for (let i = x; i < x + 12; i++) if (w.tiles[j * w.w + i] === Tile.Forest) forest++;
        if (forest < 100) continue; // compare woodland with woodland
        per.push(w.objects.filter((o) => (o.type === 'spruce' || o.type === 'birch') && o.x >= x && o.x < x + 12 && o.y >= y && o.y < y + 12).length);
      }
      expect(Math.max(...per) / Math.min(...per), `seed ${seed}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('every drop has water close and a good place to build within 12 tiles', () => {
    for (const seed of ['i41a', 'i41b', 'i41c', 'i41d', 'i41e']) {
      for (let slot = 0; slot < 12; slot++) {
        const g = new Game(newGame(seed, slot, KIT));
        const d = { x: g.tx, y: g.ty };
        let water = false, site = false;
        for (let y = d.y - 12; y <= d.y + 12; y++) for (let x = d.x - 12; x <= d.x + 12; x++) {
          if (Math.hypot(x - d.x, y - d.y) > 12 || !g.inBounds(x, y)) continue;
          const t = g.tileAt(x, y);
          if (t === Tile.Water) water = true;
          if (!site && g.canWalk(x, y) && t !== Tile.Water && t !== Tile.Deep && t !== Tile.Creek) {
            const p = siteProfile(g, x, y);
            if (p.exposure <= 0.5 && p.damp === 0 && !p.snag) site = true;
          }
        }
        expect(water && site, `${seed} slot ${slot}`).toBe(true);
      }
    }
  });
});

describe('#42 build sites', () => {
  const g0 = new Game(newGame('i42', 0, KIT));
  const find = (want: (p: ReturnType<typeof siteProfile>, t: Tile) => boolean) => {
    for (let y = 4; y < g0.world.h - 4; y++) for (let x = 4; x < g0.world.w - 4; x++) {
      const t = g0.tileAt(x, y);
      if (!g0.canWalk(x, y) || t === Tile.Water || t === Tile.Deep || t === Tile.Creek) continue;
      if (want(siteProfile(g0, x, y), t)) return { x, y };
    }
    throw new Error('no such site');
  };
  const dayOf = (want: (w: string) => boolean) => { for (let d = 2; d < 80; d++) if (want(dayClimate(g0.s.seed, d).weather)) return d; throw new Error('no day'); };
  const shelterAt = (p: { x: number; y: number }, day: number, kit = KIT) => {
    const g = new Game(newGame('i42', 0, kit));
    g.s.minute = START_MINUTE + (day - 1) * 1440 + 4 * 60;
    g.s.lastDay = day;
    g.s.x = p.x + 0.5; g.s.y = p.y + 0.5;
    const st: Structure = { id: g.s.nextStructId++, type: 'aframe', x: p.x, y: p.y, progress: 9999, built: true, fuel: 0, lastCheck: g.s.minute };
    g.s.structures.push(st);
    return { g, st };
  };
  const open = find((p) => p.exposure >= 0.9 && !p.snag);
  const stand = find((p) => p.exposure === 0 && !p.snag);

  it('on a windy day an open site is colder inside the same shelter; on a calm day they match', () => {
    const windy = dayOf((w) => w === 'wind'), calm = dayOf((w) => w === 'clear');
    const feel = (p: { x: number; y: number }, day: number) => { const { g } = shelterAt(p, day); return g.feelsLike(false); };
    const a = feel(open, windy), b = feel(stand, windy);
    expect(b.temp - a.temp).toBeGreaterThanOrEqual(4);
    expect(a.parts.some((x) => x.startsWith('exposed site'))).toBe(true);
    expect(feel(open, calm).temp).toBe(feel(stand, calm).temp);
  });

  it('a shelter on a bog stays wetter overnight in the rain; a ground sheet closes about half the gap', () => {
    const rain = dayOf((w) => w === 'rain');
    const bog = find((p, t) => t === Tile.Bog && !p.snag), dry = find((p) => p.damp === 0 && !p.snag);
    const night = (p: { x: number; y: number }, kit: string[]) => {
      const { g } = shelterAt(p, rain, kit);
      g.s.survivor.wetness = 40;
      for (let i = 0; i < 480; i++) g.step(1, true);
      return g.s.survivor.wetness;
    };
    const noSheet = KIT.map((k) => (k === 'bag' ? 'pad' : k));
    const sheet = KIT.map((k) => (k === 'bag' ? 'groundsheet' : k));
    const gap = night(bog, noSheet) - night(dry, noSheet);
    expect(gap).toBeGreaterThan(5);
    const gapSheet = night(bog, sheet) - night(dry, sheet);
    expect(gapSheet).toBeLessThan(gap * 0.7);
  });

  it('a dead snag by a shelter can wreck it on a windy day, never hurts you, and felling it ends the risk', () => {
    const near = find((p) => !!p.snag);
    const { g, st } = shelterAt(near, 10);
    const before = { ...g.s.survivor };
    const rolls: number[] = [];
    g.rng.chance = (p: number) => { rolls.push(p); return p === B.SNAG_FALL; };
    g.storm(0.15);
    expect(rolls).toContain(B.SNAG_FALL);
    expect(st.built).toBe(false);
    expect(g.s.log.at(-1)!.text).toMatch(/dead snag down across your a-frame/i);
    expect(g.s.survivor.cut).toBe(before.cut);
    expect(g.s.exit).toBeNull();
    // The snag is down now, so it can't fall again.
    expect(siteProfile(g, st.x, st.y).snag).toBeNull();
    // Felling a standing one: logs, and no snag left over the camp.
    const h = shelterAt(near, 10);
    const snag = siteProfile(h.g, near.x, near.y).snag!;
    h.g.s.x = snag.x + 0.5; h.g.s.y = snag.y + 0.5;
    const fell = h.g.actionsHere().find((a) => a.id === 'snag')!;
    expect(fell.disabled).toBeUndefined();
    fell.run();
    expect(h.g.count('log')).toBe(B.SNAG_LOGS);
    expect(siteProfile(h.g, near.x, near.y).snag).toBeNull();
  });

  it('the build label reads the site, snag warning included, before you commit', () => {
    const near = find((p) => !!p.snag);
    const g = new Game(newGame('i42', 0, KIT));
    g.s.x = near.x + 0.5; g.s.y = near.y + 0.5;
    const a = g.buildOptions().find((b) => b.id === 'build-aframe')!;
    expect(a.label).toBe(`A-frame shelter here: ${siteRead(siteProfile(g))}`);
    expect(a.label).toContain('dead snag overhead ⚠');
    g.s.x = stand.x + 0.5; g.s.y = stand.y + 0.5;
    expect(g.buildOptions().find((b) => b.id === 'build-aframe')!.label).toContain('sheltered');
  });
});

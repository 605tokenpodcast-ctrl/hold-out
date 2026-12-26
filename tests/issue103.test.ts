// #103: no action label (or the raw-food confirm) rates your chances or quotes a risk. You read the world.
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import { menuRows } from '../src/ui/menu';

const RATING = /\b(good|fair|slow|poor)\b(?! light)/i;
const RISK = /\d+\s?%/; // your blade's edge and work under way (% sharp, % done) are the only percentages left (#84); a shelter's wear shows on its walls (#252)
const GEAR_PCT = /\d+\s?% (sharp|done)/g;

/** The jobs as the menu words them. */
function labels(g: Game): string[] {
  const out: string[] = [];
  for (const r of menuRows(g, [...g.actionsHere(), ...g.craftOptions(), ...g.buildOptions()])) out.push(r.label, r.disabled ?? '');
  return out.filter(Boolean);
}

/** Every label a player could see at a sample of spots, days and hours, with every kind of gear and camp. */
function sweep(seed: string, kit: string[]): string[] {
  const g = new Game(newGame(seed, 0, kit));
  g.s.inv.stick = 40; g.s.inv.bark = 6; g.s.inv.log = 30; g.s.inv.fish_raw = 2; g.s.inv.meat_raw = 2; g.s.inv.bone = 2;
  g.s.gear.bonehooks = 2;
  const spots: [number, number][] = [];
  const want = [Tile.Sand, Tile.Forest, Tile.Meadow, Tile.Bog, Tile.Creek];
  for (const t of want) {
    let n = 0;
    for (let y = 0; y < g.world.h && n < 3; y += 3) for (let x = 0; x < g.world.w && n < 3; x += 3) {
      if (g.tileAt(x, y) !== t) continue;
      // Shore spots right on the water, the rest anywhere.
      if (t === Tile.Sand && !(g.tileAt(x + 1, y) <= Tile.Water || g.tileAt(x - 1, y) <= Tile.Water)) continue;
      spots.push([x, y]); n++;
    }
  }
  const out: string[] = [];
  for (const day of [3, 24, 40]) for (const hour of [6, 12, 19]) for (const [x, y] of spots) {
    g.s.minute = (day - 1) * 1440 + hour * 60;
    g.s.x = x + 0.5; g.s.y = y + 0.5;
    // A camp right here: a fire, a snare (one baited), the net in the water if there is any.
    g.s.structures = [
      { id: 1, type: 'campfire', x, y, progress: 99, built: true, fuel: 200, lastCheck: g.s.minute },
      { id: 2, type: 'snare', x: x + 1, y, progress: 99, built: true, fuel: 0, lastCheck: g.s.minute - 600, baited: true },
      { id: 3, type: 'snare', x, y: y + 1, progress: 99, built: true, fuel: 0, lastCheck: g.s.minute - 60 },
    ];
    const w = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]).find(([wx, wy]) => g.tileAt(wx, wy) <= Tile.Water);
    if (w) g.s.structures.push({ id: 4, type: 'gillnet', x: w[0], y: w[1], progress: 99, built: true, fuel: 0, lastCheck: g.s.minute - 900, foul: 2 });
    // And a shelter whose chinking is going, by a different amount each day.
    g.s.structures.push({ id: 5, type: day > 24 ? 'cabin' : 'aframe', x, y, progress: 9999, built: true, fuel: 0, lastCheck: 0, wear: 24 + day });
    out.push(...labels(g));
    for (const k of ['fish_raw', 'meat_raw']) out.push(g.rawEatWarning(k) ?? '');
  }
  return out.filter(Boolean);
}

describe('#103: labels say what you can see, never your odds', () => {
  const all = [
    ...sweep('odds103', ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'bow', 'tarp', 'paracord', 'pemmican']),
    ...sweep('odds103b', ['hatchet', 'knife', 'pot', 'line', 'net', 'snare', 'slingshot', 'tarp', 'paracord', 'pemmican']),
  ];

  it('looked at plenty of labels, fishing, hunting, snares and the net among them', () => {
    expect(all.length).toBeGreaterThan(500);
    for (const want of [/^Fish with/, /^Hunt with the bow/, /^Hunt small game/, /^Check the snare/, /^Check the gill net/, /re-chink with moss/]) expect(all.some((l) => want.test(l))).toBe(true);
  });

  it('no rating words and no risk percentages', () => {
    const rated = [...new Set(all.filter((l) => RATING.test(l)))];
    expect(rated).toEqual([]);
    const risky = [...new Set(all.filter((l) => RISK.test(l.replace(GEAR_PCT, ''))))];
    expect(risky).toEqual([]);
  });

  it('keeps what you can see: hooks you hold, tracks and light, bait, deep water, fouled', () => {
    expect(all.some((l) => /\d+ hooks? left/.test(l))).toBe(true);
    expect(all.some((l) => /good light|too dark|poor light|fading light/.test(l) || /Hunt with the bow \(/.test(l))).toBe(true);
    expect(all.some((l) => /baited/.test(l))).toBe(true);
    expect(all.some((l) => /deep water|shallows/.test(l))).toBe(true);
    expect(all.some((l) => /fouled/.test(l))).toBe(true);
    expect(all.some((l) => /raw food can make you sick/.test(l))).toBe(true);
  });
});

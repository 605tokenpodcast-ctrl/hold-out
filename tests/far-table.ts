import { runways, thinned } from '../src/sim/trapline';
import { ravensUp, yardFor, yardKill, yardMinute, yardMood, yardOf, yardTracks } from '../src/sim/yard';
import { deepAt, packed, roadHome, walkEffort } from '../src/sim/winter';
import { huntOdds, snareOdds, tracksIn } from '../src/sim/wildlife';
import type { Twist } from '../src/sim/state';
import { Tile, WORLD_GEN } from '../src/sim/world';
import { worldFor } from '../src/sim/state';
import { hashString } from '../src/sim/rng';
import { at, campOn, ground, job, pack, put, said, step, when } from './winter-camp';

const KIT = ['axe', 'bow', 'knife', 'pot', 'line', 'net', 'tarp', 'snare', 'bag', 'trailmix'];
/**
 * What the rules make of the country far from camp in deep winter (step 2), for the fingerprint in version.test.ts, as
 * winter-table.ts does for the weather: where the moose yard and the runways lie, and on days before, in and after the deep
 * snow what a step, a load, a hunt and a snare come to there. Nobody plays it. A tenth more or less on any of its numbers shows.
 */
export function farTable(seed: string, twist?: Twist): string {
  const g = campOn(39, 12, { seed, kit: KIT, twist }), s = g.s, v = s.survivor, w = g.world, rows: unknown[] = [];
  const yd = yardOf(g)!, runs = runways(w, 0), line = runs.lines.find((l) => l.every((p) => !yd.trod.has(g.idx(p.x, p.y))))!, home = { x: g.tx, y: g.ty };
  rows.push([yd.x, yd.y, yd.trails, [...yd.trod].length], runs.lines, [1, 5].map((k) => { const y = yardFor(w, k); return y && [y.x, y.y, y.trod.size]; }));
  const wood = ground(g, Tile.Forest, 20), rest = () => Object.assign(v, { core: 98.6, hydration: 90, stomach: 3000, fatigue: 5, wetness: 0, morale: 60 });
  const known = () => g.s.yard; // (what the steps below make of it)
  const walk = () => [deepAt(g, g.tx, g.ty), packed(g, g.tx, g.ty), +g.walkSpeed().toFixed(3), walkEffort(g), roadHome(g), g.haulMinutes('heavy'), g.haulMinutes('bulky'), g.haulMinutes('heavy', true), g.wayHome()];

  for (const day of [38, 39, 40, 41, 46, 47, 48, 49, 50, 51, 53, 58, 63, 70, 80]) {
    when(g, day, 12); s.trail = {}; s.yard = undefined; delete s.inv.toboggan; delete s.inv.snowshoes;
    let tracks = 0; for (let c = 0; c < 400; c++) if (tracksIn(g, c, day)) tracks++;
    rows.push([day, tracks, [...Array(400).keys()].filter((c) => yardTracks(g, c, day)).length]);
    // A load from out in the woods, and one from the yard: wading, on snowshoes, on a road of your own, behind a toboggan.
    for (const from of [wood, yd]) {
      at(g, from.x, from.y); rows.push(walk()); s.inv.snowshoes = 1; rows.push(walk()); pack(g, from, home); s.minute++; rows.push(walk()); s.inv.toboggan = 1; s.minute++; rows.push(walk());
      delete s.inv.toboggan; delete s.inv.snowshoes; s.trail = {}; s.minute++;
    }
    for (const near of [0, 5, 7, 13, 15]) { at(g, yd.x + near, yd.y); rows.push([near, g.haulMinutes('heavy'), huntOdds(g, 'bow')]); }
    // Coming into it, and how long till they settle.
    step(g, yd.x, yd.y); for (const wait of [1, 540, 599, 600, 660]) { s.minute = (known()?.heard ?? s.minute) + wait; rows.push([wait, yardMood(g), huntOdds(g, 'bow')]); }
    rows.push([v.morale, known()?.found, job(g, 'hunt')?.label, job(g, 'hunt')?.minutes]);
    at(g, home.x, home.y);
    for (let m = 7 * 60; m < 11 * 60; m += 10) { when(g, day, m / 60); if (ravensUp(g)) rows.push(['ravens', day, m]); }
    // Snares on a runway, in from one and off it, as the ground round them is trapped out.
    when(g, day, 12); s.structures = s.structures.filter((x) => x.type !== 'snare'); s.caught = undefined;
    for (const p of [line[0], line[3], wood]) for (const baited of [true, false]) for (let n = 0; n <= 5; n++) {
      s.caught = Array.from({ length: n }, () => [p.x, p.y, day] as [number, number, number]);
      const st = put(g, 'snare', p.x, p.y, { baited }); rows.push(+snareOdds(g, st).toFixed(5)); s.structures.pop();
    }
    for (let far = 0; far < 14; far++) { s.caught = [[wood.x + far, wood.y, day]]; rows.push(thinned(g, wood.x, wood.y)); }
    for (let ago = 10; ago < 20; ago++) { s.caught = [[wood.x, wood.y, day - ago]]; rows.push(thinned(g, wood.x, wood.y)); }
    s.caught = undefined;
  }

  // What a kill does to the yard, and the last of it.
  const day = 70;
  when(g, day, 12); step(g, yd.x, yd.y);
  for (let k = 0; k < 3; k++) { yardKill(g); for (let d = 0; d < 14; d++) { when(g, day + k * 14 + d, 12); rows.push(huntOdds(g, 'bow')); } }

  // The toboggan, evening by evening; what it packs; a noose, and what holds in it.
  s.yard = undefined; at(g, home.x, home.y); Object.assign(s.inv, { log: 20, bark: 20, stick: 20, cordage: 20 });
  for (let n = 0; n < 5; n++) { when(g, 60 + n, 19); rest(); const a = job(g, 'toboggan'); a?.run(); rows.push([a?.label, a?.minutes, s.sled, +v.morale.toFixed(2), { ...s.inv }]); }
  delete s.inv.toboggan; for (const early of [39, 40, 43]) { when(g, early, 19); rows.push(!!job(g, 'toboggan')); } s.inv.toboggan = 1;
  // How near you have to keep; how often the ravens are news; and a load of meat out of the yard.
  for (let far = 10; far < 20; far++) { when(g, 70, 12); s.yard = undefined; step(g, yd.x + far, yd.y); rows.push(known()?.near); }
  const open = w.tiles.findIndex((t, i) => t === Tile.Meadow || (t === Tile.Rock && i > 0)), shore = { x: open % w.w, y: Math.floor(open / w.w) }; s.yard = undefined; at(g, shore.x, shore.y);
  for (let d = 51; d < 66; d++) for (let m = 7 * 60; m < 11 * 60; m += 10) { when(g, d, m / 60); yardMinute(g); } rows.push(said(g).filter((t) => /ravens/i.test(t)));
  when(g, 66, 12); at(g, yd.x, yd.y); pack(g, yd, home); s.carcass = { x: g.tx, y: g.ty, kcal: 50_000, kind: 'moose' }; rows.push(g.actionsHere().map((a) => [a.id, a.label, a.minutes])); s.carcass = null;
  when(g, 66, 12); s.trail = {}; step(g, wood.x, wood.y); rows.push(s.trail); step(g, line[2].x, line[2].y);
  s.gear.snarewire = 0; const noose = g.craftOptions().find((a) => a.id === 'cordsnare'), had = s.inv.cordage; noose?.run(); rows.push([noose?.label, noose?.minutes, had - s.inv.cordage]);
  for (let i = 0; i < 400; i++) {
    s.structures = s.structures.filter((x) => x.type !== 'snare'); s.caught = undefined; s.luck = {}; s.seed += 7; when(g, 66, 12); at(g, line[2].x, line[2].y);
    const st = put(g, 'snare', line[2].x, line[2].y, { baited: true, cord: true, lastCheck: s.minute - 800 }), n = s.log.length;
    job(g, 'check')!.run(); rows.push([st.result, said(g, n).some((t) => /chewed/.test(t)), s.caught]);
  }
  return JSON.stringify(rows);
}
/** Where the yard lies on a good many maps. */
export const yardPlaces = () => JSON.stringify(Array.from({ length: 12 }, (_, i) => { const w = worldFor(hashString('yards' + i), WORLD_GEN); return [0, 3, 7].map((k) => { const y = yardFor(w, k); return y && [y.x, y.y, y.trod.size]; }); }));

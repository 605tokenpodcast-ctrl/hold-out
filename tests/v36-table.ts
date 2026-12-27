import type { Game } from '../src/sim/game';
import type { Structure } from '../src/sim/state';
import { Tile } from '../src/sim/world';
import * as B from '../src/sim/balance';
import { feed, greenOf, heatOf, slowOf, smokeOf } from '../src/sim/wood';
import { lighter, lighting, strike } from '../src/sim/tinder';
import { hunt } from '../src/sim/wildlife';
import { downed, soured, stiff } from '../src/sim/carcass';
import { chill, leaky } from '../src/sim/wear';
import { burden, loaded, pace, stores } from '../src/sim/load';
import { clothingWarmth } from '../src/sim/winter';
import { at, campOn, ground, job, put, said, step, when } from './winter-camp';

/**
 * What rules v36 brought (#290 to #298), for the fingerprint in version.test.ts: the bots of its other tables hardly ever
 * run out of arrows, tar a chimney, wear a coat through, skin a moose or walk off under all they own.
 */
export function v36Table(): string {
  const rows: unknown[] = [], r = (n: number) => Math.round(n * 1000) / 1000, you = (g: Game) => { const v = g.s.survivor; return [v.core, v.morale, v.fatigue, v.hydration, v.stomach, v.wetness].map(r); };
  const well = (g: Game) => Object.assign(g.s.survivor, { core: 98.6, hydration: 90, stomach: 2500, fatigue: 5, morale: 70 });
  const craft = (g: Game, id: string) => { const a = g.craftOptions().find((x) => x.id === id); rows.push([id, a?.label, a?.minutes, a?.activity, a?.disabled]); if (a && !a.disabled) a.run(); };
  const act = (g: Game, id: string) => { const a = job(g, id); rows.push([id, a?.label, a?.minutes, a?.activity, a?.disabled]); if (a && !a.disabled) a.run(); };
  const gear = (g: Game) => Object.entries(g.s.gear).map(([k, n]) => [k, r(n)]), inv = (g: Game) => ({ ...g.s.inv });
  const cabin = (g: Game) => g.s.structures[0], fire = (g: Game) => g.s.structures[1], air = (g: Game, n: number) => Object.defineProperty(g, 'air', { get: () => n, configurable: true });
  const sky = (g: Game, weather: string, high = 10) => Object.defineProperty(g, 'climate', { get: () => ({ weather, high, low: high - 12 }), configurable: true });
  const inside = (kind: 'log' | 'green_spruce' | 'green_birch', mins: number, tar = 0) => { const g = campOn(36, 12), c = cabin(g), f: Structure = { id: 99, type: 'campfire', x: c.x, y: c.y, progress: 99, built: true, fuel: 0, lastCheck: 0, lit: 0 }; g.s.structures = [c, f]; c.tar = tar || undefined; feed(g, f, kind, mins); return g; };

  // #291: each wood on a young fire and on a bed of coals; the heat, the smoke and the coals; and a stack drying.
  for (const id of ['fuel-log', 'fuel-gbirch', 'fuel-gspruce', 'bank', 'bank-green']) for (const lit of [0, 9000]) { const g = campOn(20, 12); Object.assign(g.s.inv, { log: 4, green_birch: 4, green_spruce: 4 }); Object.assign(fire(g), { fuel: 60, lit: g.s.minute - (lit ? 400 : 5) }); act(g, id); g.advance(90, 1); const f = fire(g); rows.push([r(f.fuel), r(f.coals ?? 0), greenOf(f).map(r), r(heatOf(f)), r(slowOf(f)), r(smokeOf(f)), you(g), inv(g)]); }
  { const g = campOn(10, 9), t = g.objectsNear(20).filter((o) => ['spruce', 'birch', 'snag'].includes(o.type)).slice(0, 6); for (const o of t) { at(g, o.x, o.y); act(g, 'fell'); well(g); } rows.push(inv(g), g.s.drying); for (let d = 11; d < 40; d += 3) { g.s.minute = d * 1440 - 5; well(g); g.advance(10, 1); rows.push([g.s.drying, g.count('log')]); } }
  // #297: the rod, what strikes a light and how often it fails, and the drill.
  for (const rod of [100, 24, 0]) for (const wet of [0, 90]) { const g = campOn(20, 12); g.s.gear.rod = rod; g.s.survivor.wetness = wet; Object.assign(g.s.inv, { stick: 30, bark: 30, cordage: 9, bowdrill: rod ? 0 : 1 }); rows.push([lighter(g), lighting(g)]); let lit = 0; for (let i = 0; i < 12; i++) if (strike(g)) lit++; rows.push([lit, gear(g), inv(g)]); craft(g, 'bowdrill'); }
  // #298: a fortnight on each wood; a sweep, hot and cold; a gale over a fierce hearth, left, damped and drowned.
  for (const kind of ['log', 'green_birch', 'green_spruce'] as const) { const g = inside(kind, 600), n = g.s.log.length; sky(g, 'overcast'); for (let h = 0; h < 14 * 24; h++) { fire(g).fuel = 0; feed(g, fire(g), kind, 600); well(g); g.advance(60, 1); } rows.push([kind, r(cabin(g).tar ?? 0), cabin(g).sooty, said(g, n).length]); }
  for (const fuel of [300, 0]) { const g = inside('log', fuel, 60); Object.assign(g.s.inv, { bough: 4, stick: 4 }); act(g, 'sweep'); rows.push([r(cabin(g).tar ?? 0), inv(g)]); }
  for (const then of ['', 'damp', 'choke']) { const g = inside('green_spruce', 600, 88); sky(g, 'blizzard'); fire(g).fierce = g.s.minute + B.FIERCE_MIN; for (let i = 0; i < 16; i++) { g.advance(10, 1); if (then && job(g, then)) act(g, then); } const c = cabin(g); rows.push([c.rumble, c.flue, r(c.wear ?? 0), r(c.tar ?? 0), r(c.stale ?? 0), !!c.scorched, r(fire(g).fuel), you(g)]); }
  // #290: a quiver over a lot of hunts, with luck and without; looking for one; making one.
  for (const big of [1, 0]) for (const rough of [0, 1]) { const g = campOn(5, 12), w = ground(g, Tile.Forest); at(g, w.x, w.y); const sum: Record<string, number> = {}; for (let i = 0; i < 60; i++) { Object.assign(g.s, { seed: 900 + i, luck: {}, carcass: null, strays: [] }); Object.assign(g.s.gear, { arrows: rough ? 0 : 3, rough: rough ? 3 : 0, heads: 0 }); hunt(g, 'bow', { big, small: 0, tracks: true, light: '', noisy: false }); for (const k of ['arrows', 'rough', 'heads']) sum[k] = (sum[k] ?? 0) + g.s.gear[k]; sum.strays = (sum.strays ?? 0) + g.s.strays!.length; } rows.push([big, rough, sum]); }
  { const g = campOn(9, 12); g.s.strays = [{ x: g.tx, y: g.ty, tries: 0 }]; for (let i = 0; i < 3; i++) act(g, 'seek'); Object.assign(g.s.inv, { stick: 6, feather: 6, cordage: 4, pitch: 2, stone: 3, bone: 3 }); g.s.gear.heads = 1; g.s.gear.arrows = 0; for (let i = 0; i < 2; i++) craft(g, 'fletch'); rows.push([gear(g), inv(g)]); }
  // #295, #296: a kill dressed soon and late, in frost and in mild air; skinned, dragged clear, scraped, smoked, and what comes of it.
  for (const kind of ['deer', 'moose'] as const) for (const [day, late, deg] of [[12, 0, 40], [12, 9, 48], [50, 0, -5], [50, 14, -20]]) { const g = campOn(day, 8), w = ground(g, Tile.Forest, 24); at(g, w.x, w.y); downed(g, kind, 'Down.', 'Down.', 'Down.'); air(g, deg); sky(g, 'overcast', deg); g.s.carcass!.at! -= late * 60; rows.push([r(soured(g, g.s.carcass!)), stiff(g, g.s.carcass!)]); for (const id of ['dress', 'skin', 'drag', 'haul']) act(g, id); rows.push([g.s.carcass, g.s.guts, inv(g), gear(g), you(g)]); }
  { const g = campOn(40, 9), put1 = (o: object) => Object.assign(g.s.inv, o); put1({ hide_raw: 8, pelt_raw: 3, stick: 20, cordage: 12, bough: 9, bark: 4 }); for (let d = 0; d < 7; d++) { craft(g, 'flesh'); craft(g, 'cure'); rows.push([g.s.frame && { ...g.s.frame }, inv(g)]); g.s.minute = g.day * 1440 - 5; well(g); g.advance(10, 1); when(g, g.day, 9); } put1({ hide: 9, pelt: 6, cordage: 9, snowshoes: 1, toboggan: 1 }); craft(g, 'rawhide'); craft(g, 'robe'); act(g, 'curtain'); Object.assign(g.s.gear, { shoebroke: 1, sledbroke: 1 }); craft(g, 'relace'); craft(g, 'relash'); rows.push([gear(g), inv(g), cabin(g).curtain]); }
  // #293: going light, taking up the stores, taking up wood, and hauling them on a toboggan; what the walk costs.
  for (const how of ['', 'shoulder', 'shoulder-wood', 'sled']) { const g = campOn(45, 10), w = ground(g, Tile.Forest); Object.assign(g.s.inv, { log: 6, green_spruce: 5, meat_dried: 9000, fish_raw: 3000, water: 3, robe: 1, hide: 4, cordage: 3, stone: 5, ...(how === 'sled' ? { toboggan: 1 } : {}) }); step(g, g.tx, g.ty); if (how) act(g, how === 'sled' ? 'shoulder' : how); step(g, w.x, w.y); rows.push([how, r(burden(g)), r(loaded(g)), r(pace(g)), r(g.walkSpeed()), stores(g).map((q) => ({ ...q }))]); for (let i = 0; i < 40; i++) { step(g, w.x + i % 2, w.y); g.realTick(1, true); } act(g, 'setdown'); rows.push([you(g), g.s.at, burden(g)]); }
  // #292: worn, wet, scorched and mended.
  for (const n of [100, 50, 20, 0]) { const g = campOn(45, 10); Object.assign(g.s.gear, { coat: n, boots: n, mitts: n }); rows.push([n, r(chill(g)), r(leaky(g)), r(clothingWarmth(g, false)), r(g.feelsLike().temp)]); Object.assign(g.s.inv, { hide: 3, pelt: n === 20 ? 3 : 0, cordage: 6, pitch: 2 }); craft(g, 'mendwear'); rows.push(gear(g)); }
  { const g = campOn(8, 10, { bare: true }), w = ground(g, Tile.Rock, 24); for (let i = 0; i < 300; i++) step(g, w.x + i % 2, w.y); rows.push(gear(g)); }
  for (const back of [false, true]) { const g = campOn(40, 11), f = fire(g); at(g, f.x, f.y); g.s.survivor.wetness = 95; f.fierce = g.s.minute + 300; g.advance(3, 1); if (back) act(g, 'back'); g.advance(70, 1); rows.push([gear(g), r(g.s.survivor.wetness)]); }
  // #294: how fast stores freeze and thaw, what it costs to eat them hard, and a little thawed against your ribs.
  for (const [deg, kept] of [[25, ''], [10, ''], [-15, ''], [-15, 'cache']] as const) { const g = campOn(45, 9); air(g, deg); if (kept) put(g, 'cache', g.tx + 3, g.ty); g.s.inv = { meat_raw: 3000, meat_cooked: 2000 }; for (let h = 0; h < 12; h++) { fire(g).fuel = 500; well(g); g.advance(60, 1); rows.push(r(g.s.frost ?? 0)); } }
  for (const near of [true, false]) { const g = campOn(45, 11), w = ground(g, Tile.Forest); air(g, -10); if (!near) at(g, w.x, w.y); g.s.inv = { meat_cooked: 3000, meat_raw: 3000, pemmican: 900 }; g.s.frost = 1; act(g, 'cook'); g.eat('meat_cooked'); rows.push([inv(g), you(g), g.s.minute]); act(g, 'tuck'); g.advance(90, 1); act(g, 'tucked'); rows.push([inv(g), you(g), g.s.toothMin]); }
  return JSON.stringify(rows);
}

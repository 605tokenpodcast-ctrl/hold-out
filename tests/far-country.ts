import type { Action, Game } from '../src/sim/game';
import { Tile } from '../src/sim/world';
import { darkness, goldenWindow, sunTimes } from '../src/sim/climate';
import { CORD_SNARE_COST, RUN_ODDS, SLED_DAY, SNARE_PULL_MIN, YARD_MOOSE, YARD_NEAR, YARD_R } from '../src/sim/balance';
import { runsWorn, runways, thinned } from '../src/sim/trapline';
import { hasToboggan } from '../src/sim/toboggan';
import { timber } from '../src/sim/wood';
import { yardOf, yardOn, type Spot } from '../src/sim/yard';
import { HUNTER } from './marksman';

/** What the skilled player in expert.ts lends to this part of their play. */
interface Lent {
  home: Spot; goTo(x: number, y: number, R?: number): boolean; goHome(): boolean; find(id: string): Action | undefined;
  feed(want: number): void; drinkUp(): void; eatMeal(): void; cordage(n: number): boolean;
  gather(types: string[], id: string, done: () => boolean, max?: number, n?: number): boolean;
  afterHunt(): void; okToWork(): boolean; stock(): number; iceSafe(): boolean; cabined(): boolean;
}
const FAR = 80, SIGHT = 7;
const WAY: Record<string, [number, number]> = { east: [1, 0], southeast: [0.7, 0.7], south: [0, 1], southwest: [-0.7, 0.7], west: [-1, 0], northwest: [-0.7, -0.7], north: [0, -1], northeast: [0.7, -0.7] };

/**
 * Deep winter, step 2, as someone who has found out what it holds plays it: they watch the sky at first light, walk out the way
 * the ravens fly, follow the first trodden trail they see, sleep a night in a snow shelter near the yard and hunt it at dawn;
 * move the snares out to the runways, and on again when the ground goes quiet; and spend the evenings on a toboggan.
 * All they go by is on the screen: the log, tracks and trails close by, and what they have walked past before.
 */
export function farCountry(g: Game, my: Lent) {
  const v = g.s.survivor, { home, goTo, goHome, find } = my;
  const dist = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y), at = () => ({ x: g.s.x, y: g.s.y });
  const land = (x: number, y: number) => g.inBounds(x, y) && g.canWalk(x, y) && ![Tile.Water, Tile.Deep, Tile.Creek].includes(g.tileAt(x, y));
  let way: string | null = null, tried = -9, looked = -1, trips = 0;

  /** The way the log last said the ravens were. */
  const ravens = () => { for (let i = g.s.log.length - 1; i >= 0 && g.s.log[i].minute > g.s.minute - 5 * 1440; i--) { const m = /ravens?\b.* to the (\w+)[,.]/i.exec(g.s.log[i].text); if (m && WAY[m[1]]) return m[1]; } return null; };
  /** At first light, out on open ground, until the ravens are up or it's plain day. */
  const watch = () => {
    looked = g.day;
    const open = [Tile.Sand, Tile.Meadow, Tile.Rock, ...(my.iceSafe() ? [Tile.Water, Tile.Deep] : [])];
    search: for (let r = 0; r <= 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = Math.floor(home.x) + dx, y = Math.floor(home.y) + dy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) === r && g.inBounds(x, y) && g.canWalk(x, y) && open.includes(g.tileAt(x, y)) && goTo(x + 0.5, y + 0.5)) break search;
    }
    const { rise } = sunTimes(g.day);
    for (let n = 0; n < 18 && !g.s.exit && g.hour < rise + 1.2 && !(way = ravens()) && v.core >= 96.8; n++) g.realTick(10, false);
    goHome();
  };
  /** The nearest bit of a trodden trail in sight from here. */
  const trail = (): Spot | null => {
    const yd = yardOf(g); if (!yd) return null;
    let best: Spot | null = null, d = SIGHT;
    for (const k of yd.trod) { const p = { x: k % g.world.w + 0.5, y: Math.floor(k / g.world.w) + 0.5 }, q = dist(p, at()); if (q < d) { d = q; best = p; } }
    return best;
  };
  /** Out the way the ravens fly, a stretch at a time, sweeping a little to either side, till a trail shows; and along it to the yard. */
  const seek = (): boolean => {
    const [wx, wy] = WAY[way!];
    for (const [out, side] of [[18, 0], [25, -6], [25, 6], [32, 9], [32, 0], [32, -9], [39, -12], [39, -3], [39, 6], [39, 14], [46, 14], [46, 4], [46, -6], [46, -16], [53, -10], [53, 0], [53, 10]]) {
      const x = Math.floor(home.x + wx * out - wy * side), y = Math.floor(home.y + wy * out + wx * side);
      if (g.hour > 14 || v.core < 96 || g.s.exit) return false;
      const spot = [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [3, 3], [-3, -3]].map(([dx, dy]) => [x + dx, y + dy]).find(([a, b]) => land(a, b));
      if (!spot || !goTo(spot[0] + 0.5, spot[1] + 0.5, FAR)) continue;
      const t = trail();
      if (t && goTo(t.x, t.y, FAR)) { const yd = yardOf(g)!; return goTo(yd.x + 0.5, yd.y + 0.5, FAR); }
    }
    return false;
  };

  /** The snow shelter out by the yard, if there is one. */
  const hollow = () => { const yd = yardOf(g)!; return g.s.structures.find((s) => s.type === 'quinzhee' && dist(s, yd) < YARD_NEAR); };
  const make = (type: string) => { const b = g.buildOptions().find((o) => o.id === 'build-' + type && !o.disabled); b?.run(); return !!b; };
  /** Work on it: the heap goes up on one trip and is dug out on the next, for it takes hours to settle and there is no waiting them out in the open. */
  const dig = () => { const qz = hollow(); if (!qz || !goTo(qz.x + 0.5, qz.y + 0.5, FAR)) return; for (const id of ['work', 'vent']) g.structureActions(qz).find((a) => a.id === id && !a.disabled)?.run(); };

  /** Out in the warmest of the day to find it, or to heap up a snow shelter within hearing of them but well off the trodden ground. */
  const scout = (heap: boolean) => {
    tried = g.day;
    const yd = yardOf(g)!;
    if (g.s.yard?.found === undefined && !seek()) { goHome(); return; }
    const spots: Spot[] = [];
    for (let y = yd.y - 12; y <= yd.y + 12; y++) for (let x = yd.x - 12; x <= yd.x + 12; x++) {
      const d = dist({ x, y }, yd);
      if (d > YARD_R + 3 && d < YARD_NEAR - 2 && land(x, y) && g.tileAt(x, y) !== Tile.Rock && !yd.trod.has(g.idx(x, y)) && !g.world.objects.some((o) => o.x === x && o.y === y)) spots.push({ x, y });
    }
    spots.sort((a, b) => dist(a, at()) - dist(b, at()));
    if (heap && !hollow() && v.core >= 95 && g.hour < 15 && spots[0] && goTo(spots[0].x + 0.5, spots[0].y + 0.5, FAR)) make('quinzhee');
    goHome();
  };
  /** Out of an afternoon, a night in the snow shelter, and into the yard at first light. */
  const nightOut = () => {
    trips++; tried = g.day;
    const yd = yardOf(g)!, from = g.day;
    dig();
    for (let n = 0; n < 90 && !g.s.exit && !g.s.carcass; n++) {
      const was = g.s.minute, h = g.hour, qz = hollow();
      if (!qz?.built) break;
      if (g.canTreat()) { g.treat(); continue; }
      if (v.hydration < 60 && g.count('water') > 0) g.drink();
      if (v.stomach < 2000 && my.stock() > 0) my.eatMeal();
      const { rise } = sunTimes(g.day), golden = goldenWindow(g.day, h) && darkness(g.day, h) <= 0.8 && g.climate.weather !== 'blizzard'
        && (g.air > -15 || h > rise + 0.9); // the last of the good light is the least cold
      if (g.day > from && golden && v.core >= 95 && v.fatigue < 90 && goTo(yd.x + 0.5, yd.y + 0.5, FAR)) { const a = find('hunt'); if (a) { HUNTER.take(g, a); my.afterHunt(); } if (g.s.carcass) break; }
      else {
        // Shut in out of the cold until it's light. Home when the light is past, unless there is food and water for another go at dusk.
        if (g.day > from && h > rise + 1.5 && h < 21 && (g.day > from + 1 || v.core < 95.5 || v.hydration < 45 || v.stomach < 800)) break;
        goTo(qz.x + 0.5, qz.y + 0.5, FAR);
        if (!qz.vented) dig();
        if (h >= 20 || h < 5) g.sleepAction().run(); else g.realTick(20, false);
      }
      if (g.s.minute === was) g.realTick(20, false);
    }
    if (!g.s.carcass) goHome();
  };

  /** There and back in an afternoon, for the last good light: they know you're about, but it's the least cold of the day and you sleep at home. */
  const dusk = () => {
    tried = g.day;
    const yd = yardOf(g)!;
    if (!goTo(yd.x + 0.5, yd.y + 0.5, FAR)) { goHome(); return; }
    for (let n = 0; n < 12 && !g.s.exit && !goldenWindow(g.day, g.hour) && v.core >= 96; n++) g.realTick(10, false);
    const a = goldenWindow(g.day, g.hour) ? find('hunt') : undefined;
    if (a) { HUNTER.take(g, a); my.afterHunt(); }
    if (!g.s.carcass) goHome();
  };

  /** The snares, out on the runways: a round of them all, and each moved on once its ground has given what it had. */
  const trapping = () => runsWorn(g) && on;
  let on = false, scouted = -1;
  const round = (): boolean => {
    const live = () => g.s.structures.filter((s) => s.type === 'snare' && s.result !== 'lost');
    const r = runways(g.world, g.s.slot);
    const spent = (s: Spot) => !r.on.has(g.idx(s.x, s.y)) || thinned(g, s.x, s.y) * RUN_ODDS < 0.9;
    const due = live().filter((s) => s.built && g.s.minute - s.lastCheck >= 720);
    const lost = g.s.structures.filter((s) => s.type === 'snare' && s.result === 'lost');
    const wire = () => g.s.gear.snarewire + (g.s.gear.cordsnares ?? 0) > 0 && live().length < 6;
    const free = () => r.lines.flatMap((l) => [l[1], l[l.length - 2]]).filter((p) => land(p.x, p.y) && dist(p, home) < 32 && thinned(g, p.x, p.y) === 1 && live().every((s) => dist(s, p) > 4))
      .sort((a, b) => dist(a, home) + dist(a, at()) / 2 - dist(b, home) - dist(b, at()) / 2);
    const look = !g.s.survivor.warned.runway && scouted < 0 ? free()[0] : undefined; // a walk in the woods to see what is about
    // One walk for the lot: it isn't worth the going for one snare.
    if (!look && g.day - scouted < (due.length + Math.min(6 - live().length, g.s.gear.snarewire + (g.s.gear.cordsnares ?? 0)) >= 3 ? 2 : 4)) return false;
    if (!look && !due.length && !(wire() && free().length)) return false;
    const start = g.s.minute;
    scouted = g.day;
    if (look) goTo(look.x + 0.5, look.y + 0.5, FAR);
    const jobs = [...lost, ...due];
    while (jobs.length && my.okToWork() && g.hour < 16.5) {
      jobs.sort((a, b) => dist(a, at()) - dist(b, at()));
      const st = jobs.shift()!;
      if (!goTo(st.x + 0.5, st.y + 0.5, FAR)) continue;
      const run = (id: string) => { const a = g.structureActions(st).find((x) => x.id === id && !x.disabled); a?.run(); return !!a; };
      if (st.result === 'lost') { run('clear'); continue; }
      run('check');
      if (spent(st) && free().length && g.timeLeft() > SNARE_PULL_MIN) run('snareup'); else run('bait');
    }
    for (let n = 0; n < 6 && wire() && my.okToWork() && g.hour < 16; n++) {
      const p = free()[0];
      if (!p || !goTo(p.x + 0.5, p.y + 0.5, FAR)) break;
      const b = g.buildOptions().find((o) => o.id === 'build-snare' && !o.disabled);
      if (!b) break;
      b.run(); find('bait')?.run();
    }
    goHome();
    return g.s.minute > start;
  };

  return {
    /** The snares are out there now, not round camp. */
    trapping,
    /** By day: true if it took any time. */
    day(): boolean {
      if (!runsWorn(g) || !my.okToWork() || g.hour < 8 || g.air < -25 || g.climate.weather === 'blizzard') return false; // not worth your fingers
      on = true;
      return round();
    },
    /** The yard comes before the day's other chores, or there is never a day for it. */
    yard(): boolean {
      const h = g.hour, was = g.s.minute;
      if (!my.okToWork() || g.climate.weather === 'blizzard' || !g.has('bow') || !yardOn(g) || !my.cabined() || g.air < -30 || v.core < 97) return false;
      const y = g.s.yard;
      if ((y?.taken ?? 0) >= YARD_MOOSE || (y?.shy ?? 0) > g.day || my.stock() >= 25000 || g.day - tried < 2) return false;
      if (y?.found === undefined && !way) { const { rise } = sunTimes(g.day); if (looked !== g.day && h >= rise - 1.6 && h < rise + 1) watch(); }
      if ((y?.found === undefined && !way) || g.climate.mark === 'thaw') return g.s.minute > was;
      const qz = hollow(), { set } = sunTimes(g.day), fit = v.stomach > 800 && v.weight > v.startWeight * 0.78;
      if (y?.found === undefined) { if (g.hour >= 8.5 && g.hour < 12) { my.feed(400); scout(fit); } }
      // A night out there wants a full stomach and some flesh on your bones; without them, an afternoon.
      else if (fit && !qz && g.hour >= 9 && g.hour < 11.5) { my.feed(400); scout(true); }
      else if (fit && qz && (qz.built ? g.hour >= 15.5 && g.hour < 18 : g.hour >= 9 && g.hour < 11.5 && g.s.minute >= (qz.settleAt ?? Infinity))) {
        my.eatMeal(); for (let n = 0; n < 2 && g.count('water') < 2; n++) find('boil')?.run(); my.drinkUp();
        my.feed(700); nightOut();
      } else if (g.hour > set - 2.6 && g.hour < set) { my.feed(500); dusk(); }
      return g.s.minute > was;
    },
    /** Of an evening, by the fire at home. */
    evening(): boolean {
      // A noose or two of cord for the runways, once the wire is gone.
      const noose = g.craftOptions().find((a) => a.id === 'cordsnare');
      if (noose && g.s.gear.snarewire <= 0 && (g.s.gear.cordsnares ?? 0) < 4 && g.s.structures.filter((s) => s.type === 'snare' && s.result !== 'lost').length + (g.s.gear.cordsnares ?? 0) < 6) {
        const was = g.s.minute;
        if (!noose.disabled) noose.run(); else if (g.hour < 19) my.cordage(CORD_SNARE_COST);
        if (g.s.minute > was) return true;
      }
      if (hasToboggan(g) || g.season < SLED_DAY - 1 || !(g.has('axe') || g.has('hatchet') || g.has('saw'))) return false;
      const a = g.actionsHere().find((x) => x.id === 'toboggan');
      if (a && !a.disabled && timber(g) >= 8) { a.run(); return true; }
      if (a?.disabled?.startsWith('Needs') && g.hour < 19) {
        const was = g.s.minute;
        if (g.count('bark') < 2) my.gather(['birch'], 'bark', () => g.count('bark') >= 2, 45, 2);
        else if (g.count('stick') < 6) my.gather(['deadfall'], 'deadfall', () => g.count('stick') >= 6, 45, 2);
        else my.cordage(4);
        return g.s.minute > was;
      }
      return false;
    },
  };
}

import { HUNTER } from './marksman';
import { Game, newGame, Action } from '../src/sim/game';
import type { Structure, Twist } from '../src/sim/state';
import { WorldObject } from '../src/sim/world';
import { iceState } from '../src/sim/climate';
import { remedyWait } from '../src/sim/medical';
import { siteProfile } from '../src/sim/camp';
import { timber } from '../src/sim/wood';

/** A simple, sensible bot player used to sanity-check balance. */
/**
 * How the bot gets its food and spends its time. Every bot sets a gill net if it brought one,
 * and builds a smoking rack and a raised cache. The fisher and the trapper, whose food comes in
 * while they work, also put up a log cabin; the hunter (out at dawn and dusk, fishing between)
 * and the comfort player (nothing strenuous) make do with the A-frame.
 */
export type Strategy = 'fisher' | 'trapper' | 'hunter' | 'comfort';
const CABIN: Record<Strategy, boolean> = { fisher: true, trapper: true, hunter: false, comfort: false };
export const STRATEGY_KITS: Record<Strategy, string[]> = {
  fisher: ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'],
  trapper: ['axe', 'saw', 'knife', 'pot', 'line', 'snare', 'tarp', 'paracord', 'salt', 'trailmix'],
  hunter: ['axe', 'saw', 'knife', 'pot', 'line', 'bow', 'tarp', 'paracord', 'salt', 'trailmix'],
  comfort: ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'bag', 'cards', 'pemmican'],
};

/** Walks the game's player one tile at a time, the way a player would, so the run replays (issue #17). */
export function walker(g: Game) {
  /** Shortest walk over walkable tiles (8 directions), or null. */
  const path = (fx: number, fy: number, tx: number, ty: number): [number, number][] | null => {
    if (fx === tx && fy === ty) return [];
    const R = 40, W = 2 * R + 1, key = (x: number, y: number) => (y - fy + R) * W + (x - fx + R);
    const prev = new Map<number, number>([[key(fx, fy), -1]]);
    const q: [number, number][] = [[fx, fy]];
    for (let h = 0; h < q.length; h++) {
      const [x, y] = q[h];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const nx = x + dx, ny = y + dy, k = key(nx, ny);
        // A sensible player keeps off thin ice unless that's where they're going.
        const thin = iceState(g.season) === 'thin' && g.tileAt(nx, ny) <= 1 && !(nx === tx && ny === ty);
        if (Math.abs(nx - fx) > R || Math.abs(ny - fy) > R || prev.has(k) || !g.canWalk(nx, ny) || thin) continue;
        prev.set(k, key(x, y));
        if (nx === tx && ny === ty) {
          const out: [number, number][] = [];
          for (let c = k; c !== key(fx, fy); c = prev.get(c)!) out.unshift([c % W + fx - R, Math.floor(c / W) + fy - R]);
          return out;
        }
        q.push([nx, ny]);
      }
    }
    return null;
  };
  let walkAcc = 0;
  return (x: number, y: number) => {
    const steps = path(g.tx, g.ty, Math.floor(x), Math.floor(y));
    if (!steps) return false;
    for (const [sx, sy] of steps) {
      if (g.s.exit) return false;
      const d = Math.hypot(sx + 0.5 - g.s.x, sy + 0.5 - g.s.y);
      g.s.x = sx + 0.5; g.s.y = sy + 0.5;
      g.enterTile(sx, sy);
      walkAcc += d * 0.4; // walking time
      if (walkAcc >= 1) { const n = Math.floor(walkAcc); walkAcc -= n; g.realTick(n, true); }
    }
    g.s.x = x; g.s.y = y;
    return true;
  };
}

/** `mode`: 'wild' plays it as a run in a #117 wild challenge (code 'w-' + seed); `twist` in a challenge with that twist. */
export function playBot(seed: string, slot: number, kit: string[], maxDays = 90, strategy: Strategy = 'fisher', startDelay = 0, mode?: 'wild', twist?: Twist) {
  const st = newGame(seed, slot, kit, 'You', mode, twist);
  if (mode || twist) st.challenge = 'w-' + seed;
  const g = new Game(st);
  const drop = { x: g.s.x, y: g.s.y };
  const home = { x: g.s.x, y: g.s.y };
  // Camp on the shore, on a land tile right beside the water. (Only looking: nothing is recorded.)
  outer: for (let r = 0; r <= 3; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        g.s.x = home.x + dx; g.s.y = home.y + dy;
        if (g.tileAt(g.tx, g.ty) > 1 && g.tileAt(g.tx, g.ty) !== 7 && g.waterNear()) { home.x = g.s.x; home.y = g.s.y; break outer; }
      }
  g.s.x = drop.x; g.s.y = drop.y;
  const goTo = walker(g);
  if (startDelay > 0) g.realTick(startDelay, false); // a slightly different start reshuffles the luck
  goTo(home.x, home.y);
  const goHome = () => goTo(home.x, home.y);
  const find = (id: string): Action | undefined => g.actionsHere().find((a) => a.id === id && !a.disabled);
  const nearest = (types: string[], max = 25): WorldObject | undefined => {
    let best: WorldObject | undefined, bd = max;
    for (const o of g.world.objects) {
      if (!types.includes(o.type) || g.amountOf(o) <= 0 || unreachable.has(o)) continue;
      const d = Math.hypot(o.x + 0.5 - home.x, o.y + 0.5 - home.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  };
  const unreachable = new Set<WorldObject>();
  const harvest = (types: string[], id: string) => {
    const o = nearest(types) ?? nearest(types, 45); // thin woods (#41): walk further for it
    if (!o) return false;
    if (!goTo(o.x + 0.5, o.y + 1.2)) { unreachable.add(o); return false; }
    const a = find(id);
    if (a) a.run();
    goHome();
    return !!a;
  };
  /** Builds at home (the fire, the gill net) or on a free land tile around it: shelters close enough to sleep in, the rest a ring further out. */
  const RING1 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  const RING2 = [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [-1, 2], [1, -2], [-1, -2]];
  const build = (type: string, here = type === 'campfire') => {
    goHome();
    if (!here) {
      const shelter = ['leanto', 'debris', 'aframe', 'cabin'].includes(type);
      // #42: a sheltered, dry spot with no dead snag over it, if there's one close to the fire.
      const score = ([dx, dy]: number[]) => { const p = siteProfile(g, Math.floor(home.x + dx), Math.floor(home.y + dy)); return p.exposure + p.damp + (p.snag ? 2 : 0); };
      const ring = shelter ? [...RING1].sort((a, b) => score(a) - score(b)).concat(RING2.slice(0, 4)) : [...RING2, ...RING1];
      for (const [dx, dy] of ring) {
        const x = Math.floor(home.x + dx), y = Math.floor(home.y + dy);
        if (g.tileAt(x, y) <= 1 || g.tileAt(x, y) === 7 || g.s.structures.some((st) => st.x === x && st.y === y) || !goTo(x + 0.5, y + 0.5)) continue;
        // The spot has to suit this build too (not too close to another shelter, and so on).
        const a = g.buildOptions().find((b) => b.id === 'build-' + type);
        if (a && !a.disabled) { a.run(); return true; }
      }
      return false;
    }
    const a = g.buildOptions().find((b) => b.id === 'build-' + type);
    if (a && !a.disabled) { a.run(); return true; }
    return false;
  };
  const craft = (id: string) => { const a = g.craftOptions().find((x) => x.id === id && !x.disabled); if (a) a.run(); return !!a; };
  /** Cordage from the paracord (any time) or rope (once a day), then twisted from birch bark. */
  const cordage = (n: number) => {
    for (let k = 0; k < 10 && g.count('cordage') < n && craft('paracord'); k++);
    for (let k = 0; k < 20 && g.count('cordage') < n && !g.s.exit; k++) {
      if (g.count('bark') < 3) { if (!harvest(['birch'], 'bark')) return false; continue; }
      if (!craft('cordage')) return false;
    }
    return g.count('cordage') >= n;
  };
  const gatherMoss = () => {
    let best: [number, number] | null = null, bd = 99;
    for (let y = Math.floor(home.y) - 12; y < home.y + 12; y++) for (let x = Math.floor(home.x) - 12; x < home.x + 12; x++) {
      if (g.tileAt(x, y) === 4 && Math.hypot(x - home.x, y - home.y) < bd) { bd = Math.hypot(x - home.x, y - home.y); best = [x, y]; }
    }
    if (best) { goTo(best[0] + 0.5, best[1] + 0.5); find('moss')?.run(); goHome(); }
    return !!best;
  };
  /** A log on: a dry one if there's any, and otherwise whatever's on the pile. */
  const addLog = () => find('fuel-log') ?? find('fuel-gbirch') ?? find('fuel-gspruce') ?? find('fuel-stick');
  const fresh = () => ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked'].reduce((a, k) => a + g.count(k), 0);
  const built = (type: string) => g.s.structures.find((st) => st.type === type && st.built);
  /** A tile of the given kind, at least minDist from home, nearest first. */
  const nearestTile = (ok: (t: number) => boolean, minDist: number): [number, number] | null => {
    let best: [number, number] | null = null, bd = 99;
    for (let y = Math.floor(home.y) - 14; y < home.y + 14; y++) for (let x = Math.floor(home.x) - 14; x < home.x + 14; x++) {
      const d = Math.hypot(x - home.x, y - home.y);
      if (d >= minDist && d < bd && ok(g.tileAt(x, y)) && !g.s.structures.some((st) => st.x === x && st.y === y)) { bd = d; best = [x, y]; }
    }
    return best;
  };
  /** Works a session on a build, standing on it. */
  /** One spot of woods, meadow or bog in each 4x4 patch near home, nearest first. */
  const huntPatches = (): [number, number][] => {
    const best = new Map<number, { p: [number, number]; d: number }>();
    for (let y = Math.floor(home.y) - 14; y < home.y + 14; y++) for (let x = Math.floor(home.x) - 14; x < home.x + 14; x++) {
      const t = g.tileAt(x, y), d = Math.hypot(x - home.x, y - home.y);
      if ((t !== 4 && t !== 3 && t !== 6) || d < 4 || !g.canWalk(x, y)) continue; // forest, meadow, bog
      const c = g.chunkOf(x, y), b = best.get(c);
      if (!b || d < b.d) best.set(c, { p: [x, y], d });
    }
    return [...best.values()].sort((a, b) => a.d - b.d).map((v) => v.p);
  };
  const work = (st: Structure) => {
    goTo(st.x + 0.5, st.y + 0.5);
    const a = g.structureActions(st).find((x) => x.id === 'work' && !x.disabled);
    a?.run();
    goHome();
    return !!a;
  };
  const fire = () => g.s.structures.find((s) => s.type === 'campfire');

  const noRoom = new Set<string>();
  let netTried = -1, tipTried = -1;
  const moraleByDay: number[][] = [];
  let lastMinute = -1;
  let lastLogDay = 0;
  while (!g.s.exit && g.day <= maxDays) {
    if (g.s.minute === lastMinute) g.realTick(30, false);
    lastMinute = g.s.minute;
    if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.BOTLOG && g.day !== lastLogDay) { lastLogDay = g.day; const v = g.s.survivor; console.log(`d${g.day} morale ${v.morale.toFixed(0)} core ${v.core.toFixed(1)} stomach ${Math.round(v.stomach)} hyd ${v.hydration.toFixed(0)} fat ${v.fatigue.toFixed(0)} ill ${v.illnessMin}`); }
    const h = g.hour;
    const v = g.s.survivor;
    (moraleByDay[g.day] ??= []).push(v.morale);
    // Something worth a photo.
    const ph = find('photo');
    if (ph) ph.run();
    // Hot leather, or a chimney afire or about to be: even a careless player sees to that.
    for (const id of ['choke', 'damp', 'back']) find(id)?.run();
    // Fire upkeep.
    if (!fire()) {
      while (g.count('stick') < 5 && !g.s.exit) if (!harvest(['deadfall'], 'deadfall') && !nearest(['deadfall'])) break;
      while (g.count('bark') < 1 && !g.s.exit) if (!harvest(['birch'], 'bark') && !nearest(['birch'])) break;
      build('campfire');
      continue;
    }
    const f = fire()!;
    goHome();
    // The sparks didn't take: try again.
    if (!f.built) { work(f); continue; }
    if (f.fuel <= 0) { if (g.count('stick') < 2) harvest(['deadfall'], 'deadfall'); if (g.count('bark') < 1) harvest(['birch'], 'bark'); find('relight')?.run(); }
    // Parched (the night is long in deep winter): drink before anything, even sleep.
    for (let n = 0; n < 3 && g.s.survivor.hydration < 30 && !g.s.exit; n++) { if (g.count('water') > 0) g.drink(); else { const b = find('boil') ?? find('drink-raw'); if (b) b.run(); else break; } }
    // Chilled: warm up by the fire before anything else (a player watches the body-heat bar).
    if (v.core < (g.day >= 30 ? 96.8 : 95.5) && f.fuel > 0) {
      if (f.fuel < 120) addLog()?.run();
      g.realTick(30, false);
      continue;
    }
    // Night: stoke and sleep.
    if (h >= 20 || h < 6) {
      for (let n = 0; n < 8 && f.fuel < 600 && timber(g) > 0 && !g.s.exit; n++) { const a = addLog(); if (!a) break; a.run(); }
      g.sleepAction().run();
      continue;
    }
    // Comfort: evenings by the fire, nothing strenuous.
    if (strategy === 'comfort' && h >= 17 && f.fuel > 60) { goHome(); g.realTick(60, false); continue; }
    // Smoke surplus fresh food on the rack, and whatever is left at dusk, so it keeps and doesn't draw the bear.
    if (built('rack') && (fresh() >= 3000 || (h >= 17 && fresh() >= 1000)) && find('smoke')) { find('smoke')!.run(); continue; }
    // Eat and drink.
    if (v.stomach < (strategy === 'comfort' ? 2000 : 1500)) {
      find('cook')?.run();
      for (let n = 0; n < 4 && g.s.survivor.stomach < 2200; n++)
        for (const k of ['fish_cooked', 'meat_cooked', 'fish_dried', 'meat_dried', 'fat', 'bannock', 'berries', 'roots', 'trailmix', 'pemmican', 'bars']) if (g.count(k) > 0) { g.eat(k); break; }
    }
    for (let n = 0; n < 4 && g.s.survivor.hydration < 75; n++) { if (g.count('water') > 0) g.drink(); else { const b = find('boil'); if (b) b.run(); else { const w = find('drink-raw'); if (w) w.run(); else break; } } }
    // Vitamin C (#39): spruce-needle tea (or chewed tips without a pot) once the berries are gone.
    const vitTea = g.has('pot') ? 'tea-c' : 'chew';
    if ((v.vitC ?? 100) < 80 && h >= 7 && h < 18 && !remedyWait(g, vitTea)) {
      if (vitTea === 'chew') harvest(['spruce'], 'chew');
      else {
        if (g.count('bough') < 2) harvest(['spruce'], 'boughs');
        if (g.count('water') < 1) find('boil')?.run();
        find('tea-c')?.run();
      }
    }
    if (v.cut >= 0 || v.illnessMin > 0) g.treat();
    // Out of first aid: field medicine.
    if (v.cut >= 0 && g.count('firstaid') < 1) {
      if (g.count('water') < 1) find('boil')?.run();
      g.craftOptions().find((a) => a.id === 'wash' && !a.disabled)?.run();
      if (g.s.survivor.cut >= 0 && !remedyWait(g, 'pitch')) {
        if (g.count('pitch') < 1) harvest(['spruce'], 'pitch');
        g.craftOptions().find((a) => a.id === 'pitch-dress' && !a.disabled)?.run();
      }
    }
    // The rod is about gone: a bow drill, or there's no fire at all (#297).
    if (g.craftOptions().some((a) => a.id === 'bowdrill') && g.count('stick') >= 3 && cordage(1) && craft('bowdrill')) continue;
    // #46: once the steel hooks run low, carve bone ones from the catch (keep a few spare).
    if (g.has('line') && g.s.gear.hooks + (g.s.gear.bonehooks ?? 0) < 3 && g.count('bone') >= 1 && craft('bonehook')) continue;
    // Shelter progression.
    const shelters = g.s.structures.filter((s) => ['debris', 'aframe', 'cabin', 'leanto'].includes(s.type));
    const unfinished = g.s.structures.find((s) => !s.built && s.type !== 'campfire');
    // A cabin is long work: only on good days, with food in hand (see below).
    if (unfinished && unfinished.type !== 'cabin') { if (work(unfinished)) continue; }
    // Keep the snow off the big shelters and the chinking tight.
    const best = built('cabin') ? 'cabin' : 'aframe'; // once there's a cabin, the A-frame can go
    const worn = g.s.structures.find((st) => st.built && st.type === best && (st.wear ?? 0) >= 25);
    if (worn && h >= 8 && h < 17) {
      if (g.count('moss') < 3) { if (gatherMoss()) continue; }
      else { goTo(worn.x + 0.5, worn.y + 0.5); const a = g.structureActions(worn).find((x) => x.id === 'upkeep' && !x.disabled); a?.run(); goHome(); if (a) continue; }
    }
    if (!shelters.some((s) => s.type === 'leanto') && g.has('tarp') && !g.s.structures.some((s) => s.tarped)) { if (g.count('stick') < 6) harvest(['deadfall'], 'deadfall'); build('leanto'); continue; }
    // Set the gill net from the shore at home.
    if (g.has('net') && g.s.gear.nets > 0 && !g.s.structures.some((st) => st.type === 'gillnet') && !g.lakeFrozen()) {
      if (build('gillnet', true)) continue;
    }
    if (!shelters.some((s) => s.type === 'aframe' || s.type === 'cabin')) {
      // Leave lean-to spot: build next to it.
      if (timber(g) < 14) { harvest(['spruce', 'birch'], 'fell'); continue; }
      if (g.count('bough') < 25) { harvest(['spruce'], 'boughs'); continue; }
      if (g.count('moss') < 15) { gatherMoss(); continue; }
      build('aframe'); continue;
    }
    // #42: a dead snag over a shelter comes down first.
    if (g.has('axe') || g.has('saw')) {
      const sn = g.s.structures.filter((st) => st.built && ['leanto', 'debris', 'aframe', 'cabin'].includes(st.type)).map((st) => siteProfile(g, st.x, st.y).snag).find((o) => o);
      if (sn && goTo(sn.x + 0.5, sn.y + 1.2)) { find('snag')?.run(); goHome(); continue; }
    }
    // The place reeks of tar: only now do they think of the chimney.
    const sooty = g.s.structures.find((st) => st.built && (st.sooty ?? 0) >= 3);
    if (sooty) {
      if (g.count('bough') < 2) harvest(['spruce'], 'boughs');
      if (g.count('stick') < 1) harvest(['deadfall'], 'deadfall');
      goTo(sooty.x + 0.5, sooty.y + 0.5); const a = g.structureActions(sooty).find((x) => x.id === 'sweep' && !x.disabled); a?.run(); goHome(); if (a) continue;
    }
    // Move the tarp up onto the A-frame roof.
    const af = built('aframe');
    if (af && g.has('tarp') && g.s.gear.tarp > 0 && !af.tarped) {
      goTo(af.x + 0.5, af.y + 0.5); const a = g.structureActions(af).find((x) => x.id === 'tarproof'); a?.run(); goHome(); if (a) continue;
    }
    // Wood stock.
    if (timber(g) < 10) { harvest(['spruce', 'birch'], 'fell'); continue; }
    // A smoking rack by the fire, then a raised cache for the food.
    if (!g.s.structures.some((st) => st.type === 'rack') && !noRoom.has('rack')) {
      if (g.count('stick') < 10) { if (harvest(['deadfall'], 'deadfall')) continue; }
      if (cordage(2) && g.count('stick') >= 10 && build('rack')) continue;
      noRoom.add('rack');
    }
    if (!g.s.structures.some((st) => st.type === 'cache') && !noRoom.has('cache')) {
      if (timber(g) < 10 + 8) { if (harvest(['spruce', 'birch'], 'fell')) continue; }
      else if (cordage(3) && build('cache')) continue;
      noRoom.add('cache');
    }
    // Food: a carcass to pack out first.
    const cc = g.s.carcass;
    if (cc && (cc.whole || cc.kcal > 0)) {
      goTo(cc.x + 0.5, cc.y + 0.5); (find('dress') ?? find('haul'))?.run(); goHome();
      if (g.count('meat_raw') > 0) { find('smoke')?.run(); find('salt')?.run(); find('cook')?.run(); }
      continue;
    }
    // Trapper: keep snares set in the woods and check them each day.
    if (strategy === 'trapper') {
      const snares = g.s.structures.filter((st) => st.type === 'snare' && st.result !== 'lost');
      if (snares.length < 5 && g.s.gear.snarewire > 0) {
        const spot = nearestTile((t) => t === 4, 3 + snares.length);
        if (spot) { goTo(spot[0] + 0.5, spot[1] + 0.5); const a = g.buildOptions().find((b) => b.id === 'build-snare' && !b.disabled); if (a) { a.run(); goHome(); continue; } }
      }
      const due = snares.find((st) => st.built && g.s.minute - st.lastCheck > 720);
      if (due && h >= 7 && h < 17) {
        goTo(due.x + 0.5, due.y + 0.5);
        find('check')?.run();
        find('bait')?.run();
        goHome();
        continue;
      }
    }
    // Hunter: dawn and dusk in the woods, where fresh tracks were seen. With none seen lately,
    // scout a few nearby patches of woods first (you notice tracks when you walk into them).
    if (strategy === 'hunter' && v.core >= 97.5 && ((h >= 6 && h < 9) || (h >= 16 && h < 18))) {
      let spot: [number, number] | null = null;
      const fresh = () => (g.s.tracks && g.s.tracks.day >= g.day - 1 ? g.s.tracks.chunk : null);
      {
        const patches = huntPatches();
        if (fresh() === null) for (const p of patches.slice(0, 6)) { if (!goTo(p[0] + 0.5, p[1] + 0.5) || g.s.exit) continue; if (fresh() !== null) break; }
        const c = fresh();
        if (c !== null) spot = patches.find((p) => g.chunkOf(p[0], p[1]) === c) ?? [g.tx, g.ty];
      }
      spot ??= nearestTile((t) => t === 4, 6);
      // Scouting takes time: only start the hunt if it's still the right hour and you're still warm.
      const still = () => g.s.survivor.core >= 96.5 && (g.hour < 9.5 || (g.hour >= 16 && g.hour < 18.5));
      if (spot && still()) { goTo(spot[0] + 0.5, spot[1] + 0.5); const a = still() ? find('hunt') : undefined; if (a) HUNTER.take(g, a); goHome(); if (a) continue; }
    }
    // Check the gill net once a day, and mend it when it fouls.
    const net = built('gillnet');
    // Under solid ice (#37): chop a hole right above the net, then work it through that.
    if (net && g.netFrozen(net) && iceState(g.season) === 'solid' && (g.has('axe') || g.has('hatchet')) && h >= 8 && h < 16 && netTried !== g.day) {
      netTried = g.day;
      if (goTo(net.x + 0.5, net.y + 0.5)) (find('icehole') ?? find('rechip'))?.run();
      goHome();
      if (!g.netFrozen(net)) continue;
    }
    if (net && !g.netFrozen(net) && h >= 7 && h < 17 && g.s.minute - net.lastCheck >= 720) {
      goHome();
      const c = find('check');
      if (c) {
        c.run();
        if (g.actionsHere().some((a) => a.id === 'mend')) { cordage(1); find('mend')?.run(); }
        continue;
      }
    }
    // A log cabin for the deep cold: from day 4, the middle of each day goes into it while the body holds up.
    const cabin = g.s.structures.find((st) => st.type === 'cabin');
    const fit = v.startWeight - v.weight < 18 || (cabin && cabin.progress >= 1200); // finish (or repair) one that's well along
    if (CABIN[strategy] && h >= 8 && h < 16 && fit && (cabin ? !cabin.built : g.day >= 4 && g.day <= 20 && (g.has('axe') || g.has('saw')) && !noRoom.has('cabin'))) {
      if (cabin) { if (work(cabin)) continue; }
      else if (timber(g) < 10 + 40) { if (harvest(['spruce', 'birch'], 'fell')) continue; }
      else if (g.count('moss') < 30) { if (gatherMoss()) continue; }
      else if (g.count('stone') < 12) { if (harvest(['rocks'], 'stones')) continue; }
      else { if (build('cabin')) continue; noRoom.add('cabin'); }
    }
    // Deep winter (#37): keep up to three tip-ups on their own holes beside camp, and check them between other jobs.
    if (iceState(g.season) === 'solid' && (g.has('axe') || g.has('hatchet')) && g.has('line') && v.core >= 96.5) {
      const tips = g.s.structures.filter((st) => st.type === 'tipup');
      const due = tips.find((st) => g.tipupFlag(st) || g.s.minute - st.lastCheck > 300);
      if (due && goTo(due.x + 0.5, due.y + 0.5)) {
        const a = g.structureActions(due).find((x) => x.id === 'tipup' && !x.disabled);
        a?.run(); goHome();
        if (a) continue;
      }
      if (tips.length < 3 && g.s.gear.hooks + (g.s.gear.bonehooks ?? 0) > 0 && g.count('stick') >= 2 && tipTried !== g.day && h >= 8 && h < 16) {
        tipTried = g.day;
        let placed = false;
        for (const [dx, dy] of [...RING1, ...RING2]) {
          const x = Math.floor(home.x + dx), y = Math.floor(home.y + dy);
          if (g.tileAt(x, y) > 1 || !g.canWalk(x, y) || tips.some((t) => t.x === x && t.y === y)) continue;
          if (!goTo(x + 0.5, y + 0.5)) continue;
          const tb = () => g.buildOptions().find((b) => b.id === 'build-tipup' && !b.disabled);
          if (!tb()) find('icehole')?.run();
          const b = tb();
          if (b) { b.run(); placed = true; break; }
        }
        goHome();
        if (placed) continue;
      }
    }
    // Food: fish.
    // Without an axe or hatchet there's no getting through the ice: stay off it.
    const iceTool = g.has('axe') || g.has('hatchet');
    if (find('fish') || (g.lakeFrozen() && !g.iceHoleNear() && iceTool)) {
      if (g.lakeFrozen() && !g.iceHoleNear() && find('shorehole')) {
        // Thin ice: chop a hole from the bank (dry off by the fire if the shelf gives way).
        find('shorehole')!.run();
        continue;
      }
      if (g.lakeFrozen() && !g.iceHoleNear()) {
        // Step onto the ice beside home and chop a hole.
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2], [-2, 0], [0, -2]]) {
          if (g.canWalk(Math.floor(home.x + dx), Math.floor(home.y + dy)) && g.tileAt(Math.floor(home.x + dx), Math.floor(home.y + dy)) <= 1) {
            goTo(home.x + dx, home.y + dy); (find('icehole') ?? find('rechip'))?.run(); break;
          }
        }
        goHome();
        if (!g.iceHoleNear()) { g.realTick(60, false); }
        continue;
      }
      // Winter: keep a tip-up on the hole and check it between rod sessions.
      if (g.lakeFrozen() && g.iceHoleNear()) {
        const tb = g.buildOptions().find((b) => b.id === 'build-tipup' && !b.disabled);
        if (tb && g.count('stick') >= 2) { tb.run(); continue; }
        const tp = find('tipup');
        if (tp && (tp.label.includes('flag is up') || g.s.structures.some((st) => st.type === 'tipup' && g.s.minute - st.lastCheck > 300))) { tp.run(); continue; }
      }
      // Two hours out on the ice is cold work: only start warm.
      if (!g.lakeFrozen() || v.core >= 97) { find('fish')?.run(); continue; }
    }
    g.realTick(60, false);
  }
  const avg = (from: number, to: number) => { const xs = moraleByDay.slice(from, to + 1).flat(); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN; };
  return { game: g, strategy, food: { fish: g.s.stats.fishCaught, game: g.s.stats.gameCaught, kcal: g.s.stats.kcalGathered }, morale14to21: avg(14, 21), shelters: g.s.structures.filter(s=>s.built).map(s=>s.type).join('/'), days: g.survivedMinutes() / 1440, exit: g.s.exit?.reason ?? 'still in', fish: g.s.stats.fishCaught, lost: g.s.survivor.startWeight - g.s.survivor.weight };
}


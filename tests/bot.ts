import { Game, newGame, Action } from '../src/sim/game';
import { WorldObject } from '../src/sim/world';
import { iceState } from '../src/sim/climate';
import { remedyWait } from '../src/sim/medical';

/** A simple, sensible bot player used to sanity-check balance. */
/** How the bot gets its food and spends its time. */
export type Strategy = 'fisher' | 'trapper' | 'hunter' | 'comfort';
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
        const thin = iceState(g.day) === 'thin' && g.tileAt(nx, ny) <= 1 && !(nx === tx && ny === ty);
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

export function playBot(seed: string, slot: number, kit: string[], maxDays = 60, strategy: Strategy = 'fisher', startDelay = 0) {
  const g = new Game(newGame(seed, slot, kit));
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
    const o = nearest(types);
    if (!o) return false;
    if (!goTo(o.x + 0.5, o.y + 1.2)) { unreachable.add(o); return false; }
    const a = find(id);
    if (a) a.run();
    goHome();
    return !!a;
  };
  const build = (type: string) => {
    goHome();
    if (type !== 'campfire') {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const x = Math.floor(home.x + dx), y = Math.floor(home.y + dy);
        if (g.tileAt(x, y) > 1 && g.tileAt(x, y) !== 7 && !g.s.structures.some((st) => st.x === x && st.y === y)) { goTo(x + 0.5, y + 0.5); break; }
      }
    }
    const a = g.buildOptions().find((b) => b.id === 'build-' + type);
    if (a && !a.disabled) { a.run(); return true; }
    return false;
  };
  /** A tile of the given kind, at least minDist from home, nearest first. */
  const nearestTile = (ok: (t: number) => boolean, minDist: number): [number, number] | null => {
    let best: [number, number] | null = null, bd = 99;
    for (let y = Math.floor(home.y) - 14; y < home.y + 14; y++) for (let x = Math.floor(home.x) - 14; x < home.x + 14; x++) {
      const d = Math.hypot(x - home.x, y - home.y);
      if (d >= minDist && d < bd && ok(g.tileAt(x, y)) && !g.s.structures.some((st) => st.x === x && st.y === y)) { bd = d; best = [x, y]; }
    }
    return best;
  };
  const work = () => { goHome(); const a = g.actionsHere().find((x) => x.id === 'work'); if (a) { a.run(); return true; } return false; };
  const fire = () => g.s.structures.find((s) => s.type === 'campfire');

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
    // Fire upkeep.
    if (!fire()) {
      while (g.count('stick') < 5 && !g.s.exit) if (!harvest(['deadfall'], 'deadfall') && !nearest(['deadfall'])) break;
      while (g.count('bark') < 1 && !g.s.exit) if (!harvest(['birch'], 'bark') && !nearest(['birch'])) break;
      build('campfire');
      continue;
    }
    const f = fire()!;
    goHome();
    if (f.fuel <= 0) { if (g.count('stick') < 2) harvest(['deadfall'], 'deadfall'); if (g.count('bark') < 1) harvest(['birch'], 'bark'); find('relight')?.run(); }
    // Night: stoke and sleep.
    if (h >= 20 || h < 6) {
      for (let n = 0; n < 8 && f.fuel < 600 && g.count('log') > 0 && !g.s.exit; n++) { const a = find('fuel-log'); if (!a) break; a.run(); }
      g.sleepAction().run();
      continue;
    }
    // Comfort: evenings by the fire, nothing strenuous.
    if (strategy === 'comfort' && h >= 17 && f.fuel > 60) { goHome(); g.realTick(60, false); continue; }
    // Eat and drink.
    if (v.stomach < (strategy === 'comfort' ? 2000 : 1500)) {
      find('cook')?.run();
      for (let n = 0; n < 4 && g.s.survivor.stomach < 2200; n++)
        for (const k of ['fish_cooked', 'meat_cooked', 'fish_dried', 'meat_dried', 'bannock', 'berries', 'roots', 'trailmix', 'pemmican', 'bars']) if (g.count(k) > 0) { g.eat(k); break; }
    }
    for (let n = 0; n < 4 && g.s.survivor.hydration < 75; n++) { if (g.count('water') > 0) g.drink(); else { const b = find('boil'); if (b) b.run(); else { const w = find('drink-raw'); if (w) w.run(); else break; } } }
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
    // Shelter progression.
    const shelters = g.s.structures.filter((s) => ['debris', 'aframe', 'cabin', 'leanto'].includes(s.type));
    const unfinished = g.s.structures.find((s) => !s.built && s.type !== 'campfire');
    if (unfinished && g.canAfford({})) { if (work()) continue; }
    if (!shelters.some((s) => s.type === 'leanto') && g.has('tarp')) { if (g.count('stick') < 6) harvest(['deadfall'], 'deadfall'); build('leanto'); continue; }
    if (!shelters.some((s) => s.type === 'aframe' || s.type === 'cabin')) {
      // Leave lean-to spot: build next to it.
      if (g.count('log') < 14) { harvest(['spruce', 'birch'], 'fell'); continue; }
      if (g.count('bough') < 25) { harvest(['spruce'], 'boughs'); continue; }
      if (g.count('moss') < 15) {
        let best: [number, number] | null = null, bd = 99;
        for (let y = Math.floor(home.y) - 12; y < home.y + 12; y++) for (let x = Math.floor(home.x) - 12; x < home.x + 12; x++) {
          if (g.tileAt(x, y) === 4 && Math.hypot(x - home.x, y - home.y) < bd) { bd = Math.hypot(x - home.x, y - home.y); best = [x, y]; }
        }
        if (best) { goTo(best[0] + 0.5, best[1] + 0.5); find('moss')?.run(); goHome(); }
        continue;
      }
      build('aframe'); continue;
    }
    // Wood stock.
    if (g.count('log') < 10) { harvest(['spruce', 'birch'], 'fell'); continue; }
    // Food: a carcass to pack out first.
    const cc = g.s.carcass;
    if (cc) {
      goTo(cc.x + 0.5, cc.y + 0.5); find('haul')?.run(); goHome();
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
    // Hunter: dawn and dusk in the woods.
    if (strategy === 'hunter' && ((h >= 6 && h < 9) || (h >= 16 && h < 19))) {
      const spot = nearestTile((t) => t === 4, 6);
      if (spot) { goTo(spot[0] + 0.5, spot[1] + 0.5); const a = find('hunt'); if (a) a.run(); goHome(); if (a) continue; }
    }
    // Food: fish.
    const water = g.waterNear();
    if (find('fish') || (g.lakeFrozen() && !g.iceHoleNear())) {
      if (g.lakeFrozen() && !g.iceHoleNear() && find('shorehole')) {
        // Thin ice: chop a hole from the bank (dry off by the fire if the shelf gives way).
        find('shorehole')!.run();
        continue;
      }
      if (g.lakeFrozen() && !g.iceHoleNear()) {
        // Step onto the ice beside home and chop a hole.
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2], [-2, 0], [0, -2]]) {
          if (g.canWalk(Math.floor(home.x + dx), Math.floor(home.y + dy)) && g.tileAt(Math.floor(home.x + dx), Math.floor(home.y + dy)) <= 1) {
            goTo(home.x + dx, home.y + dy); find('icehole')?.run(); break;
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
      find('fish')?.run();
      continue;
    }
    void water;
    g.realTick(60, false);
  }
  const avg = (from: number, to: number) => { const xs = moraleByDay.slice(from, to + 1).flat(); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN; };
  return { game: g, strategy, food: { fish: g.s.stats.fishCaught, game: g.s.stats.gameCaught, kcal: g.s.stats.kcalGathered }, morale14to21: avg(14, 21), shelters: g.s.structures.filter(s=>s.built).map(s=>s.type).join('/'), days: g.survivedMinutes() / 1440, exit: g.s.exit?.reason ?? 'still in', fish: g.s.stats.fishCaught, lost: g.s.survivor.startWeight - g.s.survivor.weight };
}


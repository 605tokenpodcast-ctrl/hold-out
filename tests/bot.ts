import { Game, newGame, Action } from '../src/sim/game';
import { WorldObject } from '../src/sim/world';

/** A simple, sensible bot player used to sanity-check balance. */
export function playBot(seed: string, slot: number, kit: string[], maxDays = 60) {
  const g = new Game(newGame(seed, slot, kit));
  const home = { x: g.s.x, y: g.s.y };
  // Camp on the shore, on a land tile right beside the water.
  outer: for (let r = 0; r <= 3; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        g.s.x = home.x + dx; g.s.y = home.y + dy;
        if (g.tileAt(g.tx, g.ty) > 1 && g.tileAt(g.tx, g.ty) !== 7 && g.waterNear()) { home.x = g.s.x; home.y = g.s.y; break outer; }
      }
  g.s.x = home.x; g.s.y = home.y;
  const goTo = (x: number, y: number) => {
    const d = Math.hypot(x - g.s.x, y - g.s.y);
    g.realTick(Math.round(d * 0.4), true); // walking time
    g.s.x = x; g.s.y = y;
  };
  const goHome = () => goTo(home.x, home.y);
  const find = (id: string): Action | undefined => g.actionsHere().find((a) => a.id === id && !a.disabled);
  const nearest = (types: string[], max = 25): WorldObject | undefined => {
    let best: WorldObject | undefined, bd = max;
    for (const o of g.world.objects) {
      if (!types.includes(o.type) || g.amountOf(o) <= 0) continue;
      const d = Math.hypot(o.x + 0.5 - home.x, o.y + 0.5 - home.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  };
  const harvest = (types: string[], id: string) => {
    const o = nearest(types);
    if (!o) return false;
    goTo(o.x + 0.5, o.y + 1.2);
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
        if (g.tileAt(x, y) > 1 && g.tileAt(x, y) !== 7 && !g.s.structures.some((st) => st.x === x && st.y === y)) { g.s.x = x + 0.5; g.s.y = y + 0.5; break; }
      }
    }
    const a = g.buildOptions().find((b) => b.id === 'build-' + type);
    if (a && !a.disabled) { a.run(); return true; }
    return false;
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
    // Fire upkeep.
    if (!fire()) {
      while (g.count('stick') < 5 && !g.s.exit) harvest(['deadfall'], 'deadfall');
      while (g.count('bark') < 1 && !g.s.exit) harvest(['birch'], 'bark');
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
    // Eat and drink.
    if (v.stomach < 1500) {
      find('cook')?.run();
      for (let n = 0; n < 4 && g.s.survivor.stomach < 2200; n++)
        for (const k of ['fish_cooked', 'meat_cooked', 'fish_dried', 'meat_dried', 'bannock', 'berries', 'roots', 'trailmix', 'pemmican', 'bars']) if (g.count(k) > 0) { g.eat(k); break; }
    }
    for (let n = 0; n < 4 && g.s.survivor.hydration < 75; n++) { if (g.count('water') > 0) g.drink(); else { const b = find('boil'); if (b) b.run(); else { const w = find('drink-raw'); if (w) w.run(); else break; } } }
    if (v.cut >= 0 || v.illnessMin > 0) g.treat();
    // Out of first aid: field medicine.
    if (v.cut >= 0 && g.count('firstaid') < 1) {
      if (g.count('water') < 1) find('boil')?.run();
      const wash = g.craftOptions().find((a) => a.id === 'wash' && !a.disabled);
      if (wash) wash.run();
      else { if (g.count('pitch') < 1) harvest(['spruce'], 'pitch'); g.craftOptions().find((a) => a.id === 'pitch-dress' && !a.disabled)?.run(); }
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
      find('fish')?.run();
      continue;
    }
    void water;
    g.realTick(60, false);
  }
  const avg = (from: number, to: number) => { const xs = moraleByDay.slice(from, to + 1).flat(); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN; };
  return { game: g, morale14to21: avg(14, 21), shelters: g.s.structures.filter(s=>s.built).map(s=>s.type).join('/'), days: g.survivedMinutes() / 1440, exit: g.s.exit?.reason ?? 'still in', fish: g.s.stats.fishCaught, lost: g.s.survivor.startWeight - g.s.survivor.weight };
}


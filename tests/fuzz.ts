import { Game, type Action } from '../src/sim/game';
import { newGame, migrateSave, type GameState, type Twist } from '../src/sim/state';
import { RESOURCES, kitSize } from '../src/sim/data';
import { Rng, hash2 } from '../src/sim/rng';
import { walkFrame, GAME_MIN_PER_SEC } from '../src/sim/move';
import { replay, setupOf } from '../src/sim/replay';
import { handsOn, LEAST_PULL } from '../src/sim/hunting';
import { LogPacker, unpackInputs } from '../src/sim/pack';
import { lodgeOf } from '../src/sim/country';
import { owned } from '../src/sim/load';
import { walker } from './bot';

/**
 * A player who does whatever is on offer, in any order: wanders, picks jobs at random, dawdles over open menus, shoots
 * wildly, closes the game and opens it again. The bots play well and so walk the same paths every time; this one goes
 * where nobody planned. After every move the run has to make sense (`check`), and its log has to replay to the same state
 * (`replays`). All of it comes from the seed, so a failure plays out the same each time.
 */

/** Between them, everything you can pack. */
export const KITS = [
  ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'harmonica'],
  ['hatchet', 'multitool', 'pan', 'bow', 'snare', 'stone', 'rope', 'tarp', 'cards', 'salt'],
  ['axe', 'multitool', 'pot', 'net', 'slingshot', 'matches', 'flour', 'journal', 'tarp', 'blanket'],
  ['saw', 'shovel', 'spray', 'pot', 'line', 'bow', 'pad', 'groundsheet', 'bars', 'pemmican'],
  ['axe', 'hatchet', 'knife', 'pan', 'snare', 'line', 'ferro2', 'salt', 'trailmix', 'pot'],
];

/** Everything a rule may read: all but the log, the map's fog, and the bookkeeping. */
export function essence(s: GameState) {
  const { log, explored, inputs, inputsSent, realMsPlayed, x, y, ...rest } = s;
  return JSON.parse(JSON.stringify(rest)) as typeof rest;
}
/** The first place two states differ, or null. */
export function firstDiff(a: unknown, b: unknown, path = ''): string | null {
  if (Object.is(a, b)) return null;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return `${path}: ${JSON.stringify(a)} / ${JSON.stringify(b)}`;
  const p = a as Record<string, unknown>, q = b as Record<string, unknown>;
  for (const k of new Set([...Object.keys(p), ...Object.keys(q)])) { const d = firstDiff(p[k], q[k], `${path}.${k}`); if (d) return d; }
  return null;
}
/** Does the run's own log land on the state it ended in? Null, or where they part. */
export function replays(g: Game): string | null {
  const s = g.s, r = replay(setupOf(s), s.inputs!);
  if (r.failedAt !== null) return `input ${r.failedAt} of ${s.inputs!.length} (${JSON.stringify(s.inputs![r.failedAt])}): ${r.why}`;
  return firstDiff(essence(s), essence(r.game.s));
}

const BROKEN = /undefined|NaN|\[object|null|Infinity/;
/** What has to be true after every move. */
function check(g: Game, fault: (s: string) => void) {
  const s = g.s, v = s.survivor;
  const within = (n: string, x: number, lo: number, hi: number) => { if (!(x >= lo && x <= hi)) fault(`${n} is ${x}`); };
  within('core', v.core, 70, 99.21); within('weight', v.weight, 60, 260); within('stomach', v.stomach, 0, 6000);
  for (const [n, x] of Object.entries({ hydration: v.hydration, fatigue: v.fatigue, morale: v.morale, wetness: v.wetness, vitamins: v.vitC ?? 100 })) within(n, x, 0, 100);
  for (const [n, x] of Object.entries({ illness: v.illnessMin, sprain: v.sprainMin, burn: s.burnMin ?? 0, frostbite: s.frostbite, snowblind: s.snowBlindMin ?? 0 })) within(n, x, 0, 1e5);
  within('cut', v.cut, -1, 1e6);
  for (const [k, n] of Object.entries(s.inv)) {
    if (!Number.isInteger(n) || n < 0) fault(`you hold ${n} ${k}`);
    if (!(k in RESOURCES)) fault(`you hold a thing with no name: ${k}`);
  }
  for (const [k, n] of [...Object.entries(s.gear), ...Object.entries(s.objAmount)]) if (!Number.isFinite(n) || n < 0) fault(`there is ${n} of ${k}`);
  if (new Set(s.structures.map((x) => x.id)).size !== s.structures.length) fault('two structures share an id');
  for (const st of s.structures) {
    within(`${st.type} fuel`, st.fuel, 0, 900); within(`${st.type} coals`, st.coals ?? 0, 0, 1000); within(`${st.type} wear`, st.wear ?? 0, 0, 100); within(`${st.type} progress`, st.progress, 0, 1e5);
    if (!st.built && (st.lashed || st.tarped)) fault(`a ${st.type} that isn't standing is ${st.lashed ? 'lashed' : 'tarped'}`);
  }
  // What lies about the camp and the woods is things too, and no log is drying that you haven't got.
  for (const h of s.heaps ?? []) for (const [k, n] of Object.entries(h.inv)) if (!Number.isInteger(n) || n < 0 || !(k in RESOURCES)) fault(`a pile at ${h.x},${h.y} holds ${n} ${k}`);
  for (const k of ['green_spruce', 'green_birch'] as const) {
    const n = (s.drying ?? []).reduce((t, b) => t + (b[0] === k ? b[2] : 0), 0);
    if (n > owned(g, k)) fault(`${n} ${k} are drying, of ${owned(g, k)}`);
  }
  for (const k of ['coat', 'boots', 'mitts', 'rod', 'rod2'] as const) within(k, s.gear[k] ?? 0, 0, 100);
  // One net and one tarp, wherever they are.
  if (s.gear.nets + s.structures.filter((x) => x.type === 'gillnet').length > 1) fault('two nets');
  if (s.structures.filter((x) => x.tarped || (x.type === 'leanto' && x.built)).length > 1) fault('one tarp in two places');
}

export interface Romp { seed: number; days: number; twist?: Twist; mode?: 'wild'; /** Plays on from this save. */ from?: GameState }
export function romp(o: Romp) {
  const r = new Rng(hash2(o.seed, 4242)), faults = new Set<string>();
  /** How often each job was done, and how often it changed nothing but the time, the body and the dice. */
  const did = new Map<string, number>(), idle = new Map<string, number>(), add = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  const st = o.from ?? newGame('fuzz' + o.seed, o.seed % 12, KITS[o.seed % KITS.length].slice(0, kitSize(o.twist)), 'You', o.mode, o.twist);
  if (o.mode || o.twist) st.challenge = 'F' + o.seed;
  let g = new Game(st), tile = -1, acc = 0, doing = '';
  let trek = walker(g); // one per game: it keeps the part of a minute left over from trip to trip, as the clock does
  const fault = (s: string) => { faults.add(`day ${g.day}, after ${doing || 'the end'}: ${s}`); };

  const tick = (n: number) => { for (let i = 0; i < n && !g.s.exit; i++) g.realTick(1, false); };
  const walk = (secs: number) => {
    const a = r.next() * Math.PI * 2, dt = [1 / 60, 1 / 30, 0.1][r.int(0, 2)];
    for (let t = 0; t < secs && !g.s.exit; t += dt) {
      tile = walkFrame(g, Math.cos(a), Math.sin(a), 1, dt, tile);
      acc += dt * GAME_MIN_PER_SEC;
      if (acc >= 1) { const n = Math.floor(acc); acc -= n; g.realTick(n, true); }
    }
  };
  /** Off to something you know of: your camp, the lodge, a kill, the lake. */
  const goTo = () => {
    const to: { x: number; y: number }[] = g.s.structures.map((x) => ({ x: x.x, y: x.y }));
    for (const p of [lodgeOf(g), g.s.wolfKill, g.s.carcass, g.waterNear(), g.s.guts, g.s.frame, ...(g.s.heaps ?? []), ...(g.s.strays ?? [])]) if (p) to.push(p, p);
    if (!to.length) return;
    const t = to[r.int(0, to.length - 1)], x = t.x + r.int(-1, 1), y = t.y + r.int(-1, 1);
    if (Math.hypot(x - g.s.x, y - g.s.y) < 36 && g.canWalk(x, y) && trek(x + 0.5, y + 0.5)) tile = g.idx(g.tx, g.ty);
  };
  /** Any of them, but the ones done least first. */
  const pick = (open: Action[]): Action => {
    const w = (a: Action) => 1 / (1 + (did.get(a.id) ?? 0) ** 1.5);
    let k = r.next() * open.reduce((n, a) => n + w(a), 0);
    const got = open.find((a) => (k -= w(a)) <= 0) ?? open[open.length - 1];
    add(did, got.id);
    return got;
  };
  const world = () => { const { minute, survivor, rng, dayFlags, stats, luck, ...e } = essence(g.s); return JSON.stringify(e); };
  const jobs = () => {
    const all = [...g.actionsHere(), ...g.craftOptions()];
    for (const a of all) if (BROKEN.test(a.label + (a.disabled ?? '')) || !Number.isFinite(a.minutes)) fault(`the menu says "${a.label}" (${a.disabled}, ${a.minutes} min)`);
    if (new Set(all.map((a) => a.id + '|' + a.label)).size !== all.length) fault('the menu has the same job twice');
    return all.filter((a) => !a.disabled);
  };
  const job = () => {
    const open = jobs();
    if (!open.length) return;
    const a = pick(open), held = r.next() < 0.5 ? r.int(1, 12) : 0;
    doing = a.id;
    tick(held); // the menu stands open a while first
    if (g.s.exit) return;
    if (handsOn(a.id) && r.next() < 0.6) return hunt(a);
    const was = world(), n = g.s.inputs?.length, at = g.s.minute, standing = g.s.quarry;
    a.run();
    if (held || standing || g.s.exit) return; // out of date by now, or the rest of a hunt came first (#183)
    if (n !== undefined && g.s.inputs!.length !== n + 1) fault(`"${a.label}" went in the log ${g.s.inputs!.length - n} times`);
    if (a.id !== 'wait' && a.id !== 'coat' && g.s.minute - at !== a.minutes) fault(`"${a.label}" took ${g.s.minute - at} min, not ${a.minutes}`);
    if (world() === was) add(idle, a.id);
  };
  /** Up close, by hand: shots all over the place, standing about, wandering off, starting something else. */
  const hunt = (a: Action) => {
    g.stalk(a);
    for (let t = 0; g.s.quarry && !g.s.exit && t < 4; t++) {
      const z = r.next();
      if (z < 0.6) { const at = r.int(500, 26000); g.loose([at, r.int(LEAST_PULL, 100), r.int(-2500, 2500), r.int(-900, 500), r.next() < 0.3 ? r.int(0, at) : -1]); }
      else if (z < 0.7) g.loose(null);
      else if (z < 0.78) tick(1);
      else if (z < 0.86) walk(1);
      else if (z < 0.93) { const l = jobs(); if (l.length) l[r.int(0, l.length - 1)].run(); }
      else return; // put the phone down with it standing there
    }
    if (g.s.quarry && !g.s.exit) g.loose(null);
  };
  /** Closed and opened again, by way of the save and its packed log. */
  const reopen = () => {
    const raw = JSON.parse(JSON.stringify(g.s)) as GameState;
    if (g.s.inputs) raw.inputs = unpackInputs(new LogPacker().pack(g.s.inputs));
    g = new Game(migrateSave(raw)!); trek = walker(g); tile = -1; acc = 0;
  };
  const food = () => { const f = Object.keys(RESOURCES).filter((x) => RESOURCES[x].food && g.count(x) > 0); return f.length ? f[r.int(0, f.length - 1)] : null; };
  const eat = () => { const f = food(); if (f) { doing = 'eat ' + f; g.eat(f); } };
  const build = () => {
    const b = g.buildOptions().filter((a) => !a.disabled);
    if (!b.length) return;
    const a = pick(b), n = g.s.structures.length, was = world();
    doing = a.id; a.run();
    if (!g.s.exit && g.s.structures.length === n && world() === was) fault(`${a.id} did nothing at all`);
  };

  while (!g.s.exit && g.day <= o.days) {
    const v = g.s.survivor, k = r.next();
    doing = '';
    // What nobody forgets for long.
    if (r.next() < 0.6) {
      if (v.hydration < 55 && g.count('water') > 0) { doing = 'drink'; g.drink(); }
      else if (v.stomach < 1200) eat();
      else if ((g.hour >= 21 || g.hour < 5) && v.fatigue > 25) { doing = 'sleep'; g.sleepAction().run(); }
    }
    if (doing) { /* seen to */ }
    else if (k < 0.12) { doing = 'walk'; walk(0.3 + r.next() * 4); }
    else if (k < 0.32) { doing = 'go'; goTo(); }
    else if (k < 0.36) { doing = 'stand about'; tick(r.int(1, 30)); }
    else if (k < 0.41) build();
    else if (k < 0.43) { doing = 'nap'; g.sleepAction([60, 180, undefined][r.int(0, 2)]).run(); }
    else if (k < 0.45) eat();
    else if (k < 0.47) { doing = 'treat'; g.treat(); }
    else if (k < 0.48) { doing = 'reopen'; reopen(); }
    else job();
    if (doing) check(g, fault);
  }
  for (const e of g.s.log) if (BROKEN.test(e.text)) fault(`the log says "${e.text}"`);
  return { game: g, faults: [...faults], did, idle };
}

/**
 * Someone this careless is home within the week. So while `fn` runs there's a kindly hand about: every two hours it keeps
 * you from the worst, and every midnight it leaves food, wood, a live fire and a few things to put right. With `trouble` there's an unkind one too:
 * food goes, storms strike, fires die, snares and kills vanish, all in the middle of whatever you were doing. Both only
 * go by the seed and the clock, so a replay under the same hand comes out the same.
 */
export function withHelp<T>(fn: () => T, trouble = false): T {
  const P = Game.prototype, { newDay, step } = P;
  const FOOD = ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked', 'fat', 'fish_dried', 'meat_dried', 'tallow', 'berries', 'roots', 'mushrooms', 'bannock', 'trailmix', 'pemmican'];
  const GIFTS = { log: 16, stick: 12, bark: 6, bough: 16, moss: 8, stone: 6, cordage: 6, water: 2, bone: 1, fish_raw: 500, meat_raw: 700, fat: 300, berries: 120, meat_dried: 1100, tallow: 1100, firstaid: 1, feather: 4, hide_raw: 1, pelt_raw: 2, pelt: 1, hide: 2, organ: 400 };
  P.newDay = function (this: Game, day: number) {
    newDay.call(this, day);
    const i = this.s.inv, q = new Rng(hash2(day, this.s.seed));
    for (const [k, n] of Object.entries(GIFTS)) if (q.next() < 0.6) i[k] = Math.max(i[k] ?? 0, n);
    for (const st of this.s.structures) if (st.type === 'campfire' && st.built) st.fuel = Math.max(st.fuel, 600); else if (st.type === 'gillnet') st.foul = 2; else if (st.type === 'cabin' && st.built && q.next() < 0.3) st.tar = 90;
    if (this.has('snare')) this.s.gear.snarewire = Math.max(this.s.gear.snarewire, 2);
    // Things wear out: the rod, the lacing, the coat on your back.
    const gear = this.s.gear;
    if (q.next() < 0.1) gear.rod = 0;
    if (i.toboggan && q.next() < 0.2) gear.sledbroke = 1;
    if (q.next() < 0.2) gear.coat = Math.min(gear.coat, 30);
  };
  P.step = function (this: Game, ...a: Parameters<typeof step>) {
    const s = this.s, v = s.survivor, i = s.inv;
    if (s.minute % 120 === 0) {
      const q = new Rng(hash2(s.minute, s.seed)), up = (x: number, lo: number, hi: number) => Math.max(x, lo + (hi - lo) * q.next());
      v.core = up(v.core, 92.5, 97.5); v.hydration = up(v.hydration, 8, 60); v.stomach = q.next() < 0.7 ? up(v.stomach, 0, 900) : v.stomach; v.morale = up(v.morale, 8, 40); v.weight = up(v.weight, 143, 165);
      s.despairMin = 0; v.warned.checkin = false;
      // The odd scrape, and none of them for good.
      if (q.next() < 0.02 && v.cut < 0) v.cut = 0; else if (v.cut > 3 * 1440) v.cut = -1;
      if (q.next() < 0.02) v.illnessMin = Math.max(v.illnessMin, 900); else if (v.illnessMin && q.next() < 0.1) v.illnessMin = 1;
      if (s.frostbite && q.next() < 0.1) s.frostbite = 1;
      const cabin = s.structures.find((x) => x.type === 'cabin' && x.built && x.flue === undefined);
      if (cabin && q.next() < 0.1) { cabin.tar = 90; if (q.next() < 0.6) cabin.flue = s.minute; else cabin.sooty = 3; }
    }
    if (trouble) {
      const h = hash2(s.minute, s.seed ^ 0xbad);
      if (h % 83 === 0) for (const k of FOOD) i[k] = Math.floor((i[k] ?? 0) * 0.1);
      if (h % 211 === 1) this.storm(1e9);
      if (h % 157 === 2) for (const st of s.structures) if (st.type === 'snare') st.result = 'lost';
      if (h % 101 === 3) for (const st of s.structures) if (st.type === 'campfire') { st.fuel = 0; st.coals = 0; }
      if (h % 307 === 4) s.wolfKill = null; else if (h % 307 === 5) s.carcass = null; else if (h % 307 === 6) s.sighting = null;
      if (h % 401 === 7) for (const o of this.objectsNear(3)) this.deplete(o, 99);
    }
    step.apply(this, a);
  };
  try { return fn(); } finally { P.newDay = newDay; P.step = step; }
}

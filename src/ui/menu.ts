/**
 * The action list as the player sees it (owner, Dec 25): the game's own jobs sorted into groups by what
 * you're standing at, the pressing one first, what can't be done folded away at the bottom, and a few rows
 * of the menu's own that save taps. Screen only: every row here ends in one of the game's own jobs, run the
 * way a tap on it runs today, so nothing in the rules or in a replay knows this file exists.
 */
import type { Game } from '../sim/game';
import { STOMACH_MAX, type Action, type LogEntry, type Structure } from '../sim/state';
import { RESOURCES, num } from '../sim/data';
import { TIPUP_WINDOW } from '../sim/balance';
import { timber } from '../sim/wood';
import { WATER_JOBS } from '../game/tap';
import { jobWords } from './words';

export type GroupId = 'now' | 'fire' | 'food' | 'water' | 'lines' | 'land' | 'hunt' | 'camp' | 'packup';
/** The groups, in the order they are always shown. */
export const GROUPS: readonly (readonly [GroupId, string])[] = [
  ['now', 'Right now'], ['fire', 'Fire'], ['food', 'Food and drink'], ['water', 'Water'], ['lines', 'Traps and lines'],
  ['land', 'Trees and ground'], ['hunt', 'Hunting'], ['camp', 'Camp and comfort'], ['packup', 'Pack up'],
];

/** A row of the menu's own. Each one runs the game's own jobs, one after another. */
export type UiJob = { kind: 'feed'; st: number } | { kind: 'eat'; res: string } | { kind: 'drink' } | { kind: 'round' };

export interface Row {
  /** Stays the same for as long as the row is the same job on the same kind of thing: number keys and your place go by it. */
  key: string;
  group: GroupId;
  label: string;
  minutes: number;
  /** Shown where the time would be. */
  note?: string;
  disabled?: string;
  /** The game's own job, when the row is one. */
  action?: Action;
  ui?: UiJob;
  /** Asked once, under the row, before it acts. */
  ask?: { text: string; yes: string; no: string };
  /** The game offers it, but nothing can come of it just now: it stays in the list and is never the one job named. */
  vain?: boolean;
  /** The same job as a row above it, with something worse: it takes its number after all the others. */
  second?: boolean;
}

const HUNT = new Set(['hunt', 'sling', 'call', 'haul', 'photo', 'dress', 'skin', 'drag', 'seek']);
/** Eating what you thawed in your coat, and putting it there (#294). */
const FOOD = new Set(['tuck', 'tucked']);
/** A log on the fire: dry wood first, then the better of the green (#291). */
const LOGS_ON = ['fuel-log', 'fuel-gbirch', 'fuel-gspruce'];
/** What does the same as each of these, better: dry wood for green. */
const BETTER: Record<string, string> = { 'fuel-gbirch': 'fuel-log', 'fuel-gspruce': 'fuel-log', 'bank-green': 'bank' };
const LINES = new Set(['snare', 'gillnet', 'tipup']);

/** Jobs that undo work: set apart at the bottom, and each asks once before it acts. */
const UNDO: Record<string, (a: Action) => NonNullable<Row['ask']>> = {
  putout: (a) => a.label.startsWith('Put the fire out')
    ? { text: 'Put this fire out? It will be gone for good: a new fire has to be built and lit from scratch.', yes: 'Yes, put it out', no: 'Leave it burning' }
    : { text: 'Clear this fire pit away? It will be gone for good: a new fire has to be built and lit from scratch.', yes: 'Yes, clear it away', no: 'Leave it' },
  snareup: () => ({ text: 'Pull this snare up? You keep it, any bait on it is lost, and it catches nothing until you set it again.', yes: 'Yes, pull it up', no: 'Leave it set' }),
  netup: () => ({ text: 'Pull the gill net up? It catches nothing until you set it again.', yes: 'Yes, pull it up', no: 'Leave it set' }),
  'tipup-pull': () => ({ text: 'Take this tip-up down? You keep the hook, and it catches nothing until you set one again.', yes: 'Yes, take it down', no: 'Leave it set' }),
};

function groupOf(a: Action, st: Structure | undefined): GroupId {
  if (UNDO[a.id]) return 'packup';
  if (st?.type === 'campfire') return 'fire';
  if (st && LINES.has(st.type)) return 'lines';
  if (WATER_JOBS.has(a.id)) return 'water';
  if (FOOD.has(a.id)) return 'food';
  if (a.obj != null || a.ground) return 'land';
  if (HUNT.has(a.id) || a.place) return 'hunt';
  return 'camp'; // your shelter, yourself, and any job nobody has sorted yet
}

/** A net locked in the ice. The game lets you look at it, but that takes half an hour and brings nothing till there's a hole right above it. */
const frozenIn = (g: Game, st: Structure | undefined): boolean => st?.type === 'gillnet' && g.netFrozen(st);

/**
 * What won't wait, and how soon: a chimney afire or about to be, leather scorching, a flag that is up, an animal in front of the camera, a fire about to die
 * (the one job that keeps it), a snare or a net that is due a look. Never a job that can't be done, or that
 * nothing can come of.
 */
function pressing(g: Game, list: Action[], structs: Map<number, Structure>): Map<Action, number> {
  const out = new Map<Action, number>();
  for (const a of list) {
    if (a.disabled) continue;
    const st = a.st != null ? structs.get(a.st) : undefined;
    if (a.id === 'choke' || a.id === 'damp') out.set(a, -2);
    else if (a.id === 'back') out.set(a, -1);
    else if (a.id === 'tipup' && st && g.tipupFlag(st)) out.set(a, 0);
    else if (a.id === 'photo') out.set(a, 1);
    else if (a.id === 'check' && st && (st.type === 'snare' || st.type === 'gillnet') && !frozenIn(g, st)) out.set(a, 3);
  }
  for (const st of structs.values()) {
    if (st.type !== 'campfire' || !st.built) continue;
    const dying = st.fuel > 0 ? st.fuel < 60 : (st.coals ?? 0) > 0; // "nearly out" in fireWords, or down to coals
    if (!dying) continue;
    const mine = list.filter((a) => a.st === st.id && !a.disabled);
    const keep = ['fuel-log', 'relight', 'fuel-gbirch', 'fuel-gspruce', 'fuel-stick'].map((id) => mine.find((a) => a.id === id)).find((a) => a);
    if (keep) out.set(keep, 2);
  }
  return out;
}

export interface MenuOptions {
  /** Offer eating and drinking from what you carry ('all'), or only a drink of clean water. */
  food?: 'all' | 'drink';
  /** Offer the round of your net, tip-ups and snares: greyed out while nothing is due, or ('due') left out until something is. */
  round?: boolean | 'due';
}

/**
 * The rows for a list of the game's jobs, in the order they are shown: group by group, and inside a group
 * in the game's own order.
 */
export function menuRows(g: Game, list: Action[], opts: MenuOptions = {}): Row[] {
  const structs = new Map(g.s.structures.map((st) => [st.id, st]));
  const objs = new Map(g.objectsNear().map((o) => [o.id, o.type as string]));
  const urgent = pressing(g, list, structs);
  const seen = new Map<string, number>();
  const keyFor = (base: string) => { const n = (seen.get(base) ?? 0) + 1; seen.set(base, n); return n > 1 ? `${base}#${n}` : base; };
  const rows: { row: Row; rank: number }[] = [], fed = new Set<number>();
  for (const a of list) {
    const st = a.st != null ? structs.get(a.st) : undefined;
    const kind = st?.type ?? (a.obj != null ? objs.get(a.obj) : undefined) ?? (a.ground ? 'ground' : a.place ?? '');
    const rank = urgent.get(a);
    rows.push({
      rank: rank ?? 0,
      row: { key: keyFor([a.id, kind, a.tool ?? ''].join(':')), group: rank !== undefined ? 'now' : groupOf(a, st), label: jobWords(a.label), minutes: a.minutes, disabled: a.disabled, action: a, ask: UNDO[a.id]?.(a), vain: a.id === 'check' && frozenIn(g, st), second: !!BETTER[a.id] && list.some((b) => b.id === BETTER[a.id] && b.st === a.st && !b.disabled) },
    });
    // One tap for a row of logs: offered beside the first "Add a log" whenever a second log is there to follow it.
    if (LOGS_ON.includes(a.id) && !a.disabled && st && !fed.has(st.id) && timber(g) >= 2) {
      fed.add(st.id);
      rows.push({ rank: 0, row: { key: keyFor('ui:feed'), group: 'fire', label: 'Build the fire up (logs until it\'s full)', minutes: a.minutes, note: 'a log at a time', ui: { kind: 'feed', st: st.id } } });
    }
  }
  if (opts.food) for (const row of foodRows(g, opts.food)) rows.push({ rank: 0, row });
  if (opts.round) { const row = roundRow(g); if (row && !(opts.round === 'due' && row.disabled)) rows.push({ rank: 0, row }); }
  const order = (id: GroupId) => GROUPS.findIndex(([x]) => x === id);
  return rows
    .map((r, i) => ({ ...r, i }))
    .sort((a, b) => order(a.row.group) - order(b.row.group) || (a.row.group === 'now' ? a.rank - b.rank : 0) || a.i - b.i)
    .map((r) => r.row);
}

/**
 * The one job the main screen names. The pressing one when there is one; otherwise the first you could do.
 * Never a drink of unboiled water, never a job that packs something up or that nothing can come of, never a
 * row of the menu's own.
 */
export function suggest(rows: Row[]): Row | null {
  return rows.find((r) => !r.disabled && !r.vain && r.action && r.group !== 'packup' && r.group !== 'food' && !NO_NUDGE.has(r.action.id)) ?? null;
}
/** Unboiled water can lay you up for two days; and your coat, a cabin's door (#245) and your load (#293) are always there to open, close or take up. */
const NO_NUDGE = new Set(['drink-raw', 'coat', 'door', 'shoulder', 'shoulder-wood', 'unshoulder', 'setdown', 'tuck']);

/** Jobs that ask before they act. Again (Q) never repeats one of these: the question is in the menu. */
export function asksFirst(a: { id: string }): boolean {
  return a.id in UNDO;
}
/** A snare, a net or a tip-up: the things the round goes to. */
export function isTrap(type: string): boolean {
  return LINES.has(type);
}

/**
 * Numbers stay with their rows for as long as the menu is up. The rows you can do are numbered from the top, second-best ones last;
 * a row that turns up later takes the next number never used, so a number never comes to mean another job.
 * The first nine are the keys 1 to 9 (digitOf); the rest are held too, so those rows keep their places.
 */
export function holdKeys(rows: Row[], held: Map<string, number>): void {
  let next = Math.max(0, ...held.values()) + 1;
  for (const late of [false, true]) for (const r of rows) if (!r.disabled && !!r.second === late && !held.has(r.key)) held.set(r.key, next++);
}
/** The key to press for a row: 1 to 9, or null. */
export function digitOf(held: Map<string, number>, r: Row): number | null {
  const n = held.get(r.key);
  return n !== undefined && n <= 9 ? n : null;
}

export interface Layout {
  groups: { id: GroupId; title: string; rows: Row[] }[];
  /** "Can't be done now": everything greyed out, in one fold at the bottom. */
  cant: Row[];
}

/**
 * A row that greys out while the menu is up keeps its place (and its number); the rest of what can't be done is
 * folded away. With `fold` off (a tapped thing's own short menu) nothing is: its greyed rows stay in sight, with why.
 */
export function layout(rows: Row[], held: Map<string, number>, fold = true): Layout {
  const cant = fold ? rows.filter((r) => r.disabled && !held.has(r.key)) : [];
  const away = new Set(cant);
  const groups = GROUPS.map(([id, title]) => ({ id, title, rows: rows.filter((r) => r.group === id && !away.has(r)) })).filter((gr) => gr.rows.length > 0);
  return { groups, cant };
}

/** "Build the fire up": the next log to go on that fire, as the game offers it this minute, or null once it's full or the logs are gone. */
export function feedNext(list: Action[], st: number): Action | null {
  for (const id of LOGS_ON) { const a = list.find((x) => x.id === id && x.st === st && !x.disabled); if (a) return a; }
  return null;
}

/**
 * Does what a log said end the row of logs? Only bad news does: a log can roll and burn your hand, and then
 * the rest is for you to decide. A turn in the weather or a growling stomach is no reason to leave the fire half fed.
 */
export function feedStops(said: LogEntry[]): boolean {
  return said.some((e) => e.tone === 'bad');
}

/** Eating from the list is the Pack's own Eat: the same ten minutes, the same meal, the same line in a replay. */
export function eatJob(g: Game, res: string): Action {
  return { id: 'eat', label: `Eat ${RESOURCES[res].name.toLowerCase()}`, minutes: 10, activity: 1, run: () => g.eat(res) };
}
/** And drinking is the Pack's own Drink. */
export function drinkJob(g: Game): Action {
  return { id: 'drink', label: 'Drink clean water', minutes: 2, activity: 1, run: () => g.drink() };
}

function foodRows(g: Game, which: 'all' | 'drink'): Row[] {
  const out: Row[] = [];
  const water = g.count('water');
  if (water >= 1) out.push({ key: 'ui:drink', group: 'food', label: `Drink clean water (${num(water)} L left)`, minutes: 2, ui: { kind: 'drink' } });
  if (which !== 'all') return out;
  const full = STOMACH_MAX - g.s.survivor.stomach < 50 ? 'You are too full to eat more' : undefined; // food.ts
  for (const [res, def] of Object.entries(RESOURCES)) {
    const have = g.count(res);
    if (!def.food || have < 1 || res === 'flour') continue; // flour has to be baked first
    const raw = g.rawEatWarning(res);
    out.push({
      key: 'ui:eat:' + res, group: 'food', label: `Eat ${def.name.toLowerCase()} (${num(have)} cal left)`, minutes: 10, disabled: full, ui: { kind: 'eat', res },
      ask: raw ? { text: raw, yes: 'Eat it raw anyway', no: 'Cook it first' } : undefined,
    });
  }
  return out;
}

/** A snare or a net can be looked at again half a day after the last look (wildlife.ts). */
const LOOK_EVERY = 720;

/** Due a look by the clock alone. A tip-up is due once any fish that was going to take it has had its time. */
const due = (g: Game, st: Structure): boolean => st.built && LINES.has(st.type) && g.s.minute - st.lastCheck >= (st.type === 'tipup' ? TIPUP_WINDOW : LOOK_EVERY);

/**
 * The round: every snare, net and tip-up that is due a look by the clock alone, so the list gives away
 * nothing you'd have to walk out and see (a flag that is up, a snare torn apart). Not a net that is frozen
 * into the ice: that wants a hole chopped first. Each stop is the nearest to the one before.
 */
export function roundStops(g: Game): Structure[] {
  const left = g.s.structures.filter((st) => due(g, st) && !frozenIn(g, st));
  const out: Structure[] = [];
  let x = g.s.x, y = g.s.y;
  while (left.length) {
    let best = 0;
    for (let i = 1; i < left.length; i++) if (Math.hypot(left[i].x + 0.5 - x, left[i].y + 0.5 - y) < Math.hypot(left[best].x + 0.5 - x, left[best].y + 0.5 - y)) best = i;
    const [st] = left.splice(best, 1);
    out.push(st);
    x = st.x + 0.5; y = st.y + 0.5;
  }
  return out;
}

/** At a stop on the round: that trap's own check, as the game offers it there, or null when there is nothing to do but look. */
export function roundJob(list: Action[], st: number): Action | null {
  return list.find((a) => a.st === st && (a.id === 'check' || a.id === 'tipup') && !a.disabled) ?? null;
}

/** At a stop with nothing to check: what you see there, in the game's own words for it, or null when it is as you left it. */
export function roundSees(g: Game, st: Structure): LogEntry | null {
  return st.type === 'snare' && st.result === 'lost' ? { minute: g.s.minute, text: 'The snare is torn apart. Nothing left worth saving.', tone: 'bad' } : null;
}

/** What the menu says when the round is over: the news before the empty traps, three lines at most, in the order they came. */
export function roundTells(said: LogEntry[], room = 3): LogEntry[] {
  const news = said.filter((e) => e.tone);
  // (The first news and the last: what ended the round, and what you passed on the way there.)
  const kept = new Set(news.length > room ? [...news.slice(0, room - 1), news[news.length - 1]] : news);
  for (let i = said.length - 1; i >= 0 && kept.size < room; i--) kept.add(said[i]);
  return said.filter((e) => kept.has(e));
}

/** Does what a check said end the round there? Any news does, good or bad: a catch, a loss, a warning. "Nothing yet" walks on. */
export function roundHalts(said: LogEntry[]): boolean {
  return said.some((e) => !!e.tone);
}

const some = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

function roundRow(g: Game): Row | null {
  if (!g.s.structures.some((st) => st.built && LINES.has(st.type))) return null;
  const stops = roundStops(g);
  const row = { key: 'ui:round', group: 'lines' as const, minutes: 0, ui: { kind: 'round' as const } };
  if (!stops.length) {
    const stuck = g.s.structures.some((st) => due(g, st) && frozenIn(g, st));
    return { ...row, label: 'Walk your round of traps and lines', disabled: stuck ? 'The net is frozen into the ice. Chop a hole right above it first' : 'Nothing is due a look yet' };
  }
  const count = (type: string) => stops.filter((st) => st.type === type).length;
  const parts = [[count('gillnet'), 'the net', 'nets'], [count('tipup'), 'a tip-up', 'tip-ups'], [count('snare'), 'a snare', 'snares']] as const;
  const names = parts.filter(([n]) => n > 0).map(([n, one, many]) => some(n, one, many));
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return { ...row, label: `Walk your round: ${list}`, note: 'stops if anything turns up' };
}

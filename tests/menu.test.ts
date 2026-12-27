// The action list, grouped by what you're standing at, and the few rows the menu adds of its own
// (owner, Dec 25: "Yes, both together"). Screen only: every row runs one of the game's own jobs.
import { timber } from '../src/sim/wood';
import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, STOMACH_MAX, START_MINUTE, type Action, type LogEntry, type Structure } from '../src/sim/state';
import { verifySave } from '../src/sim/replay';
import { isWater } from '../src/sim/world';
import { STRATEGY_KITS, walker } from './bot';
import { GROUPS, menuRows, suggest, holdKeys, digitOf, layout, feedNext, feedStops, eatJob, drinkJob, roundStops, roundJob, roundSees, roundHalts, roundTells, asksFirst, type Row } from '../src/ui/menu';
import { fireSays } from '../src/ui/words';

const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican'];
const fresh = (seed: string, kit = KIT) => new Game(newGame(seed, 0, kit));

let nextId = 9000;
/** Sets a thing down on the survivor's own tile, as built. For looks at the menu only: a replay knows nothing of it. */
function put(g: Game, type: Structure['type'], more: Partial<Structure> = {}, at = { x: g.tx, y: g.ty }): Structure {
  const st: Structure = { id: nextId++, type, x: at.x, y: at.y, progress: 999, built: true, fuel: 0, lastCheck: g.s.minute, ...more };
  g.s.structures.push(st);
  return st;
}
/** Sets the clock to deep winter, the lake frozen solid. For looks at the menu only, like put(). */
function winter(g: Game, day = 40): Game {
  g.s.minute = START_MINUTE + (day - 1) * 1440; g.s.lastDay = day;
  return g;
}
/** Chops a hole right above a thing (used just now, so it stands open). */
function holeOver(g: Game, st: Structure) {
  const h = g.idx(st.x, st.y);
  g.s.iceHoles.push(h); (g.s.iceUsed ??= {})[h] = g.s.minute;
}
const rowsHere = (g: Game, opts: Parameters<typeof menuRows>[2] = {}) => menuRows(g, g.actionsHere(), opts);
const groupOf = (rows: Row[], id: string) => rows.find((r) => r.action?.id === id)?.group;
const labels = (rows: Row[]) => rows.map((r) => r.label);

/** Walks (replayably) to a land tile with water beside it. */
function toShore(g: Game) {
  const go = walker(g);
  for (let r = 0; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = g.tx + dx, y = g.ty + dy;
    if (!g.inBounds(x, y) || !g.canWalk(x, y) || isWater(g.tileAt(x, y))) continue;
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isWater(g.tileAt(x + a, y + b)))) continue;
    if (go(x + 0.5, y + 0.5) && g.waterNear()) return go;
  }
  throw new Error('no shore');
}
/** Walks to stand beside the nearest living tree of a kind. */
function toTree(g: Game, type: 'spruce' | 'birch') {
  const go = walker(g);
  const trees = g.world.objects.filter((o) => o.type === type && g.amountOf(o) > 0 && g.canWalk(o.x, o.y + 1))
    .sort((a, b) => Math.hypot(a.x - g.s.x, a.y - g.s.y) - Math.hypot(b.x - g.s.x, b.y - g.s.y));
  for (const o of trees.slice(0, 8)) if (go(o.x + 0.5, o.y + 1.2) && g.objectsNear().some((n) => n.id === o.id)) return o;
  throw new Error('no ' + type + ' to walk to');
}
/** A job the game doesn't offer, shaped like one of its own, to ask the list where it would go. */
const job = (id: string, more: Partial<Action> = {}): Action => ({ id, label: id, minutes: 5, activity: 1, run: () => {}, ...more });

describe('the action list comes in groups, always in the same order', () => {
  it('names the groups in the order they are shown', () => {
    expect(GROUPS.map(([, title]) => title)).toEqual(['Right now', 'Fire', 'Food and drink', 'Water', 'Traps and lines', 'Trees and ground', 'Hunting', 'Camp and comfort', 'Pack up']);
  });

  it('puts a fire\'s jobs under Fire and scattering it under Pack up', () => {
    const g = fresh('menu-fire');
    put(g, 'campfire', { fuel: 300 });
    g.s.inv.log = 5; g.s.inv.stick = 4;
    const rows = rowsHere(g);
    expect(groupOf(rows, 'fuel-log')).toBe('fire');
    expect(groupOf(rows, 'bank')).toBe('fire');
    expect(groupOf(rows, 'fuel-stick')).toBe('fire');
    expect(groupOf(rows, 'boil')).toBe('fire');
    expect(groupOf(rows, 'putout')).toBe('packup');
  });

  it('puts a tree\'s jobs and the moss underfoot under Trees and ground', () => {
    const g = fresh('menu-tree');
    toTree(g, 'spruce');
    const rows = rowsHere(g);
    for (const id of ['fell', 'boughs', 'chew', 'pitch', 'blaze']) expect(groupOf(rows, id), id).toBe('land');
    expect(menuRows(g, [job('moss', { ground: true })]).map((r) => r.group)).toEqual(['land']);
  });

  it('puts drinking, filling the pot and fishing under Water', () => {
    const g = fresh('menu-water');
    toShore(g);
    const rows = rowsHere(g);
    expect(groupOf(rows, 'drink-raw')).toBe('water');
    expect(groupOf(rows, 'fill')).toBe('water');
    expect(groupOf(rows, 'fish')).toBe('water');
  });

  it('puts a snare\'s, a net\'s and a tip-up\'s jobs under Traps and lines, and taking them up under Pack up', () => {
    const g = fresh('menu-traps');
    put(g, 'snare');
    put(g, 'gillnet', { foul: 2 });
    put(g, 'tipup', { biteAt: null, lastCheck: g.s.minute - 90 });
    g.s.inv.berries = 300;
    const rows = rowsHere(g);
    expect(rows.filter((r) => r.action?.id === 'check').map((r) => r.group)).toEqual(['lines', 'lines']); // both just checked: not yet due
    expect(groupOf(rows, 'bait')).toBe('lines');
    expect(groupOf(rows, 'mend')).toBe('lines');
    expect(groupOf(rows, 'tipup')).toBe('lines');
    for (const id of ['snareup', 'netup', 'tipup-pull']) expect(groupOf(rows, id), id).toBe('packup');
  });

  it('puts hunting and what you do on yourself or your shelter where they belong', () => {
    const g = fresh('menu-rest');
    const cabin = put(g, 'cabin', { wear: 40 });
    const where = (a: Action) => menuRows(g, [a])[0].group;
    for (const id of ['hunt', 'sling', 'call', 'haul']) expect(where(job(id)), id).toBe('hunt');
    expect(where(job('lodge', { place: 'lodge' }))).toBe('hunt');
    expect(where(job('wolfkill', { place: 'kill' }))).toBe('hunt');
    for (const id of ['coat', 'cards', 'carve', 'talk', 'lamp', 'wait']) expect(where(job(id)), id).toBe('camp');
    expect(where(job('upkeep', { st: cabin.id }))).toBe('camp');
    expect(where(job('something-new'))).toBe('camp'); // a job nobody has sorted yet still shows
  });

  it('lists the groups in their fixed order, and keeps the game\'s own order inside each', () => {
    const g = fresh('menu-order');
    toTree(g, 'spruce');
    put(g, 'campfire', { fuel: 300 });
    put(g, 'snare', { lastCheck: g.s.minute - 30 });
    g.s.inv.log = 5; g.s.inv.stick = 4; g.s.inv.water = 2;
    const rows = rowsHere(g, { food: 'all' });
    const order = GROUPS.map(([id]) => id as string);
    const seen = rows.map((r) => order.indexOf(r.group));
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    const fire = rows.filter((r) => r.group === 'fire' && r.action).map((r) => r.action!.id);
    expect(fire.slice(0, 3)).toEqual(['fuel-log', 'bank', 'fuel-stick']);
  });
});

describe('Right now: what won\'t wait comes first', () => {
  it('a tip-up with its flag up', () => {
    const g = fresh('menu-flag');
    put(g, 'tipup', { biteAt: g.s.minute - 10, lastCheck: g.s.minute - 100 });
    const rows = rowsHere(g);
    expect(rows[0].label).toBe('The flag is up! Pull in the tip-up line');
    expect(rows[0].group).toBe('now');
  });

  it('but not a tip-up whose flag is still down', () => {
    const g = fresh('menu-flag-down');
    put(g, 'tipup', { biteAt: null, lastCheck: g.s.minute - 100 });
    expect(groupOf(rowsHere(g), 'tipup')).toBe('lines');
  });

  it('a snare or a net that is due a look', () => {
    const g = fresh('menu-due');
    put(g, 'snare', { lastCheck: g.s.minute - 721 });
    expect(groupOf(rowsHere(g), 'check')).toBe('now');
  });

  it('but not a net that is frozen into the ice: a look at it takes half an hour and brings nothing till there is a hole above it', () => {
    const g = winter(fresh('menu-frozen-net'));
    const net = put(g, 'gillnet', { lastCheck: g.s.minute - 800 });
    expect(g.netFrozen(net)).toBe(true);
    expect(groupOf(rowsHere(g), 'check')).toBe('lines'); // the game still offers it, so the list still has it
    holeOver(g, net);
    expect(groupOf(rowsHere(g), 'check')).toBe('now');
    // The game's own word for it, and what it costs.
    g.s.iceHoles = [];
    const t0 = g.s.minute;
    g.actionsHere().find((a) => a.id === 'check')!.run();
    expect(g.s.log.at(-1)!.text).toMatch(/^The net is frozen into the ice\./);
    expect(g.s.minute - t0).toBeGreaterThanOrEqual(30);
    expect(net.lastCheck).toBeGreaterThanOrEqual(t0); // and the net's clock starts again
  });

  it('a fire that is nearly out: the one job that keeps it', () => {
    const g = fresh('menu-dying');
    const fire = put(g, 'campfire', { fuel: 30 });
    g.s.inv.log = 4; g.s.inv.stick = 4;
    const now = rowsHere(g).filter((r) => r.group === 'now');
    expect(now.map((r) => r.action?.id)).toEqual(['fuel-log']);
    fire.fuel = 300; // burning well: nothing pressing about it
    expect(rowsHere(g).filter((r) => r.group === 'now')).toEqual([]);
  });

  it('a fire down to coals with no logs to hand: blow it back to life', () => {
    const g = fresh('menu-coals');
    put(g, 'campfire', { fuel: 0, coals: 40 });
    g.s.inv.log = 0; g.s.inv.stick = 3;
    expect(rowsHere(g).filter((r) => r.group === 'now').map((r) => r.label)).toEqual(['Blow the coals back to life (1 stick)']);
  });

  it('a photograph while the animal is still there', () => {
    const g = fresh('menu-photo');
    expect(menuRows(g, [job('photo')])[0].group).toBe('now');
  });

  it('never a job that can\'t be done', () => {
    const g = fresh('menu-now-off');
    expect(menuRows(g, [job('photo', { disabled: 'The memory card is full' })])[0].group).not.toBe('now');
  });

  it('the flag comes before the fire, and the fire before a snare that is due', () => {
    const g = fresh('menu-now-order');
    put(g, 'snare', { lastCheck: g.s.minute - 721 });
    put(g, 'campfire', { fuel: 30 });
    put(g, 'tipup', { biteAt: g.s.minute - 10, lastCheck: g.s.minute - 100 });
    g.s.inv.log = 2;
    expect(rowsHere(g).filter((r) => r.group === 'now').map((r) => r.action!.id)).toEqual(['tipup', 'fuel-log', 'check']);
  });
});

describe('the one job the main screen offers', () => {
  const row = (id: string, group: Row['group'], more: Partial<Row> = {}): Row => ({ key: id, group, label: id, minutes: 5, action: job(id), ...more });

  it('is the pressing one when there is one', () => {
    const g = fresh('hint-flag');
    toTree(g, 'spruce');
    put(g, 'tipup', { biteAt: g.s.minute - 10, lastCheck: g.s.minute - 100 });
    expect(suggest(rowsHere(g, { food: 'all' }))?.label).toBe('The flag is up! Pull in the tip-up line');
  });

  it('is never a raw drink, even when that is all there is', () => {
    expect(suggest([row('drink-raw', 'water')])).toBeNull();
    expect(suggest([row('drink-raw', 'water'), row('fill', 'water')])?.action?.id).toBe('fill');
  });

  it('is never a job that packs something up', () => {
    expect(suggest([row('putout', 'packup'), row('netup', 'packup'), row('snareup', 'packup'), row('tipup-pull', 'packup')])).toBeNull();
  });

  it('is never eating, drinking or a row of the menu\'s own', () => {
    expect(suggest([{ key: 'ui:drink', group: 'food', label: 'Drink clean water', minutes: 2, ui: { kind: 'drink' } }, { key: 'ui:feed', group: 'fire', label: 'Build the fire up', minutes: 2, ui: { kind: 'feed', st: 1 } }])).toBeNull();
  });

  it('is never the round, even when that is the only row that can be done', () => {
    const g = fresh('hint-round');
    put(g, 'snare', { lastCheck: g.s.minute - 800 }, { x: g.tx + 8, y: g.ty });
    const round = rowsHere(g, { round: true }).find((r) => r.ui?.kind === 'round')!;
    expect(round.disabled).toBeUndefined();
    expect(suggest([round])).toBeNull();
  });

  it('is never a look at a net that is frozen into the ice', () => {
    const g = winter(fresh('hint-frozen-net'));
    const net = put(g, 'gillnet', { lastCheck: g.s.minute - 800 });
    const about = () => menuRows(g, g.actionsHere().filter((a) => a.st === net.id));
    expect(about().find((r) => r.action?.id === 'check')?.disabled).toBeUndefined(); // you may, if you like
    expect(suggest(about())).toBeNull();
    holeOver(g, net);
    expect(suggest(about())?.action?.id).toBe('check');
  });

  it('is never your coat, which is there to open or close wherever you stand', () => {
    expect(suggest([row('coat', 'camp')])).toBeNull();
    expect(suggest([row('coat', 'camp'), row('cards', 'camp')])?.action?.id).toBe('cards');
  });

  it('skips what can\'t be done', () => {
    expect(suggest([row('fish', 'water', { disabled: 'Needs fishing line or a carved spear' }), row('boughs', 'land')])?.action?.id).toBe('boughs');
  });

  it('at the lake with a pot, offers filling it where the old list offered a raw drink', () => {
    const g = fresh('hint-lake', ['pot', 'knife', 'tarp', 'bag', 'pemmican', 'matches', 'paracord', 'saw', 'snare', 'net']);
    toShore(g);
    const acts = g.actionsHere();
    const s = suggest(menuRows(g, acts, { food: 'all' }));
    expect(acts.some((a) => a.id === 'drink-raw' && !a.disabled)).toBe(true);
    expect(s?.action?.id).not.toBe('drink-raw');
    expect(s).not.toBeNull();
  });
});

describe('number keys stay with their rows while the menu is up', () => {
  const row = (key: string, more: Partial<Row> = {}): Row => ({ key, group: 'land', label: key, minutes: 5, action: job(key), ...more });

  it('gives the rows that can be done 1 to 9, in order', () => {
    const held = new Map<string, number>();
    holdKeys([row('a'), row('b', { disabled: 'no' }), row('c')], held);
    expect([...held]).toEqual([['a', 1], ['c', 2]]);
  });

  it('has no key for a row past the ninth, but that row keeps its place too', () => {
    const held = new Map<string, number>();
    const rows = 'abcdefghijk'.split('').map((k) => row(k));
    holdKeys(rows, held);
    expect(digitOf(held, rows[8])).toBe(9);
    expect(digitOf(held, rows[9])).toBeNull();
    const later = rows.map((r, i) => (i === 9 ? { ...r, disabled: 'Not now' } : r));
    expect(layout(later, held).cant).toEqual([]);
  });

  it('gives green wood a key only after the rest, while there is dry wood to do the same with (#291)', () => {
    const g = fresh('menu-green'), fire = put(g, 'campfire', { fuel: 60 });
    g.s.survivor.stomach = 300; Object.assign(g.s.inv, { log: 8, green_spruce: 5, green_birch: 4, stick: 6, bough: 6, water: 3, fish_cooked: 1200 });
    const keyOf = (log: number) => {
      g.s.inv.log = log;
      const rows = menuRows(g, g.actionsHere().filter((x) => x.st === fire.id), { food: 'all' }), held = new Map<string, number>(); holdKeys(rows, held);
      return (id: string) => { const r = rows.find((x) => x.action?.id === id || (id === 'drink' && x.ui?.kind === 'drink'))!; expect(r, id).toBeDefined(); expect(r.disabled, id).toBeUndefined(); return digitOf(held, r); };
    };
    const dry = keyOf(8);
    expect(dry('fuel-log')).toBe(1);
    expect(dry('drink')).not.toBeNull();
    expect(dry('fuel-gspruce') ?? 10).toBeGreaterThan(dry('drink')!);
    expect(dry('bank-green') ?? 10).toBeGreaterThan(dry('drink')!);
    const green = keyOf(0); // all you have: then it comes first
    expect(green('fuel-gbirch')).toBe(1);
    expect(green('bank-green')).toBeLessThan(green('drink')!);
  });

  it('has no key for a row that could not be done when the menu came up', () => {
    const held = new Map<string, number>();
    const rows = [row('a'), row('b', { disabled: 'no' })];
    holdKeys(rows, held);
    expect(digitOf(held, rows[1])).toBeNull();
  });

  it('never hands a number on to another row: a job that goes leaves its number unused', () => {
    const held = new Map<string, number>();
    holdKeys([row('a'), row('b'), row('c')], held);
    holdKeys([row('b'), row('c'), row('d')], held); // a is done and gone, d is new
    expect(held.get('b')).toBe(2);
    expect(held.get('c')).toBe(3);
    expect(held.get('d')).toBe(4);
  });
});

describe('what can\'t be done now is folded away at the bottom', () => {
  const row = (key: string, group: Row['group'], more: Partial<Row> = {}): Row => ({ key, group, label: key, minutes: 5, action: job(key), ...more });

  it('takes the rows that can\'t be done out of their groups', () => {
    const rows = [row('fuel-log', 'fire'), row('berries', 'land', { disabled: 'The berries are gone for the year' }), row('fell', 'land')];
    const held = new Map<string, number>();
    holdKeys(rows, held);
    const out = layout(rows, held);
    expect(out.groups.map((gr) => [gr.title, gr.rows.map((r) => r.key)])).toEqual([['Fire', ['fuel-log']], ['Trees and ground', ['fell']]]);
    expect(out.cant.map((r) => r.key)).toEqual(['berries']);
  });

  it('but a row you could do when the menu came up keeps its place when it greys out', () => {
    const held = new Map<string, number>();
    holdKeys([row('fuel-log', 'fire'), row('bank', 'fire')], held);
    const now = [row('fuel-log', 'fire', { disabled: 'The fire is heaped as high as it will go' }), row('bank', 'fire', { disabled: 'The fire is heaped as high as it will go' })];
    holdKeys(now, held);
    const out = layout(now, held);
    expect(out.groups.map((gr) => gr.rows.map((r) => r.key))).toEqual([['fuel-log', 'bank']]);
    expect(out.cant).toEqual([]);
  });

  it('a tapped thing\'s own menu folds nothing away: its greyed rows stay in sight, with why', () => {
    const rows = [row('smoke', 'fire', { disabled: 'Needs a fire' }), row('fuel-log', 'fire')];
    const held = new Map<string, number>();
    holdKeys(rows, held);
    const out = layout(rows, held, false);
    expect(out.cant).toEqual([]);
    expect(out.groups.map((gr) => gr.rows.map((r) => r.key))).toEqual([['smoke', 'fuel-log']]);
  });

  it('on day 45 the list no longer opens with berries and roots that can\'t be had', () => {
    const g = fresh('menu-winter');
    const bush = g.world.objects.find((o) => o.type === 'bush' && g.canWalk(o.x, o.y + 1))!;
    g.s.x = bush.x + 0.5; g.s.y = bush.y + 1.2;
    g.s.minute = 44 * 1440 + 12 * 60; // noon on day 45
    const acts = g.actionsHere();
    expect(acts.find((a) => a.id === 'berries')?.disabled).toBe('The berries are gone for the year');
    const rows = menuRows(g, acts);
    const held = new Map<string, number>();
    holdKeys(rows, held);
    const out = layout(rows, held);
    expect(out.cant.map((r) => r.action!.id)).toContain('berries');
    for (const gr of out.groups) for (const r of gr.rows) expect(r.disabled, r.label).toBeUndefined();
  });
});

describe('a shelter whose chinking is going (#252)', () => {
  it('the row says what the job takes, not how worn the walls are: you see that', () => {
    const g = fresh('menu-worn');
    const cabin = put(g, 'cabin', { wear: 55 });
    g.s.inv.moss = 3;
    const row = rowsHere(g).find((r) => r.action?.id === 'upkeep')!;
    expect(row.label).toBe('Clear the snow and re-chink with moss (3 moss)');
    // The job itself goes in the log in the game's own words, as it always has: a replay finds it by them.
    row.action!.run();
    expect(g.s.inputs!.at(-1)!.slice(0, 3)).toEqual(['a', 'upkeep', 'Clear the snow and re-chink with moss (55% worn, 3 moss)']);
    expect(cabin.wear).toBe(0);
    expect(rowsHere(g).some((r) => r.action?.id === 'upkeep')).toBe(false);
  });
});

describe('jobs that undo work ask once before they act', () => {
  it('putting the fire out, pulling a snare or the net, and taking a tip-up down', () => {
    const g = fresh('menu-ask');
    put(g, 'campfire', { fuel: 300 });
    put(g, 'snare');
    put(g, 'gillnet');
    put(g, 'tipup', { biteAt: null });
    const rows = rowsHere(g);
    // Each asks about its own thing: a snare's question on the fire's row would be worse than none.
    for (const [id, thing] of [['putout', 'Put this fire out?'], ['snareup', 'Pull this snare up?'], ['netup', 'Pull the gill net up?'], ['tipup-pull', 'Take this tip-up down?']]) {
      const r = rows.find((x) => x.action?.id === id)!;
      expect(r.ask?.text, id).toContain(thing);
      expect(r.ask?.yes, id).toMatch(/^Yes, /);
      expect(r.ask?.no, id).toMatch(/^Leave it/);
    }
  });

  it('Again never repeats one of them: the question is asked in the menu', () => {
    for (const id of ['putout', 'snareup', 'netup', 'tipup-pull']) expect(asksFirst({ id }), id).toBe(true);
    for (const id of ['fuel-log', 'check', 'fell', 'clear']) expect(asksFirst({ id }), id).toBe(false);
  });

  it('and no other job does', () => {
    const g = fresh('menu-ask-not');
    toTree(g, 'spruce');
    put(g, 'campfire', { fuel: 300 });
    g.s.inv.log = 5;
    for (const r of rowsHere(g)) if (r.group !== 'packup') expect(r.ask, r.label).toBeUndefined();
  });
});

describe('Build the fire up: one tap for a row of logs', () => {
  it('is offered beside Add a log when there are two logs or more', () => {
    const g = fresh('feed-row');
    const fire = put(g, 'campfire', { fuel: 300 });
    g.s.inv.log = 2;
    const rows = rowsHere(g);
    const at = rows.findIndex((r) => r.action?.id === 'fuel-log');
    expect(rows[at + 1]).toMatchObject({ label: 'Build the fire up (logs until it\'s full)', group: 'fire', ui: { kind: 'feed', st: fire.id } });
    g.s.inv.log = 1; // one log is just "Add a log"
    expect(rowsHere(g).some((r) => r.ui?.kind === 'feed')).toBe(false);
  });

  it('is not offered on a fire that is already heaped high', () => {
    const g = fresh('feed-full');
    put(g, 'campfire', { fuel: 890 });
    g.s.inv.log = 5;
    expect(rowsHere(g).some((r) => r.ui?.kind === 'feed')).toBe(false);
  });

  it('adds log after log until the fire is full, each one the game\'s own job', () => {
    const g = fresh('feed-run');
    const fire = put(g, 'campfire', { fuel: 300 });
    g.s.inv.log = 10;
    const t0 = g.s.minute;
    let n = 0;
    for (let a = feedNext(g.actionsHere(), fire.id); a; a = feedNext(g.actionsHere(), fire.id)) { expect(a.id).toBe('fuel-log'); a.run(); n++; }
    // 300 minutes of fuel and 120 more a log: five logs take it past where a fire will hold no more.
    expect(n).toBe(5);
    expect(g.count('log')).toBe(5);
    expect(g.s.minute - t0).toBe(5 * 2);
    expect(g.actionsHere().find((a) => a.id === 'fuel-log')?.disabled).toBe('The fire is heaped as high as it will go');
  });

  it('feeds the fire you asked for, not the one beside it', () => {
    const g = fresh('feed-which');
    const coals = put(g, 'campfire', { fuel: 0, coals: 40 });
    const live = put(g, 'campfire', { fuel: 300 }, { x: g.tx + 1, y: g.ty });
    g.s.inv.log = 4;
    expect(feedNext(g.actionsHere(), live.id)).toMatchObject({ label: 'Add a dry log to the fire', st: live.id });
    expect(feedNext(g.actionsHere(), coals.id)).toMatchObject({ label: 'Add a dry log to the coals', st: coals.id });
  });

  it('stops when the logs run out', () => {
    const g = fresh('feed-out');
    const fire = put(g, 'campfire', { fuel: 100 });
    g.s.inv.log = 3;
    let n = 0;
    for (let a = feedNext(g.actionsHere(), fire.id); a; a = feedNext(g.actionsHere(), fire.id)) { a.run(); n++; }
    expect(n).toBe(3);
    expect(g.count('log')).toBe(0);
  });

  it('costs what tapping Add a log each time costs, and the run still replays', () => {
    const play = (oneTap: boolean) => {
      const g = fresh('feed-replay');
      const go = walker(g);
      // An honest fire: deadfall and bark gathered, built and lit, then a tree felled for logs.
      for (let tries = 0; tries < 40 && (g.count('stick') < 12 || g.count('bark') < 2); tries++) {
        const want = g.count('stick') < 12 ? 'deadfall' : 'birch';
        const o = g.world.objects.filter((x) => x.type === want && g.amountOf(x) > 0 && g.canWalk(x.x, x.y + 1))
          .sort((a, b) => Math.hypot(a.x - g.s.x, a.y - g.s.y) - Math.hypot(b.x - g.s.x, b.y - g.s.y))[0];
        go(o.x + 0.5, o.y + 1.2);
        g.actionsHere().find((a) => a.id === (want === 'deadfall' ? 'deadfall' : 'bark') && !a.disabled)?.run();
      }
      const tree = toTree(g, 'spruce');
      g.actionsHere().find((a) => a.id === 'fell' && !a.disabled)!.run();
      expect(timber(g)).toBeGreaterThanOrEqual(2);
      void tree;
      g.buildOptions().find((o) => o.id === 'build-campfire')!.run();
      for (let k = 0; k < 6; k++) { const w = g.actionsHere().find((a) => a.id === 'work' && !a.disabled); if (!w) break; w.run(); }
      const fire = g.s.structures.find((s) => s.type === 'campfire')!;
      expect(fire.built).toBe(true);
      g.actionsHere().find((a) => a.id === 'fuel-stick' && !a.disabled)?.run(); g.realTick(30, false); // a bed of coals, for the green wood
      if (oneTap) for (let a = feedNext(g.actionsHere(), fire.id); a; a = feedNext(g.actionsHere(), fire.id)) a.run();
      else for (;;) { const a = g.actionsHere().find((x) => (x.id === 'fuel-log' || x.id === 'fuel-gspruce') && !x.disabled); if (!a) break; a.run(); }
      return g;
    };
    const one = play(true), each = play(false);
    expect(timber(one)).toBe(timber(each)); expect(timber(one)).toBeLessThan(4);
    expect(one.s.minute).toBe(each.s.minute);
    expect(one.s.structures.find((s) => s.type === 'campfire')!.fuel).toBe(each.s.structures.find((s) => s.type === 'campfire')!.fuel);
    expect(verifySave(one.s)).toMatchObject({ ok: true });
  });
});

describe('the fire says how it is doing, in words', () => {
  const none: Action[] = [];
  it('from heaped high down to out', () => {
    expect(fireSays({ fuel: 300, built: true }, none)).toEqual({ text: 'The fire is burning well.', warn: false });
    expect(fireSays({ fuel: 100, built: true }, none)).toEqual({ text: 'The fire is getting low.', warn: false });
    expect(fireSays({ fuel: 30, built: true }, none)).toEqual({ text: 'The fire is nearly out.', warn: true });
    expect(fireSays({ fuel: 0, coals: 25, built: true }, none)).toEqual({ text: 'The fire has burned down to coals.', warn: true });
    expect(fireSays({ fuel: 0, coals: 0, built: true }, none)).toEqual({ text: 'The fire is out.', warn: true });
  });

  it('says nothing of a fire that isn\'t built yet', () => {
    expect(fireSays({ fuel: 0, built: false }, none)).toBeNull();
  });

  it('says so when it will hold no more wood, as the greyed rows do', () => {
    const g = fresh('fire-full');
    const fire = put(g, 'campfire', { fuel: 890 });
    g.s.inv.log = 2;
    expect(fireSays(fire, g.actionsHere())).toEqual({ text: 'The fire is heaped as high as it will go.', warn: false });
  });
});

describe('eating and drinking from the list', () => {
  it('offers a drink of clean water and each food you carry, with what is left of it', () => {
    const g = fresh('food-rows');
    g.s.inv.water = 3; g.s.inv.fish_cooked = 1240.4; g.s.inv.berries = 220;
    const food = rowsHere(g, { food: 'all' }).filter((r) => r.group === 'food');
    expect(labels(food)).toEqual(['Drink clean water (3 L left)', 'Eat cooked fish (1,240 cal left)', 'Eat berries (220 cal left)', 'Eat pemmican (4,500 cal left)']);
  });

  it('leaves out water you don\'t have, flour that must be baked first and the last crumbs', () => {
    const g = fresh('food-none', ['axe', 'flour']);
    g.s.inv.berries = 0.4;
    expect(rowsHere(g, { food: 'all' }).filter((r) => r.group === 'food')).toEqual([]);
  });

  it('offers no food where it wasn\'t asked for, and only the drink at the water', () => {
    const g = fresh('food-where');
    g.s.inv.water = 1; g.s.inv.berries = 200;
    expect(rowsHere(g).filter((r) => r.group === 'food')).toEqual([]);
    expect(labels(rowsHere(g, { food: 'drink' }).filter((r) => r.group === 'food'))).toEqual(['Drink clean water (1 L left)']);
  });

  it('greys the food out when you are too full, as the Pack\'s own words say', () => {
    const g = fresh('food-full');
    g.s.inv.berries = 200; g.s.survivor.stomach = STOMACH_MAX - 20;
    expect(rowsHere(g, { food: 'all' }).find((r) => r.ui?.kind === 'eat')?.disabled).toBe('You are too full to eat more');
  });

  it('asks before raw fish goes down beside a fire, in the game\'s own words', () => {
    const g = fresh('food-raw');
    g.s.inv.fish_raw = 600;
    const raw = () => rowsHere(g, { food: 'all' }).find((r) => r.ui?.kind === 'eat' && r.ui.res === 'fish_raw')!;
    expect(raw().ask).toBeUndefined(); // no fire: nothing better to do with it
    put(g, 'campfire', { fuel: 300 });
    expect(raw().ask).toEqual({ text: 'Your fire is going. Cook it first: raw food can make you sick.', yes: 'Eat it raw anyway', no: 'Cook it first' });
  });

  it('eats and drinks exactly as the Pack does, and the run still replays', () => {
    const g = fresh('food-run');
    const v = g.s.survivor, t0 = g.s.minute, had = g.count('pemmican');
    const before = v.stomach;
    eatJob(g, 'pemmican').run();
    expect(had - g.count('pemmican')).toBe(800); // a meal is 800 calories at most
    expect(v.stomach).toBeGreaterThan(before);
    expect(g.s.minute - t0).toBe(10);
    expect(g.s.log.at(-1)!.text).toBe('Ate 800 calories of pemmican.');
    expect(drinkJob(g).minutes).toBe(2);
    expect(verifySave(g.s)).toMatchObject({ ok: true });
  });
});

describe('the round of your net, tip-ups and snares', () => {
  it('takes in what is due a look, the nearest first', () => {
    const g = fresh('round-due');
    const far = put(g, 'snare', { lastCheck: g.s.minute - 800 }, { x: g.tx + 9, y: g.ty });
    const near = put(g, 'gillnet', { lastCheck: g.s.minute - 800 }, { x: g.tx + 2, y: g.ty });
    const mid = put(g, 'tipup', { biteAt: null, lastCheck: g.s.minute - 600 }, { x: g.tx + 4, y: g.ty });
    expect(roundStops(g).map((s) => s.id)).toEqual([near.id, mid.id, far.id]);
  });

  it('leaves out what was looked at too lately, and what isn\'t a trap', () => {
    const g = fresh('round-not-due');
    put(g, 'snare', { lastCheck: g.s.minute - 700 }, { x: g.tx + 3, y: g.ty });
    put(g, 'gillnet', { lastCheck: g.s.minute - 100 }, { x: g.tx + 5, y: g.ty });
    put(g, 'tipup', { biteAt: g.s.minute - 5, lastCheck: g.s.minute - 599 }, { x: g.tx + 4, y: g.ty }); // its flag is up, but that is for your eyes to find, not for the list to tell you
    put(g, 'campfire', { fuel: 300, lastCheck: 0 }, { x: g.tx + 1, y: g.ty });
    expect(roundStops(g)).toEqual([]);
  });

  it('counts a snare, a net and a tip-up as due at the very minute the game would let you do something there', () => {
    for (const [type, mins] of [['snare', 720], ['gillnet', 720]] as const) {
      const g = fresh('round-clock-' + type);
      const st = put(g, type, { lastCheck: g.s.minute - mins + 1 });
      expect(g.actionsHere().find((a) => a.id === 'check' && a.st === st.id)?.disabled, type).toMatch(/^Too soon/);
      expect(roundStops(g), type).toEqual([]);
      st.lastCheck = g.s.minute - mins;
      expect(g.actionsHere().find((a) => a.id === 'check' && a.st === st.id)?.disabled, type).toBeUndefined();
      expect(roundStops(g).map((s) => s.id), type).toEqual([st.id]);
    }
    // A tip-up: once any fish that was going to take the bait has had its ten hours, and not a minute sooner
    // (a look before then would throw away a bite still to come).
    const g = fresh('round-clock-tipup');
    const st = put(g, 'tipup', { biteAt: null, lastCheck: g.s.minute - 599 });
    expect(roundStops(g)).toEqual([]);
    st.lastCheck = g.s.minute - 600;
    expect(roundStops(g).map((s) => s.id)).toEqual([st.id]);
  });

  it('leaves out a net that is frozen into the ice, until there is a hole above it', () => {
    const g = winter(fresh('round-frozen'));
    const net = put(g, 'gillnet', { lastCheck: g.s.minute - 800 }, { x: g.tx + 3, y: g.ty });
    const snare = put(g, 'snare', { lastCheck: g.s.minute - 800 }, { x: g.tx + 6, y: g.ty });
    const round = () => rowsHere(g, { round: true }).find((r) => r.ui?.kind === 'round')!;
    expect(roundStops(g).map((s) => s.id)).toEqual([snare.id]);
    expect(round().label).toBe('Walk your round: a snare');
    // With nothing else due, the row says what the net is waiting for.
    snare.lastCheck = g.s.minute;
    expect(roundStops(g)).toEqual([]);
    expect(round()).toMatchObject({ label: 'Walk your round of traps and lines', disabled: 'The net is frozen into the ice. Chop a hole right above it first' });
    expect(rowsHere(g, { round: 'due' }).some((r) => r.ui?.kind === 'round')).toBe(false); // nor is it a reason to offer the round at the fire
    net.lastCheck = g.s.minute - 100; // looked at a short while ago: that comes first
    expect(round().disabled).toBe('Nothing is due a look yet');
    net.lastCheck = g.s.minute - 800;
    holeOver(g, net);
    expect(roundStops(g).map((s) => s.id)).toEqual([net.id]);
    expect(round()).toMatchObject({ label: 'Walk your round: the net' });
    expect(round().disabled).toBeUndefined();
  });

  it('goes from each stop to the one nearest it, not back and forth past where you stand', () => {
    const g = fresh('round-order');
    const a = put(g, 'snare', { lastCheck: 0 }, { x: g.tx + 3, y: g.ty });
    const b = put(g, 'snare', { lastCheck: 0 }, { x: g.tx - 4, y: g.ty });
    const c = put(g, 'snare', { lastCheck: 0 }, { x: g.tx + 6, y: g.ty });
    g.s.minute += 1000;
    expect(roundStops(g).map((s) => s.id)).toEqual([a.id, c.id, b.id]);
  });

  it('is offered in the list once something is due, and says what', () => {
    const g = fresh('round-row');
    expect(rowsHere(g, { round: true }).some((r) => r.ui?.kind === 'round')).toBe(false); // nothing set
    put(g, 'snare', { lastCheck: g.s.minute - 800 }, { x: g.tx + 6, y: g.ty });
    put(g, 'snare', { lastCheck: g.s.minute - 800 }, { x: g.tx + 8, y: g.ty });
    put(g, 'gillnet', { lastCheck: g.s.minute - 800 }, { x: g.tx + 7, y: g.ty + 3 });
    const r = rowsHere(g, { round: true }).find((x) => x.ui?.kind === 'round')!;
    expect(r).toMatchObject({ group: 'lines', label: 'Walk your round: the net and 2 snares' });
    expect(r.disabled).toBeUndefined();
    expect(rowsHere(g).some((x) => x.ui?.kind === 'round')).toBe(false); // not where it wasn't asked for
  });

  it('is greyed out, with why, while nothing is due', () => {
    const g = fresh('round-early');
    put(g, 'snare', { lastCheck: g.s.minute - 10 }, { x: g.tx + 6, y: g.ty });
    expect(rowsHere(g, { round: true }).find((x) => x.ui?.kind === 'round')).toMatchObject({ group: 'lines', label: 'Walk your round of traps and lines', disabled: 'Nothing is due a look yet' });
  });

  it('where it is asked for only when due (the fire\'s own menu), it is left out until something is', () => {
    const g = fresh('round-fire');
    const snare = put(g, 'snare', { lastCheck: g.s.minute - 719 }, { x: g.tx + 6, y: g.ty });
    expect(rowsHere(g, { round: 'due' }).some((x) => x.ui?.kind === 'round')).toBe(false);
    snare.lastCheck = g.s.minute - 720;
    expect(rowsHere(g, { round: 'due' }).find((x) => x.ui?.kind === 'round')).toMatchObject({ group: 'lines', label: 'Walk your round: a snare' });
    expect(rowsHere(g, { round: 'due' }).find((x) => x.ui?.kind === 'round')!.disabled).toBeUndefined();
  });

  it('at a stop, does that trap\'s own check', () => {
    const g = fresh('round-job');
    const snare = put(g, 'snare', { lastCheck: g.s.minute - 800 });
    const tip = put(g, 'tipup', { biteAt: g.s.minute - 5, lastCheck: g.s.minute - 100 });
    expect(roundJob(g.actionsHere(), snare.id)).toMatchObject({ id: 'check', st: snare.id });
    expect(roundJob(g.actionsHere(), tip.id)).toMatchObject({ id: 'tipup', label: 'The flag is up! Pull in the tip-up line' });
    snare.lastCheck = g.s.minute; // looked at a moment ago: nothing to do here
    expect(roundJob(g.actionsHere(), snare.id)).toBeNull();
    expect(roundJob(g.actionsHere(), 424242)).toBeNull(); // gone
  });

  it('at a wrecked snare there is nothing to check, so it says what you see there', () => {
    const g = fresh('round-wreck');
    const wreck = put(g, 'snare', { result: 'lost', lastCheck: g.s.minute - 800 });
    expect(roundStops(g).map((s) => s.id)).toEqual([wreck.id]); // the list can't know it's wrecked till you've walked there
    expect(roundJob(g.actionsHere(), wreck.id)).toBeNull();
    expect(roundSees(g, wreck)).toEqual({ minute: g.s.minute, text: 'The snare is torn apart. Nothing left worth saving.', tone: 'bad' });
    // A trap that is as you left it has nothing to say.
    expect(roundSees(g, put(g, 'snare', { lastCheck: g.s.minute }))).toBeNull();
  });
});

describe('what stops a row of logs, or the round, part way', () => {
  it('a row of logs goes on through a turn in the weather, and stops when a log burns your hand', () => {
    expect(feedStops([])).toBe(false);
    expect(feedStops([{ minute: 1, text: 'The wind is getting up.', tone: 'warn' }])).toBe(false);
    expect(feedStops([{ minute: 1, text: 'The coals glow and the sticks catch.', tone: 'good' }])).toBe(false);
    // The game's own mishap at the fire, as the game says it: the odds are forced, the line and its tone are the game's.
    const g = fresh('feed-burn');
    const fire = put(g, 'campfire', { fuel: 300 });
    g.s.inv.log = 3;
    g.rng.chance = () => true;
    const before = g.s.log.length;
    feedNext(g.actionsHere(), fire.id)!.run();
    const said = g.s.log.slice(before);
    expect(said.map((e) => e.text)).toEqual(['A log rolled and you burned your hand. Work will be slower until it heals. First aid helps.']);
    expect(feedStops(said)).toBe(true);
  });

  it('the round walks on past a trap with nothing in it, and stops at any news, good or bad', () => {
    expect(roundHalts([])).toBe(false);
    expect(roundHalts([{ minute: 1, text: 'The net is empty.' }, { minute: 1, text: 'Nothing yet.' }])).toBe(false);
    expect(roundHalts([{ minute: 1, text: 'The snare caught a squirrel! (345 cal)', tone: 'good' }])).toBe(true);
    expect(roundHalts([{ minute: 1, text: 'The line is slack. Whatever took it is gone.', tone: 'warn' }])).toBe(true);
    expect(roundHalts([{ minute: 1, text: 'Nothing yet.' }, { minute: 2, text: 'The snare is gone, wire and all.', tone: 'bad' }])).toBe(true);
  });

  it('at the end the menu tells the news before the empty traps, three lines at most, in the order they came', () => {
    const say = (text: string, tone?: LogEntry['tone']): LogEntry => ({ minute: 1, text, tone });
    const wreck = say('The snare is torn apart. Nothing left worth saving.', 'bad'), empty = say('The snare is empty.'), net = say('The net is empty.'), nothing = say('Nothing yet.'), hare = say('The snare caught a snowshoe hare! (900 cal)', 'good');
    expect(roundTells([])).toEqual([]);
    expect(roundTells([empty, net])).toEqual([empty, net]);
    expect(roundTells([wreck, empty, net, nothing])).toEqual([wreck, net, nothing]);
    expect(roundTells([wreck, empty, net, nothing, hare])).toEqual([wreck, nothing, hare]);
    const lost = say('You can\'t get to the snare from here.', 'warn'), robbed = say('Fur and a twist of wire: something got to your catch before you did.', 'bad');
    expect(roundTells([wreck, lost, robbed, hare])).toEqual([wreck, lost, hare]); // too much news for the room: what you passed first, and what ended it
  });
});

import { workFor, type Pose } from '../../src/game/work-look';
import { RESOURCES } from '../../src/sim/data';
import { FREEZES, byFire, frozen } from '../../src/sim/frozen';
import type { Game } from '../../src/sim/game';
import type { Action } from '../../src/sim/state';
import { sound } from '../../src/ui/sound';
import { ready, rec, takesOf, type Take } from './clips';
import { frozenCut } from './gearsounds';
import { knifeWork, stroke } from './huntnoises';
import { any, chip, on, reed } from './noises';
import { chop } from './recordings';

/**
 * What your hands are heard doing. Each job is a few movements (Moment), which the job's own act says the times of (acts.ts), and here each of them is given the
 * sound of the thing it's done to: an axe's swing, its blow and the blade worked free again; a saw's push and its pull; boughs, bark, stones,
 * cord. A movement this doesn't know is silent. Before the recordings are in, or where one is missing, it's the made-up sound there was.
 */
export type Moment = 'swing' | 'strike' | 'free' | 'push' | 'pull' | 'reach' | 'grab' | 'place' | 'shift' | 'dig';
export interface Cue {
  what: Moment; job: string; tool?: string; /** How sharp your blade is, 0..100. */ edge?: number;
  /** How hard, 0..1. */ k?: number; /** Where it lands (tiles), if that's not at your hands. */ at?: { x: number; y: number } | null;
  /** The recording it is, when it isn't what that movement of the job sounds like by itself: `k` is then all of how loud it is. */ say?: string;
  /** The last blow of it. */ last?: boolean; /** It's cut into something frozen hard. */ icy?: boolean;
}

/** One thing heard: a kind of recording, how loud, and how it's bent. `odds`: not every time. */
type Heard = Take & { of: string; gain: number; odds?: number };
/** A list of them, or something of its own that says whether it could be heard. */
type Does = Heard[] | ((c: Cue) => boolean);
type Family = Partial<Record<Moment, Does>>;
const h = (of: string, gain: number, more: Omit<Heard, 'of' | 'gain'> = {}): Heard => ({ of, gain, ...more });
/** Cloth and straps as you go down to it or get up. */
const SHIFT: Heard[] = [h('cloth', 0.05), h('knee', 0.07, { odds: 0.6, late: 0.12 })];
const REACH: Heard[] = [h('cloth', 0.035)];

export const JOBS: Record<string, Family> = {
  axe: { swing: [h('swish', 0.05)], strike: (c) => { if (!chop('axe', c.edge ?? 60, true)) return false; if (c.last || Math.random() < 0.3) rec('bough', { gain: 0.03, late: 0.12, lp: 6000 }); return true; }, free: [h('wrench', 0.05, { odds: 0.55, late: 0.05 })] },
  hatchet: { swing: [h('swish', 0.035, { rate: 1.2 })], strike: (c) => chop('hatchet', c.edge ?? 60, true), free: [h('wrench', 0.035, { odds: 0.35, rate: 1.15, late: 0.04 })] },
  saw: { push: [h('sawpush', 0.13, { echo: 0.12, vary: 0.1 })], pull: [h('sawpull', 0.12, { echo: 0.12, vary: 0.1 })] },
  ice: { swing: [h('swish', 0.03, { rate: 1.1 })], strike: () => { chip(); return true; }, reach: [h('icescoop', 0.12)], dig: [h('icescoop', 0.14)] },
  whet: { push: [h('whet', 0.09, { echo: 0 })], pull: [h('whet', 0.075, { rate: 1.06, echo: 0 })] },
  cast: { swing: [h('cast', 0.09, { echo: 0.02 }), h('plop', 0.09, { late: 0.75, echo: 0.2 }), h('reel', 0.06, { late: 1.5 })], pull: [h('reel', 0.07)] },
  // At the fire: wood laid on, a stick or two, ash drawn over it.
  log: { reach: [h('sticks', 0.05, { odds: 0.5 })], place: [h('stack', 0.17, { rate: 0.95 })] },
  sticks: { reach: [h('sticks', 0.05)], place: [h('sticks', 0.1)] },
  ash: { reach: [h('rake', 0.1)], push: [h('rake', 0.1)], pull: [h('rake', 0.1)], dig: [h('scoop', 0.1)], place: [h('rake', 0.1)] },
  pot: { reach: [h('pot', 0.045, { odds: 0.5 })], place: [h('pot', 0.08, { odds: 0.85 }), h('lid', 0.05, { odds: 0.35, late: 0.25 }), h('stir', 0.05, { odds: 0.6, late: 0.55 })], push: [h('stir', 0.05)], pull: [h('stir', 0.05)], grab: [h('lid', 0.05)] },
  salt: { push: [h('rubhands', 0.06)], pull: [h('rubhands', 0.06)], place: [h('rubhands', 0.05)] },
  pound: { place: [h('chopboard', 0.11, { rate: 0.8 })] },
  dough: { push: [h('rubhands', 0.05)], pull: [h('rubhands', 0.05)], place: [h('pot', 0.06)] },
  // Putting things up: poles knocked in, cord drawn tight, boughs laid on.
  build: { reach: [h('sticks', 0.07)], grab: [h('sticks', 0.07)], strike: [h('peg', 0.17, { echo: 0.4 })], place: [h('sticks', 0.09)], pull: [h('rope', 0.08)], push: [h('bough', 0.07)] },
  logs: { reach: [h('logroll', 0.1)], grab: [h('logroll', 0.1)], strike: [h('peg', 0.2, { rate: 0.88, echo: 0.5 })], place: [h('logdrop', 0.2, { echo: 0.3 })], push: [h('logroll', 0.12)], pull: [h('rope', 0.08)] },
  stones: { reach: [h('gravel', 0.07)], grab: [h('gravel', 0.07)], strike: [h('gravel', 0.13, { rate: 0.8 })], place: [h('gravel', 0.13, { rate: 0.75 })] },
  tarp: { reach: [h('tarp', 0.09)], strike: [h('tarp', 0.13)], pull: [h('tarp', 0.11), h('rope', 0.05, { odds: 0.5, late: 0.2 })], place: [h('tarp', 0.1)] },
  thatch: { reach: [h('bough', 0.07)], strike: [h('bough', 0.1)], place: [h('bough', 0.1)], push: [h('bough', 0.08)], pull: [h('bough', 0.08)], dig: [h('scoop', 0.12)] },
  snow: { reach: [h('scoop', 0.1)], dig: [h('scoop', 0.14)], strike: [h('scoop', 0.14)], place: [h('scoop', 0.12, { rate: 0.85 })], push: [h('scoop', 0.12)], pull: [h('scoop', 0.12)] },
  hide: { reach: [h('cloth', 0.05)], strike: [h('curtain', 0.1)], place: [h('curtain', 0.1)], pull: [h('rope', 0.06)] },
  // Things made in your lap.
  cord: { push: [h('rope', 0.04, { rate: 1.15 })], pull: [h('rope', 0.055)], strike: [h('rope', 0.055)], reach: REACH },
  whittle: { push: [h('whittle', 0.075, { echo: 0.02 })], pull: [h('whittle', 0.065, { rate: 1.06, echo: 0.02 })], strike: [h('whittle', 0.075, { echo: 0.02 })], reach: REACH },
  sew: { push: [h('cloth', 0.035)], pull: [h('rope', 0.03, { rate: 1.3 }), h('cloth', 0.03)], strike: [h('cloth', 0.04)], reach: REACH },
  bone: { push: [h('scrape', 0.07, { rate: 1.2 })], pull: [h('scrape', 0.07, { rate: 1.25 })], strike: [h('scrape', 0.07, { rate: 1.2 })] },
  strips: { push: [h('slice', 0.06, { rate: 1.1 })], pull: [h('slice', 0.07, { rate: 1.05 }), h('cloth', 0.03)] },
  // Gathered.
  boughs: { reach: [h('bough', 0.08)], grab: [h('bough', 0.08)], strike: [h('snap', 0.09), h('bough', 0.07, { late: 0.04 })], pull: [h('snap', 0.09), h('bough', 0.08, { late: 0.05 })], place: [h('bough', 0.1)] },
  wood: { reach: [h('sticks', 0.07), h('leaf', 0.04), h('snap', 0.12, { odds: 0.35, late: 0.18, echo: 0.3 })], grab: [h('sticks', 0.07)], strike: [h('snap', 0.17, { echo: 0.35 })], pull: [h('snap', 0.17, { echo: 0.35 })], place: [h('logdrop', 0.12, { echo: 0.2 })] },
  bark: { reach: [h('barkpeel', 0.06, { rate: 1.1 })], strike: [h('barkpeel', 0.1)], pull: [h('barkpeel', 0.1)], push: [h('whittle', 0.07)] },
  plants: { reach: [h('grass', 0.05, { rate: 1.1 })], grab: [h('grass', 0.05, { rate: 1.15 })], pull: [h('grass', 0.055)], strike: [h('grass', 0.05)], place: [h('cloth', 0.03)] },
  earth: { reach: [h('dig', 0.1)], dig: [h('dig', 0.13)], push: [h('dig', 0.13)], pull: [h('dig', 0.1), h('grass', 0.05, { late: 0.1 })], strike: [h('dig', 0.13)], place: [h('bog', 0.05)] },
  moss: { reach: [h('grass', 0.06, { rate: 0.85 })], place: [h('grass', 0.05, { rate: 0.8 })], pull: [h('grass', 0.07, { rate: 0.8 })], dig: [h('dig', 0.06, { lp: 3000 })], grab: [h('grass', 0.06, { rate: 0.85 })] },
  pick: { reach: [h('gravel', 0.09, { rate: 0.85 })], grab: [h('gravel', 0.1, { rate: 0.8 })], pull: [h('gravel', 0.1, { rate: 0.8 })], place: [h('gravel', 0.13, { rate: 0.7 })] },
  water: { reach: [h('fill', 0.1, { echo: 0.02 })], dig: [h('fill', 0.1, { echo: 0.02 })], pull: [h('slosh', 0.08)], place: [h('pot', 0.05)] },
  wash: { reach: [h('slosh', 0.1)], dig: [h('slosh', 0.1)], push: [h('slosh', 0.09)], pull: [h('slosh', 0.09)], strike: [h('slosh', 0.1)] },
  net: { reach: [h('net', 0.09)], pull: [h('net', 0.1)], grab: [h('net', 0.08)], place: [h('slosh', 0.08)] },
  tipup: { reach: [h('icescoop', 0.1)], dig: [h('icescoop', 0.12)], pull: [h('reel', 0.05), h('drip', 0.05, { late: 0.3 })], place: [h('icescoop', 0.08)] },
  search: { reach: [h('grass', 0.05), h('leaf', 0.04, { late: 0.15 })], grab: [h('leaf', 0.05)], shift: [h('leaf', 0.05), h('cloth', 0.04)] },
  gear: { reach: [h('rummage', 0.07)], grab: [h('rummage', 0.07)], pull: [h('pack', 0.08)], place: [h('pack', 0.08), h('buckle', 0.03, { odds: 0.5, late: 0.15 })] },
  clothes: { reach: [h('cloth', 0.06)], pull: [h('cloth', 0.06)], grab: [h('cloth', 0.06)], place: [h('cloth', 0.05)] },
  harp: { strike: (c) => reed(c.k) },
  haul: { reach: (c) => pulled(c), pull: (c) => pulled(c), push: (c) => pulled(c) },
};
/** Something heavy dragged a step: a piece out of a long drag, and your clothes. */
const pulled = (c: Cue) => { if (!rec('drag', { gain: 0.13 * (c.k ?? 1), from: any(0, 4), secs: 0.95, soft: 0.22, echo: 0 })) return false; rec('cloth', { gain: 0.05, echo: 0 }); return true; };
/** Which jobs are which of these. */
const LISTS: Record<string, string> = {
  ice: 'icehole shorehole rechip icetest', whet: 'sharpen', cast: 'fish', log: 'fuel-log fuel-gbirch fuel-gspruce bank bank-green', sticks: 'fuel-stick relight smoke', ash: 'damp putout choke', pot: 'boil cook tea tea-c broth fry render drink-raw', salt: 'salt salt-fish', pound: 'pound',
  dough: 'bannock', build: 'work build-leanto build-rack build-snare build-deadfall bwire', tarp: 'tarproof patch', hide: 'curtain robe', strips: 'rawhide', cord: 'mend cordage paracord snowshoes relace relash lash cordsnare', whittle: 'spear bowdrill fletch goggles icepicks carve blaze toboggan', bone: 'bonehook lamp-make',
  sew: 'mendwear pitch-dress', thatch: 'upkeep build-debris build-aframe build-cache', logs: 'build-cabin', stones: 'build-campfire build-cairn', snow: 'build-quinzhee vent', boughs: 'boughs chew', wood: 'deadfall', bark: 'bark pitch mcall', plants: 'berries mushrooms clear snareup bait', earth: 'roots', moss: 'moss study', pick: 'stones',
  water: 'fill', wash: 'wash', net: 'check netup', tipup: 'tipup tipup-pull', search: 'seek lodge bcheck back', gear: 'shoulder shoulder-wood setdown unshoulder photo', clothes: 'coat tuck tucked sleep', haul: 'drag', harp: 'harmonica',
};
const FAMILY = new Map<string, string>(Object.entries(LISTS).flatMap(([f, ids]) => ids.split(' ').filter(Boolean).map((id) => [id, f] as const)));
/** Which of these a job is, with this tool in your hand. */
export function familyOf(job: string, tool?: string): string | null {
  if (job === 'fell' || job === 'snag') return tool === 'saw' ? 'saw' : tool === 'hatchet' ? 'hatchet' : 'axe';
  if (job === 'deadfall' && tool === 'hatchet') return 'hatchet';
  if (job === 'check' && under === 'snare') return 'plants';
  if (job === 'work' && under) return FAMILY.get(`build-${under}`) ?? 'build';
  return FAMILY.get(job) ?? (job.startsWith('build-') ? 'build' : null);
}
/** What the job is done to, if it's something standing there; and that you've no pot or pan for it: meat on a stick only spits. */
let under: string | null = null, bare = false;

/** Play what these say, each its own way. False if there's nothing recorded for any of them. */
function all(list: Heard[], c: Pick<Cue, 'k' | 'at'>, late = 0): boolean {
  let some = false; const k = 0.45 + 0.55 * Math.min(1, c.k ?? 1);
  for (const { of, gain, odds = 1, ...more } of list) { if (Math.random() > odds) { some = true; continue; } if (rec(of, { ...more, gain: gain * k, at: c.at ?? more.at, late: (more.late ?? 0) + late })) some = true; }
  return some;
}
/** What a movement that has no sound of its own in that kind of work is most like; and whatever the work, a hand's sleeve is heard. */
const LIKE: Partial<Record<Moment, Moment[]>> = { grab: ['reach'], reach: ['grab'], push: ['pull', 'reach'], pull: ['push', 'reach'], place: ['grab', 'reach'], dig: ['reach'], strike: ['place', 'reach'] };
const HANDS: Family = { reach: REACH, grab: [h('cloth', 0.04)], place: [h('cloth', 0.045)], shift: SHIFT };
/** How loud a recording is that's asked for by its own name (`say`). */
const LOUD: Record<string, number> = { chew: 0.05, crunch: 0.05, gulp: 0.045, drink: 0.07, paper: 0.04, camera: 0.09, zip: 0.05, bed: 0.08, breathcalm: 0.03, latch: 0.07, knock: 0.1, bowdraw: 0.08, bowshot: 0.12, rubber: 0.08, match: 0.08, crust: 0.08, twig: 0.05, splash: 0.1, flop: 0.09, icecrack: 0.09, rock: 0.12, axe: 0.29, clack: 0.2 };
for (const f of Object.values(JOBS)) for (const d of Object.values(f)) if (Array.isArray(d)) for (const x of d) LOUD[x.of] ??= x.gain;
export const loudOf = (say: string): number | undefined => LOUD[say];
/** One movement of a job. Silent for any that has no sound of its own. */
export function foley(c: Cue) {
  if (!on()) return;
  const cut = knifeWork(c.job);
  if (c.say) { rec(c.say, { gain: (LOUD[c.say] ?? 0.05) * (c.k ?? 1), at: c.at, echo: c.at ? undefined : 0.02 }); return; }
  if (c.icy && (c.what === 'strike' || c.what === 'pull' || c.what === 'push' || c.what === 'reach')) return frozenCut();
  if (cut) { if (c.what === 'shift') all(SHIFT, c); else if (c.what === 'grab' || c.what === 'place') all([h('cloth', 0.03)], c); else stroke(cut); return; }
  const f = familyOf(c.job, c.tool), F = f ? JOBS[f] : HANDS, near = (LIKE[c.what] ?? []).find((m) => F[m]), does = F[c.what] ?? (near && f ? F[near] : undefined) ?? HANDS[c.what]; if (!does || (bare && (f === 'pot' || f === 'dough'))) return;
  if ((typeof does === 'function' ? does(c) : all(does, c)) || c.what === 'free' || c.what === 'shift' || c.what === 'grab' || (c.what === 'swing' && f !== 'cast')) return;
  const made = workFor(c.job, c.tool)?.sound; if (made) sound.work(made, c.edge ?? 60); // nothing recorded for it (yet)
}

/** What a job's own functions play. */
const ALSO: Record<string, string[]> = { axe: ['tree', 'axe'], hatchet: ['chop'], ice: ['icechop'], haul: ['drag', 'cloth'] };
/** Heard as a whole, below or on the fire, and not by strokes. */
const WHOLE = new Set(['sleep', 'tucked', 'coat', 'photo', 'render', 'shoulder', 'drink-raw']);
/** Food frozen hard with no fire to thaw it is gnawed at, which has its own sound (#294). */
const stone = (a: Pick<Action, 'label'>, g: Game) => FREEZES.some((k) => frozen(g, k) && a.label === `Eat ${RESOURCES[k].name.toLowerCase()}`) && !byFire(g);
/**
 * A job begins: what's heard over the whole of it, by your body more than by your hands' beat: getting down to it, first. `secs`: how long
 * it's shown for; `pose`: how; 'own' for one with a movement of its own (acts.ts), which says when each thing is heard; or null for a job that isn't
 * drawn, which is then heard at a quiet pace of its own.
 */
export function begun(a: Pick<Action, 'id' | 'label' | 'st' | 'tool'>, g: Game, secs: number, pose: Pose | 'own' | null = null, says: string[] = []) {
  under = g.s.structures.find((o) => o.id === a.st)?.type ?? null; if (!under && a.id === 'work') under = g.s.structures.find((o) => !o.built && Math.hypot(o.x + 0.5 - g.s.x, o.y + 0.5 - g.s.y) < 2.5)?.type ?? null;
  bare = !g.has('pot') && !g.has('pan');
  if (!on()) return;
  if (says.length) void ready(says.flatMap(takesOf)).catch(() => {});
  const quiet = { echo: 0, claim: false }, f = familyOf(a.id, a.tool), F = f ? JOBS[f] : null;
  if (F) {
    // Unpacked before the first of them falls due.
    void ready([...ALSO[f!] ?? [], ...Object.values(F).flatMap((d) => (Array.isArray(d) ? d.map((x) => x.of) : []))].flatMap(takesOf)).catch(() => {});
    const own = F.place ?? F.pull ?? F.reach;
    if (pose === null && !WHOLE.has(a.id) && Array.isArray(own)) for (let t = 0.25; t < secs - 0.4; t += any(1.0, 1.35)) all(own, {}, t);
  }
  if (pose === 'kneel' || pose === 'bend' || pose === 'lash') all(SHIFT, {}, 0.02);
  if (pose !== 'own') switch (a.id) {
    case 'eat': case 'tucked': {
      if (stone(a, g)) return;
      const dry = /dried|jerky|salted|hardtack|trail mix|root/i.test(a.label); let t = 0.05;
      for (let i = 0; i < 4; i++, t += any(0.36, 0.5)) rec(dry && i < 2 ? 'crunch' : 'chew', { ...quiet, gain: 0.05, late: t });
      rec('gulp', { ...quiet, gain: 0.045, late: t + 0.1 }); return;
    }
    case 'drink': rec('drink', { ...quiet, gain: 0.07, late: 0.05 }); return;
    case 'drink-raw': rec('fill', { ...quiet, gain: 0.08, secs: 0.7 }); rec('drink', { ...quiet, gain: 0.07, late: 0.5 }); return;
    case 'sleep': rec('bed', { ...quiet, gain: 0.08, late: 0.1 }); rec('bed', { ...quiet, gain: 0.05, late: any(1.2, 1.5) }); rec('breathcalm', { ...quiet, gain: 0.03, late: any(1.9, 2.1) }); return;
    case 'write': case 'cards': for (let t = 0.05; t < Math.max(0.6, secs - 0.4); t += any(0.55, 0.9)) rec('paper', { ...quiet, gain: a.id === 'cards' ? 0.05 : 0.035, late: t }); return;
    case 'photo': rec('camera', { ...quiet, gain: 0.09, late: Math.max(0.1, secs - 0.3) }); return;
    case 'coat': rec('zip', { ...quiet, gain: 0.05, late: 0.3 }); return;
    case 'shoulder': rec('rummage', { ...quiet, gain: 0.08, late: 0.1 }); if (secs > 1.2) rec('rummage', { ...quiet, gain: 0.07, late: any(0.8, 1.1) }); rec('buckle', { ...quiet, gain: 0.04, late: Math.max(0.5, secs - 0.35) }); return;
  }
}

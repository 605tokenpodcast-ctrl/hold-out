import { AMB_VOICE, CALL_VOICE, type Kit } from '../../src/ui/voices';
import { iceState } from '../../src/sim/climate';
import type { Game } from '../../src/sim/game';
import { Tile } from '../../src/sim/world';
import { sound, type Drone, type Sound } from '../../src/ui/sound';
import { LIMP_SOFT, squelch, type FireMix, type SLIDE, type Surface } from '../../src/ui/sound-mix';
import type { WorkSound } from '../../src/game/work-look';
import { another, bed, clipOf, fetchClips, fetchMore, going, have, howMany, play, rec, takesOf, unpacked, type Play } from './clips';

/**
 * Real recordings for the 3D game (public domain, CC0 and CC BY 3.0; ../art/CREDITS.md and CREDITS-foley.md). The shared
 * sound code decides what is heard, when, from where and how loud, for both games; here its made-up voices are
 * handed recordings to play instead. Anything without a recording, or before they have loaded, or in a browser
 * that can't read them, keeps the voice made in code.
 */
type At = { x: number; y: number };
type Ride = 'boat' | 'heli' | 'plane';
type Voice = (k: Kit, out: AudioNode, t: number) => void;
/** What this reaches into the shared Sound for: private there, so tests/sounds.check.ts holds the names in step. */
export interface Inside {
  ctx: AudioContext | null; enabled: boolean; fx: GainNode; gust: GainNode; amb: GainNode; fireOut: AudioNode; fxWorld: AudioNode;
  windFilter: BiquadFilterNode; windGain: GainNode; rainGain: GainNode; roarGain: GainNode;
  fire: FireMix; fireLevel: number; crackleTimer: number; engineOut: { out: GainNode; srcs: AudioScheduledSourceNode[] } | null;
  heard: { v: string; pan: number; gain: number }[];
  init(): void; claim(ms: number): boolean; mark(v: string): void; place(at: At | null, reach?: number, level?: number, bus?: 'amb' | 'fx'): AudioNode;
  update: Sound['update']; silence(): void; work(kind: WorkSound, edge: number): void; step(surface: Surface, soft?: boolean, wet?: number): void; walk(g: Game, soft: boolean, drags: keyof typeof SLIDE | null): void; slide(how: keyof typeof SLIDE): void; rainLevel: number;
  engine(kind: Ride, secs: number, leaving?: boolean): void; stopEngine(): void; drone(kind: Ride, label?: string): Drone | null;
  crackle(): void; drops(): void; dropTimer: number; boom(level: number): void; loon(at?: At | null): void; wolves(level: number, at?: At | null): void;
}
/** The shared Sound's own members this counts on. */
export const FIELDS = ['fire', 'fireLevel', 'crackleTimer', 'engineOut', 'heard', 'rainLevel'] as const;
export const METHODS = ['init', 'claim', 'mark', 'place', 'update', 'silence', 'work', 'step', 'walk', 'engine', 'stopEngine', 'drone', 'crackle', 'boom', 'loon', 'wolves'] as const;

const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const near = (v: number) => v * (0.96 + Math.random() * 0.08); // no two calls quite alike

/** Set a recording going round and round into `out`: only the rides, which are unpacked from the start. */
function round(ctx: BaseAudioContext, name: string, out: AudioNode, gain: number, rate = 1): AudioBufferSourceNode {
  const { buf, loop } = clipOf(name)!, src = ctx.createBufferSource(), g = ctx.createGain(), [a, b] = loop ?? [0, buf.duration];
  src.buffer = buf; src.loop = true; src.loopStart = a; src.loopEnd = b; src.playbackRate.value = rate;
  g.gain.value = gain; src.connect(g).connect(out); src.start(0, a + Math.random() * (b - a));
  return src;
}

/** #280: wood on wood, recorded, slowed to `rate` so that it's heavier, into `out` at time t. False if it isn't here to play. */
export function clack(ctx: BaseAudioContext, out: AudioNode, t: number, gain: number, rate: number): boolean {
  if (!have('clack1')) return false;
  play(ctx, another('clack')!, out, t, { gain, rate: near(rate) }); return true;
}

/** Which kinds of recording (clips.ts) stand in for each made-up voice, and how loud. The first of `of` that there is, or any of them where `any`. */
type Take = { of: string[]; any?: true; gain: number; rate?: number } & Pick<Play, 'from' | 'secs'>;
export const AMB: Partial<Record<keyof typeof AMB_VOICE, Take>> = {
  song: { of: ['song', 'kinglet', 'crossbill'], any: true, gain: 0.1 }, chickadee: { of: ['feebee', 'dee', 'nuthatch'], any: true, gain: 0.085 },
  woodpecker: { of: ['drum', 'tap', 'flicker'], any: true, gain: 0.11 }, geese: { of: ['geese', 'swan'], any: true, gain: 0.17 }, squirrel: { of: ['squirrel'], gain: 0.13 },
  raven: { of: ['raven'], gain: 0.135 }, jay: { of: ['jay'], gain: 0.085 }, grouse: { of: ['grouse'], gain: 0.6 },
  ptarmigan: { of: ['ptarmigan'], gain: 0.13 }, gull: { of: ['gull'], gain: 0.1 }, pop: { of: ['clack'], gain: 0.35, rate: 0.7 },
  plop: { of: ['plop'], gain: 0.1 }, drip: { of: ['drip'], gain: 0.06 }, rattle: { of: ['twig'], gain: 0.05, rate: 1.1 },
};
export const CALLS: Partial<Record<keyof typeof CALL_VOICE, Take>> = {
  owl: { of: ['greathorn', 'owl'], any: true, gain: 0.22 }, eagle: { of: ['eagle'], gain: 0.16 }, fox: { of: ['fox'], gain: 0.17 }, tremolo: { of: ['loon'], gain: 0.22 },
  otter: { of: ['otter'], gain: 0.19 }, huff: { of: ['huff', 'grunt', 'beartooth'], any: true, gain: 0.25 }, yip: { of: ['fox'], gain: 0.14, rate: 1.15, secs: 2.4 }, wolfyip: { of: ['yips', 'wolfgrowl'], any: true, gain: 0.16 },
  growl: { of: ['wolverine'], gain: 0.18, rate: 1.1 }, howl: { of: ['howllone', 'wolf'], any: true, gain: 0.19 },
  moose: { of: ['brushbig'], gain: 0.3 }, grunt: { of: ['moosebull'], gain: 0.3 }, cow: { of: ['moosecow'], gain: 0.24 }, snort: { of: ['snort'], gain: 0.25 }, brush: { of: ['brushbig', 'brushsmall'], any: true, gain: 0.22 },
  hare: { of: ['brushsmall'], gain: 0.2 }, chitter: { of: ['marten'], gain: 0.2 }, flush: { of: ['wings'], gain: 0.26 }, snap: { of: ['twig', 'snap'], any: true, gain: 0.26 }, crack: { of: ['snap', 'branch'], any: true, gain: 0.3 },
};
/** The kind of recording a voice plays now, if there is one. */
export const kindFor = (take: Take): string | null => { const all = take.of.filter((k) => takesOf(k).length); return all.length ? (take.any ? pick(all) : all[0]) : null; };
const voice = (take: Take, made: Voice): Voice => (k, out, t) => {
  const kind = kindFor(take); if (!kind) return made(k, out, t);
  play(k.ctx, another(kind)!, out, t, { gain: take.gain, rate: near(take.rate ?? 1), from: take.from, secs: take.secs });
};

/** An outboard, a helicopter or a bush plane: each a loop, with how loud it is at its closest. */
const RIDE: Record<Ride, number> = { boat: 0.4, heli: 0.47, plane: 0.7 };

/** Snow underfoot: higher and brighter in hard cold, dull and heavy near the thaw, and loud and sharp where a crust breaks at the edges. */
export const SNOW: Partial<Record<Surface, { gain: number; rate: number; top: number }>> = {
  squeak: { gain: 0.075, rate: 1.16, top: 14000 }, snow: { gain: 0.085, rate: 1, top: 12000 }, slush: { gain: 0.1, rate: 0.82, top: 2600 },
  crust: { gain: 0.125, rate: 1.3, top: 16000 },
  // Slowed down, a crunch is a long shove: to the thighs in deep snow, and less of one under a snowshoe.
  wade: { gain: 0.13, rate: 0.55, top: 1700 }, shoes: { gain: 0.105, rate: 0.78, top: 5200 },
};
/** And everything else you walk on, by its own recordings: what's under the sole, and what else goes with it, some of it only now and then. */
type Sole = { of: string; gain: number; rate?: number; top?: number }; type Under = Sole & { also?: (Sole & { odds: number })[] };
export const GROUND: Partial<Record<Surface, Under>> & Record<'boards' | 'earth' | 'water', Under> = {
  forest: { of: 'leaf', gain: 0.07, also: [{ of: 'dirt', gain: 0.045, odds: 1, rate: 0.85, top: 900 }, { of: 'twig', gain: 0.035, odds: 0.07 }] },
  grass: { of: 'grass', gain: 0.075, also: [{ of: 'dirt', gain: 0.04, odds: 1, rate: 0.85, top: 900 }] },
  // Nobody has recorded a good step in sand: bare earth, slowed and with its edge off, and a pebble in it here and there.
  sand: { of: 'dirt', gain: 0.075, rate: 0.88, top: 3000, also: [{ of: 'gravel', gain: 0.03, odds: 0.3, rate: 1.1 }] }, rock: { of: 'rock', gain: 0.085, also: [{ of: 'gravel', gain: 0.03, odds: 0.25 }] },
  bog: { of: 'bog', gain: 0.095 }, ice: { of: 'ice', gain: 0.085 }, thinice: { of: 'ice', gain: 0.09, rate: 1.12, also: [{ of: 'icethin', gain: 0.1, odds: 0.75 }] }, thindeep: { of: 'ice', gain: 0.1, rate: 0.9, also: [{ of: 'icethin', gain: 0.13, odds: 1, rate: 0.85 }] },
  squeak: { of: 'cold', gain: 0.085 }, crust: { of: 'crust', gain: 0.13 }, wade: { of: 'deep', gain: 0.12 },
  // A cabin's floor of split logs, the bare ground in any other shelter, and a creek or the lake's edge while they're open.
  boards: { of: 'board', gain: 0.09, also: [{ of: 'boardcreak', gain: 0.03, odds: 0.08 }] }, earth: { of: 'dirt', gain: 0.06 }, water: { of: 'wade', gain: 0.1 },
};
/** Dry leaves and grass crackle; in the rain they don't. */
const LITTER = new Set(['leaf', 'grass', 'twig']);
let hurry = 0;
/** How far from a walk to a run you are, 0..1: a foot comes down harder. */
export const quicken = (run: number) => { hurry = run; };
/** One foot down on this. False if there's no recording of it. */
function sole(what: keyof typeof GROUND, soft: boolean): boolean {
  const G = GROUND[what]; if (!G) return false;
  const less = (soft ? LIMP_SOFT : 1) * (1 + 0.4 * hurry), late = soft ? 0.06 : 0, wet = (sound as unknown as Inside).rainLevel > 0;
  const one = (o: Sole, more: number, after: number, claim: boolean) => { const dull = wet && LITTER.has(o.of); return rec(o.of, { gain: o.gain * less * more * (dull ? 0.7 : 1), rate: (o.rate ?? 1) * (1 + 0.05 * hurry), lp: dull ? 2800 : o.top, late: late + after, vary: 0.22, stray: 0.05, echo: 0.05, claim }); };
  if (!one(G, 1, 0, true)) return false;
  for (const o of G.also ?? []) if (Math.random() < o.odds) one(o, o.odds < 1 ? 0.5 + Math.random() : 1, o.odds < 1 ? 0.03 + Math.random() * 0.05 : 0, false);
  return true;
}
/** A step in under a roof of your own: on a cabin's boards, or on the ground. `wet`: soaked boots squelch as well. */
export function stepIn(boards: boolean, soft: boolean, wet: number) {
  const s = sound as unknown as Inside; if (!sole(boards ? 'boards' : 'earth', soft)) return s.step('forest', soft, wet);
  if (wet > 0) wetStep(soft, wet);
}
let wetStep: (soft: boolean, wet: number) => void = () => {};

/** The hunt's own (stalk.ts), and a job's beat where it says no more than what it is. */
type Beat = Take1 & { then?: Take1 }; type Take1 = { of: string; gain: number; late?: number; rate?: number; echo?: number };
const WORK: Partial<Record<WorkSound, Beat>> = {
  bowstring: { of: 'bowshot', gain: 0.24, echo: 0.15, then: { of: 'arrowfly', gain: 0.05, late: 0.05 } }, rubber: { of: 'rubber', gain: 0.13, echo: 0.1 }, strike: { of: 'arrowhit', gain: 0.13, echo: 0.3 }, hit: { of: 'arrowhit', gain: 0.17, rate: 0.75, echo: 0.2 },
  gather: { of: 'cloth', gain: 0.05, echo: 0 }, saw: { of: 'sawpush', gain: 0.13 }, sharpen: { of: 'whet', gain: 0.09, echo: 0 }, cast: { of: 'cast', gain: 0.09, then: { of: 'plop', gain: 0.09, late: 0.75, echo: 0.2 } },
};

/** The loudest a drop outside gets, right beside you: well under half of the drip through a roof (sound.ts dripIn). */
export const DRIP = 0.035;
/** #207: a drop of meltwater coming down outside, at `at` in tiles: a small light tick, higher and shorter than the drip through a roof. */
export function dripOutside(at: At) {
  const s = sound as unknown as Inside, ctx = s.ctx;
  if (!ctx || !s.enabled || ctx.state !== 'running' || !s.claim(150)) return;
  const out = s.place(at, 3), t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), f = 1300 + Math.random() * 800;
  s.mark('drip-out');
  o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.03);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(DRIP * (0.5 + Math.random() * 0.5), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0003, t + 0.08);
  o.connect(g).connect(out); o.start(t); o.stop(t + 0.1);
}

/** Snow let go by a bough, breaking on another or landing (clumps.ts): a soft thump, and only close by. `big` 0..1. */
export function clumpDown(at: At, big: number) { rec('snowslump', { gain: 0.09 * big, rate: 1.35 - 0.25 * big, stray: 0.12, at, reach: 4 }); }

/** One blow of an axe or a hatchet; false if there's no recording of it. A keen edge bites with a crack; a dull one thuds: lower, and with the top taken off. Into a tree that's still standing it's another sound than into a billet. */
export function chop(tool: 'axe' | 'hatchet', edge: number, tree = false): boolean {
  const dull = edge < 50 ? 1 - edge / 50 : 0, lp = 12000 - 10500 * dull, green = tree && tool === 'axe' && takesOf('tree').length > 0;
  return tool === 'axe' ? rec(green ? 'tree' : 'axe', { gain: 0.29, rate: 0.96 - 0.15 * dull, lp, echo: 0.6, claim: false }) : rec('chop', { gain: 0.29, rate: 1.05 - 0.15 * dull, lp, echo: 0.45, claim: false });
}

let done = false;
/** Hand the shared sound its recordings. Called once, before the first tap wakes the sound. */
export function useRecordings() {
  if (done) return;
  done = true;
  for (const k of Object.keys(AMB) as (keyof typeof AMB_VOICE)[]) AMB_VOICE[k] = voice(AMB[k]!, AMB_VOICE[k]);
  for (const k of Object.keys(CALLS) as (keyof typeof CALL_VOICE)[]) CALL_VOICE[k] = voice(CALLS[k]!, CALL_VOICE[k]);

  const s = sound as unknown as Inside;
  const made = Object.fromEntries(METHODS.map((m) => [m, (s[m] as (...a: unknown[]) => unknown).bind(s)])) as unknown as Pick<Inside, typeof METHODS[number]>;
  const ready = () => !!s.ctx && s.enabled && s.ctx.state === 'running' && howMany() > 0;
  Object.assign(sound, { recorded: howMany, unpacked, beds: going }); // for the browser test
  let bedded = false;

  /** The fire's low roar: a recording behind the same volume knob the game already turns. */
  const roar = () => {
    const ctx = s.ctx; if (!ctx || bedded || !have('roar')) return;
    bedded = true; const old = s.roarGain, g = ctx.createGain(); g.gain.value = 0; g.connect(s.fireOut); old.gain.setTargetAtTime(0, ctx.currentTime, 0.4); window.setTimeout(() => old.disconnect(), 3000); s.roarGain = g;
  };
  s.init = () => {
    made.init();
    if (s.ctx) void fetchClips(roar);
  };
  // A finger going down doesn't let a phone's sound start; coming up again it does. The shared code only listens for the first, and would wait for another tap.
  for (const up of ['pointerup', 'touchend', 'click']) window.addEventListener(up, () => { if (s.enabled && s.ctx && s.ctx.state !== 'running') void s.ctx.resume(); }, { capture: true, passive: true });
  s.update = (g, playing, view) => {
    if (playing && s.ctx && s.enabled) void fetchMore();
    made.update(g, playing, view);
    if (!s.ctx || !bedded || !s.enabled) return;
    // The small crackle under the pops: all of it on a good fire, a little on a dying one, which ticks and hisses; none off cold coals.
    const f = s.fire, live = f.popGain * (f.sharp ? f.popEvery < 1000 ? 0.25 : 0 : 1), low = f.sharp ? f.popGain * 0.4 : 0;
    // Under a roof with a chimney it draws: less of an open crackle, and the pull of the flue.
    const flue = !!view?.inside && have('stove') && g.shelterHere()?.type === 'cabin';
    bed('roar', f.roar > 0 ? (flue ? 1.3 : 1.7) : 0, { to: s.roarGain, wide: 0.25 }); bed('stove', flue ? 0.22 * live : 0, { to: s.fireOut, wide: 0.3 }); bed('crackle', live * (flue ? 0.26 : 0.4), { to: s.fireOut, wide: 0.3, secs: 0.6 }); bed('embers', low, { to: s.fireOut, wide: 0.25, secs: 0.8 });
  };
  s.silence = () => { made.silence(); for (const k of ['stove', 'crackle']) bed(k, 0, { to: s.fireOut, secs: 0.5 }); bed('embers', 0, { to: s.fireOut, secs: 0.5 }); };

  s.crackle = () => {
    if (!s.fireLevel || !ready() || !takesOf('pop').length) return made.crackle();
    const m = s.fire;
    if (s.claim(200)) play(s.ctx!, another('pop')!, s.fireOut, s.ctx!.currentTime, { gain: m.popGain * (0.1 + Math.random() ** 2 * 0.4), rate: 0.75 + Math.random() * 0.6 });
    // The recorded crackle already carries the small ones, so the big ones can come further apart. Now and then the wood settles.
    if (!m.sharp && Math.random() < 0.02) rec('settle', { gain: 0.32 * m.popGain, out: s.fireOut, echo: 0 });
    s.crackleTimer = window.setTimeout(() => s.crackle(), Math.max(m.sharp ? 0 : 450, m.popEvery) * (0.3 + Math.random() * 1.4));
  };
  s.work = (kind, edge) => {
    if (!ready()) return made.work(kind, edge);
    const own = WORK[kind]; if (own && rec(own.of, own)) { if (own.then && Math.random() < 0.8) rec(own.then.of, own.then); return; }
    if (!['axe', 'hatchet', 'log', 'knock'].includes(kind)) return made.work(kind, edge);
    const ctx = s.ctx!, t = ctx.currentTime;
    if (kind === 'axe' || kind === 'hatchet') { if (!chop(kind, edge)) made.work(kind, edge); return; }
    if (!have('clack3')) return made.work(kind, edge);
    if (kind === 'log') { play(ctx, 'clack1', s.fx, t, { gain: 0.3, rate: near(0.7) }); play(ctx, 'clack3', s.fx, t + 0.12, { gain: 0.17, rate: near(0.8) }); return; }
    play(ctx, another('clack')!, s.fx, t, { gain: 0.2, rate: near(0.95) });
  };
  let foot = ''; wetStep = (soft, wet) => made.step('bog', soft, wet);
  s.step = (surface, soft = false, wet = 0) => {
    const G = GROUND[surface], own = G && takesOf(G.of).length > 0, snow = SNOW[surface];
    if (!ready() || (!own && !(snow && takesOf('snow').length))) return made.step(surface, soft, wet);
    if (wet > 0) made.step(surface, soft, wet); // soaked boots squelch as well
    if (own) { sole(surface, soft); return; }
    if (!s.claim(350)) return;
    const ctx = s.ctx!, f = ctx.createBiquadFilter(), S = snow!; f.type = 'lowpass'; f.frequency.value = S.top; f.connect(s.fx);
    foot = another('snow') ?? foot; // never the same one twice running
    play(ctx, foot, f, ctx.currentTime + (soft ? 0.06 : 0), { gain: S.gain * (0.85 + Math.random() * 0.3) * (soft ? LIMP_SOFT : 1) * (1 + 0.3 * hurry), rate: near(S.rate) });
  };
  s.walk = (g, soft, drags) => {
    const t = g.tileAt(g.tx, g.ty), wet = squelch(g.s.survivor.wetness);
    if (!ready() || !(t === Tile.Water || t === Tile.Deep || t === Tile.Creek) || iceState(g.season) !== 'open' || !sole('water', soft)) return made.walk(g, soft, drags);
    if (wet > 0) wetStep(soft, wet); if (drags) s.slide(drags);
  };
  s.loon = (at = null) => {
    if (!ready() || !takesOf('loon').length) return made.loon(at);
    const out = s.place(at, 22); s.mark('loon');
    play(s.ctx!, another('loon')!, out, s.ctx!.currentTime + 0.1, { gain: 0.35, rate: near(1) });
  };
  s.wolves = (level, at = null) => {
    const kind = ready() ? kindFor({ of: ['wolves', 'wolfpack'], any: true, gain: 1 }) : null; if (!kind) return made.wolves(level, at);
    const out = s.place(at, Infinity); s.mark('wolves');
    play(s.ctx!, another(kind)!, out, s.ctx!.currentTime + 0.1, { gain: 0.25 * level, rate: near(1) });
  };
  s.boom = (level) => {
    if (!ready() || !takesOf('boom').length) return made.boom(level);
    // From somewhere out on the ice, and across it to the far shore and back. Now and then it sings instead.
    const a = Math.random() * 6.28, m = s as unknown as { px: number; py: number }, kind = takesOf('icecrack').length && Math.random() < 0.45 ? 'icecrack' : 'boom', at = { x: m.px + Math.cos(a) * 12, y: m.py + Math.sin(a) * 12 };
    play(s.ctx!, another(kind)!, s.place(at, Infinity), s.ctx!.currentTime, { gain: (kind === 'boom' ? 0.5 : 0.3) * level, rate: near(0.92) }); s.mark('boom');
  };

  s.engine = (kind, secs, leaving = false) => {
    if (!ready() || !clipOf(kind)) return made.engine(kind, secs, leaving);
    s.stopEngine();
    // In, over you and idling down once it's there; or away. The pitch drops as it slows or passes.
    const ctx = s.ctx!, t = ctx.currentTime, end = t + secs, out = ctx.createGain(), peak = RIDE[kind]; out.connect(s.fx);
    out.gain.setValueAtTime(0.0001, t);
    if (leaving) { out.gain.linearRampToValueAtTime(peak, t + 0.3); out.gain.exponentialRampToValueAtTime(0.0005, end); } else {
      out.gain.exponentialRampToValueAtTime(peak, t + secs * 0.5);
      out.gain.setTargetAtTime(peak * 0.45, t + secs * 0.6, 0.6); out.gain.setTargetAtTime(0.0001, end - 0.5, 0.2);
    }
    const src = round(ctx, kind, out, 1);
    src.playbackRate.setValueAtTime(1.08, t); src.playbackRate.linearRampToValueAtTime(leaving ? 0.86 : 0.92, end); src.stop(end + 0.3);
    s.engineOut = { out, srcs: [src] };
    s.heard.push({ v: `engine:${kind}`, pan: 0, gain: peak }); if (s.heard.length > 40) s.heard.shift();
  };
  s.drone = (kind, label = 'visit') => {
    if (!ready() || !clipOf(kind)) return made.drone(kind, label);
    // Far off only the low of it carries: a lowpass that opens as it comes near.
    const ctx = s.ctx!, peak = RIDE[kind], out = ctx.createGain(), far = ctx.createBiquadFilter(), pan = ctx.createStereoPanner();
    out.gain.value = 0.0001; far.type = 'lowpass'; far.frequency.value = 300; far.Q.value = 0.5; out.connect(far).connect(pan).connect(s.fx);
    const src = round(ctx, kind, out, 1);
    let stopped = false, last = { gain: 0, pan: 0 };
    const note = (side: number, gain: number) => { s.heard.push({ v: `drone:${label}:${kind}`, pan: side, gain: gain * peak }); if (s.heard.length > 40) s.heard.shift(); };
    note(0, 0);
    return {
      set(gain, side, bright) {
        if (stopped) return;
        const now = ctx.currentTime;
        out.gain.setTargetAtTime(Math.max(0.0001, gain * peak), now, 0.15); pan.pan.setTargetAtTime(side, now, 0.2);
        far.frequency.setTargetAtTime(300 + 7000 * bright * bright, now, 0.3); src.playbackRate.setTargetAtTime(0.92 + 0.12 * bright, now, 0.5);
        if (Math.abs(gain - last.gain) > 0.1 || Math.abs(side - last.pan) > 0.3) { last = { gain, pan: side }; note(side, gain); }
      },
      stop() {
        if (stopped) return;
        stopped = true;
        const now = ctx.currentTime;
        out.gain.cancelScheduledValues(now); out.gain.setTargetAtTime(0.0001, now, 0.15); src.stop(now + 0.8);
      },
    };
  };
}

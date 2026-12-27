import { AMB_VOICE, CALL_VOICE, type Kit } from '../../src/ui/voices';
import { sound, type Drone, type Sound } from '../../src/ui/sound';
import { LIMP_SOFT, type FireMix, type Surface } from '../../src/ui/sound-mix';
import type { WorkSound } from '../../src/game/work-look';
import file from './art/sounds.bin?url';
import { packed } from './packed';

/**
 * Real recordings for the 3D game (public domain and CC0; ../art/CREDITS.md). The shared
 * sound code decides what is heard, when, from where and how loud, for both games; here its made-up voices are
 * handed recordings to play instead. Anything without a recording, or before they have loaded, or in a browser
 * that can't read them, keeps the voice made in code.
 */
type At = { x: number; y: number };
type Ride = 'boat' | 'heli' | 'plane';
type Voice = (k: Kit, out: AudioNode, t: number) => void;
interface Clip { buf: AudioBuffer; loop?: [number, number] }

/** What this reaches into the shared Sound for: private there, so tests/sounds.check.ts holds the names in step. */
export interface Inside {
  ctx: AudioContext | null; enabled: boolean; fx: GainNode; gust: GainNode; amb: GainNode; fireOut: AudioNode; fxWorld: AudioNode;
  windFilter: BiquadFilterNode; windGain: GainNode; rainGain: GainNode; roarGain: GainNode;
  fire: FireMix; fireLevel: number; crackleTimer: number; engineOut: { out: GainNode; srcs: AudioScheduledSourceNode[] } | null;
  heard: { v: string; pan: number; gain: number }[];
  init(): void; claim(ms: number): boolean; mark(v: string): void; place(at: At | null, reach?: number, level?: number): AudioNode;
  update: Sound['update']; silence(): void; work(kind: WorkSound, edge: number): void; step(surface: Surface, soft?: boolean, wet?: number): void;
  engine(kind: Ride, secs: number, leaving?: boolean): void; stopEngine(): void; drone(kind: Ride, label?: string): Drone | null;
  crackle(): void; boom(level: number): void; loon(at?: At | null): void; wolves(level: number, at?: At | null): void;
}
/** The shared Sound's own members this counts on. */
export const FIELDS = ['fire', 'fireLevel', 'crackleTimer', 'engineOut', 'heard'] as const;
export const METHODS = ['init', 'claim', 'mark', 'place', 'update', 'silence', 'work', 'step', 'engine', 'stopEngine', 'drone', 'crackle', 'boom', 'loon', 'wolves'] as const;

const clips = new Map<string, Clip>();
const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const near = (v: number) => v * (0.96 + Math.random() * 0.08); // no two calls quite alike

/** Unpack sounds.bin: a table of names and lengths, then the MP3s. */
export function unpack(file: ArrayBuffer): { name: string; loop?: [number, number]; mp3: ArrayBuffer }[] {
  const n = new DataView(file).getUint32(0, true); let at = 4 + n;
  return (JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))) as { name: string; bytes: number; loop?: [number, number] }[])
    .map(({ name, bytes, loop }) => ({ name, loop, mp3: file.slice(at, at += bytes) }));
}

let coming: Promise<void> | null = null;
/** Fetch and decode them, once: only when the sound first starts, so a muted game never does. */
function load(ctx: AudioContext): Promise<void> {
  return coming ??= packed(file).then(async (bytes) => {
    // Decoded at the rate they were made at, which takes a third less memory than the speakers' own.
    let reader: BaseAudioContext = ctx;
    try { reader = new OfflineAudioContext(1, 1, 32000); } catch { /* an older browser: its own rate, then */ }
    // Handed over all together: a half-filled set would count as ready and then miss the one that's asked for.
    const read: [string, Clip][] = [];
    for (const { name, loop, mp3 } of unpack(bytes.buffer as ArrayBuffer)) read.push([name, { buf: await reader.decodeAudioData(mp3), loop }]);
    for (const [name, clip] of read) clips.set(name, clip);
  }).catch((e) => { clips.clear(); console.warn('The recorded sounds did not load; playing the made-up ones.', e); });
}

interface Play { gain?: number; rate?: number; from?: number; secs?: number }
/** Play one recording once into `out` at time t. */
function play(ctx: BaseAudioContext, name: string, out: AudioNode, t: number, { gain = 1, rate = 1, from = 0, secs }: Play = {}) {
  const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = clips.get(name)!.buf; src.playbackRate.value = rate;
  g.gain.value = gain;
  src.connect(g).connect(out);
  if (secs === undefined) { src.start(t, from); return; }
  g.gain.setValueAtTime(gain, t + secs - 0.12); g.gain.linearRampToValueAtTime(0, t + secs);
  src.start(t, from); src.stop(t + secs + 0.02);
}
/** Set a recording going round and round into `out`. */
function round(ctx: BaseAudioContext, name: string, out: AudioNode, gain: number, rate = 1): AudioBufferSourceNode {
  const { buf, loop } = clips.get(name)!, src = ctx.createBufferSource(), g = ctx.createGain(), [a, b] = loop ?? [0, buf.duration];
  src.buffer = buf; src.loop = true; src.loopStart = a; src.loopEnd = b; src.playbackRate.value = rate;
  g.gain.value = gain; src.connect(g).connect(out); src.start(0, a + Math.random() * (b - a));
  return src;
}

/** #280: wood on wood, recorded, slowed to `rate` so that it's heavier, into `out` at time t. False if it isn't here to play. */
export function clack(ctx: BaseAudioContext, out: AudioNode, t: number, gain: number, rate: number): boolean {
  if (!clips.size) return false;
  const name = pick(['clack1', 'clack2', 'clack3']), d = clips.get(name)!.buf; let top = 0, i = 0;
  // Each has a moment of quiet before the blow, twice as long at half the speed: straight to the blow.
  const x = d.getChannelData(0); for (const v of x) top = Math.max(top, Math.abs(v)); while (Math.abs(x[i]) < top * 0.12) i++;
  play(ctx, name, out, t, { gain, rate: near(rate), from: Math.max(0, i / d.sampleRate - 0.002) }); return true;
}

/** Which recordings stand in for each made-up voice, and how loud. */
type Take = { of: string[]; gain: number; rate?: number } & Pick<Play, 'from' | 'secs'>;
export const AMB: Partial<Record<keyof typeof AMB_VOICE, Take>> = {
  song: { of: ['song1', 'song2', 'song3'], gain: 0.1 }, chickadee: { of: ['feebee1', 'feebee2'], gain: 0.085 },
  woodpecker: { of: ['flicker'], gain: 0.1 }, geese: { of: ['geese'], gain: 0.17 }, squirrel: { of: ['squirrel'], gain: 0.13 },
  raven: { of: ['raven1', 'raven2'], gain: 0.135 }, jay: { of: ['jay'], gain: 0.085 }, grouse: { of: ['grouse'], gain: 0.6 },
  ptarmigan: { of: ['ptarmigan'], gain: 0.13 }, gull: { of: ['gull'], gain: 0.1 }, pop: { of: ['clack1', 'clack3'], gain: 0.35, rate: 0.7 },
};
export const CALLS: Partial<Record<keyof typeof CALL_VOICE, Take>> = {
  owl: { of: ['owl'], gain: 0.22 }, eagle: { of: ['eagle'], gain: 0.16 }, fox: { of: ['fox'], gain: 0.17 }, tremolo: { of: ['loon1', 'loon2', 'loon3'], gain: 0.22 },
  otter: { of: ['otter'], gain: 0.19 }, huff: { of: ['huff'], gain: 0.25 }, yip: { of: ['fox'], gain: 0.14, rate: 1.15, secs: 2.4 }, wolfyip: { of: ['yips'], gain: 0.16 },
  growl: { of: ['growl'], gain: 0.4, rate: 1.25 }, howl: { of: ['wolf'], gain: 0.19 },
};
const voice = (take: Take, made: Voice): Voice => (k, out, t) => {
  if (!clips.has(take.of[0])) return made(k, out, t);
  play(k.ctx, pick(take.of), out, t, { gain: take.gain, rate: near(take.rate ?? 1), from: take.from, secs: take.secs });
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
const STEPS = Array.from({ length: 10 }, (_, i) => `snow${i + 1}`);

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

let done = false;
/** Hand the shared sound its recordings. Called once, before the first tap wakes the sound. */
export function useRecordings() {
  if (done) return;
  done = true;
  for (const k of Object.keys(AMB) as (keyof typeof AMB_VOICE)[]) AMB_VOICE[k] = voice(AMB[k]!, AMB_VOICE[k]);
  for (const k of Object.keys(CALLS) as (keyof typeof CALL_VOICE)[]) CALL_VOICE[k] = voice(CALLS[k]!, CALL_VOICE[k]);

  const s = sound as unknown as Inside;
  const made = Object.fromEntries(METHODS.map((m) => [m, (s[m] as (...a: unknown[]) => unknown).bind(s)])) as unknown as Pick<Inside, typeof METHODS[number]>;
  const ready = () => !!s.ctx && s.enabled && s.ctx.state === 'running' && clips.size > 0;
  Object.assign(sound, { recorded: () => clips.size }); // for the browser test
  let bed: { breeze: GainNode; gale: GainNode; crackle: GainNode } | null = null;

  /** The wind, rain and fire that never stop: a recording behind the same volume knob the game already turns. */
  const beds = () => {
    const ctx = s.ctx;
    if (!ctx || bed || !clips.size) return;
    const knob = (to: AudioNode, value = 0) => { const g = ctx.createGain(); g.gain.value = value; g.connect(to); return g; };
    const swap = (which: 'windGain' | 'rainGain' | 'roarGain', to: AudioNode) => {
      const old = s[which]; old.gain.setTargetAtTime(0, ctx.currentTime, 0.4); window.setTimeout(() => old.disconnect(), 3000);
      return (s[which] = knob(to));
    };
    const wind = swap('windGain', s.gust), rain = swap('rainGain', s.amb), roar = swap('roarGain', s.fireOut);
    bed = { breeze: knob(wind, 1), gale: knob(wind), crackle: knob(s.fireOut) };
    // Two of each, a little apart in speed, so the ear doesn't catch them coming round.
    round(ctx, 'breeze', bed.breeze, 1.4); round(ctx, 'breeze', bed.breeze, 1, 0.87);
    round(ctx, 'gale', bed.gale, 1.4); round(ctx, 'gale', bed.gale, 1, 0.91);
    round(ctx, 'rain', rain, 1.25); round(ctx, 'rain', rain, 0.95, 0.89);
    round(ctx, 'roar', roar, 2); round(ctx, 'crackle', bed.crackle, 1);
  };

  s.init = () => {
    made.init();
    const ctx = s.ctx;
    if (ctx) void load(ctx).then(beds);
  };
  s.update = (g, playing, view) => {
    made.update(g, playing, view);
    const ctx = s.ctx;
    if (!ctx || !bed || !s.enabled) return;
    const t = ctx.currentTime;
    // A light air through the trees on a calm day, a real gale in a storm, and between them both.
    const k = Math.max(0, Math.min(1, (s.windFilter.frequency.value - 420) / 330)) * Math.PI / 2;
    bed.breeze.gain.setTargetAtTime(Math.cos(k), t, 1); bed.gale.gain.setTargetAtTime(Math.sin(k), t, 1);
    // The small crackle under the pops: all of it on a good fire, a little on a dying one, none off cold coals.
    bed.crackle.gain.setTargetAtTime(s.fire.popGain * (s.fire.sharp ? s.fire.popEvery < 1000 ? 0.25 : 0 : 1), t, 0.6);
  };
  s.silence = () => { made.silence(); if (s.ctx) bed?.crackle.gain.setTargetAtTime(0, s.ctx.currentTime, 0.5); };

  s.crackle = () => {
    if (!s.fireLevel || !ready()) return made.crackle();
    const m = s.fire;
    if (s.claim(200)) play(s.ctx!, pick(['pop1', 'pop2', 'pop3', 'pop4']), s.fireOut, s.ctx!.currentTime, { gain: m.popGain * (0.15 + Math.random() ** 2 * 0.55), rate: 0.75 + Math.random() * 0.6 });
    // The recorded crackle already carries the small ones, so the big ones can come further apart.
    s.crackleTimer = window.setTimeout(() => s.crackle(), Math.max(m.sharp ? 0 : 450, m.popEvery) * (0.3 + Math.random() * 1.4));
  };
  s.work = (kind, edge) => {
    if (!ready() || !['axe', 'hatchet', 'log', 'knock'].includes(kind)) return made.work(kind, edge);
    const ctx = s.ctx!, t = ctx.currentTime;
    if (kind === 'log') { play(ctx, 'clack1', s.fx, t, { gain: 0.3, rate: near(0.7) }); play(ctx, 'clack3', s.fx, t + 0.12, { gain: 0.17, rate: near(0.8) }); return; }
    if (kind === 'knock') return play(ctx, pick(['clack1', 'clack2', 'clack3']), s.fx, t, { gain: 0.2, rate: near(0.95) });
    // A keen edge bites with a crack; a dull one thuds: lower, and with the top taken off.
    const dull = edge < 50 ? 1 - edge / 50 : 0, f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 12000 - 10500 * dull; f.connect(s.fx);
    if (kind === 'axe') play(ctx, pick(['axe1', 'axe2', 'axe3']), f, t, { gain: 0.27, rate: near(0.95 - 0.15 * dull) });
    else play(ctx, pick(['chop1', 'chop2', 'chop3', 'chop4']), f, t, { gain: 0.3, rate: near(1.05 - 0.15 * dull) });
  };
  let foot = -1;
  s.step = (surface, soft = false, wet = 0) => {
    const snow = SNOW[surface];
    if (!snow || !ready()) return made.step(surface, soft, wet);
    if (wet > 0) made.step(surface, soft, wet); // soaked boots squelch as well
    if (!s.claim(350)) return;
    const ctx = s.ctx!, f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = snow.top; f.connect(s.fx);
    foot = (foot + 1 + Math.floor(Math.random() * (STEPS.length - 1))) % STEPS.length; // never the same one twice running
    play(ctx, STEPS[foot], f, ctx.currentTime + (soft ? 0.06 : 0), { gain: snow.gain * (0.85 + Math.random() * 0.3) * (soft ? LIMP_SOFT : 1), rate: near(snow.rate) });
  };
  s.loon = (at = null) => {
    if (!ready()) return made.loon(at);
    const out = s.place(at, 22); s.mark('loon');
    play(s.ctx!, pick(['loon1', 'loon2', 'loon3']), out, s.ctx!.currentTime + 0.1, { gain: 0.35, rate: near(1) });
  };
  s.wolves = (level, at = null) => {
    if (!ready()) return made.wolves(level, at);
    const out = s.place(at, Infinity); s.mark('wolves');
    play(s.ctx!, pick(['wolves1', 'wolves2']), out, s.ctx!.currentTime + 0.1, { gain: 0.25 * level, rate: near(1) });
  };
  s.boom = (level) => {
    if (!ready()) return made.boom(level);
    const ctx = s.ctx!, p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8; p.connect(s.fxWorld);
    play(ctx, pick(['boom1', 'boom2', 'boom3']), p, ctx.currentTime, { gain: 0.5 * level, rate: near(0.92) });
  };

  s.engine = (kind, secs, leaving = false) => {
    if (!ready()) return made.engine(kind, secs, leaving);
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
    if (!ready()) return made.drone(kind, label);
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

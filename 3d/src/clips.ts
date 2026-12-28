import { sound } from '../../src/ui/sound';
import first from './art/sounds.bin?url';
import second from './art/foley.bin?url';
import { packed } from './packed';
import type { Inside } from './recordings';
import { offYou, put, ring, roundabout } from './space';

/**
 * The recordings and how one is played. They come in two files: sounds.bin when the sound starts, and foley.bin when a run does. Each stays
 * packed (as MP3) until it's first wanted, which takes a few thousandths of a second, and is let go again once it hasn't been for a while:
 * all of them unpacked at once would be most of a phone's patience.
 */
export interface Clip { buf: AudioBuffer; loop?: [number, number]; /** Where the sound itself begins, s. */ start: number }
type Packed = { name: string; loop?: [number, number]; mp3: ArrayBuffer };
const s = sound as unknown as Inside;

const kept = new Map<string, Packed>(), open = new Map<string, { clip: Clip; used: number }>(), reading = new Map<string, Promise<Clip>>(), kinds = new Map<string, string[]>();

/** Unpack a file of them: a table of names and lengths, then the MP3s. */
export function unpack(file: ArrayBuffer): Packed[] {
  const n = new DataView(file).getUint32(0, true); let at = 4 + n;
  return (JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))) as { name: string; bytes: number; loop?: [number, number] }[])
    .map(({ name, bytes, loop }) => ({ name, loop, mp3: file.slice(at, at += bytes) }));
}
/** The kind of sound a recording is one take of: `leaf3` is a `leaf`. */
export const kindOf = (name: string) => name.replace(/\d+$/, '');
/** Take these in. Nothing is unpacked yet. */
export function keep(list: Packed[]) {
  for (const c of list) { kept.set(c.name, c); const k = kindOf(c.name); kinds.set(k, [...new Set([...(kinds.get(k) ?? []), c.name])]); }
}
export const have = (name: string) => kept.has(name);
export const takesOf = (kind: string): string[] => kinds.get(kind) ?? [];
export const howMany = () => kept.size;
/** For the browser test: how many are unpacked, and how much memory they take, MB. */
export const unpacked = () => ({ n: open.size, mb: [...open.values()].reduce((a, o) => a + o.clip.buf.length * 4, 0) / 1048576 });

/** An MP3 comes back with a few hundredths of a second of nothing before it, more in one browser than in another: enough for a step to be heard after the foot is down. */
export function begins(buf: Pick<AudioBuffer, 'getChannelData' | 'sampleRate'>): number {
  const x = buf.getChannelData(0); let top = 0, i = 0; for (const v of x) top = Math.max(top, Math.abs(v));
  while (i < x.length && Math.abs(x[i]) < top * 0.02) i++;
  return Math.max(0, i / buf.sampleRate - 0.003);
}

/** Read at the rate they were made at, which takes a third less memory than the speakers' own. */
let reader: BaseAudioContext | null = null;
function read(name: string): Promise<Clip> {
  const o = open.get(name); if (o) { o.used = performance.now(); return Promise.resolve(o.clip); }
  let p = reading.get(name); if (p) return p;
  const c = kept.get(name); if (!c) return Promise.reject(new Error(`no recording called ${name}`)); if (!reader) { try { reader = new OfflineAudioContext(1, 1, 32000); } catch { reader = s.ctx!; /* an older browser: its own rate, then */ } }
  p = reader.decodeAudioData(c.mp3.slice(0)).then((buf) => { const clip = { buf, loop: c.loop, start: c.loop ? 0 : begins(buf) }; open.set(name, { clip, used: performance.now() }); reading.delete(name); tidy(); return clip; });
  p.catch(() => { reading.delete(name); kept.delete(name); const k = kindOf(name); kinds.set(k, takesOf(k).filter((n) => n !== name)); }); // one that can't be read is as good as missing
  reading.set(name, p); return p;
}
/** Unpack these ahead of time. */
export const ready = (names: string[]) => Promise.all(names.filter(have).map(read)).then(() => {});
/** The recording itself, if it's unpacked. */
export const clipOf = (name: string): Clip | undefined => open.get(name)?.clip;

/** How long one that hasn't been played stays unpacked, ms, and how many samples may be at any time. */
const STAY = 90_000, MOST = 5_000_000; let tidied = 0;
/** These start in the same moment they're asked for, so they stay. */
const STAYS = ['boat', 'heli', 'plane'];
function tidy(now = performance.now()) {
  let all = 0; for (const o of open.values()) all += o.clip.buf.length;
  if (now - tidied < 20_000 && all < MOST) return;
  tidied = now;
  for (const [n, o] of [...open].sort((a, b) => a[1].used - b[1].used)) { if (inUse.has(n) || STAYS.includes(n) || (now - o.used < STAY && all < MOST) || now - o.used < 12_000) continue; open.delete(n); all -= o.clip.buf.length; }
}
const inUse = new Map<string, number>();

let coming: Promise<void> | null = null, more: Promise<void> | null = null;
const get = (url: string) => packed(url).then((bytes) => { keep(unpack(bytes.buffer as ArrayBuffer)); });
/** Fetch the first file, once, when the sound first starts: a muted game never does. */
export const fetchClips = (then: () => void): Promise<void> => coming ??= get(first).then(() => ready(STAYS)).then(then)
  .catch((e) => { console.warn('The recorded sounds did not load; playing the made-up ones.', e); });
/** And the other, once a run is begun: the title has no use for it (#243). */
export const fetchMore = (): Promise<void> => more ??= (coming ?? Promise.resolve()).then(() => get(second))
  .catch((e) => { console.warn('Some of the recorded sounds did not load; playing made-up ones for them.', e); });

/** A sound can be asked for and come a little late, while it's unpacked; later than this and the moment has passed, s. */
const LATE = 0.3;
export interface Play { gain?: number; rate?: number; from?: number; secs?: number; /** Swelling in over this long, s: for a piece out of the middle of one. */ soft?: number }
/** Play one recording once into `out` at time t. */
export function play(ctx: BaseAudioContext, name: string, out: AudioNode, t: number, { gain = 1, rate = 1, from = 0, secs, soft = 0 }: Play = {}) {
  const go = ({ buf, start }: Clip) => {
    const now = ctx.currentTime, at = Math.max(t, now); if (at - t > LATE) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; src.playbackRate.value = rate; g.gain.value = gain; src.connect(g).connect(out);
    if (soft) { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + soft); }
    if (secs === undefined) { src.start(at, start + from); return; }
    g.gain.setValueAtTime(gain, at + Math.max(0, secs - 0.12)); g.gain.linearRampToValueAtTime(0, at + secs); src.start(at, start + from); src.stop(at + secs + 0.02);
  };
  const o = open.get(name); if (o) { o.used = performance.now(); go(o.clip); } else void read(name).then(go, () => {});
}

const last = new Map<string, string>();
/** One take of a kind, and never the one that was last. */
export function another(kind: string): string | null {
  const all = takesOf(kind), was = last.get(kind); if (!all.length) return null;
  const from = all.length > 1 ? all.filter((n) => n !== was) : all, n = from[Math.floor(Math.random() * from.length)]; last.set(kind, n); return n;
}

export interface Take extends Play {
  /** How far each differs from the last in pitch and in loudness. */ stray?: number; vary?: number;
  /** Seconds from now. */ late?: number;
  /** Only what's below (or above) this, Hz. */ lp?: number; hp?: number;
  /** Where in the world (tiles), and how far off it's half as loud; else it's you, or in your hands. */ at?: { x: number; y: number } | null; reach?: number;
  /** How much of it rings back off the trees, 0..1. */ echo?: number;
  /** Into this instead of the shared effects. */ out?: AudioNode;
  /** Left out when too much is sounding already. */ claim?: boolean;
}
/** Less than this rings back too softly to be heard, and the echo is most of what the sound costs a phone: so it rests between the loud ones. */
const FAINT = 0.1;
/** What's no further off than this is in your hands or at your feet, tiles. */
const HANDS = 1.5;
/** Play a take of this kind of sound. False if there's no such recording (yet), or no sound: then the made-up one may play. */
export function rec(kind: string, { gain = 1, rate = 1, stray = 0.04, vary = 0.15, late = 0, from, secs, soft, lp, hp, at, reach = 12, echo = 0.05, out, claim = true }: Take = {}): boolean {
  const ctx = s.ctx; if (!ctx || !s.enabled || ctx.state !== 'running' || !takesOf(kind).length) return false;
  if (claim && !s.claim(((secs ?? 0.5) + late) * 1000)) return true; // enough is sounding: this one isn't missed
  if (at && offYou(at) < HANDS) at = null; // at your own hands: it's you, and rings back only as much as `echo` says
  const name = another(kind)!; let to: AudioNode = at ? s.place(at, reach, 1) : out ?? s.fx;
  for (const [type, hz] of [['lowpass', lp], ['highpass', hp]] as const) if (hz) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = 0.5; f.connect(to); to = f; }
  if (!at && echo >= FAINT) { const g = ctx.createGain(); g.connect(to); ring(g, echo); to = g; }
  play(ctx, name, to, ctx.currentTime + late, { gain: gain * (1 + (Math.random() * 2 - 1) * vary), rate: rate * (1 + (Math.random() * 2 - 1) * stray), from, secs, soft });
  return true;
}
export { put, roundabout };

// ---------- the ones that go on ----------

/** Set one that goes round going into `out`, until it's told to stop (at a time of the audio clock). Null if it isn't here. */
export function goRound(name: string, out: AudioNode, rate = 1): { stop(t: number): void } | null {
  const ctx = s.ctx; if (!ctx || !have(name)) return null;
  let src: AudioBufferSourceNode | null = null, end = Infinity;
  void read(name).then(({ buf, loop }) => {
    if (ctx.currentTime >= end) return;
    const [a, z] = loop ?? [0, buf.duration]; src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.loopStart = a; src.loopEnd = z; src.playbackRate.value = rate; src.connect(out); src.start(0, a + Math.random() * (z - a)); if (end < Infinity) src.stop(end);
  }, () => {});
  return { stop(t) { end = t; src?.stop(t); } };
}

interface Bed { name: string; out: GainNode; tone: BiquadFilterNode | null; hz: number; srcs: AudioBufferSourceNode[]; want: number; quiet: number; gone: boolean }
const beds = new Map<string, Bed>();
export interface Around { to: AudioNode; /** How far apart its two halves lie, 0..1. */ wide?: number; hz?: number; secs?: number; rate?: number; /** Under another name, to have it twice. */ as?: string }
/** Bring a recording that goes round to this loudness: begun if it isn't going, and let go some time after it has fallen silent. It's played twice over, some way apart, one to each side: from one small recording, something that's all round you. False if there's no such one. */
export function bed(name: string, level: number, { to, wide = 0.75, hz = 0, secs = 1.2, rate = 1, as = name }: Around): boolean {
  if (!have(name)) return false;
  const ctx = s.ctx; let b = beds.get(as);
  if (!ctx || !s.enabled || ctx.state !== 'running') return true;
  const t = ctx.currentTime;
  if (!b) {
    if (level < 0.002) return true;
    const out = ctx.createGain(), tone = hz ? ctx.createBiquadFilter() : null, into = tone ?? out; out.gain.value = 0; out.connect(to); if (tone) { tone.type = 'lowpass'; tone.Q.value = 0.4; tone.frequency.value = hz; tone.connect(out); }
    const it: Bed = b = { name, out, tone, hz, srcs: [], want: 0, quiet: Infinity, gone: false }; beds.set(as, it); inUse.set(name, (inUse.get(name) ?? 0) + 1);
    void read(name).then(({ buf, loop }) => {
      if (it.gone) return;
      const [a, z] = loop ?? [0, buf.duration], at = a + Math.random() * (z - a), sides = wide > 0 && 'createStereoPanner' in ctx ? [-wide, wide] : [0];
      sides.forEach((side, i) => {
        const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.loopStart = a; src.loopEnd = z; src.playbackRate.value = rate * (i ? 0.965 : 1);
        if (side) { const p = ctx.createStereoPanner(); p.pan.value = side; src.connect(p).connect(into); } else src.connect(into);
        src.start(0, a + (at - a + i * (z - a) * 0.47) % (z - a)); it.srcs.push(src);
      });
    }, () => {});
  }
  if (Math.abs(level - b.want) > 0.0005) { b.out.gain.setTargetAtTime(level, t, secs); b.want = level; }
  if (b.tone && hz !== b.hz) { b.tone.frequency.setTargetAtTime(hz, t, 0.4); b.hz = hz; }
  if (level >= 0.002) b.quiet = Infinity; else if (b.quiet === Infinity) b.quiet = t + secs * 5 + 6; else if (t > b.quiet) stopBed(as);
  return true;
}
function stopBed(as: string) {
  const b = beds.get(as); if (!b) return; const { name } = b;
  beds.delete(as); b.gone = true; for (const src of b.srcs) src.stop(); b.out.disconnect(); const n = (inUse.get(name) ?? 1) - 1; if (n > 0) inUse.set(name, n); else inUse.delete(name);
}
/** All that's going on dies away, and is let go: the run is over, or you're out of it. */
export function hushBeds(secs = 0.5) {
  const t = s.ctx?.currentTime ?? 0; for (const b of beds.values()) { b.out.gain.setTargetAtTime(0, t, secs); b.want = 0; }
  window.setTimeout(() => { for (const [as, b] of [...beds]) if (b.want === 0) stopBed(as); }, secs * 8000);
}
/** For the browser test: what's really going on, and how loud. */
export const going = () => Object.fromEntries([...beds].filter(([, b]) => b.want >= 0.002 && b.srcs.length).map(([n, b]) => [n, b.want]));

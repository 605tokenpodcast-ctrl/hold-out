import { darkness, dayClimate, sunTimes } from '../../src/sim/climate';
import type { Game } from '../../src/sim/game';
import { sound } from '../../src/ui/sound';
import file from './art/music.bin?url';
import { packed } from './packed';
import { unpack } from './clips';
import type { Inside } from './recordings';

/**
 * A little quiet music (art/music.py): a few seconds on some mornings, once as a storm sets in, and the whole tune
 * when a run is over. The rest of the time the forest is left to itself. It only plays; the rules never hear of it.
 */
export type Cue = 'dawn' | 'storm' | 'end';
/** How loud each is: a little over a calm morning, just under the gale. */
const LEVEL: Record<Cue, number> = { dawn: 0.25, storm: 0.8, end: 0.5 };
/** Days between one dawn's music and the next: the first when the morning follows hard weather, the second otherwise. */
export const DAWN_GAP = [5, 7] as const;
/** Days a new storm must come after the last one that had music. */
export const STORM_GAP = 3;
/** Game minutes in one look (about two seconds) that mean sleep or a long job is running the clock on. */
const LEAP = 12;

/** What has played in this run: kept on the device, so a reload doesn't start the count again. */
export interface Played { seed: number; dawn: number; storm: number }
type World = Pick<Game, 'day' | 'hour' | 'sky'> & { s: { seed: number } };

const rough = (g: World, day: number) => { const w = dayClimate(g.s.seed, day, g.sky).weather; return w === 'blizzard' || w === 'wind' || w === 'rain'; };
/** The music due now, if any. */
export function due(g: World, p: Played): 'dawn' | 'storm' | null {
  const { day, hour } = g, today = dayClimate(g.s.seed, day, g.sky).weather;
  // A blizzard that carries on from yesterday is still the same storm.
  if (today === 'blizzard' && p.storm !== day) {
    let first = day; while (first > 1 && dayClimate(g.s.seed, first - 1, g.sky).weather === 'blizzard') first--;
    return p.storm < first && (!p.storm || first - p.storm >= STORM_GAP) ? 'storm' : null;
  }
  // From first light until the sun is well up, so waking a little late still counts. The run itself starts at eight.
  const { rise } = sunTimes(day), light = darkness(day, hour) < 0.6 && hour > rise - 0.75 && hour < rise + 2;
  if (!light || p.dawn === day) return null;
  if (day === 1) return 'dawn'; // your first morning, whatever the weather
  if (rough(g, day)) return null;
  if (!p.dawn) return 'dawn';
  return day - p.dawn >= DAWN_GAP[rough(g, day - 1) ? 0 : 1] ? 'dawn' : null;
}

const VOLUME = 'holdout3d.music', PLAYED = 'holdout3d.music.played';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* a private window: only for this visit */ } };

class Music {
  /** What has been started, newest last: for the browser test. */
  readonly heard: Cue[] = [];
  volume = (() => { const v = parseFloat(read(VOLUME) ?? ''); return v >= 0 && v <= 1 ? v : 1; })();
  private bus: GainNode | null = null;
  private now: { cue: Cue; out: GainNode; src: AudioBufferSourceNode } | null = null;
  private played: Played | null = null;
  private live: Game | null = null;
  private last = 0;
  private calm = 0;
  private turn = 0; // goes up with every start and stop, so one still being fetched knows it's no longer wanted

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v)); write(VOLUME, String(this.volume));
    if (this.bus) this.bus.gain.setTargetAtTime(this.volume, this.bus.context.currentTime, 0.05);
  }

  /** Looked at each time the shared sound follows the game: about every two seconds. */
  follow(g: Game, playing: boolean) {
    if (!playing) return;
    if (this.live !== g) { this.live = g; this.last = g.s.minute; this.calm = 0; }
    const leap = g.s.minute - this.last; this.last = g.s.minute;
    // Not while the clock is stopped or running on, and after a few looks: the floatplane that left you has gone by then.
    if (leap <= 0 || leap > LEAP) { if (leap > LEAP) this.calm = 0; return; }
    if (++this.calm < 5 || !this.ready() || this.now) return;
    const p = this.log(g), cue = due(g, p);
    if (!cue) return;
    p[cue] = g.day; write(PLAYED, JSON.stringify(p));
    void this.play(cue);
  }

  /** The run is over and its card is up. Only for a run that ended just now, not an old one opened again. */
  end(g: Game) { if (this.live === g) { this.live = null; void this.play('end'); } }

  stop(secs = 1.5) {
    this.turn++; this.live = null;
    if (!this.now) return;
    const { out, src } = this.now, t = out.context.currentTime; this.now = null;
    out.gain.setTargetAtTime(0, t, secs / 4); src.stop(t + secs);
  }

  private get inside() { return sound as unknown as Inside & { master: GainNode }; }
  private ready() { return this.volume > 0 && sound.enabled && this.inside.ctx?.state === 'running'; }
  private log(g: Game): Played {
    if (this.played?.seed === g.s.seed) return this.played;
    let p: Played | null = null; try { p = JSON.parse(read(PLAYED) ?? 'null') as Played | null; } catch { /* start again */ }
    return (this.played = p && p.seed === g.s.seed && p.dawn <= g.day && p.storm <= g.day ? p : { seed: g.s.seed, dawn: 0, storm: 0 });
  }

  private async play(cue: Cue) {
    if (!this.ready()) return;
    if (this.now) { const was = this.live; this.stop(); this.live = was; }
    const turn = ++this.turn, { ctx, master } = this.inside;
    try {
      // Fetched and decoded only when it's wanted, and let go after: a minute of it is 16 MB once decoded.
      const clip = unpack((await packed(file)).buffer as ArrayBuffer).find((c) => c.name === cue)!;
      let reader: BaseAudioContext = ctx!;
      try { reader = new OfflineAudioContext(2, 1, 32000); } catch { /* an older browser: its own rate, then */ }
      const buffer = await reader.decodeAudioData(clip.mp3);
      if (turn !== this.turn || !this.ready()) return;
      if (!this.bus) { this.bus = ctx!.createGain(); this.bus.gain.value = this.volume; this.bus.connect(master); }
      const src = ctx!.createBufferSource(), out = ctx!.createGain();
      src.buffer = buffer; out.gain.value = LEVEL[cue]; src.connect(out).connect(this.bus);
      const it = { cue, out, src }; this.now = it; this.heard.push(cue);
      src.onended = () => { out.disconnect(); if (this.now === it) this.now = null; };
      src.start();
    } catch (e) { console.warn('The music did not load.', e); }
  }
}
export const music = new Music();

let done = false;
/** Have the music follow the shared sound. Called once, after useRecordings. */
export function useMusic() {
  if (done) return;
  done = true;
  const update = sound.update.bind(sound), silence = sound.silence.bind(sound);
  sound.update = (g, playing, view) => { update(g, playing, view); music.follow(g, playing); };
  sound.silence = () => { silence(); music.stop(); };
}

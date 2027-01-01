import { sound } from '../../src/ui/sound';
import { SLIDE } from '../../src/ui/sound-mix';
import { rec, takesOf } from './clips';
import { any } from './noises';
import type { Inside } from './recordings';

/**
 * You, and the things about you that the shared code makes sounds for by itself: breath, a cough, your stomach, a tree coming down, the roof
 * under its snow, a knock on the door, the radio. When and how loud is the shared code's; here each is a recording, or the made-up sound
 * where there's none.
 */
type At = { x: number; y: number };
export interface Own {
  breath(level: number, every: number): void; wince(): void; chatter(level: number): void; growl(): void; cough(): void; heartbeat(gain: number): void; rasp(): void; swallow(late?: number): void;
  creak(level: number, pitch?: number, at?: At | null): void; fall(at?: At | null): void; whoosh(level: number, at?: At | null): void; splash(ice: boolean, at?: At | null): void; dripIn(): void;
  doorKnock(): void; radio(): void; slide(how: keyof typeof SLIDE): void;
}
export const OWN = ['breath', 'wince', 'chatter', 'growl', 'cough', 'heartbeat', 'rasp', 'swallow', 'creak', 'fall', 'whoosh', 'splash', 'dripIn', 'doorKnock', 'radio', 'slide'] as const satisfies readonly (keyof Own)[];
const s = sound as unknown as Inside & Own & { asleep: boolean; indoors: boolean };
/** What's your own is close, and rings back off nothing. */
const close = { echo: 0, claim: false } as const;

let done = false;
/** How long the next tree takes to come down (s). */
let hits = 1.3;
/** A tree comes down that meets the ground `secs` from now. */
export function treeDown(at: At, secs: number) { hits = secs; sound.fall(at); hits = 1.3; }
/** Called once, after useRecordings. */
export function useBody() {
  if (done) return;
  done = true;
  const made = Object.fromEntries(OWN.map((m) => [m, (s[m] as (...a: unknown[]) => unknown).bind(s)])) as unknown as Own;
  s.breath = (level, every) => {
    // How hard you're at it is how loud it is. The one long breath, in and out, as the country opens before you is still a made-up one: none of the recorded ones goes on for so long.
    if (every > 3 || !rec('breath', { ...close, gain: Math.min(0.2, level * BREATH), rate: 1 + 0.12 * Math.max(0, 2 - every) })) made.breath(level, every);
  };
  s.wince = () => { if (rec('groan', { ...close, gain: 0.05 })) s.mark('wince'); else made.wince(); };
  s.chatter = (level) => { if (!rec('shiver', { ...close, gain: 0.06 * level })) made.chatter(level); };
  s.growl = () => { if (!rec('belly', { ...close, gain: 0.09, stray: 0.08 })) made.growl(); };
  s.cough = () => { if (!rec('cough', { ...close, gain: 0.1 })) made.cough(); };
  s.heartbeat = (gain) => { if (rec('heart', { ...close, gain: gain * 1.1, stray: 0, vary: 0.05 })) s.mark('heart'); else made.heartbeat(gain); };
  s.swallow = (late = 0) => { if (rec('gulp', { ...close, gain: 0.05, late })) s.mark('swallow'); else made.swallow(late); };

  s.creak = (level, pitch = 1, at = null) => {
    if (s.asleep) return;
    // High is a tree in the wind, or a lashing; low is the roof over you; and as it is, the ice under your feet.
    const kind = at || pitch > 1.2 ? 'treecreak' : pitch === 1 ? 'icecrack' : 'house', gain = 0.16 * level;
    if (!rec(kind, { gain, at, reach: 6, rate: 0.75 + 0.25 * Math.min(1.4, pitch), stray: 0.08 })) made.creak(level, pitch, at);
  };
  s.fall = (at = null) => {
    // The last fibres go, and all of it comes down through its neighbours: in the recording the ground is hit 1.3 s in, and here when it is as it's drawn (./felled.ts). Till then its wood creaks as it starts to go.
    const late = Math.max(0, hits - 1.3); hits = 1.3;
    if (rec('treefall', { gain: 0.5, at, reach: 30, stray: 0.05, vary: 0.05, claim: false, late })) { if (late > 0.3) s.creak(0.7, 0.8, at); return; }
    if (rec('treethud', { gain: 0.45, at, reach: 30, late: 1.2 + late, claim: false })) { s.creak(0.9, 0.8, at); return; }
    made.fall(at);
  };
  s.whoosh = (level, at = null) => { if (s.asleep || level <= 0) return; if (!rec('whoomph', { gain: 0.14 * level, at, reach: 1e9 })) made.whoosh(level, at); };
  s.splash = (ice, at = null) => {
    if (s.asleep) return;
    if (rec('splash', { gain: 0.24, at, reach: 14, rate: ice ? 1.1 : 0.95 })) { rec('flop', { gain: 0.08, at, reach: 8, late: 0.45, echo: 0 }); return; }
    made.splash(ice, at);
  };
  s.dripIn = () => { if (s.asleep) return; if (rec('drip', { gain: 0.07, rate: 0.8, stray: 0.15 })) s.mark('drip-in'); else made.dripIn(); };
  s.doorKnock = () => { if (rec('knock', { gain: 0.3, claim: false })) { s.heard.push({ v: 'knock', pan: 0, gain: 0.28 }); if (s.heard.length > 40) s.heard.shift(); } else made.doorKnock(); };
  // The toboggan behind you, a beat after your step: a piece out of a long slide.
  s.slide = (how) => { const v = SLIDE[how]; if (!rec('sled', { gain: how === 'loaded' ? 0.2 : 0.11, rate: how === 'loaded' ? 0.8 : 1.05, lp: how === 'loaded' ? 3500 : 6500, late: 0.12, from: any(0, 4), secs: v.ms / 1000 + 0.2, soft: 0.16, echo: 0 })) made.slide(how); };
  s.radio = () => {
    if (!takesOf('static').length) return made.radio();
    rec('radioclick', { ...close, gain: 0.06, lp: 5000, hp: 300 }); rec('static', { ...close, gain: 0.055, late: 0.12, secs: 1.75, lp: 4200, hp: 350, from: any(0, 0.3) }); rec('radioclick', { ...close, gain: 0.05, late: 1.9, lp: 5000, hp: 300 });
    s.heard.push({ v: 'radio', pan: 0, gain: 1 }); if (s.heard.length > 40) s.heard.shift();
  };
}
/** How loud a breath is for the level the shared code gives it. */
const BREATH = 0.75;

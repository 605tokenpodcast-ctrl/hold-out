/**
 * #84: during a run the game shows no clock, no temperatures and no condition numbers. These
 * turn what the sim knows into the rough words a person out there would use. Phaser-free, so
 * tests can check them; UI only (nothing here touches the sim or the replay).
 */
import type { WinterNow } from '../sim/climate';

/** `?vitals` in the address, or localStorage holdout.vitals = '1': the old bars, clock and °F, for testing. Not in any menu. */
export function vitalsFlag(search: string, stored: string | null): boolean {
  return new URLSearchParams(search).has('vitals') || stored === '1';
}

/** How long a job takes, in words. `untilMorning` for a night's sleep. */
export function roughDuration(min: number, untilMorning = false): string {
  if (untilMorning) return 'until morning';
  if (min < 20) return 'a moment';
  if (min < 60) return 'a short while';
  if (min <= 150) return 'an hour or two';
  if (min <= 360) return 'a few hours';
  if (min <= 720) return 'most of the day';
  return 'days of work';
}

/**
 * A job as it reads on the screen. How worn a shelter is shows on its walls, never as a number (#252). The game's own label
 * keeps the number, since a replay finds a job by its label: whatever draws a label puts it through here.
 */
export function jobWords(label: string): string {
  return label.replace(/\d+% worn, /, '');
}

/** Deep winter's own days, for the season line. Short: it has to fit beside the clock on a phone. */
const WINTER_NOW: Record<WinterNow, string> = { cold: 'hard cold', thaw: 'thaw, lake frozen', crust: 'crust on the snow' };
/** The season line under the weather: words for the lake, never a countdown. In deep winter, what today is, never what's coming. */
export function seasonLine(phase: string, ice: 'open' | 'thin' | 'solid', daysToFreeze: number, now?: WinterNow): string {
  if (now) return `${phase} · ${WINTER_NOW[now]}`;
  const lake = ice === 'thin' ? 'thin ice!' : ice === 'solid' ? 'lake frozen'
    : daysToFreeze <= 1 ? 'ice creeping out from the shore' : daysToFreeze <= 3 ? 'skim ice in the shallows' : '';
  return lake ? `${phase} · ${lake}` : phase;
}

/** Sleep panel: the fire, from its fuel (minutes), or null for no fire burning. */
export function fireWords(fuel: number | null): { text: string; warn: boolean } {
  if (fuel === null || fuel <= 0) return { text: 'No fire burning.', warn: true };
  if (fuel >= 240) return { text: 'The fire is burning well.', warn: false };
  if (fuel >= 60) return { text: 'The fire is getting low.', warn: false };
  return { text: 'The fire is nearly out.', warn: true };
}

/**
 * A fire's own menu: how it is doing, in the Sleep card's words. `jobs` are the jobs on offer just now:
 * a fire that will take no more wood says so in the words its greyed-out rows give as their reason.
 */
export function fireSays(st: { id?: number; fuel: number; coals?: number; built: boolean }, jobs: { st?: number; disabled?: string }[]): { text: string; warn: boolean } | null {
  if (!st.built) return null;
  if (st.fuel <= 0) return { text: (st.coals ?? 0) > 0 ? 'The fire has burned down to coals.' : 'The fire is out.', warn: true };
  const full = jobs.find((a) => a.st === st.id && a.disabled?.startsWith('The fire is heaped'));
  return full ? { text: full.disabled + '.', warn: false } : fireWords(st.fuel);
}

/** Sleep panel: how the night (or a nap) will feel, from the felt temperature asleep (°F, never shown). */
export function nightWords(feels: number, shelter: boolean, night = true): { text: string; warn: boolean } {
  const there = shelter ? 'in there' : 'out here';
  if (!night) {
    if (feels >= 45) return { text: `You'll sleep warm enough ${there}.`, warn: false };
    if (feels >= 25) return { text: `You'll be cold sleeping ${there}. You may wake up shivering.`, warn: true };
    return { text: `It's bitter for sleeping ${there}. You may wake up shivering, or worse.`, warn: true };
  }
  if (feels >= 60) return { text: `It'll be a mild night ${there}.`, warn: false };
  if (feels >= 45) return { text: `It'll be a cool night ${there}, but you'll sleep.`, warn: false };
  if (feels >= 25) return { text: `It'll be a cold night ${there}. You may wake up shivering.`, warn: true };
  return { text: `It'll be a bitter night ${there}. You may wake up shivering, or worse.`, warn: true };
}

/** Sleep panel: whether what's in your stomach will carry you through. */
export function hungerWords(need: number, stomach: number, night: boolean): { text: string; warn: boolean } {
  if (need > stomach) return { text: `You're going to bed hungry. Eat first or you'll lose weight${night ? ' overnight' : ''}.`, warn: true };
  return { text: `You've eaten enough${night ? ' for the night' : ' for now'}.`, warn: false };
}

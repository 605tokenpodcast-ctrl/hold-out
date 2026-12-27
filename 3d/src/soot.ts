/**
 * How a cabin's chimney and hearth blacken with use (#256): how long a fire has burned in each, and the stones stained by it. Looks only.
 * The rules keep a fire's wood and nothing of the fires before it, so this device does, with your trail.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { CHIMNEY } from './eye';
import { gear } from './gear';
import { clamp, ease } from './kit';
import { shelf } from './shelf';

/** Fires in a cabin this device hasn't seen before: so many minutes a day, for half the days of the run. */
const GUESS = 480;
/** How stained that many minutes of fires leave it, 0..1 in twelfths: a day of them hardly shows, a week does, and after a month there's little more to come. */
export const stainOf = (minutes: number) => Math.round(12 * (1 - Math.exp(-minutes / 11000))) / 12;

export class HearthUse {
  /** By cabin: minutes burned; and when it was last looked at, and with how much wood on. */
  private all = new Map<number, { burned: number; at: number; fuel: number }>();
  private saved = 0;
  constructor(private g: Game, private run: string) {
    const now = g.s.minute;
    if (run) try { for (const [id, burned, at, fuel] of JSON.parse(shelf.getItem(`soot.${run}`) ?? '[]') as number[][]) if (at <= now && burned >= 0 && this.cabins().some((c) => c.id === id)) this.all.set(id, { burned, at, fuel }); } catch { /* storage blocked or spoilt */ }
    for (const c of this.cabins()) if (!this.all.has(c.id)) this.all.set(c.id, { burned: now / 1440 / 2 * GUESS, at: now, fuel: this.wood(c) });
  }
  private cabins() { return this.g.s.structures.filter((st) => st.type === 'cabin' && st.built); }
  private wood(c: Structure) { return this.g.fireInside(c)?.fuel ?? 0; }

  /** Looks in as the clock moves on. */
  watch() {
    const now = this.g.s.minute; let sum = 0, fresh = false;
    for (const c of this.cabins()) {
      const fuel = this.wood(c), was = this.all.get(c.id) ?? { burned: 0, at: now, fuel }, gone = Math.max(0, now - was.at);
      // Burning still, it has burned all the while; gone out since, for as long as there was wood on it. One that wasn't lit has only just been.
      if (was.fuel > 0) was.burned += fuel > 0 ? gone : Math.min(gone, was.fuel);
      fresh ||= !this.all.has(c.id); was.at = now; was.fuel = fuel; this.all.set(c.id, was); sum += was.burned;
    }
    // A new one is written down at once: after a reload, one with nothing written is taken to have been there all along.
    if (fresh || Math.abs(sum - this.saved) >= 30) { this.saved = sum; this.save(); }
  }
  minutes(id: number) { return this.all.get(id)?.burned ?? 0; }
  /** How stained this cabin's stones are, 0..1. */
  of(id: number) { return stainOf(this.minutes(id)); }
  save() {
    if (this.run) try { shelf.setItem(`soot.${this.run}`, JSON.stringify(this.cabins().map((c) => { const u = this.all.get(c.id); return [c.id, Math.round(u?.burned ?? 0), u?.at ?? this.g.s.minute, u?.fuel ?? 0]; }))); } catch { /* storage full or blocked */ }
  }
}

/** Uneven, the same every time: -1..1. */
const blot = (x: number, y: number, z: number) => (Math.sin(x * 9.1 + z * 5.3 + 1.7) + Math.sin(y * 7.3 - x * 4.9 + 0.6) + Math.sin(z * 11.7 + y * 3.1)) / 3;
/** How dark the soot lies at a place on the chimney, 0..1: `x`, `z` from its middle and `y` up it as it was made, its mouth being at 3.5. It gathers round the mouth and runs down from it in streaks, further the more there is. */
export function chimneyStain(soot: number, x: number, y: number, z: number): number {
  const a = Math.atan2(z, x), run = 0.14 + soot * (0.55 + 0.32 * Math.sin(a * 5 + 0.8) + 0.18 * Math.sin(a * 11 + 2)), rim = ease(3.08, 3.36, y + 0.06 * blot(x * 2, y, z * 2)), streak = ease(3.4 - run, 3.46 - run * 0.25, y + 0.1 * blot(x * 3 + 1, y * 2, z * 3));
  return 0.68 * clamp(soot * (0.75 * rim + 0.75 * streak));
}
/** And on the hearth: from the middle of its fire, `z` minus toward the back. The bay behind and over the fire goes first, then the edge of the stone over it, and the breast above in a tongue that thins out as it climbs. */
export function hearthStain(soot: number, x: number, y: number, z: number): number {
  const n = 0.08 * blot(x * 1.6, y * 1.6, z * 1.6), w = Math.abs(x) + n;
  const bay = ease(0.52, 0.36, Math.abs(x)) * ease(0.05, 0.42, y + n) * ease(1.06, 0.9, y) * ease(-0.2, -0.42, z);
  const lip = ease(0.6, 0.18, w) * ease(0.66, 0.86, y) * ease(1.16, 1.0, y) * 0.8, high = 1.25 + 0.95 * soot, tongue = ease(0.5, 0.08, w) * ease(1.0, 1.12, y) * ease(high, 1.1, y) * 0.9;
  return 0.88 * clamp(Math.sqrt(soot) * bay * 1.1 + soot * Math.max(lip, tongue));
}
const stained = (g: THREE.BufferGeometry, how: (x: number, y: number, z: number) => number) => {
  const p = g.getAttribute('position'), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = 1 - how(p.getX(i), p.getY(i), p.getZ(i)); col.set([k, k * (0.97 + 0.03 * k), k * (0.94 + 0.06 * k)], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
};
/** The chimney stands taller and stouter than it was made (#278), all of it by as much, its foot still well down in the roof. */
const STOUT = 1.24;
/** The stones built in Blender, with that on them, and the chimney's where they stand over the cabin's floor. */
export const sootyChimney = (soot: number) => (soot ? stained(gear('chimney'), (x, y, z) => chimneyStain(soot, x, y, z)) : gear('chimney')).scale(STOUT, STOUT, STOUT).translate(0, CHIMNEY.top - 3.55 * STOUT, 0);
export const sootyHearth = (soot: number) => (soot ? stained(gear('hearth'), (x, y, z) => hearthStain(soot, x, y, z)) : gear('hearth'));

/**
 * How a cabin's chimney and hearth blacken with use (#256): how long a fire has burned in each, and the stones stained by it; and how much of what
 * went up the chimney lies on the snow downwind (#289, flecks.ts). Looks only.
 * The rules keep a fire's wood and nothing of the fires before it, so this device does, with your trail.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { CHIMNEY } from './eye';
import { FLECKS, fallen } from './flecks';
import { gear } from './gear';
import { clamp, ease } from './kit';
import { shelf } from './shelf';
import { airNow, type Air } from './sky';

/** Fires in a cabin this device hasn't seen before: so many minutes a day, for half the days of the run; and the last few of those days still tell on the snow. */
const GUESS = 480, LATELY = 5;
/** How stained that many minutes of fires leave it, 0..1 in twelfths: a day of them hardly shows, a week does, and after a month there's little more to come. */
export const stainOf = (minutes: number) => Math.round(12 * (1 - Math.exp(-minutes / 11000))) / 12;

export class HearthUse {
  /** By cabin: minutes burned, and how much ash lies on the snow, 0..1; and when it was last looked at, and with how much wood on. */
  private all = new Map<number, { burned: number; ash: number; at: number; fuel: number }>();
  private saved = 0; private shown: number[] = [];
  /** `sky`: the weather at a minute of the run. */
  constructor(private g: Game, private run: string, private sky: (minute: number) => Pick<Air, 'snow'> = (m) => airNow(g, m)) {
    const now = g.s.minute;
    if (run) try { for (const [id, burned, at, fuel, ash] of JSON.parse(shelf.getItem(`soot.${run}`) ?? '[]') as number[][]) if (at <= now && burned >= 0 && this.cabins().some((c) => c.id === id)) this.all.set(id, { burned, at, fuel, ash: ash >= 0 ? ash : this.lately(at) }); } catch { /* storage blocked or spoilt */ }
    for (const c of this.cabins()) if (!this.all.has(c.id)) this.all.set(c.id, { burned: now / 1440 / 2 * GUESS, ash: this.lately(now), at: now, fuel: this.wood(c) });
  }
  private lately(now: number) { let ash = 0; for (let d = LATELY; d > 0; d--) if (now >= d * 1440) ash = fallen(this.g, this.sky, ash, now - d * 1440, 1440, GUESS); return ash; }
  private cabins() { return this.g.s.structures.filter((st) => st.type === 'cabin' && st.built); }
  private wood(c: Structure) { return this.g.fireInside(c)?.fuel ?? 0; }

  /** Looks in as the clock moves on. */
  watch() {
    const now = this.g.s.minute; let sum = 0, fresh = false;
    for (const c of this.cabins()) {
      const fuel = this.wood(c), was = this.all.get(c.id) ?? { burned: 0, ash: 0, at: now, fuel }, gone = Math.max(0, now - was.at);
      // Burning still, it has burned all the while; gone out since, for as long as there was wood on it. One that wasn't lit has only just been.
      const lit = was.fuel <= 0 ? 0 : fuel > 0 ? gone : Math.min(gone, was.fuel);
      was.burned += lit; if (was.ash || lit) was.ash = fallen(this.g, this.sky, was.ash, was.at, gone, lit);
      fresh ||= !this.all.has(c.id); was.at = now; was.fuel = fuel; this.all.set(c.id, was); sum += was.burned;
    }
    // A new one is written down at once: after a reload, one with nothing written is taken to have been there all along.
    if (fresh || Math.abs(sum - this.saved) >= 30) { this.saved = sum; this.save(); }
  }
  minutes(id: number) { return this.all.get(id)?.burned ?? 0; }
  /** How stained this cabin's stones are, 0..1. */
  of(id: number) { return stainOf(this.minutes(id)); }
  /** How much ash and soot lies on the snow downwind of its chimney, 0..1. */
  flecks(id: number) { return this.all.get(id)?.ash ?? 0; }
  /** Hands the ground's shader the chimneys nearest (x, z), in metres. What has come down, or been buried, while you slept or worked comes on over a moment. */
  draw(dt: number, chimneys: { id: number; at: THREE.Vector3 }[], x: number, z: number) {
    const far = (c: { at: THREE.Vector3 }) => Math.hypot(c.at.x - x, c.at.z - z), near = chimneys.filter((c) => far(c) < 60).sort((a, b) => far(a) - far(b));
    FLECKS.value.forEach((v, i) => { const c = near[i], to = c ? this.flecks(c.id) : 0; if (!c) v.set(0, 0, 0, 0); else v.set(c.at.x, c.at.z, this.shown[i] === c.id ? v.z + (to - v.z) * (1 - Math.exp(-dt * 1.6)) : to, 0); this.shown[i] = c?.id ?? -1; });
  }
  dispose() { this.save(); for (const v of FLECKS.value) v.set(0, 0, 0, 0); }
  save() {
    if (this.run) try { shelf.setItem(`soot.${this.run}`, JSON.stringify(this.cabins().map((c) => { const u = this.all.get(c.id); return [c.id, Math.round(u?.burned ?? 0), u?.at ?? this.g.s.minute, u?.fuel ?? 0, Math.round((u?.ash ?? 0) * 1000) / 1000]; }))); } catch { /* storage full or blocked */ }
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
/** Soot over what each stone is of its own: no darker than soot is, unless it's tar, which gear.ts knows by how black it is. */
const SOOT = 0.012, TARRED = 0.003;
const stained = (g: THREE.BufferGeometry, how: (x: number, y: number, z: number) => number, tar = false) => {
  const p = g.getAttribute('position'), own = g.getAttribute('color'), col = new Float32Array(p.count * 3), c = [1, 1, 1];
  for (let i = 0; i < p.count; i++) {
    const s = how(p.getX(i), p.getY(i), p.getZ(i)), k = 1 - s, baked = tar ? ease(0.72, 0.86, s) : 0; if (own) { c[0] = own.getX(i); c[1] = own.getY(i); c[2] = own.getZ(i); }
    const at = (v: number, warm: number) => { const d = Math.max(k * warm * v, Math.min(v, SOOT * warm)); return d + (TARRED * warm - d) * baked; };
    col.set([at(c[0], 1), at(c[1], 0.97 + 0.03 * k), at(c[2], 0.94 + 0.06 * k)], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
};
/** The chimney stands taller and stouter than it was made (#278), all of it by as much, its foot still well down in the roof. */
const STOUT = 1.24;
/** The stones built in Blender, with that on them, and the chimney's where they stand over the cabin's floor. */
export const sootyChimney = (soot: number) => (soot ? stained(gear('chimney'), (x, y, z) => chimneyStain(soot, x, y, z)) : gear('chimney')).scale(STOUT, STOUT, STOUT).translate(0, CHIMNEY.top - 3.55 * STOUT, 0);
/** `tar`: baked on so thick that it shines (gear.ts gives the blackest of it that). */
export const sootyHearth = (soot: number, tar = false) => (soot ? stained(gear('hearth'), (x, y, z) => hearthStain(soot, x, y, z), tar) : gear('hearth'));

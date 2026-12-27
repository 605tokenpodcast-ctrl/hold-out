/** What the hunt leaves to be seen and heard about you, put together for the world: the quiver on your back and the arrows lying out (#290, quiver.ts), and what's left of a kill (#295, guts.ts). */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import type { Coming } from './ahead';
import type { CampMats } from './camp';
import type { Puffs } from './fx';
import { Guts } from './guts';
import { nightHowls, snap } from './huntnoises';
import { stainMat } from './kill';
import { S } from './kit';
import type { Person } from './people';
import { Strays, brokeOn, quiverKey, quiverNow, quiverShape, since } from './quiver';

/** Jobs you turn to what's lying or standing there for, though the action has no tile of its own. */
const AT_KILL = new Set(['dress', 'skin', 'drag', 'haul']), AT_FRAME = new Set(['flesh', 'cure']);
/** Where to turn to for a job (tiles), if it's one of these. `frame`: Camp.frameAt. */
export function jobSpot(g: Game, id: string, frame: { x: number; z: number } | null | undefined): { x: number; y: number } | null {
  const c = g.s.carcass; if (AT_KILL.has(id) && c) return { x: c.x + 0.5, y: c.y + 0.5 };
  return AT_FRAME.has(id) && frame ? { x: frame.x / S, y: frame.z / S } : null;
}

export class HuntLook {
  readonly group = new THREE.Group();
  readonly guts: Guts; private strays: Strays; private soaked: THREE.Material | null = null;
  /** `floor`: the ground with the snow on it, in metres, at a place in tiles. */
  constructor(private g: Game, mats: CampMats, floor: (x: number, y: number) => number) { this.guts = new Guts(g, mats.raw, floor); this.strays = new Strays(mats.cut, floor); this.group.add(this.guts.group, this.strays.group); }

  /** Each frame out of doors. `job`: the action in hand; `rev`: changes with the lie of the snow; `steam`: its colour, and how much to save on it (0..1). */
  update(dt: number, dark: number, now: number, snow: number, rev: string, puffs: Puffs, job: string | null, steam: { col: [number, number, number]; thin: number }) {
    this.guts.update(rev); this.guts.steam(dt, puffs, job, steam.col, steam.thin); this.strays.update(dt, this.g, snow); nightHowls(this.g, dark, now / 1000);
  }
  /** Your quiver, at the right of the pack where the feathers stand clear of your shoulder: as many shafts in it as you have. */
  wear(you: Person) { you.sling('quiver', quiverKey(this.g), 'pack', [0.212, -0.42, 0.17], [0.05, 0.4, -0.085], (b, m) => quiverShape(b, m, quiverNow(this.g))); }
  /** Lets a shot be settled, and plays the arrow breaking if the log says that it did. */
  loosed<T>(shoot: () => T): T { const log = this.g.s.log, last = log[log.length - 1], out = shoot(), on = brokeOn(since(this.g.s.log, last)); if (on) snap(on); return out; }
  /** What isn't there when a run starts, for drawing ahead. */
  coming(): Coming[] { return [this.soaked ??= stainMat()]; }
  dispose() { this.guts.dispose(); this.strays.dispose(); this.soaked?.dispose(); this.group.removeFromParent(); }
}

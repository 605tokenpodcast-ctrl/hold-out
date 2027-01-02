/** What the hunt leaves to be seen and heard about you, put together for the world: what hangs on your pack (slung.ts), the arrows lying out (#290, quiver.ts), and what's left of a kill (#295, guts.ts). */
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
import { Strays, brokeOn, since } from './quiver';
import { Slung } from './slung';

/** Jobs you turn to what's lying or standing there for, though the action has no tile of its own. */
const AT_KILL = new Set(['dress', 'skin', 'drag', 'haul']), AT_FRAME = new Set(['flesh', 'cure']);
/** Where a job is done (tiles): how far that is from its outside (metres), and, if there's a side it has to be done from, which way that looks (as a figure is turned that stands there facing it). */
export interface JobSpot { x: number; y: number; r?: number; turn?: number }
/** What's taken up, or put back: the pile or the heap it lies in. */
const AT_PILE = new Set(['shoulder', 'shoulder-wood', 'unshoulder', 'setdown']);
/**
 * Where to turn to for a job, if it's one of these. `frame`: Camp.frameAt, worked at square to its bare side; `pile`: Camp.pile, where the woodpile (`wood`) or a heap (`heap` and its tile) is drawn, in metres.
 * What isn't drawn anywhere near is wherever you stand.
 */
export function jobSpot(g: Game, id: string, frame: { x: number; z: number; turn?: number } | null | undefined, pile?: (name: string) => { x: number; z: number } | null): JobSpot | null {
  const s = g.s, c = s.carcass; if (AT_KILL.has(id) && c) return { x: c.x + 0.5, y: c.y + 0.5 };
  if (AT_FRAME.has(id) && frame) return { x: frame.x / S, y: frame.z / S, ...(frame.turn === undefined ? {} : { turn: frame.turn }) };
  if (!AT_PILE.has(id) || !pile) return null;
  // Wood off the woodpile and back on it; the rest is in the heap where your things are, or the nearest you left.
  const near = (name: string, r: number): JobSpot | null => { const p = pile(name); return p && Math.hypot(p.x / S - s.x, p.z / S - s.y) < 2.2 ? { x: p.x / S, y: p.z / S, r } : null; };
  const wood = id === 'shoulder-wood' || id === 'unshoulder' && s.heft === 'wood', heaps = [...(s.at ? [s.at] : []), ...(s.heaps ?? [])].map((h) => near(`heap${h.x},${h.y}`, 0.42)).filter((h) => !!h);
  return (wood ? near('wood', 0.4) : null) ?? heaps[0] ?? null;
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
  /** What hangs on your pack, each frame once you stand as you stand (slung.ts). `indoors`: there your things lean against the wall. */
  wear(you: Person, dt: number, indoors: boolean) { this.slung.wear(this.g, you, dt, indoors); } private slung = new Slung();
  /** Lets a shot be settled, and plays the arrow breaking if the log says that it did. */
  loosed<T>(shoot: () => T): T { const log = this.g.s.log, last = log[log.length - 1], out = shoot(), on = brokeOn(since(this.g.s.log, last)); if (on) snap(on); return out; }
  /** What isn't there when a run starts, for drawing ahead. */
  coming(): Coming[] { const g = this.guts.mat3d; return [this.soaked ??= stainMat(), ...(g ? [g] : [])]; }
  dispose() { this.guts.dispose(); this.strays.dispose(); this.soaked?.dispose(); this.group.removeFromParent(); }
}

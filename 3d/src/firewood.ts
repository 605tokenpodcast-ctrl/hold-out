/**
 * Your firewood, split: how it lies in the stack by your camp (camp.ts) and by the hearth indoors (room.ts), the block it's split on, and the kindling beside it.
 * The pieces are built in Blender (../art/blender/wood) on the camp's own picture of timber, and were let down on each other there one by one (art/woodpile.json), so
 * any number of them, from the first, make a stack that stands. Looks only. Until they've come, the camp and the room draw round logs.
 */
import * as THREE from 'three';
import { cut, type Cut } from './gear';
import { TIMBER, clamp, trs } from './kit';
import stack from './art/woodpile.json';

/** `at`, `turn` and `flip`: where a piece lies. `span`: what it covers, seen from the end: from x to x and from y to y. Metres; the pieces run along z. */
interface Lies { piece: string; at: number[]; turn: number; flip: boolean; span: number[] }
const LIES: Lies[] = stack.lie;
/** How many pieces there are to lay. */
export const PIECES = LIES.length;

/** Felled not long ago (#291): beside dry wood its bark is still dark, or white if it's birch, and what's under it as pale as the day it was cut. */
const GREEN = {
  spruce: { bark: [0.42, 0.27, 0.19], split: [1.7, 1.95, 2.0], end: [2.1, 2.4, 2.4] },
  birch: { bark: [1.8, 1.8, 1.8], split: [1.75, 2.1, 2.5], end: [2.15, 2.55, 3.1] },
} as const;
/** Which of the timber's strips a place across its picture is on. */
const strip = (u: number) => (u < (TIMBER.bark[1] + TIMBER.wood[0]) / 2 ? 'bark' : u < (TIMBER.wood[1] + TIMBER.endU - TIMBER.endR * 0.25) / 2 ? 'split' : 'end');
/** One piece, dry or `green`, about its own middle. */
export function piece(name: Cut, green: keyof typeof GREEN | null = null): THREE.BufferGeometry {
  const g = cut(name); if (!green) return g;
  const uv = g.attributes.uv, c = g.attributes.color;
  for (let i = 0; i < uv.count; i++) {
    const on = strip(uv.getX(i)), k = GREEN[green][on]; c.setXYZ(i, Math.min(1, c.getX(i) * k[0]), Math.min(1, c.getY(i) * k[1]), Math.min(1, c.getZ(i) * k[2]));
    if (on === 'end') uv.setY(i, uv.getY(i) + TIMBER.endV[1] - TIMBER.endV[0]); // the end that's freshly sawn
  }
  return g;
}

/**
 * The first `n` pieces of the stack, those felled last on top: `green` of them, and `birch` of those birch.
 * What lies under other wood is in its shade, and no snow falls on it: snow is laid by which way a face looks (kit.ts), so there it looks down a little.
 */
export function stacked(n: number, green = 0, birch = 0): THREE.BufferGeometry[] {
  const lies = LIES.slice(0, n), p = new THREE.Vector3(), d = new THREE.Vector3();
  return lies.map((l, i) => {
    const left = lies.length - 1 - i, g = piece(l.piece as Cut, left >= green ? null : left < birch ? 'birch' : 'spruce').applyMatrix4(trs(l.at as [number, number, number], [0, l.flip ? Math.PI : 0, l.turn]));
    const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color;
    for (let k = 0; k < P.count; k++) {
      p.fromBufferAttribute(P, k); if (!lies.some((o) => o !== l && p.x > o.span[0] + 0.015 && p.x < o.span[1] - 0.015 && (o.span[2] + o.span[3]) / 2 > p.y + 0.01)) continue;
      C.setXYZ(k, C.getX(k) * 0.5, C.getY(k) * 0.5, C.getZ(k) * 0.5); d.fromBufferAttribute(N, k);
      if (Math.abs(d.z) < 0.8) { d.y = Math.min(d.y, -0.1); d.normalize(); N.setXYZ(k, d.x, d.y, d.z); }
    }
    return g;
  });
}
/** The same wood in shorter lengths, for the hearth: `long` of its length and `thick` of its thickness, its bark no more drawn out than before. */
export function shorter(g: THREE.BufferGeometry, long: number, thick: number): THREE.BufferGeometry {
  const uv = g.attributes.uv; let from = Infinity; for (let i = 0; i < uv.count; i++) if (strip(uv.getX(i)) !== 'end') from = Math.min(from, uv.getY(i));
  for (let i = 0; i < uv.count; i++) if (strip(uv.getX(i)) !== 'end') uv.setY(i, from + (uv.getY(i) - from) * long / thick);
  const N = g.attributes.normal, d = new THREE.Vector3(), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { P.setXYZ(i, P.getX(i) * thick, P.getY(i) * thick, P.getZ(i) * long); d.fromBufferAttribute(N, i); d.set(d.x / thick, d.y / thick, d.z / long).normalize(); N.setXYZ(i, d.x, d.y, d.z); }
  return g;
}
/** Lets a shape down (or up) at each corner to the ground there: `lie` is how high that is over where the shape stands. */
export function onSlope(g: THREE.BufferGeometry, lie: (x: number, z: number) => number): THREE.BufferGeometry { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + lie(p.getX(i), p.getZ(i))); return g; }

/** Where the block may stand (metres from the middle of the stack, as that's turned): clear of the wood, with room to swing. */
const ROUND: [number, number][] = [[-1.35, 0.75], [1.5, 0.95], [-1.35, -0.75], [1.5, -0.95], [0.1, 1.5], [-0.1, -1.5]];
/** The first of those places that's `free` (asked in the world's own metres from the stack), or none. `turn`: how the stack is turned. */
export function blockSpot(turn: number, free: (x: number, z: number) => boolean): [number, number] | null {
  const c = Math.cos(turn), s = Math.sin(turn); for (const [x, z] of ROUND) { const X = x * c + z * s, Z = z * c - x * s; if (free(X, Z)) return [X, Z]; } return null;
}
/** How steep the ground may be under a stack (metres a metre) before it's levelled for it. */
export const STEEP = 0.7;
export const gentle = (k: number) => clamp(k, -STEEP, STEEP);

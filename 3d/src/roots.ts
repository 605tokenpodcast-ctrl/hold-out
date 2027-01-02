/**
 * Roots that run over the forest floor from the trees near you: out from the foot of the trunk, winding, forking once or twice, under the litter here
 * and out of it there, and down into the ground at their tips. Each lies on the ground itself, so they're worked out tree by tree as you come near
 * and drawn as one shape, in the bark and moss of a fallen log (plants.ts).
 */
import * as THREE from 'three';
import { CUT, S, clamp, rand } from './kit';
import { trunk } from './logs';
import { DETAIL } from './models';

/** A tree: where it stands (tiles), how thick it is at the foot (metres), and its own number. */
export interface Rooted { id: number; x: number; y: number; r: number; /** Whether it's a tree still, not a stump. */ stands?(): boolean }
interface Ground { at(x: number, y: number): number }
type V = [number, number, number];

/** How far off they're drawn, and fallen sticks (tiles), the length of one piece (metres), and the most points and corners there's room for. */
const REACH = 8, SMALL = 4.5, STEP = 0.17, POINTS = 50000, CORNERS = 210000;
/** Round places kept clear (tiles): the floor of a camp. */
export type Clear = { x: number; y: number; r: number };

/** The roots of one tree, in metres on the map. */
export function rootsOf(land: Ground, t: Rooted, sides: number, clear: readonly Clear[] = []): THREE.BufferGeometry[] {
  const u = rand(t.id * 131 + 7), out: THREE.BufferGeometry[] = [], big = clamp(t.r / 0.16, 0.6, 1.5), n = 4 + Math.floor(u() * 2.99), first = u() * 6.283;
  const run = (x: number, z: number, way: number, thick: number, long: number, forks: number) => {
    const line: V[] = [], r: number[] = [], n = Math.max(4, Math.round(long / STEP)), slow = u() * 6.283, sink = u() * 6.283, bend = (u() - 0.5) * 0.9; let kids = forks;
    for (let i = 0; i <= n; i++) {
      const k = i / n, rr = thick * (0.2 + 0.8 * (1 - k) ** 1.5) * (1 + 0.14 * Math.sin(i * 1.7 + slow));
      if (clear.some((c) => Math.hypot(x / S - c.x, z / S - c.y) < c.r)) break;
      // Half out of the ground where it leaves the trunk, then over and under the litter, and under for good at the tip.
      const up = rr * (0.6 * Math.sin(k * long * 2.6 + sink) * clamp(k * 5)) - 1.9 * rr * clamp((k - 0.75) * 4);
      line.push([x, land.at(x / S, z / S) + up, z]); r.push(rr);
      if (kids && k > 0.22 && u() < 0.22) { kids--; run(x, z, way + (u() < 0.5 ? -1 : 1) * (0.45 + u() * 0.5), rr * 0.68, long * (1 - k) * (0.6 + u() * 0.4), 0); }
      way += (Math.sin(i * 0.55 + slow) * 0.11 + (u() - 0.5) * 0.20 + bend / n) * (k < 0.08 ? 0.3 : 1); x += Math.cos(way) * long / n; z += Math.sin(way) * long / n;
    }
    if (line.length > 3) { const g = trunk(line, r, sides, [false, false], t.id + out.length), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + 8); out.push(g); } // (by which the bark's shader knows a root: less moss grows on one)
  };
  for (let i = 0; i < n; i++) { const a = first + (i + (u() - 0.5) * 0.6) / n * 6.283; run(t.x * S + Math.cos(a) * t.r * 0.8, t.y * S + Math.sin(a) * t.r * 0.8, a, (0.042 + 0.032 * u()) * big, (1.4 + 2.2 * u()) * big, 1 + Math.floor(u() * 1.99)); }
  return out;
}

/** What a tree has dropped about its foot: dead sticks, gone grey. */
export function droppedBy(land: Ground, t: Rooted, clear: readonly Clear[] = []): THREE.BufferGeometry[] {
  const u = rand(t.id * 77 + 5), out: THREE.BufferGeometry[] = [], spot = (far: number) => { const a = u() * 6.283, d = t.r + 0.15 + far * u() ** 0.8; return [t.x * S + Math.cos(a) * d, t.y * S + Math.sin(a) * d]; };
  const lay = (x: number, z: number, way: number, long: number, n: number, bend: number, thick: (k: number) => number, over: number, grey: number) => {
    const line: V[] = [], r: number[] = [];
    for (let i = 0; i <= n; i++) { const k = i / n, w = way + bend * (k - 0.5); r.push(thick(k)); line.push([x, land.at(x / S, z / S) + over, z]); x += Math.cos(w) * long / n; z += Math.sin(w) * long / n; }
    // Stiff: it lies on the two highest places under it.
    const a = line[0][1], b = line[n][1]; let up = 0; for (let i = 1; i < n; i++) up = Math.max(up, line[i][1] - (a + (b - a) * i / n)); for (let i = 0; i <= n; i++) line[i][1] = a + (b - a) * i / n + up;
    const g = trunk(line, r, 4, [false, false], t.id + out.length), c = g.attributes.color.array, uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + 8); for (let i = 0; i < c.length; i++) c[i] *= grey; out.push(g);
  };
  const free = (x: number, z: number) => !clear.some((c) => Math.hypot(x / S - c.x, z / S - c.y) < c.r);
  for (let i = 0, n = 11 + u() * 9; i < n; i++) {
    const [x, z] = spot(2.6), way = u() * 6.283, long = 0.25 + 1.0 * u() ** 2, thick = 0.005 + long * 0.011, grey = 1.1 + 1.3 * u(); if (!free(x, z)) continue;
    lay(x, z, way, long, 4, (u() - 0.5) * 1.1, (k) => thick * (1 - 0.7 * k), thick * 0.6, grey);
    for (let f = 0; f < long * 3.2 - 0.9; f++) { const at = 0.25 + 0.5 * u(); lay(x + Math.cos(way) * long * at, z + Math.sin(way) * long * at, way + (u() < 0.5 ? -0.7 : 0.7), long * (0.2 + 0.25 * u()), 3, 0.3, (k) => thick * 0.55 * (1 - 0.6 * k), thick * 0.7, grey); };
  }
  return out;
}

const PARTS = [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const;
/**
 * A tree that stands between you and the camera is taken out of the picture, all of it (`tree` in kit.ts), and its roots go down into the ground as it goes:
 * left lying, they ran out from nothing, sawn off. `aStem` is where their tree stands (metres); a stump's stay, and so does what has none (fallen logs: 0).
 */
export const SINKS = {
  vpars: 'attribute vec2 aStem; uniform vec3 uEye, uWork; uniform float uCut;',
  vmain: `if (uCut > 0.5 && aStem.x > 0.0 && (uWork.z < 0.5 || distance(aStem, uWork.xy) > 0.35)) {
            vec2 stem = aStem - uEye.xz, toMe = uMe.xz - uEye.xz; float along = dot(stem, toMe) / max(1e-4, dot(toMe, toMe));
            float down = 0.3 * (1.0 - smoothstep(${CUT.tree.path[0].toFixed(2)}, ${CUT.tree.path[1].toFixed(2)}, distance(stem, toMe * clamp(along, 0.0, 1.0)))) * (1.0 - smoothstep(0.92, 1.0, along)); transformed.y -= down; wpp.y -= down;
          }`,
};
export class Roots {
  /** What's drawn: give it to a mesh. */
  readonly geo = new THREE.BufferGeometry();
  private made = new Map<string, THREE.BufferGeometry[]>(); private stems = new Map<string, readonly [number, number]>(); private key = '';
  constructor(private land: Ground, private trees: readonly Rooted[]) {
    for (const [name, size] of PARTS) this.geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(POINTS * size), size).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aStem', new THREE.BufferAttribute(new Float32Array(POINTS * 2), 2).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(new THREE.BufferAttribute(new Uint32Array(CORNERS), 1).setUsage(THREE.DynamicDrawUsage)); this.geo.setDrawRange(0, 0);
  }
  private want: [string, () => THREE.BufferGeometry[]][] = []; private due = false;
  /**
   * Lays out those round a spot (tiles). Call it for every picture: trees you come near have theirs worked out two at a time, or each step would be felt.
   * Under deep snow there are none to see, nor on a slow device.
   */
  update(x: number, y: number, snow: number, clear: readonly Clear[] = []) {
    const none = snow > 0.55 || DETAIL.least > 1, key = none ? '' : `${Math.round(x)},${Math.round(y)}|${DETAIL.least}|${clear.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join()}`;
    if (key !== this.key) {
      this.key = key; this.due = true; this.want = []; this.stems.clear();
      const far = (t: Rooted) => Math.hypot(t.x - x, t.y - y);
      if (!none) for (const t of this.trees.filter((t) => far(t) < REACH).sort((a, b) => far(a) - far(b))) {
        const by = clear.filter((c) => Math.hypot(t.x - c.x, t.y - c.y) < c.r + 3), sides = DETAIL.least || far(t) > SMALL ? 4 : 6, name = `${t.id}|${by.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join()}|`;
        this.want.push([`${name}${sides}`, () => rootsOf(this.land, t, sides, by)]); this.stems.set(`${name}${sides}`, t.stands?.() ?? true ? [t.x * S, t.y * S] : [0, 0]); if (sides === 6) this.want.push([`${name}s`, () => droppedBy(this.land, t, by)]);
      }
    }
    if (!this.due) return;
    const old = this.want.filter(([name]) => this.made.has(name)).length; let more = old * 2 < this.want.length ? Infinity : 2; // (all at once at the start)
    for (const [name, make] of this.want) if (!this.made.has(name)) { if (!more--) return; this.made.set(name, make()); }
    this.due = false; this.lay();
  }
  private lay() {
    let points = 0, corners = 0; const near = new Set(this.want.map(([name]) => name)), to = this.geo.index!.array;
    const at = this.geo.attributes.aStem as THREE.BufferAttribute, stem = at.array as Float32Array;
    for (const name of near) for (const g of this.made.get(name)!) {
      const n = g.attributes.position.count, ix = g.index!.array; if (points + n > POINTS || corners + ix.length > CORNERS) break;
      for (const [name, size] of PARTS) (this.geo.attributes[name].array as Float32Array).set(g.attributes[name].array as Float32Array, points * size);
      const [u, v] = this.stems.get(name) ?? [0, 0]; for (let i = points; i < points + n; i++) { stem[i * 2] = u; stem[i * 2 + 1] = v; }
      for (let i = 0; i < ix.length; i++) to[corners + i] = ix[i] + points; points += n; corners += ix.length;
    }
    for (const name of this.made.keys()) if (!near.has(name)) this.made.delete(name);
    this.geo.setDrawRange(0, corners);
    for (const [name, size] of PARTS) { const a = this.geo.attributes[name] as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, points * size); a.needsUpdate = true; }
    at.clearUpdateRanges(); at.addUpdateRange(0, points * 2); at.needsUpdate = true;
    const a = this.geo.index!; a.clearUpdateRanges(); a.addUpdateRange(0, corners); a.needsUpdate = true;
  }
}

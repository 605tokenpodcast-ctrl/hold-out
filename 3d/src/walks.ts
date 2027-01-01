/**
 * Two and a half minutes of real people setting off, stopping, going round bends and turning about, from a stroll to a fast run: motion capture
 * (art/walks.py, art/walks.bin), thirty moments a second, each told both as it was and in a mirror. walker.ts picks from it.
 */
import file from './art/walks.bin?url';
import { packed } from './packed';

/** How the body is held, metres and radians, under the names hold.ts gives them. */
export const BODY = ['px', 'py', 'pz', 'pyaw', 'ppitch', 'proll', 'lean', 'twist', 'roll', 'nod', 'turn', 'sL', 'oL', 'eL', 'iL', 'sR', 'oR', 'eR', 'iR'] as const;
export type Pose = Record<(typeof BODY)[number], number>;
/** Where a foot is from the walker (x to the right, z behind), how high, heel up, which way it points, and whether it bears weight. */
export interface Sole { x: number; z: number; y: number; heel: number; a: number; down: boolean }
/** What's compared (walker.ts): both feet (x, z, y, and how they move over the ground), how the walker goes, where they'll be and face in SOON seconds, and how fast they're going by then. */
export const FACTS = 24, SOON = [0.2, 0.4, 0.7] as const;

const FOOT = ['fx', 'fz', 'fy', 'fp', 'fa', 'down'] as const;
/** What a mirror turns round, of the body: and the arms change places. */
const FLIP = new Set<string>(['px', 'pyaw', 'proll', 'twist', 'roll', 'turn']);
const swap = (k: string) => (/^[soei]L$/.test(k) ? k[0] + 'R' : /^[soei]R$/.test(k) ? k[0] + 'L' : k);

export class Walks {
  readonly n: number; readonly fps: number;
  /** For each moment, the last of its recording. */
  readonly end: Int32Array; readonly start: Int32Array;
  /** FACTS numbers for each moment, then the same again for each in the mirror. */
  readonly facts: Float32Array;
  private k: Record<string, Float32Array> = {};
  constructor(b: Uint8Array) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), long = v.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + long))) as { fps: number; keys: string[]; clips: [string, number][] };
    this.fps = head.fps; const n = this.n = head.clips.reduce((s, c) => s + c[1], 0); this.end = new Int32Array(n); this.start = new Int32Array(n);
    head.keys.forEach((key, j) => { const a = this.k[key] = new Float32Array(n); let sum = 0; for (let i = 0; i < n; i++) { sum = (sum + v.getInt16(4 + long + (j * n + i) * 2, true)) << 16 >> 16; a[i] = sum / 2000; } });
    let at = 0; for (const [, l] of head.clips) { this.end.fill(at + l - 1, at, at + l); this.start.fill(at, at, at + l); at += l; }
    this.facts = new Float32Array(n * 2 * FACTS); for (let i = 0; i < n; i++) for (const m of [0, 1]) this.tell(i, !!m, this.facts, (i + m * n) * FACTS);
  }
  private num(key: string, i: number) { const a = this.k[key], j = Math.floor(i), e = this.end[j]; return j >= e ? a[e] : a[j] + (a[j + 1] - a[j]) * (i - j); }
  /** How the body is at a moment. */
  pose(i: number, mirror: boolean, out: Partial<Pose> = {}): Pose {
    for (const k of BODY) out[k] = mirror ? (FLIP.has(k) ? -1 : 1) * this.num(swap(k), i) : this.num(k, i);
    return out as Pose;
  }
  /** And its feet: 0 the left. */
  sole(i: number, mirror: boolean, foot: number): Sole {
    const s = (foot === 1) !== mirror ? 'R' : 'L', w = mirror ? -1 : 1, [x, z, y, heel, a, down] = FOOT.map((k) => this.num(k + s, i));
    return { x: x * w, z, y, heel, a: a * w, down: down > 0.5 };
  }
  /** Where the walker is `later` seconds on from a moment, from where they are and face at it, and how far round they've turned. */
  on(i: number, mirror: boolean, later: number): { x: number; z: number; yaw: number } {
    const j = Math.min(this.end[Math.floor(i)], i + later * this.fps), over = i + later * this.fps - j, K = this.k, yaw = this.num('yaw', i), c = Math.cos(yaw), s = Math.sin(yaw), w = mirror ? -1 : 1;
    // Past the end of a recording they go on as they were.
    const e = this.end[Math.floor(i)], dx = this.num('x', j) - this.num('x', i) + (over > 0 ? (K.x[e] - K.x[e - 1]) * over : 0), dz = this.num('z', j) - this.num('z', i) + (over > 0 ? (K.z[e] - K.z[e - 1]) * over : 0);
    return { x: (dx * c - dz * s) * w, z: dx * s + dz * c, yaw: (this.num('yaw', j) - yaw) * w };
  }
  /** How they go just then, metres a second, as they face. */
  going(i: number, mirror: boolean): { x: number; z: number } {
    const j = Math.max(this.start[Math.floor(i)], Math.min(this.end[Math.floor(i)] - 1, i - 0.5)), p = this.on(j, mirror, 1 / this.fps); return { x: p.x * this.fps, z: p.z * this.fps };
  }
  private tell(i: number, mirror: boolean, out: Float32Array, at: number) {
    const v = this.going(i, mirror), a = Math.max(this.start[i], i - 1), b = Math.min(this.end[i], i + 1), T = (b - a) / this.fps, turn = this.on(a, mirror, T), c = Math.cos(turn.yaw), s = Math.sin(turn.yaw);
    for (let f = 0; f < 2; f++) {
      const p = this.sole(i, mirror, f), q = this.sole(a, mirror, f), r = this.sole(b, mirror, f), wx = turn.x + r.x * c + r.z * s - q.x, wz = turn.z + r.z * c - r.x * s - q.z;
      out.set([p.x, p.z, p.y, p.down ? 0 : wx / T, p.down ? 0 : wz / T], at + f * 5);
    }
    out[at + 10] = v.x; out[at + 11] = v.z;
    SOON.forEach((t, k) => { const p = this.on(i, mirror, t); out.set([p.x, p.z, p.yaw, 0], at + 12 + k * 4); });
    const l = SOON[SOON.length - 1], p = this.on(i, mirror, l - 0.1), q = this.on(i, mirror, l + 0.2); out[at + FACTS - 1] = Math.hypot(q.x - p.x, q.z - p.z) / 0.3;
  }
}

let got: Walks | null = null, coming: Promise<void> | null = null;
export const walks = () => got;
export function loadWalks(): Promise<void> {
  return coming ??= packed(file).then((b) => { got = new Walks(b); }).catch(() => { setTimeout(() => { coming = null; void loadWalks(); }, 15000); });
}

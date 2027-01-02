/** What you sleep in and under (src/gear.ts), and the sheet that's drawn up over you as you lie down (src/spread.ts). */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ACTS } from '../src/acts/index';
import { begin, clockAt, type Hands } from '../src/acts';
import { bedNet, gear, loadGear, robeLies } from '../src/gear';
import { REST } from '../src/hold';
import { draw, spread } from '../src/spread';

const pose = (ms: number) => { const d = begin('sleep-blanket', ACTS['sleep-blanket'], 9000), h = { ...REST }, x: Hands = { tool: null, held: [NaN, NaN], props: [] }, c = clockAt(d, ms); d.act.pose(h, c, x); return { h, x, t: c.t }; };
describe('bedding', () => {
  beforeAll(async () => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await loadGear(); });
  it('lies on the bed: nothing of it stands high over it, or hangs through the floor', () => {
    for (const [n, top] of [['bag', 0.16], ['blanket', 0.24], ['blanketlow', 0.16], ['pad', 0.08]] as const) { const b = new THREE.Box3().setFromBufferAttribute(gear(n).attributes.position as THREE.BufferAttribute); expect(b.max.y, n).toBeLessThan(top); expect(b.min.y, n).toBeGreaterThan(-0.14); expect(b.max.z - b.min.z, n).toBeGreaterThan(1.4); }
    for (const low of [true, false]) { const at = robeLies(low); for (let u = 0; u <= 1; u += 0.1) for (let v = 0; v <= 1; v += 0.1) { const [x, y, z] = at(u, v); expect(Math.abs(x)).toBeLessThan(0.7); expect(y).toBeLessThan(0.16); expect(Math.abs(z)).toBeLessThan(1.3); } expect(at(1, 0.5)[0]).toBeGreaterThan(at(0, 0.5)[0]); }
  });
  it('is one sheet, whole, that follows your hands and nowhere jumps', () => {
    expect(bedNet().length).toBe(11 * 17 * 31 * 3); let was: Float32Array | null = null, far = 0;
    for (const kind of ['wool', 'quilt', 'fur'] as const) {
      const g = spread(kind), P = g.attributes.position, N = g.attributes.normal; was = null;
      for (let t = 1.1; t < 3.3; t += 1 / 60) {
        draw(g, kind, t); const now = Float32Array.from(P.array); for (let i = 0; i < now.length; i++) if (!Number.isFinite(now[i])) throw new Error(`${kind} ${t}: corner ${i} is nowhere`);
        for (let i = 0; i < N.count; i += 7) expect(Math.hypot(N.getX(i), N.getY(i), N.getZ(i))).toBeCloseTo(1, 3);
        if (was && kind === 'wool') for (let i = 0; i < now.length; i += 3) far = Math.max(far, Math.hypot(now[i] - was[i], now[i + 1] - was[i + 1], now[i + 2] - was[i + 2])); was = now;
      }
    }
    expect(far).toBeLessThan(0.09);
    // Its edge is in the hands, from when they've hold of it.
    const g = spread('wool'), P = g.attributes.position; for (const ms of [1700, 1900, 2100, 2400, 2900]) { const { h, x, t } = pose(ms); expect(x.props.map((q) => q.what)).toEqual(['camp-wool']); draw(g, 'wool', t); for (const hand of [[h.lx, h.ly, h.lz], [h.rx, h.ry, h.rz]]) { let near = 9; for (let i = 30 * 17; i < 31 * 17; i++) near = Math.min(near, Math.hypot(P.getX(i) - hand[0], P.getY(i) - hand[1], P.getZ(i) - hand[2])); expect(near, `${ms} ms`).toBeLessThan(0.1); } }
  });
});

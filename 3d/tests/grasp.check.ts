/** Fingers (fingers.ts), and how they close on what's in the hand (grasp.ts). */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { begin } from '../src/acts';
import { ACTS, loadActs } from '../src/acts/late';
import { BONES, HAND } from '../src/figure';
import { JOINTS, KNUCKLE, LENGTH, THICK, points, type Pose } from '../src/fingers';
import { ASIDE, RUNS, TIPS, closed, cuts, depth, middle, pinched, rod, LANES } from '../src/grasp';
import { loadModel } from '../src/models';
import { Person } from '../src/people';

const V = THREE.Vector3;
/** Places along the middle of each finger, from its knuckle to its tip. */
const along = (p: Pose) => [0, 1, 2, 3, 4].map((i) => { const at = new V(...KNUCKLE[i]), d = new V(), out: THREE.Vector3[] = []; for (let j = 0; j < 3; j++) { points(p, i, j, d); for (let k = 1; k <= 4; k++) out.push(at.clone().addScaledVector(d, LENGTH[i][j] * k / 4)); at.addScaledVector(d, LENGTH[i][j]); } return out; });
interface Seen { body: { hands: { joints: THREE.Bone[] }[] }; gripped: { pose: Pose | null }[]; fists: { wrist: THREE.Vector3; hand: THREE.Quaternion }[]; grip: number[]; fits: { palm: number; down: number }[]; wrists: { slant: number }[]; tools: Map<string, THREE.Object3D>; j: Record<string, number> }

describe('a hand that closes', () => {
  it('touches a rod of any thickness, however aslant it lies, with every finger and without going into it', () => {
    for (const r of [0.01, 0.0147, 0.02, 0.028, 0.036]) for (const s of [0, 0.2, 0.47]) {
      const p = closed(rod(r, s))!, c = new V(0.0155 + r, RUNS - ASIDE * s / 0.47, 0), ax = new V(0, Math.sin(s), Math.cos(s)); expect(p, `${r} ${s}`).toBeTruthy();
      along(p).forEach((list, i) => { const g = Math.min(...list.slice(i > 3 ? 4 : 0).map((q) => q.sub(c).cross(ax).length() - r - THICK[i])) * 1000; expect(g, `finger ${i} on ${r} at ${s}, mm`).toBeGreaterThan(-6); if (i < 4) expect(g, `finger ${i} on ${r} at ${s}, mm`).toBeLessThan(1); });
    }
  });
  it('is null where there is nothing to close on', () => { expect(closed(LANES.map(() => []))).toBeNull(); });
  it('holds what is thin between the tips of its finger and its thumb', () => {
    for (const r of [0.0006, 0.002, 0.0042, 0.008]) {
      const c = rod(r).map((q) => q.map((v, k) => v + (k % 2 ? TIPS[1] - RUNS : TIPS[0] - 0.0155 - r))), p = pinched(c), [finger, second, , , thumb] = along(p).map((list) => list.slice(8)), off = (list: THREE.Vector3[], i: number) => (Math.min(...list.map((q) => Math.hypot(q.x - TIPS[0], q.y - TIPS[1]))) - r - THICK[i]) * 1000;
      expect(Math.abs(off(finger, 0)), `finger on ${r}, mm`).toBeLessThan(2.5); expect(Math.abs(off(thumb, 4)), `thumb on ${r}, mm`).toBeLessThan(5); expect(off(second, 1), `second finger by ${r}, mm`).toBeGreaterThan(-4);
    }
  });
  it('bends the joints of the gloves, and nothing else of them: each corner\'s shares still add up', async () => {
    vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await loadModel('survivor');
    const p = new Person('you'), body = p.root.children[0] as THREE.SkinnedMesh; p.update(1 / 60, 0, { stride: null, speed: 0 }); const J = body.geometry.attributes.skinIndex, W = body.geometry.attributes.skinWeight, P = body.geometry.attributes.position, used = new Set<number>(); let n = 0;
    for (let i = 0; i < W.count; i++) { let sum = 0, on = false; for (let k = 0; k < 4; k++) { const w = W.getComponent(i, k); sum += w; if (w > 0 && J.getComponent(i, k) >= BONES.length) { on = true; used.add(J.getComponent(i, k)); } } expect(Math.abs(sum - (W.normalized ? 1 : 255))).toBeLessThan(1e-5); if (on) { n++; expect(Math.abs(P.getX(i))).toBeGreaterThan(0.4); expect(P.getY(i)).toBeLessThan(1.1); } }
    expect(n).toBeGreaterThan(1000); expect(used.size).toBe(JOINTS * 2); expect(Math.max(...used)).toBe(BONES.length + JOINTS * 2 - 1); expect(body.skeleton.bones.length).toBe(BONES.length + JOINTS * 2); p.dispose();
  });
  it('has hold of every tool: no finger deep in its handle, and most of them on it', async () => {
    await Promise.all([loadModel('tools'), loadActs()]); const p = new Person('you'), S = p as unknown as Seen; let now = 0;
    for (const [act, tool, hands] of [['fell-axe', 'axe', [0, 1]], ['fell-hatchet', 'hatchet', [1]], ['fell-saw', 'saw', [1]], ['boughs-knife', 'knife', [1]], ['water-chip', 'hatchet', [1]]] as const) for (const ms of [900, 1500, 2100]) {
      const doing = begin(act, ACTS[act], 6000); for (let k = 0; k < 40; k++) p.update(0.05, now += 50, { stride: null, speed: 0, act: { doing, ms } } as Parameters<Person['update']>[2]);
      for (const i of hands) {
        expect(S.grip[i], `${act}: hand ${i}`).toBeGreaterThan(0.9); const F = S.fists[i], h = HAND[i], back = new THREE.Matrix4().compose(F.wrist, F.hand, new V(1, 1, 1)).multiply(new THREE.Matrix4().makeBasis(h.palm, h.down, h.fwd)).invert(), c = cuts(S.tools.get(tool)!, back).map((q, l) => middle(q, [S.fits[i].palm, S.fits[i].down + LANES[l] * Math.tan(S.wrists[i].slant)])?.parts ?? []), pose = S.gripped[i].pose; expect(pose, `${act} at ${ms}: hand ${i} closed`).toBeTruthy();
        const g = along(pose!).slice(0, 4).map((list, f) => Math.min(...list.map((q) => (c[f].length ? depth(q.x, q.y, c[f]) : 0.01))) - THICK[f]); expect(Math.min(...g) * 1000, `${act} at ${ms}: hand ${i}, mm`).toBeGreaterThan(-6); expect(g.filter((v) => v < 0.004).length, `${act} at ${ms}: hand ${i}, fingers on it: ${g.map((v) => (v * 1000).toFixed(0))}`).toBeGreaterThan(2);
      }
    }
    p.dispose();
  });
});

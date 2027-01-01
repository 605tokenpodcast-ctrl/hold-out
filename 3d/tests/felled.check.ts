import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Felled, Topple, landsIn, wayDown, type Build, type Part, type Tree } from '../src/felled';

/** A tree as the game draws them: how high and wide against one of size 1, and how far its boughs reach. */
const tree = (kind: Tree, s: number, w: number): Build => {
  const top = { spruce: 8.4, birch: 8.2, snag: 6.4 }[kind], cut = { spruce: 0.4, birch: 0.36, snag: 0.4 }[kind], reach = { spruce: [0.7, 0.9, 0.95, 0.8, 0.65, 0.5, 0.35, 0.12], birch: [0.1, 0.1, 0.6, 1, 1.3, 1.4, 1.1, 0.6], snag: [0.12, 0.3, 0.4, 0.4, 0.3, 0.2, 0.1, 0.05] }[kind];
  return { kind, long: (top - cut) * s, r: Array.from({ length: 8 }, (_, i) => ((kind === 'birch' ? 0.12 : 0.157) * (1 - Math.min(0.9, (cut + i * (top - cut) / 7) / (top + 0.2))) ** 0.85 + 0.007) * w), reach: reach.map((v) => v * w) };
};
const SIZES = [[0.55, 0.55], [1, 1], [1.3, 0.9], [1.6, 1.6]], KINDS: Tree[] = ['spruce', 'birch', 'snag'];
/** Lets it fall on ground that climbs by `slope` the way it goes. */
function fell(T: Build, slope = 0, seed = 3, dt = 1 / 60) {
  const F = new Topple(T, 0, 0.4 * T.long / 8, 0, 0, (x) => x * slope, seed), out = { F, at10: 0, torn: 0, lands: [] as number[], mid: 0, worst: 0, lowest: 9, sprung: 0 }; const up = () => F.lengths.reduce((a, b) => a + b.mass * 9.81 * b.x.y, 0);
  while (!F.still) {
    const had = F.P.energy + up(), before = F.P.time; for (const q of F.step(dt)) if (q.what === 'tears') out.torn = F.lean; else out.lands.push(F.P.time);
    if (!out.mid && (F as unknown as { landed: boolean[] }).landed.slice(3).some(Boolean)) out.mid = F.P.time;
    if (before > 0.2 && F.lean > 0.15) out.worst = Math.max(out.worst, (F.P.energy + up() - had) / (F.weight * T.long));
    if (!out.at10 && F.lean > 0.17) out.at10 = F.P.time; for (const b of F.lengths) out.lowest = Math.min(out.lowest, b.x.y - b.x.x * slope); const tip = F.lengths[6].x; if (out.lands.length > 6 && F.P.time > out.lands[6] + 0.4) out.sprung = Math.max(out.sprung, tip.y - tip.x * slope);
  }
  return out;
}

describe('a felled tree', () => {
  it('goes over as a real one does: slowly at first, the hinge tearing past halfway, a tall one taking longer', () => {
    for (const kind of KINDS) {
      const down = SIZES.map(([s, w]) => { const r = fell(tree(kind, s, w)), mid = r.mid; expect(mid, kind).toBeGreaterThan(1.9); expect(mid, kind).toBeLessThan(3.6); expect(r.at10 / mid).toBeGreaterThan(0.35); expect(r.torn).toBeGreaterThan(0.75); expect(r.torn).toBeLessThan(1.3); return mid; });
      expect(down[3]).toBeGreaterThan(down[0] + 0.5);
    }
  });
  it('lies along the ground at last, neither in it nor over it, downhill or up, and is still', () => {
    for (const kind of KINDS) for (const [s, w] of SIZES) for (const slope of [-0.3, 0, 0.3]) {
      const T = tree(kind, s, w), r = fell(T, slope), tag = `${kind} ${s} ${slope}`; expect(r.F.P.time, tag).toBeLessThan(8); expect(r.lands.length, tag).toBe(7);
      for (const [i, b] of r.F.lengths.entries()) { const high = b.x.y - b.x.x * slope; expect(high, tag).toBeGreaterThan(T.r[i + 1] * 0.6); expect(high, tag).toBeLessThan(0.8 * w); expect(b.x.x, tag).toBeGreaterThan(0); }
      expect(r.lowest, tag).toBeGreaterThan(-0.05); expect(r.sprung, tag).toBeLessThan(1.3); expect(Math.abs(r.F.lengths[6].x.z), tag).toBeLessThan(T.long * 0.2);
    }
  });
  it('never gains anything out of nowhere, and falls the same way however quickly it is drawn', () => {
    const T = tree('spruce', 1, 1); expect(fell(T).worst).toBeLessThan(0.002);
    const a = fell(T, 0, 3, 1 / 60), b = fell(T, 0, 3, 1 / 24); expect(b.mid).toBeCloseTo(a.mid, 1); expect(b.F.lengths[6].x.distanceTo(a.F.lengths[6].x)).toBeLessThan(0.15);
  });
  it('is heard to land when it lands', () => {
    for (const kind of KINDS) for (const [s, w] of SIZES) for (const slope of [-0.3, 0, 0.3]) { const T = tree(kind, s, w); expect(Math.abs(landsIn(T, slope) - fell(T, slope).mid), `${kind} ${s} ${slope}`).toBeLessThan(0.16); }
  });
  it("isn't taken to be down while it still stands, though its lowest boughs lie on the ground", () => {
    const T = tree('spruce', 1.5, 1.3); T.reach[0] = T.reach[1] = 2.1; const r = fell(T); expect(r.F.down).toBeGreaterThan(1.7); expect(r.lands[0]).toBeGreaterThan(1.7); expect(r.lands.length).toBe(7);
  });
  it('goes away from you, where there is room', () => {
    expect(wayDown(0, 0, 0.4, 8, [])).toBeCloseTo(0.4, 5);
    const trees = [{ x: 4, z: 0, r: 0.3 }, { x: 5, z: 1.5, r: 0.3 }, { x: 3, z: -2.5, r: 0.3 }], way = wayDown(0, 0, 0, 8, trees); expect(Math.abs(way)).toBeLessThan(1.36);
    for (const o of trees) { const on = o.x * Math.cos(way) + o.z * Math.sin(way), off = Math.abs(o.x * Math.sin(way) - o.z * Math.cos(way)); expect(on < 0 || on > 8 || off > 0.45).toBe(true); }
  });
  it('is drawn where it stood when it starts, and cut off clean; then it lies there till it makes way', () => {
    const trunk = new THREE.CylinderGeometry(0.03, 0.17, 8.5, 9, 20).translate(0, 4.25, 0), crown = new THREE.ConeGeometry(0.9, 7.4, 12, 14).translate(0, 4.6, 0), mat = new THREE.MeshLambertMaterial(), parts: Part[] = [{ geo: trunk, mat, wood: true }, { geo: crown, mat, wood: false }];
    const m = new THREE.Matrix4().compose(new THREE.Vector3(10, 2, -5), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1.1), new THREE.Vector3(0.9, 1.05, 0.9)), F = new Felled('spruce', parts, m, [1, 1, 1], (y) => 0.16 * (1 - y / 9), 0.7, () => 2, 5, mat), p = new THREE.Vector3(), q = new THREE.Vector3(), M = new THREE.Matrix4();
    const mesh = F.group.children[1] as THREE.InstancedMesh, at = (o: THREE.InstancedMesh, i: number) => { o.getMatrixAt(0, M); return p.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(M); };
    F.update(0.001); for (let i = 0; i < crown.attributes.position.count; i++) expect(at(mesh, i).distanceTo(q.fromBufferAttribute(crown.attributes.position, i).applyMatrix4(m))).toBeLessThan(0.02);
    const wood = F.group.children[0] as THREE.InstancedMesh; for (let i = 0; i < trunk.attributes.position.count; i++) expect(at(wood, i).y).toBeGreaterThan(2 + 0.4 * 1.05 - 0.03);
    for (let t = 0; t < 9; t += 1 / 40) F.update(1 / 40);
    for (const o of F.group.children as THREE.InstancedMesh[]) for (let i = 0; i < o.geometry.attributes.position.count; i++) { const v = at(o, i); expect(v.y).toBeGreaterThan(1.9); expect(v.y).toBeLessThan(4.2); }
    expect(F.lain).toBeGreaterThan(5); expect(F.gone).toBe(false); F.leave(); for (let t = 0; t < 2; t += 1 / 40) F.update(1 / 40); expect(F.gone).toBe(true); F.dispose();
  });
});

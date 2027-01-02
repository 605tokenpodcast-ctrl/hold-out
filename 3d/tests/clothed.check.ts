/** What you wear lies on what's under it as you move: the sleeves against the sides of the coat, not in them, and the pack's webbing on the cloth. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BONE } from '../src/figure';
import { cadence } from '../src/gait';
import { loadModel, model as built } from '../src/models';
import { Person, type PersonState } from '../src/people';

beforeAll(async () => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await loadModel('survivor'); });
const MID = 0.02, ARMS = ['upperL', 'upperR', 'foreL', 'foreR', 'handL', 'handR'];

/** You at a speed, and now and then (ten times) what `see` makes of you. */
function going(v: number, see: (mesh: THREE.SkinnedMesh) => void) {
  const p = new Person('you'), step = (n: number, stride: number | null) => p.update(1 / 30, 1000 + n * 33, { stride, speed: v } as PersonState); let ph = 0; step(0, null);
  const mesh = (p as unknown as { body: { mesh: THREE.SkinnedMesh } }).body.mesh;
  for (let n = 1; n <= 75; n++) { ph += v ? cadence(v) / 60 : 0; step(n, v ? ph : null); if (n > 45 && n % 3 === 0) { p.root.updateMatrixWorld(true); mesh.skeleton.update(); see(mesh); } }
}
const part = (n: string) => built('survivor')!.groups.get('cloth')!.parts.find((p) => p.name === n)!;
const share = (g: THREE.BufferGeometry, i: number, names: string[]) => [0, 1, 2, 3].reduce((n, j) => n + (names.some((k) => BONE[k] === g.attributes.skinIndex.getComponent(i, j)) ? g.attributes.skinWeight.getComponent(i, j) : 0), 0);

describe('your clothes', () => {
  it.each([0, 0.8, 1.4, 2])('keep their sleeves out of the sides of the coat at %f m/s', (v) => {
    const NY = 40, NA = 72, out = new Float32Array(NY * NA), row = (y: number) => Math.floor((y - 0.8) / 0.015), col = (x: number, z: number) => (Math.round(Math.atan2(x, MID - z) / Math.PI / 2 * NA) + NA) % NA; let sleeves: number[] | undefined, deep = 0;
    const q = new THREE.Vector3(), m = new THREE.Matrix4();
    going(v, (mesh) => {
      const g = mesh.geometry, P = g.attributes.position, c = part('coat');
      if (!sleeves) {
        sleeves = []; for (let i = c.at; i < c.at + c.corners; i++) { const y = P.getY(i); if (share(g, i, ARMS) < 0.3 && y > 0.8 && y < 1.38) { const k = row(y) * NA + col(P.getX(i), P.getZ(i)); out[k] = Math.max(out[k], Math.hypot(P.getX(i), P.getZ(i) - MID)); } if (share(g, i, ['foreL', 'foreR']) > 0.5 || (share(g, i, ['upperL', 'upperR']) > 0.9 && y < 1.22)) sleeves.push(i); }
        expect(sleeves.length).toBeGreaterThan(500);
      }
      // As the trunk sees them: the coat's sides as they were made, and the sleeves where they are.
      const B = mesh.skeleton; m.copy(B.bones[BONE.chest].matrixWorld).multiply(B.boneInverses[BONE.chest]).invert();
      for (const i of sleeves) { mesh.applyBoneTransform(i, q.fromBufferAttribute(P, i)).applyMatrix4(mesh.matrixWorld).applyMatrix4(m); const y = row(q.y); if (y >= 0 && y < NY && out[y * NA + col(q.x, q.z)]) deep = Math.max(deep, out[y * NA + col(q.x, q.z)] - Math.hypot(q.x, q.z - MID)); }
    });
    expect(deep, 'metres into the coat (thick cloth gives this much)').toBeLessThan(0.025);
  });
  it.each([0, 1.4, 6])('have the webbing of the pack on top of them at %f m/s', (v) => {
    let under = 0, all = 0; const t = new THREE.Triangle(), near = new THREE.Vector3(), n = new THREE.Vector3();
    going(v, (mesh) => {
      const g = mesh.geometry, P = g.attributes.position, c = part('coat'), h = part('harness'), ix = g.index!, to = (i: number) => mesh.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(P, i)), side = (i: number) => P.getY(i) > 1.02 && P.getY(i) < 1.22 && share(g, i, ARMS) < 0.5;
      const cloth: THREE.Vector3[][] = []; for (let k = 0; k < ix.count; k += 3) { const f = [ix.getX(k), ix.getX(k + 1), ix.getX(k + 2)]; if (f.every((i) => i >= c.at && i < c.at + c.corners && side(i))) cloth.push(f.map(to)); }
      for (let i = h.at; i < h.at + h.corners; i++) {
        if (P.getY(i) < 1.08 || P.getY(i) > 1.14 || Math.abs(P.getX(i)) < 0.14) continue;
        const q = to(i); let best = 1, up = 0; for (const [a, b, d] of cloth) { if (a.distanceToSquared(q) > 0.0064) continue; t.set(a, b, d).closestPointToPoint(q, near); const far = near.distanceTo(q); if (far < best) { best = far; up = near.sub(q).dot(t.getNormal(n)) < 0 ? far : -far; } }
        if (best < 1) { all++; if (up < -0.001) under++; }
      }
    });
    expect(all).toBeGreaterThan(300); expect(under / all, 'share of it under the cloth').toBeLessThan(0.03);
  });
});

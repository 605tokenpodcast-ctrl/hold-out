/** Arms that come to what they hold as arms can (wrists.ts). Looks only. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { begin } from '../src/acts';
import { ACTS } from '../src/acts/index';
import { BONE, GRIP, HAND } from '../src/figure';
import { Person } from '../src/people';
import { SLANT, Wrist } from '../src/wrists';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), trunk = { at: V(0, 1.2, 0), turn: new THREE.Quaternion() };
describe('a wrist', () => {
  it('leaves the fist where it was put, on an arm as long as it is, whatever it holds and however that lies', () => {
    for (const sign of [1, -1]) for (let k = 0; k < 40; k++) {
      const w = new Wrist({ sign, upper: 0.285, fore: 0.255 }, GRIP), sh = V(sign * 0.18, 1.4, 0), G = V(sign * (0.05 + 0.2 * Math.sin(k)), 1.05 + 0.15 * Math.sin(k * 2.3), -0.28 + 0.06 * Math.sin(k * 1.7)), ax = V(Math.sin(k * 3.1), Math.sin(k * 1.3), Math.sin(k * 0.7) - 1.2).normalize();
      if (G.distanceTo(sh) > 0.56) continue; // (out of reach)
      w.solve(sh, G, ax, V(sign * 0.5, -1, 0.3), trunk, true, 0);
      expect(w.elbow.distanceTo(sh)).toBeCloseTo(0.285, 4); expect(w.wrist.distanceTo(w.elbow)).toBeCloseTo(0.255, 3); expect(Math.abs(w.slant)).toBeLessThan(SLANT + 1e-6); expect(w.points.dot(w.thumb)).toBeCloseTo(0, 5);
      const palm = w.points.clone().cross(w.thumb).multiplyScalar(-sign), at = w.wrist.clone().addScaledVector(w.points, GRIP.down).addScaledVector(palm, GRIP.palm); expect(at.distanceTo(G), `fist ${k}`).toBeLessThan(0.002);
    }
  });
  it('follows something that turns without a jump', () => {
    const w = new Wrist({ sign: 1, upper: 0.285, fore: 0.255 }, GRIP), was = V(0, 0, 0); let most = 0;
    for (let i = 0; i < 400; i++) { const a = i / 400 * Math.PI * 2; w.solve(V(0.18, 1.4, 0), V(0.12, 1.1, -0.3), V(Math.cos(a), 0.3, Math.sin(a)).normalize(), V(0.5, -1, 0.3), trunk, true, 1 / 60); if (i) most = Math.max(most, was.distanceTo(w.elbow)); was.copy(w.elbow); }
    expect(most, 'metres an elbow went in a sixtieth of a second').toBeLessThan(0.06);
  });
  it('bends no further than a real one in nearly all that is done in the game', () => {
    let all = 0, far = 0; const at = V(0, 0, 0), el = V(0, 0, 0), q = new THREE.Quaternion();
    for (const [name, act] of Object.entries(ACTS)) {
      const p = new Person('you'), doing = begin(name, act, 4000), B = (p.root.children[0] as THREE.SkinnedMesh).skeleton.bones; p.root.updateMatrixWorld(true);
      for (let n = 0; n < 120; n++) {
        p.update(1 / 30, n * 33.3, { stride: null, speed: 0, act: { doing, ms: n * 33.3 } }); if (n < 30 || n % 6) continue; p.root.updateMatrixWorld(true);
        ['L', 'R'].forEach((s, i) => { const f = B[BONE['hand' + s]].getWorldPosition(at).sub(B[BONE['fore' + s]].getWorldPosition(el)).normalize(); all++; if (f.angleTo(HAND[i].down.clone().applyQuaternion(B[BONE['hand' + s]].getWorldQuaternion(q))) > 45 * Math.PI / 180) far++; });
      }
      p.dispose();
    }
    expect(far / all, 'share of the time a hand is bent more than 45 degrees').toBeLessThan(0.17);
  }, 60000);
});

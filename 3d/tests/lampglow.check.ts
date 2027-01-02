/** The halo round your headlamp (../src/lampglow.ts): there when it looks at the eye, gone from the side and from behind, and when it's out. */
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BONE, BONES } from '../src/figure';
import { LENS, LampGlow, haloMuch } from '../src/lampglow';
import { Person } from '../src/people';

it('shows only to whoever the lamp looks at, and hangs between the lamp and the eye', () => {
  expect(haloMuch(1, 1, 5)).toBe(1); expect(haloMuch(1, 0.2, 5)).toBe(0); expect(haloMuch(1, -1, 5)).toBe(0); expect(haloMuch(1, 1, 0.6)).toBeLessThan(0.4); expect(haloMuch(0, 1, 5)).toBe(0);
  const head = new THREE.Object3D(), lamp = new THREE.Object3D(), g = new LampGlow(lamp), it = lamp.children[0] as THREE.Sprite; head.position.set(3, 1.6, -2); head.rotation.y = 0.8; lamp.position.set(0, 0.155, -0.16); head.add(lamp); head.updateMatrixWorld(true);
  const at = lamp.getWorldPosition(new THREE.Vector3()), ahead = lamp.getWorldDirection(new THREE.Vector3()).negate(), eye = at.clone().addScaledVector(ahead, 4);
  g.update(1, eye); expect(it.visible).toBe(true); head.updateMatrixWorld(true); const hung = it.getWorldPosition(new THREE.Vector3()); expect(hung.distanceTo(at)).toBeLessThan(0.2); expect(hung.distanceTo(eye)).toBeLessThan(at.distanceTo(eye));
  g.update(1, at.clone().addScaledVector(ahead, -4)); expect(it.visible, 'from behind').toBe(false); g.update(1, eye); expect(it.visible).toBe(true); g.update(0, eye); expect(it.visible, 'out').toBe(false);
  let freed = 0; it.geometry.addEventListener('dispose', () => { freed++; }); g.dispose(); expect(lamp.children).toHaveLength(0); expect(freed, 'nothing of it stays on the card when a run ends (#157)').toBe(1);
});
it('sits on the lens that the hat is painted with', () => {
  const [, x, y, z] = /vOP - vec3\(([-\d.]+), ([-\d.]+), ([-\d.]+)\); float r = length/.exec(readFileSync(new URL('../src/figure.ts', import.meta.url), 'utf8'))!.map(Number);
  const at = new Person('you').lamp.position.clone().add(BONES[BONE.head].at).add(new THREE.Vector3(...LENS)); expect(at.distanceTo(new THREE.Vector3(x, y, z))).toBeLessThan(0.002);
});

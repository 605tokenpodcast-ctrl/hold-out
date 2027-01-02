/** The animals' own promises: every animal the game can show has a sound body, and walks, flies and lies down without a joint coming apart. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HABITAT } from '../../src/game/critter-spots';
import { Creature, FUR, beastsReady, loadBeasts, unpack, type Beast } from '../src/beasts';
import { U } from '../src/kit';
import { unpackScans } from '../src/scans';
import { unpackLods } from '../src/lods';

const file = (name: string) => new Uint8Array(readFileSync(new URL(`../src/art/${name}`, import.meta.url)));
const KINDS: Beast[] = [...Object.keys(HABITAT) as Beast[], 'bear', 'deer', 'wolf', 'jay', 'raven', 'grouse'];

describe('the animals', () => {
  it('has a body for every animal, with every corner and bone in place', () => {
    const shapes = new Map(unpack(file('beasts.bin')).map((s) => [s.head.name, s]));
    for (const kind of KINDS) {
      const s = shapes.get(kind); expect(s, kind).toBeTruthy();
      const { head, body } = s!, ix = body.index!, bone = body.getAttribute('skinIndex'), weight = body.getAttribute('skinWeight');
      expect(ix.count).toBeGreaterThan(900);
      for (let i = 0; i < ix.count; i++) if (ix.getX(i) >= head.corners) throw new Error(`${kind}: corner ${i} is off the end`);
      for (let i = 0; i < head.corners; i++) {
        for (let k = 0; k < 4; k++) if (weight.getComponent(i, k) > 0 && bone.getComponent(i, k) >= head.bones.length) throw new Error(`${kind}: no such bone`);
        const sum = weight.getX(i) + weight.getY(i) + weight.getZ(i) + weight.getW(i); if (Math.abs(sum - 1) > 0.03) throw new Error(`${kind}: corner ${i} weighs ${sum}`);
      }
    }
  });
  it('swings its thighs no further forward than the animal could, and folds its hocks instead', async () => {
    await loadBeasts(); const far = { wolf: [0.5, 0.82], fox: [0.5, 0.82], deer: [0.52, 0.82], moose: [0.52, 0.72] } as const;
    for (const kind of Object.keys(far) as (keyof typeof far)[]) for (const v of [0.8, 2, 3, 10]) {
      const m = new Creature(kind), leg = ['HL0', 'HR0'].map((n) => m.root.getObjectByName(n)!), low = far[kind][v === 10 ? 1 : 0]; let most = -9; m.ground = () => 0;
      for (let i = 0; i < 180; i++) { m.root.position.z -= v / 60; m.update(1 / 60, v / 60); if (i > 60) most = Math.max(most, ...leg.map((b) => b.rotation.x)); }
      expect(most, `${kind} at ${v} m/s`).toBeLessThan(low); expect(most, `${kind} at ${v} m/s`).toBeGreaterThan(0.05);
    }
  });
  it('keeps every joint sound standing, going, flying and lying down', async () => {
    await loadBeasts(); expect(beastsReady()).toBe(true);
    const at = new THREE.Vector3();
    for (const kind of KINDS) {
      const m = new Creature(kind), wings = ['eagle', 'owl', 'jay', 'raven', 'grouse'].includes(kind);
      const sound = (what: string) => { m.root.updateMatrixWorld(true); let n = 0; m.root.traverse((o) => { if (!(o as THREE.Bone).isBone) return; n++; o.getWorldPosition(at); for (const c of at) if (!Number.isFinite(c) || Math.abs(c) > 3.2) throw new Error(`${kind} ${what}: ${o.name} at ${at.toArray()}`); }); expect(n).toBeGreaterThan(2); };
      for (const v of [0, 0.4, 1.2, 3, 7]) for (let i = 0; i < 40; i++) { m.want.yaw = Math.sin(i); m.want.down = i % 20 / 20; m.update(1 / 30, v / 30); sound(`at ${v} m/s`); }
      if (wings) for (let i = 0; i < 20; i++) { m.fly(i * 0.4, 1, true); m.update(1 / 30, 0); sound('flying'); }
      if (kind === 'moose' || kind === 'deer') { m.lay(); sound('lying'); }
      m.dispose();
    }
  });
  /** What's drawn of an animal: its strand layers on the body, those on the folded wings, and the folded wings themselves. */
  const drawn = (m: Creature) => {
    const all = m.root.children.filter((o): o is THREE.SkinnedMesh => (o as THREE.SkinnedMesh).isSkinnedMesh), strands = (o: THREE.SkinnedMesh) => (o.material as THREE.Material).side === THREE.FrontSide;
    const body = all[0].geometry, folded = all[1].geometry, seen = all.filter((o) => o.visible);
    return { coat: seen.filter((o) => o.geometry === body && o !== all[0]).length, wingCoat: seen.filter((o) => o.geometry === folded && strands(o)).length, wings: seen.filter((o) => o.geometry === folded && !strands(o)).length };
  };
  it('#153: hides the folded wings and every layer of down on them while a bird flies', async () => {
    await loadBeasts(); U.eye.value.set(0, 1, 2);
    for (const kind of ['owl', 'jay'] as const) {
      const m = new Creature(kind); m.update(1 / 30, 0);
      expect(drawn(m), kind).toEqual({ coat: 6, wingCoat: 6, wings: 1 });
      m.fly(1, 1, true); expect(drawn(m), `${kind} taking off`).toEqual({ coat: 6, wingCoat: 0, wings: 0 });
      m.update(1 / 30, 0); expect(drawn(m), `${kind} flying`).toEqual({ coat: 6, wingCoat: 0, wings: 0 });
      m.fly(0, 0, false); m.update(1 / 30, 0); expect(drawn(m), `${kind} landed`).toEqual({ coat: 6, wingCoat: 6, wings: 1 });
      m.dispose();
    }
  });
  it('#154: frees its bones\' texture when it goes', async () => {
    await loadBeasts();
    for (const kind of KINDS) {
      const m = new Creature(kind), skin = m.root.children[0] as THREE.SkinnedMesh; skin.skeleton.computeBoneTexture();
      let freed = 0; skin.skeleton.boneTexture!.addEventListener('dispose', () => { freed++; });
      m.dispose(); expect(freed, kind).toBe(1);
    }
  });
  it('#155: thins and thickens the coat of an animal that\'s already out', async () => {
    await loadBeasts(); U.eye.value.set(0, 1, 2);
    try {
      FUR.layers = 0; const late = new Creature('fox'), m = new Creature('owl');
      for (const n of [6, 3, 0, 5]) { FUR.layers = n; for (const a of [late, m]) { a.update(1 / 30, 0); expect(drawn(a).coat, `${a.kind} at ${n}`).toBe(n); } }
      U.eye.value.set(0, 1, 60); m.update(1 / 30, 0); expect(drawn(m).coat, 'far off').toBe(0);
    } finally { FUR.layers = 6; }
  });
});

describe('the scans', () => {
  it('unpack whole, with every corner on the picture', () => {
    const all = unpackScans(file('scans.bin'));
    for (const name of ['log', 'stump', 'stump2', 'branch1', 'branch2', 'branch3', 'bark1', 'bark2', 'pot', 'bowl', 'kit'] as const) {
      const t = all.get(name); expect(t, name).toBeTruthy();
      expect(Math.max(...t!.index)).toBeLessThan(t!.pos.length / 3); expect(t!.index.length % 3).toBe(0);
      expect(Math.min(...t!.uv)).toBeGreaterThanOrEqual(0); expect(Math.max(...t!.uv)).toBeLessThanOrEqual(1);
    }
  });
  it('have simpler versions over the same corners', () => {
    const all = unpackScans(file('scans.bin')), low = unpackLods(file('lods.bin'));
    expect([...low.scans.keys()].sort()).toEqual([...all.keys()].sort());
    for (const [name, ix] of low.scans) { const t = all.get(name)!; expect(ix.length % 3).toBe(0); expect(ix.length, name).toBeLessThan(t.index.length * 0.4); expect(ix.length).toBeGreaterThan(30); expect(Math.max(...ix), name).toBeLessThan(t.pos.length / 3); }
    expect(low.figure.length).toBe(3); for (const ix of low.figure) expect(ix.length % 3).toBe(0);
  });
});

/** The animals built in Blender as the game puts them together: sent for when they're wanted, sound at every joint, a bird's wings folded or open and never both. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Creature, FUR, beastsReady, loadBeasts, type Beast } from '../src/beasts';
import { Kill, killReady } from '../src/kill';
import { U } from '../src/kit';
import { model, type AnimalModel } from '../src/models';

const KINDS = ['moose', 'bear', 'deer', 'wolf', 'fox', 'hare', 'otter', 'owl', 'grouse', 'jay', 'loon', 'raven', 'eagle'] as const satisfies Beast[];
const skins = (m: Creature) => m.root.children.filter((o): o is THREE.SkinnedMesh => (o as THREE.SkinnedMesh).isSkinnedMesh);

describe('the animals built in Blender', () => {
  beforeAll(async () => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await loadBeasts(); });
  it('are only sent for when they\'re wanted, but for the few you meet first', async () => {
    expect(['moose', 'deer', 'grouse', 'jay'].every((n) => !!model(n as AnimalModel))).toBe(true); expect(model('owl')).toBeUndefined(); expect(model('moosecut')).toBeUndefined();
    expect(beastsReady('owl')).toBe(false); expect(killReady('moose', 1)).toBe(false);
    await vi.waitUntil(() => beastsReady('owl') && killReady('moose', 1)); expect(model('owl')).toBeTruthy(); expect(model('moosecut')).toBeTruthy(); expect(model('loon')).toBeUndefined();
  });
  it('hold together standing, going, flying and lying down', async () => {
    const at = new THREE.Vector3(), box = new THREE.Box3();
    for (const kind of KINDS) {
      await vi.waitUntil(() => beastsReady(kind)); const m = new Creature(kind), what = kind;
      const sound = () => { m.root.updateMatrixWorld(true); for (const o of skins(m)) { o.skeleton.update(); const n = o.geometry.attributes.position.count; for (let i = 0; i < n; i += 37) { o.getVertexPosition(i, at); if (![at.x, at.y, at.z].every(Number.isFinite)) throw new Error(`${what}: a corner is nowhere`); box.expandByPoint(at); } } };
      for (const v of [0, 1.2, 5]) for (let i = 0; i < 6; i++) { m.update(1 / 30, v / 30); sound(); }
      if (kind === 'moose' || kind === 'deer') for (const side of [1, -1]) { m.lay(side); sound(); }
      expect(box.getSize(at).length(), what).toBeLessThan(6); box.makeEmpty(); m.dispose();
    }
  });
  it('have a skin with no hole in it', async () => {
    // (The hare was sculpted in a box a finger's breadth too short, which cut its tail off open: from straight behind, where you come up on it, you saw right through it.)
    for (const kind of KINDS) {
      await vi.waitUntil(() => beastsReady(kind)); const g = model(kind)!.groups;
      for (const [group, name] of [['hide', 'body'], ['wing', 'folded']] as const) {
        const q = g.get(group), part = q?.parts.find((p) => p.name === name); if (!part) { expect(name, kind).toBe('folded'); continue; }
        const P = q!.attributes.position, at = new Map<string, number>(), own = (i: number) => { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 1e5)).join(); if (!at.has(k)) at.set(k, at.size); return at.get(k)!; };
        const ix = part.index[0], many = new Map<string, number>(); for (let i = 0; i < ix.length; i += 3) { const t = [own(ix[i]), own(ix[i + 1]), own(ix[i + 2])]; if (new Set(t).size < 3) continue; for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3], k = a < b ? `${a},${b}` : `${b},${a}`; many.set(k, (many.get(k) ?? 0) + 1); } }
        expect([...many.values()].filter((n) => n === 1).length, `${kind}'s ${name}: edges with nothing on their other side`).toBe(0);
      }
    }
  });
  it('fold a bird\'s wings or open them, and never both', async () => {
    U.eye.value.set(0, 1, 2); FUR.layers = 6;
    for (const kind of ['owl', 'grouse', 'jay'] as const) {
      await vi.waitUntil(() => beastsReady(kind)); const m = new Creature(kind), s = model(kind)!, part = (n: string) => skins(m).find((o) => o.geometry.attributes.position === s.groups.get(n)!.attributes.position)!, seen = () => ['wing', 'wingcoat', 'spread', 'coat', 'tail'].map((n) => part(n).visible);
      m.update(1 / 30, 0); expect(seen(), kind).toEqual([true, true, false, true, true]);
      m.fly(1, 1, true); m.update(1 / 30, 0); expect(seen(), `${kind} flying`).toEqual([false, false, true, true, true]);
      m.fly(0, 0, false); m.update(1 / 30, 0); expect(seen(), `${kind} landed`).toEqual([true, true, false, true, true]);
      FUR.layers = 0; m.update(1 / 30, 0); expect(seen(), `${kind} with no coat to spare`).toEqual([true, false, false, false, true]); FUR.layers = 6; m.dispose();
    }
  });
  it('lay a kill on the ground in its blood, and take it away whole', async () => {
    for (const kind of ['moose', 'deer'] as const) for (const stage of [0, 1, 2]) {
      await vi.waitUntil(() => killReady(kind, stage)); const k = new Kill(kind, stage, 10, 12, () => 0.5), n = k.group.children.length; expect(n, `${kind} ${stage}`).toBe(stage ? 2 : 1);
      k.fur(); k.group.updateMatrixWorld(true); k.dispose();
    }
  });
});

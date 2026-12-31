/** The hair on the animals: it lies back along them, no longer than fur is, none on eyes, nose, claws or hooves, and one draw's worth of triangles. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Creature, loadBeasts } from '../src/beasts';
import { loadModel } from '../src/models';
import { LAYERS, strandDots } from '../src/fur';

const KINDS = ['moose', 'deer', 'bear', 'wolf', 'fox', 'hare', 'otter'] as const;
type Inside = { wool: { mesh: THREE.SkinnedMesh; many: () => number } | null };
describe('fur', () => {
  beforeAll(async () => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await loadBeasts(); await Promise.all(KINDS.map(loadModel)); });
  it('has a picture of strands that meets itself at the edges, dense enough to cover and with gaps between', () => {
    const d = strandDots(), n = Math.sqrt(d.length / 4), cover = Array.from({ length: n * n }, (_, i) => +(d[i * 4] > 60)).reduce((a, b) => a + b) / n / n;
    expect(Number.isInteger(Math.log2(n))).toBe(true); expect(cover).toBeGreaterThan(0.35); expect(cover).toBeLessThan(0.95);
  });
  it('otter: wet, so no dry fur stands over its gloss', () => { const m = new Creature('otter'); expect((m as unknown as Inside).wool).toBeNull(); m.dispose(); });
  for (const kind of KINDS.filter((k) => k !== 'otter')) it(`${kind}: grows back along it, and is bare where an animal is`, () => {
    const m = new Creature(kind), wool = (m as unknown as Inside).wool!; expect(wool, 'fur').toBeTruthy();
    const g = wool.mesh.geometry, lie = g.getAttribute('aLie'), v = new THREE.Vector3(), ix = g.index!; let back = 0, hairy = 0, bald = 0, most = 0;
    for (let i = 0; i < lie.count; i++) { v.fromBufferAttribute(lie, i); const l = v.length(); expect(Number.isFinite(l)).toBe(true); if (l < 1e-6) { bald++; continue; } hairy++; most = Math.max(most, l); if (v.z > 0 || v.y < 0) back++; }
    expect(back / hairy, 'lies back or down').toBeGreaterThan(0.8); expect(bald, 'bare skin').toBeGreaterThan(20); expect(hairy / lie.count).toBeGreaterThan(0.5); expect(most, 'longest').toBeLessThan(0.35);
    expect(ix.count / 3, 'triangles to a layer').toBeLessThan(6000); expect(wool.many()).toBeLessThanOrEqual(LAYERS);
    m.dispose();
  });
  it('two animals share a shader only when theirs is the same code, so a bear stays matte by a cut moose, and an owl by a jay', async () => {
    const birds = ['owl', 'grouse', 'jay', 'loon', 'raven'] as const; await Promise.all(birds.map(loadModel)); const code = new Map<string, string>();
    for (const kind of [...KINDS, ...birds, 'eagle'] as const) {
      const m = new Creature(kind); m.root.traverse((o) => {
        const M = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined; if (!M?.isMeshLambertMaterial) return;
        const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }; M.onBeforeCompile(sh as never, null as never);
        // What three.js itself keeps apart, as far as animals differ in it.
        const key = [M.customProgramCacheKey(), !!M.map, !!M.normalMap, M.alphaTest > 0, M.vertexColors, M.side].join(), all = sh.vertexShader + sh.fragmentShader;
        if (code.has(key)) expect(all === code.get(key), `${kind}: another animal's shader for ${key}`).toBe(true); else code.set(key, all);
      });
      m.dispose();
    }
    expect(code.size).toBeGreaterThan(8);
  });
  it('owl, grouse, jay and loon: the face goes with the eyes when the head turns', async () => {
    for (const [kind, y] of [['owl', 0.46], ['grouse', 0.265], ['jay', 0.135], ['loon', 0.27]] as const) {
      await loadModel(kind); const m = new Creature(kind), hide = m.root.getObjectsByProperty('type', 'SkinnedMesh') as THREE.SkinnedMesh[], head = hide[0].skeleton.bones.findIndex((b) => b.name === 'head');
      const g = hide[0].geometry, P = g.getAttribute('position'), J = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'); let least = 1, seen = 0; const top = new THREE.Box3().setFromBufferAttribute(P as THREE.BufferAttribute);
      for (let i = 0; i < P.count; i++) if (P.getY(i) > y && P.getZ(i) < (kind === 'jay' ? -0.04 : 9)) { let w = 0; for (let k = 0; k < 4; k++) if (J.getComponent(i, k) === head) w += W.getComponent(i, k); least = Math.min(least, w); seen++; }
      expect(top.max.y, kind).toBeGreaterThan(y); expect(seen, kind).toBeGreaterThan(20); expect(least, `${kind}'s face`).toBeGreaterThan(0.95); m.dispose();
    }
  });
});

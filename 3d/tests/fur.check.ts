/** The hair on the animals: it lies back along them, no longer than fur is, none on eyes, nose, claws or hooves, and one draw's worth of triangles. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Creature, loadBeasts } from '../src/beasts';
import { loadModel, model } from '../src/models';
import { CALM, LAYERS, strandDots } from '../src/fur';
import { shown } from '../src/tone';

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
  for (const [kind, wide] of [['bear', 0.045], ['wolf', 0.03], ['fox', 0.018]] as const) it(`${kind}: has hair right up to the leather of its nose, which has none`, () => {
    const m = new Creature(kind), g = (m as unknown as Inside).wool!.mesh.geometry, at = g.getAttribute('position'), lie = g.getAttribute('aLie'), nose = model(kind)!.groups.get('nose')!.attributes.position.array, box = new THREE.Box3();
    // A wolf's pupils are on the same piece, out to the sides.
    for (let i = 0; i < nose.length; i += 3) if (Math.abs(nose[i]) < wide) box.expandByPoint(new THREE.Vector3(nose[i], nose[i + 1], nose[i + 2]));
    const c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    let near = 0, on = 0; for (let i = 0; i < at.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(at, i), k = v.clone().sub(c).divide(h).length(), l = Math.hypot(lie.getX(i), lie.getY(i), lie.getZ(i)); if (k > 1.15 && k < 1.6 && l > 1e-3) near++; if (k < 1.1 && l > 1e-6) on++; }
    expect(near, 'haired corners about its nose').toBeGreaterThan(3); expect(on, 'hair on its nose').toBe(0); m.dispose();
  });
  it('a bird that flies casts a shadow whose legs go where its own do', async () => {
    await Promise.all((['owl', 'grouse', 'jay'] as const).map(loadModel));
    for (const kind of ['owl', 'grouse', 'jay'] as const) {
      const m = new Creature(kind), cast: THREE.Mesh[] = []; m.root.traverse((o) => { const q = o as THREE.Mesh; if (q.customDepthMaterial) cast.push(q); }); expect(cast.length, kind).toBe(1);
      const sh = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: '' }; cast[0].customDepthMaterial!.onBeforeCompile(sh as never, null as never); expect(sh.uniforms.uLegs).toBe(m.look.legs); expect(sh.vertexShader).toContain('uLegs.x'); m.dispose();
    }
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
  // If the day's light changes (WHITE in src/tone.ts), this says so: set CALM by it again, and look at a wolf and a jay in the sun.
  it('a wolf in the sun stays as grey as its hair is: no yellower for the light being lifted, and not washed out either', () => {
    const tan = [1, 0.76, 0.5], grey = tan[0] * 0.2126 + tan[1] * 0.7152 + tan[2] * 0.0722, step = (a: number[], x: number) => THREE.MathUtils.smoothstep(x, a[0], a[1]);
    // How strong its colour was on screen before there was a lift, by the light on it (powers of two).
    for (const [e, was] of [[-2, 0.34], [-1.5, 0.30], [-1, 0.26], [-0.5, 0.23], [0, 0.20]]) {
      const k = 1 - CALM.most * step(CALM.up, e) * (1 - step(CALM.down, e)), c = shown(tan.map((v) => (1 + (v / grey - 1) * k) * 2 ** e), 1); expect(Math.abs(1 - Math.min(...c) / Math.max(...c) - was), `at ${e}`).toBeLessThan(0.03);
    }
  });
});

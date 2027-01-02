/** The light worked out from the picture itself (frame.ts), the sun's soft and far shadows (sunshade.ts), and how both get into every material. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { readdirSync, readFileSync } from 'node:fs';
import { FLEET, moves, patch, stillOf, SUN_ASKS } from '../src/kit';
import { AIRED, BACK, BRIGHT, Frame, O, OCC } from '../src/frame';
import { FELT, SUN, SUNNY, SunShade } from '../src/sunshade';
import { shown } from '../src/tone';

/** Some shader words as ones to run here: numbers only. */
const run = (glsl: string, ...names: string[]) => new Function(...names, 'mix', 'min', 'max', glsl) as (...a: unknown[]) => number;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const made = (m: THREE.Material, lib: 'lambert' | 'standard' | 'phong', key: string, more = {}) => {
  const M = patch(m, { key, ...more }), sh = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader };
  M.onBeforeCompile(sh as never, null as never); return { M, ...sh };
};
const times = (s: string, of: string) => s.split(of).length - 1;

describe('how it gets into the materials', () => {
  it('the engine asks for the sun\'s shadow where it is looked for, once (a new three.js may word it otherwise)', () => {
    const chunk = THREE.ShaderChunk.lights_fragment_begin; expect(chunk.match(new RegExp(SUN_ASKS.source, 'g'))).toHaveLength(1);
    for (const [lib, m] of [['lambert', new THREE.MeshLambertMaterial()], ['standard', new THREE.MeshStandardMaterial()], ['phong', new THREE.MeshPhongMaterial()]] as const) {
      const f = made(m, lib, `frame-${lib}`).fragmentShader;
      for (const w of ['sunnyHere( directionalShadowMap[ i ]', 'occluded(vWP);', 'creased(diffuseColor.rgb)', '= aired(gl_FragColor.rgb', 'float sunnyHere(', 'vec3 aired(', 'void occluded(']) expect(times(f, w), `${w} in ${lib}`).toBe(1);
      // What's asked for has to have been said before.
      expect(f.indexOf('vec3 aired(')).toBeLessThan(f.indexOf('= aired(')); expect(f.indexOf('gSun')).toBeLessThan(f.indexOf('float sunnyHere('));
      expect(f).not.toContain('#include <aomap_fragment>');
    }
  });
  it('each name in them is handed over, and none is one a material of its own has', () => {
    const { uniforms } = made(new THREE.MeshLambertMaterial(), 'lambert', 'frame-names'), names = (code: string) => [...code.matchAll(/uniform (?:lowp |mediump |highp )?(?:float|vec[234]|sampler2D|sampler2DShadow|mat[34]) ([^;]+);/g)].flatMap((m) => m[1].split(',').map((n) => n.trim()));
    const ours = new Set(names(OCC + SUNNY)); expect(ours.size).toBeGreaterThan(9); for (const n of ours) expect(uniforms[n], n).toBeDefined();
    const dir = new URL('../src/', import.meta.url); for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts') && n !== 'kit.ts')) for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/pars: [`']([^`']*)[`']/g)) for (const n of names(m[1])) expect(ours.has(n), `${n} in ${f}`).toBe(false);
  });
  it('a tree\'s picture that is let off its own shadow is another shader than one that isn\'t', () => {
    const a = made(new THREE.MeshLambertMaterial(), 'lambert', 'frame-far', { aloof: 2.2 }), b = made(new THREE.MeshLambertMaterial(), 'lambert', 'frame-far'), c = made(new THREE.MeshLambertMaterial(), 'lambert', 'frame-far', { aloof: 1 });
    expect(new Set([a, b, c].map((q) => q.M.customProgramCacheKey())).size).toBe(2); expect(a.fragmentShader).toBe(c.fragmentShader); expect([a, c].map((q) => (q.uniforms.uAloof as { value: number }).value)).toEqual([2.2, 1]); expect(a.fragmentShader).toContain('#define ALOOF uAloof'); expect(b.fragmentShader).not.toContain('#define ALOOF');
  });
  it('until a picture has been drawn that way it changes nothing: slower devices and the lake\'s own picture never ask for it', () => {
    new Frame().dispose(); new SunShade().dispose(); expect(O.k.value).toBe(0); expect(O.airK.value).toBe(0); expect(SUN.k.value.toArray()).toEqual([0, 0, 0, 0]);
    expect(OCC).toMatch(/void occluded\(vec3 at\) \{\s+if \(uOccK <= 0\.0\) return;/); expect(AIRED).toMatch(/if \(uAirK <= 0\.0\) return c;/);
  });
});

describe('the sun in the air', () => {
  const src = readFileSync(new URL('../src/frame.ts', import.meta.url), 'utf8'), words = /float much = ([^;]+);/.exec(AIRED)![1], much = (d: number, t: { x: number; y: number; z: number; w: number }) => run(`return ${words};`, 't', 'd')(t, d, mix, Math.min, Math.max);
  const ends = [...words.matchAll(/d < ([\d.]+)/g)].map((m) => +m[1]);
  it('grows with how far you look, from none at the eye, without a step where one stretch ends and the next begins', () => {
    const t = { x: 1, y: 3, z: 4, w: 9 }; expect(much(0, t)).toBe(0); expect(ends).toHaveLength(3);
    let was = 0; for (let d = 0; d < 120; d += 0.25) { const m = much(d, t); expect(m).toBeGreaterThanOrEqual(was - 1e-9); expect(m - was).toBeLessThan(0.3); was = m; } expect(was).toBe(9);
    for (const [i, e] of ends.entries()) { const v = [t.x, t.y, t.z][i]; expect(much(e - 1e-6, t)).toBeCloseTo(v, 4); expect(much(e + 1e-6, t)).toBeCloseTo(v, 4); }
  });
  it('is added up to just the distances it\'s then read at', () => {
    const far = 85, steps = 20; expect(src).toContain(`i < ${steps}; i++) {\n        float e = (float(i) + n) / ${steps}.0`); expect(src).toContain('i == 4) got.x = sum; else if (i == 9) got.y = sum; else if (i == 14) got.z = sum;');
    [5, 10, 15].forEach((n, i) => expect(far * (n / steps) ** 2).toBeCloseTo(ends[i], 1));
  });
});

describe('light thrown back', () => {
  it('is as much as the thing it comes from sends, near enough, told from how bright that is on the screen', () => {
    const bright = (c: number) => c * c / (1.04 - Math.min(c * c, 0.96)); expect(BRIGHT).toContain('c *= c; return c / (1.04 - min(max(c.r, max(c.g, c.b)), 0.96));');
    for (const L of [0.08, 0.15, 0.3, 0.6, 1, 1.5, 2]) { const got = BACK[0] * bright(shown([L, L, L], 1)[1]) ** BACK[1]; expect(got / L, `${L}`).toBeGreaterThan(0.8); expect(got / L, `${L}`).toBeLessThan(1.2); }
  });
  it('a thing hides, and lights, as much of the half circle over a spot as it covers', () => {
    const src = readFileSync(new URL('../src/frame.ts', import.meta.url), 'utf8'), body = /uint part\(vec2 h\) \{ (.+?) \}\n/.exec(src)![1];
    const js = body.replace(/uint from = uint\(([^;]+?)\), n = uint\((.+?)\); return/, 'const from = Math.floor($1), n = Math.floor($2); return').replace(/max\(ceil/g, 'Math.max(Math.ceil').replace(/0xFFFFFFFFu/g, '0xFFFFFFFF').replace(/(\d)u\b/g, '$1');
    const part = (x: number, y: number) => { let v = (new Function('h', js)({ x, y }) as number) >>> 0, n = 0; while (v) { n += v & 1; v >>>= 1; } return n; };
    expect(part(0, 1)).toBe(32); expect(part(0, 0.5)).toBe(16); expect(part(0.5, 1)).toBe(16); expect(part(0.3, 0.3)).toBe(0); expect(part(0.25, 0.2)).toBe(0); expect(part(0.4, 0.44)).toBeLessThanOrEqual(2);
  });
});

describe('the sun\'s shadows', () => {
  it('a wide edge is felt out in what is seen once, and each material only looks where it must', () => {
    expect(FELT).toContain('vec2 felt(vec3 X, vec3 n, float turn)'); expect(SUNNY.indexOf('if (gSun.y >= 1.0) return')).toBeGreaterThan(0); expect(SUNNY.indexOf('if (gSun.y >= 1.0) return')).toBeLessThan(SUNNY.indexOf('textureLod(map')); expect(SUNNY).not.toContain('for (');
    expect(SUNNY).not.toMatch(/\btexture(2D)?\(/); // each look-up says which size of the picture it wants
  });
  it('between the shadows of clouds the sun is stronger than that day has on the whole, but no stronger than on a clear one (of which a windy day has about 0.7), and the day stays light', () => {
    const line = /return (\(1\.0 \+ .+?\)) \* \(1\.0 - uSunK\.z \* \(1\.0 - textureLod/.exec(SUNNY)![1], gap = run(`return ${line.replace(/(\d)\.0\b/g, '$1')};`, 'uSunK');
    for (const w of [0, 0.33, 0.47, 0.56]) { const g = gap({ z: 0.9, w }), day = g * (1 - 0.9 * w); expect(g).toBeGreaterThanOrEqual(1); expect(g).toBeLessThan(1 / 0.67); expect(day).toBeGreaterThan(0.68); }
  });
});

describe('pictures laid over the ones before', () => {
  /** A renderer that only notes what the camera was like as the world was drawn. */
  const seen: number[][] = [], r = { toneMappingExposure: 1, getDrawingBufferSize: (v: THREE.Vector2) => v.set(200, 100), setRenderTarget() { /* */ }, render(_: unknown, C: THREE.Camera) { if (C instanceof THREE.PerspectiveCamera) seen.push([...C.projectionMatrix.elements]); } } as unknown as THREE.WebGLRenderer;
  it('are each taken a part of a dot to one side, evenly all round, and the camera is as it was after every one', () => {
    const C = new THREE.PerspectiveCamera(50, 2), was = [...C.projectionMatrix.elements], back = [...C.projectionMatrixInverse.elements], f = new Frame(), world = new THREE.Scene(); seen.length = 0;
    for (let i = 0; i < 16; i++) { f.draw(r, world, C, null); expect(C.projectionMatrix.elements).toEqual(was); C.projectionMatrixInverse.elements.forEach((v, k) => { expect(v).toBeCloseTo(back[k], 9); }); }
    const off = seen.map((e) => [(e[8] - was[8]) * 100, (e[9] - was[9]) * 50]); expect(off).toHaveLength(16); // (in dots)
    for (const [x, y] of off) { expect(Math.abs(x)).toBeLessThanOrEqual(0.5); expect(Math.abs(y)).toBeLessThanOrEqual(0.5); }
    for (const k of [0, 1]) { const mid = off.slice(0, 8).reduce((s, o) => s + o[k], 0) / 8; expect(Math.abs(mid)).toBeLessThan(0.08); } expect(new Set(off.map((o) => o.join())).size).toBe(8);
    f.calmed = false; seen.length = 0; f.draw(r, world, C, null); expect(seen[0]).toEqual(was); f.dispose();
  });
  it('a leaf leaves the number alone that says what flies, a flake lowers it, and a picture of a tree still gets its own edges', () => {
    const leaf = patch(new THREE.MeshLambertMaterial({ alphaTest: 0.4 }), { key: 'leaf', cut: true }), log = patch(new THREE.MeshLambertMaterial(), { key: 'log' });
    expect([leaf.blending, leaf.blendSrc, leaf.blendDst, leaf.blendSrcAlpha, leaf.blendDstAlpha]).toEqual([THREE.CustomBlending, THREE.OneFactor, THREE.ZeroFactor, THREE.ZeroFactor, THREE.OneFactor]); expect(log.blending).toBe(THREE.NormalBlending); expect(stillOf(leaf).blending).toBe(THREE.NormalBlending);
    expect([FLEET.blendSrc, FLEET.blendDst, FLEET.blendSrcAlpha, FLEET.blendDstAlpha]).toEqual([THREE.SrcAlphaFactor, THREE.OneMinusSrcAlphaFactor, THREE.ZeroFactor, THREE.OneMinusSrcAlphaFactor]);
  });
  it('follow what moves: where it was is found from where it is, but not for what is hidden, far off, put away or new', () => {
    const C = new THREE.PerspectiveCamera(50, 2), f = new Frame(), world = new THREE.Scene(), q = (f as unknown as { calm: THREE.ShaderMaterial }).calm.uniforms, put = (x: number, z: number) => { const o = new THREE.Group(); o.position.set(x, 0, z); moves(o, 1.5, 1); return o; };
    const you = put(0, -3), hid = put(1, -4), far = put(0, -90), gone = put(2, -3); world.add(you, hid, far); const step = () => { world.updateMatrixWorld(true); gone.updateMatrixWorld(); f.draw(r, world, C, null); };
    step(); expect(q.many.value).toBe(0); hid.visible = false; you.position.x = 0.1; you.rotation.y = 0.2; far.position.x = gone.position.x = 1; step(); expect(q.many.value).toBe(1);
    const hand = new THREE.Vector3(0.4, 1.2, 0.1), now = you.localToWorld(hand.clone()); you.position.x = 0; you.rotation.y = 0; you.updateMatrixWorld(); const was = you.localToWorld(hand.clone()); expect(now.applyMatrix4(q.moved.value[0]).distanceTo(was)).toBeLessThan(1e-6); expect(q.round.value[0].toArray()).toEqual([expect.closeTo(0.1), 1, -3, 1.5]);
    f.dispose();
  });
});

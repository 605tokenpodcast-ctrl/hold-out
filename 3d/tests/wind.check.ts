/** How trees, brush and grass move in the wind, and their shadows with them. */
import { beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Gust } from '../src/airs';
import { U, patch, shadeOf, stillOf, stilled } from '../src/kit';
import { BIRCH, BLOWN, SNAG, SPRUCE, WIND, becalmed, blowOn, blown, leanAt, swell, wayOf, type Sway } from '../src/wind';

const me = { x: 100, z: 60 }, still = { wind: 0.85, low: 0.4, hold: 0, leaves: 1, push: 1, me, calm: false, heard: null };
const none = () => { WIND.a.value.set(-1e4, 0, 0, 1); WIND.b.value.set(-1e4, 0, 0, 1); };
const top = (t: number, x: number, z: number, s = 1, how: Sway = SPRUCE) => leanAt(t, x, z, s, 9 * s, how);
const mean = (f: (t: number) => number, secs = 200) => { let v = 0; for (let i = 0; i < secs * 10; i++) v += f(i / 10); return v / secs / 10; };

/** The shader's own sums for the trunk, run here: GLSL this plain is JavaScript once its words for kinds of number are taken out. */
function drawn(how: Sway, t: number, x: number, z: number, s: number, h: number, upright = 1, asked?: boolean) {
  const js = (c: string) => c.replace(/\/\/[^\n]*/g, '').replace(/uniform[^;]*;|varying[^;]*;/g, '').replace(/(?:float|vec2) (\w+)\(([^)]*)\) \{/g, (_, n, a) => `function ${n}(${a.replace(/\b(float|vec2|vec4) /g, '')}) {`).replace(/\b(float|vec2|vec3|mat3) (?=\w+ =)/g, 'let ');
  const body = blown({ ...how, as: 'board' }, asked).split('#ifdef USE_INSTANCING')[1].split('transformed +=')[0].replace(/^\s*\{/, '');
  const im = [{ x: s, y: 0, z: 0 }, { x: 0, y: s * upright, z: s * Math.sqrt(1 - upright * upright) }, { x: 0, y: 0, z: s }], M = Object.assign(im.map((v) => ({ ...v, xyz: v })), { 3: { xz: { x, y: z } } });
  const run = new Function('uTime', 'uGale', 'uGustA', 'uGustB', 'instanceMatrix', 'transformed', 'uWay', 'uWay2', `const {sin, sqrt, exp, max, pow} = Math, mix = (a, b, k) => a + (b - a) * k, vec2 = (x, y) => ({x, y}), vec3 = (x, y, z) => ({x, y, z}), mat3 = (m) => m, length = (v) => Math.hypot(v.x, v.y, v.z); ${js(BLOWN)} ${js(body)} return go;`);
  return run(t, WIND.blow.value, WIND.a.value, WIND.b.value, M, { y: h / s }, wayOf(how).uWay.value, wayOf(how).uWay2.value) as { x: number; z: number };
}

describe('a tree in the wind', () => {
  beforeEach(() => { none(); blowOn(0, still); none(); });

  it('leans downwind (west) and swings about there, its top by a few hand-breadths in a strong wind and next to nothing on a calm day', () => {
    const xs = Array.from({ length: 600 }, (_, i) => top(i / 10, 40, 30)); const lean = xs.map((v) => v.x);
    expect(Math.max(...lean)).toBeLessThan(0); const most = -Math.min(...lean), least = -Math.max(...lean);
    expect(most).toBeGreaterThan(0.15); expect(most).toBeLessThan(0.7); expect(most / least, 'it swings').toBeGreaterThan(1.8); expect(Math.max(...xs.map((v) => v.z)), 'and a little across the wind').toBeGreaterThan(0.01);
    expect(leanAt(3, 40, 30, 1, 0.2).x, 'its foot stays').toBeCloseTo(0, 3);
    blowOn(0, { ...still, wind: 0.3 }); none(); expect(mean((t) => -top(t, 40, 30).x)).toBeLessThan(0.07); expect(mean((t) => -top(t, 40, 30).x)).toBeGreaterThan(0.005);
  });

  it('swings slower the taller it is, at about the pace of trees that were timed', () => {
    // How often its top goes through where it stands on the whole, with the gusts and eddies taken out of it.
    const pace = (s: number, how: Sway) => { let n = 0, was = 0; const at = (t: number) => top(t, 40, 30, s, how).x / Math.pow(swell(t, 40, 30), 1.5); const m = mean(at, 400); for (let i = 0; i < 400 * 30; i++) { const v = Math.sign(at(i / 30) - m); if (v && was && v !== was) n++; if (v) was = v; } return n / 2 / 400; };
    const small = pace(0.6, SPRUCE), usual = pace(1, SPRUCE), tall = pace(1.6, SPRUCE), snag = pace(1, SNAG);
    expect(small).toBeGreaterThan(usual * 1.3); expect(tall).toBeLessThan(usual * 0.8); expect(usual).toBeGreaterThan(0.35); expect(usual).toBeLessThan(0.7); expect(tall, 'a tall one, near the 0.28 to 0.38 a second of tall pines').toBeGreaterThan(0.22); expect(tall).toBeLessThan(0.4); expect(snag).toBeGreaterThan(usual);
  });

  it('bends as a gust goes by, the one to the east first, and springs back behind it', () => {
    WIND.a.value.set(20 + 100 / 11, -1 / 11, 0.9, 1.1); // at x = 100 by 20 s
    const when = (x: number) => { let b = { t: 0, v: 0 }; for (let i = 0; i < 600; i++) { const v = swell(i / 10, x, 60); if (v > b.v) b = { t: i / 10, v }; } return b; };
    const east = when(144), here = when(100), west = when(56);
    expect(east.t).toBeLessThan(here.t - 2); expect(west.t).toBeGreaterThan(here.t + 2); expect(here.v).toBeGreaterThan(0.9); expect(here.v).toBeLessThan(1.5); expect(Math.abs(here.t - 20)).toBeLessThan(1.5);
    const over = Math.max(...Array.from({ length: 30 }, (_, i) => -top(18.5 + i / 10, 100, 60).x)), before = mean((t) => -top(t % 12, 100, 60).x, 12), after = Math.min(...Array.from({ length: 40 }, (_, i) => -top(21.5 + i / 10, 100, 60).x));
    expect(over).toBeGreaterThan(before * 2); expect(after).toBeLessThan(before);
  });

  it('is pushed less once it has dropped its leaves, and not at all in a picture of it', () => {
    const full = mean((t) => -top(t, 40, 30, 1, BIRCH).x, 40); WIND.blow.value.w = 0; expect(mean((t) => -top(t, 40, 30, 1, BIRCH).x, 40)).toBeCloseTo(full / 2, 5); const spruce = top(7, 40, 30).x;
    const back = becalmed(); expect(Math.abs(top(7, 40, 30).x)).toBe(0); expect(WIND.blow.value.y).toBe(0); back(); expect(top(7, 40, 30).x).toBe(spruce);
  });

  it('is drawn where the owl on it and the drips off it take it to be', () => {
    WIND.a.value.set(20 + 100 / 11, -1 / 11, 0.9, 1.1); WIND.b.value.set(14, -1 / 9, 0.5, 1.3); WIND.blow.value.w = 0.4;
    for (const how of [SPRUCE, BIRCH, SNAG]) for (const [t, x, z, s, h] of [[3, 40, 30, 1, 8], [20.2, 101, 61, 0.7, 5], [22.5, 100, 60, 1.3, 11], [26, 88, 12, 1.1, 3]]) { for (const asked of [false, true]) { const a = leanAt(t, x, z, s, h, how), b = drawn(how, t, x, z, s, h, 1, asked); expect(Math.abs(b.x)).toBeGreaterThan(1e-4); expect(b.x).toBeCloseTo(a.x, 3); expect(b.z).toBeCloseTo(a.z, 3); } // (with its numbers written in, as near trees have them, and asked for, as far ones do)
  });

  it('stops swinging as it is felled', () => { const up = drawn(SPRUCE, 5, 40, 30, 1, 8).x, half = drawn(SPRUCE, 5, 40, 30, 1, 8, 0.5).x; expect(Math.abs(half)).toBeLessThan(Math.abs(up) * 0.2); expect(Math.abs(drawn(SPRUCE, 5, 40, 30, 1, 8, 0).x)).toBe(0); });
});

describe('gusts', () => {
  beforeEach(() => { none(); });
  const gust = (peak: number, hard = 0.8): Gust => ({ at: (x) => peak - (x - me.x / 2) * 2 / 11, hard, rise: 1.1 });
  const height = (from: number, to: number) => { let b = { t: 0, v: 0 }; for (let t = from; t < to; t += 0.05) { const v = swell(t, me.x, me.z); if (v > b.v) b = { t, v }; } return b; };

  it('are the ones you hear: seen going by you when they are loudest, even if the sound was held up', () => {
    const g = gust(5); let now = 1; blowOn(50, { ...still, heard: { gust: g, now } }); expect(Math.abs(height(50, 60).t - 54)).toBeLessThan(0.9);
    for (let t = 50; t < 52; t += 0.1) blowOn(t, { ...still, heard: { gust: g, now: now += 0.05 } }); // the sound's clock ran at half speed for 2 s
    expect(Math.abs(height(50, 62).t - (52 + 5 - now))).toBeLessThan(1); expect(WIND.b.value.x, 'and it came but once').toBe(-1e4);
  });
  it('keep coming with the sound off, in a wind, and not on a calm day', () => {
    let n = 0, was = WIND.a.value.x; for (let t = 1000; t < 1300; t += 0.1) { blowOn(t, still); if (WIND.a.value.x !== was) { n++; was = WIND.a.value.x; } } expect(n).toBeGreaterThan(8); expect(n).toBeLessThan(40);
    none(); for (let t = 2000; t < 2300; t += 0.1) blowOn(t, { ...still, wind: 0.1 }); expect(WIND.a.value.x).toBe(-1e4);
  });
  it('and all else move less for those who asked for less movement', () => { blowOn(0, still); const k = WIND.blow.value.x; blowOn(0, { ...still, calm: true }); expect(WIND.blow.value.x).toBeLessThan(k * 0.5); });
});

describe('what it is drawn with', () => {
  const made = (sway: Sway | undefined, key = 'w', stir?: string) => { const M = patch(new THREE.MeshLambertMaterial({ map: new THREE.Texture() }), { key, sway, stir }), sh = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }; M.onBeforeCompile(sh as never, null as never); return { M, ...sh }; };
  const balanced = (c: string) => { let n = 0; for (const ch of c) { if (ch === '{') n++; if (ch === '}') n--; expect(n).toBeGreaterThanOrEqual(0); } expect(n).toBe(0); };

  it('has a shader for each way of moving, and none of it in what stands still', () => {
    const all = [SPRUCE, BIRCH, SNAG, { ...SPRUCE, leaf: 0 }, { ...SPRUCE, as: 'board' as const }, { as: 'low' as const, lean: 0.6 }].map((s) => made(s)); expect(new Set(all.map((q) => q.M.customProgramCacheKey())).size).toBe(all.length);
    for (const q of all) { balanced(q.vertexShader); expect(q.uniforms.uGale).toBe(WIND.blow); expect(q.uniforms.uGustA).toBe(WIND.a); expect(q.vertexShader.indexOf('wpp = instanceMatrix * vec4(transformed'), 'its place is worked out after it has moved').toBeLessThan(q.vertexShader.indexOf('vWP = (modelMatrix * wpp)')); for (const l of q.vertexShader.split('\n')) expect(l).not.toMatch(/\S.*#(if|end|else)|#endif.*[;}]/); }
    expect(made(undefined).vertexShader).not.toContain('uGale'); expect(made(undefined).M.customProgramCacheKey()).toBe('w');
  });
  it('throws a shadow that moves as it does, one for each stuff, let go with it', () => {
    const q = made(SPRUCE), D = shadeOf(q.M)!, sh = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: '' }; expect(shadeOf(q.M)).toBe(D); D.onBeforeCompile(sh as never, null as never); balanced(sh.vertexShader);
    expect(sh.vertexShader).toContain(blown(SPRUCE, true)); expect(sh.uniforms.uGale).toBe(WIND.blow); expect(sh.uniforms.uTime).toBe(U.time); expect(shadeOf(made(undefined).M)).toBeUndefined();
    // The numbers it asks for, put back where they're asked for, make it the same sums as the tree's own.
    const told = (how: Sway) => { const { uWay: { value: w }, uWay2: { value: v } } = wayOf(how), n = (k: number) => k.toFixed(4); return blown(how, true).replace(/mix\(([^,]+), ([^,]+), uWay2\.x\)/g, (_, no, yes) => (v.x ? yes : no)).replace(how.sheds && how.leaf ? / \* uWay2\.x \* step\(0\.0001, uWay\.z\)/ : / \+ 0\.5 \* h \* s \* uWay2\.x \* step\(0\.0001, uWay\.z\)/, '').replace(' * step(0.0001, uWay.y);', ';').replace(/uWay\.x/g, n(w.x)).replace(/uWay\.y/g, n(w.y)).replace(/uWay\.z/g, n(w.z)).replace(/uWay\.w/g, n(w.w)).replace(/uWay2\.y/g, n(v.y)); };
    for (const how of [SPRUCE, BIRCH, { as: 'low' as const, lean: 0.26, gives: 0.7 }]) { expect(told(how)).toBe(blown(how, false)); expect(told(how)).not.toContain('uWay'); }
    // And one shader does for all trees, another for all that's low: each more would hold up the start of a run.
    const key = (how: Sway) => shadeOf(made(how).M)!.customProgramCacheKey(); expect(key(BIRCH)).toBe(D.customProgramCacheKey()); expect(key(SNAG)).toBe(D.customProgramCacheKey()); expect(key({ as: 'low', lean: 0.6 })).toBe(key({ as: 'low', lean: 0.2, gives: 0.7 })); expect(key({ as: 'low', lean: 0.6 })).not.toBe(D.customProgramCacheKey());
    let gone = 0; D.addEventListener('dispose', () => gone++); q.M.dispose(); expect(gone).toBe(1);
  });
  it('is one shader for every kind of far tree, and for all that is low, each with its own numbers handed over', () => {
    for (const [a, b] of [[{ ...BIRCH, as: 'board', leaf: 0 }, { ...SNAG, as: 'board', leaf: 0 }], [{ as: 'low', lean: 0.62 }, { as: 'low', lean: 0.26, gives: 0.7 }]] as [Sway, Sway][]) {
      const p = made(a), q = made(b); expect(p.M.customProgramCacheKey()).toBe(q.M.customProgramCacheKey()); expect(p.vertexShader).toBe(q.vertexShader); expect(p.fragmentShader).toBe(q.fragmentShader);
      expect(p.vertexShader.match(/uniform vec4 uWay;/g)).toHaveLength(1); for (const [how, m] of [[a, p], [b, q]] as const) expect(m.uniforms).toMatchObject(wayOf(how)); expect(p.uniforms.uWay).not.toEqual(q.uniforms.uWay);
    }
    expect(made(SPRUCE).vertexShader).not.toContain('uWay'); expect(made({ as: 'low', lean: 0.6, gives: 0 }).M.customProgramCacheKey()).not.toBe(made({ as: 'low', lean: 0.6 }).M.customProgramCacheKey());
  });
  it('has a copy for a picture of it by itself, which the weather and the eye have nothing to do with', () => {
    expect(stilled('uniform float uCut, uSoft; uniform vec3 uWork; uniform sampler2D map;')).toBe('uniform float uSoft; const float uCut = 0.0; const vec3 uWork = vec3(0.0); uniform sampler2D map;');
    const q = made(SPRUCE), m = stillOf(q.M), sh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }; expect(stillOf(q.M)).toBe(m); expect(m.customProgramCacheKey()).not.toBe(q.M.customProgramCacheKey());
    m.onBeforeCompile(sh as never, null as never); balanced(sh.fragmentShader); for (const n of ['uCut', 'uSheen', 'uRained', 'uOccK', 'uWork']) { expect(sh.fragmentShader.match(new RegExp(`const \\w+ ${n} = `, 'g')), n).toHaveLength(1); expect(sh.fragmentShader).not.toMatch(new RegExp(`uniform[^;]*\\b${n}\\b`)); }
    let gone = 0; m.addEventListener('dispose', () => gone++); q.M.dispose(); expect(gone).toBe(1); expect(stillOf(q.M)).not.toBe(m);
  });
  it('looks up what is painted on it to one side, its relief too', () => { const q = made(SPRUCE, 'w', 'gUv.x += 0.1;'); expect(q.fragmentShader).toContain('#define vMapUv gUv'); expect(q.fragmentShader.indexOf('gUv.x += 0.1;')).toBeLessThan(q.fragmentShader.indexOf('#include <map_fragment>')); expect(q.M.customProgramCacheKey()).not.toBe(made(SPRUCE).M.customProgramCacheKey()); balanced(q.fragmentShader); });
});

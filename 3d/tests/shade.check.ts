/** Shadows by firelight and the headlamp (#315): which light has them, where the shaders look for them in the one map, and how often that's drawn. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Glow } from '../src/camp';
import { BY_FIRE, castNow, Casts, FADE, finenessOf, GIVE, heeds, Lead, stir } from '../src/casts';
import { BEAM, FELT, HOW, IN_SHADE, LIFT, LIT, NEAR, RING, Shade, shaded } from '../src/shade';
import { patch } from '../src/kit';
import { card } from './card';

const fire = (x: number, z = 0, power = 16) => ({ x, z, y: 1, power, color: 0, reach: 12, flicker: 0 }) as Glow, at = (x: number, z = 0) => ({ x, z });
/** So many seconds at a place, thirty steps to each. */
const stay = (l: Lead, s: number, me: { x: number; z: number }, fires: Glow[], lamp = true, hunting = false) => { let i = -1; for (let n = Math.round(s * 30); n > 0; n--) i = l.step(1 / 30, me, fires, lamp, hunting); return i; };

describe('which light throws the shadows', () => {
  it('by a fire the fire, elsewhere your headlamp, and with neither nothing', () => {
    const l = new Lead();
    expect(stay(l, 1, at(3), [fire(0)])).toBe(0); expect(l.k).toBe(1);
    expect(stay(l, 2, at(30), [fire(0)])).toBe(-1); expect(l.by).toBe('lamp'); expect(l.k).toBe(1);
    expect(stay(l, 2, at(60), [fire(0)], false)).toBe(-1); expect(l.by).toBe(null); expect(l.k).toBe(0);
  });
  it('on a hunt the headlamp goes before a fire, as long as it is lit', () => {
    const l = new Lead(); stay(l, 1, at(3), [fire(0)]);
    stay(l, 1, at(3), [fire(0)], true, true); expect(l.by).toBe('lamp');
    stay(l, 1, at(3), [fire(0)], false, true); expect(l.by).toEqual(at(0));
  });
  it('from one to the other it fades out and then in, a third of a second each way, and never jumps', () => {
    const l = new Lead(); stay(l, 1, at(3), [fire(0)]); let was = l.k, out = 0, back = 0;
    for (let i = 0; i < 60 && !(l.by === 'lamp' && l.k === 1); i++) { l.step(1 / 60, at(40), [fire(0)], true, false); expect(Math.abs(l.k - was)).toBeLessThan(0.06); was = l.k; if (l.by === 'lamp') back++; else out++; }
    expect(l.by).toBe('lamp'); expect(out / 60).toBeCloseTo(FADE, 1); expect(back / 60).toBeCloseTo(FADE, 1);
  });
  it('a step to and fro at the edge of a fire\'s light, or between two fires, changes nothing', () => {
    const l = new Lead(); let turns = 0, by = l.by; const look = () => { if (l.by !== by) { turns++; by = l.by; } };
    for (let i = 0; i < 40; i++) { stay(l, 0.6, at(BY_FIRE + (i % 2 ? 1 : -1) * GIVE * 0.4), [fire(0)]); look(); }
    expect(turns).toBeLessThanOrEqual(1);
    const two = new Lead(); by = null; turns = 0; for (let i = 0; i < 40; i++) { stay(two, 0.6, at(4 + (i % 2 ? 0.3 : -0.3)), [fire(0), fire(8)]); if (two.by !== by) { turns++; by = two.by; } }
    expect(turns).toBe(1);
    expect(stay(two, 2, at(7), [fire(0), fire(8)]), 'but go up to the other and it takes over').toBe(1);
  });
  it('a fire that goes out takes its shadows with it at once, and coals count less far than flames', () => {
    const l = new Lead(); stay(l, 1, at(3), [fire(0)]); l.step(1 / 60, at(3), [], true, false); expect(l.k).toBeLessThan(0.1);
    expect(heeds(2, true)).toBeLessThan(heeds(16, true) / 2); expect(heeds(16, false)).toBeGreaterThan(heeds(16, true));
  });
});

/** The shaders' own sum, as it stands in them, worked out here: its few words are all but the same in both tongues. */
const inShade = (() => {
  type N = number | Record<string, number>;
  const each = (f: (...v: number[]) => number) => (v: N) => (typeof v === 'number' ? f(v) : Object.fromEntries(Object.entries(v).map(([k, q]) => [k, f(q)])));
  const has = { abs: each(Math.abs), max: Math.max, min: Math.min, length: (v: Record<string, number>) => Math.hypot(...Object.values(v)), clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)),
    smoothstep: (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); },
    vec2: (x: number, y: number) => ({ x, y }), vec3: (x: number, y: number, z: number) => ({ x, y, z }), vec4: (x: number, y: number, z: number, w: number) => ({ x, y, z, w }) };
  const js = IN_SHADE.replace(/vec4 inShade\( vec4 c \)/, 'return ( c ) =>').replace(/\b(?:vec[234]|float|bool) (?=\w+( =|;|,))/g, 'let ').replace(/c\.xyz/g, 'vec3( c.x, c.y, c.z )').replace(/d\.xz/g, 'vec2( d.x, d.z )');
  return new Function(...Object.keys(has), js)(...Object.values(has)) as (c: THREE.Vector4) => { x: number; y: number; z: number; w: number };
})();
const LAMP = new THREE.Object3D() as THREE.SpotLight, ways = Array.from({ length: 900 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 900, r = Math.sqrt(1 - y * y), a = i * 2.39996; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(1 + (i * 7 % 11)); });
/** Where a place would lie in the map by three.js's own cameras: the view whose quarter the shaders' answer fell in, and where in it. */
function plain(s: Shade, p: THREE.Vector3, uv: { x: number; y: number }) {
  const whole = s.getViewportCount() === 1, i = whole ? 0 : [0, 1, 2, 3].find((k) => { const v = s.getViewport(k); return uv.x * 2 >= v.x && uv.x * 2 <= v.x + 1 && uv.y * 2 >= v.y && uv.y * 2 <= v.y + 1; })!, c = s.getCamera(i), v = s.getViewport(i);
  const seen = p.clone().applyMatrix4(c.matrixWorldInverse); const flat = seen.clone().applyMatrix4(c.projectionMatrix), near = seen.clone(); near.z = Math.min(near.z + LIFT, -NEAR); near.applyMatrix4(c.projectionMatrix);
  return { i, x: ((flat.x * 0.5 + 0.5) * v.z + v.x) / 2, y: ((flat.y * 0.5 + 0.5) * v.w + v.y) / 2, z: near.z * 0.5 + 0.5, inside: s.getFrustum(i).containsPoint(p) };
}

describe('where the shaders look in the map', () => {
  it('three.js has the places where they are put in', () => { expect(shaded).toBe(true); });
  for (const [name, how] of [['round a fire', HOW.round], ['from a hearth', HOW.hearth]] as const) it(`${name}: in the view that sees a place, and right where it sees it`, () => {
    const s = new Shade(); s.how = how; s.at.set(12, 3, -40); s.updateMatrices(); const used = new Set<number>(); let known = 0;
    for (const w of ways) {
      const p = w.clone().add(s.at), to = new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(s.matrix), got = inShade(to); expect(to.w).toBe(how); if (got.w < 0.01) continue;
      const want = plain(s, p, got); known++; used.add(want.i);
      expect(got.x).toBeCloseTo(want.x, 4); expect(got.y).toBeCloseTo(want.y, 4); expect(got.z).toBeCloseTo(want.z, 4); if (w.length() < 17 && w.length() > 1) expect(want.inside).toBe(true);
      // Well clear of the next view's quarter: a soft edge feels about by some hundredths of the map.
      const v = s.getViewport(want.i), rim = Math.min(got.x * 2 - v.x, v.x + 1 - got.x * 2, got.y * 2 - v.y, v.y + 1 - got.y * 2); expect(rim / 2).toBeGreaterThan(0.005);
    }
    expect(used.size).toBe(4); expect(known / ways.length).toBeGreaterThan(how === HOW.hearth ? 0.9 : 0.65);
  });
  it('down the headlamp\'s beam, whichever way it points', () => {
    const s = new Shade(); s.how = HOW.beam; s.at.set(-7, 2, 9); s.turn.setFromEuler(new THREE.Euler(-0.3, 2.1, 0, 'YXZ')); s.updateMatrices(); let n = 0;
    for (const w of ways) {
      const p = w.clone().add(s.at), ahead = w.clone().applyQuaternion(s.turn.clone().invert()); if (-ahead.z < 0.5 || Math.hypot(ahead.x, ahead.y) > -ahead.z * BEAM) continue; n++;
      const got = inShade(new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(s.matrix)), want = plain(s, p, got); expect(got.x).toBeCloseTo(want.x, 4); expect(got.y).toBeCloseTo(want.y, 4); expect(got.z).toBeCloseTo(want.z, 4); expect(got.w).toBe(1);
    }
    expect(n).toBeGreaterThan(50);
  });
});

describe('how much work a place in the light is (#323)', () => {
  const begin = THREE.ShaderChunk.lights_fragment_begin, pars = THREE.ShaderChunk.shadowmap_pars_fragment;
  it('nothing is looked up for a face turned away from the light, but in stuff that is lit from behind as well', () => {
    const asks = begin.split('\n').filter((l) => l.includes('shadeHere(')); expect(asks).toHaveLength(1); expect(asks[0]).toMatch(/shadowIntensity > 0\.0 && TOWARDS \) shaded = shadeHere\(/); // (once, for whichever of the two lights the map is for: a function is written out wherever it's asked for)
    expect(begin.indexOf('float shaded = 1.0;')).toBeLessThan(begin.indexOf('*= shaded;')); expect(begin.match(/vSpotLightCoord\[ 0 \]\.w < 2\.5( \))+ directLight\.color \*= shaded;/g)).toHaveLength(2);
    expect(pars).toMatch(/#ifdef LIT_BEHIND\s+#define TOWARDS true\s+#else\s+[^]*#define FROM \( vSpotLightCoord\[ 0 \]\.w < 2\.5 \? pointLights\[ 0 \]\.position : spotLights\[ 0 \]\.position \)[^]*#define TOWARDS \( dot\( geometryNormal, FROM - geometryPosition \) > 0\.0 \)/);
    const made = (light?: string) => { const m = patch(new THREE.MeshLambertMaterial(), { key: `t-${light}`, light }), sh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms; m.onBeforeCompile(sh, null!); return sh.fragmentShader; };
    const leaf = made('0.5 + 0.5 * ndl'); expect(leaf.indexOf('#define LIT_BEHIND')).toBeGreaterThan(-1); expect(leaf.indexOf('#define LIT_BEHIND')).toBeLessThan(leaf.indexOf('#include <shadowmap_pars_fragment>')); expect(made()).not.toContain('LIT_BEHIND');
  });
  /** How much gets through, by the shaders' own words, where the map says `open(x, y)`, with the ring turned by `phi`; and how often it was looked up. */
  const feel = (open: (x: number, y: number) => number, phi = 0) => {
    let looks = 0; const body = FELT.slice(FELT.indexOf('{') + 1, FELT.lastIndexOf('}')).replace(/float (?=\w+ =)/g, 'let ').replace(/lookUp\( (\d) \)/g, 'at($1)');
    const at = (i: number) => { looks++; const [x, y] = RING[i], c = Math.cos(phi), s = Math.sin(phi); return open(x * c - y * s, x * s + y * c); };
    return { through: new Function('at', body)(at) as number, looks };
  };
  const turns = Array.from({ length: 72 }, (_, i) => i / 72 * Math.PI * 2), mean = (of: (phi: number) => number) => turns.reduce((n, phi) => n + of(phi), 0) / turns.length;
  it('three looks do where they agree, in the light and in the shade', () => {
    expect(feel(() => 1)).toEqual({ through: 1, looks: 3 }); expect(feel(() => 0)).toEqual({ through: 0, looks: 3 }); expect(feel((x) => (x > 0 ? 1 : 0)).looks).toBe(5);
  });
  it('an edge is as soft as if all five were looked up, and a thin shadow, narrower than the ring, isn\'t lost', () => {
    const whole = (open: (x: number, y: number) => number) => mean((phi) => RING.reduce((n, [x, y]) => n + open(x * Math.cos(phi) - y * Math.sin(phi), x * Math.sin(phi) + y * Math.cos(phi)), 0) / 5);
    let was = -1; for (let x0 = -1.2; x0 <= 1.21; x0 += 0.2) { const side = (x: number) => (x + x0 > 0 ? 1 : 0), got = mean((phi) => feel(side, phi).through); expect(got).toBeGreaterThanOrEqual(was - 1e-9); was = got; expect(Math.abs(got - whole(side))).toBeLessThan(0.08); }
    const post = (x: number) => (Math.abs(x) < 0.45 ? 0 : 1), got = mean((phi) => feel(post, phi).through); expect(got).toBeLessThan(whole(post) + 0.08);
  });
});

describe('past the end of what is drawn', () => {
  it('a place far off is lit unless something nearer stands in the way: it is never deeper than an empty map', () => {
    for (const how of Object.values(HOW)) { const s = new Shade(); s.how = how; s.updateMatrices(); for (const w of ways) { const p = w.clone().setLength(17 + w.length()); expect(inShade(new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(s.matrix)).z).toBeLessThanOrEqual(1); } }
  });
});

describe('how often the map is drawn', () => {
  it('for the headlamp every frame at full shadows, for a fire, that stays where it is, every other one (#323); at half every other one for both, never without; and as fine as that', () => {
    const drawn = (k: 0 | 1 | 2, how: number) => Array.from({ length: 8 }, (_, f) => castNow(f, k, how)).filter(Boolean).length;
    expect([2, 1, 0].map((k) => drawn(k as 0 | 1 | 2, HOW.beam))).toEqual([8, 4, 0]); for (const how of [HOW.round, HOW.hearth]) expect([2, 1, 0].map((k) => drawn(k as 0 | 1 | 2, how))).toEqual([4, 4, 0]);
    expect([2, 1, 0].map((k) => finenessOf(k as 0 | 1 | 2))).toEqual([512, 256, 0]);
  });
  it('a flame wanders no more than a couple of centimetres', () => { const v = new THREE.Vector3(); let far = 0; for (let t = 0; t < 60; t += 0.05) far = Math.max(far, stir(t, v).length()); expect(far).toBeLessThan(0.035); expect(far).toBeGreaterThan(0.01); });

  /** A place with a fire, a post, a pane of glass, and something far off, drawn by three.js itself. */
  const place = () => {
    const c = card(), r = new THREE.WebGLRenderer({ canvas: c.canvas, context: c.gl }); r.shadowMap.enabled = true; r.shadowMap.autoUpdate = false; r.shadowMap.type = THREE.PCFShadowMap;
    const scene = new THREE.Scene(), casts = new Casts(), sun = new THREE.DirectionalLight(), lamp = new THREE.SpotLight(), fires = [new THREE.PointLight(), new THREE.PointLight()], group = new THREE.Group(), cam = new THREE.PerspectiveCamera();
    const box = (x: number, z: number, o: THREE.MeshLambertMaterialParameters = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2, 0.2), new THREE.MeshLambertMaterial(o)); m.position.set(x, 1, z); m.castShadow = true; m.receiveShadow = true; group.add(m); return m; };
    const post = box(2, 0), glass = box(0, 2, { transparent: true }), far = box(60, 0), stone = box(-2, 0); stone.castShadow = false;
    sun.castShadow = lamp.castShadow = true; lamp.shadow = casts.shade as unknown as THREE.SpotLightShadow; sun.shadow.autoUpdate = false; casts.shade.size(64);
    cam.position.set(0, 1, 9); scene.add(sun, ...fires, lamp, group, casts.stands); const at = new THREE.Vector3(0, 1, 0);
    let last: number[] = []; const seen = casts.shade.onView; casts.shade.onView = (i) => { last.push(i); seen?.(i); };
    /** One frame: which views were drawn. */
    const you = new THREE.Group(), hand = new THREE.Bone(); you.position.set(1, 0, 1); hand.position.y = 1; you.add(hand); scene.add(you);
    /** `flicker`: the flame's light wanders, so its map is never the same twice. */
    const frame = (k: number, now: boolean, how: number = HOW.round, flicker = 0) => { last = []; if (casts.draw(how, at, how === HOW.beam ? new THREE.Quaternion() : null, k, now, you, [group], null, flicker)) r.shadowMap.needsUpdate = true; r.render(scene, cam); return new Set(last).size; };
    return { r, casts, frame, sun, post, glass, far, stone, scene, cam, you, hand, group };
  };
  it('a fire\'s four views when it is time, and at no other; the sun\'s own shadows aren\'t drawn along with them', () => {
    const p = place(); p.sun.shadow.needsUpdate = true; expect(p.frame(1, true)).toBe(4); expect(p.sun.shadow.needsUpdate).toBe(false);
    const of = p.sun.shadow.updateMatrices; let suns = 0; p.sun.shadow.updateMatrices = function (...a) { suns++; return of.apply(this, a); };
    expect(p.frame(1, false)).toBe(0); expect(p.frame(1, true, HOW.round, 1)).toBe(4); expect(p.frame(1, true, HOW.beam)).toBe(1); expect(suns).toBe(0);
    expect(p.frame(1, false), 'another light has the map: that can\'t wait').toBe(4); expect(p.frame(0, true), 'none to be seen').toBe(0); expect(p.casts.shade.intensity).toBe(0);
  });
  it('while nothing moves a fire\'s map stays as it is, but for a look now and then; whatever moves is in it at its next turn (#323)', () => {
    const p = place(), turns = (n: number) => Array.from({ length: n }, () => p.frame(1, true)); p.frame(1, true);
    const still = turns(12); expect(still.filter((v) => v === 4).length).toBeGreaterThan(0); expect(still.filter((v) => v === 4).length).toBeLessThanOrEqual(3); expect(still.every((v) => v === 0 || v === 4)).toBe(true);
    const settle = () => { while (p.frame(1, true) !== 4); }; // (just drawn: the next would not be, of itself)
    settle(); expect(p.frame(1, true)).toBe(0);
    for (const [what, move] of Object.entries({
      'you': () => { p.you.position.x += 0.05; }, 'a hand of yours': () => { p.hand.position.y += 0.05; },
      'a thing': () => { p.post.position.x += 0.01; }, 'a door': () => { p.post.rotation.y += 0.02; }, 'a thing set down': () => { p.group.add(p.post.clone()); }, 'one hidden': () => { p.far.visible = false; },
    })) { settle(); move(); p.scene.updateMatrixWorld(); expect(p.frame(1, true), what).toBe(4); }
    settle(); p.hand.position.y += 0.004; p.scene.updateMatrixWorld(); expect(p.frame(1, true), 'a breath').toBe(0);
    settle(); p.casts.stale(); expect(p.frame(1, true), 'the graphics were lost').toBe(4);
    settle(); p.casts.shade.size(32); expect(p.frame(1, true), 'another size').toBe(4);
    settle(); expect(p.frame(1, true, HOW.round, 3)).toBe(4); expect(p.frame(1, true, HOW.round, 3), 'a flame that flickers').toBe(4);
    p.frame(1, true, HOW.beam); expect(p.frame(1, true, HOW.beam), 'the headlamp').toBe(1);
  });
  it('only what is near, throws a shadow and can\'t be seen through is drawn into it', () => {
    const p = place(); p.frame(1, true); const on = (o: THREE.Object3D) => o.layers.isEnabled(LIT);
    expect([p.post, p.glass, p.far, p.stone].map(on)).toEqual([true, false, false, false]); expect(p.cam.layers.isEnabled(LIT)).toBe(false);
  });
  it('the map is let go of with the shadows, and the shaders stay the same with and without', () => {
    const p = place(); p.frame(1, true); const n = p.r.info.programs!.length, held = p.r.info.memory.textures; expect(p.casts.shade.map).toBeTruthy();
    p.frame(0, true); p.frame(1, true, HOW.beam); p.frame(1, true); expect(p.r.info.programs!.length).toBe(n);
    p.casts.shade.size(0); expect(p.casts.shade.map).toBe(null); expect(p.r.info.memory.textures).toBeLessThan(held);
    p.casts.shade.size(64); expect(p.frame(1, false)).toBe(4); expect(p.r.info.memory.textures).toBe(held);
  });
});

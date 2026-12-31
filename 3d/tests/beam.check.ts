/** The headlamp's beam in snow, rain and mist (#316): when it's there, how strong, and that its sheets take in all of it. Looks only. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Beam, beamIn, groundUnder, sheets, type Air } from '../src/beam';
import { rand } from '../src/kit';

const CLEAR: Air = { snow: 0, rain: 0, storm: 0, mist: 0 }, SNOW = { ...CLEAR, snow: 0.55 }, BLIZZARD = { ...CLEAR, snow: 1, storm: 1 }, RAIN = { ...CLEAR, rain: 0.8, mist: 0.008 }, MIST = { ...CLEAR, mist: 0.04 };
/** How much there is in the air to light up, at the lake's level. */
const much = (a: Air) => { const q = beamIn(a); return q.falling + q.low; };

describe('how much of a beam there is, by what is in the air (#316)', () => {
  it('is none in clear air, a little in rain, more in snow and most in a blizzard; mist shows it as snow does', () => {
    expect(much(CLEAR)).toBe(0); expect(much(RAIN)).toBeGreaterThan(0.05); expect(much(SNOW)).toBeGreaterThan(much(RAIN) * 1.4); expect(much(BLIZZARD)).toBeGreaterThan(much(SNOW) * 1.6);
    expect(much(MIST)).toBeGreaterThan(much(SNOW) * 0.6); expect(much(MIST)).toBeLessThan(much(BLIZZARD) * 1.5);
    for (let k = 0; k < 1; k += 0.1) { expect(much({ ...CLEAR, snow: k + 0.1 })).toBeGreaterThan(much({ ...CLEAR, snow: k })); expect(much({ ...CLEAR, mist: (k + 0.1) * 0.05 })).toBeGreaterThan(much({ ...CLEAR, mist: k * 0.05 })); }
  });
  it('the thicker it is, the sooner the light is lost in it', () => { expect(beamIn(BLIZZARD).lost).toBeGreaterThan(beamIn(SNOW).lost * 1.5); expect(beamIn(SNOW).lost).toBeGreaterThan(beamIn(CLEAR).lost); });
});

describe('the sheets it is drawn in (#316)', () => {
  const WIDE = 0.62, FAR = 10, r = rand(3), unit = () => { const y = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - y * y); return new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s); };
  /** Somewhere in the lamp's light, as the eye has it. */
  const lit = (at: THREE.Vector3, way: THREE.Vector3) => { const side = unit().cross(way).normalize(), a = WIDE * Math.sqrt(r()), d = (FAR - 0.01) * Math.cos(WIDE) * Math.cbrt(r()); return at.clone().addScaledVector(way, d * Math.cos(a)).addScaledVector(side, d * Math.sin(a)); };
  it.each([[-1, 'from behind the lamp', [0.3, 0.1, -6], [0, -0.24, -1]], [0, 'from beside it', [-2, 0, -5], [1, -0.2, 0.1]], [1, 'from in front of it', [0, 0, -7], [0.1, -0.1, 1]], [2, 'with the lamp behind the eye', [0, 0, 1], [0, 0, -1]]] as const)('%s: whatever is lit is in the sheet that stands for that far off, seen %s', (_, _how, p, w) => {
    const at = new THREE.Vector3(...p), way = new THREE.Vector3(...w).normalize(), S = sheets(at, way, WIDE, FAR, 8); expect(S.length).toBeGreaterThan(5); expect(S.length).toBeLessThanOrEqual(8); let met = 0;
    for (let i = 1; i < S.length; i++) { expect(S[i].z).toBeCloseTo(S[i - 1].next, 6); expect(S[i].next).toBeGreaterThan(S[i].z); }
    for (let i = 0; i < 3000; i++) {
      const q = lit(at, way), z = -q.z; if (z < S[0].z || z > S[S.length - 1].next) { expect(z, 'only what is at your very eye is left out').toBeLessThan(0.7); continue; }
      const s = S.find((c) => z >= c.z && z <= c.next)!, x = q.x / z * s.z, y = q.y / z * s.z; met++; // where the line of sight to it goes through the sheet
      expect(x).toBeGreaterThan(s.box[0] - 1e-6); expect(y).toBeGreaterThan(s.box[1] - 1e-6); expect(x).toBeLessThan(s.box[2] + 1e-6); expect(y).toBeLessThan(s.box[3] + 1e-6);
    }
    expect(met).toBeGreaterThan(1000);
  });
  it('has none with all of it behind you', () => { expect(sheets(new THREE.Vector3(0, 0, 3), new THREE.Vector3(0, 0, 1), WIDE, FAR, 8)).toEqual([]); });
  it('stand closest together where most of the light is, by the lamp', () => { const S = sheets(new THREE.Vector3(0, 0, -6), new THREE.Vector3(0, 0, -1), WIDE, FAR, 8), gap = S.map((s) => s.next - s.z); for (let i = 1; i < gap.length; i++) expect(gap[i]).toBeGreaterThan(gap[i - 1]); expect(gap[0]).toBeLessThan(0.6); });
});

describe('the ground it ends on (#316)', () => {
  it('is as level or as steep as the land before you, and a flat place gives a flat one', () => {
    const at = new THREE.Vector3(3, 0, 8), way = new THREE.Vector3(1, 0, 0), g = new THREE.Vector4(), high = (x: number, z: number) => -(g.x * x + g.z * z + g.w) / g.y;
    groundUnder(at, way, () => 1.3, g); for (const [x, z] of [[3, 8], [9, 5], [12, 12]]) expect(high(x, z)).toBeCloseTo(1.3, 4);
    const slope = (x: number, z: number) => 0.4 + 0.2 * x - 0.1 * z; groundUnder(at, way, slope, g); for (const [x, z] of [[4, 8], [8, 6], [10, 11]]) expect(high(x, z)).toBeCloseTo(slope(x, z), 3);
    groundUnder(at, way, () => -2, g); expect(high(5, 8), 'the lake, over its bed').toBeCloseTo(0, 4);
  });
});

describe('when it is drawn (#316)', () => {
  const lamp = () => { const l = new THREE.SpotLight(0xffffff, 26, 30, 0.62, 0.7); l.position.set(0, 1.6, 0); l.target.position.set(0, 0.1, -6); return l; };
  const eye = () => { const c = new THREE.PerspectiveCamera(56, 1.6, 0.12, 1200); c.position.set(0, 2.6, 6); c.lookAt(0, 1.5, 0); c.updateMatrixWorld(); return c; };
  const show = (air: Air, o: Partial<Parameters<Beam['update']>[6]> = {}, lit = 1, secs = 1) => { const b = new Beam(), l = lamp(); for (let i = 0; i < secs * 30; i++) b.update(1 / 30, l, lit, air, eye(), () => 0, { level: 0, fast: false, still: false, own: false, ...o }); const u = b.mesh.material.uniforms; return { b, on: b.mesh.visible, n: b.mesh.geometry.drawRange.count / 6, flow: (u.flow.value as THREE.Vector3).toArray(), rough: u.rough.value as number, k: u.k.value as number }; };
  it('is there at night with something in the air, and neither by day nor in clear air', () => { for (const a of [SNOW, BLIZZARD, RAIN, MIST]) { expect(show(a).on).toBe(true); expect(show(a, {}, 0).on, 'the lamp is out').toBe(false); } expect(show(CLEAR).on).toBe(false); });
  it('is simpler on slower devices, and gone on the slowest and on fast graphics', () => {
    const n = [0, 1, 2, 3, 4, 5, 6].map((level) => { const s = show(SNOW, { level }); return s.on ? s.n : 0; }); expect(n[0]).toBe(n[2]); expect(n[3]).toBeLessThan(n[2] * 0.7); expect(n[3]).toBeGreaterThan(1); expect(n[4]).toBe(n[3]); expect(n.slice(5)).toEqual([0, 0]); expect(show(BLIZZARD, { fast: true }).on).toBe(false);
  });
  it('is uneven and drifts west with the wind, but hangs still and even for whoever wants less motion', () => {
    const a = show(BLIZZARD), s = show(BLIZZARD, { still: true }); expect(a.rough).toBeGreaterThan(0.1); expect(a.flow[0]).toBeLessThan(-2); expect(s.rough).toBe(0); expect(s.flow).toEqual([0, 0, 0]); expect(s.on).toBe(true);
  });
  it('is fainter through your own eyes on a hunt, and takes fewer sheets', () => { const a = show(SNOW), h = show(SNOW, { own: true }); expect(h.on).toBe(true); expect(h.k).toBeLessThan(a.k * 0.7); expect(h.n).toBeLessThan(a.n); });
});

/** The weight and joints that falls are made of (src/physics.ts), against what the textbooks say. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { G, Joint, Physics, bend, weigh } from '../src/physics';

const flat = () => 0, v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const rod = (mass: number, long: number, thick = 0.02) => { const a = mass * long * long / 12, b = mass * thick * thick / 2; return new THREE.Matrix3().set(a, 0, 0, 0, b, 0, 0, 0, a); };

describe('physics', () => {
  it('drops a weight as fast as weights drop', () => {
    const P = new Physics(() => -100), b = P.body(3, rod(3, 1)); for (let i = 0; i < 60; i++) P.step(1 / 60);
    expect(-b.x.y).toBeCloseTo(G / 2 * P.time * P.time, 1); expect(P.time).toBeCloseTo(1, 2);
  });
  it('topples a hinged pole in the time the exact sum gives', () => {
    // A thin pole on a hinge: turning speed w² = 3 g / L (cos a0 - cos a), so the time is an integral, done here another way than the game does it.
    for (const [L, lean] of [[8.5, 0.1745], [8.5, 0.0524], [20, 0.1]] as const) {
      const n = 200000, end = Math.PI / 2; let exact = 0;
      // (a = a0 + s² takes away the infinite slowness at the start.)
      const top = Math.sqrt(end - lean); for (let i = 0; i < n; i++) { const s = (i + 0.5) / n * top, a = lean + s * s; exact += 2 * s / Math.sqrt(3 * G / L * (Math.cos(lean) - Math.cos(a))) * top / n; }
      const P = new Physics(() => -100), b = P.body(300, rod(300, L)); b.q.setFromAxisAngle(v(1, 0, 0), lean); b.x.set(0, L / 2, 0).applyQuaternion(b.q);
      P.joints.push(new Joint(null, b, v(0, 0, 0), v(0, -L / 2, 0)));
      let t = 0; while (bend(b.q, v(0, 0, 0)).x < end && t < 20) { P.step(1 / 480); t = P.time; }
      expect(Math.abs(t - exact) / exact, `${L} m from ${lean}: ${t.toFixed(3)} s, by the sum ${exact.toFixed(3)} s`).toBeLessThan(0.01);
    }
  });
  it('swings two jointed rods for five seconds, together at the joint, and never gains', () => {
    const P = new Physics(() => -100), a = P.body(5, rod(5, 1)), b = P.body(1, rod(1, 1)); a.q.setFromAxisAngle(v(0, 0, 1), 1.2); a.x.set(0, -0.5, 0).applyQuaternion(a.q); b.q.copy(a.q); b.x.copy(a.x).multiplyScalar(3);
    P.joints.push(new Joint(null, a, v(0, 0, 0), v(0, 0.5, 0)), new Joint(a, b, v(0, -0.5, 0), v(0, 0.5, 0)));
    const all = () => P.energy + G * (a.mass * a.x.y + b.mass * b.x.y), had = all(); let most = -1e9;
    for (let i = 0; i < 300; i++) { P.step(1 / 60); most = Math.max(most, all()); expect(a.at(v(0, -0.5, 0), v(0, 0, 0)).distanceTo(b.at(v(0, 0.5, 0), v(0, 0, 0)))).toBeLessThan(0.002); }
    // (The method takes a little of the swing away of its own accord: here about a fifth in five seconds.)
    const swing = G * (a.mass * 0.5 + b.mass * 1.5) * (1 - Math.cos(1.2)); expect(most - had).toBeLessThan(0.01 * swing); expect(had - all()).toBeLessThan(0.25 * swing);
  });
  it('holds a joint at its stops, and lets a drawn one sag by what it bears', () => {
    const P = new Physics(() => -100), b = P.body(2, rod(2, 1)); b.x.set(0, 0.5, 0); const j = new Joint(null, b, v(0, 0, 0), v(0, -0.5, 0)); j.lo.set(-0.4, 0, 0); j.hi.set(0.7, 0, 0); j.drag = 4; P.joints.push(j); b.w.x = 0.5;
    for (let i = 0; i < 240; i++) P.step(1 / 60); expect(j.bent().x).toBeCloseTo(0.7, 2); expect(Math.hypot(j.now.y, j.now.z)).toBeLessThan(0.01);
    // 2 kg, half a metre out, on a joint of 100 N m a radian: it gives until 100 a = m g l cos a.
    const R = new Physics(() => -100), c = R.body(2, rod(2, 1)); c.q.setFromAxisAngle(v(1, 0, 0), Math.PI / 2); c.x.set(0, 0, 0.5); const k = new Joint(null, c, v(0, 0, 0), v(0, -0.5, 0)); k.hold = 100; k.aim.set(Math.PI / 2, 0, 0); k.drag = 8; R.joints.push(k);
    for (let i = 0; i < 600; i++) R.step(1 / 60); const sag = k.bent().x - Math.PI / 2; expect(sag).toBeCloseTo(2 * G * 0.5 * Math.cos(sag) / 100, 2);
  });
  it('lies still on a slope it can grip, and slides down one it can\'t as fast as the sum says', () => {
    const slide = (steep: number, grip: number) => {
      const P = new Physics((x) => -steep * x), b = P.body(10, new THREE.Matrix3().multiplyScalar(0.4)), a = Math.atan(steep); b.q.setFromAxisAngle(v(0, 0, 1), -a); b.x.set(0.1 * Math.sin(a), 0.1 * Math.cos(a), 0);
      for (const x of [-0.3, 0.3]) for (const z of [-0.3, 0.3]) P.touch(b, v(x, -0.1, z), 0, grip); const from = b.x.clone(); for (let i = 0; i < 60; i++) P.step(1 / 60); return b.x.distanceTo(from);
    };
    expect(slide(0.3, 0.6)).toBeLessThan(0.01); const a = Math.atan(0.5); expect(slide(0.5, 0.2)).toBeCloseTo(G / 2 * (Math.sin(a) - 0.2 * Math.cos(a)), 1);
  });
  it('weighs a shape by its corners', () => {
    const p: number[] = []; for (const x of [-1, 1]) for (const y of [-2, 2]) for (const z of [-3, 3]) p.push(x + 5, y, z); const { mid, inertia } = weigh(p, 10, 0); expect(mid.x).toBeCloseTo(5); const e = inertia.elements; expect(e[0]).toBeCloseTo(10 * 0.6 * 13); expect(e[4]).toBeCloseTo(10 * 0.6 * 10); expect(e[8]).toBeCloseTo(10 * 0.6 * 5);
  });
});

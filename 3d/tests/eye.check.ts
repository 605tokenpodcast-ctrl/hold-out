/** The eye and your own shelters: it keeps out of them, and finds a place to see you from (../src/eye.ts). */
import { describe, expect, it } from 'vitest';
import { BODY, NONE, TOP, about, clearTo, clearView, hullOf, openSide, standOff, wallBy, type Hull } from '../src/eye';
import { SHELTER_TYPES } from '../../src/sim/data';

type V = readonly [number, number, number];
// A cabin with its doorstep at (0, 0) and its body running north (-z), its door standing ajar, and a lean-to nine metres east of it.
// And the same cabin with its door shut.
const cabin = hullOf('cabin', 3, 0, 0, 0, 0, -1)!, lean = hullOf('leanto', 3, 9, 0, 0, 0, -1)!, shut = hullOf('cabin', 3, 0, 0, 0, 0, -1, true)!;
const eyeAt = (p: V, yaw: number, pitch: number, d: number): V => [p[0] - Math.sin(yaw) * Math.cos(pitch) * d, p[1] + Math.sin(pitch) * d, p[2] + Math.cos(yaw) * Math.cos(pitch) * d];
const inside = (c: Hull, q: V, e: number) => { const x = q[0] - c.x, z = q[2] - c.z; return c.solid(-x * c.dz + z * c.dx, x * c.dx + z * c.dz, q[1] - c.y, e); };

describe('the eye and your shelters', () => {
  it('knows every shelter there is to build, and how much of each is up', () => {
    // Every shelter the rules know has a shape here, a footprint to walk round and nothing else does.
    expect(Object.keys(BODY).sort()).toEqual([...SHELTER_TYPES].sort());
    for (const type of SHELTER_TYPES) { const c = hullOf(type, 3, 0, 0, 0, 1, 0); expect(c, type).toBeTruthy(); expect(c!.foot, type).toHaveLength(4); }
    for (const type of ['leanto', 'debris', 'aframe']) { expect(hullOf(type, 0, 0, 0, 0, 1, 0), `${type}: only poles yet`).toBeNull(); expect(hullOf(type, 1, 0, 0, 0, 1, 0), `${type}: part covered`).toBeTruthy(); }
    expect(hullOf('rack', 3, 0, 0, 0, 1, 0)).toBeNull();
    // A cabin's walls go up a few logs at a time, and a snow heap grows.
    const tall = (type: string, stage: number) => { const c = hullOf(type, stage, 0, 0, 0, 0, -1)!, b = (BODY[type].near + BODY[type].far) / 2; let h = 0; while (c.solid(BODY[type].half * 0.25, b, h, 0)) h += 0.05; return h; };
    for (const type of ['cabin', 'quinzhee']) { const hs = [0, 1, 2, 3].map((s) => tall(type, s)); expect(hs[0], type).toBeGreaterThan(0.3); for (let s = 1; s < 4; s++) expect(hs[s], `${type} at stage ${s}`).toBeGreaterThan(hs[s - 1]); }
    // A lean-to's tarp is unrolled from the ridge pole down.
    const foot: V = [0, 0.35, -(BODY.leanto.far - 0.5)];
    expect(inside(hullOf('leanto', 1, 0, 0, 0, 0, -1)!, foot, 0.1)).toBe(false); expect(inside(hullOf('leanto', 3, 0, 0, 0, 0, -1)!, foot, 0.1)).toBe(true);
  });

  it('leaves the view alone out in the open', () => {
    expect(clearView([cabin], [0, 1.5, 12], 0, 0.2, 6)).toEqual({ pitch: 0.2, dist: 6, poor: false });
    expect(about([cabin, lean], [0, 1.5, 60], 6)).toBe(NONE);
    expect(about([cabin, lean], [-3, 1.5, 3], 6)).toEqual([cabin]); expect(about([cabin, lean], [5, 1.5, 3], 6)).toEqual([cabin, lean]);
    expect(clearView(NONE, [0, 1.5, -3], 0, 0.2, 6)).toEqual({ pitch: 0.2, dist: 6, poor: false });
    expect(openSide([cabin], [0, 1.5, 12], 0, 0.2, 6)).toBe(0);
  });

  it('stops at a wall', () => {
    // Two metres out from the front wall with the eye on the far side of it: it stops short of the wall.
    const d = clearTo([cabin], [0.8, 1.5, 1.2], [0, 0, -1], 6);
    expect(d).toBeGreaterThan(1.3); expect(d).toBeLessThan(1.7);
  });

  it('lifts to see you over the roof, or comes in, and is never in the cabin nor looking through it', () => {
    let lifted = 0, nearer = 0, n = 0;
    for (let i = 0; i < 600; i++) {
      const a = i * 2.399, r = 3.2 + (i % 9) * 0.5, p: V = [Math.sin(a) * r, 1.5, -2.9 + Math.cos(a) * r], yaw = i * 0.731, pitch = -0.2 + (i % 7) * 0.12, dist = [2.4, 6, 9, 15][i % 4];
      const hulls = about([cabin], p, dist); if (!hulls.length || inside(cabin, p, 0.32)) continue;
      const v = clearView(hulls, p, yaw, pitch, dist); n++;
      expect(v.pitch).toBeGreaterThanOrEqual(pitch); expect(v.pitch).toBeLessThanOrEqual(TOP + 1e-6); expect(v.dist).toBeLessThanOrEqual(dist);
      expect(inside(cabin, eyeAt(p, yaw, v.pitch, v.dist), 0.25), `${i}: the eye`).toBe(false);
      // Its sight of you may brush a corner of the eaves, and no more.
      for (let t = 0.1; t < v.dist; t += 0.1) expect(inside(cabin, eyeAt(p, yaw, v.pitch, t), -0.05), `${i}: the way to it, at ${t.toFixed(1)}`).toBe(false);
      for (const s of [-1, 1]) for (let t = 0.1; t < v.dist; t += 0.1) expect(inside(cabin, eyeAt([p[0] + s * Math.cos(yaw) * 0.2, p[1] - 0.7, p[2] + s * Math.sin(yaw) * 0.2], yaw, v.pitch, t), -0.05), `${i}: the way to your side, at ${t.toFixed(1)}`).toBe(false);
      if (v.pitch > pitch) lifted++; if (v.dist < dist) nearer++;
    }
    expect(n).toBeGreaterThan(400); expect(lifted).toBeGreaterThan(40); expect(nearer).toBeGreaterThan(15);
  });

  it('stays with you hard by a wall, as far as the wall', () => {
    const p: V = [-2.6, 1.5, -2.9]; // a hand from the west wall, under the eaves
    expect(clearTo([cabin], p, [-1, 0, 0], 6)).toBe(6); // away from it
    expect(clearTo([cabin], p, [1, 0, 0], 6)).toBeLessThan(0.3); // into it
    // Along it, as far as the ends of the front wall's logs, which stand out past the corner; from where a walker can be, on past them.
    expect(clearTo([cabin], p, [0, 0, 1], 6)).toBeGreaterThan(1.4); expect(clearTo([cabin], p, [0, 0, 1], 6)).toBeLessThan(2.1);
    const by: V = [-(cabin.foot[0] + 0.43), 1.5, -2.9]; expect(clearTo([cabin], by, [0, 0, 1], 6)).toBe(6); expect(standOff([cabin], by, 0, 0, 6)).toBe(6); expect(standOff([cabin], by, Math.PI, 0, 6)).toBe(6);
    const v = clearView([cabin], p, -Math.PI / 2, 0.2, 6); expect(v.poor).toBe(true);
    // And where the ground rises beside it and your head is up among the eaves: out the near side, never through the roof.
    const high: V = [-2.6, 2.1, -2.9]; expect(inside(cabin, high, 0)).toBe(true);
    expect(clearTo([cabin], high, [-1, 0, 0], 6)).toBe(6); expect(clearTo([cabin], high, [0.94, 0.34, 0], 6)).toBe(0);
    // Right inside it (a test player can be) there's nowhere to look from.
    for (let i = 0; i < 12; i++) expect(standOff([cabin], [0, 1.5, -2.9], i * 0.52, 0.2, 6)).toBe(0);
    expect(openSide([cabin], [0, 1.5, -2.9], 0, 0.2, 6)).toBe(0);
  });

  it('finds the open side from the doorstep', () => {
    const p: V = [0, 1.5, 0], yaw = Math.PI; // the eye indoors, as you come out
    expect(standOff([cabin], p, yaw, 0.2, 6)).toBeLessThan(1);
    // Straight out to the side its window is on...
    const off = openSide([cabin], p, yaw, 0.2, 6);
    expect(off).toBeCloseTo(Math.PI / 2); expect(openSide([cabin], p, yaw, 0.2, 6, 1)).toBeCloseTo(off);
    expect(standOff([cabin], p, yaw + off, 0.2, 6)).toBe(6);
    // ...and further round on the other, where its door stands ajar: straight out that way the eye would be behind the door.
    const past = openSide([cabin], p, yaw, 0.2, 6, -1);
    expect(past).toBeLessThan(-off - 0.2); expect(past).toBeGreaterThan(-2.4); expect(standOff([cabin], p, yaw + past, 0.2, 6)).toBe(6);
    expect(standOff([cabin], p, yaw - off, 0.2, 6, true), 'behind the door').toBeLessThan(1.5);
    // With the door shut there's nothing standing out there, and one side is as open as the other.
    expect(inside(cabin, [-0.79, 1, -0.2], 0), 'the middle of the leaf, ajar').toBe(true); expect(inside(shut, [-0.79, 1, -0.2], 0.06)).toBe(false);
    expect(openSide([shut], p, yaw, 0.2, 6, 1)).toBeCloseTo(off); expect(openSide([shut], p, yaw, 0.2, 6, -1)).toBeCloseTo(-off); expect(standOff([shut], p, yaw - off, 0.2, 6)).toBe(6);
  });

  it('settles for the best side when none is quite open', () => {
    // Shut in by six cabins, their doors outward: five hard by, and one that stands further off.
    const ring = [0, 1, 2, 3, 4, 5].map((i) => { const a = i * Math.PI / 3, r = i ? 2.6 : 8; return hullOf('cabin', 3, Math.sin(a) * r, 0, Math.cos(a) * r, Math.sin(a), Math.cos(a))!; }), p: V = [0, 1.5, 0];
    const far = Array.from({ length: 24 }, (_, i) => standOff(ring, p, i * Math.PI / 12, 0.2, 15)), most = Math.max(...far), least = Math.min(...far);
    expect(most).toBeLessThan(15); expect(most).toBeGreaterThan(least + 3);
    const from = far.indexOf(least) * Math.PI / 12, off = openSide(ring, p, from, 0.2, 15);
    expect(off).not.toBe(0); expect(standOff(ring, p, from + off, 0.2, 15)).toBeCloseTo(most);
    expect(openSide(ring, p, far.indexOf(most) * Math.PI / 12, 0.2, 15), 'nowhere better than the best').toBe(0);
    // One side asked for: the best that side has, if it's any better.
    for (const side of [1, -1]) { const o = openSide(ring, p, from, 0.2, 15, side); expect(Math.sign(o) === side || o === 0).toBe(true); }
  });

  it('lets the eye under a lean-to but not through its tarp', () => {
    const v = clearView([lean], [9, 1.5, 1], Math.PI, 0.2, 6); // you in front of its open side, the eye behind the tarp
    expect(v.pitch > 0.2 || v.dist < 6).toBe(true);
    expect(clearTo([lean], [9, 0.9, -0.6], [0, 0, 1], 6)).toBe(6); // sitting under it, looking out
    expect(clearTo([lean], [9, 0.9, -0.6], [0, 0.3, -0.95], 6)).toBeLessThan(1.5); // and back through it
    expect(clearView([lean], [9, 1.5, 1.2], 0, 0.2, 6)).toEqual({ pitch: 0.2, dist: 6, poor: false }); // the eye out in front of you both
  });

  it('walls a walker off, square at a cabin\'s corners and round at a snow heap', () => {
    // How far from the wall: less than nothing in among them, and then the ring's middle is straight across from the way out.
    const gap = (c: Hull, x: number, z: number, up = 0) => { const w = wallBy(c, x, z, up); return Math.hypot(w.x - x, w.z - z) - w.r; };
    const [half, near, far, round] = cabin.foot, mid = -(near + far) / 2;
    expect(gap(cabin, 0, 0), 'the doorstep is free').toBeGreaterThan(0.45);
    expect(gap(cabin, half + 1, mid)).toBeCloseTo(1); expect(gap(cabin, -half - 1, mid)).toBeCloseTo(1); expect(gap(cabin, 0, -far - 1)).toBeCloseTo(1);
    expect(gap(cabin, half + 0.5, -near + 0.5), 'out from a corner').toBeCloseTo(Math.hypot(0.5 + round, 0.5 + round) - round);
    expect(gap(cabin, 2.3, -1), 'where the old ring let you through the corner logs').toBeLessThan(0);
    expect(gap(cabin, half - 0.44, mid)).toBeCloseTo(-0.44); { const w = wallBy(cabin, half - 0.44, mid); expect(w.x).toBeLessThan(half - 0.44); expect(w.z).toBeCloseTo(mid); } // out by the east wall
    expect(gap(cabin, 0, -near - 0.34)).toBeCloseTo(-0.34); { const w = wallBy(cabin, 0, -near - 0.34); expect(w.x).toBeCloseTo(0); expect(w.z).toBeLessThan(-near - 0.34); } // out by the door
    // The wall stands where the eye meets it (all but the ends of its logs, which you may brush).
    for (let i = 0; i < 40; i++) { const x = -4 + (i % 8) * 1.1, z = 1 - Math.floor(i / 8) * 1.8; if (inside(cabin, [x, 0.9, z], 0)) expect(gap(cabin, x, z), `${x}, ${z}`).toBeLessThan(0.2); }
    // And a walker hard against it (0.27 for their own width, and the little way off at which their steps turn aside) is clear of it all: head, and both sides.
    // (All but the door standing ajar, which is no wall: you brush past it, as you always did. Shut, it's out of the way.)
    for (const c of [cabin, shut]) for (let i = 0; i < 80; i++) { const a = i * 0.0785, x = Math.sin(a) * 6, z = mid + Math.cos(a) * 6, w = wallBy(c, x, z), l = Math.hypot(w.x - x, w.z - z), k = (w.r + 0.4) / l, at: V = [w.x + (x - w.x) * k, 1.5, w.z + (z - w.z) * k];
      if (c === cabin && at[0] > -1.5 && at[0] < -0.2 && at[2] > -0.9 && at[2] < 0.5) continue;
      for (const [ox, oz] of [[0, 0], [0.14, 0], [-0.14, 0], [0, 0.14], [0, -0.14]]) for (const h of [1.5, 0.8]) expect(inside(c, [at[0] + ox, h, at[2] + oz], 0.06), `at ${at[0].toFixed(2)}, ${at[2].toFixed(2)}`).toBe(false); }
    // Up the hill from a cabin its eaves are at your waist: no walking under them there. (None yet on one that's still going up.)
    const eaves = cabin.eaves!;
    expect(wallBy(cabin, half + 2, mid, 1).x).toBeCloseTo(eaves[0] - eaves[3]); expect(wallBy(cabin, half + 2, mid, 2.6).x).toBeCloseTo(half - round);
    expect(wallBy(cabin, half + 2, mid, 0.12).x).toBeGreaterThan(half - round + 0.05); expect(wallBy(cabin, half + 2, mid, 0.12).x).toBeLessThan(eaves[0] - eaves[3] - 0.05);
    // That keeps their shoulders clear of the roof's edge, all round it.
    for (let i = 0; i < 80; i++) { const a = i * 0.0785, x = Math.sin(a) * 7, z = mid + Math.cos(a) * 7, w = wallBy(cabin, x, z, 1), l = Math.hypot(w.x - x, w.z - z), k = w.r / l, at: V = [w.x + (x - w.x) * k, 0, w.z + (z - w.z) * k];
      for (const [ox, oz] of [[0, 0], [0.14, 0], [-0.14, 0], [0, 0.14], [0, -0.14]]) for (const h of [1.92, 2.1]) expect(inside(cabin, [at[0] + ox, h, at[2] + oz], 0), `under the roof at ${at[0].toFixed(2)}, ${at[2].toFixed(2)}`).toBe(false); }
    expect(wallBy(hullOf('cabin', 2, 0, 0, 0, 0, -1)!, half + 1, mid, 1).x).toBeCloseTo(half - round);
    for (let i = 0; i < 60; i++) { const x = -4 + (i % 10) * 0.9, z = 1 - Math.floor(i / 10) * 1.5; if ([1.0, 1.9, 2.2].some((h) => inside(cabin, [x, h, z], 0))) expect(gap(cabin, x, z, 1), `under the eaves at ${x}, ${z}`).toBeLessThan(0.1); }
    const heap = hullOf('quinzhee', 3, 0, 0, 0, 0, -1)!, out = (a: number) => { let r = 0; while (gap(heap, Math.sin(a) * r, -2.5 + Math.cos(a) * r) < 0) r += 0.02; return r; };
    for (let i = 0; i < 12; i++) { expect(out(i * 0.52), `round the heap at ${i}`).toBeGreaterThan(1.8); expect(out(i * 0.52)).toBeLessThan(2.15); }
    // Turned any way on the ground, it's the same wall.
    const turned = hullOf('cabin', 3, 10, 0, 20, Math.SQRT1_2, Math.SQRT1_2)!;
    expect(gap(turned, 10 - Math.SQRT1_2 * mid - Math.SQRT1_2 * (half + 1), 20 - Math.SQRT1_2 * mid + Math.SQRT1_2 * (half + 1))).toBeCloseTo(1);
  });

  it('keeps clear of the other shelters too', () => {
    for (const type of ['aframe', 'debris', 'quinzhee']) {
      const c = hullOf(type, 3, 0, 0, 0, 0, -1)!, B = BODY[type], mid = -(B.near + B.far) / 2, p: V = [-(B.half + 1.2), 1.5, mid]; // beside it, the eye on its far side
      expect(inside(c, [0, 0.5, mid], 0), `${type}: its middle`).toBe(true); expect(inside(c, p, 0.32), type).toBe(false);
      const v = clearView([c], p, -Math.PI / 2, 0.2, 6), eye = eyeAt(p, -Math.PI / 2, v.pitch, v.dist);
      expect(v.pitch > 0.2 || v.dist < 6, type).toBe(true); expect(inside(c, eye, 0.25), type).toBe(false);
      expect(clearView([c], p, Math.PI / 2, 0.2, 6), `${type}: from the other side`).toEqual({ pitch: 0.2, dist: 6, poor: false });
    }
  });
});

/** The groove a load of meat leaves in the snow on its way home from a kill (#255). Looks only. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, newGame } from '../../src/sim/game';
import { Tile } from '../../src/sim/world';
import type { Structure } from '../../src/sim/state';
import { DRAG, Drag } from '../src/drag';
import { S } from '../src/kit';
import { Tracks } from '../src/tracks';
import { PRINTS, PRINT_WIDE } from '../src/paint';
import * as THREE from 'three';
import { Marks } from '../src/fx';
import type { Textures } from '../src/paint';

const DAY = 1440;
/** Open snow all over, a fire for a camp at (40, 40), and you by a kill `far` tiles east of it. */
const out = (far = 20, day = 60, run = '') => {
  const g = new Game(newGame('drag', 0, [])), s = g.s; s.minute = (day - 1) * DAY + 600; g.world.tiles.fill(Tile.Meadow);
  s.structures = [{ id: 1, type: 'campfire', x: 40, y: 40, progress: 9999, built: true, fuel: 0, lastCheck: 0 } as Structure];
  s.x = 40.5 + far; s.y = 40.5;
  return { g, s, drag: new Drag(g, run) };
};
/** Walks you to (x, y), a hand's breadth at a time. */
const walk = ({ g, drag }: { g: Game; drag: Drag }, x: number, y: number) => { const s = g.s; for (;;) { const dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy); if (d < 1e-6) return; const k = Math.min(1, 0.06 / d); s.x += dx * k; s.y += dy * k; drag.step(); } };

describe('the trail a load of meat leaves (#255)', () => {
  let kept: Map<string, string>;
  beforeEach(() => { kept = new Map(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }); });

  it('runs from the kill along the way you walk, end to end with no gap, and stops at camp', () => {
    const o = out(), { s, drag } = o; walk(o, 58, 40.5); expect(drag.list.length, 'nothing without a load').toBe(0);
    s.x = 60.5; drag.start('deer', 61, 40); walk(o, 50, 46); walk(o, 40.5, 40.5);
    expect(drag.on).toBe(false); const l = drag.list; expect(l.length).toBeGreaterThan(20);
    expect(Math.hypot(l[0].x - 61.5, l[0].y - 40.5) * S, 'it starts where the kill lies').toBeLessThan(DRAG.deer);
    for (let i = 1; i < l.length; i++) expect(Math.hypot(l[i].x - l[i - 1].x, l[i].y - l[i - 1].y) * S, `piece ${i}`).toBeCloseTo(DRAG.deer / 2, 1);
    const end = l.at(-1)!; expect(Math.hypot(end.x - 40.5, end.y - 40.5), 'to within a few steps of the fire').toBeLessThan(3);
    // Every piece lies along the line you walked, and points down it.
    const way = [[61.5, 40.5], [60.5, 40.5], [50, 46], [40.5, 40.5]], leg = (p: { x: number; y: number }, i: number) => { const [ax, ay] = way[i], [bx, by] = way[i + 1], dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy))); return { off: Math.hypot(p.x - ax - dx * k, p.y - ay - dy * k), ang: Math.atan2(dy, dx) }; };
    for (const p of l) { const legs = [0, 1, 2].map((i) => leg(p, i)).sort((m, n) => m.off - n.off); expect(legs[0].off, `${p.x},${p.y}`).toBeLessThan(0.05); if (legs[1].off > 1.5) expect(Math.cos(p.ang - legs[0].ang), `${p.x},${p.y}`).toBeGreaterThan(0.99); }
    walk(o, 48, 40.5); expect(drag.list.length, 'the load is down').toBe(l.length);
  });

  it("a moose's is broader than a deer's; on a crust it's marked fainter", () => {
    const one = out(), two = out(); one.drag.start('deer', 60, 40); two.drag.start('moose', 60, 40); walk(one, 52, 40.5); walk(two, 52, 40.5);
    expect(one.drag.list.every((p) => !p.big)).toBe(true); expect(two.drag.list.every((p) => p.big)).toBe(true); expect(DRAG.moose).toBeGreaterThan(DRAG.deer);
    const crusted = out(); crusted.g.crust = () => true; crusted.drag.start('deer', 60, 40); walk(crusted, 52, 40.5); expect(crusted.drag.list.length).toBeGreaterThan(5); expect(crusted.drag.list.every((p) => p.crust)).toBe(true);
  });

  it('only on snow: none on bare ground, and none over open water', () => {
    const wet = out(20, 16), lake = wet.g.world; for (let y = 36; y < 46; y++) for (let x = 48; x < 53; x++) lake.tiles[y * lake.w + x] = Tile.Water;
    wet.drag.start('deer', 60, 40); walk(wet, 43, 40.5); expect(wet.drag.list.some((p) => p.x > 53)).toBe(true); expect(wet.drag.list.some((p) => p.x < 48)).toBe(true); expect(wet.drag.list.some((p) => p.x > 48 && p.x < 53)).toBe(false);
    const bare = out(20, 5); bare.drag.start('deer', 60, 40); walk(bare, 45, 40.5); expect(bare.drag.list.length).toBe(0);
  });

  it('leaves no groove when the load comes home on a toboggan: that has a track of its own', () => {
    const o = out(), { s, drag } = o; s.inv.toboggan = 1; drag.start('moose', 61, 40); walk(o, 50, 40.5); expect(drag.on).toBe(false); expect(drag.list.length).toBe(0);
  });

  it('sets off once you have packed a load, and after nothing else you do there', () => {
    const o = out(), { g, s, drag } = o; s.carcass = { x: 60, y: 40, kcal: 20000, kind: 'moose' };
    const job = (haul: boolean) => { const a = g.actionsHere().find((q) => (q.id === 'haul') === haul && !q.disabled)!; expect(a).toBeTruthy(); const was = drag.before(); a.run(); drag.after(a.id, was); };
    job(false); expect(drag.on).toBe(false); job(true); expect(s.carcass!.kcal).toBeLessThan(20000); expect(drag.on).toBe(true); walk(o, 55, 40.5); expect(drag.list.length).toBeGreaterThan(5); expect(drag.list[0].big).toBe(true);
    // The last of it, that leaves nothing lying there.
    drag.list = []; s.inv = {}; s.x = 60.5; s.carcass = { x: 60, y: 40, kcal: 900, kind: 'deer' }; job(true); expect(s.carcass).toBeNull(); walk(o, 55, 40.5); expect(drag.list.length).toBeGreaterThan(5); expect(drag.list[0].big).toBe(false);
    // A kill lies where it fell till you dress it (#295), and the first load goes home with you then.
    const k = out(), was = k.drag.before(); k.s.carcass = { x: 60, y: 40, kcal: 50000, kind: 'moose' }; k.drag.after('hunt', was); expect(k.drag.on).toBe(false); const whole = k.drag.before(); k.s.carcass!.kcal -= 8000; k.drag.after('dress', whole); expect(k.drag.on).toBe(true);
    const n = k.drag.before(); k.s.carcass!.kcal *= 0.8; k.drag.after('sleep', n); const l = out(); l.s.carcass = { x: 60, y: 40, kcal: 50000, kind: 'moose' }; const m = l.drag.before(); l.s.carcass.kcal *= 0.8; l.drag.after('sleep', m); expect(l.drag.on, 'only scavengers').toBe(false);
  });

  it("doesn't follow you about: it's put down once you turn away near camp, after a fair way out of yours, or if you've been at something else for hours", () => {
    const past = out(); past.drag.start('deer', 60, 40); walk(past, 42.6, 41.5); walk(past, 47, 45); expect(past.drag.on, 'turned away near camp').toBe(false);
    const lost = out(); lost.drag.start('deer', 60, 40); walk(lost, 140, 40.5); expect(lost.drag.on, 'gone the other way').toBe(false); expect(lost.drag.list.length * DRAG.deer / 2 / S).toBeLessThan(60);
    const slept = out(); slept.drag.start('deer', 60, 40); walk(slept, 55, 40.5); const n = slept.drag.list.length; slept.s.minute += 500; walk(slept, 50, 40.5); expect(slept.drag.on, 'hours later').toBe(false); expect(slept.drag.list.length).toBe(n);
    // A jump (into a hunt and back, or out of a shelter) isn't a walk.
    const hop = out(); hop.drag.start('deer', 60, 40); walk(hop, 55, 40.5); hop.s.x = 50; hop.drag.step(); walk(hop, 45, 40.5); for (const p of hop.drag.list) expect(p.x < 50.2 || p.x > 54.5, `${p.x}`).toBe(true);
  });

  it('another load down the same way keeps it one groove, not one on top of another', () => {
    const o = out(); o.drag.start('deer', 60, 40); walk(o, 40.5, 40.5); const n = o.drag.list.length;
    for (let i = 0; i < 3; i++) { o.s.x = 60.5; o.s.minute += 90; o.drag.start('deer', 60, 40); walk(o, 40.5, 40.5); }
    expect(o.drag.list.length).toBeLessThan(n * 1.15);
  });

  it('is kept on this device for the run, load and all, and belongs to that run alone', () => {
    const o = out(20, 60, 'r1'); o.drag.start('moose', 60, 40); walk(o, 50, 40.5); o.drag.save(); const n = o.drag.list.length;
    const back = new Drag(o.g, 'r1'); expect(back.list.length).toBe(n); expect(back.on).toBe(true); expect(back.list[3].big).toBe(true); expect(back.list[3].x).toBeCloseTo(o.drag.list[3].x, 1);
    walk({ g: o.g, drag: back }, 45, 40.5); expect(back.list.length).toBeGreaterThan(n);
    expect(new Drag(o.g, 'r2').list.length).toBe(0); kept.set('3d.drag.r3', '{"spoilt'); expect(new Drag(o.g, 'r3').list.length).toBe(0);
    o.s.minute = 10; expect(new Drag(o.g, 'r1').list.length, 'a run begun again').toBe(0);
  });

  it('leaves nothing on the device once the load is down and the snow has filled it all (#259)', () => {
    const o = out(20, 60, 'r4'); o.drag.start('deer', 60, 40); walk(o, 50, 40.5); o.drag.save(); expect(kept.has('3d.drag.r4')).toBe(true);
    walk(o, 40.5, 40.5); expect(o.drag.on).toBe(false); o.drag.keep(() => false); o.drag.save(); expect(kept.has('3d.drag.r4')).toBe(false);
    const back = new Drag(o.g, 'r4'); expect(back.on).toBe(false); expect(back.list.length).toBe(0);
  });

  it("is drawn with your own prints still showing, and fades with them: gone after a while, sooner in fresh snow", () => {
    const g = out(20, 40).g; g.crust = () => false; const s = g.s, drawn: { kind: string; dark: number; len: number }[] = [], marks = { clear() { drawn.length = 0; }, add(kind: string, _x: number, _y: number, _a: number, len: number, dark: number) { drawn.push({ kind, dark, len }); }, done() {} } as unknown as Marks;
    const t = new Tracks(g, marks, '', () => false); t.drag.start('deer', 60, 40);
    for (let i = 0; i < 160; i++) { s.x -= 0.06; if (i % 6 === 0) t.add(s.x, s.y, Math.PI, false); t.update(0.2); }
    const own = drawn.filter((d) => d.kind === 'boot').length, drag = () => drawn.filter((d) => d.kind === 'drag'); expect(own).toBeGreaterThan(20); expect(drag().length).toBeGreaterThan(8); expect(drag()[0].len).toBe(DRAG.deer);
    let last = drag()[0].dark; const fresh = last; for (let h = 0; h < 24 * 8; h++) { s.minute += 60; t.update(0.2); const d = drag()[0]?.dark ?? 0; expect(d).toBeLessThanOrEqual(last + 1e-9); last = d; }
    expect(fresh).toBeGreaterThan(0.4); expect(last, 'eight days on').toBe(0);
  });

  it('bends with the ground, so no piece of it dips under a rise or floats over a hollow', () => {
    const high = (x: number, y: number) => 0.5 * Math.sin(x * 0.9) * Math.cos(y * 0.7) + 0.1 * x, m = new Marks({ prints: { lie: null, hide: null } } as unknown as Textures, high, 50), at: [number, number, number][] = [];
    for (let i = 0; i < 30; i++) { const a = i * 0.7, p: [number, number, number] = [50 + i * 0.37, 40 + i * 0.21, a]; at.push(p); m.add('drag', ...p, DRAG.moose, 1, true, i % 2 === 1); } m.add('boot', 51, 41, 0, 0.3, 1, true); m.done();
    const mesh = m.group.children[0] as THREE.InstancedMesh, pos = mesh.geometry.getAttribute('position'), lift = mesh.geometry.getAttribute('lift'), M = new THREE.Matrix4(), v = new THREE.Vector3();
    /** How far above the ground the middle of a piece's edge is, at its tip, half way and at its heel, by the sum in the shader. */
    const over = (i: number) => [-0.5, 0, 0.5].map((z) => { const n: THREE.Vector3[] = []; for (let k = 0; k < pos.count; k++) if (Math.abs(pos.getZ(k) - z) < 1e-6) { mesh.getMatrixAt(i, M); v.set(0, 2 * (Math.max(-z, 0) * lift.getX(i) + Math.max(z, 0) * lift.getY(i)), z).applyMatrix4(M); n.push(v.clone()); } expect(n.length, `a row of corners at ${z}`).toBe(2); v.addVectors(n[0], n[1]).multiplyScalar(0.5); return v.y - high(v.x / S, v.z / S); });
    for (let i = 0; i < 30; i++) for (const d of over(i)) { expect(d, `${at[i]}`).toBeGreaterThan(0.005); expect(d, `${at[i]}`).toBeLessThan(0.06); }
    expect([lift.getX(30), lift.getY(30)], "a boot's print is small enough to lie flat").toEqual([0, 0]); m.dispose();
  });

  it('its picture lies in the prints\' own, clear of the others, and pieces laid half over each other add up to one even groove', () => {
    const [x, y, w, h] = PRINTS.drag.at; expect(x + w).toBeLessThanOrEqual(PRINT_WIDE); expect(y + h).toBeLessThanOrEqual(PRINT_WIDE);
    for (const [k, { at: [a, b, c, d] }] of Object.entries(PRINTS)) if (k !== 'drag') expect(a + c <= x || x + w <= a || b + d <= y || y + h <= b, k).toBe(true);
  });
});

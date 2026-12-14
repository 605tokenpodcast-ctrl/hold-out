import { describe, it, expect } from 'vitest';
import { VIEW_K, UP, lift, stand, toScreen, toWorld, dragToWorld, fallScaleY, rowsCovered, roomY } from '../src/game/view';
import { FOOT, frontDepth, backDepth, inFoot, treeDepth, type Wide } from '../src/game/depth';

/** Issues #85/#86: one projection for the tilted view. */
describe('#86 the tilted view: one projection', () => {
  it('a map point goes to the screen and back to where it was', () => {
    let seed = 7;
    const r = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
    for (let i = 0; i < 200; i++) {
      const cam = { scrollX: r() * 2000, scrollY: r() * 2000, zoom: 1 + r() * 5 };
      const p = { x: r() * 160, y: r() * 160 };
      const back = toWorld(toScreen(p.x, p.y, 0, cam).x, toScreen(p.x, p.y, 0, cam).y, cam);
      expect(back.x).toBeCloseTo(p.x, 6);
      expect(back.y).toBeCloseTo(p.y, 6);
    }
  });

  it('the ground is foreshortened, heights are not', () => {
    const cam = { scrollX: 0, scrollY: 0, zoom: 2 };
    const a = toScreen(10, 10, 0, cam), down = toScreen(10, 11, 0, cam), right = toScreen(11, 10, 0, cam);
    expect(right.x - a.x).toBeCloseTo(32);
    expect(down.y - a.y).toBeCloseTo(32 * VIEW_K);
    // 10 px up is 10 px up on the screen (times zoom), whatever the tilt.
    expect(a.y - toScreen(10, 10, 10, cam).y).toBeCloseTo(20);
    // What stands up is counter-scaled so the camera's squash leaves it at full height.
    let sx = 0, sy = 0;
    stand({ setScale(x: number, y?: number) { sx = x; sy = y ?? x; return this; } }, 0.25);
    expect(sx).toBe(0.25);
    expect(sy * VIEW_K).toBeCloseTo(0.25);
    expect(lift(10) * VIEW_K).toBeCloseTo(10);
    expect(UP).toBeCloseTo(1 / VIEW_K);
  });

  it('dragging toward a point on the screen walks you toward it on the ground', () => {
    for (const [dx, dy] of [[1, -1], [1, 0], [0, -1], [-1, 1], [0.3, -0.9], [-2, -0.5]]) {
      const w = dragToWorld(dx, dy);
      expect(Math.hypot(w.x, w.y)).toBeCloseTo(1);
      // Where that walk shows on the screen: along the drag.
      const sx = w.x, sy = w.y * VIEW_K;
      const cross = sx * dy - sy * dx, dot = sx * dx + sy * dy;
      expect(Math.abs(cross)).toBeLessThan(1e-9);
      expect(dot).toBeGreaterThan(0);
    }
    // 45 degrees up-right on a phone means a little more north than east on the map.
    const w = dragToWorld(1, -1);
    expect(-w.y).toBeGreaterThan(w.x);
    expect(dragToWorld(0, 0)).toEqual({ x: 0, y: 0 });
  });

  it('a falling tree keeps its length: full height standing, true length lying east or west', () => {
    expect(fallScaleY(0)).toBeCloseTo(UP);
    expect(fallScaleY(Math.PI / 2)).toBeCloseTo(1);
    let last = Infinity;
    for (let a = 0; a <= Math.PI / 2; a += 0.1) { const s = fallScaleY(a); expect(s).toBeLessThanOrEqual(last + 1e-9); last = s; }
  });

  it('the tallest spruce can reach four rows up over you', () => {
    // 40 art px at the biggest jitter (1.12) is under 46 px.
    expect(40 * 1.12).toBeLessThanOrEqual(46);
    expect(rowsCovered(46)).toBe(4);
    expect(rowsCovered(16 * VIEW_K)).toBe(1);
  });

  it('a room: its wall stands at full height, its floor is left to the camera, with no seam', () => {
    const wall = 34;
    expect(roomY(0, wall)).toBe(0);
    expect(roomY(wall - 1e-9, wall)).toBeCloseTo(roomY(wall, wall), 6);
    expect(roomY(wall, wall) * VIEW_K).toBeCloseTo(wall); // the wall band on screen as painted
    expect(roomY(150, wall) - roomY(wall, wall)).toBeCloseTo(150 - wall); // the floor foreshortened by the camera
    let last = -1;
    for (let y = 0; y <= 150; y += 0.5) { const v = roomY(y, wall); expect(v).toBeGreaterThan(last); last = v; }
  });
});

/** Issue #88: wide things sort by their front edge, and trees in their footprint go behind them. */
describe('#88 depth sorting in a camp', () => {
  const TS = 16;
  // A cabin on tile (10, 10): its front edge is the bottom of that tile.
  const cabin: Wide = { type: 'cabin', cx: 10 * TS + 8, front: 11 * TS };
  const lean: Wide = { type: 'leanto', cx: 14 * TS + 8, front: 11 * TS };
  const carcass: Wide = { type: 'carcass', cx: 7 * TS + 8, front: 13 * TS };
  const wides = [cabin, lean, carcass];
  const youAt = (ty: number) => ty * TS + 6; // as WorldScene: your depth

  it('builds a camp and draws it in the right order', () => {
    const f = FOOT.cabin!;
    const corner = (sx: number, sy: number) => ({ x: cabin.cx + sx * (f.half - 2), foot: sy < 0 ? cabin.front - f.back + 3 : cabin.front + 1 });
    const trees = {
      backLeft: corner(-1, -1), backRight: corner(1, -1), frontLeft: corner(-1, 1), frontRight: corner(1, 1),
      outside: { x: cabin.cx + f.half + 6, foot: cabin.front - 6 },
      inFront: { x: cabin.cx, foot: cabin.front + 12 },
    };
    const d: Record<string, number> = {};
    for (const [k, t] of Object.entries(trees)) d[`tree ${k}`] = treeDepth(t.x, t.foot, wides);
    d.cabin = frontDepth('cabin', cabin.front);
    d['you, north of the cabin'] = youAt(9.2);
    d['you, south of the cabin'] = youAt(11.3);
    d['fire'] = frontDepth('campfire', 12 * TS);
    d['carcass'] = frontDepth('carcass', carcass.front);
    d['net'] = frontDepth('gillnet', 12 * TS);
    const order = Object.entries(d).sort((a, b) => a[1] - b[1]).map(([k]) => k);
    const before = (a: string, b: string) => expect(order.indexOf(a), `${a} before ${b}: ${order.join(' < ')}`).toBeLessThan(order.indexOf(b));
    // Every tree whose base is inside the footprint (all four corners) is behind the cabin.
    for (const k of ['backLeft', 'backRight', 'frontLeft', 'frontRight']) before(`tree ${k}`, 'cabin');
    // A tree beside it keeps its own foot; one in front is in front.
    expect(d['tree outside']).toBe(trees.outside.foot);
    before('cabin', 'tree inFront');
    // You: behind the roof when north of it, in front of the wall when south of it.
    before('you, north of the cabin', 'cabin');
    before('cabin', 'you, south of the cabin');
    // The fire in front of the cabin, the net under things by the water, the carcass by its front.
    before('cabin', 'fire');
    before('net', 'fire');
    before('fire', 'carcass');
  });

  it('a tree level with the front wall does not flicker in front of it', () => {
    for (const jy of [-1.2, -0.6, 0, 0.6, 1.2, 1.9]) {
      const foot = cabin.front + jy;
      expect(treeDepth(cabin.cx + 12, foot, wides)).toBeLessThan(frontDepth('cabin', cabin.front));
    }
    expect(treeDepth(cabin.cx + 12, cabin.front + 4, wides)).toBe(cabin.front + 4);
  });

  it('only wide things have a footprint; the rest sort by their foot', () => {
    expect(inFoot('campfire', 100, 100, 100, 98)).toBe(false);
    expect(inFoot('snare', 100, 100, 100, 98)).toBe(false);
    expect(backDepth('cabin', 176)).toBe(176 - FOOT.cabin!.back);
    expect(frontDepth('snare', 176)).toBe(176);
  });
});

import { describe, it, expect } from 'vitest';
import { VIEW_K, UP, lift, stand, dragToWorld, fallScaleY, rowsCovered, roomY, roomZoom } from '../src/game/view';
import { FOOT, drawOrder, frontDepth, backDepth, inFoot, treeDepth, type Wide } from '../src/game/depth';

/** Issues #85/#86: one projection for the tilted view. */
describe('#86 the tilted view: one projection', () => {
  it('heights are not foreshortened with the ground', () => {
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

  it('a room fits between the HUD\'s corners, and on a phone held sideways never shrinks to a speck or flips over', () => {
    const cabin = { w: 200, tall: 134 }, was = (W: number, H: number, dpr: number) => Math.min(W * 0.96 / cabin.w, (H - 300 * dpr) / (cabin.tall * VIEW_K), 6 * dpr);
    for (const [w, h] of [[390, 844], [320, 568], [844, 390], [1024, 600], [1280, 720], [1920, 1080]]) for (const dpr of [1, 2]) expect(roomZoom(w * dpr, h * dpr, dpr, cabin, 300)).toBe(was(w * dpr, h * dpr, dpr));
    for (const [w, h] of [[740, 290], [667, 331], [568, 232]]) expect(roomZoom(w, h, 1, cabin, 300) * cabin.tall * VIEW_K).toBeCloseTo(90);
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

  it('trees level with each other are drawn in map order, in whatever order they came into view', () => {
    // As the map lists them (numbered below 0), then what's made after them (all 0), at five depths.
    const trees = Array.from({ length: 40 }, (_, i) => ({ id: `tree ${i}`, depth: 100 + (i * 7) % 5, state: i - 40 }));
    const later = Array.from({ length: 10 }, (_, i) => ({ id: `other ${i}`, depth: 100 + (i * 3) % 5, state: 0 }));
    // Everything on the display list for good, in the order it was made: how it was drawn when the list held every tree.
    const want = [...trees, ...later].sort((a, b) => a.depth - b.depth).map((x) => x.id);
    for (const turn of [1, 3, 11, 17, 39]) {
      const joined = [...later, ...trees.map((_, i) => trees[(i * turn) % 40])];
      expect(joined.sort(drawOrder).map((x) => x.id)).toEqual(want);
    }
  });

  it('only wide things have a footprint; the rest sort by their foot', () => {
    expect(inFoot('campfire', 100, 100, 100, 98)).toBe(false);
    expect(inFoot('snare', 100, 100, 100, 98)).toBe(false);
    expect(backDepth('cabin', 176)).toBe(176 - FOOT.cabin!.back);
    expect(frontDepth('snare', 176)).toBe(176);
  });
});

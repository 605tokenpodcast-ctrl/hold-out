/** Split firewood and the block it's split on (wood.bin, woodpile.json, firewood.ts), and the rest of what's held in the hand (handtools.bin): plain at first, then as built in Blender. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { begin, tool, type Put } from '../src/acts';
import { Camp } from '../src/camp';
import { PIECES, STEEP, blockSpot, gentle, onSlope, piece, shorter, stacked } from '../src/firewood';
import { cut, cutReady, held, heldReady, loadGear, loadRaised, type Cut, type Held } from '../src/gear';
import { S, TIMBER } from '../src/kit';
import type { Land } from '../src/land';
import { loadModel } from '../src/models';
import type { Textures } from '../src/paint';
import { Person, type PersonState } from '../src/people';
import { loadActs } from '../src/acts/late';
import type { Plants } from '../src/plants';

type Slope = (x: number, y: number) => number;
/** Somebody standing with a tool in hand, and nothing else to do. */
const holding = (kind: string, props: Put[] = []) => begin('holding', { into: 0, beat: 9e9, out: 0, pose(h, _, x) { tool(h, x, kind, [0.1, 1, -0.4], [0, 0.2, -1], [0, -1, 0], [NaN, 0]); x.props.push(...props); } }, 0);
const FLAT: Slope = () => 0, box = (...g: THREE.BufferGeometry[]) => g.reduce((b, q) => b.union(new THREE.Box3().setFromBufferAttribute(q.attributes.position as THREE.BufferAttribute)), new THREE.Box3());
/** A lean-to with wood and sticks by it: the parts of the camp by name, and the timber's corners in them, in the world's own metres. */
const camp = (inv: Record<string, number>, { slope = FLAT, day = 6, kit = ['axe'] }: { slope?: Slope; day?: number; kit?: string[] } = {}) => {
  const g = new Game(newGame('wood', 0, [])); g.s.inv = { ...inv }; g.s.kit = kit; g.s.minute = (day - 1) * 1440 + 720;
  // Out on open ground, whatever this map has round its start.
  const near: [number, number, number][] = []; for (let y = 8; y < g.world.h - 8; y++) for (let x = 8; x < g.world.w - 8; x++) { let ok = true; for (let j = -3; j <= 3 && ok; j++) for (let i = -3; i <= 3 && ok; i++) ok = [2, 3].includes(g.tileAt(x + i, y + j)) && !g.objIndex.get(g.idx(x + i, y + j))?.length; if (ok) near.push([Math.hypot(x - g.s.x, y - g.s.y), x, y]); }
  const [, x, y] = near.sort((a, b) => a[0] - b[0])[0]; g.s.x = x + 0.5; g.s.y = y + 2.5;
  g.s.structures = [{ id: 900, type: 'leanto', x, y, progress: 9999, built: true, fuel: 0, lastCheck: 0 } as Structure];
  const c = new Camp(g, { relief: { at: slope }, floor: slope } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures); c.refresh(true); c.group.updateMatrixWorld(true);
  const part = (name: string) => (c as unknown as { parts: Map<string, { o: THREE.Object3D }> }).parts.get(name)?.o;
  const at = (name: string) => { const out: THREE.Vector3[] = []; part(name)?.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh && m.material === c.mats.bark.mat) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) out.push(m.localToWorld(new THREE.Vector3().fromBufferAttribute(p, i))); } }); return out; };
  return { g, c, part, at };
};
const corners = (n: number) => stacked(n).reduce((t, g) => t + g.attributes.position.count, 0);
beforeAll(() => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

describe('on a slow connection', () => {
  it('the wood is round logs and the tools plain until the models are in, and then as they are, once', async () => {
    await loadGear(); await loadModel('tools'); expect(cutReady()).toBe(false); expect(heldReady()).toBe(false);
    const { c, at, part } = camp({ log: 14, stick: 8 }), plain = at('wood').length; expect(plain).toBeGreaterThan(200); expect(part('block')).toBeUndefined();
    const you = new Person('you'), cast: PersonState = { stride: null, speed: 0, act: { doing: holding('rod'), ms: 500 } }, seen = () => you.root.children.filter((o) => o.visible && o.type === 'Group');
    for (let i = 0; i < 24; i++) you.update(1 / 30, i * 33, cast); const [old] = seen(), count = you.root.children.length, was = old.position.clone();
    await loadRaised(); expect(cutReady()).toBe(true); expect(heldReady()).toBe(true);
    expect(c.refresh()).toBe(true); expect(c.refresh(), 'and only once').toBe(false); expect(at('wood').length).not.toBe(plain); expect(part('block')).toBeDefined(); c.dispose();
    you.update(1 / 30, 825, cast); const [now] = seen(); expect(seen()).toHaveLength(1); expect(now).not.toBe(old); expect(old.parent).toBeNull(); expect(now.position.distanceTo(was)).toBeLessThan(0.05); expect(you.root.children.length).toBe(count);
    you.update(1 / 30, 858, cast); expect(seen()[0]).toBe(now); you.dispose();
  });
});

describe('the woodpile', () => {
  beforeAll(async () => { await loadGear(); await loadRaised(); });

  it('stands on the ground at any size, each piece on what is there already', () => {
    for (let n = 1; n <= PIECES; n++) {
      const all = stacked(n); expect(all).toHaveLength(n); expect(box(...all).min.y, `${n}`).toBeGreaterThan(-0.03); expect(box(...all).min.y).toBeLessThan(0.02);
      const last = box(all[n - 1]); if (last.min.y > 0.03) expect(all.slice(0, -1).some((g) => { const b = box(g); return b.max.y > last.min.y - 0.02 && b.max.x > last.min.x && b.min.x < last.max.x; }), `piece ${n} hangs in the air`).toBe(true);
    }
    const [a, b, c] = [6, 11, 18].map((n) => box(...stacked(n)).max.y); expect(a).toBeLessThan(b); expect(b).toBeLessThan(c); expect(c).toBeLessThan(1);
  });

  it('snow falls only on what has no wood over it', () => {
    const up = (n: number) => stacked(n).map((g) => { const N = g.attributes.normal; let k = 0; for (let i = 0; i < N.count; i++) if (N.getY(i) > 0.3) k++; return k; });
    const alone = up(1)[0], full = up(PIECES); expect(alone).toBeGreaterThan(0); expect(full.at(-1)!, 'the last one laid').toBeGreaterThan(0);
    expect(full[0] + full[1] + full[2], 'the bottom ones lie under others').toBeLessThan((up(3).reduce((q, v) => q + v)) * 0.5);
  });

  it('what was felled last lies on top, darker in the bark or white with birch, and pale where it was cut', () => {
    const tone = (g: THREE.BufferGeometry, from: number, to: number) => { const u = g.attributes.uv, c = g.attributes.color, s = [0, 0, 0]; let n = 0; for (let i = 0; i < u.count; i++) if (u.getX(i) >= from && u.getX(i) <= to) { n++; for (let k = 0; k < 3; k++) s[k] += c.getComponent(i, k); } return n ? (s[0] + s[1] + s[2]) / n / 3 : NaN; };
    const bark = (g: THREE.BufferGeometry) => tone(g, 0, TIMBER.bark[1]), wood = (g: THREE.BufferGeometry) => tone(g, TIMBER.wood[0], TIMBER.wood[1]), end = (g: THREE.BufferGeometry) => tone(g, TIMBER.endU - TIMBER.endR * 0.26, 1);
    for (const k of ['round1', 'half1', 'quarter1'] as const) {
      const dry = piece(k), spruce = piece(k, 'spruce'), birch = piece(k, 'birch');
      expect(bark(spruce), k).toBeLessThan(bark(dry)); expect(bark(birch), k).toBeGreaterThan(bark(dry)); for (const g of [spruce, birch]) { expect(end(g), k).toBeGreaterThan(end(dry)); if (k !== 'round1') expect(wood(g), k).toBeGreaterThan(wood(dry)); }
      for (const g of [dry, spruce, birch]) for (const v of g.attributes.color.array) if (!(v >= 0 && v <= 1)) throw new Error(`${k} ${v}`);
    }
    const old = stacked(11), some = stacked(11, 4, 1), same = (i: number) => old[i].attributes.color.array.every((v, k) => v === some[i].attributes.color.array[k]);
    expect(Array.from({ length: 11 }, (_, i) => same(i))).toEqual([...Array(7).fill(true), ...Array(4).fill(false)]);
  });

  it('leans with the ground it is on, block, chips and all', () => {
    for (const slope of [FLAT, (x: number, y: number) => 0.45 * x - 0.3 * y, (x: number, y: number) => -0.7 * x + 0.6 * y] as Slope[]) {
      const { c, at } = camp({ log: 14, stick: 8 }, { slope }), over = (p: THREE.Vector3) => p.y - slope(p.x / S, p.z / S);
      for (const name of ['wood', 'block']) { const h = at(name).map(over); expect(h.length, name).toBeGreaterThan(50); expect(Math.min(...h), name).toBeGreaterThan(-0.35); expect(Math.min(...h), `${name} stands clear of the ground`).toBeLessThan(0.05); }
      c.dispose();
    }
    expect(gentle(3)).toBe(STEEP); expect(gentle(-3)).toBe(-STEEP);
    const g = onSlope(cut('chips'), (x) => x); expect(g.attributes.position.getY(3) - cut('chips').attributes.position.getY(3)).toBeCloseTo(g.attributes.position.getX(3), 5);
  });

  it('is as big as what you have, with a heap of kindling for the sticks', () => {
    const timber = (inv: Record<string, number>) => { const q = camp(inv), n = q.at('wood').length; q.c.dispose(); return n; };
    const [two, five, lots] = [{ log: 2 }, { log: 5 }, { log: 14 }].map(timber); expect([two, five, lots]).toEqual([corners(6), corners(11), corners(18)]);
    expect((timber({ log: 14, stick: 8 }) - lots) % cut('kindling').attributes.position.count).toBe(0); expect(timber({ log: 14, stick: 8 })).toBeGreaterThan(lots); expect(timber({ stick: 8 })).toBeGreaterThan(0); expect(timber({})).toBe(0);
  });

  it('has a block by it for one with an axe, off the doorstep, and its chips till the snow hides them', () => {
    const { g, c, part, at } = camp({ log: 14 }), b = part('block')!.position, w = part('wood')!.position, home = g.s.structures[0], bare = at('block').length;
    expect(Math.hypot(b.x - w.x, b.z - w.z)).toBeGreaterThan(1.1); expect(Math.hypot(b.x - w.x, b.z - w.z)).toBeLessThan(2); expect(Math.hypot(b.x - (home.x + 0.5) * S, b.z - (home.y + 0.5) * S)).toBeGreaterThan(2); c.dispose();
    for (const q of [camp({ log: 14 }, { kit: ['knife'] }), camp({ stick: 8 })]) { expect(q.part('block')).toBeUndefined(); expect(q.part('wood')).toBeDefined(); q.c.dispose(); }
    const snow = camp({ log: 14 }, { day: 55 }); expect(snow.at('block').length).toBe(cut('block').attributes.position.count); expect(bare).toBe(snow.at('block').length + cut('chips').attributes.position.count); snow.c.dispose();
    expect(blockSpot(0.3, () => false), 'no room, no block').toBeNull(); expect(blockSpot(0, (x) => x > 0)![0]).toBeGreaterThan(0);
  });

  it('is cut short for the hearth, and its bark is not drawn out', () => {
    const g = piece('round1'), long = box(g).getSize(new THREE.Vector3()), s = box(shorter(piece('round1'), 0.36, 0.76)).getSize(new THREE.Vector3()); expect(s.z / long.z).toBeCloseTo(0.36, 3); expect(s.x / long.x).toBeCloseTo(0.76, 3);
    const v = (q: THREE.BufferGeometry) => { const u = q.attributes.uv; let a = Infinity, b = -Infinity; for (let i = 0; i < u.count; i++) if (u.getX(i) < TIMBER.bark[1]) { a = Math.min(a, u.getY(i)); b = Math.max(b, u.getY(i)); } return b - a; };
    expect(v(shorter(piece('round1'), 0.36, 0.76)) / v(g)).toBeCloseTo(0.36 / 0.76, 3);
    const N = shorter(piece('half1'), 0.36, 0.76).attributes.normal; for (let i = 0; i < N.count; i++) expect(Math.hypot(N.getX(i), N.getY(i), N.getZ(i))).toBeCloseTo(1, 4);
  });
});

describe('the rest of the tools', () => {
  it('lie in the hand as the ones they take the place of did', () => {
    const size: Record<Held, [number, number]> = { chisel: [-1.012, 0.42], rod: [-1.9, 0.172], stick: [-0.47, 0.13], whittle: [-0.274, 0.09], radio: [-0.24, 0.042] };
    for (const [name, [tip, butt]] of Object.entries(size) as [Held, [number, number]][]) { const b = box(held(name)); expect(b.min.z, name).toBeCloseTo(tip, 2); expect(b.max.z, name).toBeCloseTo(butt, 1); expect(Math.max(-b.min.x, b.max.x), name).toBeLessThan(0.05); expect(b.min.y, name).toBeGreaterThan(-0.1); expect(b.max.y, name).toBeLessThan(0.07); }
    for (const name of Object.keys(size) as Held[]) for (const v of held(name).attributes.uv.array) if (!(v >= 0 && v <= 1)) throw new Error(`${name}: off its picture, ${v}`);
  });
  it('come to hand for their work alone', async () => {
    await loadActs();
    const you = new Person('you'), shown = (st: Partial<PersonState>) => { for (let i = 0; i < 20; i++) you.update(1 / 30, i * 33, { stride: null, speed: 0, ...st }); return you.root.children.filter((o) => o.visible && o.type === 'Group').map((o) => box((o.children[0] as THREE.Mesh).geometry).min.z.toFixed(2)); };
    const work = (kind: string, ...props: Put[]) => shown({ act: { doing: holding(kind, props), ms: 500 } }), z = (n: Held) => box(held(n)).min.z.toFixed(2);
    expect(work('chisel')).toEqual([z('chisel')]); expect(work('rod')).toEqual([z('rod')]); expect(work('stick')).toEqual([z('stick')]); expect(shown({ radio: true })).toEqual([z('radio')]); expect(work('knife', { what: 'whittle', hand: 'L' })).toContain(z('whittle')); expect(shown({})).toEqual([]); you.dispose();
  });
  it('are what they should be', () => { for (const n of ['round1', 'round2', 'half1', 'half2', 'quarter1', 'quarter2', 'quarter3', 'block', 'chips', 'kindling'] as Cut[]) { const g = cut(n); expect(g.index!.count % 3, n).toBe(0); expect(g.index!.count, n).toBeLessThan(3000); } });
});

/** The models built in Blender: whole, on the game's own joints, and with every step of detail simpler than the last. */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { unpack } from '../src/beasts';
import { BONES } from '../src/figure';
import { groupShape, ranged, seat, unpackModel, type Model } from '../src/models';

const file = (name: string) => new Uint8Array(readFileSync(new URL(`../src/art/${name}.bin`, import.meta.url)));
const BEASTS = ['moose', 'bear', 'deer', 'wolf', 'fox', 'hare', 'otter', 'owl', 'grouse', 'jay', 'loon'] as const, KILLS = ['moosecut', 'moosebare', 'deercut', 'deerbare'] as const, sculpted = unpack(file('beasts'));
const joints: Partial<Record<Model, string[]>> = { survivor: BONES.map((b) => b.name), ...Object.fromEntries([...BEASTS, ...KILLS].map((n) => [n, sculpted.find((s) => s.head.name === n.replace(/(cut|bare)$/, ''))!.head.bones.map((b) => b[0])])) };
const tall: Record<Model, [number, number]> = { survivor: [1.8, 2], moose: [2, 3.2], bear: [1, 1.25], deer: [1.4, 1.6], wolf: [0.9, 1.1], fox: [0.6, 0.85], hare: [0.4, 0.55], otter: [0.28, 0.42], owl: [0.6, 0.75], grouse: [0.3, 0.38], jay: [0.15, 0.24], loon: [0.3, 0.38],
  moosecut: [2, 3.2], moosebare: [1.8, 3.2], deercut: [1.3, 1.6], deerbare: [1.2, 1.6], spruce: [8.5, 9.6], camp: [3.4, 3.7], flora: [8, 9.6], wild: [6, 7] };

describe('the Blender models', () => {
  for (const name of ['survivor', ...BEASTS, ...KILLS, 'spruce', 'camp', 'flora', 'wild'] as const) it(`${name}: every corner, joint and triangle is in place`, () => {
    const s = unpackModel(file(name)), bones = joints[name]; let top = 0;
    if (bones) seat(s, bones);
    for (const g of s.groups.values()) {
      const a = g.attributes, box = new THREE.Box3().setFromBufferAttribute(a.position); top = Math.max(top, box.max.y); expect(box.min.y, g.name).toBeGreaterThan(-0.4);
      for (const [n, q] of Object.entries(a)) expect(q.count, `${g.name} ${n}`).toBe(g.corners);
      for (const p of g.parts) for (const ix of p.index) { expect(ix.length % 3).toBe(0); for (const i of ix) if (i < p.at || i >= p.at + p.corners) throw new Error(`${g.name} ${p.name}: corner ${i} isn't its own`); }
      expect(!!a.skinIndex, g.name).toBe(!!bones);
      if (bones) for (let i = 0; i < g.corners; i++) {
        const sum = a.skinWeight.getX(i) + a.skinWeight.getY(i) + a.skinWeight.getZ(i) + a.skinWeight.getW(i); if (Math.abs(sum - 1) > 0.01) throw new Error(`${g.name}: corner ${i} weighs ${sum}`);
        for (let k = 0; k < 4; k++) if (a.skinIndex.getComponent(i, k) >= bones.length) throw new Error(`${g.name}: no such joint`);
      }
      // A bird's tail and open wings are a few plain feathers, drawn whole from any distance.
      if (bones && g.name !== 'tail' && g.name !== 'spread') { const n = [0, 1, 2].map((k) => g.parts.reduce((t, p) => t + p.runs[k], 0)); expect(n[1], g.name).toBeLessThan(n[0] * 0.65); expect(n[2], g.name).toBeLessThan(n[1] * 0.6); expect(n[2], g.name).toBeGreaterThan(30); }
    }
    expect(top).toBeGreaterThan(tall[name][0]); expect(top).toBeLessThan(tall[name][1]);
  });
  it('sits on the right joints whatever order they come in', () => {
    const s = unpackModel(file('survivor')), was = s.bones, g = s.groups.get('face')!, before = g.attributes.skinIndex.array.slice(), names = BONES.map((b) => b.name);
    seat(s, names); g.attributes.skinIndex.array.forEach((b, i) => { if (names[b] !== was[before[i]]) throw new Error(`corner ${i >> 2} went from ${was[before[i]]} to ${names[b]}`); });
    expect(() => seat(unpackModel(file('survivor')), ['pelvis'])).toThrow('no joint');
  });
  it('draws the detail asked for, and the simplest for its shadow', () => {
    const geo = groupShape(unpackModel(file('moose')).groups.get('coat')!), plain = { value: 0 }, runs = geo.userData.runs as [number, number][], m = ranged(new THREE.Mesh(geo), vi.fn().mockReturnValueOnce(0).mockReturnValue(2), 9, plain);
    const at = () => [geo.drawRange.start, geo.drawRange.count], draw = m.onBeforeRender as () => void, shade = m.onBeforeShadow as () => void;
    draw(); expect(at()).toEqual(runs[0]); expect(plain.value).toBe(0); shade(); expect(at()).toEqual(runs[2]); draw(); expect(at()).toEqual(runs[2]); expect(plain.value).toBe(1);
    expect(runs[2][0] + runs[2][1]).toBe(geo.index!.count);
  });
});

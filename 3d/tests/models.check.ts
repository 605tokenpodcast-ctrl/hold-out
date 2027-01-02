/** The models built in Blender: whole, on the game's own joints, and with every step of detail simpler than the last. */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { OWL_SIZE } from '../src/animals';
import { unpack } from '../src/beasts';
import { TIED } from '../src/bow';
import { BONES } from '../src/figure';
import { BENT, HOLE } from '../src/gear';
import { groupShape, loadModel, ranged, seat, sparing, unpackModel, type Model } from '../src/models';
import { craft, freeRides } from '../src/rides';

const file = (name: string) => new Uint8Array(readFileSync(new URL(`../src/art/${name}.bin`, import.meta.url)));
const BEASTS = ['moose', 'bear', 'deer', 'wolf', 'fox', 'hare', 'otter', 'owl', 'grouse', 'jay', 'loon', 'raven', 'eagle'] as const, KILLS = ['moosecut', 'moosebare', 'deercut', 'deerbare'] as const, sculpted = unpack(file('beasts'));
const joints: Partial<Record<Model, string[]>> = { survivor: BONES.map((b) => b.name), medic: BONES.map((b) => b.name), ...Object.fromEntries(BEASTS.map((n) => [n, sculpted.find((s) => s.head.name === n)!.head.bones.map((b) => b[0])])) };
const tall: Record<Exclude<Model, 'bow' | 'rides' | 'tools' | 'sled' | 'fishing' | 'stores' | 'roofs' | 'fallen' | 'wood' | 'handtools' | 'iceslabs' | 'lodge' | 'logsnow'>, [number, number]> = { survivor: [1.8, 2], medic: [1.75, 1.9], moose: [2, 3.2], bear: [1, 1.25], deer: [1.4, 1.6], wolf: [0.9, 1.1], fox: [0.6, 0.85], hare: [0.4, 0.55], otter: [0.28, 0.42], owl: [0.6, 0.7], grouse: [0.3, 0.38], jay: [0.15, 0.24], loon: [0.3, 0.38], raven: [0.34, 0.42], eagle: [0.09, 0.2],
  moosecut: [0.9, 1.5], moosebare: [0.9, 1.5], deercut: [0.28, 0.5], deerbare: [0.28, 0.5], spruce: [8.5, 9.6], spruce2: [8.5, 9.6], spruce3: [8.5, 9.6], spruce4: [8.5, 9.6], camp: [3.4, 3.7], larder: [0.6, 1.1], bedding: [0.3, 2.4], flora: [8, 9.6], wild: [6, 7], birchstump: [0.36, 0.42], shrooms: [0.2, 0.25], guts: [0.18, 0.23], cabinfront: [2.0, 2.2], rocks: [1, 1.15] };

describe('the Blender models', () => {
  it('the slabs of lake ice each fill the box that the ridges stretch and stand on edge', () => {
    const s = unpackModel(file('iceslabs')); expect([...s.groups.keys()]).toEqual(['slab0', 'slab1', 'slab2']);
    for (const g of s.groups.values()) { const b = new THREE.Box3().setFromBufferAttribute(g.attributes.position), d = b.getSize(new THREE.Vector3()); for (const k of ['x', 'y', 'z'] as const) { expect(d[k]).toBeGreaterThan(0.7); expect(d[k]).toBeLessThan(1.25); expect(Math.abs(b.min[k] + b.max[k])).toBeLessThan(0.15); } expect(g.attributes.color.count).toBe(g.corners); }
  });
  it('the snow on fallen trees is there for each of them, without colours of its own', () => {
    const s = unpackModel(file('logsnow')), t = unpackModel(file('fallen')); expect([...s.groups.keys(), 'standing', 'lichen'].sort()).toEqual([...t.groups.keys()].sort());
    for (const g of s.groups.values()) { expect(g.attributes.color).toBeUndefined(); for (const i of g.parts[0].index[0]) expect(i).toBeLessThan(g.corners); }
  });
  it("the beavers' lodge has every stick on its heap or in the water round it", () => {
    const s = unpackModel(file('lodge')); expect([...s.groups.keys()]).toEqual(['lodgeheap', ...[0, 1, 2, 3, 4].map((k) => `lodgestick${k}`)]);
    const lay = JSON.parse(readFileSync(new URL('../src/art/lodge.json', import.meta.url), 'utf8')) as { tones: number[][]; lie: number[][] }, box = new THREE.Box3().setFromBufferAttribute(s.groups.get('lodgeheap')!.attributes.position).expandByScalar(0.75), at = new THREE.Vector3();
    expect(lay.lie.length).toBeGreaterThan(300); for (const [kind, ...n] of lay.lie) { expect(s.groups.has(`lodgestick${kind}`)).toBe(true); expect(lay.tones[n[8]]).toBeTruthy(); for (const k of [0, 3]) expect(box.containsPoint(at.fromArray(n, k)), n.join()).toBe(true); }
    for (let k = 0; k < 5; k++) { const b = new THREE.Box3().setFromBufferAttribute(s.groups.get(`lodgestick${k}`)!.attributes.position); expect(b.min.z).toBeGreaterThan(-0.2); expect(b.max.z).toBeLessThan(1.2); }
  });
  for (const name of ['survivor', 'medic', ...BEASTS, ...KILLS, 'spruce', 'spruce2', 'spruce3', 'spruce4', 'camp', 'bedding', 'flora', 'wild', 'birchstump', 'shrooms', 'guts', 'cabinfront', 'rocks'] as const) it(`${name}: every corner, joint and triangle is in place`, () => {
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
  // #192: laid down for good, so no joints to move, nothing under the ground, and every foot that's left on it.
  it('the kills lie on the ground, feet and all, and are light to send and to draw', () => {
    for (const name of KILLS) {
      const b = file(name), s = unpackModel(b), hide = s.groups.get('hide')!, hoof = hide.parts.find((p) => p.name === 'hoof')!, at = hide.attributes.position, feet = new Map<string, number>(), big = name.startsWith('moose');
      expect(b.length, `${name}: bytes`).toBeLessThan(big ? 560e3 : 480e3); expect([...s.groups.values()].reduce((n, g) => n + g.parts.reduce((t, p) => t + p.runs[0] / 3, 0), 0), `${name}: triangles`).toBeLessThan(big ? 15500 : 13000);
      expect(s.bones).toEqual([]); for (const g of s.groups.values()) { expect(g.attributes.skinIndex, `${name} ${g.name}`).toBeUndefined(); g.attributes.position.count && expect(new THREE.Box3().setFromBufferAttribute(g.attributes.position).min.y, `${name} ${g.name}`).toBeGreaterThan(-0.02); }
      // Hooves in clumps a hand's breadth apart: how low each comes.
      const near = big ? 0.16 : 0.09, spots: THREE.Vector3[] = [], v = new THREE.Vector3();
      for (let i = hoof.at; i < hoof.at + hoof.corners; i++) { v.fromBufferAttribute(at, i); let k = spots.findIndex((q) => Math.hypot(q.x - v.x, q.z - v.z) < near); if (k < 0) { k = spots.length; spots.push(v.clone()); } feet.set(`${k}`, Math.min(feet.get(`${k}`) ?? 9, v.y)); }
      expect(feet.size, `${name}: feet`).toBeGreaterThanOrEqual(name.endsWith('bare') ? 3 : 4); for (const [k, y] of feet) expect(y, `${name}: foot ${k} is off the ground`).toBeLessThan(0.06);
    }
  });
  it('the coats are light enough to draw several of (#194)', () => {
    const most = { moose: 16000, bear: 12500, deer: 14000, wolf: 14000, fox: 9800, hare: 8200, otter: 5400 };
    for (const [n, k] of Object.entries(most)) expect(unpackModel(file(n)).groups.get('coat')!.parts[0].runs[0] / 3, n).toBeLessThan(k);
  });
  // #193: it used to stand 83 cm, twice as tall as the hare.
  it('the owl is drawn no bigger than an owl', () => {
    let top = 0; for (const g of unpackModel(file('owl')).groups.values()) if (g.name !== 'spread') top = Math.max(top, new THREE.Box3().setFromBufferAttribute(g.attributes.position).max.y);
    expect(top * OWL_SIZE).toBeGreaterThan(0.55); expect(top * OWL_SIZE).toBeLessThan(0.65);
  });
  it('the bow bends with its string tied on, the string as long drawn as at rest, and the hands are light to send', () => {
    const b = file('bow'), s = unpackModel(b), at = new THREE.Vector3(), long: number[] = []; expect(b.length).toBeLessThan(330e3); expect(s.bones).toEqual([]);
    for (const n of ['riser', 'arrow', 'fork', 'pouch', 'glove_left', 'glove_right']) expect(s.groups.get(n)!.morphs, n).toBeUndefined();
    for (const [name, u] of [['limb_up', 1], ['limb_low', -1]] as const) {
      const g = s.groups.get(name)!, p = g.attributes.position, m = g.morphs!.position; expect(m.map((q) => q.name), name).toEqual(['draw']); expect(g.morphs!.normal, name).toHaveLength(1);
      for (const [pull, [y, z], nock] of [[0, TIED.rest, 0.14], [1, TIED.drawn, 0.47]] as const) {
        let near = 9; for (let i = 0; i < p.count; i++) near = Math.min(near, at.fromBufferAttribute(p, i).addScaledVector(new THREE.Vector3().fromBufferAttribute(m[0], i), pull).distanceTo(new THREE.Vector3(0, u * y, z)));
        expect(near, `${name} at ${pull}`).toBeLessThan(0.01); if (u > 0) long.push(Math.hypot(0.17 + y - 0.056, nock - z) + Math.hypot(0.17 + y + 0.056, nock - z));
      }
    }
    expect(Math.abs(long[0] - long[1])).toBeLessThan(0.004);
  });
  it('the plane, the helicopter and the boat are whole, looking ahead, and the size they were', () => {
    const b = file('rides'), s = unpackModel(b), box = (n: string) => new THREE.Box3().setFromBufferAttribute(s.groups.get(n)!.attributes.position), size = (n: string) => box(n).getSize(new THREE.Vector3()).toArray(); expect(b.length).toBeLessThan(990e3);
    for (const [n, [w, h, l]] of Object.entries({ plane: [11.2, 2.6, 8.2], heli: [2.1, 3.2, 9.3], rotor: [10.1, 0.2, 0.5], tailrotor: [0.1, 1.65, 0.2], boat: [1.75, 1.76, 6] })) size(n).forEach((v, i) => expect(Math.abs(v - [w, h, l][i]), `${n} ${'xyz'[i]}`).toBeLessThan(0.15));
    for (const n of ['rotor', 'tailrotor']) expect(Math.abs(box(n).getCenter(new THREE.Vector3()).y), `${n} turns about its middle`).toBeLessThan(0.05);
    for (const n of ['ski', 'tailski']) expect(Math.abs(box(n).max.y), `${n} lies under its axle`).toBeLessThan(0.12); expect(box('heli').min.y).toBeGreaterThan(-0.01);
  });
  it('the boat, the plane and the helicopter share their paint, and let go of it as a run ends: kept, it held on to the whole of a finished run', async () => {
    vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); const paints = new Set<THREE.Material>(); let gone = 0;
    const look = () => { for (const kind of ['boat', 'plane', 'heli'] as const) { const c = craft(kind, true); c.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) paints.add((o as THREE.Mesh).material as THREE.Material); }); c.free(); } };
    look(); await loadModel('rides'); look(); expect(paints.size).toBe(6); for (const m of paints) m.addEventListener('dispose', () => gone++);
    freeRides(); expect(gone).toBe(6); vi.unstubAllGlobals();
  });
  it('the hand tools run forward from the fist with their edges down, and are light to send', () => {
    const b = file('tools'), s = unpackModel(b); expect(b.length).toBeLessThan(360e3); // (with the bow, the quiver, the pot, the pan and the mug)
    for (const [n, long] of Object.entries({ axe: 0.7, hatchet: 0.35, knife: 0.23, saw: 0.77 })) { const q = new THREE.Box3().setFromBufferAttribute(s.groups.get(n)!.attributes.position); expect(Math.abs(q.max.z - q.min.z - long), `${n}: length`).toBeLessThan(0.12); expect(-q.min.z, `${n}: forward`).toBeGreaterThan(q.max.z); expect(-q.min.y, `${n}: edge down`).toBeGreaterThan(0.01); }
  });
  it('the pot, the pan and the quiver stand on their feet, the pot no wider than its place by the fire, and what the bow is made of meets at its joints', () => {
    const s = unpackModel(file('tools')), box = (n: string) => new THREE.Box3().setFromBufferAttribute(s.groups.get(n)!.attributes.position);
    for (const n of ['pot', 'potup', 'pan', 'quiver']) expect(Math.abs(box(n).min.y), n).toBeLessThan(0.006);
    for (const n of ['pot', 'potup']) { const q = box(n); expect(Math.max(q.max.x, -q.min.x, q.max.z, -q.min.z), n).toBeLessThan(0.12); } expect(box('pot').max.y).toBeLessThan(0.18);
    expect(box('potup').max.y).toBeCloseTo(0.245, 2); // (its wire is in the fist, 24.5 cm over its foot: acts/water.ts)
    expect(-box('saw').min.y).toBeLessThan(0.079); // (its teeth stay inside the hose they're carried in: slung.ts)
    expect(box('pan').max.x).toBeGreaterThan(0.28); expect(box('mug').max.y - box('mug').min.y).toBeCloseTo(0.09, 2);
    // Each part of the bow reaches over the foot of the next (slung.ts, acts/gather.ts), and its tip stands where the string does.
    expect(-box('bowgrip').min.z).toBeGreaterThan(0.185); expect(-box('bowlimb').min.z).toBeGreaterThan(0.262); expect(-box('bowtip').min.z).toBeGreaterThan(0.248); expect(-box('bowstring').min.z).toBeCloseTo(0.5, 3);
    const [p, q] = BENT, back = 0.262 * Math.sin(p) + 0.248 * Math.sin(q) - 0.016 * Math.cos(q); expect(back).toBeGreaterThan(0.14); expect(back).toBeLessThan(0.18);
  });
  it("what's set in the ice lies on it, the size the camp wants it, and is light to send", () => {
    const b = file('fishing'), s = unpackModel(b), box = (n: string) => { const g = groupShape(s.groups.get(n)!); g.computeBoundingBox(); return g.boundingBox!; };
    expect(b.length).toBeLessThan(160 * 1024);
    // The slush goes all round the water with its foot on the ice, and the water lies in it, facing up.
    const rim = box('rim'), p = s.groups.get('rim')!.attributes.position; let inner = 9; for (let i = 0; i < p.count; i++) inner = Math.min(inner, Math.hypot(p.getX(i), p.getZ(i)));
    expect(rim.min.y).toBeCloseTo(0, 1); expect(inner).toBeGreaterThan(HOLE * 0.8); expect(inner).toBeLessThan(HOLE * 1.1);
    for (const n of ['water', 'skin']) { const w = box(n), up = s.groups.get(n)!.attributes.normal; expect(w.min.y).toBeGreaterThan(0); expect(w.max.y).toBeLessThan(rim.max.y); for (let i = 0; i < up.count; i++) expect(up.getY(i)).toBeGreaterThan(0.95); }
    // The sticks rest on it and reach past the water; the arm lies low until it's tipped up.
    const sticks = box('sticks'); expect(sticks.min.y).toBeGreaterThan(0.03); expect(sticks.min.y).toBeLessThan(rim.max.y); expect(sticks.max.x - sticks.min.x).toBeGreaterThan(HOLE * 3);
    expect(box('set').max.y).toBeLessThan(0.25); expect(box('up').max.y).toBeGreaterThan(0.8);
    for (const n of ['net', 'netice']) { const w = box(n); expect(w.max.x - w.min.x).toBeGreaterThan(3.5); expect(w.max.x - w.min.x).toBeLessThan(4.2); }
  });

  it('has the scanned face, padded clothes and drawn-in hat put on after packing, and credits the scan as its licence asks', () => {
    const b = file('survivor'), head = JSON.parse(new TextDecoder().decode(b.slice(4, 4 + new DataView(b.buffer, b.byteOffset).getUint32(0, true)))); expect([head.padded, head.scanned]).toEqual([true, true]);
    const given = readFileSync(new URL('../public/third-party.txt', import.meta.url)).toString(); for (const t of ['Lee Perry-Smith', 'http://www.ir-ltd.net', 'https://creativecommons.org/licenses/by/3.0/', 'Changed for this game']) expect(given).toContain(t);
    expect(readFileSync(new URL('../src/ui3d.ts', import.meta.url)).toString()).toContain('Lee Perry-Smith');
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
describe('phones with little memory', () => {
  it('get the biggest pictures at half size, and nothing else does', () => {
    expect(sparing(4, 390)).toBe(true); expect(sparing(2, 360)).toBe(true);
    expect(sparing(8, 390)).toBe(false); // a phone with room
    expect(sparing(4, 768)).toBe(false); // a Chromebook or a small PC
    expect(sparing(undefined, 390)).toBe(false); // an iPhone doesn't tell
  });
});

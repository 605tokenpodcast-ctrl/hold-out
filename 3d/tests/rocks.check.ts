/** Stone: the scanned boulders and loose stones, the rough lumps that stand in till they come, and the shape of open rock. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tile, generateWorld } from '../../src/sim/world';
import { SWELL } from '../src/art/bedrock';
import { S } from '../src/kit';
import type { Textures } from '../src/paint';
import { FALLEN, fallen } from '../src/logs';
import { BoulderSnow, blank, capOf, capped, heaped, rounded, settle } from '../src/rocks';

const here = vi.hoisted(() => ({ yes: true }));
vi.mock('../src/models', async (real) => {
  const m = await real<typeof import('../src/models')>(), [kept, snow, trees] = ['rocks', 'logsnow', 'fallen'].map((n) => m.unpackModel(new Uint8Array(readFileSync(new URL(`../src/art/${n}.bin`, import.meta.url)))));
  return { ...m, model: (n: string) => (n === 'logsnow' ? snow : n === 'fallen' ? trees : here.yes && n === 'rocks' ? kept : null) };
});
const { GROUND, LAID, heap, onGround, rock } = await import('../src/scans'), { BOULDERS, COBBLES, SHARDS } = await import('../src/plants'), { Land, Relief } = await import('../src/land');
afterEach(() => { here.yes = true; });
const runs = (g: THREE.BufferGeometry) => (g.userData.runs as [number, number][]).map((r) => r[1] / 3);

describe('stone', () => {
  it('knows the ground as it is cut out at banks and ledges, so none of it that stands in the open is taken for buried', () => {
    const grid = new Float32Array(12).fill(2), at = (x: number, y: number) => (x >= 1 && y >= 0.5 ? -0.8 : 0);
    onGround({ grid, n: 4, cuts: { at } }); const { data, width, height } = GROUND.value.image as unknown as { data: Float32Array; width: number; height: number }; expect([width, height]).toEqual([4, 3]);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) expect(data[(j * 4 + i) * 2]).toBeCloseTo(2 + at(i / 2, j / 2), 5);
    onGround();
  });
  it('is light to draw, and lighter the further off it is', () => {
    for (const lay of BOULDERS) { const n = runs(heap(lay)); expect(n[0]).toBeLessThan(4200); expect(n[1]).toBeLessThan(960); expect(n[2]).toBeLessThan(340); }
    for (const lay of [SHARDS, COBBLES]) { const n = runs(heap(lay)); expect(n[0]).toBeLessThan(1100); expect(n[1]).toBeLessThan(360); expect(n[1]).toBeLessThan(n[0]); expect(n[2]).toBeLessThan(n[1]); }
  });
  it('to build with is a metre every way, on its middle, scanned or not', () => {
    for (const yes of [true, false]) for (let i = 0; i < LAID.length; i++) {
      here.yes = yes; const g = rock(i), b = new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute);
      for (const k of ['x', 'y', 'z'] as const) { expect(b.min[k], `${LAID[i]} ${k}`).toBeCloseTo(-0.5, 5); expect(b.max[k], `${LAID[i]} ${k}`).toBeCloseTo(0.5, 5); }
    }
  });
  it('has its relief lean square to the way each corner faces, however it is turned', () => {
    for (const yes of [true, false]) {
      here.yes = yes; const g = heap(BOULDERS[0]), n = g.attributes.normal, t = g.attributes.tangent, a = new THREE.Vector3(), b = new THREE.Vector3();
      expect(t.count).toBe(n.count); for (let i = 0; i < n.count; i++) { a.fromBufferAttribute(n, i); b.fromBufferAttribute(t, i); if (a.y < -0.9) continue; expect(b.length()).toBeCloseTo(1, 1); expect(Math.abs(a.dot(b))).toBeLessThan(0.05); } // but right underneath
    }
  });
  it('lies in the ground, not on it: a boulder reaches well under where it stands', () => {
    for (const lay of BOULDERS) { const g = heap(lay); g.computeBoundingBox(); expect(g.boundingBox!.min.y).toBeLessThan(-0.1); expect(g.boundingBox!.max.y).toBeGreaterThan(0.5); }
  });
  it('open rock follows the shape of the picture painted on it', () => {
    expect(atob(SWELL.at).length).toBe(SWELL.n ** 2); expect(SWELL.high - SWELL.low).toBeLessThan(1.5);
    // Out on the open rock, slabs and steps, but nothing you couldn't walk up.
    const w = generateWorld(12345), R = new Relief(w), up: number[] = [], around = [0, 1, w.w, w.w + 1, -1, -w.w, -w.w - 1];
    for (let y = 2; y < w.h - 2; y++) for (let x = 2; x < w.w - 2; x++) if (around.every((d) => w.tiles[y * w.w + x + d] === Tile.Rock)) up.push(Math.abs(R.at(x + 0.5, y) - R.at(x, y)), Math.abs(R.at(x, y + 0.5) - R.at(x, y)));
    up.sort((a, b) => a - b); expect(up.length).toBeGreaterThan(200); expect(up[Math.floor(up.length / 2)]).toBeGreaterThan(0.1); expect(up[Math.floor(up.length * 0.99)]).toBeLessThan(1.1);
  });
  it('wears snow that lies on it and runs out into the ground', () => {
    const w = generateWorld(12345), land = new Land(w, {} as Textures), R = land.relief, ray = new THREE.Raycaster(), up = new THREE.Vector3(0, 1, 0);
    land.setSeason(40); let covered = 0;
    for (const [i, o] of w.objects.filter((o) => o.type === 'rocks').slice(0, 24).entries()) {
      here.yes = i % 6 > 0; const geo = heap(BOULDERS[i % 3]), x = (o.x + 0.5) * S, z = (o.y + 0.5) * S, m = new THREE.Matrix4().compose(new THREE.Vector3(x, R.at(x / S, z / S) - 0.05, z), new THREE.Quaternion().setFromAxisAngle(up, i), new THREE.Vector3(1, 1, 1).multiplyScalar(0.8 + (i % 5) * 0.12)), at = { id: o.id, geo, m: m.elements };
      const stone = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); geo.setDrawRange(0, (geo.userData.runs as number[][])[0][1]); stone.matrixWorld.copy(m); const high = new THREE.Vector3(x, R.at(x / S, z / S) + 9, z);
      let before = 0; for (const deep of [0.3, 1]) for (const fine of [true, false]) {
        const s = settle(land, at, deep, fine);
        const n = s.pos.length / 3; expect(s.nor.length).toBe(n * 3); expect(s.color.length).toBe(n * 3); expect(s.cover.length).toBe(n * 4); expect(s.ix.length).toBeGreaterThan(300); expect(s.ix.length / 3).toBeLessThan(fine ? 3600 : 900); expect(Math.max(...s.ix)).toBeLessThan(n);
        for (let k = 0; k < n; k++) {
          const over = s.pos[k * 3 + 1] - R.at(s.pos[k * 3] / S, s.pos[k * 3 + 2] / S), sum = s.cover[k * 4] + s.cover[k * 4 + 1] + s.cover[k * 4 + 2] + s.cover[k * 4 + 3];
          expect(over).toBeGreaterThan(-1e-4); expect(over).toBeLessThan(2.2); expect(s.nor[k * 3 + 1]).toBeGreaterThan(0.1); expect(Math.hypot(s.nor[k * 3], s.nor[k * 3 + 1], s.nor[k * 3 + 2])).toBeCloseTo(1, 4); expect(sum).toBeGreaterThan(1.99); expect(sum).toBeLessThan(3.01);
        }
        // From above, the middle of the big stone is under it (scanned or not), and it's thicker the more there is.
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3)); g.setIndex(s.ix); ray.set(high, up.clone().negate());
        const lies = ray.intersectObject(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })))[0], under = ray.intersectObject(stone)[0];
        if (lies && under && fine) { const thick = under.distance - lies.distance; if (thick <= 0) { expect(under.face!.normal.y).toBeLessThan(0.87); continue; } /* but where it's too steep to hold any */ expect(thick).toBeGreaterThan(before); before = thick; covered++; }
      }
    }
    expect(covered).toBeGreaterThan(30); expect(heaped(0.5)).toBe(0); expect(heaped(1)).toBe(1);
  });
  it('and snow lies along the fallen trees, on top of the wood, sinking into it as it goes', () => {
    const w = generateWorld(12345), land = new Land(w, {} as Textures), R = land.relief, flat = { relief: { at: () => 0, lean: () => [0, 0] }, wears: () => [1, 0, 0, 0, 0.5, 0.5, 0.5] } as unknown as InstanceType<typeof Land>, down = new THREE.Vector3(0, -1, 0), one = new THREE.Matrix4().elements;
    land.setSeason(40);
    for (const name of FALLEN) {
      const geo = capOf(name)!, wood = new THREE.Mesh(fallen(name), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(); expect(capOf(name)).toBe(geo); expect(geo.index!.count / 3).toBeLessThan(900);
      // Straight down on it: it's over the wood wherever there is any, and by no more than snow heaps up.
      let over = 0; for (const deep of [1, 0.3]) {
        const s = capped(flat, { id: 1, geo, m: one, cap: true }, deep), cap = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3)).setIndex(s.ix), wood.material); let n = 0, thick = 0, lies = 0, bare = 0;
        for (let i = 0; i < s.ix.length; i += 3) {
          const [x, y, z] = [0, 1, 2].map((k) => (s.pos[s.ix[i] * 3 + k] + s.pos[s.ix[i + 1] * 3 + k] + s.pos[s.ix[i + 2] * 3 + k]) / 3); if (y < 0.12) continue;
          ray.set(new THREE.Vector3(x, 3, z), down); const a = ray.intersectObject(cap)[0], b = ray.intersectObject(wood)[0]; if (!a || !b) continue; expect(b.distance - a.distance).toBeLessThan(0.45); n++; thick += b.distance - a.distance; if (b.distance - a.distance > 0.02) lies++; if (b.distance - a.distance < 0) bare++;
        }
        expect(n).toBeGreaterThan(60); if (deep === 1) { expect(thick, name).toBeGreaterThan(0); expect(lies / n, name).toBeGreaterThan(0.4); expect(bare / n, `${name}: it has gaps`).toBeGreaterThan(0.03); } if (over) expect(thick / n).toBeLessThan(over); over = thick / n;
      }
      // On real ground: laid as the tree is, told to the ground's shader as snow, and lying along the ground where it runs into it.
      for (const o of w.objects.filter((q) => q.type === 'deadfall').slice(0, 6)) {
        const x = (o.x + 0.5) * S, z = (o.y + 0.5) * S, m = new THREE.Matrix4().makeTranslation(x, R.at(x / S, z / S) - 0.05, z).elements, s = capped(land, { id: o.id, geo, m, cap: true }, 1);
        for (let k = 0; k < s.pos.length / 3; k++) {
          const n = [0, 1, 2].map((c) => s.nor[k * 3 + c]), X = s.pos[k * 3] / S, Z = s.pos[k * 3 + 2] / S, h = s.pos[k * 3 + 1] - R.at(X, Z), sum = [0, 1, 2, 3].reduce((a, c) => a + s.cover[k * 4 + c], 0); expect(Math.hypot(...n)).toBeCloseTo(1, 4); expect(sum).toBeGreaterThan(1.99); expect(sum).toBeLessThan(3.01);
          if (h < 0.005) { const [lx, lz] = R.lean(X, Z), l = Math.hypot(lx, 1, lz); expect(n[0]).toBeCloseTo(-lx / l, 4); expect(n[1]).toBeCloseTo(1 / l, 4); }
        }
      }
    }
  });
  it('close by it has a corner more on every edge, with no gap between, and bulges only a little', () => {
    for (const name of FALLEN) {
      const geo = capOf(name)!, fine = rounded(geo), p = fine.attributes.position, was = geo.attributes.position, ix = [...fine.index!.array], open = (list: ArrayLike<number>) => { const n = new Map<string, number>(); for (let i = 0; i < list.length; i += 3) for (let e = 0; e < 3; e++) { const a = list[i + e], b = list[i + (e + 1) % 3], k = `${Math.min(a, b)}|${Math.max(a, b)}`; n.set(k, (n.get(k) ?? 0) + 1); } return [...n.values()].filter((v) => v === 1).length; };
      expect(rounded(geo)).toBe(fine); expect(ix.length).toBe(geo.index!.count * 4); expect(open(ix)).toBe(open(geo.index!.array) * 2); expect([...p.array].every(Number.isFinite)).toBe(true);
      for (let i = 0; i < was.count; i++) expect(p.getX(i)).toBe(was.getX(i));
      geo.computeBoundingBox(); fine.computeBoundingBox(); const a = geo.boundingBox!, b = fine.boundingBox!; expect(b.min.distanceTo(a.min)).toBeLessThan(0.04); expect(b.max.distanceTo(a.max)).toBeLessThan(0.04);
      for (let i = 0; i < fine.attributes.normal.count; i++) expect(Math.hypot(fine.attributes.normal.getX(i), fine.attributes.normal.getY(i), fine.attributes.normal.getZ(i))).toBeCloseTo(1, 1);
    }
  });
  it('begins with everything the ground\'s shader reads, or that would be made twice over', () => {
    const snow = new BoulderSnow(new Land(generateWorld(12345), {} as Textures)).mesh.geometry;
    for (const g of [blank(), snow]) for (const [name, size] of [['position', 3], ['normal', 3], ['cover', 4], ['color', 3]] as const) expect(g.getAttribute(name)?.itemSize, name).toBe(size);
  });
  it('all in one shape, laid again when a tree has been moved', () => {
    const land = new Land(generateWorld(12345), {} as Textures), snow = new BoulderSnow(land), m = new THREE.Matrix4().makeTranslation(90, 1, 90).elements, tree = { id: 7, geo: capOf('sunk')!, m, cap: true }, first = () => (snow.mesh.geometry.computeBoundingBox(), snow.mesh.geometry.boundingBox!.min.x);
    snow.lay([tree], 0.4, true); expect(snow.mesh.visible).toBe(false);
    snow.lay([tree], 1, true); expect(snow.mesh.visible).toBe(true); const x = first(), was = snow.mesh.geometry; snow.lay([tree], 1, true); expect(snow.mesh.geometry).toBe(was);
    m[12] += 3; snow.lay([tree], 1, true); expect(first()).toBeCloseTo(x + 3, 3);
    const few = snow.mesh.geometry.index!.count; snow.lay([{ ...tree, close: true }], 1, true); expect(snow.mesh.geometry.index!.count).toBe(few * 4); snow.lay([{ ...tree, close: true }], 1, false); expect(snow.mesh.geometry.index!.count).toBe(few);
  });
});

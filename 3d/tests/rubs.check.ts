/** #263: saplings a moose has rubbed bare, by its fresh tracks. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { FOG_CHUNK, Game, newGame } from '../../src/sim/game';
import { Tile } from '../../src/sim/world';
import { hash2 } from '../../src/sim/rng';
import { trackKind } from '../../src/sim/wildlife';
import { yardOf } from '../../src/sim/yard';
import { trackTrail } from '../../src/game/critter-spots';
import { CampMats } from '../src/camp';
import type { Textures } from '../src/paint';
import { OLD_DAYS, Rubs, rubbed, rubsIn } from '../src/rubs';

const at = (seed: string, day: number) => { const g = new Game(newGame(seed, 0, [])); g.s.minute = (day - 1) * 1440 + 12 * 60; return g; };
const chunks = (g: Game) => Math.ceil(g.world.w / FOG_CHUNK) * Math.ceil(g.world.h / FOG_CHUNK), wide = (g: Game) => Math.ceil(g.world.w / FOG_CHUNK);

describe('rubbed saplings', () => {
  beforeAll(() => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

  it('stand by the fresh tracks of a moose, and nowhere else', () => {
    let fresh = 0, moose = 0;
    for (const day of [6, 21, 40]) { const g = at('rubs', day);
      for (let c = 0; c < chunks(g); c++) {
        const now = rubsIn(g, c).filter((r) => r.age === 0), isMoose = trackKind(g, c) === 'moose';
        if (!g.tracksIn(c) || !isMoose) { expect(now, `chunk ${c}, day ${day}`).toHaveLength(0); if (!isMoose) expect(rubsIn(g, c)).toHaveLength(0); continue; }
        moose++; fresh += now.length; expect(now.length).toBeLessThanOrEqual(3);
        const x = c % wide(g) * FOG_CHUNK, y = Math.floor(c / wide(g)) * FOG_CHUNK, trail = trackTrail(g.world, x, y, FOG_CHUNK, hash2(hash2(g.s.seed, c), Math.floor(g.day / 2)), 'moose');
        for (const r of now) {
          expect(Math.min(...trail.map((p) => Math.hypot(p.x / 16 - r.x, p.y / 16 - r.y))), 'a step or two off its trail').toBeLessThan(1.3);
          const i = Math.floor(r.x), j = Math.floor(r.y); expect([Tile.Forest, Tile.Meadow, Tile.Bog]).toContain(g.tileAt(i, j)); expect((g.objIndex.get(g.idx(i, j)) ?? []).filter((o) => g.amountOf(o) > 0)).toHaveLength(0);
        }
        expect(rubsIn(g, c), 'the same every time').toEqual(rubsIn(g, c));
      }
    }
    expect(moose).toBeGreaterThan(5); expect(fresh / moose, 'most trails have some').toBeGreaterThan(1);
  });

  it('stay where they are as the tracks go, grey over, and are gone in the end', () => {
    let seen = 0; const day = 20;
    for (let c = 0; c < chunks(at('rubs', day)); c++) {
      const now = rubsIn(at('rubs', day), c).filter((r) => r.age === 0); if (!now.length) continue; seen++;
      const spot = (r: { x: number; y: number }) => `${r.x},${r.y}`, on = (d: number) => new Map(rubsIn(at('rubs', d), c).map((r) => [spot(r), r.age]));
      const next = on(day + 1), after = on(day + 3), gone = on(day + OLD_DAYS + 3);
      for (const r of now) { expect(next.get(spot(r)), 'as fresh as the tracks').toBe(0); expect(after.get(spot(r))).toBeGreaterThan(0); expect(gone.has(spot(r))).toBe(false); }
    }
    expect(seen).toBeGreaterThan(2);
  });

  it('are none of them in the ground where the moose winter, whose antlers are off by then', () => {
    const g = at('rubs', 60), y = yardOf(g)!; expect(trackKind(g, g.chunkOf(y.x, y.y))).toBe('moose'); expect(rubsIn(g, g.chunkOf(y.x, y.y))).toEqual([]);
  });

  it('are thin saplings with a band of pale wood at a moose\'s height, greyer once old, all of one stuff', () => {
    const M = new CampMats({} as Textures);
    for (let kind = 0; kind < 3; kind++) {
      const look = (age: number) => { const o = rubbed(M, kind, age), mesh = o.children[0] as THREE.Mesh; expect(o.children).toHaveLength(1); expect(mesh.material).toBe(M.bark.mat); return mesh.geometry; };
      const pale = (g: THREE.BufferGeometry) => { const p = g.attributes.position, c = g.attributes.color, out = { n: 0, r: 0, b: 0, lo: 9, hi: 0 }; for (let i = 0; i < p.count; i++) if (c.getX(i) > 0.45 && Math.hypot(p.getX(i), p.getZ(i)) < 0.6 && p.getY(i) > 0.2) { out.n++; out.r += c.getX(i); out.b += c.getZ(i); out.lo = Math.min(out.lo, p.getY(i)); out.hi = Math.max(out.hi, p.getY(i)); } return out; };
      const fresh = look(0), old = look(2), f = pale(fresh); fresh.computeBoundingBox(); const b = fresh.boundingBox!;
      expect(b.max.y).toBeGreaterThan(1.6); expect(b.max.y).toBeLessThan(3.4); expect(b.min.y).toBeLessThan(0.02); expect(Math.max(b.max.x - b.min.x, b.max.z - b.min.z)).toBeLessThan(1.8);
      expect(f.n).toBeGreaterThan(40); expect(f.lo).toBeGreaterThan(0.25); expect(f.hi).toBeGreaterThan(1.2); expect(f.hi).toBeLessThan(2.1); expect(f.r / f.b, 'warm').toBeGreaterThan(1.3);
      const tone = (g: THREE.BufferGeometry) => { const c = g.attributes.color, p = g.attributes.position; let r = 0, b = 0; for (let i = 0; i < c.count; i++) if (p.getY(i) > 0.6 && p.getY(i) < 1.3 && c.getY(i) > 0.17) { r += c.getX(i); b += c.getZ(i); } return r / b; };
      expect(tone(old), 'greyer').toBeLessThan(tone(fresh) * 0.85); expect(fresh.index!.count / 3).toBeLessThan(2000);
    }
  });

  it('go on weathering all the days they stand: duller wood, fewer strips hanging, and the bark closing over it', () => {
    const M = new CampMats({} as Textures), bark = new THREE.Color('#6a5546'), lum = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b, dull = lum(bark.r, bark.g, bark.b);
    const ray = new THREE.Raycaster(), dirs = [0, 1, 2, 3].map((i) => new THREE.Vector3(Math.cos(i * 1.5708 + 0.3), 0, Math.sin(i * 1.5708 + 0.3)));
    for (let kind = 0; kind < 3; kind++) {
      const at = [0, 1, 2, 3, 4].map((age) => {
        // What you see of its bare wood from all round, between the knee and the chest: how much, and how light.
        const mesh = rubbed(M, kind, age).children[0] as THREE.Mesh, g = mesh.geometry, p = g.attributes.position, c = g.attributes.color, ix = g.index!, tones: number[] = []; let strips = 0;
        for (const d of dirs) for (let h = 0; h < 16; h++) for (let w = 0; w < 14; w++) {
          const y = 0.62 + h * 0.055, side = -0.045 + w * 0.0085; ray.set(new THREE.Vector3(0.03 - d.x * 2 - d.z * side, y, -d.z * 2 + d.x * side), d);
          const hit = ray.intersectObject(mesh, false)[0]; if (!hit) continue;
          const v = hit.face!.a, l = lum(c.getX(v), c.getY(v), c.getZ(v)); if (l > dull * 1.7) tones.push(l);
        }
        const bare = tones.length;
        // The strips are what stands off the stem there; its broken branches do too, but they're the same at any age.
        const [lx, lz, tall] = [[0.2, -0.12, 2.9], [0.16, 0.08, 2.7], [0.2, -0.12, 2.6]][kind];
        for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y / tall, o = Math.hypot(p.getX(i) - lx * k * k, p.getZ(i) - lz * k * k); if (y > 0.35 && y < 1.45 && o > 0.056 && o < 0.16) strips++; }
        return { bare, tone: tones.length ? tones.reduce((x, y) => x + y, 0) / tones.length : dull, strips, tris: ix.count / 3 };
      });
      for (let k = 1; k < at.length; k++) {
        expect(at[k].tone, `duller, kind ${kind} at ${k}`).toBeLessThan(at[k - 1].tone); expect(at[k].bare, `less of it bare, kind ${kind} at ${k}`).toBeLessThan(at[k - 1].bare);
        expect(at[k].strips, `no more strips, kind ${kind} at ${k}`).toBeLessThanOrEqual(at[k - 1].strips); expect(at[k].tris).toBeLessThan(2000);
      }
      expect(at[1].strips, `fewer strips, kind ${kind}`).toBeLessThan(at[0].strips); expect(at[3].strips).toBeLessThan(at[1].strips);
      expect(at[4].bare, 'healing').toBeLessThan(at[0].bare * 0.5); expect(at[4].bare, 'still to be read').toBeGreaterThan(at[0].bare * 0.08);
    }
  });

  it('are drawn at the age they are', () => {
    const M = new CampMats({} as Textures); let found = 0;
    const g0 = at('rubs', 20); for (let c = 0; c < chunks(g0) && found < 2; c++) {
      const [r] = rubsIn(g0, c).filter((q) => q.age === 0); if (!r) continue;
      const shape = (day: number) => { const g = at('rubs', day), rubs = new Rubs(g, M, () => 1); g.s.x = r.x + 1; g.s.y = r.y; rubs.update(); const o = rubs.group.children.find((q) => Math.hypot(q.position.x - r.x * 2, q.position.z - r.y * 2) < 0.01), age = rubsIn(g, c).find((q) => q.x === r.x && q.y === r.y)?.age; return { n: o && (o.children[0] as THREE.Mesh).geometry.attributes.position.count, age }; };
      const early = shape(23), late = shape(28); if (!early.n || !late.n || early.age === late.age) continue; found++;
      expect(late.age!).toBeGreaterThan(early.age!); expect(late.n).not.toBe(early.n);
    }
    expect(found).toBeGreaterThan(0);
  });

  it('are drawn only near you, few at a time', () => {
    const g = at('rubs', 20), M = new CampMats({} as Textures), rubs = new Rubs(g, M, () => 1); let most = 0;
    for (let c = 0; c < chunks(g); c++) {
      const [r] = rubsIn(g, c); if (!r) continue;
      g.s.x = r.x + 1; g.s.y = r.y; rubs.update(); const shown = rubs.group.children.filter((o) => o.visible); most = Math.max(most, shown.length);
      expect(shown.some((o) => Math.hypot(o.position.x - r.x * 2, o.position.z - r.y * 2) < 0.01), 'the one beside you').toBe(true); for (const o of shown) expect(Math.hypot(o.position.x - g.s.x * 2, o.position.z - g.s.y * 2)).toBeLessThan(34);
    }
    expect(most).toBeGreaterThan(0); expect(most).toBeLessThanOrEqual(8);
    rubs.dispose();
  });
});

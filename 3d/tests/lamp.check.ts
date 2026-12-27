/** The fat lamp (#273): where it stands in each shelter, its flame, the light it gives, and what shows of it from outside. Looks only. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { Camp } from '../src/camp';
import { BODY } from '../src/eye';
import type { Puffs } from '../src/fx';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { Room, RoomMats } from '../src/room';

type Kind = 'cabin' | 'aframe' | 'debris';
const KINDS: Kind[] = ['cabin', 'aframe', 'debris'], NIGHT = 45 * 1440 + 22 * 60, DAY = 45 * 1440 + 12 * 60;
const land = { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, plants = { spots: new Map(), touch() {} } as unknown as Plants, none = { add() {} } as unknown as Puffs;
interface Own { lamp: THREE.PointLight; fireLight: THREE.PointLight; hemi: THREE.HemisphereLight; stuff: THREE.Group; wick: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> } }

const home = (type: Kind, o: { owned?: boolean; lit?: boolean; fire?: boolean; at?: number; wear?: number; shut?: boolean } = {}) => {
  const g = new Game(newGame('lamp', 0, [])), x = Math.floor(g.s.x), y = Math.floor(g.s.y); g.s.minute = o.at ?? NIGHT;
  g.s.inv = { ...(o.owned === false ? {} : { lamp: 1 }), trailmix: 1, pemmican: 1, bars: 1, flour: 1, bannock: 1, log: 12, stick: 8 }; g.s.kit = ['axe', 'saw', 'bow', 'line', 'shovel', 'pot', 'journal', 'pad', 'bag', 'blanket'];
  if (o.lit) g.s.lampUntil = g.s.minute + 300;
  const st = { id: 900, type, x, y, progress: 9999, built: true, fuel: 0, lastCheck: 0, wear: o.wear, doorShut: o.shut } as Structure, fire = { id: 950, type: 'campfire', x, y, progress: 99, built: true, fuel: 200, lastCheck: g.s.minute } as Structure;
  g.s.structures = o.fire ? [st, fire] : [st]; return { g, st, fire };
};
const come = (type: Kind, o: Parameters<typeof home>[1] = {}) => {
  const h = home(type, o), camp = new Camp(h.g, land, plants, {} as Textures), mats = new RoomMats({} as Textures), room = new Room(h.g, h.st, camp.mats, {} as Textures, mats), own = room as unknown as Own;
  const stay = (secs = 1.5) => { for (let i = 0; i < secs * 30; i++) room.update(1 / 30); room.scene.updateMatrixWorld(true); }; stay(0.1);
  /** The lamp and what it stands on, and its stone alone. */
  const stands = () => own.stuff.getObjectByName('lamp') ?? null, stone = () => stands()?.children.find((m) => (m as THREE.Mesh).material === camp.mats.cut) as THREE.Mesh | undefined;
  /** How strongly its flame shows, and where the foot of that is. */
  const burns = () => own.wick.mesh.material.uniforms.k.value as number, foot = () => own.wick.mesh.getWorldPosition(new THREE.Vector3());
  return { ...h, camp, mats, room, own, stay, stands, stone, burns, foot };
};
const points = (o: THREE.Object3D) => { const out: THREE.Vector3[] = []; o.updateWorldMatrix(true, true); o.traverse((c) => { const m = c as THREE.Mesh; if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(p as THREE.BufferAttribute, i).applyMatrix4(m.matrixWorld)); }); return out; };
/** How far inside the walls and the roof a place is, metres (less than 0 is through them), and half the width of the bed and where it lies, as the rooms are laid out. */
const inside: Record<Kind, (p: THREE.Vector3) => number> = {
  cabin: (p) => Math.min(2.2 - Math.abs(p.x), 2 - Math.abs(p.z)),
  aframe: (p) => Math.min((1.6 * (1 - p.y / 2.3) - Math.abs(p.x)) * 0.82, 1.8 - Math.abs(p.z)),
  debris: (p) => { const top = 1.2 - 0.85 * (1.5 - p.z) / 3; return Math.min((1.15 * (1 - p.y / top) - Math.abs(p.x)) * 0.6, 1.5 - Math.abs(p.z)); },
};
const BED: Record<Kind, [number, number, number, number]> = { cabin: [0.92, 1.78, -1.71, 0.21], aframe: [-0.86, 1.06, -1.43, -0.57], debris: [-0.33, 0.53, -1.36, 0.56] };
const FIRE: Record<Kind, [number, number]> = { cabin: [-1.35, -1.2], aframe: [0, 0.55], debris: [0, 1.75] }, FRONT: Record<Kind, number> = { cabin: 2, aframe: 1.8, debris: 1.5 };

describe('the fat lamp in a shelter (#273)', () => {
  it.each(KINDS)('stands in a %s on something that stands on the floor: clear of the fire, the bed, the walls and the way in', (kind) => {
    const c = come(kind), all = points(c.stands()!), box = new THREE.Box3().setFromPoints(all), stone = new THREE.Box3().setFromPoints(points(c.stone()!)), under = new THREE.Box3().setFromPoints(points(c.stands()!.children.find((m) => m !== c.stone())!));
    expect(box.min.y, 'on the floor').toBeLessThan(0.002); expect(box.min.y).toBeGreaterThan(-0.06);
    expect(stone.min.y, 'the stone lies on what is under it').toBeLessThanOrEqual(under.max.y + 0.001); expect(stone.min.y).toBeGreaterThan(under.max.y - 0.03); expect(stone.max.y).toBeGreaterThan(under.max.y + 0.03);
    for (const k of ['x', 'z'] as const) { expect(stone.min[k], 'and none of it hangs over').toBeGreaterThan(under.min[k] - 0.02); expect(stone.max[k]).toBeLessThan(under.max[k] + 0.02); }
    const s = stone.getSize(new THREE.Vector3()); expect(Math.max(s.x, s.z), 'a flat stone a hand can carry').toBeLessThan(0.3); expect(Math.min(s.x, s.z)).toBeGreaterThan(0.12); expect(s.y).toBeLessThan(0.1);
    for (const p of all) expect(inside[kind](p), `${p.toArray().map((v) => v.toFixed(2))}`).toBeGreaterThan(0.015);
    const [x0, x1, z0, z1] = BED[kind]; expect(box.max.x < x0 || box.min.x > x1 || box.max.z < z0 || box.min.z > z1, 'off the bed').toBe(true);
    const mid = box.getCenter(new THREE.Vector3()), [fx, fz] = FIRE[kind]; expect(Math.hypot(mid.x - fx, mid.z - fz)).toBeGreaterThan(0.95);
    for (let z = FRONT[kind]; z > 0; z -= 0.1) expect(Math.hypot(Math.max(0, box.min.x, -box.max.x), Math.max(0, box.min.z - z, z - box.max.z)), 'you walk in past it').toBeGreaterThan(0.4);
    // By the bed, where you'd sit up; and its flame has air over it.
    expect(Math.min(Math.abs(mid.x - x0), Math.abs(mid.x - x1), Math.abs(mid.z - z0), Math.abs(mid.z - z1))).toBeLessThan(0.45);
    const tip = c.foot(); expect(tip.y).toBeGreaterThan(under.max.y); expect(stone.containsPoint(tip.clone().setY(stone.max.y - 0.001)), 'over the stone').toBe(true); tip.y += 0.2; expect(inside[kind](tip)).toBeGreaterThan(0.05); c.room.dispose();
  });

  it('is there once you own one, lit or not, and only then', () => {
    for (const kind of KINDS) { const c = come(kind, { owned: false }); expect(c.stands()).toBe(null); expect(c.burns()).toBe(0); c.g.s.inv.lamp = 1; c.stay(0.1); expect(c.stands()).not.toBe(null); expect(c.burns(), 'made, not lit').toBe(0); c.room.dispose(); }
    // One that's gone gives no light, whatever the clock says.
    const c = come('cabin', { owned: false, lit: true }); c.stay(); expect(c.burns()).toBe(0); expect(c.own.lamp.color.b).toBeGreaterThan(c.own.lamp.color.r); c.room.dispose();
  });

  it.each(KINDS)('lit, in a %s it burns and lights its corner with a warm light, and the headlamp is off; when the tallow is gone so is all that', (kind) => {
    const c = come(kind, { lit: true }); c.stay(); const L = c.own.lamp, foot = c.foot(), at = L.position; expect(c.burns()).toBeGreaterThan(0.9);
    expect(L.intensity).toBeGreaterThan(1); expect(L.color.r).toBeGreaterThan(L.color.b * 1.6); expect(Math.hypot(at.x - foot.x, at.z - foot.z), 'from the lamp, not from your brow').toBeLessThan(0.12); expect(at.y - foot.y).toBeGreaterThan(0); expect(at.y - foot.y).toBeLessThan(0.35);
    c.g.s.minute = c.g.s.lampUntil! + 1; c.stay(3); expect(c.burns()).toBe(0); expect(L.color.b, 'your headlamp again').toBeGreaterThan(L.color.r); expect(L.intensity).toBeGreaterThan(3); expect(L.position.x).toBeCloseTo(c.room.pos.x, 5); expect(L.position.y).toBeCloseTo(1.6, 5);
    // And lit again while you sit there.
    c.g.s.lampUntil = c.g.s.minute + 300; c.stay(); expect(c.burns()).toBeGreaterThan(0.9); expect(L.color.r).toBeGreaterThan(L.color.b * 1.6); c.room.dispose();
  });

  it('burns already as you come in, and is lit and goes out within a second or so, never with the headlamp shining from it or its light from your brow', () => {
    const c = come('cabin', { lit: true }); expect(c.burns()).toBeGreaterThan(0.9); c.room.dispose();
    const d = come('cabin'), L = d.own.lamp; d.stay(); expect(L.intensity).toBeGreaterThan(3); d.g.s.lampUntil = d.g.s.minute + 1; let half = 0;
    for (let i = 0; i < 90; i++) { if (i === 45) d.g.s.minute += 2; d.room.update(1 / 30); const k = d.burns(); if (k > 0.05 && k < 0.95) half++; const warm = L.color.r > L.color.b, there = Math.abs(L.position.y - 1.6) > 0.3; expect(warm, `frame ${i}`).toBe(there); }
    expect(half, 'it catches, and dies down').toBeGreaterThan(8); d.room.dispose();
  });

  it('is a calmer and a smaller light than the hearth\'s, and burns beside it', () => {
    const c = come('cabin', { lit: true, fire: true }); c.stay(); const lamp: number[] = [], fire: number[] = [];
    for (let i = 0; i < 300; i++) { c.room.update(1 / 30); lamp.push(c.own.lamp.intensity); fire.push(c.own.fireLight.intensity); }
    const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length, sway = (a: number[]) => (Math.max(...a) - Math.min(...a)) / mean(a);
    expect(mean(lamp)).toBeGreaterThan(1); expect(mean(lamp)).toBeLessThan(mean(fire) * 0.6); expect(sway(lamp)).toBeGreaterThan(0.002); expect(sway(lamp)).toBeLessThan(0.05); c.room.dispose();
  });

  it('throws a little warm light about the room, and warms nothing: the frost and the cold are as they were', () => {
    for (const kind of KINDS) {
      const c = come(kind, { lit: true }), d = come(kind); c.stay(); d.stay(); const gold = (h: THREE.HemisphereLight) => h.intensity * (h.color.r - h.color.b);
      expect(gold(c.own.hemi)).toBeGreaterThan(gold(d.own.hemi) + 0.01); expect(c.room.air).toBe(d.room.air); expect(c.mats.frost.value).toBeCloseTo(d.mats.frost.value, 5); c.room.dispose(); d.room.dispose();
    }
  });

  it('leans in a draft with the hearth\'s flames, a little', () => {
    const c = come('cabin', { lit: true }), u = c.own.wick.mesh.material.uniforms; expect(u.uWind).toBe(c.mats.draft); expect(u.blow.value).toBe(c.mats.blow); c.room.dispose();
  });

  it('asks for no light and no shader the room hadn\'t: not when it is made in there, nor lit, nor out again', () => {
    for (const kind of KINDS) {
      const c = come(kind, { owned: false }), lights = () => { const l: string[] = []; c.room.scene.traverse((o) => { const q = o as THREE.Light; if (q.isLight && q.visible) l.push(`${q.type}${q.castShadow}`); }); return l.sort().join(); };
      const drawn = () => { const m = new Set<THREE.Material>(); c.room.scene.traverseVisible((o) => { const q = o as THREE.Mesh; if (q.isMesh || (o as THREE.Points).isPoints) m.add(q.material as THREE.Material); }); return m; };
      const was = drawn(), had = lights(); for (const step of [() => { c.g.s.inv.lamp = 1; }, () => { c.g.s.lampUntil = c.g.s.minute + 300; }, () => { c.g.s.minute += 400; }]) { step(); c.stay(); expect(lights()).toBe(had); for (const m of drawn()) expect(was.has(m), `${kind}: ${m.type}`).toBe(true); }
      c.room.dispose();
    }
  });

  it('you don\'t walk through it, and it keeps you from nothing: the bed, the hearth and the door are as near as they were', () => {
    const c = come('cabin'), d = come('cabin', { owned: false }), at = c.foot(); let near = 9;
    for (const r of [c.room, d.room]) { r.pos.x = 0; r.pos.z = 1.6; }
    const go = (x: number, z: number) => { for (let i = 0; i < 240; i++) for (const r of [c.room, d.room]) { const dx = x - r.pos.x, dz = z - r.pos.z; if (Math.hypot(dx, dz) > 0.03) r.walk(dx, dz, 1, 1 / 30); if (r === c.room) near = Math.min(near, Math.hypot(r.pos.x - at.x, r.pos.z - at.z)); } return Math.hypot(c.room.pos.x - d.room.pos.x, c.room.pos.z - d.room.pos.z); };
    expect(go(-0.7, -0.6), 'to the hearth').toBeLessThan(0.05); expect(go(0.85, -0.5), 'to the bed').toBeLessThan(0.05); expect(go(0, 1.6), 'to the door').toBeLessThan(0.05); go(at.x, at.z); expect(near).toBeGreaterThan(0.25); expect(Math.abs(c.room.pos.z)).toBeLessThanOrEqual(1.7); c.room.dispose(); d.room.dispose();
  });
});

describe('its light from outside (#273)', () => {
  const out = (kind: Kind, o: Parameters<typeof home>[1] = {}) => {
    const h = home(kind, o), camp = new Camp(h.g, land, plants, {} as Textures); camp.refresh(); camp.animate(0, h.g.s.minute === DAY ? 0 : 1, none, none);
    /** The brightest corner of what's lit from within, in all the camp: at the cabin's window alone, or anywhere. */
    const seen = (window = false) => { let top = 0; camp.group.traverse((q) => { const m = q as THREE.Mesh; if (!m.isMesh || (m.material !== camp.mats.void && !(m.material === camp.mats.seam && camp.mats.seam.visible))) return; const c = m.geometry.attributes.color, p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (!window || Math.abs(p.getX(i) - 1.4) < 0.32 && Math.abs(p.getY(i) - 1.25) < 0.26) top = Math.max(top, c.getX(i)); }); return top; };
    return { ...h, camp, seen, glows: () => camp.glows() };
  };

  it('shows warm at a cabin\'s window, fainter than a fire does, and only while it\'s lit in there', () => {
    const c = out('cabin', { lit: true, shut: true }), dark = out('cabin', { shut: true }).seen(true), fire = out('cabin', { fire: true, shut: true }).seen(true);
    expect(c.seen(true)).toBeGreaterThan(dark + 0.1); expect(c.seen(true)).toBeLessThan(fire * 0.8); c.g.s.minute = c.g.s.lampUntil! + 1; c.camp.refresh(); expect(c.seen(true)).toBeCloseTo(dark, 5); expect(out('cabin', { lit: true, owned: false, shut: true }).seen(true)).toBeCloseTo(dark, 5);
  });

  it('stays in the shelter it was lit in when you step out and off, and goes with you to another', () => {
    const c = out('cabin', { lit: true, shut: true }), had = c.seen(true); const [x, y] = [c.g.s.x, c.g.s.y]; c.g.s.x += 6; c.camp.refresh(); expect(c.g.shelterHere()).toBe(null); expect(c.seen(true)).toBe(had); expect(c.glows().length).toBe(1);
    c.g.s.structures.push({ ...c.st, id: 901, type: 'aframe', x: c.st.x + 6 } as Structure); c.camp.refresh(); expect(c.g.shelterHere()?.id).toBe(901); expect(c.seen(true)).toBeLessThan(had * 0.5); expect(c.glows().length).toBe(1); c.g.s.x = x; c.g.s.y = y;
  });

  it('falls on the snow before a cabin and lights the inside of an A-frame, a good deal less than a fire; with a fire in, by day or with none lit it adds nothing', () => {
    for (const kind of ['cabin', 'aframe'] as const) {
      const lamp = out(kind, { lit: true }).glows(), fire = out(kind, { fire: true }).glows(); expect(lamp.length).toBe(1); expect(fire.length).toBe(1); expect(lamp[0].power).toBeLessThan(fire[0].power * 0.4); expect(lamp[0].flicker).toBeLessThan(fire[0].flicker * 0.5);
      expect(out(kind, { lit: true, fire: true }).glows()).toEqual(fire); expect(out(kind).glows()).toEqual([]); expect(out(kind, { lit: true, at: DAY }).glows(), 'by day').toEqual([]);
    }
    expect(out('cabin', { lit: true, shut: true }).glows()[0].power).toBeLessThan(out('cabin', { lit: true }).glows()[0].power);
  });

  it('shows on the boughs at the back of an A-frame and on the ground by it, all of it within its two slopes, brightest by the lamp', () => {
    const c = out('aframe', { lit: true }), { near, far } = BODY.aframe; let back = 0, ground = 0, widest = -9; const at = { k: 0, x: 0 };
    c.camp.group.traverse((q) => { const m = q as THREE.Mesh; if (!m.isMesh || m.material !== c.camp.mats.void) return; const p = m.geometry.attributes.position, k = m.geometry.attributes.color; for (let i = 0; i < p.count; i++) {
      const [x, y, z, b] = [p.getX(i), p.getY(i), p.getZ(i), k.getX(i)]; widest = Math.max(widest, Math.abs(x) - 1.6 * (1 - y / 2.35)); expect(z).toBeLessThan(-near); expect(z).toBeGreaterThan(-far);
      if (z < -far + 0.5) { back = Math.max(back, b); if (b > at.k) { at.k = b; at.x = x; } } else if (y < 0.1) ground = Math.max(ground, b); } });
    expect(back).toBeGreaterThan(0.06); expect(ground).toBeGreaterThan(0.1); expect(widest).toBeLessThan(0.001); expect(at.x).toBeLessThan(-0.4); expect(out('aframe').seen()).toBe(0);
  });

  it('comes out at a worn cabin\'s seams, fainter than firelight', () => {
    const seams = (o: Parameters<typeof home>[1]) => { const c = out('cabin', { wear: 80, ...o }); let sum = 0; c.camp.group.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh && m.material === c.camp.mats.seam) { const k = m.geometry.attributes.color; for (let i = 0; i < k.count; i++) sum += k.getX(i); } }); return sum; };
    expect(seams({})).toBe(0); expect(seams({ lit: true })).toBeGreaterThan(0); expect(seams({ lit: true })).toBeLessThan(seams({ fire: true }) * 0.6); expect(seams({ lit: true, wear: 10 })).toBe(0); expect(seams({ lit: true, fire: true })).toBeCloseTo(seams({ fire: true }), 5);
  });

  it('doesn\'t have the cabin built again to be lit or to go out', () => {
    const c = out('cabin', { shut: true }), logs = () => { let m: THREE.BufferGeometry | null = null; c.camp.group.traverse((q) => { if ((q as THREE.Mesh).material === c.camp.mats.wood.mat) m = (q as THREE.Mesh).geometry; }); return m; }, was = logs();
    expect(was).not.toBe(null); c.g.s.lampUntil = c.g.s.minute + 300; c.camp.refresh(); expect(c.seen(true)).toBeGreaterThan(0.1); expect(logs()).toBe(was); c.g.s.minute += 400; c.camp.refresh(); expect(logs()).toBe(was);
  });
});

/** What you wear and carry, as it's seen: what hangs on the pack and where it is meanwhile, the coat undone, the wood that stays by you, and the snow on your knees. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import { begin, lastsFor, type Hands } from '../src/acts';
import { ACTS, PROPS, actFor, type Job } from '../src/acts/index';
import { clockAt } from '../src/acts';
import { lifting } from '../src/carry';
import type { Patch } from '../src/contact';
import { REST } from '../src/hold';
import { jobSpot } from '../src/hunt3d';
import { BONE, BONES } from '../src/figure';
import { U } from '../src/kit';
import { loadModel, model } from '../src/models';
import { Person, type PersonState } from '../src/people';
import { Slung } from '../src/slung';
import { sweater, undone } from '../src/undone';
import { caked, type GarbU } from '../src/worn';

vi.hoisted(() => { const page = globalThis as unknown as Record<string, unknown>; page.window = { innerWidth: 800, innerHeight: 600, addEventListener() {}, setTimeout: () => 1, clearTimeout() {} }; page.document ??= { addEventListener() {} }; page.matchMedia ??= () => ({ matches: false }); });
const game = (kit: string[] = []) => { const g = new Game(newGame('slung', 0, kit)); g.s.inv = {}; g.s.heaps = []; g.s.at = null; g.s.structures = []; return g; };
const still: PersonState = { stride: null, speed: 0 }, DT = 1 / 30;
/** Someone at a job, `each` frame of it. */
const doing = (p: Person, name: string, st: Partial<PersonState>, each: (ms: number) => void, ms = 2000) => { const d = begin(name, ACTS[name], ms); for (let t = 0; t < lastsFor(d); t += DT * 1000) { p.update(DT, 5000 + t, { ...still, ...st, act: { doing: d, ms: t } }); each(t); } };
beforeAll(() => { vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); });

describe('what hangs on the pack', () => {
  it("isn't there while it's in your hand, and is again after; and indoors it's by the wall", () => {
    const g = game(['axe', 'bow']), p = new Person('you'), s = new Slung(), hung = () => (p as unknown as { slung: Map<string, { o: THREE.Object3D }> }).slung, there = (k: string) => !!hung().get(k)?.o.visible;
    for (let i = 0; i < 30; i++) { p.update(DT, i * 33, still); s.wear(g, p, DT, false); }
    expect(there('axe') && there('bow')).toBe(true); let held = 0; doing(p, 'fell-axe', {}, () => { s.wear(g, p, DT, false); if (p.holds('axe') === 1) held++; expect(there('axe')).toBe(p.holds('axe') < 1); expect(there('bow')).toBe(true); }); expect(held).toBeGreaterThan(20);
    for (let i = 0; i < 150; i++) { p.update(DT, 9000 + i * 33, still); s.wear(g, p, DT, false); } expect(there('axe')).toBe(true);
    doing(p, 'hunt', {}, () => { s.wear(g, p, DT, false); expect(there('bow')).toBe(p.holds('gather-riser#1') < 1); }); s.wear(g, p, DT, true); expect(hung().has('axe') || hung().has('bow')).toBe(false); expect(hung().has('quiver')).toBe(true); p.dispose();
  });
});

describe('nothing on the pack goes through anything', () => {
  /** Every edge of what's hung as `k` that meets a face of what's carried (logs on the shoulder, a food bag and a hide tied on), and how low it reaches. */
  const hung = (p: Person, k: string) => (p as unknown as { slung: Map<string, { o: THREE.Object3D }> }).slung.get(k)!.o, meshes = (o: THREE.Object3D) => { const l: THREE.Mesh[] = []; o.traverse((m) => { if ((m as THREE.Mesh).isMesh) l.push(m as THREE.Mesh); }); return l; };
  const crossed = (p: Person, k: string) => {
    p.root.updateMatrixWorld(true); const load = (p as unknown as { burden: { at: THREE.Group[] } }).burden.at.flatMap(meshes), a = new THREE.Vector3(), b = new THREE.Vector3(), ray = new THREE.Raycaster(); let n = 0; for (const m of load) (m.material as THREE.Material).side = THREE.DoubleSide;
    for (const m of meshes(hung(p, k))) { const P = m.geometry.attributes.position, ix = m.geometry.index, N = ix ? ix.count : P.count, at = (i: number) => (ix ? ix.getX(i) : i); for (let i = 0; i < N; i++) { a.fromBufferAttribute(P, at(i)).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(P, at(i % 3 === 2 ? i - 2 : i + 1)).applyMatrix4(m.matrixWorld).sub(a); const far = b.length(); if (far < 0.004) continue; ray.set(a, b.normalize()); ray.far = far; if (ray.intersectObjects(load).length) n++; } }
    return n;
  };
  it("a load on your shoulder, or tied on a full pack, has the bow slantwise out of its way", () => {
    for (const [pack, logs] of [[0.4, 1], [0.6, 4], [1, 0]] as const) {
      const g = game(['axe', 'bow', 'saw']), p = new Person('you'), s = new Slung(), bears = { load: 0.4, pack, logs: Array<string>(logs).fill('log') }; g.s.gear.arrows = 6;
      for (let i = 0; i < 90; i++) { p.update(DT, i * 33, { ...still, bears, laden: 0.4 }); s.wear(g, p, DT, false); } for (const k of ['bow', 'saw', 'axe', 'quiver']) expect(crossed(p, k), `${k}, ${logs} logs, pack ${pack}`).toBe(0); p.dispose();
    }
  }, 30000);
  it('set down, what hangs on it stands on the ground; and the axe comes from there to your hip, not up out of the earth', () => {
    const g = game(['axe', 'bow', 'saw']), p = new Person('you'), s = new Slung(), v = new THREE.Vector3(); let low = 9, moving = 0; for (let i = 0; i < 20; i++) { p.update(DT, i * 33, still); s.wear(g, p, DT, false); }
    doing(p, 'rub-axe', {}, () => { s.wear(g, p, DT, false); p.root.updateMatrixWorld(true); if (p.holds('axe') > 0.4 && p.holds('axe') < 1) moving++; for (const k of ['bow', 'axe', 'saw']) if (hung(p, k).visible) for (const m of meshes(hung(p, k))) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i += 2) low = Math.min(low, v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).y); } });
    expect(moving).toBeGreaterThan(0); expect(low).toBeGreaterThan(-0.03); p.dispose();
  });
});

describe('the coat undone', () => {
  it('ends each act just as it then is, and never jumps on the way', () => {
    for (const [act, from, to] of [['coat-open', 0, 1], ['coat-close', 1, 0]] as const) {
      const d = begin(act, ACTS[act], 700), end = lastsFor(d); expect(undone(!!from, act, 0)).toBe(from); expect(undone(!!from, act, end - 20)).toBeCloseTo(to, 5);
      for (let t = 0, was: number = from; t <= end; t += 16) { const k = undone(!!from, act, t); expect(Math.abs(k - was)).toBeLessThan(0.09); was = k; }
    }
    expect(undone(true, 'eat-jerky', 300)).toBe(1); expect(undone(false, '', 0)).toBe(0);
  });
  it('shows a sweater that lies inside the coat, bends with it, and is drawn as part of it', async () => {
    await loadModel('survivor'); const g = model('survivor')!.groups.get('cloth')!, had = g.corners; sweater(g); sweater(g);
    const mine = g.parts.filter((p) => p.name === 'sweater'); expect(mine).toHaveLength(1); const [w] = mine; expect(w.at).toBe(had); expect(g.corners).toBe(had + w.corners); expect(w.corners).toBeLessThan(220);
    for (const a of [...Object.values(g.attributes), ...g.morphs?.position ?? []]) expect(a.count).toBe(g.corners);
    const P = g.attributes.position, W = g.attributes.skinWeight; for (let i = w.at; i < w.at + w.corners; i++) { expect(P.getZ(i)).toBeGreaterThan(-0.15); expect(P.getY(i)).toBeLessThan(1.56); expect(W.getX(i) + W.getY(i) + W.getZ(i) + W.getW(i)).toBeCloseTo(1, 1); }
    for (const list of w.index) for (const i of list) expect(i >= w.at && i < g.corners).toBe(true);
  });
});

describe('what you carry stays what you carry', () => {
  const job = (id: string, g: Game, label = '') => { const j: Job = { id, label, inside: false, has: (k) => g.has(k), load: lifting(g, id) }; return actFor(j)!; };
  const props = (name: string) => { const d = begin(name, ACTS[name], 1800), out = new Set<string>(); for (let t = 0; t < lastsFor(d); t += 40) { const x: Hands = { tool: null, held: [NaN, NaN], props: [] }; ACTS[name].pose({ ...REST }, clockAt(d, t), x); for (const q of x.props) out.add(q.what); } return [...out].sort(); };
  it('takes up and puts down as many logs as there are, of their kind', () => {
    const g = game(); g.s.at = { x: g.tx, y: g.ty }; g.s.inv = { log: 1, green_birch: 1 };
    const up = job('shoulder-wood', g); expect(props(up)).toEqual(['camp-log-green_birch-1', 'camp-log-log-0']);
    g.s.heft = 'wood'; expect(props(job('unshoulder', g, 'Put the wood back on the pile'))).toEqual(['camp-log-green_birch-1', 'camp-log-log-0']);
    delete g.s.heft; g.s.at = null; const down = job('setdown', g); expect(down).toContain('camp-ease:'); expect(props(down)).toHaveLength(2);
    g.s.inv = { log: 40 }; expect(lifting(g, 'shoulder-wood').logs).toHaveLength(4);
    g.s.inv = { hide: 2 }; expect(props(job('shoulder', g))).toEqual(['camp-hide']); g.s.inv = { meat_dried: 900 }; expect(props(job('shoulder', g))).toEqual(['camp-sack']); g.s.inv = { pitch: 2 }; expect(props(job('shoulder', g))).toEqual([]);
    // Told nothing of it, or only how many, it still has something to show; and every log it asks for can be made.
    expect(actFor({ id: 'shoulder-wood', inside: false, has: () => false })).toBe('camp-hoist'); expect(props(actFor({ id: 'shoulder-wood', inside: false, has: () => false, load: { logs: 2, hide: false, meat: false } })!)).toHaveLength(2);
    for (const k of ['log', 'green_birch', 'green_spruce']) for (const i of [0, 1, 2, 3]) expect(PROPS[`camp-log-${k}-${i}`]).toBeTypeOf('function');
  });
  it('is on your shoulder through a bite, beside you on the ground through a job, and back up after', () => {
    const p = new Person('you'), bears = { load: 0.5, pack: 0.4, logs: ['log', 'green_birch'] }, st = { bears, laden: 0.4 }, A = (p as unknown as { burden: { logs: THREE.Group | null } }).burden, at = new THREE.Vector3();
    const high = () => { p.root.updateMatrixWorld(true); return A.logs!.getWorldPosition(at).y; };
    for (let i = 0; i < 20; i++) p.update(DT, i * 33, { ...still, ...st }); const up = high(); expect(up).toBeGreaterThan(0.8);
    doing(p, 'eat-jerky', st, () => expect(high()).toBeGreaterThan(0.8)); let low = 9; doing(p, 'camp-write', st, () => { low = Math.min(low, high()); }); expect(low).toBeCloseTo(-0.205, 2);
    for (let i = 0; i < 150; i++) p.update(DT, 9000 + i * 33, { ...still, ...st }); expect(high()).toBeCloseTo(up, 1); p.dispose();
  });
  it("lies where it lies when a job uses some of it up, and isn't taken up till your hands are down at it", () => {
    const p = new Person('you'), A = (p as unknown as { burden: { logs: THREE.Group | null; laid: number } }).burden, fists = (p as unknown as { fists: { at: THREE.Vector3 }[] }).fists, at = new THREE.Vector3(), st = (n: number) => ({ bears: { load: 0.5, pack: 0.4, logs: Array<string>(n).fill('log') }, laden: 0.4 }), high = () => { p.root.updateMatrixWorld(true); return A.logs!.getWorldPosition(at).y; };
    for (let i = 0; i < 20; i++) p.update(DT, i * 33, { ...still, ...st(3) }); doing(p, 'camp-wash', st(3), () => {}); expect(high()).toBeLessThan(0); p.update(DT, 9000, { ...still, ...st(2) }); expect(high()).toBeLessThan(0);
    let seen = 0; for (let i = 0; i < 120; i++) { p.update(DT, 9033 + i * 33, { ...still, ...st(2) }); if (A.laid < 0.85 && A.laid > 0.5) { seen++; high(); const near = Math.min(...fists.map((f) => { const l = A.logs!.worldToLocal(at.copy(f.at)); return Math.hypot(l.x + 0.27, l.y - 0.25); })); expect(near).toBeLessThan(0.36); } } expect(seen).toBeGreaterThan(3); expect(high()).toBeGreaterThan(0.8); p.dispose();
  });
  it('is where the heap is, or the woodpile; and a hide is worked at from its bare side', () => {
    const g = game(), pile = (n: string) => (n === 'wood' ? { x: g.s.x * 2 + 1, z: g.s.y * 2 } : n === `heap${g.tx},${g.ty}` ? { x: g.s.x * 2, z: g.s.y * 2 + 2 } : null); g.s.at = { x: g.tx, y: g.ty };
    expect(jobSpot(g, 'shoulder-wood', null, pile)!.x).toBeCloseTo(g.s.x + 0.5); expect(jobSpot(g, 'shoulder', null, pile)!.y).toBeCloseTo(g.s.y + 1); expect(jobSpot(g, 'shoulder', null, () => null)).toBeNull();
    g.s.heft = 'wood'; expect(jobSpot(g, 'unshoulder', null, pile)!.x).toBeCloseTo(g.s.x + 0.5); expect(jobSpot(g, 'cure', { x: 4, z: 6, turn: 0.7 })).toEqual({ x: 2, y: 3, turn: 0.7 }); expect(jobSpot(g, 'cook', null, pile)).toBeNull();
  });
});

describe('down on the ground', () => {
  it('a boot up on its ball has its shade under the ball, and a knee and the seat have theirs', () => {
    const p = new Person('you'), dark = (q: Patch) => (q.up ?? 0) < 0.2 && q.dark > 0.55; for (let i = 0; i < 10; i++) p.update(DT, i * 33, still); expect([...p.footing()].filter(dark)).toHaveLength(2);
    let most = 0; doing(p, 'camp-wash', {}, () => { most = Math.max(most, [...p.footing()].filter(dark).length); }); expect(most).toBeGreaterThan(2);
    let seat = false; doing(p, 'camp-write', {}, () => { seat ||= [...p.footing()].some((q) => q.wide > 0.3 && q.dark > 0.6 && (q.up ?? 0) < 0.2); }); expect(seat).toBe(true); p.dispose();
  });
  it('snow cakes on the knee that was in it, and is gone in a minute or two; none in summer or indoors', () => {
    const knees = (snow: number, ground: boolean) => { U.snow.value = snow; const p = new Person('you'); doing(p, 'camp-wash', { ground: ground ? () => 0 : undefined }, () => {}); const k = (p as unknown as { body: { wear: { garb: GarbU } } }).body.wear.garb.uKnee.value.clone(); p.dispose(); U.snow.value = 0; return Math.max(k.x, k.y); };
    expect(knees(1, true)).toBeGreaterThan(0.8); expect(knees(0, true)).toBe(0); expect(knees(1, false)).toBe(0);
    let k = 1; for (let t = 0; t < 46; t++) k = caked(k, 1, false, true, false); expect(k).toBe(0); expect(caked(1, 30, false, false, false)).toBeGreaterThan(0.6);
  });
});

describe('what hangs on the pack as it is made', () => {
  const hung = (p: Person, k: string) => (p as unknown as { slung: Map<string, { o: THREE.Object3D }> }).slung.get(k)!.o, meshes = (o: THREE.Object3D) => { const l: THREE.Mesh[] = []; o.traverse((m) => { if ((m as THREE.Mesh).isMesh) l.push(m as THREE.Mesh); }); return l; };
  it('lies over it all, and through none of it: the pocket, the lid, the bedroll; the pack full or all but empty', async () => {
    await loadModel('survivor'); await loadModel('tools');
    const cloth = model('survivor')!.groups.get('cloth')!, pos = cloth.attributes.position, at = BONES[BONE.pack].at, tris: number[][] = [];
    for (const q of cloth.parts) if (['pack', 'lid', 'bedroll'].includes(q.name)) for (let i = 0; i < q.index[0].length; i += 3) tris.push([0, 1, 2].flatMap((k) => { const c = q.index[0][i + k]; return [pos.getX(c) - at.x, pos.getY(c) - at.y, pos.getZ(c) - at.z]; }));
    /** How far out the pack reaches at a place on its back: nothing that hangs there may be further in. */
    const back = (x: number, y: number) => { let z = -9; for (const t of tris) { const d = (t[4] - t[7]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[1] - t[7]), a = ((t[4] - t[7]) * (x - t[6]) + (t[6] - t[3]) * (y - t[7])) / d, b = ((t[7] - t[1]) * (x - t[6]) + (t[0] - t[6]) * (y - t[7])) / d; if (a >= 0 && b >= 0 && a + b <= 1) z = Math.max(z, a * t[2] + b * t[5] + (1 - a - b) * t[8]); } return z; };
    for (const pack of [0, 0.45, 1]) for (const kit of [['axe', 'saw'], ['hatchet', 'saw']]) {
      const g = game(kit), p = new Person('you'), s = new Slung(), v = new THREE.Vector3(); for (let i = 0; i < 120; i++) { p.update(DT, i * 33, { ...still, bears: { load: 0.2, pack, logs: [] } }); s.wear(g, p, DT, false); } p.root.updateMatrixWorld(true); let most = 0, seen = 0;
      for (const k of kit) for (const m of meshes(hung(p, k))) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i += 3) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); hung(p, k).parent!.worldToLocal(v); const z = back(v.x, v.y); if (z > -9) { seen++; most = Math.max(most, z - v.z); } } }
      expect(seen, kit.join()).toBeGreaterThan(50); expect(most, `${kit.join()}, pack ${pack}`).toBeLessThan(0.004); p.dispose();
    }
  });
});

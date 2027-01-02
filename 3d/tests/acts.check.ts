/**
 * What the survivor does with its hands (src/acts): every movement flows without a jump, asks of the arms only what arms can do, keeps out of the ground,
 * takes no longer than anyone cares to wait, and ends standing at rest. Whatever fails says which act, what of it, and when.
 * One group's acts on their own: `npx vitest run tests/acts.check.ts -t fell`; whether every job in the rules has one: `-t "every job"`.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { beatsIn, begin, clockAt, lastsFor, type Act, type Doing, type Hands, type Put } from '../src/acts';
import { ACTS, PROPS, actFor } from '../src/acts/index';
import { loadActs } from '../src/acts/late';
import { Stuffs } from '../src/acts/stuff';
import { BONE } from '../src/figure';
import { KEYS, REST, type Hold } from '../src/hold';
import { Person } from '../src/people';
import { RECIPES } from '../../src/sim/data';

await loadActs();

/** How far each tool goes from where the right hand has it: to its head, and to its butt, metres. */
const LONG: Record<string, [number, number]> = { axe: [0.672, 0.097], hatchet: [0.363, 0.07], saw: [0.725, 0.046], knife: [0.18, 0.074], chisel: [1.012, 0.42], rod: [1.9, 0.17], stick: [0.47, 0.13], radio: [0.24, 0.05] };
/** The most a thing may change in a second, and the least step that would be seen as a jump: metres for places, radians for turns, and shares of it for the rest. */
interface Pace { fast: number; seen: number }
const P: Record<'hips' | 'turn' | 'foot' | 'sole' | 'knee' | 'share' | 'finger' | 'hand' | 'wrist' | 'tool' | 'swung' | 'slid' | 'prop' | 'rolled', Pace> = {
  hips: { fast: 3.7, seen: 0.012 }, turn: { fast: 14, seen: 0.05 }, foot: { fast: 5.2, seen: 0.02 }, sole: { fast: 16, seen: 0.08 }, knee: { fast: 14, seen: 0.08 }, share: { fast: 16, seen: 0.07 }, finger: { fast: 40, seen: 0.3 },
  hand: { fast: 11, seen: 0.015 }, wrist: { fast: 45, seen: 0.12 }, tool: { fast: 14, seen: 0.02 }, swung: { fast: 60, seen: 0.12 }, slid: { fast: 8, seen: 0.012 }, prop: { fast: 12, seen: 0.02 }, rolled: { fast: 60, seen: 0.15 },
};
/** How far short of the tool it holds a hand may be, metres: a glove's thickness and a bit; of anything else, while you're at it; and as you get down to it or up, when it's only on its way. */
const SHORT = { tool: 0.06, work: 0.07, way: 0.45 };
/** Which of them a number of the Hold's own is. */
const kind = (k: string): Pace | null => (/^p[xyz]$/.test(k) ? P.hips : /^(pyaw|ppitch|proll|lean|twist|roll|nod|turn|tilt|[soei][LR])$/.test(k) ? P.turn : /^f[xyz]/.test(k) ? P.foot : /^f[pa]/.test(k) ? P.sole : /^[kuv][LR]$/.test(k) ? P.knee : /^[gc][LR]$|^off$/.test(k) ? P.share : /^[hw][LR]$/.test(k) ? P.finger : null);
const HELD = KEYS.map((k) => [k, kind(k), /^[gchw][LR]$/.test(k) ? (k[1] === 'L' ? 0 : 1) : -1] as const);
/** An act as it stands `ms` in. */
const posed = (d: Doing, ms: number) => { const h: Hold = { ...REST }, x: Hands = { tool: null, held: [NaN, NaN], props: [] }; d.act.pose(h, clockAt(d, ms), x); return { h, x }; };
/** The shortest showing of an act, leaving and all, as it stands 120 times a second: worked out once, for all that's asked of it. */
let shot: { act: Act; d: Doing; all: ReturnType<typeof posed>[] } | null = null;
function shortest(name: string, act: Act) {
  if (shot?.act === act) return shot;
  const d = begin(name, act, 500), end = lastsFor(d) + act.out; return (shot = { act, d, all: Array.from({ length: Math.ceil(end * 0.12) + 1 }, (_, i) => posed(d, Math.min(end, i / 0.12))) });
}
/** One thing that's followed through an act: where it was at the last look, and how big its last two steps were. `to` says what's wrong with the way it got where it is now, if anything is. */
class Track {
  private x = 0; private y = 0; private z = 0; private a = 0; private b = 0; private run = 0; private last = -2;
  constructor(readonly what: string, readonly pace: Pace) {}
  to(i: number, x: number, y = 0, z = 0): string | null {
    if (!Number.isFinite(x + y + z)) return 'is not a number';
    const far = Math.sqrt((x - this.x) ** 2 + (y - this.y) ** 2 + (z - this.z) ** 2), { a, b } = this; this.run = this.last === i - 1 ? this.run + 1 : 0; this.last = i; this.x = x; this.y = y; this.z = z;
    if (!this.run) return null; this.a = b; this.b = far;
    if (far > this.pace.fast / 120) return `moves ${(far * 120).toFixed(1)} a second`;
    return this.run > 2 && b > this.pace.seen && b > 3 * Math.max(a, far) ? `jumps by ${b.toFixed(3)}` : null; // a step far bigger than the ones on either side of it
  }
  /** The same of a way that something lies, whatever its length. */
  lies(i: number, x: number, y: number, z: number) { const l = Math.sqrt(x * x + y * y + z * z); return this.to(i, x / l, y / l, z / l); }
}
/** Something in a hand or on the ground, as it was at the last look. */
interface Kept { what: string; hand?: 'L' | 'R'; at: readonly number[]; place: Track; lie: Track; top: Track }
const NOWHERE = [0, 0, 0] as const;

const when = (d: Doing, ms: number) => { const c = clockAt(d, ms); return `${Math.round(ms)} ms (${ms < d.into ? `into it, ${c.go.toFixed(2)}` : c.over > 0 ? `leaving, ${c.over.toFixed(2)}` : `stroke ${c.n + 1} of ${c.of}, ${c.u.toFixed(2)}`})`; };
/** Only the first of each kind is told. */
class Faults { private had = new Set<string>(); list: string[] = []; add(key: string, text: string) { if (!this.had.has(key)) { this.had.add(key); this.list.push(text); } } none() { expect(this.list, '\n' + this.list.join('\n') + '\n').toEqual([]); } }

const you = new Person('you'), bones = (you.root.children[0] as THREE.SkinnedMesh).skeleton.bones, DT = 1 / 60; let clock = 0;
const seenOf = you as unknown as { fists: { at: THREE.Vector3 }[]; goal: THREE.Vector3[]; j: Hold; inHand: string | null; grip: number[] };
const step = (act: { doing: Doing; ms: number } | null, dt = DT) => you.update(dt, clock += dt * 1000, { stride: null, speed: 0, act });

for (const [name, act] of Object.entries(ACTS)) describe(name, () => {
  it('flows: nothing jumps, and every number is one', () => {
    const F = new Faults(), short = shortest(name, act), long = begin(name, act, 3200);
    // As short and as long as it's ever shown: the long begins as the short did, so it's followed from the end of its first stroke.
    for (const d of long.of === short.d.of ? [short.d] : [short.d, long]) {
      const from = d === long ? d.into + act.beat * 0.9 : 0, to = lastsFor(d) + act.out;
      const own = HELD.map(([k, pace]) => new Track(k, pace ?? P.wrist)), tools = new Map<string, Track[]>(), free = ['left', 'right'].map((s) => [new Track(`the ${s} hand`, P.hand), new Track(`the ${s} thumb`, P.wrist)]);
      let kept: Kept[] = [];
      for (let i = 0, ms = from; ms <= to; ms = from + ++i * 1000 / 120) {
        const { h, x } = d === long ? posed(d, ms) : short.all[i], T = h as Record<string, number>, tell = (t: Track, wrong: string | null) => { if (wrong) F.add(t.what, `${name}: ${t.what} ${wrong} at ${when(d, ms)}`); };
        const on = [0, 1].map((s) => !!x.tool && !Number.isNaN(x.held[s]));
        // (A hand on a tool is wherever that is: how far it's held out for something else doesn't show, nor how the fingers are.)
        HELD.forEach(([k, pace, s], n) => { if (pace && !(s >= 0 && on[s])) tell(own[n], own[n].to(i, h[k])); else if (!Number.isFinite(h[k])) tell(own[n], 'is not a number'); });
        if (x.tool) {
          const q = x.tool; let t = tools.get(q); if (!t && !LONG[q]) F.add(q, `${name}: there's no tool '${q}'`);
          if (!t) tools.set(q, t = [new Track(`${q}'s place`, P.tool), new Track(`${q}'s lie`, P.swung), new Track(`${q}'s edge`, P.rolled), new Track(`the left hand along the ${q}`, P.slid), new Track(`the right hand along the ${q}`, P.slid)]);
          tell(t[0], t[0].to(i, h.tx, h.ty, h.tz)); tell(t[1], t[1].lies(i, h.tu, h.tv, h.tw)); tell(t[2], t[2].lies(i, h.bu, h.bv, h.bw));
          for (const s of [0, 1]) if (on[s]) tell(t[3 + s], t[3 + s].to(i, x.held[s]));
        }
        for (const [s, S, p] of [[0, 'L', 'l'], [1, 'R', 'r']] as const) if (!on[s] && T['g' + S] > 0.02) { const [at, thumb] = free[s]; tell(at, at.to(i, T[p + 'x'], T[p + 'y'], T[p + 'z'])); tell(thumb, thumb.lies(i, T[p + 'u'], T[p + 'v'], T[p + 'w'])); }
        if (!x.props.length) { kept = []; continue; }
        // (A bowstring let go, or a branch as it breaks off, is meant to be quick.)
        const now: Kept[] = [], loose = () => [...beatsIn(d, ms - 60, ms + 60)].some((b) => /free|swing|strike|pull/.test(b.what));
        const sound = (t: Track, wrong: string | null) => { if (wrong && (wrong === 'is not a number' || !loose())) tell(t, wrong); };
        for (const q of x.props as Put[]) {
          // Two alike are told apart by which was nearest: in what order they're named is nobody's business.
          const at = q.at ?? NOWHERE; let like: Kept | null = null, near = Infinity;
          for (const o of kept) if (o.what === q.what && o.hand === q.hand && !now.includes(o)) { const far = (at[0] - o.at[0]) ** 2 + (at[1] - o.at[1]) ** 2 + (at[2] - o.at[2]) ** 2; if (far < near) { near = far; like = o; } }
          if (!like) {
            const n = `${q.what} (${q.hand ? `in the ${q.hand === 'L' ? 'left' : 'right'} hand` : 'on its own'})`; if (!PROPS[q.what]) F.add(q.what, `${name}: there's no '${q.what}' (${when(d, ms)})`);
            like = { what: q.what, hand: q.hand, at, place: new Track(n, P.prop), lie: new Track(n + "'s lie", P.rolled), top: new Track(n + "'s top", P.rolled) };
          }
          like.at = [...at]; now.push(like); sound(like.place, like.place.to(i, at[0], at[1], at[2])); if (q.dir) sound(like.lie, like.lie.lies(i, q.dir[0], q.dir[1], q.dir[2])); if (q.up) sound(like.top, like.top.lies(i, q.up[0], q.up[1], q.up[2]));
        }
        kept = now;
      }
    }
    F.none();
  });
  it('can be done: hands reach what they hold, and nothing goes down through the ground', () => {
    const F = new Faults(), { d: { of, into }, all } = shortest(name, act), done = all.length - 1, v = new THREE.Vector3(), low = Math.min(0, act.spot?.[1] ?? 0) - 0.03, none: Pick<Hands, 'tool' | 'held'> = { tool: null, held: [NaN, NaN] };
    let x = none, held = [0, 0]; // what's asked for in the step just taken
    const pose: Act['pose'] = (h, c, to) => { const s = all[Math.min(done, Math.round(c.t * 120))]; Object.assign(h, s.h); to.tool = s.x.tool; to.held = [...s.x.held]; x = s.x; held = [s.h.gL, s.h.gR]; };
    const d: Doing = { name, act: { ...act, pose }, of, into }, end = lastsFor(d);
    // Once you're up again with your hands empty there's nothing more to go wrong.
    let till = done; while (till > end * 0.12) { const { h, x } = all[till]; if (x.tool || h.gL > 0.02 || h.gR > 0.02 || h.py < 0.9) break; till--; }
    for (let i = 0; i < 5; i++) step(null, 0.05);
    for (let ms = 0; ms <= till / 0.12 + 100; ms += DT * 1000) {
      x = none; held = [0, 0]; step(ms < end ? { doing: d, ms } : null); const J = seenOf.j;
      [0, 1].forEach((s) => {
        const on = !!x.tool && seenOf.inHand === x.tool && !Number.isNaN(x.held[s]), side = s ? 'right' : 'left';
        if (ms > 300 && (on ? seenOf.grip[s] > 0.98 : held[s] > 0.98 && !(x.tool && seenOf.inHand !== x.tool))) { // (till then it's on its way in from whatever it was at)
          const miss = seenOf.fists[s].at.distanceTo(seenOf.goal[s]); if (miss > (on ? SHORT.tool : ms > into && ms < end ? SHORT.work : SHORT.way)) F.add(side + on, `${name}: the ${side} hand is ${Math.round(miss * 100)} cm short of ${on ? `the ${x.tool}` : 'where it should be'} at ${when(d, ms)}`);
        }
        if (on && LONG[x.tool!]) { const [head, butt] = LONG[x.tool!]; if (x.held[s] > butt || x.held[s] < -head) F.add(side + 'off', `${name}: the ${side} hand is off the end of the ${x.tool} (${x.held[s].toFixed(2)}) at ${when(d, ms)}`); }
        for (const [what, b] of [['wrist', s ? BONE.handR : BONE.handL], ['knee', s ? BONE.shinR : BONE.shinL]] as const) { const y = bones[b].getWorldPosition(v).y; if (y < low) F.add(side + what, `${name}: the ${side} ${what} is ${Math.round(-y * 100)} cm underground at ${when(d, ms)}`); }
      });
      if (x.tool && seenOf.inHand === x.tool && LONG[x.tool]) { const y = J.ty - LONG[x.tool][1] * J.tv / (Math.hypot(J.tu, J.tv, J.tw) || 1); if (y < low) F.add('butt', `${name}: the butt of the ${x.tool} is ${Math.round(-y * 100)} cm underground at ${when(d, ms)}`); }
    }
    F.none();
  });
  it('keeps to its time: neither over in a blink nor waited for, and it ends at rest', () => {
    const F = new Faults();
    for (const ms of [500, 3200]) { const d = begin(name, act, ms), real = lastsFor(d) / 1000; if (real < 0.7 || real > 3.7) F.add(`t${ms}`, `${name}: a job of ${ms} ms is shown for ${real.toFixed(2)} s`); }
    if (act.out > 2600) F.add('out', `${name}: leaving it takes ${act.out} ms`);
    for (const [k, all] of Object.entries({ start: act.start, beats: act.beats, end: act.end })) for (const b of all ?? []) if (!(b.at >= 0 && b.at <= 1) || (b.k !== undefined && !(b.k >= 0 && b.k <= 1))) F.add(`${k}${b.what}`, `${name}: ${k} has ${b.what} at ${b.at}, ${b.k ?? 1} hard`);
    const { d, all } = shortest(name, act), first = [...beatsIn(d, -1, lastsFor(d) + act.out + 1)].length; if (!first && (act.beats ?? act.start)) F.add('beats', `${name}: none of its beats is ever heard`);
    // A tool takes a fifth of a second to come out from behind the hip (people.ts, drawn).
    const hits = [...(act.start ?? []).map((b) => [b.at * d.into, b] as const), ...(act.beats ?? []).map((b) => [d.into + b.at * act.beat, b] as const)].filter(([, b]) => /strike|dig|pull|push/.test(b.what)), out = all.findIndex((s) => s.x.tool) / 0.12;
    for (const [at, b] of hits) if (out >= 0 && at >= out && at < out + 230) F.add(b.what, `${name}: ${b.what} at ${Math.round(at)} ms, before the tool's in hand`);
    const long = begin(name, act, 3200), R = REST as Record<string, number>;
    for (const { h, x } of [all[all.length - 1], posed(long, lastsFor(long) + act.out)]) for (const k of KEYS) {
      const T = h as Record<string, number>;
      if (/^([lr][xyzuvw]|[tb][uvwxyz]|[cwh][LR]|[kuv][LR])$/.test(k)) continue; // where hands and knees would be, if they were wanted
      if (/^g/.test(k)) { if (T[k] > 0.1 && T[k === 'gL' ? 'cL' : 'cR'] !== 1 && !(x.tool && !Number.isNaN(x.held[k === 'gL' ? 0 : 1]))) F.add(k, `${name}: the ${k === 'gL' ? 'left' : 'right'} hand is still held out (${T[k].toFixed(2)}) once it's left`); continue; }
      const off = Math.abs(T[k] - R[k]), room = /^p[xyz]$/.test(k) ? 0.02 : /^fa/.test(k) ? 0.3 : 0.1; if (off > room) F.add(k, `${name}: ${k} is ${off.toFixed(2)} off rest once it's left`);
    }
    F.none();
  });
});

describe('what acts have in the hands', () => {
  const S = new Stuffs(new THREE.MeshLambertMaterial({ vertexColors: true }), null);
  it('is made without its pictures or models too, and of no more than 2700 triangles', () => {
    const F = new Faults(), v = new THREE.Vector3();
    for (const [name, make] of Object.entries(PROPS)) {
      let n = 0; const box = new THREE.Box3();
      make(S).group().traverse((o) => { const g = (o as THREE.Mesh).geometry; if (!g) return; n += (g.index ? g.index.count : g.getAttribute('position').count) / 3; g.computeBoundingBox(); box.union(g.boundingBox!); });
      if (!n) F.add(name, `${name} is made of nothing`); if (n > 2700) F.add(name, `${name} has ${n} triangles`); const s = box.getSize(v); if (!(Math.max(s.x, s.y, s.z) < 3.1)) F.add(name + 'size', `${name} is ${Math.max(s.x, s.y, s.z)} m long`);
    }
    F.none();
  });
});

describe("what's in the hands", () => {
  /** Shows an act, and at each tenth of a second from `from` to `to` (s) hands over the body, the bones' places, and what's in its hands. */
  const show = (name: string, from: number, to: number, see: (at: (bone: keyof typeof BONE) => THREE.Vector3, thing: (o: string | null) => THREE.Object3D[], n: number) => void) => {
    const p = new Person('you'), me = p as unknown as { body: { mesh: THREE.SkinnedMesh }; tools: Map<string, THREE.Object3D>; things: Map<string, THREE.Object3D>; inHand: string | null }, st = { stride: null, speed: 0 }, doing = begin(name, ACTS[name], 4000);
    p.update(1 / 60, 0, st as never); for (let n = 1; n < to * 30; n++) {
      p.update(1 / 30, 1000 + n * 33, { ...st, act: { doing, ms: n * 33 } } as never); if (n % 3 || n < from * 30) continue; p.root.updateMatrixWorld(true);
      see((b) => new THREE.Vector3().setFromMatrixPosition(me.body.mesh.skeleton.bones[BONE[b]].matrixWorld), (o) => (o ? [...me.things].filter(([k, t]) => t.visible && k.startsWith(o)).map(([, t]) => t) : me.inHand ? [me.tools.get(me.inHand)!] : []), n);
    }
  }, near = (q: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => new THREE.Line3(a, b).closestPointToPoint(q, true, new THREE.Vector3()).distanceTo(q);
  for (const [name, to] of [['spear-hatchet', 3.2], ['bonehook-hatchet', 3]] as const) it(`${name}: the end of the helve goes by your side, not into you`, () => {
    let least = 9, when = 0, seen = 0; show(name, 1.3, to, (at, thing, n) => { for (const t of thing(null)) { const box = new THREE.Box3(); t.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox!); } }); const d = near(t.localToWorld(new THREE.Vector3(0, box.min.y, 0)), at('pelvis'), at('neck')); seen++; if (d < least) { least = d; when = n / 30; } } });
    expect(seen).toBeGreaterThan(8); expect(least, `at ${when.toFixed(1)} s`).toBeGreaterThan(0.2);
  });
  it('broken branches lie on the sleeve, not in it', () => {
    let least = 9, seen = 0; show('deadfall-hand', 1.75, 2.25, (at, thing) => { for (const t of thing('gather-half')) { const e = at('foreL'), w = at('handL'); seen++; for (let z = -0.2; z <= 0.2; z += 0.05) least = Math.min(least, near(t.localToWorld(new THREE.Vector3(0, 0, z)), e, w)); } });
    expect(seen).toBeGreaterThan(5); expect(least).toBeGreaterThan(0.04);
  });
  it('a slab of bark is held by its edges', () => {
    let worst = 0, seen = 0; show('build-heap-bark', 1, 3, (at, thing) => { for (const t of thing('build-slab')) for (const h of ['handL', 'handR'] as const) { seen++; worst = Math.max(worst, 0.13 - Math.abs(t.worldToLocal(at(h)).x)); } });
    expect(seen).toBeGreaterThan(20); expect(worst).toBeLessThan(0.06);
  });
});

describe('every job', () => {
  it('in the rules is shown as an act there is', () => {
    const dir = new URL('../../src/sim/', import.meta.url), ids = new Set<string>(['eat', 'drink', 'treat', 'fish', 'sleep', 'wait', 'fuel-gbirch', 'fuel-gspruce', ...RECIPES.map((r) => 'build-' + r.type)]);
    for (const f of readdirSync(dir)) if (f.endsWith('.ts')) for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/\bact\(\s*'([\w-]+)'/g)) ids.add(m[1]);
    for (const deed of ['sweep', 'choke', 'damp']) ids.delete(deed); // these are shown their own way (src/deeds.ts)
    expect(ids.size).toBeGreaterThan(90); const F = new Faults();
    for (const id of ids) for (const inside of [false, true]) for (const all of [false, true]) { const n = actFor({ id, label: '', inside, has: () => all }); if (!n) F.add(id, `${id}: no act`); else if (!ACTS[n]) F.add(id + n, `${id}: shown as '${n}', which there isn't`); }
    F.none();
  });
});

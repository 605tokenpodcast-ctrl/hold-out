/**
 * What a raid leaves lying about (#159): feathers, gnawed bones, torn bark and a log ripped open round the camp, snare or kill an
 * animal got at. Looks only: it's worked out from the run's log. Where each raid was is kept on this device, like
 * your trail, so it stays put as you walk about and after a reload.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import type { LogEntry } from '../../src/sim/state';
import { hash2 } from '../../src/sim/rng';
import { snowCover } from '../../src/sim/climate';
import { FillClock, TRAIL_LIST } from '../../src/game/trail';
import { Build, S, clamp, dispose, patch, rand, trs } from './kit';
import { scan } from './scans';
import { shelf } from './shelf';
import { campBy } from './tracks';

export type Who = 'bear' | 'wolves' | 'wolverine' | 'marten';
type Where = 'camp' | 'snare' | 'kill';
export interface Raid { minute: number; who: Who; where: Where }
interface Spot extends Raid { x: number; y: number }

/** The log's words for each raid (src/sim/wildlife.ts and raiders.ts). */
const WORDS: [RegExp, Who, Where][] = [
  [/^A bear (raided your camp|came through camp)/, 'bear', 'camp'], [/^Wolves came (right )?into camp/, 'wolves', 'camp'],
  [/^A wolverine got into your fresh food/, 'wolverine', 'camp'], [/^A marten got into your fresh food/, 'marten', 'camp'],
  [/^Wolves tore up your snare/, 'wolves', 'snare'], [/^A wolverine tore your snare apart/, 'wolverine', 'snare'], [/a marten got to something in your snare/, 'marten', 'snare'],
  [/^The wolves came back to the /, 'wolves', 'kill'], [/^A wolverine has been at the /, 'wolverine', 'kill'], [/^A marten has been feeding on the /, 'marten', 'kill'],
];
const DAY = 1440;
/** The last of it is gone after this many days. */
export const MESS_DAYS = 4;

/** Clears this device of the worn ground, mess, doorways, fires' places, ways things stand and lie, soot, drag trails, melted rings, toboggan tracks and drifts of runs whose trail has gone (../../src/game/trail.ts keeps the last few), as `run` starts. */
export function tidyUp(run: string) {
  try {
    const kept = new Set([run, ...JSON.parse(shelf.getItem(TRAIL_LIST) ?? '[]') as string[]]), all = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!);
    for (const k of all) { const m = /^3d\.(?:wear|mess|dirs|fires|turns|piles|soot|drag|melt|sled|drift)\.([^]*)$/.exec(k); if (m && !kept.has(m[1])) localStorage.removeItem(k); }
  } catch { /* storage blocked */ }
}

/** Raids in the log in the last few days, oldest first. */
export function raidsIn(log: LogEntry[], now: number): Raid[] {
  const out: Raid[] = [];
  for (let i = log.length - 1; i >= 0 && now - log[i].minute < MESS_DAYS * DAY; i--) for (const [re, who, where] of WORDS) if (re.test(log[i].text)) { out.unshift({ minute: log[i].minute, who, where }); break; }
  return out;
}

type What = 'feather' | 'feathers' | 'bone' | 'bark' | 'log';
export interface Piece { what: What; x: number; y: number; turn: number; size: number; seed: number; /** Days it lies there. */ days: number }
const LEFT: Record<Who, What[]> = {
  bear: ['log', 'bone', 'bark', 'feathers', 'bone', 'bark', 'bone', 'feather', 'bark', 'bone', 'feather'],
  wolverine: ['bark', 'bone', 'bone', 'bark', 'feathers', 'bone', 'log', 'bone', 'feather'],
  wolves: ['bone', 'feathers', 'bone', 'bone', 'feather', 'bark', 'bone', 'bone', 'feather'],
  marten: ['feathers', 'bone', 'feather', 'feathers', 'feather', 'bone', 'feather', 'feather'],
};
/** What lies where (tiles). `open`: whether something can lie there. Each piece finds its own place, so one that's blocked moves by itself. */
export function piecesOf(seed: number, r: Raid & { x: number; y: number }, open: (x: number, y: number) => boolean): Piece[] {
  const out: Piece[] = [], salt = hash2(hash2(seed ^ 0x3e55, r.minute), r.x * 512 + r.y), [near, far] = r.where === 'camp' ? [1.2, 2.7] : [0.5, 1.5], small = r.who === 'marten' ? 0.7 : r.who === 'bear' ? 1.35 : 1;
  LEFT[r.who].forEach((what, i) => {
    const u = rand(hash2(salt, i + 1)), days = 1.6 + (MESS_DAYS - 1.6) * u(), size = (what === 'bone' ? small : 1) * (0.85 + u() * 0.35), turn = u() * 6.283;
    for (let n = 0; n < 8; n++) {
      const a = u() * 6.283, d = near + (far - near) * u(), x = r.x + 0.5 + Math.cos(a) * d, y = r.y + 0.5 + Math.sin(a) * d;
      if (open(x, y)) { out.push({ what, x, y, turn, size, seed: hash2(salt, i + 99), days }); return; }
    }
  });
  return out;
}

/** Grouse and jay: brown, grey and off-white, each with its darker bars. */
const DOWN = [['#7d644b', '#4c3b2c'], ['#a3937c', '#6b5a48'], ['#cfc8b8', '#97897a'], ['#8b8a85', '#55534f']];
function feather(b: Build, mat: THREE.Material, x: number, z: number, turn: number, k: number, coat: string[], up: number) {
  const L = 0.15 * k, g = new THREE.PlaneGeometry(1, L, 2, 12).rotateX(-Math.PI / 2), p = g.getAttribute('position'), col = new Float32Array(p.count * 3), c = new THREE.Color(), bar = new THREE.Color(coat[1]);
  for (let i = 0; i < p.count; i++) {
    const t = p.getZ(i) / L + 0.5, side = p.getX(i), w = 0.021 * k * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.04 + t * 0.96)))) * (1.15 - 0.45 * t); // blunt at the tip, narrowing to the quill
    p.setX(i, side * 2 * w); p.setZ(i, p.getZ(i) - Math.abs(side) * 0.016 * k); p.setY(i, 0.012 + up * (1 - t) * (1 - t) * 0.06 * k + Math.abs(side) * 0.012 * k);
    c.set(coat[0]).lerp(bar, side === 0 ? 0.75 : Math.max(0, Math.sin(t * 22)) * 0.8); c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); b.add(mat, g, 0xffffff, trs([x, 0, z], [0, turn, 0]));
  b.log(mat, [x + Math.sin(turn) * L * 0.4, 0.013, z + Math.cos(turn) * L * 0.4], [x + Math.sin(turn) * L * 0.72, 0.011, z + Math.cos(turn) * L * 0.72], 0.0022, '#cfc6b2', 0.0012, 4);
}
const sized = (k: number): [number, number, number] => [k, k, k];
/** `wood`: what the scanned bark and logs are drawn with, or null if they haven't come. */
function model(p: Piece, m: THREE.Material, wood: THREE.Material | null): Build {
  const b = new Build(), u = rand(p.seed);
  /** Splinters of pale fresh wood. */
  const chips = (n: number, x0: number, z0: number, wide: number) => { for (let i = 0; i < n; i++) { const x = x0 + (u() - 0.5) * wide, z = z0 + (u() - 0.5) * wide * 0.6, a = u() * 6.283, l = 0.04 + u() * 0.08; b.log(m, [x, 0.01, z], [x + Math.cos(a) * l, 0.014, z + Math.sin(a) * l], 0.009, u() < 0.5 ? '#b98a57' : '#a37546', 0.003, 4); } };
  switch (p.what) {
    case 'feather': feather(b, m, 0, 0, 0, 1.15, DOWN[Math.floor(u() * 4)], u()); break;
    case 'feathers': { const c = Math.floor(u() * 4); for (let i = 0; i < 15; i++) { const a = u() * 6.283, d = u() * 0.34; feather(b, m, Math.cos(a) * d, Math.sin(a) * d, u() * 6.283, 0.45 + u() * 0.65, DOWN[u() < 0.75 ? c : 2], u()); } break; }
    case 'bone': { // a leg bone cracked through, gnawed red at the break, and the splinter off it
      const l = 0.24;
      b.log(m, [-l / 2, 0.022, 0], [l / 2, 0.026, 0], 0.014, '#978a6c', 0.012, 7).ball(m, [-l / 2, 0.026, 0.012], [0.024, 0.02, 0.018], '#a29574', [0, 0, 0], 7).ball(m, [-l / 2, 0.026, -0.014], [0.022, 0.02, 0.018], '#918363', [0, 0, 0], 7);
      b.log(m, [l / 2 - 0.05, 0.026, 0], [l / 2 + 0.03, 0.03, 0.008], 0.0135, '#6b2a1e', 0.004, 6).log(m, [0.02, 0.012, 0.07], [0.14, 0.012, 0.1], 0.009, '#8b7a5a', 0.003, 5);
      if (u() < 0.5) for (let i = 0; i < 3; i++) { let q = [-0.08 + i * 0.05, 0.012, -0.05]; for (let k = 1; k <= 5; k++) { const a = k / 5 * 1.7, n = [-0.08 + i * 0.05 + k * 0.006, 0.012 + Math.sin(a) * 0.045, -0.05 - (1 - Math.cos(a)) * 0.13]; b.log(m, q as [number, number, number], n as [number, number, number], 0.006, k < 2 ? '#7a4030' : '#93866a', 0.005, 4); q = n; } }
      break;
    }
    case 'bark': // torn off in slabs, with the splinters that came with it
      if (wood) for (let i = 0; i < 2; i++) b.add(wood, scan(u() < 0.5 ? 'bark1' : 'bark2'), i ? 0xffffff : '#d9b48c', trs([(u() - 0.5) * 0.4, 0, (u() - 0.5) * 0.4], [0, u() * 6.283, 0], sized(0.5 + u() * 0.3)));
      chips(wood ? 6 : 12, 0, 0, 0.6);
      break;
    case 'log': { // a rotten log clawed open: four pale furrows down it, and what came out
      let log: THREE.BufferGeometry;
      if (wood) { log = scan('log'); log.computeBoundingBox(); const q = log.boundingBox!, k = 1.2 / Math.max(q.max.x - q.min.x, q.max.z - q.min.z); log.applyMatrix4(trs([0, -0.02, 0], [0, q.max.x - q.min.x > q.max.z - q.min.z ? 0 : Math.PI / 2, 0], sized(k))); b.add(wood, log, '#cdbfae'); }
      else b.add(m, log = new THREE.CylinderGeometry(0.09, 0.1, 1.1, 10).rotateZ(Math.PI / 2).translate(0, 0.08, 0), '#54422f');
      const hit = new THREE.Raycaster(), at = new THREE.Mesh(log, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), down = new THREE.Vector3(0, -1, 0);
      const top = (x: number, z: number) => { hit.set(new THREE.Vector3(x, 2, z), down); return hit.intersectObject(at)[0]?.point.y; };
      /** Where the top of the log runs at x: it's crooked. */
      const ridge = (x: number) => { let best = 0, h = -1; for (let z = -0.45; z <= 0.45; z += 0.03) { const y = top(x, z) ?? -1; if (y > h) { h = y; best = z; } } return best; };
      for (let i = 0; i < 4; i++) for (let k = 0; k < 7; k++) { // each a run of short pieces, lying on the log however it bulges
        const P = (n: number): [number, number, number] | null => { const x = -0.46 + n * 0.045 + i * 0.02, z = ridge(x) - 0.04 + i * 0.027, y = top(x, z); return y === undefined ? null : [x, y + 0.001, z]; }, a = P(k), c = P(k + 1), w = (n: number) => 0.0085 * Math.sin(Math.PI * Math.min(1, 0.15 + n / 8));
        if (a && c && Math.abs(a[1] - c[1]) < 0.03) b.log(m, a, c, w(k), k % 2 ? '#b07f4c' : '#a37243', w(k + 1), 5);
      }
      at.material.dispose();
      chips(18, -0.25, 0.1, 0.7);
      break;
    }
  }
  return b;
}

export class Mess {
  readonly group = new THREE.Group();
  private mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'mess', cut: true });
  private spots: Spot[] = [];
  private clock: FillClock; private seen = -1; private key = '';
  /** The last kill there was: a raid can finish it off and leave only this. */
  private kill: { x: number; y: number } | null = null;

  /** `blocked`: something stands there (tiles). */
  constructor(private g: Game, private floor: (x: number, y: number) => number, private run: string, private blocked: (x: number, y: number) => boolean, private wood: () => THREE.Material | null = () => null) {
    this.clock = new FillClock(g.s.seed, g.sky);
    if (run) try { this.spots = (JSON.parse(shelf.getItem(`mess.${run}`) ?? '[]') as Spot[]).filter((q) => q.minute <= g.s.minute && WORDS.some(([, w, at]) => w === q.who && at === q.where) && Number.isFinite(q.x + q.y)); } catch { /* storage blocked or spoilt */ }
  }

  update() {
    const now = Math.floor(this.g.s.minute / 20);
    if (now === this.seen) return;
    this.seen = now;
    this.kill = this.g.s.carcass ?? this.kill;
    this.find(); this.build();
  }

  /** Any raid in the log that hasn't got a place yet gets one: it has only just happened. */
  private find() {
    const s = this.g.s, had = this.spots.length;
    this.spots = this.spots.filter((q) => s.minute - q.minute < MESS_DAYS * DAY);
    let fresh = this.spots.length !== had;
    for (const r of raidsIn(s.log, s.minute)) {
      if (this.spots.some((q) => q.minute === r.minute && q.where === r.where && q.who === r.who)) continue;
      const at = this.place(r);
      if (at) { this.spots = [...this.spots.filter((q) => q.x !== at.x || q.y !== at.y), { ...r, x: at.x, y: at.y }]; fresh = true; } // the same spot again: only the newest mess
    }
    if (fresh && this.run) try { shelf.setItem(`mess.${this.run}`, JSON.stringify(this.spots)); } catch { /* storage full or blocked */ }
  }
  private place(r: Raid): { x: number; y: number } | null {
    const s = this.g.s, rd = s.raider;
    if (rd && rd.kind === r.who && rd.target === (r.where === 'camp' ? 'food' : r.where === 'kill' ? 'carcass' : 'snare')) return rd;
    if (r.where === 'camp') return campBy(this.g);
    if (r.where === 'kill') return s.carcass ?? this.kill;
    return s.structures.filter((st) => st.type === 'snare' && (st.result === 'lost' || st.robbed) && !this.spots.some((q) => q.x === st.x && q.y === st.y)).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0] ?? null;
  }

  /** Lays the pieces out again when any have gone or the snow over them has deepened. */
  private build() {
    const g = this.g, s = g.s, snow = snowCover(g.season) > 0.25;
    const lying = this.spots.flatMap((q) => {
      // Fresh snow covers them as it does prints, only slower: they stand proud of it.
      const deep = snow ? Math.round(clamp(this.clock.fill(q.minute, s.minute, false) / 2.5) * 5) / 5 : 0, age = (s.minute - q.minute) / DAY;
      return deep >= 1 ? [] : piecesOf(s.seed, q, (x, y) => !this.blocked(x, y)).filter((p) => age < p.days).map((p) => ({ p, deep }));
    });
    const key = lying.map(({ p, deep }) => `${p.x.toFixed(2)},${p.y.toFixed(2)},${deep}`).join('|');
    if (key === this.key) return;
    this.key = key; this.clear();
    for (const { p, deep } of lying) {
      const o = model(p, this.mat, this.wood()).group(false);
      o.position.set(p.x * S, this.floor(p.x, p.y) - deep * (p.what === 'log' ? 0.17 : 0.05), p.y * S); o.rotation.y = p.turn; o.scale.setScalar(p.size); this.group.add(o);
    }
  }
  private clear() { for (const c of [...this.group.children]) dispose(c); }
  dispose() { this.clear(); this.mat.dispose(); }
}

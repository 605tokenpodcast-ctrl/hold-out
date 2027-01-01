/**
 * An animal in front of you: the moments of a hunt you play yourself, seen through your own eyes. The rules
 * (../../src/sim/hunting.ts) say what the animal does at each moment and where a shot lands; this shows it, turns
 * your thumb or mouse into an aim, and hands the finished shot back. Nothing here decides whether you hit.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import type { WorldObject } from '../../src/sim/world';
import { Tile } from '../../src/sim/world';
import type { Patch } from './contact';
import { BUILD, EYE, LEAST_PULL, course, flight, frightens, sits, speedOf, standAt, unsteady, type Hit, type Quarry, type Shot, type Stand } from '../../src/sim/hunting';
import { sound } from '../../src/ui/sound';
import { facing } from './animals';
import { Hands, arrow, stoneShape } from './bow';
import { Creature } from './beasts';
import { Downed, Dropped, lastSteps, poseOf, wayOut, type Big, type Last, type Pose, type Thud } from './downed';
import type { Puffs } from './fx';
import { rec } from './clips';
import { S, U, clamp, dispose, ease, mix } from './kit';
import { isTree } from './plants';
import { garbOf } from './worn';
import { quiverNow, roughArrow, track, wobble } from './quiver';

/** Milliseconds from starting to draw to full draw, how long it can be held steady, and before the next arrow's on the string. */
export const DRAW_MS = 900;
const HOLD_MS = 5000, NOCK_MS = 1100;
/** How far you can turn from where you were looking, and up or down (radians). */
const ROUND = 0.62, UPDOWN = 0.3;
/** How far your hands wander at full draw, rested and warm (radians). */
const WANDER = 0.0034;
/** How far a spruce's lower boughs reach (metres). */
const BOUGHS = 2.3;
/** The longest a kill is watched, and how long after it's still (ms). */
const LONGEST = 8000, AFTER = 700;
const SEEN = 'holdout3d.hunts2';
/** How many hunts there have been on this device before this one: the first few come with a hint. */
export function huntsBefore(): number {
  let n = 0;
  try { n = Number(localStorage.getItem(SEEN) ?? 0); localStorage.setItem(SEEN, String(n + 1)); } catch { /* blocked, or full: the hint shows again */ }
  return n;
}

/** Where you are when it shows (tiles), the way you look (radians, 0 north, clockwise), what's cleared from between, and where the grass is short (metres). */
export interface Place { x: number; y: number; yaw: number; hidden: Set<number>; short: Short[] }
/** A round patch (metres) with nothing growing on it, or where what grows is cropped `low`: all of it, or only the young spruce and brush that stand high enough to look round. */
export interface Short { x: number; z: number; r: number; low?: 'all' | 'high' }
type Spot = { o: WorldObject; x: number; z: number };

/** How far to each side the animal goes, and its nearest and furthest (metres). */
export function reachOf(q: Quarry) {
  let l = 0, r = 0, near = 1e9, far = 0;
  for (const s of course(q).spells) for (const [u, d] of [[s.u0, s.r0], [s.u1, s.r1]]) { l = Math.min(l, u); r = Math.max(r, u); near = Math.min(near, d); far = Math.max(far, d); }
  return { l, r, near, far };
}

/**
 * The hunt has taken you off into the woods round about: finds a place there with a clear way to the animal, level
 * enough to see it, trees behind it, and nothing of your camp or the lake in the way.
 */
export function findPlace(g: Game, q: Quarry, spots: Iterable<Spot>, floor: (x: number, y: number) => number, roll: () => number): Place {
  const R = reachOf(q), bird = !BUILD[q.kind].neck, all = [...spots].filter((s) => Math.hypot(s.x / S - g.s.x, s.z / S - g.s.y) < 46), camp = g.s.structures;
  let best: { cost: number; x: number; y: number; yaw: number } = { cost: Infinity, x: g.s.x, y: g.s.y, yaw: 0 };
  const inWay = (u: number, r: number, wide: number) => { const k = clamp((r + 1.5) / R.near); return r > -1.5 && r < R.far + 1.4 && u > R.l * k - wide && u < R.r * k + wide; };
  for (let i = 0; i < 40; i++) {
    const a = roll() * Math.PI * 2, d = i ? 5 + roll() * 22 : 0, x = Math.floor(g.s.x + Math.sin(a) * d) + 0.5, y = Math.floor(g.s.y - Math.cos(a) * d) + 0.5, tx = Math.floor(x), ty = Math.floor(y);
    if (!g.inBounds(tx, ty) || (i && (!g.canWalk(tx, ty) || ![Tile.Forest, Tile.Meadow, Tile.Rock].includes(g.tileAt(tx, ty))))) continue;
    const near = all.filter((s) => Math.hypot(s.x / S - x, s.z / S - y) < 24), y0 = floor(x, y);
    for (let j = 0; j < 14; j++) {
      const yaw = (j + roll()) / 14 * Math.PI * 2, sin = Math.sin(yaw), cos = Math.cos(yaw), at = (u: number, r: number): [number, number] => [x + (sin * r + cos * u) / S, y + (-cos * r + sin * u) / S];
      let cost = d * 0.02, behind = 0;
      for (const s of near) {
        const dx = s.x - x * S, dz = s.z - y * S, r = dx * sin - dz * cos, u = dx * cos + dz * sin, tree = isTree(s.o.type);
        if (inWay(u, r, tree ? BOUGHS : 0.8)) cost += tree ? 1 : s.o.type === 'rocks' || s.o.type === 'deadfall' ? 0.7 : 0.12;
        else if (tree && r > R.far + 1.4 && r < R.far + 18 && Math.abs(u) < r * 0.3) behind++;
      }
      cost -= Math.min(2, behind * 0.12);
      for (const st of camp) { const dx = (st.x + 0.5) * S - x * S, dz = (st.y + 0.5) * S - y * S, r = dx * sin - dz * cos, u = dx * cos + dz * sin; if (Math.hypot(dx, dz) < 5) cost += 4; else if (r > 0 && r < 60 && Math.abs(u) < 3 + r * 0.45) cost += 5; }
      // The ground out to it: dry, without a rise that hides it, and not on much of a slope where it stands.
      const y1 = floor(...at((R.l + R.r) / 2, (R.near + R.far) / 2));
      for (let r = 2; r < R.far + 5; r += 2) for (const u of r < R.near - 2 ? [(R.l + R.r) / 2 * r / R.near] : [R.l, (R.l + R.r) / 2, R.r]) {
        const [px, py] = at(u, r), ix = Math.floor(px), iy = Math.floor(py);
        if (!g.inBounds(ix, iy)) { cost += 6; continue; }
        if ([Tile.Water, Tile.Deep, Tile.Creek].includes(g.tileAt(ix, iy))) cost += 1.5;
        if (bird && r > R.near - 1 && g.tileAt(ix, iy) === Tile.Meadow) cost += 0.12;
        const h = floor(px, py);
        if (r < R.near - 1) cost += Math.max(0, h - (mix(y0 + EYE, y1 + 0.1, r / R.near) - 0.25)) * 8; else cost += Math.abs(h - y1) * 0.5;
      }
      cost += Math.abs(y1 - y0) * 0.5;
      if (cost < best.cost) best = { cost, x, y, yaw };
    }
  }
  const { x, y, yaw } = best, hidden = new Set<number>();
  for (const s of all) { const dx = s.x - x * S, dz = s.z - y * S, r = dx * Math.sin(yaw) - dz * Math.cos(yaw), u = dx * Math.cos(yaw) + dz * Math.sin(yaw); const spruce = s.o.type === 'spruce', tree = isTree(s.o.type); if (inWay(u, r, spruce ? BOUGHS : tree ? 1.3 : 0.6) || Math.hypot(dx, dz) < (spruce ? 4.2 : tree ? 2.6 : 1.2)) hidden.add(s.o.id); }
  // A bird would be lost in deep grass: it's out where it's short, and so is what you look over to see it.
  const short: Place['short'] = [];
  if (bird) for (let d = R.near - 4.9; d < R.far + 1; d += 1.2) for (let k = clamp(d / R.near), u = R.l * k - 0.6; u < R.r * k + 1; u += 1.5) short.push({ x: x * S + Math.sin(yaw) * d + Math.cos(yaw) * u, z: y * S - Math.cos(yaw) * d + Math.sin(yaw) * u, r: 1.25 });
  // A moose or a deer has grazed it down where it is, and round about, so you see it lie where it falls.
  else for (let d = (R.near - 4) % 3 + 3; d < R.far + 5; d += 3) for (let w = Math.max(0, d) * 0.5, u = Math.max(-w, R.l - 8); u < Math.min(w, R.r + 8) + 1.5; u += 3) short.push({ x: x * S + Math.sin(yaw) * d + Math.cos(yaw) * u, z: y * S - Math.cos(yaw) * d + Math.sin(yaw) * u, r: 2.2, low: d < R.near * 0.5 ? 'high' : 'all' });
  return { x, y, yaw, hidden, short };
}

export interface Hooks {
  floor: (x: number, y: number) => number;
  puffs: Puffs;
  /** The trees that stand there (metres; `wide`: how far a spruce's boughs reach), those that lie there, and whether a place is water or ice (tiles). */
  trunks: () => { x: number; z: number; r: number; wide?: number }[]; logs: () => { x: number; z: number; r: number }[]; wet: (x: number, y: number) => boolean;
  /** What came of it: a shot, or null for none. Called once, when there's nothing more to see. */
  done: (shot: Shot | null) => void;
  /** A missed bird that sits tight: the shot is over, and this says what's in front of you now. */
  again: (shot: Shot) => Quarry | null;
}

const words = (big: boolean) => {
  const when = `A red ring means its head is up: wait till it feeds, then draw${big ? ', and aim for the ring, just behind the shoulder' : ''}. Shoot when it stands still; one that walks needs the dot out in front of it.`;
  return {
    touch: `<b>Drag</b> to aim. Hold <b>Draw</b>, then lift your thumb to let go. ${when}`,
    mouse: `Move the <b>mouse</b> to aim. Hold the <b>left button</b>, then release to let go. ${when} <b>Right click</b> eases off; <b>Esc</b> lets it go.`,
  };
};

export class Stalk {
  /** Everything of it in the forest: the animal, your hands, an arrow on its way. */
  readonly group = new THREE.Group();
  /** The shot, once it's away. */
  shot: Shot | null = null;
  /** The animal (beastair.ts). */
  get creature() { return this.m; }
  /** The ground it takes up, for what grows there to give way to. */
  ground(): Patch { const { position: p, rotation } = this.m.root, { long, wide } = BUILD[this.q.kind]; return { x: p.x, z: p.z, long: long * 1.5, wide: wide * 1.7, turn: rotation.y, dark: 0, up: p.y - this.at.floor(p.x / S, p.z / S) }; }
  private m: Creature; private hands: Hands; private plain = new THREE.MeshLambertMaterial({ vertexColors: true });
  private el: HTMLElement; private dot: HTMLElement; private heart: HTMLElement; private mark: HTMLElement; private teach: boolean; private btn: HTMLButtonElement; private leave: HTMLButtonElement;
  /** Milliseconds since it showed. */
  private t = 0; private clock = 0;
  private aim = { yaw: 0, pitch: -0.02 }; private wander = { x: 0, y: 0 }; private seed = Math.random() * 60;
  private drawing: number | null = null; private pull = 0; private up = 0; private kick = 0; private nocked = 0;
  private fright = -1; private startled = false; private fov = 0;
  private away: { hit: Hit; at: number; from: THREE.Vector3; slope: number; model: THREE.Object3D; struck: boolean; stand: Stand; ends: number } | null = null;
  private over = false; private began = false;
  private seen: { u: number; r: number; yaw: number } | null = null;
  private y0: number; private steady: number;
  /** How big it looks from here (radians): you narrow your eyes at a small thing a long way off. */
  private size: number;
  private off: (() => void)[] = [];

  constructor(private g: Game, private q: Quarry, readonly place: Place, private at: Hooks, host: HTMLElement, private still: boolean) {
    this.y0 = at.floor(place.x, place.y); this.steady = unsteady(g);
    const R = reachOf(q); this.size = BUILD[q.kind].long / ((R.near + R.far) / 2);
    this.m = new Creature(q.kind === 'ptarmigan' ? 'grouse' : q.kind);
    this.m.ground = (x, z) => this.at.floor(x / S, z / S);
    if (q.kind === 'ptarmigan') this.m.look.white.value = 1;
    this.hands = this.arm();
    this.group.add(this.m.root, this.hands.root);
    const n = huntsBefore(), hint = words(!!BUILD[q.kind].neck);
    this.el = document.createElement('div'); this.el.className = 'stalk';
    this.el.innerHTML = `<p class="st-say" role="status"></p><i class="st-heart"></i><i class="st-mark"></i><i class="st-dot"></i>${n < 6 ? `<p class="st-hint t">${hint.touch}</p><p class="st-hint m">${hint.mouse}</p>` : ''}<button class="st-leave">Let it go</button><button class="st-draw">Draw</button>`;
    host.append(this.el);
    this.teach = n < 6; this.heart = this.el.querySelector('.st-heart')!; this.mark = this.el.querySelector('.st-mark')!;
    this.dot = this.el.querySelector('.st-dot')!; this.btn = this.el.querySelector('.st-draw')!; this.leave = this.el.querySelector('.st-leave')!;
    this.say(g.s.log[g.s.log.length - 1]?.text ?? '');
    this.listen();
    this.beast(0);
  }
  /** Your hands as they are for this shot: the arrow on the string, and those left at your hip (#290). */
  private arm() { const g = this.g, all = quiverNow(g), { worn, mend } = garbOf(g); return new Hands(this.q.weapon, all.slice(1), !!this.q.rough, this.make, [worn[2], mend[2], worn[0]]); }
  /** Which of your own arrows it is, for its bend. */
  private get make() { return ((this.g.s.gear.rough ?? 0) * 0.31 + 0.2) % 1; }
  private say(t: string) { this.el.querySelector('.st-say')!.textContent = t; }

  // ---------- Your hands ----------

  private listen() {
    const el = this.el, held = new Map<number, { x: number; y: number; draw: boolean }>();
    let mouse: { x: number; y: number } | null = null;
    const on = <K extends keyof WindowEventMap>(t: EventTarget, k: K, f: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f as EventListener, o); this.off.push(() => t.removeEventListener(k, f as EventListener, o)); };
    const eat = (e: Event) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); };
    on(el, 'pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      eat(e);
      if (b === this.leave) { this.back(); return; }
      if (e.pointerType === 'mouse') { if (e.button === 0) this.draw(); else if (e.button === 2) this.ease(); return; }
      const draw = b === this.btn;
      held.set(e.pointerId, { x: e.clientX, y: e.clientY, draw });
      try { el.setPointerCapture(e.pointerId); } catch { /* the finger's already gone */ }
      if (draw) this.draw();
    });
    on(el, 'pointermove', (e) => {
      eat(e);
      if (e.pointerType === 'mouse') { if (mouse) this.turn(e.clientX - mouse.x, e.clientY - mouse.y); mouse = { x: e.clientX, y: e.clientY }; this.edge = { x: e.clientX, y: e.clientY }; return; }
      const h = held.get(e.pointerId);
      if (h) { this.turn(e.clientX - h.x, e.clientY - h.y); h.x = e.clientX; h.y = e.clientY; }
    });
    const up = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') { if (e.type === 'pointerup' && e.button === 0) this.let(); return; }
      const h = held.get(e.pointerId); held.delete(e.pointerId);
      // A finger the phone took away (a call, the edge of the screen) didn't let go of the string.
      if (h?.draw) { if (e.type === 'pointerup') this.let(); else this.ease(); }
    };
    on(window, 'pointerup', up); on(window, 'pointercancel', up);
    on(el, 'contextmenu', eat);
    // Keys are the hunt's own till it's over: nothing opens behind it.
    on(window, 'keydown', (e) => {
      const k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey || e.altKey || /^f\d/.test(k)) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (k === ' ' || k === 'enter') { if (!e.repeat) this.draw(); } else if (k === 'escape') this.back(); else this.keys.add(k);
    }, { capture: true });
    on(window, 'keyup', (e) => { const k = e.key.toLowerCase(); this.keys.delete(k); if (k === ' ' || k === 'enter') this.let(); }, { capture: true });
    on(window, 'blur', () => { this.keys.clear(); held.clear(); this.ease(); });
  }
  private keys = new Set<string>(); private edge: { x: number; y: number } | null = null;
  /** Moves the aim by so many pixels: what's under your finger moves as far as it does. */
  private turn(dx: number, dy: number) {
    if (this.away) return;
    const k = this.fov * Math.PI / 180 / window.innerHeight;
    this.aim.yaw = clamp(this.aim.yaw + dx * k, -ROUND, ROUND); this.aim.pitch = clamp(this.aim.pitch - dy * k, -UPDOWN, UPDOWN);
  }
  private get can() { return this.began && !this.away && !this.over && this.nocked >= 1; }
  /** Pressed before the arrow was on the string: it's drawn as soon as it is. */
  private early = false;
  private draw() {
    if (!this.can && !this.away && !this.over) { this.early = true; return; }
    if (!this.can || this.drawing !== null) return;
    this.drawing = this.clock;
    if (this.fright < 0) this.fright = frightens(this.q, Math.round(this.t));
    if (this.q.weapon !== 'bow' || !rec('bowdraw', { gain: 0.1, echo: 0 })) sound.work('gather', 0);
  }
  private ease() { this.early = false; this.drawing = null; }
  /** The button and Esc: ease off a drawn bow, or else leave the animal be. */
  private back() { if (this.drawing !== null) this.ease(); else if (this.began && !this.away) this.finish(null); }
  private let() {
    this.early = false;
    if (this.drawing === null || !this.can) return;
    const pull = Math.round(this.pull * 100);
    this.drawing = null;
    if (pull < LEAST_PULL) return;
    this.loose(pull);
  }

  // ---------- The shot ----------

  /** How much higher (or lower) the ground is where the animal stands (down in the snow, as it's drawn), for each metre out: the rules know only level ground. */
  private slope(s: Stand) { const [x, y] = this.tile(s.u, s.r); return (this.at.floor(x, y) - this.m.sunk - this.y0) / s.r; }
  private tile(u: number, r: number): [number, number] { const p = this.place, a = Math.sin(p.yaw), c = Math.cos(p.yaw); return [p.x + (a * r + c * u) / S, p.y + (-c * r + a * u) / S]; }
  private point(out: THREE.Vector3, u: number, y: number, r: number, slope: number) { const [x, z] = this.tile(u, r); return out.set(x * S, this.y0 + y + slope * r, z * S); }

  private loose(pull: number) {
    const q = this.q, t = Math.round(this.t), yaw = this.aim.yaw + this.wander.x, pitch = this.aim.pitch + this.wander.y, now = standAt(q, t, this.fright), slope = this.slope(now);
    const slopeOf = (n: number) => Math.round(clamp(n, -2, 2) * 10000);
    this.shot = [t, pull, slopeOf(Math.tan(yaw)), slopeOf(Math.tan(pitch) / Math.cos(yaw) - slope), this.fright];
    const hit = flight(q, this.shot), model = q.weapon === 'bow' ? (q.rough ? roughArrow(this.plain, this.make).group(false, true) : arrow(this.plain)) : stoneShape(this.plain, 0.012);
    this.group.add(model);
    this.away = { hit, at: this.clock, from: this.hands.root.localToWorld(new THREE.Vector3(0.03, -0.13, -0.6)), slope, model, struck: false, stand: now, ends: Infinity };
    this.kick = 1; this.nocked = 0;
    this.el.classList.add('shot');
    sound.work(q.weapon === 'bow' ? 'bowstring' : 'rubber', 0);
    this.shaft(0);
  }
  private a = new THREE.Vector3(); private b = new THREE.Vector3();
  /** Where the arrow has got to, and what it does when it gets there. */
  private shaft(dt: number) {
    const w = this.away!, [, pull] = this.shot!, v = speedOf(this.q.weapon, pull, this.q.rough), way = track(this.q, this.shot!), ms = this.clock - w.at, clean = w.hit.where !== 'miss';
    // Past a miss it goes on till it meets the ground.
    const line = (r: number) => way(r)[1];
    let r = ms / 1000 * v, stuck = false;
    const end = clean ? w.hit.r : (() => { let e = Math.min(4, w.hit.r); while (e < w.hit.r + 26 && line(e) > 0.02) e += 0.25; return e; })();
    if (r >= end) { r = end; stuck = true; }
    const put = (out: THREE.Vector3, d: number) => { this.point(out, ...way(d), d, w.slope); const k = 1 - clamp(d / 7); return out.lerp(this.b.copy(w.from).add(out).sub(this.point(this.c, ...way(Math.min(d, 0.6)), Math.min(d, 0.6), w.slope)), k * k); };
    const p = put(this.a, Math.max(0.01, r)).clone(), n = put(this.a, Math.max(0.01, r) + 0.3).sub(p);
    if (stuck && !clean) p.y = Math.max(p.y, this.at.floor(p.x / S, p.z / S) + (this.q.weapon === 'bow' ? 0.16 : 0.01));
    w.model.position.copy(p); w.model.quaternion.setFromUnitVectors(FORWARD, n.normalize());
    if (this.q.weapon === 'bow') { if (!stuck) { const [across, up] = wobble(ms / 1000, !!this.q.rough); w.model.rotateY(across); w.model.rotateX(up); } w.model.translateZ(0.3); }
    if (ms >= w.hit.ms && !w.struck) this.strike(dt);
    if (stuck && !w.model.userData.down) {
      w.model.userData.down = true;
      if (clean) w.model.visible = false;
      else { sound.work('strike', 0); for (let i = 0; i < 6; i++) this.at.puffs.add(p.x, p.y, p.z, (Math.random() - 0.5) * 1.4, 0.5 + Math.random(), (Math.random() - 0.5) * 1.4, 0.6, 0.05, 0.16, 0.5, [0.5, 0.45, 0.38], 5); }
    }
  }
  private c = new THREE.Vector3();
  private strike(_dt: number) {
    const w = this.away!, big = !!BUILD[this.q.kind].neck, hit = w.hit.where !== 'miss';
    w.struck = true; if (w.hit.where === 'vitals') this.m.alive = false; this.el.classList.add('told');
    this.say(w.hit.where === 'vitals' ? 'A clean hit.' : w.hit.where === 'body' ? `Hit, but not clean: ${w.hit.wide.replace('over its back', 'too high').replace('low, under it', 'too low').replace('ahead of it', 'too far forward').replace('behind it', 'too far back')} of the heart. It runs, and you'll have to follow the blood.` : `A miss, ${w.hit.wide}.`); w.stand = standAt(this.q, this.shot![0] + w.hit.ms, this.fright);
    if (hit) {
      sound.work('hit', 0);
      if (!big) { const p = this.m.root.position, c: [number, number, number] = this.q.kind === 'ptarmigan' ? [0.9, 0.92, 0.94] : [0.5, 0.42, 0.33]; for (let i = 0; i < 16; i++) this.at.puffs.add(p.x, p.y + 0.15, p.z, (Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 1.1, (Math.random() - 0.5) * 1.6, 1.3, 0.035, 0.05, 0.9, c, 1.1); }
    } else if (this.stays()) { w.ends = this.clock + 1500; return; }
    if (w.hit.where !== 'vitals') this.bolt();
    // A kill is seen to its end: till it lies still, and a moment more (`dying`).
    w.ends = this.clock + (w.hit.where === 'vitals' ? LONGEST : 2500);
  }
  private stays() { return this.away!.hit.where === 'miss' && sits(this.q, this.shot!); }
  /** It's off, and you hear it go. */
  private bolt() {
    if (this.startled) return;
    this.startled = true;
    const p = this.m.root.position, s = this.g.s, at = { x: s.x + p.x / S - this.place.x, y: s.y + p.z / S - this.place.y };
    sound.call(this.q.kind === 'deer' ? 'snort' : this.q.kind === 'moose' ? 'moose' : 'flush', at, 0.9);
    if (this.q.kind === 'deer') sound.call('brush', at, 0.8);
  }

  // ---------- The animal ----------

  private beast(dt: number) {
    const q = this.q, m = this.m, w = this.away, big = !!BUILD[q.kind].neck, t = this.t, R = m.root;
    let s = standAt(q, t, this.fright), lift = 0, flee = s.does === 'flee', head = s.does;
    if (this.fright >= 0 && t > this.fright + 120) this.bolt();
    if (w?.struck && w.hit.where === 'vitals' && dt > 0) { this.dying(dt, big); return; }
    if (w?.struck) {
      const past = (this.clock - w.at - w.hit.ms) / 1000, from = w.stand;
      s = { ...from };
      if (!this.stays()) {
        const run = Math.max(0, past - (w.hit.where === 'body' ? 0.05 : 0.18)) + (this.fright >= 0 ? 0.3 : 0), far = 9 * run * Math.min(1, run * 1.6);
        flee = run > 0; s.u += from.way * far * 0.6; s.r += far * 0.8; s.lift = big ? 0 : Math.min(6, far * 0.6); s.side = 0.6; s.end = -0.8;
      } else head = 'look';
    }
    lift = s.lift;
    const [x, y] = this.tile(s.u, s.r), way = facing(this.dir(s, 0), this.dir(s, 1)), was = this.seen;
    // It turns to where it's going a little ahead of time, so what you see and what you'd hit agree.
    const next = w?.struck ? s : standAt(q, t + 160, this.fright), aim = w?.struck ? way : facing(this.dir(next, 0), this.dir(next, 1));
    const yaw = was ? was.yaw + Math.atan2(Math.sin(aim - was.yaw), Math.cos(aim - was.yaw)) * Math.min(1, dt * (flee ? 6 : 7)) : aim, went = was ? Math.hypot(s.u - was.u, s.r - was.r) : 0;
    this.seen = { u: s.u, r: s.r, yaw };
    if (!w?.struck) head = next.does;
    const W = m.want, bird = !big, peck = bird && head === 'feed' ? 0.55 + 0.45 * Math.sin(t / 210) : 0;
    W.down = big && head === 'feed' ? 1 : 0; W.nod = head === 'look' ? (bird ? 0.25 : 0.12) : bird ? -peck : 0; W.sway = 0;
    // Head up, it looks round, and at you if it has made you out.
    const you = Math.atan2(Math.sin(way - yaw), Math.cos(way - yaw));
    W.yaw = head === 'look' ? (this.fright >= 0 ? s.way * s.side * 0.9 : Math.sin(t / 420 + q.seed % 7) * 0.7) + you : 0;
    const ground = this.at.floor(x, y), tilt = big ? this.tilt(x, y, yaw) : 0;
    R.rotation.order = 'YXZ'; R.rotation.set(tilt, yaw, 0); R.position.set(x * S, ground + lift, y * S);
    // Leaning with the slope would carry its chest ahead of where the rules have it: the heart stays put, and the feet give way.
    const b = BUILD[q.kind], [hx, hy] = this.tile(s.u + s.way * b.vf * s.side, s.r - b.vf * s.end), at = this.a.set(0, b.vy, -b.vf).applyEuler(R.rotation).add(R.position);
    R.position.x += hx * S - at.x; R.position.z += hy * S - at.z; if (!flee) R.position.y += (ground + lift + b.vy - at.y) * 0.7;
    if (bird) { const fly = flee && lift > 0.02; m.fly(this.clock / 1000 * 62, fly ? 1.4 : 0, fly, 0.15, fly ? 0.5 * clamp(1 - lift / 3) : 0); if (fly) R.rotation.x = 0.45 * clamp(1 - lift / 3); }
    m.look.show.value = flee ? clamp((R.position.distanceTo(this.eye) < 48 ? 1 : 0.4)) : 1;
    m.update(dt, went); if (w) this.pose(dt, big);
  }
  /** How much it leans with the slope, facing `yaw` (tiles). */
  private tilt(x: number, y: number, yaw: number) { const l = 0.3, sy = Math.sin(yaw) * l, cy = Math.cos(yaw) * l; return clamp(Math.atan2(this.at.floor(x - sy, y - cy) - this.at.floor(x + sy, y + cy), l * 2 * S), -0.4, 0.4) * 0.7; }
  /** How it was a picture ago and is now, for how fast every part of it goes when it's let go. */
  private poses: { was: Pose; now: Pose; dt: number } | null = null; private last = new THREE.Vector3(); private pace = new THREE.Vector3();
  private pose(dt: number, big: boolean) { const R = this.m.root.position; if (dt > 0) this.pace.copy(R).sub(this.last).divideScalar(dt); this.last.copy(R); if (!big) return; const now = poseOf(this.m); this.poses = { was: this.poses?.now ?? now, now, dt }; }
  /** From where it was hit to where it lies (./downed.ts): what it still does, how fast it goes and for how long it has, and then how it falls. */
  private end: { last: Last | null; to: number; yaw: number; gone: number; v: number; stood: number; body: Downed | Dropped | null; ploughed: number } | null = null;
  /** How far down in the snow it has the ground under it (metres), once it falls: as deep as it stood at first, and then the snow bears it up, lying on it with all its length. */
  private bed = 0; private under = (x: number, z: number) => this.at.floor(x / S, z / S) - this.bed;
  private dying(dt: number, big: boolean) {
    const w = this.away!, m = this.m, R = m.root, floor = (x: number, z: number) => this.at.floor(x / S, z / S), E = this.end ??= this.ending(big, floor);
    if (E.body) {
      this.bed += (0.15 * m.sunk - this.bed) * Math.min(1, dt * 2.5);
      for (const t of E.body.update(dt)) this.thud(t, big);
      if (E.body.still) w.ends = Math.min(w.ends, this.clock + AFTER); if (big) this.plough(E.body as Downed, dt);
    } else if (E.last) {
      // Hurt, it puts all it has into getting away, and that soon runs out.
      const L = E.last, left = L.far - E.gone, want = left > 0 ? L.way === 'ploughs' ? L.fast : L.fast * clamp(0.25 + left / 0.9) : 0; E.v += clamp(want - E.v, -dt * 5, dt * (L.way === 'ploughs' ? 11 : 3));
      const go = E.v * dt, sway = L.way === 'topples' ? clamp(E.gone / L.far) : 0; E.gone += go; const turn = Math.atan2(Math.sin(E.to - E.yaw), Math.cos(E.to - E.yaw)), quick = dt * (this.q.kind === 'moose' ? 2.4 : 3.6); E.yaw += clamp(turn * Math.min(1, dt * (L.way === 'ploughs' ? 4.5 : 2.2)), -quick, quick);
      R.position.x -= Math.sin(E.yaw) * go; R.position.z -= Math.cos(E.yaw) * go; R.position.y = floor(R.position.x, R.position.z); R.rotation.set(this.tilt(R.position.x / S, R.position.z / S, E.yaw), E.yaw, 0.05 * sway * Math.sin(this.clock / 210));
      const W = m.want; W.down = 0.3 * sway; W.nod = 0.15 + 0.35 * sway; W.sway = 0.7 * sway * Math.sin(this.clock / 260); W.yaw = 0; m.look.show.value = 1; m.update(dt, go); this.pose(dt, big);
      if (left <= 0) E.stood += dt; if (left <= 0 && E.stood >= L.stands) this.fell(E);
    }
    const p = R.position, a = Math.sin(this.place.yaw), c = Math.cos(this.place.yaw), dx = p.x - this.place.x * S, dz = p.z - this.place.y * S; this.seen = { u: dx * c + dz * a, r: dx * a - dz * c, yaw: E.yaw };
  }
  private ending(big: boolean, floor: (x: number, z: number) => number): NonNullable<Stalk['end']> {
    const w = this.away!, R = this.m.root, yaw = R.rotation.y, E = { last: null as Last | null, to: yaw, yaw, gone: 0, v: Math.hypot(this.pace.x, this.pace.z), stood: 0, body: null as Downed | Dropped | null, ploughed: 0 }, seed = this.q.seed + this.shot![0];
    if (!big) { const a = Math.sin(this.place.yaw), c = -Math.cos(this.place.yaw); this.bed = this.m.sunk; E.body = new Dropped(this.m, this.pace.clone().multiplyScalar(0.8).add(this.a.set(a * 1.6, w.stand.lift > 0.1 ? 0 : 1.3, c * 1.6)), this.under, seed); return E; }
    const b = BUILD[this.q.kind], L = E.last = lastSteps(this.q.kind as Big, (w.hit.y - b.vy) / b.vr, E.v > 3, seed);
    if (L.way === 'drops') this.fell(E); else { const to = wayOut(R.position.x, R.position.z, yaw, L.far, L.way === 'ploughs' ? 3.2 : 1.2, [...this.at.trunks(), ...this.at.logs()], this.eye, -this.place.yaw, floor, (x, z) => this.at.wet(x / S, z / S)); E.to = to.yaw; L.far = to.far; }
    return E;
  }
  /** Its legs go. */
  private fell(E: NonNullable<Stalk['end']>) { this.bed = this.m.sunk; const P = this.poses ?? { was: poseOf(this.m), now: poseOf(this.m), dt: 0 }; E.body = new Downed(this.m, P.was, P.now, P.dt, E.last!.way, this.under, { seed: this.q.seed + this.shot![0], grip: mix(0.55, 0.44, clamp(U.snow.value * 2)), trunks: this.at.trunks().filter((t) => Math.hypot(t.x - this.m.root.position.x, t.z - this.m.root.position.z) < 9) }); }
  /** It comes down, and you hear it: a moose shakes the ground. Once or twice, however many parts of it land. */
  private lowered = 0; private thuds = 0; private thudAt = -1e9;
  private thud(t: Thud, big: boolean) {
    const moose = this.q.kind === 'moose', k = clamp(t.hard / 4), s = this.g.s; this.kick_(t.at, big ? 0.35 + 0.65 * k : 0.12, big ? 3 : 2);
    if (t.hard < (big ? 1.1 : 0.8) || this.clock - this.thudAt < 260 || this.thuds > 2) return; this.thuds++; this.thudAt = this.clock;
    const at = { x: s.x + t.at.x / S - this.place.x, y: s.y + t.at.z / S - this.place.y }; rec('fall', { gain: (moose ? 0.42 : big ? 0.28 : 0.07) * (0.5 + 0.5 * k), at, reach: big ? 26 : 12, rate: moose ? 0.62 : big ? 0.8 : 1.5, claim: false });
  }
  /** What it throws up as it slides along on its chest. */
  private plough(D: Downed, dt: number) { const v = Math.hypot(D.speed.x, D.speed.z); if (D.down < 0 || v < 0.8) return; this.end!.ploughed += v * dt; if (this.end!.ploughed > 0.22) { this.end!.ploughed = 0; this.kick_(this.a.copy(D.chest).setY(this.at.floor(D.chest.x / S, D.chest.z / S)), 0.3 + 0.1 * v, 2, D.speed); } }
  private kick_(p: THREE.Vector3, k: number, n: number, on?: THREE.Vector3) {
    const snow = U.snow.value > 0.25, any = (w: number) => (Math.random() - 0.5) * w;
    for (let i = 0; i < n; i++) this.at.puffs.add(p.x + any(0.5), p.y + 0.05, p.z + any(0.5), any(1.6 * k) + (on?.x ?? 0) * 0.35, (0.4 + Math.random()) * 1.3 * k, any(1.6 * k) + (on?.z ?? 0) * 0.35, snow ? 0.9 + 0.5 * Math.random() : 0.5, snow ? 0.07 : 0.04, snow ? 0.4 * k : 0.05, snow ? 0.55 : 0.85, snow ? [0.9, 0.92, 0.95] : [0.3, 0.24, 0.16], snow ? 1.6 : 6);
  }
  private eye = new THREE.Vector3();
  /** The way it faces, over the map (0: x, 1: y). */
  private dir(s: Stand, k: 0 | 1) { const a = Math.sin(this.place.yaw), c = Math.cos(this.place.yaw), u = s.way * s.side, r = -s.end; return k ? -c * r + a * u : a * r + c * u; }

  // ---------- Each frame ----------

  /** It's in sight: the moments start to count. */
  start() { if (this.began) return; this.began = true; this.el.classList.add('on'); if (BUILD[this.q.kind].neck) { const p = this.m.root.position, s = this.g.s; sound.call('brush', { x: s.x + p.x / S - this.place.x, y: s.y + p.z / S - this.place.y }, 0.6); } }

  update(dt: number) {
    if (this.over) return;
    this.clock += dt * 1000;
    if (this.began && !this.away) this.t += dt * 1000;
    if (this.keys.size) { const k = dt * 260 * (this.drawing === null ? 1 : 0.6), h = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0); this.turn((h('arrowright', 'd') - h('arrowleft', 'a')) * k, (h('arrowdown', 's') - h('arrowup', 'w')) * k); }
    // The mouse is up against the side of the window: keep turning that way.
    if (this.edge && !document.body.classList.contains('touch')) { const e = this.edge, W = window.innerWidth, H = window.innerHeight; this.turn((e.x >= W - 3 ? 1 : e.x <= 2 ? -1 : 0) * dt * 220, (e.y >= H - 3 ? 1 : e.y <= 2 ? -1 : 0) * dt * 160); }
    this.kick = Math.max(0, this.kick - dt * 3.2);
    if (!this.away) this.nocked = Math.min(1, this.nocked + dt * 1000 / (this.q.tries || this.began ? NOCK_MS : 200));
    if (this.early && this.can) { this.early = false; this.draw(); }
    const held = this.drawing === null ? 0 : this.clock - this.drawing;
    this.pull = this.drawing === null ? Math.max(0, this.pull - dt * (this.away ? 30 : 4)) : clamp(held / DRAW_MS);
    this.up += ((this.drawing !== null || (this.away && this.clock - this.away.at < 500) ? 1 : 0) - this.up) * Math.min(1, dt * (this.away ? 2 : 11));
    // Your hands: they settle after the draw, and start to shake if you hold it.
    const full = held - DRAW_MS, k = WANDER * this.steady * (this.drawing === null ? 0.3 : 1 + 1.2 * Math.exp(-Math.max(0, full) / 300) + 2.4 * clamp((full - HOLD_MS) / 3000)), c = this.clock / 1000 + this.seed;
    if (!this.away) { this.wander.x = k * (Math.sin(c * 1.9) + 0.5 * Math.sin(c * 4.3 + 1) + 0.25 * Math.sin(c * 9.1)); this.wander.y = k * (Math.sin(c * 1.55 + 2) + 0.5 * Math.sin(c * 3.7) + 0.25 * Math.sin(c * 8.3 + 3)); }
    if (this.away) {
      this.shaft(dt);
      if (this.clock >= this.away.ends) { if (this.stays()) this.retry(); else this.finish(this.shot); }
    } else if (this.began && standAt(this.q, this.t, this.fright).does === 'gone') this.finish(null);
    if (!this.over) { this.beast(dt); this.show(); }
  }
  /** It sat through that: another arrow, and another go. */
  private retry() {
    const next = this.at.again(this.shot!);
    if (!next) { this.finish(null); return; }
    dispose(this.away!.model);
    this.away = null; this.shot = null; this.q = next; this.t = 0; this.fright = -1; this.nocked = 0;
    if (next.weapon === 'bow') { this.hands.dispose(); this.hands = this.arm(); this.group.add(this.hands.root); } // one fewer at your hip, and maybe another kind
    this.el.classList.remove('shot', 'told');
    this.say(this.g.s.log[this.g.s.log.length - 1]?.text ?? '');
  }
  private finish(shot: Shot | null) {
    if (this.over) return;
    this.over = true; this.el.classList.add('gone');
    this.at.done(shot);
  }
  private show() {
    const cls = this.el.classList, drawn = this.drawing !== null;
    cls.toggle('drawn', drawn); cls.toggle('full', drawn && this.pull >= 1); cls.toggle('ready', this.can);
    // Its head is up: start to draw now and it'll see you.
    cls.toggle('watched', this.can && !drawn && frightens(this.q, Math.round(this.t) + 120) >= 0);
    const label = drawn ? 'Ease off' : 'Let it go'; if (this.leave.textContent !== label) this.leave.textContent = label;
    const f = window.innerHeight / (this.fov * Math.PI / 180);
    this.dot.style.transform = `translate(${(this.wander.x * f).toFixed(1)}px, ${(-this.wander.y * f).toFixed(1)}px) scale(${(1 + 2.4 * (1 - this.pull)).toFixed(2)})`;
  }
  /** Your eyes: where you stand, looking where you aim; you look harder as you draw. */
  camera(C: THREE.PerspectiveCamera, dt: number) {
    // Your eyes follow it once the shot has landed.
    if (this.away?.struck && this.seen && this.clock - this.away.at - this.away.hit.ms > 700) { const s = this.seen, k = 1 - Math.exp(-dt * 3.2), y = (this.end?.body ? this.end.body.at.y + 0.1 : this.m.root.position.y + BUILD[this.q.kind].y * 0.7) - this.y0 - EYE; this.aim.yaw += (clamp(Math.atan2(s.u, s.r), -ROUND, ROUND) - this.aim.yaw) * k; this.aim.pitch += (clamp(Math.atan2(y, s.r), -UPDOWN, UPDOWN) - this.aim.pitch) * k; }
    const wide = C.aspect > 1, base = wide ? (this.size < 0.02 ? 32 : 40) : 50, near = clamp((wide ? 770 : 1000) * this.size, wide ? 13 : 17, wide ? 26 : 34), want = mix(base, near, this.drawing !== null || this.away ? ease(0.1, 1, Math.max(this.pull, this.away ? 1 : 0)) : 0);
    this.fov = this.fov ? this.fov + (want - this.fov) * Math.min(1, dt * (this.still ? 30 : 6)) : want;
    C.fov = this.fov; C.near = 0.05; C.clearViewOffset(); C.updateProjectionMatrix();
    C.position.set(this.place.x * S, this.y0 + EYE, this.place.y * S); this.eye.copy(C.position);
    C.rotation.order = 'YXZ'; C.rotation.set(this.aim.pitch, -(this.place.yaw + this.aim.yaw), 0); C.updateMatrixWorld();
    this.marks(C);
    this.hands.pose(C, { pull: this.pull, up: this.up, kick: this.kick, loaded: this.away ? 0 : this.nocked, wx: this.wander.x, wy: this.wander.y, t: this.clock / 1000 });
    // You let your bow down to watch it fall.
    if (this.end) { this.lowered += dt; this.hands.root.translateY(-0.6 * ease(0.35, 1.3, this.lowered)); }
  }
  /** The first few hunts, a ring shows where the heart is; and after any shot, a mark shows where it went. */
  private marks(C: THREE.PerspectiveCamera) {
    const put = (e: HTMLElement, on: boolean, p: THREE.Vector3 | null, size = 0) => {
      e.style.display = on ? 'block' : 'none';
      if (!on || !p) return;
      const v = p.project(C);
      e.style.transform = `translate(${((v.x / 2) * window.innerWidth).toFixed(1)}px, ${((-v.y / 2) * window.innerHeight).toFixed(1)}px) translate(-50%, -50%)`;
      if (size) e.style.width = e.style.height = `${size.toFixed(1)}px`;
    };
    const w = this.away, s = this.seen, b = BUILD[this.q.kind];
    if (this.teach && this.began && !w && s) {
      const now = standAt(this.q, this.t, this.fright), y = this.at.floor(...this.tile(now.u, now.r)) - this.m.sunk - this.y0;
      put(this.heart, this.fright < 0 && now.does !== 'gone', this.point(this.a, now.u + now.way * b.vf * now.side, y + b.vy, now.r, 0), 2 * b.vr / now.r * window.innerHeight / (2 * Math.tan(this.fov * Math.PI / 360)));
    } else put(this.heart, false, null);
    put(this.mark, !!w?.struck && this.clock - w.at - w.hit.ms < 1700, w?.struck ? this.point(this.a, w.hit.u, w.hit.y, w.hit.r, w.slope) : null);
  }
  dispose() {
    for (const f of this.off) f();
    this.el.remove(); this.hands.dispose(); this.m.dispose();
    if (this.away) dispose(this.away.model);
    this.group.removeFromParent(); this.plain.dispose();
  }
}
const FORWARD = new THREE.Vector3(0, 0, -1);

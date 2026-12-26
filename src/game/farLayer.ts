/**
 * Deep winter, step 2 (owner, Dec 26): the far country in the 2D game. The moose standing about their yard (they walk off when
 * they hear you), your toboggan on its line behind you or stood up at camp, and you, down in the deep snow as far as you wade.
 * far-look.ts says what there is to see, for both games; this only draws it. Looks only, never touches the sim.
 */
import Phaser from 'phaser';
import type { Game } from '../sim/game';
import { hash2 } from '../sim/rng';
import { isLand } from './critter-spots';
import { mooseAbout, packedAt, sledPlace, type Stander } from './far-look';
import { yardOf } from '../sim/yard';
import { LINE, LONG, drawAlong, standBy, type Lying, type Px } from './sled-look';
import { OBJ_ART } from './art/sprites';
import { CRITTER_FRAMES } from './art/critters';
import { TS } from './textures';
import { UP, lift, stand } from './view';

/** You: where your feet are and how high your hands are over them (world px), whether you're walking, and whether you're out of it (indoors, or being flown out). */
export interface Me extends Px { depth: number; walking: boolean; away: boolean; /** The way you face. */ dx: number; dy: number }
interface Moose { at: Stander; img: Phaser.GameObjects.Image; x: number; y: number; mode: 'in' | 'on' | 'off'; t: number; next: number; dx: number; dy: number }

const MOOSE_SC = 1.3 / OBJ_ART;
/** Seconds a moose takes to walk in and to walk off, and how far (world px). */
const COME = 3.4, GO = 4.6, WAY = 2.8 * TS;
/** How far down you go wading to the full (world px): over the knee. */
const SINK = 5.6;
/** Seconds you stand by your shelter before you stand the toboggan up, and how near (tiles). */
const LET_GO = 1.2, HOME = 4.5;
/** Your feet and legs out of sight in the snow: `d` world px of the figure's height. */
export function cropFeet(img: Phaser.GameObjects.Image, d: number) {
  if (d > 0) img.setCrop(0, 0, img.frame.width, img.frame.height - d * OBJ_ART);
  else if (img.isCropped) img.setCrop();
}
const ease = (t: number) => t * t * (3 - 2 * t);

export class FarLayer {
  private herd: Moose[] = [];
  private look = 0;
  private begun = false;
  private sled: { img: Phaser.GameObjects.Image; up: Phaser.GameObjects.Image; line: Phaser.GameObjects.Graphics } | null = null;
  private lying: Lying = { front: { x: 0, y: 0 }, back: { x: 0, y: 0 } };
  private how: 'behind' | 'camp' | null = null;
  private still = 0;
  private home = -1;
  private was: Px = { x: NaN, y: NaN };
  private snow: { hole: Phaser.GameObjects.Image; lip: Phaser.GameObjects.Image; flecks: { img: Phaser.GameObjects.Image; vx: number; vy: number; h: number; vh: number; t: number }[] } | null = null;
  private down = 0;
  private lastFleck: Px = { x: 0, y: 0 };

  constructor(private scene: Phaser.Scene, private g: Game, private treeAt: (x: number, y: number) => Phaser.GameObjects.Image | null,
    /** Brush moving as one of them shifts or makes off (tiles). */ private heard?: (x: number, y: number, off: boolean) => void) {}

  update(dt: number, me: Me) { this.moose(dt); this.toboggan(dt, me); }

  // ---------- The moose in their yard ----------

  private moose(dt: number) {
    this.look -= dt;
    if (this.look <= 0) { this.look = 0.4; this.muster(); }
    for (const m of [...this.herd]) this.stir(m, dt);
  }
  /** Who's there now: the ones no longer to be seen walk off, and any new ones come in out of the trees. */
  private muster() {
    const now = mooseAbout(this.g), here = this.herd.filter((m) => m.mode !== 'off'), v = this.scene.cameras.main.worldView, off = here.filter((m) => !now.some((p) => p.x === m.at.x && p.y === m.at.y));
    for (const m of off) {
      const dx = m.x - this.g.s.x * TS, dy = m.y - this.g.s.y * TS, d = Math.hypot(dx, dy) || 1;
      Object.assign(m, { mode: 'off', t: 0, dx: dx / d, dy: dy / d });
      if (v.contains(m.x, m.y)) this.heard?.(m.x / TS, m.y / TS, true);
    }
    for (const p of now) {
      const old = here.find((m) => m.at.x === p.x && m.at.y === p.y), x = p.x * TS, y = (p.y + 0.3) * TS;
      if (old) { old.at = p; continue; }
      const a = p.a, come = this.begun && v.contains(x, y), img = stand(this.scene.add.image(x, y, 'moose_stand').setOrigin(0.5, 1), MOOSE_SC).setAlpha(come ? 0 : 1);
      this.herd.push({ at: p, img, x, y, mode: come ? 'in' : 'on', t: 0, next: 1 + Math.random() * 3, dx: Math.cos(a), dy: Math.sin(a) });
    }
    this.begun = true;
  }
  private stir(m: Moose, dt: number) {
    m.t += dt;
    const { img } = m, walk = `moose_walk${Math.floor(m.t * 3.2) % CRITTER_FRAMES}`;
    let x = m.x, y = m.y;
    if (m.mode === 'in') {
      const p = Math.min(1, m.t / COME), left = (1 - ease(p)) * WAY;
      x += m.dx * left; y += m.dy * left;
      img.setTexture(walk).setFlipX(m.dx > 0).setAlpha(Math.min(1, m.t / 0.7));
      if (p >= 1) { m.mode = 'on'; m.t = 0; }
    } else if (m.mode === 'off') {
      // Its head comes up first, or it heaves itself out of its bed; then it's away into the trees.
      const up = 0.5, p = Math.max(0, m.t - up) / GO;
      x += m.dx * WAY * 1.8 * p * p; y += m.dy * WAY * 1.8 * p * p;
      img.setTexture(p > 0 ? walk : 'moose_stand').setAlpha(1 - Math.max(0, p - 0.45) / 0.55);
      if (p > 0) img.setFlipX(m.dx < 0);
      if (p >= 1) { img.destroy(); this.herd.splice(this.herd.indexOf(m), 1); return; }
    } else {
      const lie = m.at.pose === 'lie';
      m.next -= dt;
      if (m.next <= 0) { m.next = 3 + Math.random() * 5; if (!lie && Math.random() < 0.2) this.heard?.(x / TS, y / TS, false); }
      // Browsing, it chews with its head down between twigs.
      const tex = lie ? 'moose_lie' : m.at.pose === 'feed' && m.next > 1.6 ? 'moose_feed' : 'moose_stand';
      if (img.texture.key !== tex) img.setTexture(tex);
      img.setAlpha(1).setFlipX(Math.cos(m.at.a) < 0).setScale(MOOSE_SC, MOOSE_SC * UP * (1 + Math.sin(m.t * (lie ? 1.1 : 1.5)) * 0.006));
    }
    img.setPosition(x, y).setDepth(y);
  }
  /** Their feet (world px), so the cutaway round you doesn't uncover one standing further off. */
  grounded(): Px[] { return this.herd.filter((m) => m.img.alpha >= 0.3).map((m) => ({ x: m.img.x, y: m.img.y })); }
  /** Their noses, for breath in the cold. */
  mouths() {
    return this.herd.filter((m) => m.img.alpha >= 0.3).map((m, i) => {
      const { img } = m, dir = img.flipX ? -1 : 1, [fx, fy] = img.texture.key === 'moose_lie' ? [0.42, -0.5] : img.texture.key === 'moose_feed' ? [0.42, -0.87] : [0.44, -0.41];
      return { id: `yard${i}`, x: img.x + dir * fx * img.displayWidth, y: img.y + fy * img.displayHeight, dir, dy: 0, big: 2.2, depth: img.depth + 1 };
    });
  }

  // ---------- The toboggan ----------

  private toboggan(dt: number, me: Me) {
    const place = sledPlace(this.g);
    if (!place) { this.sled?.img.setVisible(false); this.sled?.up.setVisible(false); this.sled?.line.clear(); this.how = null; return; }
    const s = this.sled ??= {
      img: this.scene.add.image(0, 0, 'toboggan').setScale(1 / OBJ_ART).setDepth(-2.2).setAlpha(0),
      up: stand(this.scene.add.image(0, 0, 'toboggan_up').setOrigin(0.5, 1), 1 / OBJ_ART).setAlpha(0),
      line: this.scene.add.graphics().setDepth(-2.1),
    };
    const jump = Math.hypot(me.x - this.was.x, me.y - this.was.y);
    this.was = { x: me.x, y: me.y };
    this.still = me.walking ? 0 : this.still + dt;
    const at = place === 'camp' ? this.spot() : null;
    // Just begun, or carried off somewhere else altogether: it's there already.
    if (!this.how || !(jump < 3 * TS)) { this.how = at ? 'camp' : 'behind'; if (at) this.home = this.g.s.minute; this.take(me); s.img.setAlpha(at ? 0 : 1); s.up.setAlpha(at ? 1 : 0); }
    if (at && this.how === 'behind' && (me.away || (this.still > LET_GO && Math.hypot(at.x - me.x, at.y - me.y) < HOME * TS))) { this.how = 'camp'; this.home = this.g.s.minute; }
    if (!at && this.how === 'camp') { this.how = 'behind'; this.take(me); }
    if (this.how === 'behind') drawAlong(this.lying, me);
    const { front: F, back: B } = this.lying, k = Math.min(1, dt * 3.5), to = (img: Phaser.GameObjects.Image, on: boolean) => { img.setAlpha(img.alpha + ((on ? 1 : 0) - img.alpha) * k).setVisible(img.alpha > 0.02 || on); };
    to(s.img, this.how === 'behind' && !me.away); to(s.up, this.how === 'camp');
    if (s.img.visible) {
      const tex = this.laden() ? 'toboggan_load' : 'toboggan';
      if (s.img.texture.key !== tex) s.img.setTexture(tex);
      s.img.setPosition((F.x + B.x) / 2, (F.y + B.y) / 2).setRotation(Math.atan2(F.y - B.y, F.x - B.x) + Math.PI / 2);
    }
    if (at) s.up.setPosition(at.x, at.y).setDepth(at.y);
    this.rope(s.line, me, this.how === 'behind' && !me.away ? s.img.alpha : 0);
  }
  /** Whether what you last packed out is still on it: not once you've been back at camp. */
  private laden() { return (packedAt(this.g) ?? -1) > this.home; }
  /** What's sliding along behind you, for its sound. */
  get drags(): 'empty' | 'loaded' | null { return this.how !== 'behind' ? null : this.laden() ? 'loaded' : 'empty'; }
  /** The line from both ends of its front bar to a knot, and from there up to your hands, hanging when it's slack. */
  private rope(gx: Phaser.GameObjects.Graphics, me: Me, a: number) {
    gx.clear();
    if (a < 0.05) return;
    const { front: F, back: B } = this.lying, l = Math.hypot(F.x - B.x, F.y - B.y) || 1, nx = -(F.y - B.y) / l, ny = (F.x - B.x) / l, hand = { x: me.x, y: me.y - lift(8.5 - this.down * 0.6) }, d = Math.hypot(me.x - F.x, me.y - F.y), sag = 1.5 + Math.max(0, LINE - d) * 0.5;
    const on = (t: number) => ({ x: F.x + (hand.x - F.x) * t, y: F.y + (hand.y - F.y) * t + Math.sin(t * Math.PI) * sag }), knot = on(0.3);
    gx.setDepth(F.y > me.y ? me.depth + 0.4 : -2.1).lineStyle(0.6, 0x8a7656, a);
    for (const s of [-1, 1]) gx.lineBetween(F.x + nx * s * 2.4, F.y + ny * s * 2.4, knot.x, knot.y);
    for (let i = 0, p = knot; i < 6; i++) { const q = on(0.3 + (0.7 * (i + 1)) / 6); gx.lineBetween(p.x, p.y, q.x, q.y); p = q; }
  }
  private take(me: Me) {
    const d = Math.hypot(me.dx, me.dy) || 1, dx = me.dx / d, dy = (me.dy || (me.dx ? 0 : 1)) / d;
    this.lying = { front: { x: me.x - dx * LINE, y: me.y - dy * LINE }, back: { x: me.x - dx * (LINE + LONG), y: me.y - dy * (LINE + LONG) } };
  }
  private spotKey = ''; private spotAt: Px | null = null;
  /** Where it stands: worked out again when what's built changes. */
  private spot(): Px | null {
    const g = this.g, a = g.haulAnchor(), key = a ? `${a.x},${a.y}|${g.s.structures.length}` : '';
    if (key !== this.spotKey) {
      this.spotKey = key;
      const taken = new Set(g.s.structures.map((st) => g.idx(st.x, st.y)));
      this.spotAt = standBy(g, (x, y) => g.inBounds(x, y) && isLand(g.world, x, y) && !taken.has(g.idx(x, y)) && !this.treeAt(x, y) && !this.treeAt(x, y + 1));
    }
    return this.spotAt;
  }
  /** How far down in the snow you are now (world px). */
  get sunk() { return this.down; }
  /** For checks. */
  /** For the browser checks: what's shown, and where the yard is. */
  about() { return { yard: yardOf(this.g), moose: this.herd.map((m) => m.img.texture.key), sled: this.how, down: this.down, lying: this.lying }; }

  // ---------- Wading ----------

  /** Down in the snow by so much (0 to 1): your feet and legs go out of sight in it. Returns how far down you are now (world px). */
  wade(dt: number, depth: number, img: Phaser.GameObjects.Image, foot: Px, walking: boolean): number {
    this.down += (depth * SINK - this.down) * Math.min(1, dt * 7);
    if (Math.abs(this.down - depth * SINK) < 0.05) this.down = depth * SINK;
    const d = this.down, s = this.snow;
    if (d <= 0) {
      cropFeet(img, 0);
      if (s) { s.hole.setVisible(false); s.lip.setVisible(false); this.fall(dt, img.depth); }
      return 0;
    }
    cropFeet(img, d);
    const w = this.snow ??= { hole: this.scene.add.image(0, 0, 'wade_hole'), lip: this.scene.add.image(0, 0, 'wade_lip'), flecks: [] };
    const a = Math.min(1, d / 2.4), size = (0.72 + 0.28 * (d / SINK)) / OBJ_ART;
    w.hole.setVisible(true).setPosition(foot.x, foot.y - 0.6).setScale(size).setAlpha(a).setDepth(img.depth - 0.2);
    w.lip.setVisible(true).setPosition(foot.x, foot.y + 0.9).setScale(size).setAlpha(a).setDepth(img.depth + 0.2);
    if (walking && depth > 0 && Math.hypot(foot.x - this.lastFleck.x, foot.y - this.lastFleck.y) > 6) this.kick(foot, d / SINK);
    this.fall(dt, img.depth);
    return d;
  }
  /** Loose snow comes off your legs at each step. */
  private kick(foot: Px, deep: number) {
    this.lastFleck = { x: foot.x, y: foot.y };
    const L = this.snow!.flecks;
    for (let i = 0, n = Math.round(1 + 3 * deep); i < n; i++) {
      let f = L.find((q) => !q.img.visible);
      if (!f) { if (L.length >= 14) return; f = { img: this.scene.add.image(0, 0, 'fleck'), vx: 0, vy: 0, h: 0, vh: 0, t: 0 }; L.push(f); }
      const h = hash2(Math.round(foot.x * 7), Math.round(foot.y * 5) + i), side = ((h & 255) / 255 - 0.5) * 2;
      Object.assign(f, { vx: side * 16, vy: (((h >> 8) & 255) / 255 - 0.3) * 8, h: 1, vh: 14 + ((h >> 16) & 15) * deep, t: 0 });
      f.img.setVisible(true).setPosition(foot.x + side * 4, foot.y + 0.6).setScale((0.7 + ((h >> 20) & 7) / 10) / OBJ_ART);
    }
  }
  private fall(dt: number, depth: number) {
    for (const f of this.snow!.flecks) {
      if (!f.img.visible) continue;
      f.t += dt; f.vh -= 90 * dt; const h = f.h + f.vh * dt; f.img.x += f.vx * dt; f.img.y += f.vy * dt - lift(h - f.h); f.h = h;
      f.img.setAlpha(Math.min(1, 2 - f.t * 3)).setDepth(depth + 0.3);
      if (h <= 0 || f.t > 0.66) f.img.setVisible(false);
    }
  }

  destroy() {
    for (const m of this.herd) m.img.destroy();
    this.sled?.img.destroy(); this.sled?.up.destroy(); this.sled?.line.destroy();
    this.snow?.hole.destroy(); this.snow?.lip.destroy(); this.snow?.flecks.forEach((f) => f.img.destroy());
    this.herd = []; this.sled = null; this.snow = null;
  }
}

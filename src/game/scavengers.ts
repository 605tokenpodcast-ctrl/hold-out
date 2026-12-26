/**
 * #58 camp robbers in the world: grey jays hopping round camp when fresh food lies about, a raven
 * pair circling high over a kill left in the woods, and scavengers' prints round it. Rules in
 * camp-birds.ts; this only draws them. Deep winter: ravens up over the moose's yard at first light too, or crossing
 * overhead on their way to it when it's too far off to see. Looks only, never touches the sim.
 */
import Phaser from 'phaser';
import type { Game } from '../sim/game';
import { Tile } from '../sim/world';
import { snowCover } from '../sim/climate';
import { hash2 } from '../sim/rng';
import { TS } from './textures';
import { OBJ_ART } from './art/sprites';
import { CRITTER_FRAMES } from './art/critters';
import { lift, stand } from './view';
import { robbers, jaySpots, scavenged } from './camp-birds';
import { ravensOver } from './far-look';
import type { Print } from './critter-spots';

interface Jay {
  img: Phaser.GameObjects.Image;
  /** Where it is, and where it's going (world px, at its feet). */
  x: number; y: number; tx: number; ty: number;
  /** 'in' flying in, 'on' on the ground, 'off' flying away. */
  mode: 'in' | 'on' | 'off';
  t: number; next: number; hop: number; face: number;
}
interface Raven { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; ph: number; r: number; w: number; beat: number }

const JAY_SC = 1 / OBJ_ART;
const RAVEN_AIR = 40; // world px above the ground
const RAVEN_R = 2.8 * TS;
const RAVEN_SC = 0.8 / OBJ_ART; // a raven spans about two-thirds of an eagle
/** Further off than this (tiles) you see them only going over; how far they fly from edge to edge, how fast (world px a second), and seconds between. */
const RAVEN_FAR = 24, PASS = 34 * TS, PASS_SPEED = 62, PASS_EVERY = [14, 26] as const;

export class CampRobbers {
  private jays: Jay[] = [];
  private ravens: Raven[] = [];
  private ravenAlpha = 0;
  private ravenAt: { x: number; y: number } | null = null;
  private ravenWant = 0;
  /** A pair on their way over to the yard: where from, the way they fly (unit), and seconds since. */
  private pass: { x: number; y: number; dx: number; dy: number; t: number; birds: Phaser.GameObjects.Image[] } | null = null;
  private toYard: { x: number; y: number } | null = null;
  private nextPass = 1.5;
  private prints: Phaser.GameObjects.Image[] = [];
  private printKey = '';
  private check = 0;
  private slot = -1;

  constructor(
    private scene: Phaser.Scene,
    private g: Game,
    /** The tree image standing on a tile, if any: jays keep to open ground where you can see them. */
    private treeAt: (x: number, y: number) => Phaser.GameObjects.Image | null,
  ) {}

  update(dt: number) {
    this.check -= dt;
    if (this.check <= 0) { this.check = 1.5; this.plan(); }
    for (const j of [...this.jays]) this.animateJay(j, dt);
    this.animateRavens(dt);
    this.passOver(dt);
  }

  /** Every second and a half: how many jays, where they sit; whether the ravens are up. */
  private plan() {
    const g = this.g, s = g.s;
    const r = robbers(g);
    // Jays.
    const slot = Math.floor(s.minute / 30);
    const want = r.camp && r.jays ? this.spots(r.camp, r.jays, slot) : [];
    const sitting = this.jays.filter((j) => j.mode !== 'off');
    while (sitting.length > want.length) { const j = sitting.pop()!; this.leave(j); }
    want.forEach((p, i) => {
      const wx = p.x * TS, wy = p.y * TS;
      const j = sitting[i];
      if (!j) { this.arrive(wx, wy); return; }
      if (slot !== this.slot && (Math.abs(j.tx - wx) > 1 || Math.abs(j.ty - wy) > 1)) { j.tx = wx; j.ty = wy; j.mode = 'in'; j.t = 0; }
    });
    this.slot = slot;
    // Ravens.
    const yard = r.ravens ? null : ravensOver(g), far = !!yard && Math.hypot(yard.x - s.x, yard.y - s.y) > RAVEN_FAR, up = r.ravens ?? (far ? null : yard);
    this.toYard = far ? yard : null;
    this.ravenAt = up ? { x: up.x * TS, y: up.y * TS } : this.ravenAt;
    if (up && !this.ravens.length) this.spawnRavens();
    this.ravenWant = up ? 1 : 0;
    // Prints round the kill once scavengers have been at it.
    const cc = s.carcass;
    const snow = snowCover(g.season) > 0.25;
    const key = cc && scavenged(g) ? `${cc.x},${cc.y},${snow ? 1 : 0}` : '';
    if (key !== this.printKey) {
      this.printKey = key;
      for (const p of this.prints) p.destroy();
      this.prints = [];
      if (cc && key) {
        const tint = snow ? 0x5c6f90 : 0x241a10, alpha = snow ? 0.55 : 0.45;
        this.prints = scavengerPrints(cc.x, cc.y, hash2(s.seed ^ 0x5ca7, cc.x * 4096 + cc.y), (x, y) => this.land(x, y))
          .map((p) => this.scene.add.image(p.x, p.y, 'paw_canid').setRotation(p.rot).setScale(1 / OBJ_ART).setTint(tint).setAlpha(alpha).setDepth(-3));
      }
    }
  }

  private land(x: number, y: number): boolean {
    const g = this.g;
    if (!g.inBounds(x, y)) return false;
    const t = g.tileAt(x, y);
    return t === Tile.Meadow || t === Tile.Forest || t === Tile.Sand || t === Tile.Bog || t === Tile.Rock;
  }

  private spots(camp: { x: number; y: number }, n: number, slot: number) {
    const g = this.g, s = g.s;
    const built = new Set(s.structures.filter((st) => st.built && st.type !== 'rack').map((st) => g.idx(st.x, st.y)));
    const rack = s.structures.find((st) => st.built && st.type === 'rack' && Math.hypot(st.x - camp.x, st.y - camp.y) <= 4) ?? null;
    const ok = (x: number, y: number) => this.land(x, y) && !built.has(g.idx(x, y));
    // Open ground you can see: no tree on the tile, nor one just below whose crown would hide them.
    // A camp deep in the trees: they hop about under them all the same.
    const tiers = [
      (x: number, y: number) => ok(x, y) && !this.treeAt(x, y) && !this.treeAt(x, y + 1),
      (x: number, y: number) => ok(x, y) && !this.treeAt(x, y),
      ok,
    ];
    let spots: { x: number; y: number }[] = [];
    for (const t of tiers) { spots = jaySpots(camp, n, slot, s.seed, t, rack); if (spots.length >= n) break; }
    return spots;
  }

  private arrive(x: number, y: number) {
    const a = Math.random() * Math.PI * 2;
    const sx = x + Math.cos(a) * 5 * TS, sy = y + Math.sin(a) * 5 * TS - lift(30);
    const img = stand(this.scene.add.image(sx, sy, 'jay_hop').setOrigin(0.5, 1), JAY_SC).setAlpha(0);
    this.jays.push({ img, x: sx, y: sy, tx: x, ty: y, mode: 'in', t: 0, next: 1 + Math.random() * 2, hop: 0, face: x > sx ? 1 : -1 });
  }

  private leave(j: Jay) {
    const a = Math.random() * Math.PI * 2;
    j.mode = 'off'; j.t = 0;
    j.tx = j.x + Math.cos(a) * 5 * TS; j.ty = j.y + Math.sin(a) * 5 * TS - lift(30);
  }

  private animateJay(j: Jay, dt: number) {
    j.t += dt;
    const img = j.img;
    if (j.mode === 'in' || j.mode === 'off') {
      // A quick, swooping flight: straight to the spot, wings going.
      const dur = j.mode === 'in' ? 0.9 : 1.1;
      const k = Math.min(1, dt / Math.max(0.05, dur - j.t + dt));
      j.x += (j.tx - j.x) * k; j.y += (j.ty - j.y) * k;
      j.face = j.tx >= j.x ? 1 : -1;
      img.setTexture(Math.floor(j.t * 14) % 2 ? 'jay_hop' : 'jay').setFlipX(j.face < 0);
      img.setAlpha(j.mode === 'in' ? Math.min(1, j.t / 0.3) : Math.max(0, 1 - j.t / dur));
      if (j.t >= dur) {
        if (j.mode === 'off') { img.destroy(); this.jays.splice(this.jays.indexOf(j), 1); return; }
        j.mode = 'on'; j.x = j.tx; j.y = j.ty;
      }
      img.setPosition(j.x, j.y).setDepth(j.mode === 'on' ? j.y : 5e5);
      return;
    }
    // On the ground: peck, look round, hop a step now and then.
    j.next -= dt;
    if (j.next <= 0) {
      j.next = 0.8 + Math.random() * 2.4;
      if (Math.random() < 0.55) { j.hop = 0.001; j.face = Math.random() < 0.5 ? 1 : -1; }
      else j.face = -j.face;
    }
    let hop = 0;
    if (j.hop > 0) {
      j.hop += dt;
      const p = Math.min(1, j.hop / 0.22);
      hop = Math.sin(p * Math.PI) * 2.2;
      j.x += j.face * dt * 14;
      if (Math.abs(j.x - j.tx) > 6) j.face = j.x > j.tx ? -1 : 1;
      if (p >= 1) j.hop = 0;
    }
    img.setTexture(j.hop > 0 ? 'jay_hop' : 'jay').setFlipX(j.face < 0).setAlpha(1);
    img.setPosition(j.x, j.y - lift(hop)).setDepth(j.y);
  }

  private spawnRavens() {
    for (let i = 0; i < 2; i++) {
      const img = this.scene.add.image(0, 0, 'raven_fly0').setScale(RAVEN_SC).setAlpha(0).setDepth(5e5);
      const shadow = this.scene.add.image(0, 0, 'raven_fly0').setScale(RAVEN_SC).setTint(0x000000).setAlpha(0).setDepth(-2);
      this.ravens.push({ img, shadow, ph: i * Math.PI + Math.random(), r: RAVEN_R * (i ? 0.8 : 1.05), w: 0.42 + i * 0.07, beat: Math.random() * 3 });
    }
  }

  private animateRavens(dt: number) {
    if (!this.ravens.length || !this.ravenAt) return;
    this.ravenAlpha += (this.ravenWant - this.ravenAlpha) * Math.min(1, dt * 0.8);
    if (this.ravenWant === 0 && this.ravenAlpha < 0.02) {
      for (const r of this.ravens) { r.img.destroy(); r.shadow.destroy(); }
      this.ravens = []; this.ravenAlpha = 0;
      return;
    }
    const c = this.ravenAt;
    for (const r of this.ravens) {
      r.ph += r.w * dt;
      const x = c.x + Math.cos(r.ph) * r.r, y = c.y + Math.sin(r.ph) * r.r; // the camera foreshortens the circle (#86)
      const head = r.ph + Math.PI / 2;
      // Mostly soaring; a few deep wingbeats now and then.
      r.beat -= dt;
      if (r.beat <= -0.9) r.beat = 2 + Math.random() * 3;
      const frame = r.beat < 0 ? Math.floor(-r.beat * 8) % CRITTER_FRAMES : 0;
      r.img.setTexture(`raven_fly${frame}`).setRotation(head).setPosition(x, y - lift(RAVEN_AIR)).setAlpha(this.ravenAlpha);
      r.shadow.setTexture(`raven_fly${frame}`).setRotation(head).setPosition(x + 12, y + 8).setAlpha(this.ravenAlpha * 0.16);
    }
  }

  /** First light, and the moose's yard is far off: a pair goes over now and then, straight toward it. */
  private passOver(dt: number) {
    const s = this.g.s, p = this.pass;
    if (p) {
      p.t += dt;
      const on = p.t * PASS_SPEED, head = Math.atan2(p.dy, p.dx), a = Math.min(1, p.t / 0.8, Math.max(0, (PASS - on) / 60));
      p.birds.forEach((b, i) => {
        const shadow = i > 1, k = i % 2, back = k * 22, side = (k ? 13 : -4) + Math.sin(p.t * 0.9 + k * 2) * 3, x = p.x + p.dx * (on - back) - p.dy * side, y = p.y + p.dy * (on - back) + p.dx * side;
        const beat = (p.t * 1.1 + k * 0.37) % 1.9, frame = beat < 1.1 ? Math.floor(beat * 8) % CRITTER_FRAMES : 0;
        b.setTexture(`raven_fly${frame}`).setRotation(head).setPosition(shadow ? x + 12 : x, shadow ? y + 8 : y - lift(RAVEN_AIR)).setAlpha(a * (shadow ? 0.16 : 1));
      });
      if (on >= PASS) { for (const b of p.birds) b.destroy(); this.pass = null; this.nextPass = PASS_EVERY[0] + Math.random() * (PASS_EVERY[1] - PASS_EVERY[0]); }
      return;
    }
    if (!this.toYard || (this.nextPass -= dt) > 0) return;
    const dx = this.toYard.x - s.x, dy = this.toYard.y - s.y, d = Math.hypot(dx, dy) || 1, off = (Math.random() - 0.5) * 7 * TS, ux = dx / d, uy = dy / d;
    const bird = (shadow: boolean) => { const b = this.scene.add.image(0, 0, 'raven_fly0').setScale(RAVEN_SC).setAlpha(0).setDepth(shadow ? -2 : 5e5); return shadow ? b.setTint(0x000000) : b; };
    this.pass = { x: s.x * TS - ux * PASS / 2 - uy * off, y: s.y * TS - uy * PASS / 2 + ux * off, dx: ux, dy: uy, t: 0, birds: [bird(false), bird(false), bird(true), bird(true)] };
  }

  destroy() {
    for (const b of this.pass?.birds ?? []) b.destroy();
    this.pass = null;
    for (const j of this.jays) j.img.destroy();
    for (const r of this.ravens) { r.img.destroy(); r.shadow.destroy(); }
    for (const p of this.prints) p.destroy();
    this.jays = []; this.ravens = []; this.prints = [];
  }
}

/** Three short lines of fox or wolf prints coming in to the kill from different sides (world px). */
export function scavengerPrints(cx: number, cy: number, salt: number, land: (x: number, y: number) => boolean): Print[] {
  const out: Print[] = [];
  const ox = (cx + 0.5) * TS, oy = (cy + 0.6) * TS;
  for (let line = 0; line < 3; line++) {
    const h = hash2(salt, line);
    const a = (line / 3) * Math.PI * 2 + (h & 255) / 255 * 1.2;
    for (let i = 0; i < 6; i++) {
      const d = (1 + i * 0.5) * TS;
      const side = i % 2 ? 1.6 : -1.6;
      const x = ox + Math.cos(a) * d + Math.cos(a + Math.PI / 2) * side;
      const y = oy + Math.sin(a) * d + Math.sin(a + Math.PI / 2) * side;
      if (!land(Math.floor(x / TS), Math.floor(y / TS))) continue;
      out.push({ x, y, rot: a - Math.PI / 2 }); // toes pointing in towards the kill
    }
  }
  return out;
}

/**
 * #72: draws the pickup (pickup.ts plans it): the ride coming in with its shadow, a rotor or prop
 * blur, a wake or a spray of snow, two medics walking over, and a warm or cool wash over the scene.
 * Also the day-1 floatplane banking away. Looks only.
 */
import Phaser from 'phaser';
import { OBJ_ART } from './art/sprites';
import { makePickupTextures } from './art/pickup';
import { TS } from './textures';
import { rideAt, medicsAt, flightAt, TOTAL, INTRO, type Pickup, type Flight, type RidePose } from './pickup';

/** How high (world px, up the screen) a ride at full height is drawn above its shadow. */
const ALT_PX = 44;
const HIGH = 999_000; // above the trees, below the sky's light map
const KEY: Record<Pickup['ride'], string> = { boat: 'ride_boat', heli: 'ride_heli', plane: 'ride_plane' };
/** Drawn bigger than the art: a helicopter or a plane dwarfs a person. */
const SIZE: Record<Pickup['ride'], number> = { boat: 1.15, heli: 1.7, plane: 1.6 };

interface Puff { img: Phaser.GameObjects.Image; t: number; life: number; vx: number; vy: number; grow: number; a: number }

export class PickupLayer {
  private plan: Pickup | null = null;
  private flight: Flight | null = null;
  private t = 0;
  private body: Phaser.GameObjects.Image | null = null;
  private shade: Phaser.GameObjects.Image | null = null;
  private blur: Phaser.GameObjects.Image | null = null;
  private medics: Phaser.GameObjects.Image[] = [];
  private wash: Phaser.GameObjects.Rectangle | null = null;
  private puffs: Puff[] = [];
  private puffAcc = 0;
  private spin = 0;
  private size = 1;
  private onDone: (() => void) | null = null;

  constructor(private scene: Phaser.Scene) {}

  get running() { return !!this.plan; }

  /** Start the pickup; `done` runs once at the end, or as soon as it's skipped. */
  start(plan: Pickup, done: () => void) {
    this.clear();
    makePickupTextures(this.scene);
    this.plan = plan; this.t = 0; this.onDone = done;
    this.make(KEY[plan.ride], plan.ride);
    this.medics = [0, 1].map(() => this.scene.add.image(0, 0, 'medic_down0').setOrigin(0.5, 1).setScale(1 / OBJ_ART).setVisible(false));
    if (plan.tone !== 'plain') {
      this.wash = this.scene.add.rectangle(0, 0, 10, 10, plan.tone === 'warm' ? 0xffb860 : 0x9fb4d0, 0).setOrigin(0, 0).setDepth(1e6 + 3)
        .setBlendMode(plan.tone === 'warm' ? Phaser.BlendModes.ADD : Phaser.BlendModes.MULTIPLY);
    }
    this.draw(rideAt(plan, 0));
  }

  /** Skip to the end card. */
  skip() { if (this.plan) this.finish(); }

  /** Day 1: the floatplane that dropped you takes off and banks away (doesn't hold anything up). */
  fly(f: Flight) {
    if (this.plan) return;
    this.clear();
    makePickupTextures(this.scene);
    this.flight = f; this.t = 0;
    this.make('ride_plane', 'plane');
  }

  private make(key: string, ride: Pickup['ride']) {
    const s = this.scene;
    this.size = SIZE[ride];
    this.shade = s.add.image(0, 0, key).setScale(1 / OBJ_ART).setTint(0x0a0c10).setTintMode(Phaser.TintModes.FILL).setDepth(-2.4);
    this.body = s.add.image(0, 0, key).setScale(1 / OBJ_ART);
    this.blur = ride === 'boat' ? null : s.add.image(0, 0, ride === 'heli' ? 'ride_rotor' : 'ride_prop').setScale(1 / OBJ_ART);
  }

  /** Steps the scene (real seconds). Returns false once nothing is showing. */
  update(dt: number): boolean {
    if (this.plan) {
      this.t += dt;
      const pose = rideAt(this.plan, this.t);
      this.draw(pose);
      this.drawMedics();
      this.trail(dt, pose, this.plan.ride);
      if (this.wash) {
        const cam = this.scene.cameras.main, v = cam.worldView;
        const k = Math.min(1, this.t / 1.5);
        this.wash.setPosition(v.x - v.width * 0.25, v.y - v.height * 0.25).setSize(v.width * 1.5, v.height * 1.5)
          .setAlpha(this.plan.tone === 'warm' ? 0.2 * k : 0.32 * k);
      }
      if (this.t >= TOTAL) this.finish();
      return true;
    }
    if (this.flight) {
      this.t += dt;
      const pose = flightAt(this.flight, this.t);
      this.draw(pose, pose.bank);
      for (const o of [this.body, this.shade, this.blur]) o?.setAlpha((o === this.shade ? 0.3 * (1 - 0.45 * pose.alt) : 1) * pose.fade);
      this.trail(dt, pose, 'plane');
      if (this.t >= INTRO) { this.clear(); return false; }
      return true;
    }
    this.agePuffs(dt);
    return this.puffs.length > 0;
  }

  private draw(p: RidePose, bank = 0) {
    if (!this.body || !this.shade) return;
    const x = p.x * TS, y = p.y * TS;
    const lift = p.alt * ALT_PX, grow = (1 + 0.35 * p.alt) * this.size;
    // Banked, a plane seen from above looks narrower across its wings.
    const sx = grow / OBJ_ART, sy = (grow * (1 - 0.35 * bank)) / OBJ_ART;
    this.body.setPosition(x, y - lift).setRotation(p.heading).setScale(sx, sy).setDepth(p.alt > 0.04 ? HIGH : y + 6);
    this.shade.setPosition(x + p.alt * 10, y + p.alt * 4).setRotation(p.heading).setScale(this.size / OBJ_ART, (this.size * (1 - 0.35 * bank)) / OBJ_ART)
      .setAlpha(0.3 * (1 - 0.45 * p.alt));
    if (this.blur) {
      this.spin += 0.9;
      if (this.body.texture.key === 'ride_heli') {
        this.blur.setPosition(x, y - lift).setScale(sx, sx).setRotation(this.spin).setDepth(this.body.depth + 1);
      } else {
        const nose = 16.5 * grow;
        this.blur.setPosition(x + Math.cos(p.heading) * nose, y - lift + Math.sin(p.heading) * nose)
          .setRotation(p.heading).setScale((0.5 + Math.random() * 0.2) / OBJ_ART, sy).setDepth(this.body.depth + 1);
      }
    }
  }

  private drawMedics() {
    const ms = medicsAt(this.plan!, this.t);
    this.medics.forEach((img, i) => {
      const m = ms[i];
      if (!m) { img.setVisible(false); return; }
      const side = Math.abs(m.dx) > Math.abs(m.dy) * 0.9;
      const dir = side ? 'side' : m.dy < 0 ? 'up' : 'down';
      const f = m.moving ? Math.floor(this.t * 7.5 + i * 2) % 4 : 0;
      img.setVisible(true).setTexture(`medic_${dir}${f}`).setFlipX(side && m.dx < 0).setPosition(m.x * TS, m.y * TS + 5).setDepth(m.y * TS + 6);
    });
  }

  /** A wake behind a boat, snow thrown up by skis and a rotor's downwash. */
  private trail(dt: number, p: RidePose, ride: Pickup['ride']) {
    this.agePuffs(dt);
    this.puffAcc += dt;
    if (this.puffAcc < 0.07) return;
    this.puffAcc = 0;
    const x = p.x * TS, y = p.y * TS;
    const back = { x: -Math.cos(p.heading), y: -Math.sin(p.heading) };
    const moving = this.plan ? this.t > 0.3 && this.t < 0.3 + 2.7 : this.flight !== null && p.alt < 0.35;
    if (ride === 'boat' && moving) {
      for (const s of [-1, 1]) this.puff(x + back.x * 13 - back.y * s * 3, y + back.y * 13 + back.x * s * 3, -back.y * s * 9, back.x * s * 9, 0.9, 0.55);
    } else if (ride === 'plane' && p.alt < 0.05 && moving) {
      this.puff(x + back.x * 10, y + back.y * 10, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, 0.8, 0.6);
    } else if (ride === 'plane' && this.flight && p.alt < 0.35) {
      this.puff(x + back.x * 10, y + back.y * 10, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 0.8, 0.45);
    } else if (ride === 'heli' && p.alt < 0.6 && p.alt > 0) {
      const a = Math.random() * Math.PI * 2;
      this.puff(x + Math.cos(a) * 6, y + Math.sin(a) * 4, Math.cos(a) * 40, Math.sin(a) * 26, 0.7, 0.5 * (1 - p.alt));
    }
  }

  private puff(x: number, y: number, vx: number, vy: number, life: number, a: number) {
    if (this.puffs.length > 40) return;
    const img = this.scene.add.image(x, y, 'puff').setTint(0xf2f6fa).setDepth(y + 5).setScale(0.6 / OBJ_ART).setAlpha(a);
    this.puffs.push({ img, t: 0, life, vx, vy, grow: 1.8, a });
  }

  private agePuffs(dt: number) {
    for (const p of [...this.puffs]) {
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { p.img.destroy(); this.puffs.splice(this.puffs.indexOf(p), 1); continue; }
      p.img.setPosition(p.img.x + p.vx * dt * (1 - k), p.img.y + p.vy * dt * (1 - k)).setScale((0.6 + p.grow * k) / OBJ_ART).setAlpha(p.a * (1 - k));
    }
  }

  private finish() {
    const done = this.onDone;
    this.onDone = null;
    this.plan = null;
    done?.();
  }

  /** For checks: what's showing. */
  stats() {
    return {
      running: !!this.plan, flying: !!this.flight, t: this.t, ride: this.body?.texture.key ?? null,
      medics: this.medics.filter((m) => m.visible).length, puffs: this.puffs.length,
    };
  }

  private clear() {
    for (const o of [this.body, this.shade, this.blur]) o?.destroy();
    this.body = this.shade = this.blur = null;
    this.flight = null;
  }

  destroy() {
    this.clear();
    for (const m of this.medics) m.destroy();
    this.medics = [];
    this.wash?.destroy(); this.wash = null;
    for (const p of this.puffs) p.img.destroy();
    this.puffs = [];
  }
}

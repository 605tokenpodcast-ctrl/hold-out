/**
 * #72: draws the pickup (pickup.ts plans it): the ride coming in with its shadow, a rotor or prop
 * blur, a wake or a spray of snow, two medics walking over, and a warm or cool wash over the scene.
 * Also the day-1 floatplane banking away. Looks only.
 */
import Phaser from 'phaser';
import { OBJ_ART } from './art/sprites';
import { makePickupTextures } from './art/pickup';
import { TS } from './textures';
import { lift as liftPx, stand } from './view';
import {
  rideAt, medicsAt, flightAt, visitRideAt, visitMedicsAt, decoyAt, TOTAL, INTRO, HEAR, ARRIVE, LEAVE_AT, VISIT_TOTAL, DECOY_SECS,
  type Pickup, type Flight, type RidePose, type MedicPose, type Decoy, type P,
} from './pickup';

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
  /** #99: a check-in visit under way (its own clock, in seconds), and where you are now. */
  private visitPlan: Pickup | null = null;
  private vt = 0;
  private you: P = { x: 0, y: 0 };
  /** #99: a bush plane droning over (its own images, so it never disturbs anything else). */
  private decoy: { d: Decoy; you: P; t: number; body: Phaser.GameObjects.Image; shade: Phaser.GameObjects.Image; blur: Phaser.GameObjects.Image } | null = null;

  constructor(private scene: Phaser.Scene) {}

  get running() { return !!this.plan; }
  get visiting() { return !!this.visitPlan; }
  /** #99: seconds into the visit (settable: the scene holds the medics at your side until the sim has had its say). */
  get visitT() { return this.vt; }
  set visitT(t: number) { this.vt = t; }
  get visitRide() { return this.visitPlan; }
  get decoyT() { return this.decoy?.t ?? null; }

  private makeMedics() {
    if (!this.medics.length) this.medics = [0, 1].map(() => stand(this.scene.add.image(0, 0, 'medic_down0').setOrigin(0.5, 1), 1 / OBJ_ART).setVisible(false));
  }

  /** Start the pickup; `done` runs once at the end, or as soon as it's skipped. `t0` picks up from a visit already under way (#99). */
  start(plan: Pickup, done: () => void, t0 = 0) {
    this.endVisit();
    this.clear();
    makePickupTextures(this.scene);
    this.plan = plan; this.t = t0; this.onDone = done;
    this.make(KEY[plan.ride], plan.ride);
    this.makeMedics();
    if (plan.tone !== 'plain') {
      this.wash = this.scene.add.rectangle(0, 0, 10, 10, plan.tone === 'warm' ? 0xffb860 : 0x9fb4d0, 0).setOrigin(0, 0).setDepth(1e6 + 3)
        .setBlendMode(plan.tone === 'warm' ? Phaser.BlendModes.ADD : Phaser.BlendModes.MULTIPLY);
    }
    this.draw(rideAt(plan, 0));
  }

  /** Skip to the end card. */
  skip() { if (this.plan) this.finish(); }

  /** #99: the medics come for a check-in: `t0` is how far in to start (a visit you slept through is already landed). */
  visit(plan: Pickup, you: P, t0 = 0) {
    if (this.plan) return;
    this.clear();
    makePickupTextures(this.scene);
    this.visitPlan = plan; this.vt = t0; this.you = you;
    this.make(KEY[plan.ride], plan.ride);
    for (const o of [this.body, this.shade, this.blur]) o?.setVisible(false);
    this.makeMedics();
  }
  /** #99: the visit is over (or a pickup takes its place). */
  endVisit() {
    if (!this.visitPlan) return;
    this.visitPlan = null;
    this.clear();
    for (const m of this.medics) m.setVisible(false);
  }

  /** #99: a bush plane passing high over, far off to one side. Never lands. */
  flyOver(d: Decoy, you: P) {
    if (this.decoy) return;
    makePickupTextures(this.scene);
    const s = this.scene;
    this.decoy = {
      d, you, t: 0,
      shade: s.add.image(0, 0, 'ride_plane').setScale(0.8 / OBJ_ART).setTint(0x0a0c10).setTintMode(Phaser.TintModes.FILL).setDepth(-2.4).setAlpha(0.16),
      body: s.add.image(0, 0, 'ride_plane').setScale(0.8 / OBJ_ART).setDepth(HIGH),
      blur: s.add.image(0, 0, 'ride_prop').setScale(0.4 / OBJ_ART).setDepth(HIGH + 1),
    };
  }
  private stepDecoy(dt: number) {
    const dc = this.decoy;
    if (!dc) return;
    dc.t += dt;
    if (dc.t >= DECOY_SECS) { for (const o of [dc.body, dc.shade, dc.blur]) o.destroy(); this.decoy = null; return; }
    const p = decoyAt(dc.d, dc.you, dc.t);
    const x = p.x * TS, y = p.y * TS, lift = liftPx(ALT_PX * 1.6);
    dc.body.setPosition(x, y - lift).setRotation(p.heading);
    dc.shade.setPosition(x + 16, y + 6).setRotation(p.heading);
    const nose = 16.5 * 0.8;
    dc.blur.setPosition(x + Math.cos(p.heading) * nose, y - lift + Math.sin(p.heading) * nose).setRotation(p.heading).setScale((0.4 + Math.random() * 0.15) / OBJ_ART, 0.8 / OBJ_ART);
  }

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

  /**
   * Steps the scene (real seconds). Returns false once nothing is showing. `vdt` steps a check-in
   * visit (the scene's game-clock seconds, 0 while paused) and `you` is where you are now.
   */
  update(dt: number, vdt = dt, you?: P): boolean {
    this.stepDecoy(dt);
    if (this.plan) {
      this.t += dt;
      const pose = rideAt(this.plan, this.t);
      this.draw(pose);
      this.drawMedics(medicsAt(this.plan, this.t));
      this.trail(dt, pose, this.plan.ride, this.t > 0.3 && this.t < 0.3 + ARRIVE);
      if (this.wash) {
        const cam = this.scene.cameras.main, v = cam.worldView;
        const k = Math.min(1, this.t / 1.5);
        this.wash.setPosition(v.x - v.width * 0.25, v.y - v.height * 0.25).setSize(v.width * 1.5, v.height * 1.5)
          .setAlpha(this.plan.tone === 'warm' ? 0.2 * k : 0.32 * k);
      }
      if (this.t >= TOTAL) this.finish();
      return true;
    }
    if (this.visitPlan) {
      if (you) this.you = you;
      this.vt += vdt;
      const plan = this.visitPlan, t = this.vt;
      const pose = visitRideAt(plan, t);
      for (const o of [this.body, this.shade, this.blur]) o?.setVisible(!!pose);
      if (pose) { this.draw(pose); this.trail(vdt, pose, plan.ride, (t > HEAR && t < HEAR + ARRIVE) || t > LEAVE_AT); }
      else this.agePuffs(vdt);
      this.drawMedics(visitMedicsAt(plan, t, this.you), vdt);
      if (t >= VISIT_TOTAL) this.endVisit();
      return true;
    }
    if (this.flight) {
      this.t += dt;
      const pose = flightAt(this.flight, this.t);
      this.draw(pose, pose.bank);
      for (const o of [this.body, this.shade, this.blur]) o?.setAlpha((o === this.shade ? 0.3 * (1 - 0.45 * pose.alt) : 1) * pose.fade);
      this.trail(dt, pose, 'plane', pose.alt < 0.35);
      if (this.t >= INTRO) { this.clear(); return false; }
      return true;
    }
    this.agePuffs(dt);
    return this.puffs.length > 0 || !!this.decoy;
  }

  private draw(p: RidePose, bank = 0) {
    if (!this.body || !this.shade) return;
    const x = p.x * TS, y = p.y * TS;
    const lift = liftPx(p.alt * ALT_PX), grow = (1 + 0.35 * p.alt) * this.size;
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

  private stride = 0;
  private drawMedics(ms: MedicPose[], dt = 0) {
    this.stride += dt;
    const clock = this.plan ? this.t : this.stride;
    this.medics.forEach((img, i) => {
      const m = ms[i];
      if (!m) { img.setVisible(false); return; }
      const side = Math.abs(m.dx) > Math.abs(m.dy) * 0.9;
      const dir = side ? 'side' : m.dy < 0 ? 'up' : 'down';
      const f = m.moving ? Math.floor(clock * 7.5 + i * 2) % 4 : 0;
      img.setVisible(true).setTexture(`medic_${dir}${f}`).setFlipX(side && m.dx < 0).setPosition(m.x * TS, m.y * TS + 5).setDepth(m.y * TS + 6);
    });
  }

  /** A wake behind a boat, snow thrown up by skis and a rotor's downwash. */
  private trail(dt: number, p: RidePose, ride: Pickup['ride'], moving: boolean) {
    this.agePuffs(dt);
    this.puffAcc += dt;
    if (this.puffAcc < 0.07) return;
    this.puffAcc = 0;
    const x = p.x * TS, y = p.y * TS;
    const back = { x: -Math.cos(p.heading), y: -Math.sin(p.heading) };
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
      visiting: !!this.visitPlan, vt: this.vt, rideShown: !!this.body?.visible, decoy: this.decoy ? this.decoy.t : null,
    };
  }

  private clear() {
    for (const o of [this.body, this.shade, this.blur]) o?.destroy();
    this.body = this.shade = this.blur = null;
    this.flight = null;
  }

  destroy() {
    this.clear();
    this.visitPlan = null;
    if (this.decoy) { for (const o of [this.decoy.body, this.decoy.shade, this.decoy.blur]) o.destroy(); this.decoy = null; }
    for (const m of this.medics) m.destroy();
    this.medics = [];
    this.wash?.destroy(); this.wash = null;
    for (const p of this.puffs) p.img.destroy();
    this.puffs = [];
  }
}

/**
 * #93: draws the bear's shape at the treeline (rules in bear-look.ts). At most once a night, after
 * you've been out round a smelly camp in the dark a while: a dark bulk behind a trunk just past the
 * light, two points of eyeshine, a huff. It fades in, holds, fades out, and melts away at once if
 * you walk toward it. Looks only: it changes nothing in the run.
 */
import Phaser from 'phaser';
import type { Game } from '../sim/game';
import { bearDrawn } from '../sim/wildlife';
import { darkness } from '../sim/climate';
import { OBJ_ART } from './art/sprites';
import { TS } from './textures';
import { lift, stand } from './view';
import { fireLook } from './fire-look';
import { BEAR_CAMP, BEAR_CLOSER, BEAR_DARK, BEAR_FLEE, BEAR_IN, BEAR_OUT, bearHold, bearNight, bearSpot, bearWait, nightOf } from './bear-look';

type Phase = 'none' | 'in' | 'hold' | 'out' | 'flee';
const CAMP = ['campfire', 'leanto', 'debris', 'aframe', 'quinzhee', 'cabin'];
/** Your headlamp's reach (tiles): the light's edge when there's no fire (its beam reaches 24 + 50 px ahead, #95). */
const LAMP = 74 / TS;
const SC = 1.1 / OBJ_ART;
/** Eyes in the texture (texels of a 30x20 shape, feet on the bottom edge). */
const EYE = { x: 25.2, y: 9.9, gap: 1.5 };

export class BearShape {
  private body: Phaser.GameObjects.Image;
  private eyes: Phaser.GameObjects.Image[];
  private night = Number.NaN;
  private done = false;
  private waited = 0;
  private phase: Phase = 'none';
  private t = 0;
  private a = 0;
  private hold = 6;
  private startD = 0;
  /** Where it stands (tile), while it shows. */
  spot: { x: number; y: number } | null = null;

  constructor(
    scene: Phaser.Scene,
    private g: Game,
    private hasTree: (x: number, y: number) => boolean,
    private blocked: (x: number, y: number) => boolean,
    /** A huff from where it stands (tiles). */
    private heard?: (x: number, y: number) => void,
  ) {
    this.body = stand(scene.add.image(0, 0, 'bear_shape').setOrigin(0.5, 1), SC).setVisible(false);
    this.eyes = [0, 1].map(() => scene.add.image(0, 0, 'eyeshine').setTint(0xffc46a).setBlendMode(Phaser.BlendModes.ADD).setDepth(1e6 + 1.5).setScale(0.8 / OBJ_ART).setVisible(false));
  }

  /** True while the shape is on screen (for checks in the browser). */
  get showing(): boolean { return this.phase !== 'none'; }

  update(dt: number, inside: boolean) {
    const g = this.g, s = g.s;
    const night = nightOf(g.day, g.hour);
    if (night !== this.night) { this.night = night; this.done = false; this.waited = 0; }
    const dark = darkness(g.day, g.hour);
    if (this.phase !== 'none') { this.animate(dt, inside || dark < BEAR_DARK); return; }
    if (this.done || inside || dark < BEAR_DARK || !bearNight(s.seed, night) || !bearDrawn(g)) return;
    const camp = s.structures.some((st) => st.built && CAMP.includes(st.type) && Math.hypot(st.x + 0.5 - s.x, st.y + 0.5 - s.y) <= BEAR_CAMP);
    if (!camp) return;
    this.waited += dt;
    if (this.waited < bearWait(s.seed, night)) return;
    this.done = true;
    // The light it stays out of: the nearest fire with any glow, else your headlamp.
    let cx = s.x, cy = s.y, light = LAMP;
    let best = Infinity;
    for (const st of s.structures) {
      if (st.type !== 'campfire' || !st.built) continue;
      const r = fireLook(st.fuel, st.coals).r / TS, d = Math.hypot(st.x + 0.5 - s.x, st.y + 0.5 - s.y);
      if (r > 0 && d <= BEAR_CAMP && d < best) { best = d; cx = st.x + 0.5; cy = st.y + 0.5; light = Math.max(r, LAMP); }
    }
    const spot = bearSpot(g.world, cx, cy, light, s.x, s.y, s.seed, night, { hasTree: this.hasTree, blocked: this.blocked });
    if (!spot) return;
    this.show(spot, night);
  }

  private show(spot: { x: number; y: number }, night: number) {
    const s = this.g.s;
    this.spot = spot;
    this.phase = 'in'; this.t = 0; this.a = 0;
    this.hold = bearHold(s.seed, night);
    this.startD = Math.hypot(spot.x + 0.5 - s.x, spot.y + 0.5 - s.y);
    // It faces the light, standing at the back of its tile with the trunk in front.
    const dir = s.x >= spot.x + 0.5 ? 1 : -1;
    const x = (spot.x + 0.5) * TS - dir * 3, y = (spot.y + 1) * TS - 4;
    this.body.setPosition(x, y).setFlipX(dir < 0).setDepth(y).setAlpha(0).setVisible(true);
    const ex = x + dir * (EYE.x - 15) * SC * OBJ_ART, ey = y - lift((20 - EYE.y) * SC * OBJ_ART);
    this.eyes[0]!.setPosition(ex - dir * EYE.gap * 0.5, ey);
    this.eyes[1]!.setPosition(ex + dir * EYE.gap * 0.5, ey);
    for (const e of this.eyes) e.setAlpha(0).setVisible(true);
    this.heard?.(spot.x + 0.5, spot.y + 0.5);
  }

  private animate(dt: number, gone: boolean) {
    const s = this.g.s, sp = this.spot!;
    this.t += dt;
    // Take a step toward it and it isn't there any more.
    if (gone || Math.hypot(sp.x + 0.5 - s.x, sp.y + 0.5 - s.y) < this.startD - BEAR_CLOSER) {
      if (this.phase !== 'flee') { this.phase = 'flee'; this.t = 0; }
    }
    switch (this.phase) {
      case 'in': this.a = Math.min(1, this.t / BEAR_IN); if (this.t >= BEAR_IN) { this.phase = 'hold'; this.t = 0; } break;
      case 'hold': this.a = 1; if (this.t >= this.hold) { this.phase = 'out'; this.t = 0; } break;
      case 'out': this.a = Math.max(0, 1 - this.t / BEAR_OUT); break;
      case 'flee': this.a = Math.max(0, this.a - dt / BEAR_FLEE); break;
    }
    if (this.a <= 0 && (this.phase === 'out' || this.phase === 'flee')) { this.hide(); return; }
    this.body.setAlpha(0.85 * this.a);
    // The eyes catch the light now and then: a slow blink as it turns its head.
    const blink = Math.sin(this.t * 1.7) > 0.93 ? 0.15 : 1;
    for (const e of this.eyes) e.setAlpha(0.9 * this.a * blink);
  }

  hide() {
    this.phase = 'none'; this.a = 0; this.spot = null;
    this.body.setVisible(false);
    for (const e of this.eyes) e.setVisible(false);
  }
}

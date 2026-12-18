/**
 * #67 breath you can see: a small puff of vapour from your face every couple of seconds in the
 * cold, quicker when you walk or work, and from a moose or fox you've spotted. Rules in cold-look.ts;
 * this only draws them, from a small pool. Looks only.
 */
import Phaser from 'phaser';
import { OBJ_ART } from './art/sprites';
import { breathGap, breathLook, type Pace } from './cold-look';

/** A face that breathes: where its mouth is (world px), which way it faces (-1 left, 1 right, 0 towards or away), how big a breath. */
export interface Mouth { id: string; x: number; y: number; dir: number; dy: number; big: number; depth: number }
interface Puff { img: Phaser.GameObjects.Image; t: number; life: number; x: number; y: number; vx: number; vy: number; size: number; alpha: number }

const POOL = 10;
/** The wind's from the east (#47): breath drifts west. */
const DRIFT = -3;

export class Breath {
  private puffs: Puff[] = [];
  private free: Phaser.GameObjects.Image[] = [];
  private next = new Map<string, number>();

  /** `up`: how much taller than the ground a camera draws things in the air (the tilted view, #86). */
  constructor(private scene: Phaser.Scene, private up = 1) {}

  /** `drift`: world px per second west (Dec 18: it hangs in still timber, streams away in the open). */
  update(dt: number, air: number, pace: Pace, mouths: Mouth[], drift = DRIFT) {
    // Older breaths drift and thin first, so a new one isn't aged by the frame it starts in.
    for (const p of [...this.puffs]) {
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { this.recycle(p); continue; }
      p.x += (p.vx + drift * k) * dt; p.y += p.vy * dt;
      this.draw(p);
    }
    const look = breathLook(air);
    for (const m of mouths) {
      const gap = breathGap(air, m.id === 'you' ? pace : 'rest');
      if (gap === null) { this.next.delete(m.id); continue; }
      const gapHere = m.id === 'you' ? gap : gap * 1.3;
      let left = this.next.get(m.id) ?? Math.random() * gapHere;
      left -= dt;
      if (left <= 0) { this.puff(m, look); left = gapHere * (0.85 + Math.random() * 0.3); }
      this.next.set(m.id, left);
    }
    for (const id of [...this.next.keys()]) if (!mouths.some((m) => m.id === id)) this.next.delete(id);
  }

  private draw(p: Puff) {
    const k = p.t / p.life;
    const s = (p.size * (0.45 + 0.9 * Math.sqrt(k))) / 8 / OBJ_ART; // 'breath' is 8 world px across
    p.img.setPosition(p.x, p.y).setScale(s * 1.2, s * this.up).setAlpha(p.alpha * Math.min(1, k / 0.12) * (1 - k) * (1 - k));
  }

  private puff(m: Mouth, look: ReturnType<typeof breathLook>) {
    let img = this.free.pop();
    if (!img) {
      if (this.puffs.length >= POOL) return;
      img = this.scene.add.image(0, 0, 'breath').setTint(0xd4deec); // a touch of grey so it shows against snow
    }
    img.setVisible(true).setDepth(m.depth).setPosition(m.x, m.y);
    // Out in front of the face: sideways when side-on, down towards you when facing you.
    const out = m.dir * (6 + Math.random() * 3) * m.big + (m.dir ? 0 : (Math.random() - 0.5) * 3);
    const p: Puff = {
      img, t: 0, life: look.life * (0.9 + Math.random() * 0.2), x: m.x, y: m.y,
      vx: out, vy: (m.dy * (5 + Math.random() * 3) - 2) * this.up, size: look.size * m.big, alpha: look.alpha,
    };
    this.puffs.push(p);
    this.draw(p);
  }

  private recycle(p: Puff) {
    p.img.setVisible(false);
    this.free.push(p.img);
    this.puffs.splice(this.puffs.indexOf(p), 1);
  }

  /** For checks: how many breaths are in the air. */
  count() { return this.puffs.length; }

  destroy() {
    for (const p of this.puffs) p.img.destroy();
    for (const i of this.free) i.destroy();
    this.puffs = []; this.free = [];
  }
}

/**
 * #72: a check-in on the radio: a little light blinking on the handset and a fizz of static off
 * it while the medics talk. The pose itself is the survivor's radio texture (radioTexture). Looks only.
 */
import Phaser from 'phaser';
import { OBJ_ART, RADIO_LED, type Facing } from './art/sprites';

/** How long the radio stays up (ms), and how long the static fizzes. */
export const RADIO_MS = 3200;
const STATIC_MS = 2200;

export class RadioFx {
  private led: Phaser.GameObjects.Image;
  private specks: Phaser.GameObjects.Image[] = [];
  private next = 0;

  /** `up`: how much a camera foreshortens up and down undone, for the tilted view (#86). */
  constructor(private scene: Phaser.Scene, private up = 1) {
    this.led = scene.add.image(0, 0, 'led').setScale(1.6 / 2 / OBJ_ART, (1.6 / 2 / OBJ_ART) * up).setTint(0x7dff8a).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    for (let i = 0; i < 6; i++) this.specks.push(scene.add.image(0, 0, 'static').setScale(1 / OBJ_ART, up / OBJ_ART).setVisible(false));
  }

  /**
   * Show it for a figure at (x, y) (its feet) facing `dir` (flipped left), `left` ms of the pose to go.
   * `left` <= 0 hides it.
   */
  update(left: number, x: number, y: number, dir: Facing, flip: boolean, depth: number, now: number) {
    if (left <= 0) { this.hide(); return; }
    const [dx, dy] = RADIO_LED[dir];
    const lx = x + (flip ? -dx : dx), ly = y + dy * this.up;
    // Blinks while the line is open.
    this.led.setVisible(Math.floor(now / 160) % 2 === 0).setPosition(lx, ly).setDepth(depth + 1);
    const fizz = left > RADIO_MS - STATIC_MS;
    if (now >= this.next) {
      this.next = now + 60;
      for (const s of this.specks) {
        const on = fizz && Math.random() < 0.7;
        s.setVisible(on);
        if (on) s.setPosition(lx + (Math.random() - 0.3) * 5 * (flip ? -1 : 1), ly - (0.5 + Math.random() * 4) * this.up).setAlpha(0.35 + Math.random() * 0.6).setDepth(depth + 1);
      }
    }
  }

  hide() {
    this.led.setVisible(false);
    for (const s of this.specks) s.setVisible(false);
  }

  destroy() {
    this.led.destroy();
    for (const s of this.specks) s.destroy();
  }
}

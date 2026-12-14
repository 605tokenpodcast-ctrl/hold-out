/**
 * #84: the colour grade for how you feel, as a ColorMatrix filter on a scene's camera: cold and low
 * spirits drain the colour out, and low spirits push what's left toward a cold grey-blue with less
 * contrast. Off (no extra pass) when you're fine. WebGL only: returns false where it can't, so the
 * DOM overlay can wash the screen instead.
 */
import Phaser from 'phaser';
import { gradeMatrix, type Cues } from './condition';

const filters = new WeakMap<Phaser.Cameras.Scene2D.Camera, { cm: Phaser.Filters.ColorMatrix; key: string }>();

export function canGrade(scene: Phaser.Scene): boolean {
  return scene.renderer.type === Phaser.WEBGL && !!(scene.cameras.main as unknown as { filters?: unknown }).filters;
}

/** Sets (or turns off) the grade on a camera. Returns false where filters aren't available. */
export function applyGrade(scene: Phaser.Scene, cam: Phaser.Cameras.Scene2D.Camera, c: Cues): boolean {
  if (!canGrade(scene)) return false;
  const on = c.desat > 0 || c.gloom > 0;
  let f = filters.get(cam);
  if (!f) {
    if (!on) return true;
    f = { cm: cam.filters.external.addColorMatrix(), key: '' };
    filters.set(cam, f);
  }
  const key = on ? `${c.desat}|${c.gloom}` : 'off';
  if (key === f.key) return true;
  f.key = key;
  f.cm.active = on;
  if (on) {
    f.cm.colorMatrix.set(gradeMatrix(c.desat, c.gloom));
    f.cm.colorMatrix.alpha = 1;
  }
  return true;
}

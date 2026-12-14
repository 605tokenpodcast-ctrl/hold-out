/**
 * #84/#96: the colour grade of the moment and of how you feel, as one ColorMatrix filter on a
 * scene's camera (mood.ts: season, hour, weather). #84: cold and low
 * spirits drain the colour out, and low spirits push what's left toward a cold grey-blue with less
 * contrast. Off (no extra pass) when you're fine. WebGL only: returns false where it can't, so the
 * DOM overlay can wash the screen instead.
 */
import Phaser from 'phaser';
import type { Cues } from './condition';
import { NO_MOOD, moodMatrix, plainMood, type Mood } from './mood';

const filters = new WeakMap<Phaser.Cameras.Scene2D.Camera, { cm: Phaser.Filters.ColorMatrix; key: string }>();

export function canGrade(scene: Phaser.Scene): boolean {
  return scene.renderer.type === Phaser.WEBGL && !!(scene.cameras.main as unknown as { filters?: unknown }).filters;
}

/**
 * Sets (or turns off) the grade on a camera: the moment's mood (#96: season, hour, weather) with
 * how you feel on top (#84). Returns false where filters aren't available.
 */
export function applyGrade(scene: Phaser.Scene, cam: Phaser.Cameras.Scene2D.Camera, c: Cues, mood: Mood = NO_MOOD): boolean {
  if (!canGrade(scene)) return false;
  const on = c.desat > 0 || c.gloom > 0 || !plainMood(mood);
  let f = filters.get(cam);
  if (!f) {
    if (!on) return true;
    f = { cm: cam.filters.external.addColorMatrix(), key: '' };
    filters.set(cam, f);
  }
  const key = on ? `${c.desat}|${c.gloom}|${mood.sat}|${mood.r}|${mood.g}|${mood.b}|${mood.con}|${mood.lift}` : 'off';
  if (key === f.key) return true;
  f.key = key;
  f.cm.active = on;
  if (on) {
    f.cm.colorMatrix.set(moodMatrix(mood, c.desat, c.gloom));
    f.cm.colorMatrix.alpha = 1;
  }
  return true;
}

/** The shared interface with this game's name and controls on it. */
import { Ui } from '../../src/ui/ui';
import { cam } from './view3d';

/** The shared screens' words for walking about in 2D, and what they say here. */
const WORDS: [selector: string, from: RegExp, to: string][] = [
  ['.keys', /drag on the map to walk, or tap a thing to use it/, 'WASD to walk · drag to look · click a thing to use it'],
  ['#panel li', /<b>Drag<\/b> anywhere on the map to walk \(like a joystick\)\./, '<b>Left thumb:</b> drag to walk. <b>Right thumb:</b> drag to look around. Pinch to bring the view closer or further.'],
  ['#panel li', /<b>WASD<\/b> or arrow keys to walk \(or click and drag on the map\)\./, '<b>WASD</b> to walk. <b>Drag</b> with the mouse, or press the left and right arrows, to look around. Scroll to zoom.'],
  ['.title h1', /^HOLD OUT$/, 'HOLD OUT <span class="d3">3D</span>'],
];

export class Ui3D extends Ui {
  constructor(root: HTMLElement) {
    super(root);
    new MutationObserver(() => this.reword(root)).observe(root, { childList: true, subtree: true });
  }
  private reword(root: HTMLElement) {
    for (const [sel, from, to] of WORDS) for (const e of root.querySelectorAll(sel)) if (from.test(e.innerHTML)) e.innerHTML = e.innerHTML.replace(from, to);
  }

  refresh() { super.refresh(); this.compass(); }
  /** #146: the camera turns, so north on screen is wherever the view says it is. */
  protected northOnScreen() { return -cam.yaw; }
  /**
   * #146: the pocket compass card turns with the view, so its red needle and N always point to world
   * north. Called every frame by the 3D world (#130); it only writes the page when the angle moves.
   */
  compass() { this.pointCompass(this.northOnScreen()); }
}

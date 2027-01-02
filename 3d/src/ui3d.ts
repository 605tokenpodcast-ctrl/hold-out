/** The shared interface with this game's name and controls on it. */
import { START_MINUTE } from '../../src/sim/state';
import { Ui } from '../../src/ui/ui';
import { beastsReady, loadBeasts } from './beasts';
import { loadHands } from './bow';
import { WindowFrost } from './frost';
import { loadGear, loadRaised } from './gear';
import { loadActs } from './acts/late';
import { loadModel } from './models';
import { music } from './music';
import { fetched, loadPhotos, photosReady } from './photos';
import { nowAt, pace } from './pace';
import { cam } from './view3d';
import { range, rangeButton } from './range';
import { PARTS, WaitBar, afresh } from './waitbar';

/** The shared screens' words for walking about in 2D, and what they say here. */
const WORDS: [selector: string, from: RegExp, to: string][] = [
  ['.keys', /drag on the map to walk, or tap a thing to use it/, 'WASD to walk · drag to look · click a thing to use it'],
  ['#panel li', /<b>Drag<\/b> anywhere on the map to walk \(like a joystick\)\./, '<b>Left thumb:</b> drag to walk. <b>Right thumb:</b> drag to look around. Pinch to bring the view closer or further.'],
  ['#panel li', /<b>WASD<\/b> or arrow keys to walk \(or click and drag on the map\)\./, '<b>WASD</b> to walk. <b>Drag</b> with the mouse, or press the left and right arrows, to look around. Scroll to zoom.'],
  ['#panel li', /sounds come from where they are\.$/, 'sounds come from where they are. The faces are from a head scan by Lee Perry-Smith. Recordings: U.S. National Park Service, USC Optical Sound Effects Library, radio aporee, Joseph Sardin (BigSoundBank.com) and <a href="./third-party.txt" target="_blank" rel="noopener">others, named here</a>.'],
  ['.title h1', /^HOLD OUT$/, 'HOLD OUT <span class="d3">3D</span>'],
];

/** How long a run that's been going waits for what may be lying about its camp, ms. */
const MOMENT = 3000;

export class Ui3D extends Ui {
  constructor(root: HTMLElement) {
    super(root);
    new MutationObserver(() => this.reword(root)).observe(root, { childList: true, subtree: true });
  }
  private reword(root: HTMLElement) {
    for (const [sel, from, to] of WORDS) for (const e of root.querySelectorAll(sel)) if (from.test(e.innerHTML)) e.innerHTML = e.innerHTML.replace(from, to);
    const vols = root.querySelector('#panel .vols');
    if (vols && !vols.querySelector('[data-music]')) this.musicVolume(vols);
    const sharp = root.querySelector('#panel .more-i[data-k="v"]');
    if (sharp && !root.querySelector('#panel .now-at')) { const p = document.createElement('p'); p.className = 'small now-at'; p.textContent = nowAt(pace); sharp.parentElement!.after(p); }
  }
  readonly music = music;
  protected readonly doors = true;
  protected readonly fromOutside = true;
  protected readonly pane = new WindowFrost();
  /** The music's own volume, under the shared three. */
  private musicVolume(vols: Element) {
    const row = document.createElement('label'); row.className = 'vol';
    row.innerHTML = `<span>Music</span><input type="range" min="0" max="100" step="5" value="${Math.round(music.volume * 100)}" data-music aria-label="Music">`;
    const i = row.querySelector('input')!;
    i.addEventListener('input', () => music.setVolume(Number(i.value) / 100));
    i.addEventListener('keydown', (e) => e.stopPropagation()); // arrow keys move the slider, not you
    vols.append(row);
  }
  showEnd() { super.showEnd(); if (this.game?.s.exit) music.end(this.game); }

  /** The preview page's practice hunts: a run of theirs isn't kept. */
  private practising = false;
  showTitle() {
    super.showTitle();
    if (import.meta.env.MODE === 'artifact') rangeButton(document.getElementById('app')!, () => { this.practising = true; void range(this, (s) => this.start(s)); });
  }
  save() { if (!this.practising) super.save(); }

  /**
   * A run starts once the forest's pictures are in: nearly always already, as they load behind the title screen. The animals, what you hunt
   * them with and the medics are sent for only now (#243): they're 3 MB, and none shows itself in a new run's first minutes. A run that's
   * been going may open on a kill by its camp, or with your toboggan behind you, so for that those and the camp's things get a moment to come first.
   */
  start(...run: Parameters<Ui['start']>) {
    if (this.waiting) return; void loadActs();
    const isNew = run[0].minute <= START_MINUTE, go = () => { super.start(...run); void loadBeasts().then(loadHands).then(() => loadModel('medic')); };
    const ready = photosReady() && (isNew || beastsReady());
    this.waiting = true;
    afresh(); const bar = new WaitBar(), on = () => { bar.move(fetched(), PARTS.files); }; on(); document.body.append(bar.el); const tick = setInterval(on, 120);
    // (All there, it's said for as long as the world takes to set up: the page stands still for that second, as if the button did nothing. It has to be drawn first.)
    const seen = ready ? new Promise<void>((r) => { setTimeout(r, 40); }) : isNew ? loadPhotos() : loadPhotos().then(() => Promise.race([Promise.all([loadGear().then(loadBeasts), run[0].inv.toboggan ? loadModel('sled') : null, run[0].structures.length || run[0].iceHoles?.length ? loadRaised() : null, loadActs()]), new Promise<void>((r) => { setTimeout(r, MOMENT); })]));
    // (Setting up the world stops the page for a second or more: the bar has to be there as it was left, and go only as the world's own takes over, with the next picture.)
    void seen.then(() => { clearInterval(tick); bar.move(1, PARTS.world); return new Promise<void>((r) => { setTimeout(r, ready ? 0 : 60); }); }).then(() => { this.waiting = false; try { go(); } finally { requestAnimationFrame(() => { bar.end(false); }); } });
  }
  private waiting = false;

  refresh() { super.refresh(); this.compass(); }
  /** #146: the camera turns, so north on screen is wherever the view says it is (in a cabin too: its door shows the country). */
  protected northOnScreen() { return -(cam.yaw + cam.room); }
  /**
   * #146: the pocket compass card turns with the view, so its red needle and N always point to world
   * north. Called every frame by the 3D world (#130); it only writes the page when the angle moves.
   */
  compass() { this.pointCompass(this.northOnScreen()); }
}

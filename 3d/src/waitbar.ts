/**
 * The bar that shows while a run gets ready. From pressing start to the first picture it's one wait for whoever's waiting, though three things go on in it one after another: the forest's
 * pictures come in (ui3d.ts), the world is set up, and the graphics card makes its shaders (World3D.ts). So the bar goes on from where the last of them left it, and never back.
 * A light runs along it the whole time. That's done by the browser beside the page's own work, so it still moves while that stands still to set up the world. And so does the bar: it goes on
 * past what's done by AHEAD of what's left, ever slower, for the number may stand still for five seconds at a stretch.
 */
const BEEN = 'holdout3d.been';
/** How much of the whole is done once the pictures are in, once the world stands, and once every shader is there: what's left then is drawing it for the first time. */
export const PARTS = { files: 0.4, world: 0.56, shaders: 0.97 };
const AHEAD = 0.14;
/** How far what's done takes the bar, if nothing more comes. */
export const towards = (done: number) => done + AHEAD * (1 - done);
let at = 0, last: WaitBar | null = null;
/** How far along it is, 0..1. */
export const reached = () => at;
const been = () => { try { return !!localStorage.getItem(BEEN); } catch { return true; } };

export class WaitBar {
  readonly el = document.createElement('div'); private line: HTMLElement; private says: HTMLElement; private from = at; private slow = false;
  /** `under`: in the game's own page, beneath what tells how a run starts; or else over everything. */
  constructor(under = false) {
    const e = this.el; e.className = under ? 'fetching under' : 'fetching'; e.setAttribute('role', 'progressbar'); e.setAttribute('aria-label', 'Getting the forest ready'); e.setAttribute('aria-valuemin', '0'); e.setAttribute('aria-valuemax', '100');
    e.innerHTML = `<div>Getting the forest ready… <span></span><i><b></b></i>${been() ? '' : '<small>The first time takes the longest. After that it starts much sooner.</small>'}</div>`;
    this.line = e.querySelector('b')!; this.says = e.querySelector('span')!; this.line.style.transform = `scaleX(${last?.now() ?? 0})`; last = this; this.show(); requestAnimationFrame(() => { void this.line.offsetWidth; this.go(); }); // (from where the last bar stood)
  }
  /** `k`: how much of this part is done, 0..1, and `to`: where the whole stands once it is. */
  move(k: number, to: number) { const v = this.from + (to - this.from) * Math.min(1, Math.max(0, k)); if (v > at) { at = v; this.show(); this.go(); } }
  /** The next part starts from here. */
  next() { this.from = at; }
  /** For when the page can't tell how far along it is, nor draw anything while it waits: no number, and the browser moves the bar on by itself, ever slower. */
  creep() { this.slow = true; this.says.textContent = ''; this.el.removeAttribute('aria-valuenow'); void this.line.offsetWidth; this.line.style.transition = 'transform 30s cubic-bezier(0.1, 0.5, 0.3, 1)'; this.line.style.transform = 'scaleX(0.96)'; }
  /** How long the bar is just now, as it's seen. */
  private stood = 0;
  now() { const m = this.el.isConnected && /matrix\(([\d.]+)/.exec(getComputedStyle(this.line).transform); if (m) this.stood = +m[1]; return this.stood; }
  private go() { if (!this.slow) this.line.style.transform = `scaleX(${towards(at).toFixed(4)})`; }
  private show() { const n = Math.round(at * 100); this.says.textContent = `${n}%`; this.el.setAttribute('aria-valuenow', String(n)); }
  /** Takes it away. `over`: the wait is, too, so the next one starts from nothing. */
  end(over: boolean) { this.now(); this.el.remove(); if (!over) return; at = 0; last = null; try { localStorage.setItem(BEEN, '1'); } catch { /* it says so again next time */ } }
}
/** A new wait, from nothing. */
export const afresh = () => { at = 0; last = null; };

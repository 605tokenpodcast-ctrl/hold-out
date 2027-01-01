/**
 * Keeps a phone's screen lit while you play. A job takes a minute or two with nothing to touch, and a phone left alone for half of one goes dark, which stops the game.
 * Only for so long after the last touch: a phone that's been put down may sleep, or it would be flat by morning. A browser that can't, or a battery that's nearly
 * empty, says no, and then the screen does as it always did.
 */
const LONG = 5 * 60_000;
type Lock = { released: boolean; release(): Promise<void> };
type Page = Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
export class Awake {
  private lock: Lock | null = null; private asking = false; private dead = false; private timer: ReturnType<typeof setTimeout> | undefined;
  private seen = () => { if (this.page.visibilityState === 'visible') this.touched(); };
  private touched = () => { if (this.dead) return; clearTimeout(this.timer); this.timer = setTimeout(() => this.rest(), LONG); void this.ask(); };
  constructor(private wake: { request(kind: 'screen'): Promise<Lock> } | undefined = typeof navigator === 'undefined' ? undefined : (navigator as unknown as { wakeLock?: { request(kind: 'screen'): Promise<Lock> } }).wakeLock, private page: Page = document) {
    if (!wake) return;
    page.addEventListener('pointerdown', this.touched, { passive: true, capture: true }); page.addEventListener('visibilitychange', this.seen); this.touched(); // (the browser lets go of it itself whenever the page is hidden)
  }
  private async ask() {
    if (this.asking || (this.lock && !this.lock.released) || this.page.visibilityState !== 'visible') return; this.asking = true;
    try { const l = await this.wake!.request('screen'); if (this.dead) void l.release(); else this.lock = l; } catch { /* not now: the next touch asks again */ } finally { this.asking = false; }
  }
  private rest() { const l = this.lock; this.lock = null; if (l && !l.released) void l.release().catch(() => { /* it's gone already */ }); }
  /** The run is over, or left. */
  stop() { this.dead = true; if (!this.wake) return; clearTimeout(this.timer); this.page.removeEventListener('pointerdown', this.touched, { capture: true }); this.page.removeEventListener('visibilitychange', this.seen); this.rest(); }
}

/**
 * Pictures handed to the graphics card one at a time, unpacked beforehand. Drawn with for the first time, a picture of two thousand dots a side is unpacked and sent while the game waits:
 * a tenth of a second for one, a quarter for a cabin's logs and their relief. The browser can unpack one on the side (`createImageBitmap`, of the file it has kept), and then sending it takes next to nothing.
 */
import * as THREE from 'three';

/** The pictures a material shows. */
export const shown = (m: THREE.Material): THREE.Texture[] => Object.values(m).filter((t): t is THREE.Texture => !!(t as THREE.Texture | null)?.isTexture && !!(t as THREE.Texture).image);

/** How long it waits from one to the next if none is wanted right now, ms. */
const REST = 300;

export class HandOver {
  private list = new Set<THREE.Texture>(); private next = 0; private pressed = new WeakSet<THREE.Texture>(); private at: THREE.Texture | null = null; private ready: (() => void) | null = null;
  constructor(private r: THREE.WebGLRenderer) { }
  /** Whether the card has this one. */
  has(t: THREE.Texture): boolean { return (this.r as unknown as { properties: { get(t: THREE.Texture): { __version?: number } } }).properties.get(t).__version === t.version; }
  /** These are wanted: `soon`, before all that wait. */
  add(all: Iterable<THREE.Texture>, soon = false) { const some = [...all].filter((t) => t !== this.at && !this.has(t)), rest = soon ? [...this.list] : []; if (soon) this.list.clear(); for (const t of [...some, ...rest]) this.list.add(t); if (soon) for (const t of some) this.pressed.add(t); }
  /** Whether any of these is still to come. */
  wants(all: Iterable<THREE.Texture>): boolean { for (const t of all) if (t === this.at || this.list.has(t)) return true; return false; }
  /** At each picture, `now` ms: sends the one that's unpacked, or sets off the next. */
  step(now: number) {
    if (this.ready) { this.ready(); this.ready = null; this.at = null; return; }
    if (this.at) return; let t: THREE.Texture | undefined; for (const q of this.list) { if (now < this.next && !this.pressed.has(q)) return; this.list.delete(q); if (!this.has(q)) { t = q; break; } } if (!t) return; this.next = now + REST;
    const im = t.image as HTMLImageElement, it = t; if (!(typeof HTMLImageElement === 'function' && im instanceof HTMLImageElement) || t.flipY || t.premultiplyAlpha || typeof createImageBitmap !== 'function') { this.r.initTexture(t); return; }
    this.at = t; const plain = () => { this.ready = () => { this.r.initTexture(it); }; };
    fetch(im.src).then((q) => q.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((b) => {
      if (b.width !== im.width || b.height !== im.height) { b.close(); plain(); return; }
      // (The file's own picture stays the texture's: it's what is sent again should the card be lost.)
      this.ready = () => { it.image = b; try { this.r.initTexture(it); } finally { it.image = im; b.close(); } };
    }).catch(plain);
  }
}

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
  private list = new Set<THREE.Texture>(); private next = 0; private pressed = new WeakSet<THREE.Texture>(); /** Those being unpacked, each with how to send it once it is. */ private at = new Map<THREE.Texture, (() => void) | null>();
  constructor(private r: THREE.WebGLRenderer) { }
  /** Whether the card has this one. */
  has(t: THREE.Texture): boolean { return (this.r as unknown as { properties: { get(t: THREE.Texture): { __version?: number } } }).properties.get(t).__version === t.version; }
  /** These are wanted: `soon`, before all that wait. */
  add(all: Iterable<THREE.Texture>, soon = false) { const some = [...all].filter((t) => !this.at.has(t) && !this.has(t)), rest = soon ? [...this.list] : []; if (soon) this.list.clear(); for (const t of [...some, ...rest]) this.list.add(t); if (soon) for (const t of some) this.pressed.add(t); }
  /** Whether any of these is still to come. */
  wants(all: Iterable<THREE.Texture>): boolean { for (const t of all) if (this.at.has(t) || this.list.has(t)) return true; return false; }
  /** At each picture, `now` ms: sends one that's unpacked, and sets off the next. `many` are unpacked side by side, and as many sent as go into `ms`: more than one only while there's nothing to see yet. */
  step(now: number, many = 1, ms = 0) {
    const from = performance.now(); let sent = false; for (const [t, send] of this.at) if (send) { this.at.delete(t); send(); sent = true; if (performance.now() - from >= ms) break; }
    if (sent && many === 1) return;
    for (const t of this.list) {
      if (this.at.size >= many || now < this.next && !this.pressed.has(t)) return; this.list.delete(t); if (this.has(t)) continue; this.next = now + REST;
      if (!this.unpack(t)) { this.r.initTexture(t); if (performance.now() - from >= ms) return; }
    }
  }
  /** Has one unpacked on the side, if that can be done. */
  private unpack(t: THREE.Texture): boolean {
    const im = t.image as HTMLImageElement; if (!(typeof HTMLImageElement === 'function' && im instanceof HTMLImageElement) || t.flipY || t.premultiplyAlpha || typeof createImageBitmap !== 'function') return false;
    this.at.set(t, null); const plain = () => { this.at.set(t, () => { this.r.initTexture(t); }); };
    fetch(im.src, { cache: 'force-cache' }).then((q) => q.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((b) => {
      if (b.width !== im.width || b.height !== im.height) { b.close(); plain(); return; }
      // (The file's own picture stays the texture's: it's what is sent again should the card be lost.)
      this.at.set(t, () => { t.image = b; try { this.r.initTexture(t); } finally { t.image = im; b.close(); } });
    }).catch(plain); return true;
  }
}

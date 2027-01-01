/** The frost that comes in from the edges of the screen when you're cold (../src/frost.ts), and when the drawn crystals stand in for it. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Game } from '../../src/sim/game';

/** A canvas that only counts: what's drawn on it, and how big the ones made for the picture are. */
const made: { width: number; height: number; put: number }[] = [];
const page = () => ({ strokes: 0, images: [] as number[][], turned: 0, save() {}, restore() {}, translate() {}, clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, createLinearGradient: () => ({ addColorStop() {} }), rotate() { this.turned++; }, stroke() { this.strokes++; }, drawImage(_: unknown, ...at: number[]) { this.images.push(at); } });
let come = () => {}, fail = () => {};
vi.stubGlobal('window', { setTimeout, clearTimeout });
vi.stubGlobal('Image', class { src = ''; decode() { return new Promise<void>((yes, no) => { come = yes; fail = () => no(new Error('gone')); }); } });
vi.stubGlobal('document', { createElement: () => {
  const c = { width: 0, height: 0, put: 0, getContext: () => ({ canvas: c, drawImage() {}, putImageData() { c.put++; }, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(100) }), createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) }) };
  made.push(c); return c;
} });
const { WindowFrost, grow, reach } = await import('../src/frost'), { CueOverlay } = await import('../../src/ui/cues'), { NO_CUES } = await import('../../src/game/condition');
beforeEach(() => { made.length = 0; });

describe('frost at the edges of your sight', () => {
  it('grows in as you chill, thickest where it came first, and never where the picture has none', () => {
    const ice = new Uint8Array([200, 200, 200, 200, 0]), age = new Uint8Array([0, 80, 160, 235, 255]), where = Uint32Array.from([0, 1, 2, 3]), was = new Uint8ClampedArray(20), out = new Uint8ClampedArray(20);
    for (const f of [0.05, 0.2, 0.4, 0.6, 0.8, 1]) {
      grow(out, ice, age, where, f);
      for (let i = 0; i < 5; i++) expect(out[i * 4 + 3], `${f} ${i}`).toBeGreaterThanOrEqual(was[i * 4 + 3]);
      for (let i = 1; i < 4; i++) expect(out[i * 4 + 3]).toBeLessThanOrEqual(out[i * 4 - 1]);
      expect(out[19]).toBe(0); was.set(out);
    }
    grow(out, ice, age, where, 0.05); expect(out[3]).toBeGreaterThan(60); expect(out[7]).toBe(0); // the first of it can be seen, and only at the rim
    grow(out, ice, age, where, 1); expect(out[15]).toBeGreaterThan(80); expect(reach(1).thick).toBe(1);
  });
  it('is sent for once you are cold, and until it comes there are no crystals in its place', async () => {
    const frost = new WindowFrost(), x = page(); expect(frost.ready).toBe(false);
    expect(frost.draw(x as never, 0.3, 1000, 600)).toBe(true); expect(x.images.length).toBe(0);
    come(); await Promise.resolve(); await Promise.resolve(); expect(frost.ready).toBe(true);
    expect(frost.draw(x as never, 0.3, 1000, 600)).toBe(true); expect(x.images).toEqual([[0, 0, 1000, 600]]); expect(x.turned).toBe(0);
    // Worked out again only when it has grown, and turned a quarter on a tall screen.
    const at = made.at(-1)!; frost.draw(x as never, 0.3, 1000, 600); expect(at.put).toBe(1); frost.draw(x as never, 0.35, 1000, 600); expect(at.put).toBe(2); expect(at.width).toBe(1008);
    frost.draw(x as never, 0.35, 390, 780); expect(x.turned).toBe(1); expect(x.images.at(-1)).toEqual([0, 0, 780, 390]); expect(made.at(-1)!.width).toBeLessThan(800);
    frost.draw(x as never, 0.35, 2560, 1440); expect(made.at(-1)!.width).toBe(1280);
  });
  it('waits a frame while the overlay it lies on is still hidden, and so has no size', async () => {
    const frost = new WindowFrost(), x = page(); frost.draw(x as never, 0.3, 1000, 600); come(); await Promise.resolve(); await Promise.resolve();
    expect(frost.draw(x as never, 0.3, 0, 0)).toBe(true); expect(x.images.length).toBe(0); expect(made.length).toBe(0); // a picture can't be read at no size: it threw
    frost.draw(x as never, 0.3, 1000, 600); expect(x.images.length).toBe(1);
  });
  it('is drawn as soon as its picture is in, though you are no colder; and if that never comes, the crystals are', async () => {
    for (const ok of [true, false]) {
      const x = page(), frost = new WindowFrost(), el = { style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} } } as unknown as HTMLElement, o = new CueOverlay({ clientWidth: 800, clientHeight: 500, style: {}, getContext: () => x } as unknown as HTMLCanvasElement, el, el, frost);
      const cold = { s: {} } as unknown as Game, cues = await import('../../src/game/condition'); vi.spyOn(cues, 'bodyOf').mockReturnValue({} as never); vi.spyOn(cues, 'conditionCues').mockReturnValue({ ...NO_CUES, frost: 0.5 });
      o.update(cold, false); expect(x.strokes).toBe(0); expect(o.stats().crystals).toBeGreaterThan(0);
      if (ok) come(); else fail(); await new Promise((r) => { setTimeout(r); }); o.update(cold, false);
      expect(x.images.length).toBe(ok ? 1 : 0); if (ok) expect(x.strokes).toBe(0); else expect(x.strokes).toBeGreaterThan(50);
    }
  });
});

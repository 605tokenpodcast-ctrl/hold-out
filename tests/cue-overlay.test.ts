/** What the condition cues put over the picture (src/ui/cues.ts). */
import { afterEach, expect, it, vi } from 'vitest';
import type { Game } from '../src/sim/game';

vi.stubGlobal('window', { setTimeout, clearTimeout });
const { CueOverlay } = await import('../src/ui/cues'), cond = await import('../src/game/condition');
afterEach(() => { vi.restoreAllMocks(); });

it('the dark patches round the edge when you are weak fade out to nothing: no shape with an edge of its own', () => {
  const shapes: unknown[] = [], grads: { r1: number; stops: [number, string][] }[] = [];
  const x = {
    fillStyle: '' as unknown, clearRect() {}, fillRect() {}, beginPath() {}, arc() {}, ellipse() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, fill() { shapes.push(this.fillStyle); },
    createRadialGradient(_x: number, _y: number, _r: number, _x1: number, _y1: number, r1: number) { const g = { r1, stops: [] as [number, string][], addColorStop(at: number, c: string) { this.stops.push([at, c]); } }; grads.push(g); return g; },
  };
  const el = { style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} } } as unknown as HTMLElement;
  vi.spyOn(cond, 'bodyOf').mockReturnValue({} as never);
  for (const sway of [0.4, 1]) {
    vi.spyOn(cond, 'conditionCues').mockReturnValue({ ...cond.NO_CUES, sway }); shapes.length = 0;
    new CueOverlay({ clientWidth: 960, clientHeight: 540, style: {}, getContext: () => x } as unknown as HTMLCanvasElement, el, el).update({} as Game, false);
    expect(shapes.length).toBe(7);
    for (const s of shapes) { const g = s as (typeof grads)[number]; expect(grads).toContain(g); expect(g.r1).toBe(1); expect(g.stops.at(-1)).toEqual([1, 'rgba(14,12,18,0.000)']); expect(g.stops[0][1]).not.toContain(',0.000)'); }
  }
});

/**
 * The wait for a run is nearly all the graphics card making its shaders: on Windows, half a minute and more the first time. They're the same for every run. So while the title
 * screen is up and you choose what to pack, a world that nobody sees is set up on the canvas the run will have, its shaders are asked for, and it's let go again once it has been drawn,
 * and with it what you come to later: a campfire, a hut, its room.
 * Press start before it's through and the run takes the canvas as it is: what's made is made, and the rest is on its way.
 * Only where the browser makes shaders on the side (ahead.ts): elsewhere the title screen would stand still for it.
 */
import { Game } from '../../src/sim/game';
import { newGame } from '../../src/sim/state';
import type { Ui } from '../../src/ui/ui';
import World3D from './World3D';
import { ASIDE } from './ahead';
import { bits } from './bits';
import { lend, putBack, takeEasel } from './host';

const rest = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });
/** The screens' part, for a world nobody plays in: nothing of it is kept, heard or shown. */
const NOBODY = { touring: { name: '', line: '', code: '' }, cues: null, paused: () => true, save() {}, refresh() {}, addLog() {}, mapInsets: () => ({ top: 0, bottom: 0 }) };

const SMALL = [96, 54] as const;
/** `kit`: what's in the pack doesn't matter to it. Settles once all's ready, or as soon as a run wants the canvas. */
export async function warmUp(kit: string[]): Promise<void> {
  let it: ReturnType<typeof takeEasel> | null = takeEasel(), w: World3D | null = null;
  const stop = () => { const had = it; it = null; w?.destroy(); w = null; return had; };
  lend(stop);
  const { renderer: r, keep } = it;
  try {
    if (!r.extensions.has(ASIDE)) return;
    const g = new Game(newGame('warm', 0, kit)); g.maxMinute = g.s.minute; await rest(30); if (!it) return;
    w = new World3D(); w.init({ game: g, ui: NOBODY as unknown as Ui, early: true }); await new Promise<void>((f) => { bits(w!.raise(r), 10, () => !!w, f); }); await rest(30); if (!w) return;
    r.setSize(...SMALL); w.resize(...SMALL); // (a shader is the same however small the picture)
    while (w?.waits()) { keep(); await rest(60); }
    const end = performance.now() + 120000; for (let t = 0; w && (!t || w.resting || w.readying && performance.now() < end); t++) { w.frame(16); keep(); await rest(t ? 30 : 200); }
  } catch (e) { console.warn('The title screen could not get the shaders ready.', e); } finally {
    lend(null); const had = stop(); if (had) putBack(had);
  }
}

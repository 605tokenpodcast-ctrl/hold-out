/**
 * Only in the private preview page (`npm run build:artifact`): one animal after another to try the shot on, since in
 * a real run most hunts end with nothing. Each is its own throwaway run; your practice run is never touched.
 */
import { newGame, type GameState } from '../../src/sim/game';
import type { Prey } from '../../src/sim/hunting';
import type { Ui } from '../../src/ui/ui';
import { loadBeasts } from './beasts';
import { loadHands } from './bow';
import type World3D from './World3D';

const KIT = ['bow', 'axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'bag', 'trailmix'];
/** What comes along, in turn: the animal, the day of the season and the hour. */
const TURNS: [Prey, 'bow' | 'sling', number, number][] = [['deer', 'bow', 3, 9], ['grouse', 'sling', 5, 14], ['moose', 'bow', 9, 17], ['deer', 'bow', 16, 8], ['ptarmigan', 'bow', 40, 12], ['deer', 'bow', 26, 15], ['grouse', 'bow', 12, 10], ['moose', 'bow', 34, 13]];
let turn = 0;

export function rangeButton(root: HTMLElement, open: () => void) {
  const after = root.querySelector('.title-card #new');
  if (!after || root.querySelector('#range')) return;
  const b = document.createElement('button');
  b.id = 'range'; b.className = 'big'; b.textContent = 'Try the hunting';
  b.addEventListener('click', open); after.after(b);
}

/** Puts you in front of the next animal, and says how it went. `start` begins a run that isn't kept. */
export async function range(ui: Ui, start: (s: GameState) => void) {
  await Promise.all([loadBeasts(), loadHands()]);
  const [kind, weapon, day, hour] = TURNS[turn++ % TURNS.length], seed = Math.floor(Math.random() * 4294967296), run = newGame(`range~${seed}`, seed % 12, KIT);
  run.minute = (day - 1) * 1440 + hour * 60; run.checkinAt = 0;
  start(run);
  const sc = (ui as unknown as { scene: World3D }).scene, g = ui.game!, n = run.log.length;
  run.quarry = { kind, weapon, seed, rest: 30, tries: 0 };
  g.log(`${kind === 'deer' || kind === 'moose' ? 'Brush cracks ahead of you.' : 'Something scuffs in the brush ahead.'} A ${kind}.`);
  sc.trial(() => {
    const said = run.log.slice(n + 1).map((e) => e.text).filter((t) => /\b(deer|moose|grouse|ptarmigan|miss)\b/i.test(t) && !/camera/i.test(t)).slice(0, 3), card = document.createElement('div');
    card.className = 'panel range';
    card.innerHTML = '<p></p><div><button class="big">Another animal</button> <button>Back to the title</button></div>';
    card.querySelector('p')!.textContent = said.join(' ');
    const [again, back] = card.querySelectorAll('button');
    again.addEventListener('click', () => void range(ui, start)); back.addEventListener('click', () => location.reload());
    document.querySelector('.hud')!.append(card);
  });
}

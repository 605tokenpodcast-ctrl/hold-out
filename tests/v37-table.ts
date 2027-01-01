import { Game } from '../src/sim/game';
import { hashSeed, newGame, worldFor } from '../src/sim/state';
import { Tile, WORLD_GEN } from '../src/sim/world';

/** Rules 37's own fingerprint: where the stranded starts went, and what forty steps back and forth over a creek come to each day round the thin ice. */
export function v37Table(): string {
  const rows: unknown[] = ['dr111', 'dr149', 'tc12', 'q13', 'q146', 'q695'].map((s) => worldFor(hashSeed(s), WORLD_GEN).drops);
  const KIT = ['axe', 'knife', 'pot', 'line', 'net', 'snare', 'tarp', 'paracord', 'bag', 'pemmican'];
  for (let day = 20; day < 29; day++) {
    const g = new Game(newGame('creek-37', 0, KIT)), v = g.s.survivor, k = g.world.tiles.findIndex((t, i) => t === Tile.Creek && g.world.tiles[i - 1] > Tile.Water && g.world.tiles[i - 1] !== Tile.Creek), { x, y } = g.tileXY(k);
    g.s.minute = (day - 1) * 1440 + 720; g.s.lastDay = day; g.s.dayFlags.day = day;
    g.s.x = x - 0.5; g.s.y = y + 0.5; rows.push([day, g.actionsHere().filter((a) => a.id === 'icetest').map((a) => [a.label, a.minutes, a.disabled])]);
    for (let n = 0; n < 40; n++) { const at = n % 2 ? x - 1 : x; v.wetness = 0; v.core = 97; g.s.x = at + 0.5; g.enterTile(at, y); rows.push([v.wetness, v.core, v.morale, g.s.rng, g.s.exit?.kind]); }
  }
  return JSON.stringify(rows);
}

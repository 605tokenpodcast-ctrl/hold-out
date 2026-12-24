/** Inside a shelter: the light follows the clock while you're in there. */
import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { Game, newGame } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { Camp } from '../src/camp';
import type { Land } from '../src/land';
import type { Textures } from '../src/paint';
import type { Plants } from '../src/plants';
import { Room } from '../src/room';

describe('a room', () => {
  const g = new Game(newGame('room', 0, [])), st = { id: 900, type: 'cabin', x: Math.floor(g.s.x), y: Math.floor(g.s.y), progress: 9999, built: true, fuel: 0, lastCheck: 0 } as Structure;
  g.s.structures = [st];
  const camp = new Camp(g, { relief: { at: () => 0 }, floor: () => 0 } as unknown as Land, { spots: new Map(), touch() {} } as unknown as Plants, {} as Textures);

  it('your headlamp comes on when night falls while you\'re in, and goes out with the day', () => {
    const lit = (hour: number) => { g.s.minute = 5 * 1440 + hour * 60; room.update(1 / 30); return (room as unknown as { lamp: THREE.PointLight }).lamp.intensity; };
    const room = new Room(g, st, camp.mats, {} as Textures);
    expect(lit(14)).toBe(0); expect(lit(23)).toBeGreaterThan(3); expect(lit(38)).toBe(0);
    room.dispose();
  });
});

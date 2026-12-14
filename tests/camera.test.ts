import { describe, it, expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, START_MINUTE } from '../src/sim/state';
import * as CAMERA from '../src/sim/camera';

describe('camera (gameplay #6)', () => {
  it('sightings show up now and then', () => {
    let seen = 0, days = 0;
    for (let i = 0; i < 20; i++) {
      const g = new Game(newGame('cam' + i, i % 12, ['axe', 'pot']));
      for (let h = 0; h < 10 * 24; h++) {
        const v = g.s.survivor; v.core = 98.6; v.hydration = 90; v.stomach = 2000; v.morale = 80; v.fatigue = 10;
        g.realTick(60, false);
      }
      days += 10;
      seen += g.s.log.filter((l) => l.text.includes('Your camera is in your pocket')).length;
    }
    // Roughly one every day or two of waking daylight.
    expect(seen / days).toBeGreaterThan(0.2);
    expect(seen / days).toBeLessThan(1.2);
  }, 30_000);

  it('photographing uses a shot, saves the photo, and morale drops off for repeats', () => {
    const g = new Game(newGame('cam', 0, ['axe']));
    g.s.survivor.morale = 50;
    g.s.sighting = { kind: 'moose', until: g.s.minute + 30 };
    const a = g.actionsHere().find((x) => x.id === 'photo')!;
    expect(a.label).toMatch(/moose \(36 shots left\)/);
    a.run();
    expect(g.s.film).toBe(35);
    expect(g.s.photos!.map((p) => p.kind)).toEqual(['moose']);
    const after = g.s.survivor.morale;
    expect(after).toBeGreaterThan(54);
    g.s.sighting = { kind: 'moose', until: g.s.minute + 30 };
    g.actionsHere().find((x) => x.id === 'photo')!.run();
    expect(g.s.survivor.morale).toBeLessThan(after + 1); // a repeat the same day adds nothing
    expect(g.actionsHere().some((x) => x.id === 'photo')).toBe(false); // the moment is gone
  });

  it('the northern lights come on the same clear nights for everyone, and wake you', () => {
    const nights = (slot: number) => {
      const out: number[] = [];
      const g = new Game(newGame('aurora-seed', slot, ['axe']));
      for (let d = 6; d <= 60; d++) {
        g.s.minute = START_MINUTE + (d - 1) * 1440 + 14 * 60; // 10 PM
        g.s.luck = {}; // a new day resets the attempt counters
        if (CAMERA.aurora(g)) out.push(d);
      }
      return out;
    };
    const a = nights(0), b = nights(5);
    expect(a.length).toBeGreaterThan(1);
    expect(a.length).toBeLessThan(20);
    expect(a).toEqual(b);
    // Asleep that night: the glow wakes you.
    const g = new Game(newGame('aurora-seed', 0, ['axe']));
    g.s.minute = START_MINUTE + (a[0] - 1) * 1440 + 12 * 60; // 8 PM
    g.s.lastDay = a[0]; // jumped straight here: no day change to run (#99: it would book a check-in already due)
    const v = g.s.survivor; v.core = 98.6; v.hydration = 90; v.stomach = 2000;
    g.sleepAction().run();
    expect(g.s.sighting?.kind).toBe('aurora');
    expect(g.hour).toBeGreaterThanOrEqual(22);
    expect(g.hour).toBeLessThan(23);
  }, 30_000);

  it('no shots left: the camera is full', () => {
    const g = new Game(newGame('cam', 0, ['axe']));
    g.s.film = 0;
    g.s.sighting = { kind: 'loon', until: g.s.minute + 30 };
    expect(CAMERA.cameraActions(g)[0].disabled).toMatch(/full/);
  });
});

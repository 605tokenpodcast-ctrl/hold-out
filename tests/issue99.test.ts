import { describe, it, expect } from 'vitest';
import { Game, newGame } from '../src/sim/game';
import { Tile } from '../src/sim/world';
import { Rng } from '../src/sim/rng';
import { sunTimes, dayClimate, dayOf } from '../src/sim/climate';
import { checkinMinute, bookCheckin, medicalCheckin } from '../src/sim/medical';
import * as B from '../src/sim/balance';
import {
  planVisit, visitRideAt, visitMedicsAt, visitSound, decoyOn, decoyAt, decoySound,
  HEAR, ARRIVE, MEET_AT, BACK_AT, LEAVE_AT, VISIT_TOTAL, LANDED_AT, DECOY_SECS, type Ground,
} from '../src/game/pickup';

/* #99: medic check-ins you can see. The sim checks you at a daylight minute; the renderer plays the visit. */

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const game = (seed = 'v99') => new Game(newGame(seed, 0, ['bag', 'pemmican']));
/** Keeps the survivor comfortable, so nothing but the check-in can end the run. */
const calm = (g: Game) => Object.assign(g.s.survivor, { stomach: 2500, hydration: 90, core: 98.6, morale: 80 });
/** Steps the sim minute by minute (awake, at rest) up to and including minute m. */
function runTo(g: Game, m: number, sleeping = false) {
  while (g.s.minute < m && !g.s.exit) { calm(g); (g as Any).step(0, sleeping); }
}
/** A day (from `from`) that's a check-in day for this game: the day after the next regular one is booked. */
function toCheckinDay(g: Game) {
  const day = g.s.nextCheckinDay!;
  runTo(g, (day - 1) * 1440 + 1);
  expect(g.day).toBe(day);
  return day;
}

describe('issue #99: the check-in minute', () => {
  it('is a daylight minute, an hour clear of sunrise and sunset, the same every time for a seed and day', () => {
    for (const seed of [1, 77, 123456789, 0xdeadbeef]) {
      for (let day = 1; day <= 90; day++) {
        const m = checkinMinute(seed, day);
        expect(checkinMinute(seed, day)).toBe(m);
        expect(dayOf(m)).toBe(day);
        const h = (m - (day - 1) * 1440) / 60, { rise, set } = sunTimes(day);
        expect(h).toBeGreaterThanOrEqual(rise + 1);
        expect(h).toBeLessThanOrEqual(set - 1);
      }
    }
    // Spread through the day, not stuck at one hour.
    const hours = new Set(Array.from({ length: 60 }, (_, d) => Math.floor((checkinMinute(42, d + 1) % 1440) / 60)));
    expect(hours.size).toBeGreaterThan(4);
  });

  it('booking draws the game dice exactly as before (one draw for the next day), and the verdict draws none', () => {
    const g = game();
    (g as Any).s.minute = 4 * 1440 + 10;
    const r = new Rng(g.rng.state);
    const gap = r.int(B.CHECKIN_MIN_DAYS, B.CHECKIN_MAX_DAYS);
    bookCheckin(g);
    expect(g.rng.state).toBe(r.state);
    expect(g.s.nextCheckinDay).toBe(g.day + gap);
    expect(g.s.checkinAt).toBe(checkinMinute(g.s.seed, g.day));
    const before = g.rng.state;
    medicalCheckin(g);
    expect(g.rng.state).toBe(before);
    // An extra check-in books the minute but doesn't touch the schedule or the dice.
    const next = g.s.nextCheckinDay, st = g.rng.state;
    bookCheckin(g, true);
    expect(g.s.nextCheckinDay).toBe(next);
    expect(g.rng.state).toBe(st);
    expect(g.s.checkinExtra).toBe(true);
  });
});

describe('issue #99: the medics come in daylight', () => {
  it('nothing happens at midnight; at the booked minute the medic looks you over, and a clean check changes nothing else', () => {
    const g = game();
    const day = toCheckinDay(g);
    const at = g.s.checkinAt!;
    expect(at).toBe(checkinMinute(g.s.seed, day));
    expect(g.s.log.some((e) => e.tone === 'medic' || /check-in/i.test(e.text) && dayOf(e.minute) === day)).toBe(false);
    runTo(g, at - 1);
    g.s.survivor.warned.checkin = false; // a clean check clears an old warning: nothing else
    // The same minute with no check-in booked, to compare against.
    g.s.rng = g.rng.state;
    const twin = new Game(JSON.parse(JSON.stringify(g.s)));
    twin.s.checkinAt = 0;
    const next = g.s.nextCheckinDay;
    (g as Any).step(0, false);
    (twin as Any).step(0, false);
    const e = g.s.log.at(-1)!;
    expect(e.minute).toBe(at);
    expect(e.tone).toBe('medic');
    expect(e.text).toMatch(/^The medic looks you over\. "Vitals look okay/);
    expect(e.text).not.toMatch(/\d/);
    expect(g.s.checkinAt).toBe(0);
    expect(g.s.nextCheckinDay).toBe(next);
    // The check itself touches nothing: the survivor and the dice match the twin's.
    expect(g.s.survivor).toEqual(twin.s.survivor);
    expect(g.rng.state).toBe(twin.rng.state);
    expect(g.s.exit).toBeNull();
  });

  it('a pull at the visit ends the run at that minute, with the usual pickup reason', () => {
    const g = game();
    toCheckinDay(g);
    const at = g.s.checkinAt!;
    runTo(g, at - 1);
    const v = g.s.survivor;
    v.weight = v.startWeight * 0.77; v.illnessMin = 600; v.cut = 2000; // three red flags
    (g as Any).step(0, false);
    expect(g.s.exit?.kind).toBe('medical');
    expect(g.s.exit?.minute).toBe(at);
    expect(g.s.exit?.reason).toMatch(/^Medical check-in: .*The medics decided to pull you\./);
  });

  it('a nap through the minute: the engine wakes you, then the medic looks you over', () => {
    const g = game();
    toCheckinDay(g);
    const at = g.s.checkinAt!;
    runTo(g, at - 60);
    calm(g);
    g.sleepAction(240).run();
    expect(g.s.minute).toBe(at);
    const lines = g.s.log.filter((e) => e.minute === at).map((e) => e.text);
    expect(lines[0]).toMatch(/You wake to an engine.*The medics are here/);
    expect(lines[1]).toMatch(/The medic looks you over/);
  });

  it('in a blizzard nobody can fly: the check-in is a radio call', () => {
    // A seed and day with a blizzard, booked as a check-in day.
    let seed = 0, day = 0;
    outer: for (let s = 1; s < 400; s++) for (let d = 30; d < 70; d++) if (dayClimate(s, d).weather === 'blizzard') { seed = s; day = d; break outer; }
    expect(day).toBeGreaterThan(0);
    const g = game();
    g.s.seed = seed;
    g.s.minute = (day - 1) * 1440 + 1;
    expect(g.climate.weather).toBe('blizzard');
    bookCheckin(g);
    runTo(g, g.s.checkinAt!);
    const today = g.s.log.filter((e) => e.minute === g.s.minute);
    expect(today.map((e) => e.tone)).toEqual(['radio', 'radio']);
    expect(today[0].text).toMatch(/We can't fly in this/);
    expect(today[1].text).toMatch(/^Medic check-in: "/);
    expect(g.s.log.some((e) => e.tone === 'medic')).toBe(false);
  });

  it('same seed, same inputs: the same check-in minutes and verdicts', () => {
    const run = () => {
      const g = game('same99');
      for (let i = 0; i < 20 * 24 && !g.s.exit; i++) { calm(g); g.advance(60, 1); }
      return g.s.log.filter((e) => e.tone === 'medic').map((e) => `${e.minute}:${e.text}`);
    };
    const a = run();
    expect(a.length).toBeGreaterThan(3);
    expect(run()).toEqual(a);
  });

  it('there is still no way to call the medics: no action or label asks for a pickup', () => {
    const g = game();
    const labels = g.actionsHere().map((a) => `${a.id} ${a.label}`).join('\n');
    expect(labels).not.toMatch(/evac|pick.?up|call the medics|signal|tap.?out/i);
  });
});

/** A test map: land on the left, a lake on the right from column `shore`. */
function map(shore: number): Ground {
  return { w: 40, h: 30, tile: (x) => (x >= shore ? Tile.Water : Tile.Meadow), blocked: () => false };
}
const D = { open: 5, thin: 24, solid: 40 };
const you = { x: 15.5, y: 12.5 };

describe('issue #99: the visit on screen (looks only)', () => {
  it('rides by season: boat on open water, ski plane on solid ice, helicopter on thin ice or with no lake near', () => {
    expect(planVisit(map(20), you, D.open).ride).toBe('boat');
    expect(planVisit(map(20), you, D.solid).ride).toBe('plane');
    expect(planVisit(map(20), you, D.thin).ride).toBe('heli');
    expect(planVisit(map(39), { x: 5.5, y: 12.5 }, D.open).ride).toBe('heli');
    expect(planVisit(map(20), you, D.open).tone).toBe('plain');
  });

  it('on a phone held upright, the ride lands above or below you (in sight), not off the side', () => {
    // Open ground all round, the lake to the right: the helicopter on thin ice.
    const g = map(30), p = planVisit(g, you, D.thin, true), q = planVisit(g, you, D.thin, false);
    expect(Math.abs(p.stop.x - you.x)).toBeLessThanOrEqual(3);
    expect(Math.hypot(p.stop.x - you.x, p.stop.y - you.y)).toBeGreaterThanOrEqual(2.5);
    expect(q.ride).toBe(p.ride);
    // The lake straight below you: the boat comes to the shore below, not off to the side.
    const below: Ground = { w: 40, h: 30, tile: (_x, y) => (y >= 16 ? Tile.Water : Tile.Meadow), blocked: () => false };
    const b = planVisit(below, you, D.open, true);
    expect(b.ride).toBe('boat');
    expect(Math.abs(b.stop.x - you.x)).toBeLessThanOrEqual(3);
  });

  it('the engine is heard at least 20 seconds before the ride shows, and grows as it comes', () => {
    for (const day of [D.open, D.thin, D.solid]) {
      const p = planVisit(map(20), you, day);
      for (let t = 0; t < HEAR; t += 0.5) {
        expect(visitRideAt(p, t)).toBeNull();
        expect(visitSound(p, t, you).gain).toBeGreaterThanOrEqual(0.1);
      }
      expect(HEAR).toBeGreaterThanOrEqual(20);
      expect(visitRideAt(p, HEAR + 0.1)).not.toBeNull();
      expect(visitSound(p, HEAR + ARRIVE - 0.1, you).gain).toBeGreaterThan(visitSound(p, 2, you).gain * 3);
      // Heard from its side of you.
      const side = Math.sign(p.from.x - you.x);
      if (Math.abs(p.from.x - you.x) > 3) expect(Math.sign(visitSound(p, 1, you).pan)).toBe(side);
    }
  });

  it('it lands, the medics walk to you (wherever you are), look you over, walk back and it leaves', () => {
    const p = planVisit(map(20), you, D.solid);
    expect(visitRideAt(p, LANDED_AT + 0.5)!.alt).toBe(0);
    expect(visitMedicsAt(p, LANDED_AT - 0.1, you)).toHaveLength(0);
    const moved = { x: you.x - 2, y: you.y + 1 };
    const there = visitMedicsAt(p, MEET_AT + 0.5, moved);
    expect(there).toHaveLength(2);
    for (const m of there) { expect(Math.hypot(m.x - moved.x, m.y - moved.y)).toBeLessThan(1.8); expect(m.moving).toBe(false); }
    expect(visitMedicsAt(p, (BACK_AT + LEAVE_AT) / 2, moved).some((m) => m.moving)).toBe(true);
    expect(visitMedicsAt(p, LEAVE_AT + 0.1, moved)).toHaveLength(0);
    // Gone: up and away, or far off across the water.
    for (const day of [D.open, D.thin, D.solid]) {
      const q = planVisit(map(20), you, day);
      const end = visitRideAt(q, VISIT_TOTAL)!;
      expect(end.alt === 1 || Math.hypot(end.x - q.stop.x, end.y - q.stop.y) > 4).toBe(true);
      expect(visitSound(q, VISIT_TOTAL + 6, you).gain).toBeLessThan(0.01);
    }
  });

  it('a boat or plane cuts its engine once it has landed; a helicopter idles', () => {
    const boat = planVisit(map(20), you, D.open), heli = planVisit(map(20), you, D.thin);
    expect(visitSound(boat, MEET_AT, you).gain).toBeLessThan(0.01);
    expect(visitSound(heli, MEET_AT, you).gain).toBeGreaterThan(0.2);
  });

  it('planning and playing a visit never moves the sim', () => {
    const g = game();
    const before = JSON.stringify(g.s);
    const p = planVisit({ w: g.world.w, h: g.world.h, tile: (x, y) => g.tileAt(x, y), blocked: () => false }, { x: g.s.x, y: g.s.y }, g.day);
    for (let t = 0; t < VISIT_TOTAL; t += 0.25) { visitRideAt(p, t); visitMedicsAt(p, t, { x: g.s.x, y: g.s.y }); visitSound(p, t, you); }
    expect(JSON.stringify(g.s)).toBe(before);
  });
});

describe('issue #99: bush planes that never land', () => {
  it('about one day in four, in daylight, from a hash of the seed and the day (never the game dice)', () => {
    const g = game();
    const rng = g.rng.state;
    let n = 0;
    for (let day = 1; day <= 400; day++) {
      const d = decoyOn(g.s.seed, day);
      expect(decoyOn(g.s.seed, day)).toEqual(d);
      if (!d) continue;
      n++;
      expect(dayOf(d.minute)).toBe(day);
      const h = (d.minute % 1440) / 60, sun = sunTimes(day);
      expect(h).toBeGreaterThan(sun.rise);
      expect(h).toBeLessThan(sun.set);
    }
    expect(n / 400).toBeGreaterThan(0.15);
    expect(n / 400).toBeLessThan(0.35);
    expect(g.rng.state).toBe(rng);
  });

  it('stays high and passes wide of you, droning softly across', () => {
    let d = null as ReturnType<typeof decoyOn>;
    for (let day = 1; !d; day++) d = decoyOn(99, day);
    let loudest = 0;
    for (let t = 0; t <= DECOY_SECS; t += 0.5) {
      const p = decoyAt(d, you, t);
      expect(p.alt).toBe(1);
      loudest = Math.max(loudest, decoySound(d, you, t).gain);
    }
    // Closest pass is at least 5 tiles off.
    const mid = decoyAt(d, you, DECOY_SECS / 2);
    expect(Math.hypot(mid.x - you.x, mid.y - you.y)).toBeGreaterThanOrEqual(5);
    expect(loudest).toBeLessThan(0.5);
    expect(decoySound(d, you, 0).gain).toBeLessThan(0.01);
    expect(decoySound(d, you, DECOY_SECS).gain).toBeLessThan(0.01);
  });
});

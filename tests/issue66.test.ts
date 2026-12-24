// #66 work you can watch, and #78 work you can hear. Looks and sound only.
import { describe, it, expect } from 'vitest';
import { workFor, chopVoice, POSE_FRAMES } from '../src/game/work-look';
import { playBot, STRATEGY_KITS } from './bot';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';

describe('#66 work you can watch', () => {
  it('felling swings the tool in hand, and the tree comes down', () => {
    expect(workFor('fell', 'axe')).toMatchObject({ pose: 'chop', sound: 'axe', fall: true, chips: true });
    expect(workFor('fell', 'hatchet')).toMatchObject({ pose: 'chop', sound: 'hatchet', fall: true });
    expect(workFor('fell', 'saw')).toMatchObject({ pose: 'saw', sound: 'saw', fall: true });
    expect(workFor('snag', 'axe')?.fall).toBe(true);
    expect(workFor('fell', 'hatchet')!.frameMs).toBeLessThan(workFor('fell', 'axe')!.frameMs); // lighter, quicker strokes
  });

  it('each kind of work has its pose; rest and talk stay standing', () => {
    expect(workFor('icehole')?.pose).toBe('chip');
    expect(workFor('fish')?.pose).toBe('cast');
    expect(workFor('fuel-log')?.pose).toBe('kneel');
    expect(workFor('cook')?.pose).toBe('kneel');
    expect(workFor('build-aframe')?.pose).toBe('lash');
    expect(workFor('upkeep')?.pose).toBe('lash');
    expect(workFor('berries')?.pose).toBe('bend');
    expect(workFor('check')?.pose).toBe('bend');
    for (const id of ['sleep', 'write', 'photo', 'cards', 'harmonica', 'hunt']) expect(workFor(id)).toBeNull();
    expect(workFor('study')?.pose).toBe('kneel'); // Dec 18: you kneel and feel the ground
    expect(POSE_FRAMES).toBe(4);
  });

  it('hits land on frames that exist', () => {
    for (const id of ['fell', 'snag', 'deadfall', 'icehole', 'fish', 'fuel-log', 'sharpen', 'build-cabin', 'berries', 'cordage', 'cook']) {
      for (const tool of [undefined, 'axe', 'saw', 'hatchet']) {
        const w = workFor(id, tool);
        if (!w) continue;
        for (const h of w.hits) { expect(h).toBeGreaterThanOrEqual(0); expect(h).toBeLessThan(POSE_FRAMES); }
        if (w.hits.length) expect(w.sound).not.toBeNull();
      }
    }
  });

  it('every action the bots actually run maps to a pose or to standing, and felling knows its tree and tool', () => {
    const r = playBot('work-poses', 3, STRATEGY_KITS.fisher, 6, 'fisher');
    const ids = new Set(r.game.s.inputs!.filter((i) => i[0] === 'a').map((i) => i[1] as string));
    expect(ids.size).toBeGreaterThan(5);
    for (const id of ids) workFor(id); // never throws
    // A tree next to a fresh run: the felling action says which tree and which tool.
    const g = new Game(newGame('fell-target', 0, ['axe', 'saw']));
    let found = false;
    for (let k = 0; k < 400 && !found; k++) {
      const o = g.world.objects[k];
      if (o.type !== 'spruce' && o.type !== 'birch') continue;
      g.s.x = o.x + 1.5; g.s.y = o.y + 0.5;
      const fells = g.actionsHere().filter((a) => a.id === 'fell');
      if (!fells.length) continue;
      found = true;
      expect(fells.map((a) => a.tool).sort()).toEqual(['axe', 'saw']);
      for (const a of fells) expect(a.target).toEqual({ x: o.x, y: o.y });
    }
    expect(found).toBe(true);
  });

  it('a run that ends half way through the job leaves the tree standing, and nothing falls on screen', () => {
    const g = new Game(newGame('fell-target', 0, ['axe', 'saw']));
    const o = g.world.objects.find((t) => {
      if (t.type !== 'spruce' && t.type !== 'birch') return false;
      g.s.x = t.x + 1.5; g.s.y = t.y + 0.5;
      return g.actionsHere().some((a) => a.id === 'fell' && a.target?.x === t.x && a.target.y === t.y);
    })!;
    g.s.survivor.core = 85.5; // the rescue team comes in
    g.actionsHere().find((a) => a.id === 'fell' && a.target?.x === o.x && a.target.y === o.y)!.run();
    expect(g.s.exit?.kind).toBe('evac');
    expect(g.amountOf(o)).toBeGreaterThan(0);
    // So the picture asks the tree, not the job.
    const src = Object.values(import.meta.glob('../src/game/WorldScene.ts', { query: '?raw', import: 'default', eager: true }))[0] as string;
    expect(src).toMatch(/if \([^)]*this\.treeAt\(a\.target\.x, a\.target\.y\) !== tree\) this\.fallTree\(/);
  });
});

describe('#78 work you can hear', () => {
  it('a dull axe thuds: lower, wider and more knock than crack', () => {
    const sharp = chopVoice(100, 'axe'), dull = chopVoice(20, 'axe');
    expect(dull.hz).toBeLessThan(sharp.hz);
    expect(dull.q).toBeLessThan(sharp.q);
    expect(dull.crack).toBeLessThan(sharp.crack);
    expect(dull.thump).toBeGreaterThan(sharp.thump);
    expect(dull.thumpHz).toBeLessThan(sharp.thumpHz);
  });
  it('a hatchet is lighter and higher than an axe', () => {
    const axe = chopVoice(80, 'axe'), hat = chopVoice(80, 'hatchet');
    expect(hat.hz).toBeGreaterThan(axe.hz);
    expect(hat.thump).toBeLessThan(axe.thump);
  });
  it('every sounding work has a voice', () => {
    for (const id of ['fell', 'icehole', 'fish', 'fuel-log', 'sharpen', 'build-leanto', 'berries']) expect(workFor(id, 'axe')?.sound).toBeTruthy();
  });
});

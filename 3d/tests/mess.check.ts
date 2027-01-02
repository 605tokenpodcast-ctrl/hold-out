/** What raids, cooking and medics leave to see (#158, #159, #160). */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { Game, newGame } from '../../src/sim/game';
import type { Weather } from '../../src/sim/climate';
import { BACK_AT, MEET_AT } from '../../src/game/pickup';
import { MESS_DAYS, Mess, piecesOf, raidsIn, tidyUp, type Raid } from '../src/mess';
import { TRAIL_RUNS, saveTrail } from '../../src/game/trail';
import { shelf } from '../src/shelf';
import { loadModel } from '../src/models';
import { PotUse, fireSteam, sootOf, sootyPot, steams } from '../src/pot';
import { loadScans } from '../src/scans';
import { lookOver } from '../src/rides';

const KIT = ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'];
const game = (seed: string) => new Game(newGame(seed, 0, KIT));

describe('#159: what a raid leaves', () => {
  it("knows every raid the rules can log, by the rules' own words, and nothing else", () => {
    // Every line raiders.ts and wildlife.ts can log, with the names filled in.
    const src = ['raiders', 'wildlife'].map((f) => readFileSync(new URL(`../../src/sim/${f}.ts`, import.meta.url), 'utf8')).join('\n');
    const lines = [...src.matchAll(/'((?:[^'\\\n]|\\.)*)'|`([^`]*)`/g)].map((m) => (m[1] ?? m[2]).replace(/\\'/g, "'").replace(/\$\{cc\.kind\}/g, 'moose')).filter((t) => /^[A-Z].*[.!]$/.test(t));
    const hit = lines.flatMap((text) => raidsIn([{ minute: 0, text, tone: 'bad' } as never], 10).map((r) => ({ r, text })));
    expect([...new Set(hit.map(({ r }) => `${r.who} ${r.where}`))].sort()).toEqual(['bear camp', 'marten camp', 'marten kill', 'marten snare', 'wolverine camp', 'wolverine kill', 'wolverine snare', 'wolves camp', 'wolves kill', 'wolves snare']);
    expect(hit).toHaveLength(15); // each line where something gets in, and none where it only circles or howls
    for (const { text } of hit) expect(text).not.toMatch(/circled|howl|tracks|found it/);
  });
  it('lies the same way every time for one seed, clear of whatever stands there', () => {
    const r: Raid & { x: number; y: number } = { minute: 60000, who: 'bear', where: 'camp', x: 80, y: 80 };
    const a = piecesOf(5, r, () => true);
    expect(piecesOf(5, r, () => true)).toEqual(a);
    expect(piecesOf(6, r, () => true)).not.toEqual(a); expect(piecesOf(5, { ...r, minute: 61440 }, () => true)).not.toEqual(a);
    expect(new Set(a.map((p) => p.what))).toEqual(new Set(['log', 'bone', 'bark', 'feather', 'feathers']));
    const east = piecesOf(5, r, (x) => x > 80.5);
    expect(east.length).toBeGreaterThan(5); expect(east.every((p) => p.x > 80.5)).toBe(true);
    for (const p of a) if (p.x > 80.5) expect(east).toContainEqual(p); // the rest stay where they were
    expect(piecesOf(5, r, () => false)).toEqual([]);
  });
  it('appears by the raided camp, thins out over days, and never piles up', () => {
    const g = game('mess-check'), s = g.s, x = Math.floor(s.x), y = Math.floor(s.y), flat = () => 0, before = JSON.stringify(s.inputs);
    s.structures.push({ id: 900, type: 'campfire', x, y, progress: 999, built: true, fuel: 0, lastCheck: 0 });
    const m = new Mess(g, flat, '', () => false), n = () => m.group.children.length;
    m.update(); expect(n()).toBe(0);
    const raid = () => { s.log.push({ minute: s.minute, text: 'A bear raided your camp in the night and got most of your fresh food. A food cache or salt-curing would keep it safe.', tone: 'bad' } as never); s.minute += 30; m.update(); };
    raid(); const fresh = n(); expect(fresh).toBe(11);
    for (const c of m.group.children) expect(Math.hypot(c.position.x / 2 - x - 0.5, c.position.z / 2 - y - 0.5)).toBeLessThan(3);
    s.minute += 1440; raid(); expect(n()).toBe(fresh); // the second night's mess takes the place of the first
    s.minute += 2.5 * 1440; m.update(); expect(n()).toBeLessThan(fresh); expect(n()).toBeGreaterThan(0);
    s.minute += (MESS_DAYS - 2.5) * 1440; m.update(); expect(n()).toBe(0);
    expect(JSON.stringify(s.inputs)).toBe(before); // looks only
    m.dispose();
  });
  it('is kept on the device for as long as the trail is, and no longer, with the worn ground and the doorways', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { get length() { return kept.size; }, key: (i: number) => [...kept.keys()][i] ?? null, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } });
    kept.set('holdout3d.save.v1', 'a run'); kept.set('holdout3d.pace3', '2');
    const whose = (what: string) => [...kept.keys()].filter((k) => k.startsWith(`3d.${what}.`)).map((k) => k.slice(what.length + 4));
    for (let i = 0; i < 9; i++) { const run = `woods ${i}|0`; tidyUp(run); for (const w of ['wear', 'mess', 'dirs', 'fires', 'turns', 'piles', 'soot', 'drag', 'melt', 'sled', 'drift']) shelf.setItem(`${w}.${run}`, '[]'); saveTrail(shelf, run, []); }
    tidyUp('woods 9|0'); const last = Array.from({ length: TRAIL_RUNS }, (_, i) => `woods ${9 - TRAIL_RUNS + i}|0`);
    for (const w of ['holdout.trail', 'wear', 'mess', 'dirs', 'fires', 'turns', 'piles', 'soot', 'drag', 'melt', 'sled', 'drift']) expect(whose(w), w).toEqual(last);
    expect(kept.get('holdout3d.save.v1')).toBe('a run'); expect(kept.get('holdout3d.pace3')).toBe('2');
    vi.unstubAllGlobals();
  });
});

describe('#160: soot and steam', () => {
  it('counts the times the pot has been over a fire from the record of the run, the same after a reload', () => {
    const g = game('soot-check'), u = new PotUse(), n0 = u.count(g.s);
    for (let i = 0; i < 12; i++) g.s.inputs!.push(['a', i % 2 ? 'boil' : 'cook', '', 0] as never);
    g.s.inputs!.push(['a', 'chop', '', 0] as never);
    expect(u.count(g.s)).toBe(n0 + 12); expect(u.count(g.s)).toBe(n0 + 12);
    expect(new PotUse().count(JSON.parse(JSON.stringify(g.s)))).toBe(n0 + 12);
  });
  it('blackens step by step, from the foot up, and never past the rim', async () => {
    const steps = Array.from({ length: 200 }, (_, i) => sootOf(i));
    expect(steps[0]).toBe(0); expect(steps[199]).toBe(1); expect(new Set(steps).size).toBe(9);
    steps.forEach((v, i) => { if (i) expect(v).toBeGreaterThanOrEqual(steps[i - 1]); });
    await loadScans();
    const dark = (soot: number, lo: number, hi: number) => { const p = sootyPot(soot), y = p.getAttribute('position'), c = p.getAttribute('color'); p.computeBoundingBox(); const b = p.boundingBox!; let t = 0, n = 0; for (let i = 0; i < y.count; i++) { const h = (y.getY(i) - b.min.y) / (b.max.y - b.min.y); if (h >= lo && h <= hi) { t += c.getX(i); n++; } } return t / n; };
    expect(dark(0, 0, 1)).toBe(1);
    expect(dark(1, 0, 0.3)).toBeLessThan(0.25); expect(dark(0.5, 0, 0.3)).toBeLessThan(dark(0.125, 0, 0.3)); expect(dark(1, 0.93, 1)).toBeGreaterThan(0.85);
    // And the steel one by the same rule, its soot browner than it's black (a plain grey would shine like steel).
    vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve(); } }); await loadModel('tools'); vi.unstubAllGlobals(); const shade = (soot: number) => { const p = sootyPot(soot, true), y = p.getAttribute('position'), c = p.getAttribute('color'), low: number[] = [], top: number[] = []; for (let i = 0; i < y.count; i++) (y.getY(i) < 0.03 ? low : y.getY(i) > 0.135 ? top : []).push(c.getX(i)); for (let i = 0; i < y.count; i++) if (soot === 1 && y.getY(i) < 0.03) expect(c.getZ(i)).toBeLessThan(c.getX(i) * 0.7); return [low, top].map((l) => l.reduce((a, b) => a + b, 0) / l.length); };
    const [clean, sooty] = [shade(0), shade(1)]; expect(sooty[0]).toBeLessThan(clean[0] * 0.25); expect(sooty[1]).toBeLessThan(clean[1] * 0.5); expect(sooty[1]).toBeGreaterThan(sooty[0] * 3);
  });
  it('steams when wet weather or snow meets the fire, and not on a dry day', () => {
    expect(fireSteam('clear' as Weather, 0, 60)).toBe(0);
    for (const w of ['rain', 'snow', 'blizzard'] as Weather[]) expect(fireSteam(w, 0, 40)).toBeGreaterThan(0.5);
    for (const id of ['boil', 'cook', 'tea']) expect(steams(id)).toBe(true);
    for (const id of ['smoke', 'salt', 'sleep', 'chop']) expect(steams(id)).toBe(false);
  });
});

describe('#158: the check-in', () => {
  it('has a medic lean in only while they are with you', () => {
    expect(lookOver(MEET_AT)).toBe(0); expect(lookOver(MEET_AT - 3)).toBe(0); expect(lookOver(BACK_AT)).toBe(0); expect(lookOver(BACK_AT + 5)).toBe(0);
    expect(lookOver((MEET_AT + BACK_AT) / 2)).toBe(1);
  });
});

// #50: the weather and the ground sound different. The mix is pure, so it's checked here without audio.
import { describe, it, expect } from 'vitest';
import { weatherMix, surfaceAt, towards, STEP, SLIDE, type Where } from '../src/ui/sound-mix';
import { Tile } from '../src/sim/world';

const out: Where = { playing: true, sheltered: false, inside: false, open: 0.5 };

describe('weather beds', () => {
  it('a rain day sounds different from an overcast one: rain patter on top of the wind', () => {
    expect(weatherMix('overcast', out).rain).toBe(0);
    expect(weatherMix('rain', out).rain).toBeCloseTo(0.1);
  });
  it('rain is louder on a roof over you, while the wind is muffled', () => {
    const roof = weatherMix('rain', { ...out, sheltered: true, inside: true });
    expect(roof.rain).toBeGreaterThan(weatherMix('rain', out).rain);
    expect(roof.wind).toBeLessThan(weatherMix('rain', out).wind);
  });
  it('falling snow is a soft hush, a blizzard hisses over a loud wind', () => {
    expect(weatherMix('snow', out).hush).toBeCloseTo(0.02);
    expect(weatherMix('blizzard', out).hush).toBeGreaterThan(weatherMix('snow', out).hush);
    expect(weatherMix('blizzard', out).wind).toBeGreaterThan(weatherMix('wind', out).wind);
    expect(weatherMix('clear', out).hush).toBe(0);
  });
  it('the wind blows harder where you stand in the open than deep in the trees (#47)', () => {
    expect(weatherMix('wind', { ...out, open: 1 }).wind).toBeGreaterThan(weatherMix('wind', { ...out, open: 0 }).wind * 2);
  });
  it('the title and end screens are near silent', () => {
    const m = weatherMix('blizzard', { ...out, playing: false });
    expect(m.rain + m.hush).toBe(0);
    expect(m.wind).toBeLessThan(0.05);
  });
});

describe('footsteps', () => {
  it('snow, grass, sand, rock, bog and ice each sound different', () => {
    const s = [surfaceAt(Tile.Meadow, 0.8, 'solid'), surfaceAt(Tile.Meadow, 0, 'open'), surfaceAt(Tile.Sand, 0, 'open'), surfaceAt(Tile.Rock, 0, 'open'), surfaceAt(Tile.Bog, 0, 'open'), surfaceAt(Tile.Water, 0.2, 'solid')]; // thin ice has its own voices (#79)
    expect(s).toEqual(['snow', 'grass', 'sand', 'rock', 'bog', 'ice']);
    const voices = s.map((k) => JSON.stringify(STEP[k]));
    expect(new Set(voices).size).toBe(voices.length);
    expect(STEP.snow.hz).toBeGreaterThan(STEP.grass.hz); // crunchier, higher
    expect(STEP.snow.grains).toBeGreaterThan(1);
    expect(STEP.ice.kind).toBe('thump');
  });
  it('steps stay quiet: under a tenth of full volume', () => {
    for (const v of [...Object.values(STEP), ...Object.values(SLIDE)]) expect(v.gain).toBeLessThanOrEqual(0.1);
  });
  it('wading through deep snow is a long, low push, and on snowshoes a shorter, lighter one', () => {
    expect(surfaceAt(Tile.Forest, 1, 'solid', -5, false, 1)).toBe('wade');
    expect(surfaceAt(Tile.Forest, 1, 'solid', -5, false, 0.35)).toBe('shoes');
    expect(surfaceAt(Tile.Forest, 1, 'solid', 34, false, 1)).toBe('slush'); // wet snow is wet snow, however deep
    expect(surfaceAt(Tile.Forest, 1, 'solid', -5, true, 0)).toBe('crust');
    expect(surfaceAt(Tile.Forest, 1, 'solid', 10)).toBe('snow');
    expect(STEP.wade.ms).toBeGreaterThan(STEP.shoes.ms); expect(STEP.shoes.ms).toBeGreaterThan(STEP.snow.ms);
    expect(STEP.wade.hz).toBeLessThan(STEP.snow.hz);
  });
  it('a loaded toboggan drags lower and louder than an empty one', () => {
    expect(SLIDE.loaded.hz).toBeLessThan(SLIDE.empty.hz);
    expect(SLIDE.loaded.gain).toBeGreaterThan(SLIDE.empty.gain);
  });
});

describe('something a long way off', () => {
  it('is heard from its own side, no further off than you could hear it', () => {
    const at = towards({ x: 100, y: 100 }, { x: 130, y: 60 }, 15);
    expect(Math.hypot(at.x - 100, at.y - 100)).toBeCloseTo(15);
    expect((at.x - 100) / (at.y - 100)).toBeCloseTo(30 / -40);
    expect(towards({ x: 100, y: 100 }, { x: 104, y: 103 }, 15)).toEqual({ x: 104, y: 103 });
  });
});

it('opening a saved run (or a friend\'s camp) shows its last lines without sounding them again', () => {
  const ui = Object.values(import.meta.glob('../src/ui/ui.ts', { query: '?raw', import: 'default', eager: true }))[0] as string;
  expect(ui).toMatch(/for \(const e of state\.log\.slice\(-6\)\) this\.addLog\(e, true\);/);
  expect(ui).toMatch(/if \(this\.game && !old\) sound\.onLog\(e\.text, this\.game\);/);
});

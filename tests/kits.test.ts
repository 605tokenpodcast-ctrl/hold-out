import { describe, it, expect } from 'vitest';
import { STYLE_KITS } from '../src/ui/kits';
import { KIT, KIT_SIZE } from '../src/sim/data';
import { playExpert } from './expert';
import type { Strategy } from './bot';

const ui = Object.values(import.meta.glob('../src/ui/ui.ts', { query: '?raw', import: 'default', eager: true }))[0] as string;

/** Words in a how-to line that name a kit item: the line may only lean on what the kit carries. */
const MENTIONS: Record<string, string> = {
  axe: 'axe', saw: 'saw', net: 'net', snare: 'snare', salt: 'salt', rope: 'rope', shovel: 'shovel',
  pemmican: 'pemmican', cards: 'cards', journal: 'journal', harmonica: 'harmonica', hunt: 'bow', 'tip-up': 'line', fish: 'line',
};

describe('recommended kits (owner, Dec 15)', () => {
  it('each one is a full, legal kit of distinct items', () => {
    const ids = new Set(KIT.map((k) => k.id));
    expect(new Set(STYLE_KITS.map((k) => k.id)).size).toBe(STYLE_KITS.length);
    expect(STYLE_KITS.length).toBeGreaterThanOrEqual(6);
    for (const k of STYLE_KITS) {
      expect(k.items.length, k.id).toBe(KIT_SIZE);
      expect(new Set(k.items).size, k.id).toBe(KIT_SIZE);
      for (const id of k.items) expect(ids.has(id), `${k.id}: ${id}`).toBe(true);
    }
  });

  it('no two styles are the same kit', () => {
    const keys = STYLE_KITS.map((k) => [...k.items].sort().join(','));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('each how-to line only leans on items the kit carries', () => {
    for (const k of STYLE_KITS) {
      for (const [word, id] of Object.entries(MENTIONS)) {
        if (new RegExp(`\\b${word}`, 'i').test(k.how)) expect(k.items, `${k.id} mentions "${word}"`).toContain(id);
      }
      expect(k.how, k.id).not.toMatch(/\d/); // words, not numbers
    }
  });

  it('the first is the all-rounder, and the old "recommended kit" button (#kpreset) fills it', () => {
    expect(STYLE_KITS[0].id).toBe('allround');
    expect(ui).toMatch(/i === 0 \? 'id="kpreset" '/);
  });

  // A light guard: a careful player with each kit gets well past the first month.
  // The full survey (12 seeds x 2 drops) put every kit at 72-82 days for the careful bot.
  for (const k of STYLE_KITS) {
    it(`a careful player with the ${k.name} kit lasts past day 50`, () => {
      const strategy: Strategy = k.id === 'trapper' || k.id === 'hunter' || k.id === 'comfort' ? k.id : 'fisher';
      expect(playExpert('alpha', 0, k.items, 120, strategy).days).toBeGreaterThan(50);
    }, 120_000);
  }
});

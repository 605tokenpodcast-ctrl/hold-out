import { describe, expect, it } from 'vitest';
import { introCards } from '../src/ui/intro';

// Owner, Dec 16: the opening wall of text became a few short cards to tap through.
describe('start-of-game cards', () => {
  for (const touch of [true, false]) {
    it(`stay short (${touch ? 'phone' : 'PC'})`, () => {
      const cards = introCards(touch);
      expect(cards.length).toBeGreaterThanOrEqual(3);
      expect(cards.length).toBeLessThanOrEqual(6);
      for (const c of cards) {
        const words = c.lines.join(' ').replace(/<[^>]+>/g, '').split(/\s+/).length;
        expect(words, c.title).toBeLessThanOrEqual(40);
        expect(c.lines.length).toBeLessThanOrEqual(3);
      }
      const all = cards.map((c) => c.lines.join(' ')).join(' ');
      expect(all).toMatch(touch ? /Drag/ : /WASD/);
      expect(all).toMatch(/Help/);
    });
  }
});

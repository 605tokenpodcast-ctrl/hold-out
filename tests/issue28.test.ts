import { describe, it, expect, beforeAll } from 'vitest';
import { CHALLENGE_DAYS } from '../src/net/backend';

beforeAll(() => {
  const g = globalThis as unknown as { window?: unknown; localStorage?: unknown };
  g.window ??= globalThis;
  const m = new Map<string, string>();
  g.localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() };
});

/** Issue #28: a challenge lasts one real week, always (owner rule). */
describe('one-week challenges (#28)', () => {
  it('the create screen offers no other length, and a new challenge ends 7 days after it starts', async () => {
    const files = import.meta.glob('../src/ui/ui.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const ui = Object.values(files)[0];
    expect(ui).not.toMatch(/id="cdays"|2 weeks|3 days/);
    expect(CHALLENGE_DAYS).toBe(7);
    const { LocalBackend } = await import('../src/net/local');
    localStorage.clear();
    const c = await new LocalBackend().createChallenge('Week', Date.now(), false);
    expect(c.endsAt - c.startsAt).toBe(7 * 86_400_000);
  });

  it('the server sets the end itself (migration 010)', () => {
    const files = import.meta.glob('../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const sql = Object.entries(files).find(([k]) => k.includes('20261213000010'))?.[1] ?? '';
    expect(sql).toMatch(/new\.ends_at := new\.starts_at \+ interval '7 days'/);
    expect(sql).toMatch(/before insert|create or replace function public\.challenge_times/i);
  });
});

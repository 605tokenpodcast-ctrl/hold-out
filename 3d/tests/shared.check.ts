import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newGame } from '../../src/sim/game';
import { verifySave } from '../../src/sim/replay';
import { swapWorld } from '../vite.config';
import Host from '../src/host';

const root = new URL('../../', import.meta.url);

describe('what the 3D game shares with the 2D one', () => {
  it('swaps the 2D world, saves and opening cards for its own, wherever the shared screens ask for them', () => {
    const plug = swapWorld() as unknown as { resolveId(id: string, from: string): string | null };
    const ui = new URL('src/ui/ui.ts', root).pathname, src = readFileSync(new URL('src/ui/ui.ts', root), 'utf8');
    for (const [id, file] of [['../game/WorldScene', 'World3D.ts'], ['../game/view', 'view3d.ts'], ['./save', 'save3d.ts'], ['./intro', 'intro3d.ts'], ['phaser', 'host.ts']]) {
      expect(src).toContain(`from '${id}'`); // the 2D game still imports it by this name
      expect(plug.resolveId(id, ui)).toMatch(new RegExp(`3d/src/${file}$`));
      expect(existsSync(plug.resolveId(id, ui)!)).toBe(true);
    }
    expect(plug.resolveId('phaser', new URL('src/game/WorldScene.ts', root).pathname)).toBeNull();
  });
  it('stands in for all of Phaser that the shared screens use', () => {
    let used = 0;
    for (const f of readdirSync(new URL('src/ui/', root)).filter((n) => n.endsWith('.ts'))) {
      const t = readFileSync(new URL(`src/ui/${f}`, root), 'utf8'); if (!/from 'phaser'/.test(t)) continue;
      for (const [, what] of t.matchAll(/\bPhaser\.(\w+)/g)) { used++; expect(Object.keys(Host), `Phaser.${what} in ${f}`).toContain(what); }
    }
    expect(used).toBeGreaterThan(2);
  });
  it('has no rules of its own: only the shared Game changes a run', () => {
    for (const f of readdirSync(new URL('3d/src/', root)).filter((n) => n.endsWith('.ts'))) {
      const t = readFileSync(new URL(`3d/src/${f}`, root), 'utf8');
      expect(t, f).not.toMatch(/\bs\.(x|y|minute|inv\.\w+|survivor\.\w+)\s*(=[^=]|\+=|-=)/);
      expect(t, f).not.toMatch(/\bg\.s\.(x|y|minute|inv|survivor)\s*(=[^=]|\+=|-=)/);
    }
  });
  it('replays the recorded steps of a run to the same state', () => {
    expect(verifySave(newGame('check', 0, ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'])).ok).toBe(true);
    // Runs the browser test really played: E2E_DUMP=/tmp/run- npm run e2e, then E2E_DUMP=/tmp/run- npm test.
    const at = process.env.E2E_DUMP;
    if (at) for (const n of ['laptop', 'phone']) expect(verifySave(JSON.parse(readFileSync(`${at}${n}.json`, 'utf8')))).toMatchObject({ ok: true });
  });
});

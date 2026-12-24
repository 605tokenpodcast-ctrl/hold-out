import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../../src/sim/game';
import { airNow, dampNow } from '../src/sky';

describe('wet surfaces (#170)', () => {
  it('rain soaks things, and they dry again some hours after it stops', () => {
    let rained = 0, dried = 0, early = 0;
    for (let k = 0; k < 6; k++) {
      const g = new Game(newGame(`wet-${k}`, 0, ['axe', 'saw', 'knife', 'pot', 'line', 'net', 'tarp', 'paracord', 'bag', 'trailmix'])), s = g.s;
      let since = 1e9; // minutes since rain last fell
      for (s.minute = 0; s.minute < 20 * 1440; s.minute += 20) {
        const rain = airNow(g).rain, damp = dampNow(g); since = rain > 0.05 ? 0 : since + 20;
        expect(damp).toBeGreaterThanOrEqual(0); expect(damp).toBeLessThanOrEqual(1);
        if (rain > 0.6) { rained++; expect(damp).toBe(1); }
        if (since > 300) { dried++; expect(damp).toBe(0); }
        if (since === 60 && damp > 0.3) early++;
      }
    }
    expect(rained).toBeGreaterThan(10); expect(dried).toBeGreaterThan(10); expect(early).toBeGreaterThan(0);
  });
});

describe('the shared material code', () => {
  it('has no name that a material of its own declares again, which would stop it drawing', () => {
    const dir = new URL('../src/', import.meta.url), names = (code: string) => [...code.matchAll(/(?:uniform|varying) (?:lowp |mediump |highp )?(?:float|vec[234]|sampler2D|mat[34]) ([^;]+);/g)].flatMap((m) => m[1].split(',').map((n) => n.trim()));
    const kit = readFileSync(new URL('kit.ts', dir), 'utf8'), shared = new Set(names(kit.slice(kit.indexOf(".replace('#include <common>', `"), kit.indexOf("p.pars ?? ''")))), at = kit.indexOf(".replace('#include <common>', '"), first = new Set(names(kit.slice(at, kit.indexOf('p.near ?', at))));
    expect(shared.has('uRained') && shared.has('uEye')).toBe(true); expect(first.has('uTime') && first.has('vWP')).toBe(true);
    // `pars` goes with the shared names of the pixels' half, `vpars` with those of the corners' half.
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts') && n !== 'kit.ts')) for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/(v?)pars: [`']([^`']*)[`']/g)) for (const n of names(m[2])) expect((m[1] ? first : shared).has(n), `${n} in ${f}`).toBe(false);
  });
});

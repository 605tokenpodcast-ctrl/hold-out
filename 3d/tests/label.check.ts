/** What the label at the top says of your shelter, in this game and in the one seen from above (../../src/ui/ui.ts). */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { hasInterior } from '../../src/game/interior-kinds';

const ui = readFileSync(new URL('../../src/ui/ui.ts', import.meta.url), 'utf8'), ours = readFileSync(new URL('../src/ui3d.ts', import.meta.url), 'utf8');

it('you are AT a shelter you can step into till you do, and then IN it', () => {
  const label = /sb\.textContent = (inside \? [^]*?);\n/.exec(ui)![1], when = /const beside = (.*?); \/\//.exec(ui)![1];
  const says = (type: string, o: { in?: boolean; from?: boolean; tour?: string; fire?: boolean }) => {
    const self = { fromOutside: o.from ?? true, touring: o.tour ? { name: o.tour } : null, scene: { inside: o.in ? {} : null, enterable: () => (hasInterior(type) ? {} : null) } };
    const beside = new Function("inside", `return ${when};`).call(self, { type }) as boolean;
    return (new Function('inside', 'beside', 'whose', 'nb', 'SHOW_VITALS', 'g', 'HEARTHS', 'nearShelter', `return ${label};`)
      .call(self, { type }, beside, o.tour ? `${o.tour}'s` : 'your', (t: string) => t, false, { fireInside: () => o.fire }, ['cabin', 'aframe'], null) as string).replace(/\u00a0/g, ' ');
  };
  expect(says('cabin', { fire: true })).toBe('⛺ At your cabin, sheltered · 🔥 fire inside');
  expect(says('cabin', { fire: true, in: true })).toBe('⛺ In your cabin · 🔥 fire inside');
  expect(says('debris', { fire: true })).toBe('⛺ At your debris, sheltered · 🔥 fire in front');
  expect(says('leanto', {})).toBe('⛺ In your leanto'); // there's no stepping into one: you're under it
  expect(says('quinzhee', {})).toBe('⛺ At your quinzhee, sheltered'); // nor into this, but you're seen to stand outside its hole
  expect(says('cabin', { tour: 'Ann' })).toBe("⛺ At Ann's cabin");
  expect(says('cabin', { from: false })).toBe('⛺ In your cabin'); // the 2D game says it as before
  expect(ours).toContain('fromOutside = true');
});

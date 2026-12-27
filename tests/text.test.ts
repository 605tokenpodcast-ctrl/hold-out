// What the game tells you should be what it does: the numbers in the kit and build text, against the rules.
import { describe, it, expect } from 'vitest';
import * as B from '../src/sim/balance';
import { KIT, RECIPES, RATION_KCAL, num, recipe } from '../src/sim/data';
import { newGame, SALT_CURES } from '../src/sim/state';
import help from '../src/ui/ui.ts?raw';
import readme from '../README.md?raw';

const pro = (id: string) => KIT.find((k) => k.id === id)!.pro, con = (id: string) => KIT.find((k) => k.id === id)!.con;
const gear = newGame('text-check', 0, ['matches', 'line', 'snare', 'paracord', 'rope', 'net']).gear;

describe('the text matches the rules', () => {
  it('tools', () => {
    expect(pro('axe')).toContain(`${B.FELL_MIN.axe} min`); expect(con('axe')).toContain(`${B.FELL_NOISE.axe / 60} hours`);
    expect(con('saw')).toContain(`${B.FELL_MIN.saw} min`); expect(pro('saw')).toContain(`${B.FELL_LOGS.saw} logs a tree instead of ${B.FELL_LOGS.axe}`);
    expect(con('hatchet')).toContain(`${B.FELL_MIN.hatchet} min`);
    expect(pro('knife')).toContain(`${Math.round((B.KNIFE_YIELD - 1) * 100)}% more`); expect(pro('knife')).toContain(`bone hook in ${B.BONE_HOOK_MIN}`);
    expect(con('multitool')).toContain(`${B.BONE_HOOK_MIN_SLOW} min`);
    expect(pro('shovel')).toContain(`${Math.round((1 / B.PIT_BURN - 1) * 100)}% longer`);
  });

  it('what comes in the box', () => {
    expect(pro('matches')).toContain(`box of ${gear.matches}`); expect(pro('line')).toContain(`${gear.hooks} hooks`); expect(pro('snare')).toContain(`Wire for ${gear.snarewire} snares`);
    expect(pro('salt')).toContain(`${SALT_CURES} batches`);
    const cord = (kit: string) => newGame('text-check', 0, [kit]).gear.cord;
    expect(con('paracord')).toContain(`${cord('paracord')} cordage`); expect(pro('rope')).toContain(`${cord('rope')} cordage`); expect(con('rope')).toContain(`${B.ROPE_CUT_MIN} min`);
    for (const [id, kcal] of Object.entries(RATION_KCAL)) expect(pro(id)).toContain(`${num(kcal)} calories`);
  });

  it('shelter and bedding', () => {
    for (const r of RECIPES) if (r.warmth && r.type !== 'quinzhee') expect(r.desc).toContain(`+${r.warmth} °F`);
    const lean = recipe('leanto');
    expect(pro('tarp')).toContain(`${lean.minutes} min, +${lean.warmth} °F`);
    expect(con('bag')).toContain(`+${18 - 100 * B.BAG_WET_LOSS} °F`); expect(pro('blanket')).toContain(`+${B.BLANKET_AWAKE} °F awake`);
    expect(recipe('cache').desc).toContain(`${B.CACHE_REACH} tiles`); expect(recipe('tipup').desc).toContain(`Up to ${B.TIPUP_MAX}`);
    expect(con('harmonica')).toContain(`${B.MUSIC_NOISE / 60} hours`);
  });

  it('the help leaves the late winter to be found out in the woods (#266, #285)', () => {
    const list = help.slice(help.indexOf('<p>There are no meters out here') - 9000, help.indexOf('<p>There are no meters out here')), needs = help.slice(help.indexOf('const RECIPE_NEEDS')).split('\n').slice(0, 12).join('\n');
    expect(list).toContain('quinzhee'); expect(needs).toContain("snare: 'a length of snare wire, in cover'");
    for (const told of [/moose gather/i, /ravens fly/i, /runway/i, /toboggan/i, /twisted cord/i, /never been/i, /days on end/i, /close in on you/i]) { expect(list).not.toMatch(told); expect(needs).not.toMatch(told); }
  });

  it('the help and the README know the compass, not a map', () => {
    expect(help).toContain(`camera with ${B.FILM} shots`);
    expect(readme).toContain('| C | Pocket compass'); expect(readme).not.toMatch(/\| M \| Map|Sleep, Map, More/);
  });
});

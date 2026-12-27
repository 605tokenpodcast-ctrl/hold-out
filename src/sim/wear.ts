/**
 * What you stand up in (#292): coat, boots and mittens. Brush, rock, ice, slush and hard work wear them, and worn they
 * let in the cold and the wet. Dried in a hurry over a roaring fire, leather scorches. Hide, cord and pitch will mend
 * them, never quite to what they were.
 */
import type { Game } from './game';
import type { Action } from './state';
import * as B from './balance';
import { Tile } from './world';
import { clamp } from './rng';
import { snowCover } from './climate';

export type Garment = 'coat' | 'boots' | 'mitts';
export const GARMENTS: readonly Garment[] = ['coat', 'boots', 'mitts'];
const NAME: Record<Garment, string> = { coat: 'coat', boots: 'boots', mitts: 'mittens' };
const LINES: Record<Garment, readonly [string, string, string]> = {
  coat: ['The cuffs of your coat have frayed, and there is a tear under the arm.', 'The wind comes in through your coat now. You can put three fingers through the seam at the shoulder.', 'Your coat hangs on you in rags. It keeps the snow off, and not much else.'],
  boots: ['The stitching has started to go along the side of your boots.', 'Your boots let in the wet at every step now. The soles are smooth as river stones.', 'You can see your socks through the side of your boots.'],
  mitts: ['The palms of your mittens have worn thin and shiny.', 'There is a hole in the palm of one mitten, and your fingers find the cold through it.', 'Your mittens are more hole than wool.'],
};

/** How worn it is, 0 (whole, or near enough) to 1. */
export const worn = (g: Game, k: Garment): number => clamp((B.WORN_FROM - (g.s.gear[k] ?? 100)) / B.WORN_FROM, 0, 1);
export function fray(g: Game, k: Garment, n: number) {
  const was = g.s.gear[k] ?? 100, now = (g.s.gear[k] = Math.max(0, was - n));
  B.WEAR_LINES.forEach((at, i) => { if (was > at && now <= at) g.log(LINES[k][i], 'warn'); });
}

/** A tile walked. */
export function step(g: Game, tile: Tile, indoors: boolean) {
  if (indoors) return;
  const snow = snowCover(g.season), ice = g.onIce();
  fray(g, 'boots', tile === Tile.Rock ? B.BOOT_ROCK : ice ? B.BOOT_ICE : snow > 0.3 ? B.BOOT_SNOW : B.BOOT_TILE);
  if (tile === Tile.Forest || tile === Tile.Bog) fray(g, 'coat', B.COAT_TILE);
}
/** An hour or so of something hard. */
export function worked(g: Game, id: string) {
  const w = B.WEAR_JOB[id];
  if (w) GARMENTS.forEach((k, i) => { if (w[i]) fray(g, k, w[i]); });
}

/** °F your clothes no longer give you. */
export const chill = (g: Game): number => GARMENTS.reduce((a, k, i) => a + worn(g, k) * B.WORN_WARMTH[i], 0);
/** x how fast the weather soaks you, and slush and creek water your feet. */
export const leaky = (g: Game, k: 'coat' | 'boots' = 'coat'): number => 1 + worn(g, k) * B.WORN_WET;
/** x the odds of frostbite. */
export const bare = (g: Game): number => 1 + (B.WORN_FROSTBITE - 1) * Math.max(worn(g, 'boots'), worn(g, 'mitts'));

/** Wet things steaming beside a fire burning fierce: you smell it first, and if you leave them there they scorch. */
export function dryMinute(g: Game, sleeping: boolean) {
  const s = g.s, d = s.dry, v = s.survivor;
  const f = v.wetness > B.SCORCH_WET && !d?.back ? s.structures.find((st) => st.type === 'campfire' && st.built && st.fuel > 0 && (st.fierce ?? 0) > s.minute && Math.hypot(st.x + 0.5 - s.x, st.y + 0.5 - s.y) <= B.SCORCH_NEAR) : undefined;
  if (d?.back) { if (v.wetness < 5 || !g.fireNear(3.2)) s.dry = null; return; }
  if (!f) { if (d) s.dry = null; return; }
  if (!d) {
    s.dry = { till: Math.max(s.minute + B.SCORCH_GRACE, (s.busyTill ?? 0) + 15) };
    if (!sleeping) g.log('Steam pours off your boots and mittens, and under the steam there is another smell: hot leather.', 'warn');
    return;
  }
  if (s.minute < d.till!) return;
  const boots = (s.gear.boots ?? 100) >= (s.gear.mitts ?? 100), k: Garment = boots ? 'boots' : 'mitts';
  s.dry = { back: true };
  if (sleeping) g.scorchWake = true;
  g.log(boots ? 'The toe of one boot has gone hard and black, and the sole has begun to curl away from it. You snatch them back from the fire, too late.' : 'The palm of a mitten smokes, shrivels and splits before you can snatch it back from the fire.', 'bad');
  fray(g, k, sleeping ? B.SCORCH_SLEEP : B.SCORCH);
  g.event(boots ? 'scorched a boot drying it' : 'scorched a mitten drying it');
}
/** x how fast you dry by the fire. */
export const drying = (g: Game): number => (g.s.dry?.back ? B.DRY_BACK : 1);

export function wearActions(g: Game): Action[] {
  if (!g.s.dry || g.s.dry.back) return [];
  return [g.act('back', 'Move your wet things back from the fire', 2, 1, () => { g.s.dry = { back: true }; g.log('You hang them well back, where you can still hold your hand. They will take longer, and they will still be boots in the morning.'); })];
}

/** Mending the worst of it. */
export function mendOption(g: Game, m: (n: number) => number): Action[] {
  const k = [...GARMENTS].sort((a, b) => (g.s.gear[a] ?? 100) - (g.s.gear[b] ?? 100))[0], now = g.s.gear[k] ?? 100;
  if (now > 70) return [];
  const skin = g.count('pelt') > 0 ? 'pelt' : g.count('hide') > 0 ? 'hide' : null, by = g.count('rawhide') > 0 ? 'rawhide' : 'cordage';
  const [up, best] = skin ? B.MEND_HIDE : B.MEND_CORD, blade = g.has('knife') || g.has('multitool'), cost: Record<string, number> = { [by]: 1, pitch: 1, ...(skin ? { [skin]: 1 } : {}) };
  const what = `${skin ? skin === 'pelt' ? 'a cured pelt, ' : 'a cured hide, ' : ''}1 ${by === 'rawhide' ? 'rawhide strip' : 'cordage'}, 1 pitch`;
  return [g.act('mendwear', `Mend your ${NAME[k]} (${what})`, Math.round(m(B.MEND_MIN) * (g.has('multitool') ? 0.75 : 1)), 1.2, () => {
    g.spend(cost); g.s.gear[k] = Math.max(now, Math.min(best, (g.s.gear[k] ?? 100) + up));
    if (skin) g.s.gear[`${k}Patch`] = skin === 'pelt' ? 2 : 1;
    g.log(skin ? `You cut the ${skin === 'pelt' ? 'fur' : 'hide'} to fit, punch the holes, sew it over the worst of your ${NAME[k]} and seal the seam with pitch. It isn't pretty. It will hold.` : `You draw the worst of your ${NAME[k]} together with cord and daub the seam with pitch. It is a stopgap: what it wants is hide.`, 'good');
  }, !blade ? 'Needs a knife or a multi-tool' : now >= best ? 'Cord won\'t hold it any better than this. It wants a cured hide' : !g.canAfford(cost) ? 'Needs 1 cordage and 1 spruce pitch' : undefined)];
}

/**
 * Deep winter, step 1: the sky and the weather (owner, Dec 25). After midwinter the light comes back; a bright
 * moon on the snow is light enough to work by; two cold spells and a thaw, with the crust it leaves, come every
 * winter, each with a sign the evening before. When they fall is the challenge's (winter-days.ts, climate.ts);
 * this is what they do to you and what you notice. Nothing here makes camp warmer or better fed.
 */
import type { Game } from './game';
import { SHELTER_TYPES } from './data';
import { MIDWINTER, crustDays, darkness, snowCover, sunTimes } from './climate';
import { winterBlocks } from './winter-days';
import { moonlight } from './moon';
import { hash2 } from './rng';
import * as B from './balance';

/** Half past twelve: the middle of the day out here (sunTimes). */
const NOON = 12.5 * 60;

/** Your own roof close by, if you have one. */
const atHome = (g: Game) => g.s.structures.some((st) => st.built && SHELTER_TYPES.includes(st.type) && Math.hypot(st.x + 0.5 - g.s.x, st.y + 0.5 - g.s.y) <= 4);

/** A bright moon high over the snow, under a clear sky: out of doors you can see to walk and to work. (Night is still the coldest part of the day.) */
export function brightMoon(g: Game): boolean {
  return g.climate.weather === 'clear' && snowCover(g.season) >= B.MOON_SNOW && darkness(g.day, g.hour) > 0.5 && moonlight(g.s.seed, g.day, g.hour) >= B.MOON_BRIGHT;
}
/** By moonlight, where you stand: under a roof it's as dark as ever. */
export const byMoonlight = (g: Game): boolean => brightMoon(g) && !g.shelterHere();
const MOON_LINES = [
  'The moon is up, and the snow throws its light back into the trees. You can see to walk by it, and to work.',
  'Moonlight on the snow, so bright that the spruces lay shadows across it. You could split wood by it.',
  'It is nearly as light as evening out here: the moon high, and every twig drawn black on the snow.',
  'The moon has come clear of the treetops. You can make out the far shore, and your own hands.',
];

/** The day a cold spell breaks, everything that lay low is about. */
export const moving = (g: Game): number => (g.climate.mark === 'breaks' ? B.MOVING_FOOD : 1);
/** Is this the winter's first cold spell, or its second? */
const firstSpell = (g: Game, day: number) => day <= winterBlocks(g.s.seed, g.sky)[0].start + 3;

/** The evening before: the sign you get, asleep or awake, as the sun goes. Words only, never a day or a number. */
function dusk(g: Game) {
  const { mark } = g.climate;
  if (mark === 'eve') g.log(firstSpell(g, g.day) ? 'The wind has died and the sky has gone hard and pale. The trees are starting to crack in the cold.'
    : 'Not a breath of wind this evening, and a sky the colour of old ice. Out in the timber a trunk splits with a crack like a rifle.', 'warn');
  // The ring both skies draw before the thaw (weather-look.ts): round the moon if there is one, else you saw it round the sun.
  if (mark === 'warming') g.log(`The air has gone soft, and ${moonlight(g.s.seed, g.day, sunTimes(g.day).set + 1) > 0.15 ? 'there is a ring round the moon' : 'the sun went down with a ring round it'}. Something is changing.`, 'warn');
}

/** Called every game minute: the sign at dusk, and what you notice when you're awake for it. */
export function minute(g: Game, sleeping: boolean) {
  const s = g.s, m = s.minute % 1440, seen = s.survivor.warned;
  if (g.climate.mark && m === Math.round(sunTimes(g.day).set * 60)) dusk(g);
  if (m === NOON && seen.moon) seen.moon = false; // a new night, and you'll see it afresh
  if (sleeping) return;
  if (!seen.moon && byMoonlight(g)) {
    seen.moon = true;
    g.log(MOON_LINES[hash2(s.seed ^ 0x300e, g.day) % MOON_LINES.length], 'good');
  }
  if (m === NOON && g.day >= B.SUN_DOOR_DAY && !seen.sundoor && g.climate.weather === 'clear' && atHome(g)) {
    seen.sundoor = true;
    g.morale(B.SUN_DOOR_MORALE);
    g.log('The noon sun has climbed clear of the trees and lies across your doorway. You stand in it with your eyes shut. It has been weeks.', 'good');
  }
}

/** At the turn of a day: what the night has brought. */
export function newDay(g: Game, day: number) {
  if (day === MIDWINTER) {
    g.morale(B.MIDWINTER_MORALE);
    g.log('Midwinter. The sun will barely clear the trees today before it is gone again. From here on the light comes back, too slowly to notice yet.', 'good');
    g.s.journal.push({ day, text: 'Midwinter, the shortest day. From here on the light comes back.' });
  }
  const { mark } = g.climate, first = firstSpell(g, day), begins = winterBlocks(g.s.seed, g.sky).some((b) => b.start === day);
  if (mark === 'cold' && begins) g.log(first ? 'A hard cold came down in the night, worse than anything yet. The snow squeaks underfoot, your eyelashes freeze together, and the fire eats wood as fast as you bring it.'
    : 'The deep cold is back. The smoke goes straight up and stands there, and your breath crackles as it leaves you. Keep wood by the fire and your hands in your coat.', 'warn');
  if (mark === 'thaw' && begins) g.log('A warm wind came up in the night, and water is running off every branch. Fresh meat and fish won\'t keep in this, and slush is spreading on the lake.', 'warn');
  if (mark === 'set') g.log('The cold came back in the night, and the wet snow has frozen into a crust that carries your weight. You can walk anywhere. So can the wolves.', 'good');
  if (day === crustDays(g.s.seed, g.sky).to) g.log('Fresh snow has buried the crust. It is heavy going again off your own paths.');
  if (mark === 'breaks') g.log(first ? 'The cold has broken. Cloud came over in the night and the air has lost its teeth. Everything that lay low will be on the move today, for the snares and for a hunt.'
    : 'The cold has let go at last, under a low grey sky. There are fresh tracks everywhere this morning: whatever sat it out is hungry.', 'good');
}

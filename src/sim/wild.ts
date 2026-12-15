import type { Game } from './game';
import { Tile } from './world';
import { snowCover, sunTimes } from './climate';
import { hash2, hashString } from './rng';
import * as B from './balance';
import { wildEventOn, personalRoll, mix, type WildKind } from './wild-days';

/**
 * #117 wild challenges: bad luck can end a run. Two kinds of it:
 * - shared events (wild-days.ts): the same long storm, cold snap, bold bear, lean spell and wolf night for
 *   everyone in the challenge on the same in-game day;
 * - personal misfortunes nobody could help: appendicitis, a widowmaker, a septic wound, a bad fall.
 * Everything here is a pure hash of the seed (and the drop point for personal luck): it never touches the
 * game's dice or the shared-luck counters, and every function returns at once unless the run is wild, so a
 * standard run plays exactly as it did. Nothing on screen gives a number: each reads through the world first.
 */

/** Share of the usual luck with fish, nets, tip-ups, snares and hunts today: 1, or less in a lean spell. */
export function lean(g: Game): number {
  if (!g.wild) return 1;
  return wildEventOn(g.s.seed, g.day)?.kind === 'lean' ? B.WILD_LEAN : 1;
}

/** Tonight's bold visitor (its night is the 2 AM of the event's day), if any. */
export function predatorTonight(g: Game): 'bear' | 'wolves' | null {
  if (!g.wild) return null;
  const k = wildEventOn(g.s.seed, g.day)?.kind;
  return k === 'bear' || k === 'wolves' ? k : null;
}
/** The night's shared dice: everyone faces the same roll, and their own camp decides what it means. */
export function predatorDice(seed: number, day: number): number {
  return mix(hash2(hash2(seed, hashString('predator')), day));
}
export function predatorRoll(g: Game): number { return predatorDice(g.s.seed, g.day); }

/** What you notice the day before a shared event: the sky, the woods, the animals. Never a number or a day. */
const EVE: Partial<Record<WildKind, { dawn?: string; dusk: string }>> = {
  storm: { dusk: 'The wind is rising out of the northwest, and the sky behind the trees has gone the colour of slate. Something big is coming.' },
  snap: { dusk: 'The wind has died and the sky has gone hard and pale. The trees are starting to crack in the cold.' },
  lean: { dusk: 'The woods are strangely quiet this evening: no birdsong, no fresh sign on the trails, nothing moving in the shallows.' },
  bear: { dawn: 'Fresh bear tracks by the water, and scat on the trail near camp. A big one, and it isn\'t shy.', dusk: 'The jays have gone quiet. Something heavy moves in the brush past the edge of the firelight.' },
  wolves: { dawn: 'Wolf tracks circle the camp in the snow, a whole pack of them, close in.', dusk: 'A howl goes up across the lake, then another, closer than before.' },
};

/** Called every game minute: the cues before a shared event, and a misfortune that has run its course. */
export function minute(g: Game) {
  if (!g.wild || g.s.exit) return;
  const s = g.s, m = s.minute % 1440, day = g.day;
  const mf = s.misfortune;
  if (mf && s.minute >= mf.at) {
    s.misfortune = null;
    if (mf.kind === 'appendix') {
      g.log('The ache in your side turns into a knife. You can barely stand.', 'bad');
      g.leave('medical', 'Medical pull: appendicitis. The ache in your side turned sharp, and the medics flew you out. Nothing you did could have stopped it.');
    } else {
      g.log('The red streak from the wound has climbed past your wrist, and you are shaking with fever.', 'bad');
      g.leave('medical', 'Medical pull: the wound went septic. Fever, chills and a spreading red streak; the medics flew you out before it got worse.');
    }
    return;
  }
  const tomorrow = wildEventOn(s.seed, day + 1);
  if (!tomorrow || tomorrow.start !== day + 1) return;
  const eve = EVE[tomorrow.kind];
  if (!eve) return;
  if (eve.dawn && m === 7 * 60) g.log(eve.dawn, 'warn');
  if (m === Math.round(sunTimes(day).set * 60)) g.log(eve.dusk, 'warn');
}

/** At the start of each day: a personal misfortune may begin (never in the first days, one at a time). */
export function newDay(g: Game, day: number) {
  if (!g.wild || g.s.exit || day < B.WILD_FROM_DAY || g.s.misfortune) return;
  const s = g.s, roll = (k: string) => personalRoll(s.seed, s.slot, k, day);
  if (roll('appendix') < B.WILD_APPENDIX) {
    s.misfortune = { kind: 'appendix', at: s.minute + 12 * 60 + Math.floor(roll('appendix-at') * 12 * 60) };
    g.log('Something low in your right side aches and won\'t ease. You keep a hand pressed to it.', 'warn');
    return;
  }
  const wound = s.survivor.cut >= 0 || (s.burnMin ?? 0) > 0;
  if (wound && roll('sepsis') < B.WILD_SEPSIS) {
    s.misfortune = { kind: 'sepsis', at: s.minute + 6 * 60 + Math.floor(roll('sepsis-at') * 6 * 60) };
    g.log('The wound has gone hot and angry red, and chills keep running through you.', 'warn');
  }
}

/** After a tree comes down: on a bad day, a dead limb comes down with it. */
export function felled(g: Game) {
  if (!g.wild || g.s.exit || g.day < B.WILD_FROM_DAY) return;
  if (personalRoll(g.s.seed, g.s.slot, 'widowmaker', g.day) >= B.WILD_WIDOWMAKER) return;
  g.log('A crack overhead: a dead limb has torn loose from the next tree and is sliding down through the branches.', 'bad');
  g.leave('evac', 'Emergency evacuation: a dead limb came down on your shoulder while you were felling. You hit the SOS button.');
}

/** On a new tile: on a bad day, the first step on rock or deep snow goes wrong. */
export function stepped(g: Game, t: Tile) {
  if (!g.wild || g.s.exit || g.day < B.WILD_FROM_DAY) return;
  if (!(t === Tile.Rock || (t !== Tile.Bog && snowCover(g.season) > 0.5))) return;
  if (personalRoll(g.s.seed, g.s.slot, 'fall', g.day) >= B.WILD_BROKEN_LEG) return;
  g.log('Your foot goes out from under you, and there is a sickening crack as you land.', 'bad');
  g.leave('evac', 'Emergency evacuation: you fell hard and something in your leg snapped. You hit the SOS button.');
}

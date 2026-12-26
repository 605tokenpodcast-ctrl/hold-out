/** The issued camera (gameplay #6): wildlife and northern-lights moments you can photograph for morale and the end recap. */
import type { Game } from './game';
import * as B from './balance';
import { darkness } from './climate';
import { Tile } from './world';
import type { Action } from './state';

export interface Sighting { kind: SightKind; until: number }
/** `season`: the season day when a #117 hard winter ran it ahead of `day` (absent otherwise). */
export interface Photo { day: number; minute: number; kind: SightKind; caption: string; season?: number }

export type SightKind = 'moose' | 'loon' | 'eagle' | 'fox' | 'otter' | 'hare' | 'owl' | 'aurora';

/** What you see, and how it's described when it appears and in the photo caption. */
export const SIGHTS: Record<SightKind, { appear: string; caption: string }> = {
  moose: { appear: 'A cow moose steps out of the alders and stands there, steaming.', caption: 'A moose at the edge of the alders' },
  loon: { appear: 'A loon surfaces close to shore and calls across the lake.', caption: 'A loon on the lake' },
  eagle: { appear: 'A bald eagle drops from a dead pine and skims the water.', caption: 'A bald eagle over the water' },
  fox: { appear: 'A red fox trots past, stops, and looks right at you.', caption: 'A red fox, stopped mid-trot' },
  otter: { appear: 'A river otter pops up on the shore ice, chewing something.', caption: 'An otter on the shore' },
  hare: { appear: 'A snowshoe hare, already gone white, freezes under a spruce.', caption: 'A snowshoe hare in its winter coat' },
  owl: { appear: 'A great grey owl drifts onto a branch above you without a sound.', caption: 'A great grey owl at dusk' },
  aurora: { appear: 'The sky is moving. Green curtains of northern lights ripple over the trees.', caption: 'Northern lights over the lake' },
};

/** Roughly once an hour while awake, something may show itself (seeded luck, same for everyone at that spot). */
export function sightings(g: Game) {
  const s = g.s;
  if (s.sighting && s.minute < s.sighting.until) return;
  const h = g.hour, day = g.day;
  if (darkness(day, h) > 0.6) return;
  const roll = g.shared('sight', g.chunkOf(g.tx, g.ty));
  if (roll() >= B.SIGHT_CHANCE) return;
  const t = g.tileAt(g.tx, g.ty);
  const water = g.waterNear() !== null;
  const dusk = darkness(day, h) > 0.15;
  const pool: SightKind[] = [];
  const sday = g.season; // #117: a hard winter sends the loons off early
  if (water) pool.push(...(sday <= 20 ? ['loon', 'loon'] as SightKind[] : []), 'eagle', sday >= 18 ? 'otter' : 'eagle');
  if (t === Tile.Forest || t === Tile.Bog || t === Tile.Meadow) pool.push('moose', 'fox', ...(sday >= 20 ? ['hare'] as SightKind[] : []), ...(dusk ? ['owl', 'owl'] as SightKind[] : []));
  if (!pool.length) pool.push('fox', 'eagle');
  const kind = pool[Math.floor(roll() * pool.length)];
  spot(g, kind, 25 + Math.floor(roll() * 20));
}

/** Clear nights after the first week can bring the northern lights (checked at 10 PM). */
export function aurora(g: Game): boolean {
  if (g.day < B.AURORA_FROM || g.climate.weather !== 'clear') return false;
  const roll = g.shared('aurora', 0);
  if (roll() >= B.AURORA_CHANCE * (g.climate.mark === 'cold' ? B.COLD_AURORA : 1)) return false;
  spot(g, 'aurora', 150);
  g.morale(B.AURORA_MORALE);
  return true;
}

function spot(g: Game, kind: SightKind, minutes: number) {
  g.s.sighting = { kind, until: g.s.minute + minutes };
  g.log(SIGHTS[kind].appear + (g.s.film! > 0 ? ' Your camera is in your pocket.' : ''), 'good');
}

export function cameraActions(g: Game): Action[] {
  const s = g.s, sg = s.sighting;
  if (!sg || s.minute >= sg.until) return [];
  const film = s.film ?? 0;
  const label = `Photograph the ${sg.kind === 'aurora' ? 'northern lights' : sg.kind} (${film} shot${film === 1 ? '' : 's'} left)`;
  return [g.act('photo', label, sg.kind === 'aurora' ? 15 : 5, 1, () => {
    const photos = (s.photos ??= []);
    const fresh = !photos.some((p) => p.kind === sg.kind);
    s.film = film - 1;
    photos.push({ day: g.day, minute: s.minute, kind: sg.kind, caption: SIGHTS[sg.kind].caption, ...(g.season !== g.day ? { season: g.season } : {}) });
    s.sighting = null;
    const today = s.dayFlags.used.includes('photo');
    if (!today) s.dayFlags.used.push('photo');
    g.morale(fresh ? B.PHOTO_NEW_MORALE : today ? 0 : B.PHOTO_MORALE);
    g.log(fresh ? `Got it. Something to show them at home. (${photos.length} photo${photos.length === 1 ? '' : 's'})` : 'Another one for the album.', 'good');
    g.event(`photographed ${sg.kind === 'aurora' ? 'the northern lights' : 'a ' + sg.kind}`);
  }, film <= 0 ? 'The memory card is full' : undefined)];
}

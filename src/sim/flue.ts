/**
 * A cabin's chimney (#298). Smoke leaves tar in it: green spruce lays it on thick, green birch far less, dry wood hardly
 * any. It shows long before it's dangerous: the draw goes lazy, then soot falls, then the place reeks of tar. Leave it
 * even then, stoke the hearth fierce in a gale, and the chimney begins to roar; leave that, and it takes fire. That never
 * ends a run by itself. It fills the cabin with smoke, scorches the roof and shakes the chinking out, and the only quick
 * way to stop it is to drown your own hearth in the middle of the storm.
 */
import type { Game } from './game';
import type { Action, Structure } from './state';
import * as B from './balance';
import { greenOf } from './wood';
import { snowCover } from './climate';

const hearth = (g: Game, c: Structure) => g.s.structures.find((f) => f.type === 'campfire' && f.built && f.fuel > 0 && g.coverFor(f) === c);
const stage = (tar: number) => B.TAR_STAGES.filter((n) => tar >= n).length;
/** How badly it draws, 0..1. */
export const choked = (c: Structure) => Math.min(1, (c.tar ?? 0) / 100);

/** A minute of this fire's smoke up this chimney. */
export function smoked(c: Structure, f: Structure) {
  const [s, b] = greenOf(f);
  c.tar = Math.min(100, (c.tar ?? 0) + s * B.TAR.spruce + b * B.TAR.birch + (1 - s - b) * B.TAR.dry);
}

const SIGNS = [
  'The smoke is slow to find the chimney today. It hangs in the mouth of the hearth and thinks about it.',
  'Flakes of black soot come drifting down the chimney and hiss on the coals.',
  'The whole cabin reeks of tar. Up inside the chimney something black and shiny has crusted on the stones.',
];

/** Every game minute for a cabin whose chimney has been used. */
export function minute(g: Game, c: Structure, home: Structure | null, sleeping: boolean) {
  const inside = home === c, f = hearth(g, c), w = g.climate.weather, tar = c.tar ?? 0;
  if (c.flue !== undefined) return burning(g, c, inside, sleeping);
  if (inside && !sleeping && f) {
    const n = stage(tar);
    if (n > (c.sooty ?? 0)) { c.sooty = n; g.log(SIGNS[n - 1], 'warn'); }
    // From the second stage it now and then blows back into the room.
    if (n >= 2 && g.s.minute % 60 === 0 && !g.s.dayFlags.used.includes('smoke') && g.rng.chance(B.TAR_SMOKE)) {
      g.s.dayFlags.used.push('smoke'); g.morale(B.SMOKE_MORALE); c.stale = Math.min(1, (c.stale ?? 0) + 0.4);
      g.log('The chimney coughs, and a roll of smoke comes back out of the hearth into the room.', 'warn');
    }
  }
  const gale = w === 'wind' || w === 'blizzard', fierce = !!f && (f.fierce ?? 0) > g.s.minute;
  if (c.rumble !== undefined) {
    if (!f || !fierce) { delete c.rumble; if (inside && !sleeping) g.log('The roar in the chimney sinks to a mutter, and stops.', 'good'); return; }
    if (g.s.minute < c.rumble) return;
    delete c.rumble; c.flue = g.s.minute; f.fierce = g.s.minute;
    if (sleeping && inside) g.fireWake = true;
    if (inside) g.log('The tar in the chimney takes fire. It goes up with a howl like an engine, sparks pour down on the hearth, and the roof poles round it begin to smoke.', 'bad');
    g.event('the chimney caught fire'); g.setback(); g.onStructures?.();
    return;
  }
  // It has to be fierce, and have been so for a little while; and you have to be there to hear it start.
  if (!gale || !fierce || !inside || tar < B.TAR_STAGES[2] || f!.fierce! - g.s.minute > B.FIERCE_MIN - 8) return;
  c.rumble = Math.max(g.s.minute + B.RUMBLE_MIN, (g.s.busyTill ?? 0) + B.RUMBLE_FREE);
  f!.fierce = c.rumble + 1; // it draws on itself now, till somebody shuts it down
  if (sleeping) g.roarWake = true; else g.log('A low roar starts up in the chimney, like a train a long way off. You can feel it in the hearthstones.', 'bad');
}

function burning(g: Game, c: Structure, inside: boolean, sleeping: boolean) {
  const v = g.s.survivor;
  c.wear = Math.max(c.wear ?? 0, Math.min(B.FLUE_WEAR_MOST, (c.wear ?? 0) + B.FLUE_WEAR));
  c.stale = Math.min(1, (c.stale ?? 0) + 0.08);
  if (inside && !sleeping && v.morale > B.STALE_FLOOR) v.morale = Math.max(B.STALE_FLOOR, v.morale - B.FLUE_MORALE);
  if (g.s.minute - c.flue! < B.FLUE_BURNS) return;
  out(c); delete c.tar; delete c.sooty;
  g.log(`${inside ? 'The howling drops, and stops' : 'The chimney of your cabin has burned itself out'}. Half the chinking has shaken loose, the roof is black, and there is not a scrap of tar left in the chimney.`, 'bad');
  g.onStructures?.();
}
function out(c: Structure) { delete c.flue; delete c.rumble; c.scorched = true; }

/** What there is to do about it, from inside the cabin. */
export function actions(g: Game, c: Structure): Action[] {
  const out_: Action[] = [], f = hearth(g, c), tar = c.tar ?? 0;
  if (c.flue !== undefined) {
    const snow = snowCover(g.season) > 0.2;
    return [g.act('choke', snow ? 'Shovel snow into the hearth' : 'Smother the hearth with wet earth', B.FLUE_CHOKE_MIN, 3, () => {
      for (const o of g.s.structures) if (o.type === 'campfire' && g.coverFor(o) === c) { o.fuel = 0; o.coals = 0; delete o.wetSpruce; delete o.wetBirch; }
      if (c.flue === undefined) { g.log('It had burned itself out by the time you got to it, and now the hearth is drowned as well.', 'warn'); return; }
      out(c); c.tar = 20; delete c.sooty; g.wet(5);
      g.log('Steam and ash blow back in your face, the hearth dies black, and with nothing under it the chimney chokes and goes quiet. Now there is only the wind, and no fire.', 'warn');
      g.onStructures?.();
    })];
  }
  if (f && ((c.sooty ?? 0) >= 3 || c.rumble !== undefined) && (f.fierce ?? 0) > g.s.minute) out_.push(g.act('damp', 'Damp the fire down with ash', B.DAMP_MIN, 1.5, () => {
    f.fuel = Math.min(f.fuel, B.DAMPED_FUEL); f.fierce = g.s.minute;
    g.log('You rake the logs apart and bank ash over them. The flames lie down.');
  }));
  if (tar >= B.TAR_SWEEP_FROM) {
    const hot = !!f || g.firesOf(c).some((o) => (o.coals ?? 0) > 0);
    out_.push(g.act('sweep', 'Sweep the chimney with a bough on a pole (2 boughs, 1 stick)', B.SWEEP_MIN, 2, () => {
      if (!c.built) return;
      g.spend({ bough: 2, stick: 1 });
      const left = hot ? (c.tar ?? 0) * B.SWEEP_HOT : 0;
      if (left > 1) c.tar = left; else delete c.tar;
      c.sooty = Math.min(c.sooty ?? 0, stage(left)); g.wet(2);
      if (hot) { c.stale = Math.min(1, (c.stale ?? 0) + 0.2); g.log('You work the bough up and down with the smoke in your eyes and hot soot down your neck. You get the worst of it.'); }
      else g.log('You drag the bough up and down the cold chimney till it stops raining black. A heap of soot and tar goes out through the door.', 'good');
    }, g.count('bough') < 2 || g.count('stick') < 1 ? 'Needs 2 spruce boughs and 1 stick' : undefined));
  }
  return out_;
}
/** The cabin came down, or was built up again. */
export function forget(c: Structure) { for (const k of ['tar', 'sooty', 'rumble', 'flue', 'scorched'] as const) delete c[k]; }

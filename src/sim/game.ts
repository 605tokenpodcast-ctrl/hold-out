import { Rng, clamp, hash2, hashString } from './rng';
import {
  airTemp, crustOn, dayClimate, dayOf, hourOf, iceState, phaseOf, sunTimes, windChill, snowCover, darkness, seasonLead, type Sky,
} from './climate';
import { World, WorldObject, Tile, isWater, exposureOf, dampOf } from './world';
import { revealChunks } from './sight';
import { longNightDrain, longNightLine } from './nights';
import { RESOURCES, SHELTER_TYPES, HEARTHS, recipe, num } from './data';

import {
  SAVE_VERSION, START_MINUTE, STOMACH_MAX, KCAL_PER_LB, FOG_CHUNK, fillDefaults, migrateSave, newGame, hashSeed, worldFor,
} from './state';
import type { ExitKind, Exit, Survivor, Structure, LogEntry, Stats, GameState, Action, Activity, Input } from './state';

import * as B from './balance';
import * as FIRE from './fire';
import * as WILDLIFE from './wildlife';
import * as MEDICAL from './medical';
import * as ALONE from './alone';
import * as CAMP from './camp';
import * as CABIN from './cabin';
import * as FOOD from './food';
import * as CAMERA from './camera';
import * as WILD from './wild';
import * as WINTER from './winter';
import * as COUNTRY from './country';
import * as HUNTING from './hunting';
import * as QZ from './quinzhee';
import * as CARVE from './carving';
import * as YARD from './yard';
import * as TRAPLINE from './trapline';
import * as SLED from './toboggan';
import * as DEEP from './deep-winter';
import * as MIND from './mind';
import * as WOOD from './wood';
import * as TINDER from './tinder';
import * as FLUE from './flue';
import * as ARROWS from './arrows';
import * as CARCASS from './carcass';
import * as HIDES from './hides';
import * as LOAD from './load';
import * as WEAR from './wear';
import * as FROZEN from './frozen';

/** A stream of random numbers in [0,1). */
export type Roll = () => number;
/** A rule module's parameters after the Game. */
type Rest<F> = F extends (g: Game, ...a: infer R) => unknown ? R : never;

/**
 * How far (dx, dy) reaches, or Infinity if that's more than `reach`. Asked for everything in camp several times a game
 * minute, and Math.hypot is slow: nearly all of it is too far along one axis alone.
 */
function within(dx: number, dy: number, reach: number): number {
  if (dx > reach || dx < -reach || dy > reach || dy < -reach) return Infinity;
  const d = Math.hypot(dx, dy);
  return d <= reach ? d : Infinity;
}
const burning = (st: Structure) => st.type === 'campfire' && st.built && st.fuel > 0;

export { SAVE_VERSION, START_MINUTE, STOMACH_MAX, FOG_CHUNK, migrateSave, newGame, hashSeed, worldFor };
export type { ExitKind, Exit, Survivor, Structure, LogEntry, Stats, GameState, Action, Activity };


export class Game {
  s: GameState;
  world: World;
  rng: Rng;
  /** World objects by tile index. */
  objIndex = new Map<number, WorldObject[]>();
  /** Listeners for UI (log entries and state changes). */
  onLog: ((e: LogEntry) => void) | null = null;
  onExit: ((e: Exit) => void) | null = null;
  onDay: ((day: number) => void) | null = null;
  onStructures: (() => void) | null = null;
  onObjects: ((id: number) => void) | null = null;
  /** Notable moments worth telling the other players about. */
  onPublic: ((text: string) => void) | null = null;
  /** Called after every input from outside the sim, once its effects are done (the UI redraws then). */
  onChange: (() => void) | null = null;
  /** Time can't pass beyond this minute (before a challenge starts, or after its deadline). */
  maxMinute: number | null = null;
  /** A meal is under way (its 10 minutes are passing): the low-energy warning waits for it (#25). */
  eating = false;

  constructor(state: GameState) {
    this.s = state;
    fillDefaults(state);
    this.world = worldFor(state.seed, state.worldGen ?? 1);
    this.explore();
    this.rng = new Rng(state.rng);
    for (const o of this.world.objects) {
      const k = this.idx(o.x, o.y);
      const list = this.objIndex.get(k);
      if (list) list.push(o); else this.objIndex.set(k, [o]);
    }
    if (state.log.length === 0) this.intro();
  }

  // ---------- Queries ----------

  get day(): number { return dayOf(this.s.minute); }
  get hour(): number { return hourOf(this.s.minute); }
  get climate() { return dayClimate(this.s.seed, this.day, this.sky); }
  get air(): number { return airTemp(this.s.seed, this.s.minute, this.sky); }
  /** #117: a wild challenge, where bad luck can end a run. Only the challenge row decides it. */
  get wild(): boolean { return this.s.mode === 'wild'; }
  /** #117 twist: a hard winter runs the season a week early. */
  get hard(): boolean { return this.s.twist === 'hard'; }
  /** The kind of season this run has, for the climate and anything that draws the weather. */
  get sky(): Sky { return this.wild ? (this.hard ? 'wh' : 'w') : this.hard ? 'h' : ''; }
  /**
   * The season day: the run's day plus how far a hard winter runs ahead (#117 twist). Ice, snow, the
   * cold and the animals' winter go by it; daylight, check-ins and the run's own day count don't.
   */
  get season(): number { return this.day + seasonLead(this.sky); }
  /** The season day of any run day. */
  seasonOf(day: number): number { return day + seasonLead(this.sky); }
  /** #117 twist: in a lean year game is scarce (hunts, snares, the beaver, the moose call); fish don't change. */
  get gameLuck(): number { return this.s.twist === 'lean' ? B.LEAN_YEAR : 1; }
  has(kitId: string): boolean { return this.s.kit.includes(kitId); }
  /** Tile index on this run's map (its width depends on the world generation, #41). */
  idx(x: number, y: number): number { return y * this.world.w + x; }
  inBounds(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.world.w && y < this.world.h; }
  /** The tile an index stands for. */
  tileXY(h: number): { x: number; y: number } { return { x: h % this.world.w, y: Math.floor(h / this.world.w) }; }
  count(res: string): number { return Math.floor(this.s.inv[res] ?? 0); }
  tileAt(x: number, y: number): Tile {
    if (!this.inBounds(x, y)) return Tile.Rock;
    return this.world.tiles[this.idx(x, y)] as Tile;
  }
  get tx(): number { return Math.floor(this.s.x); }
  get ty(): number { return Math.floor(this.s.y); }

  amountOf(o: WorldObject): number {
    return this.s.objAmount[o.id] ?? o.amount;
  }
  objectsNear(radius = 1.6): WorldObject[] {
    const out: WorldObject[] = [];
    const r = Math.ceil(radius);
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const list = this.objIndex.get(this.idx(this.tx + dx, this.ty + dy));
        if (!list || !this.inBounds(this.tx + dx, this.ty + dy)) continue;
        for (const o of list) {
          if (this.amountOf(o) <= 0) continue;
          if (Math.hypot(o.x + 0.5 - this.s.x, o.y + 0.5 - this.s.y) <= radius) out.push(o);
        }
      }
    out.sort((a, b) => Math.hypot(a.x + 0.5 - this.s.x, a.y + 0.5 - this.s.y) - Math.hypot(b.x + 0.5 - this.s.x, b.y + 0.5 - this.s.y));
    return out;
  }
  structuresNear(radius = 1.6): Structure[] {
    return this.s.structures
      .filter((st) => within(st.x + 0.5 - this.s.x, st.y + 0.5 - this.s.y, radius) <= radius)
      .sort((a, b) => Math.hypot(a.x + 0.5 - this.s.x, a.y + 0.5 - this.s.y) - Math.hypot(b.x + 0.5 - this.s.x, b.y + 0.5 - this.s.y));
  }
  /** Where a net goes from here: deep water if it's within reach. */
  netSpot(): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = this.tx + dx, y = this.ty + dy;
        if (!this.inBounds(x, y) || !isWater(this.tileAt(x, y))) continue;
        if (!best || this.tileAt(x, y) === Tile.Deep) best = { x, y };
      }
    return best;
  }
  waterNear(): { x: number; y: number } | null {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = this.tx + dx, y = this.ty + dy;
        if (this.inBounds(x, y) && isWater(this.tileAt(x, y))) return { x, y };
      }
    return null;
  }
  /** A lake tile (not the creek) next to you, or null. */
  lakeNear(): { x: number; y: number } | null {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = this.tx + dx, y = this.ty + dy;
        if (this.inBounds(x, y) && isWater(this.tileAt(x, y)) && this.tileAt(x, y) !== Tile.Creek) return { x, y };
      }
    return null;
  }
  lakeFrozen(): boolean { return iceState(this.season) !== 'open'; }
  /** The creek runs fast: till the deep freeze there's only a skin of ice on it, and water to be had at any bank. */
  creekNear(): boolean {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) if (this.tileAt(this.tx + dx, this.ty + dy) === Tile.Creek) return true;
    return false;
  }
  /** The nearest ice hole within reach that has no tip-up on it. */
  freeIceHole(): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null, bd = 1.6;
    for (const h of this.s.iceHoles) {
      if (!this.holeOpen(h)) continue;
      const { x, y } = this.tileXY(h);
      const d = Math.hypot(x + 0.5 - this.s.x, y + 0.5 - this.s.y);
      if (d <= bd && !this.s.structures.some((s) => s.type === 'tipup' && s.x === x && s.y === y)) { bd = d; best = { x, y }; }
    }
    return best;
  }

  /** Ice holes within reach, open or not. */
  holesInReach(): number[] {
    return this.s.iceHoles.filter((h) => { const t = this.tileXY(h); return Math.hypot(t.x + 0.5 - this.s.x, t.y + 0.5 - this.s.y) <= 1.6; });
  }
  /**
   * Is this hole open water? Once the lake is frozen solid, a hole nobody fishes, drinks from or
   * keeps a tip-up on skins over in a day (review #4).
   */
  holeOpen(h: number, at = this.s.minute): boolean {
    if (iceState(this.seasonOf(dayOf(at))) !== 'solid') return true;
    if (this.s.structures.some((s) => s.type === 'tipup' && this.idx(s.x, s.y) === h)) return true;
    const used = this.s.iceUsed?.[h];
    return used === undefined || at - used < B.ICE_SKIN_MIN;
  }
  iceHoleNear(): boolean {
    return this.holesInReach().some((h) => this.holeOpen(h));
  }
  /** A frozen-over hole within reach, or null. */
  skinnedHoleNear(): number | null {
    return this.holesInReach().find((h) => !this.holeOpen(h)) ?? null;
  }
  /** Fishing or drinking at a hole keeps it open: the holes that were open when you started, `took` minutes ago. */
  useHoles(took: number) {
    const used = (this.s.iceUsed ??= {});
    for (const h of this.holesInReach()) if (this.holeOpen(h, this.s.minute - took)) used[h] = this.s.minute;
  }
  private openHole(h: number) {
    if (!this.s.iceHoles.includes(h)) this.s.iceHoles.push(h);
    (this.s.iceUsed ??= {})[h] = this.s.minute;
    this.onStructures?.();
  }
  onIce(): boolean {
    const t = this.tileAt(this.tx, this.ty);
    return (t === Tile.Deep || t === Tile.Water) && this.lakeFrozen();
  }

  canWalk(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const t = this.tileAt(x, y);
    if (t === Tile.Deep || t === Tile.Water) return this.lakeFrozen();
    return true;
  }

  /** A deep-winter thaw, and warm enough now that everything drips. */
  thawing(): boolean { return this.climate.mark === 'thaw' && this.air > B.THAW_DRIPS; }
  /** The crust a thaw leaves carries you today: till the next snowfall you walk anywhere. */
  crust(): boolean { return crustOn(this.s.seed, this.day, this.sky); }

  /** Walking speed in tiles per real second. */
  walkSpeed(): number {
    let sp = 3.2;
    const t = this.tileAt(this.tx, this.ty);
    if (t === Tile.Bog || t === Tile.Creek) sp *= 0.6;
    if (t === Tile.Rock) sp *= 0.8;
    const snow = snowCover(this.season);
    if (WINTER.deepAt(this, this.tx, this.ty)) sp *= HIDES.shod(this) ? B.DEEP_SHOES : B.DEEP_WADE;
    else if (snow > 0.3 && !HIDES.shod(this) && !WINTER.packed(this, this.tx, this.ty) && !this.crust()) sp *= 1 - (snow - 0.3) * 0.6; // #104: a packed path is easy going, and so is a crust
    if (this.s.survivor.sprainMin > 0) sp *= 0.55;
    if (this.s.survivor.fatigue > 85) sp *= 0.75;
    if (this.s.survivor.core < 95) sp *= 0.8;
    sp /= 1 + (this.hungerSlow() - 1) * 0.5;
    sp *= LOAD.pace(this); // #293
    return sp;
  }

  /** The shelter you're in: the warmest kind in reach, and the nearest of those. */
  shelterHere(): Structure | null {
    let best: Structure | null = null, warmth = 0, near = 0;
    for (const st of this.s.structures) {
      if (!st.built || !SHELTER_TYPES.includes(st.type)) continue;
      const d = within(st.x + 0.5 - this.s.x, st.y + 0.5 - this.s.y, 2.3);
      if (d === Infinity) continue;
      const w = recipe(st.type).warmth ?? 0;
      if (best && (w < warmth || (w === warmth && d >= near))) continue;
      best = st; warmth = w; near = d;
    }
    return best;
  }
  /** A fire burning in or under this shelter. */
  fireInside(shelter: Structure): Structure | null {
    return this.s.structures.find((st) => st.type === 'campfire' && st.built && st.fuel > 0 && this.coverFor(st)?.id === shelter.id) ?? null;
  }
  /** Rain, snow, wind or a blizzard today. */
  stormy(): boolean { return B.STORMY.includes(this.climate.weather); }
  /** How long chores take here: quicker in your shelter, slower out in bad weather. */
  craftPace(): number { return this.shelterHere() ? B.INDOOR_CRAFT : this.stormy() ? B.STORM_CRAFT : 1; }
  /** The nearest fire burning in reach, or else the one of the shelter you're in. */
  fireNear(radius: number): Structure | null {
    let best: Structure | null = null, near = Infinity;
    for (const st of this.s.structures) {
      if (!burning(st)) continue;
      const d = within(st.x + 0.5 - this.s.x, st.y + 0.5 - this.s.y, radius);
      if (d < near) { best = st; near = d; }
    }
    return best ?? this.firesInHere().find(burning) ?? null;
  }
  /** The A-frame or cabin a fire built here goes inside: the one over this spot, or the one you're in. */
  hearthHere(): Structure | null {
    const c = this.coverAt(this.tx, this.ty);
    if (c && HEARTHS.includes(c.type)) return c;
    const sh = this.shelterHere();
    return sh && HEARTHS.includes(sh.type) ? sh : null;
  }
  /** A shelter's fire(s), lit or not: in an A-frame or cabin, or by any other shelter (a quinzhee's is just outside its door). */
  firesOf(sh: Structure): Structure[] {
    return this.s.structures.filter((f) => f.type === 'campfire'
      && (QZ.isQuinzhee(sh) ? Math.hypot(f.x - sh.x, f.y - sh.y) <= 1.5 : this.coverFor(f)?.id === sh.id));
  }
  /** The fire of the shelter you're in: in reach anywhere inside it, wherever in it you stand (owner, Dec 16). */
  firesInHere(): Structure[] {
    const sh = this.shelterHere();
    return sh ? this.firesOf(sh) : [];
  }

  /** The temperature your body feels, in °F. */
  feelsLike(sleeping = false): { temp: number; parts: string[] } {
    const c = this.climate;
    let t = this.air;
    const parts: string[] = [];
    const shelter = this.shelterHere();
    if (shelter) {
      const w = this.shelterWarmth(shelter);
      t += w;
      parts.push(`${recipe(shelter.type).name} +${w}`);
      // #42: on an open site some of the wind gets in. A cabin's chinked walls keep most of it out (#113: not all).
      // #13: a quinzhee's snow walls let no wind in, and they are already all snow.
      const qz = QZ.isQuinzhee(shelter);
      const draft = qz ? 0 : Math.round(windChill(c.weather) * B.SITE_WIND * (shelter.type === 'cabin' ? B.SITE_WIND_CABIN * this.openness(shelter.x, shelter.y) : this.exposureAt(shelter.x, shelter.y)) * (shelter.curtain ? B.CURTAIN_DRAFT : 1));
      if (draft) { t += draft; parts.push(`draft ${draft}`); }
      if (shelter.curtain) { t += B.CURTAIN_WARMTH; parts.push(`hide curtain +${B.CURTAIN_WARMTH}`); } // #296
      if (!qz && this.has('shovel') && snowCover(this.season) > 0.4) { t += 5; parts.push('snow banking +5'); }
      // #72: a lamp warms a small shelter a few degrees.
      const lw = COUNTRY.lampWarmth(this);
      if (lw) { t += lw; parts.push(`lamp +${lw}`); }
      // Awake in your shelter, the wool blanket goes round your shoulders.
      if (!sleeping && this.has('blanket')) { t += B.BLANKET_AWAKE; parts.push(`blanket +${B.BLANKET_AWAKE}`); }
    } else {
      const wc = windChill(c.weather);
      if (wc) { t += wc; parts.push(`wind ${wc}`); }
    }
    // #13: asleep in a quinzhee, the fire is outside the door and does nothing for you.
    const fire = sleeping && QZ.isQuinzhee(shelter) ? null : this.fireNear(3.2);
    if (fire) {
      const d = Math.hypot(fire.x + 0.5 - this.s.x, fire.y + 0.5 - this.s.y);
      const near = Math.round((d <= 1.6 ? 35 : 16) * WOOD.heatOf(fire)); // #291: less off green wood
      const bonus = sleeping ? Math.min(B.SLEEP_FIRE, near) : near; // #38: nobody tends it while you sleep
      t += bonus;
      parts.push(`fire +${bonus}`);
    } else if (shelter && (shelter.warmUntil ?? 0) > this.s.minute) {
      const hold = this.heatHold(shelter)?.[1] ?? 0;
      if (hold) { t += hold; parts.push(`held heat +${hold}`); }
    }
    const clothes = WINTER.clothingWarmth(this, sleeping); // #77: less with the coat open
    t += clothes;
    const cold = FROZEN.tuckCold(this); // #294
    if (cold) { t -= cold; parts.push(`frozen food in your coat -${cold}`); }
    parts.push(`clothing +${clothes}${clothes < 15 ? ' (coat open)' : ''}`);
    if (!shelter && !fire && darkness(this.day, this.hour) > 0.5) { t -= 6; parts.push('open sky -6'); }
    const wetPenalty = Math.round(this.s.survivor.wetness * 0.2);
    if (wetPenalty > 0) { t -= wetPenalty; parts.push(`wet -${wetPenalty}`); }
    if (sleeping) {
      let s = 0;
      // A sleeping bag loses its loft when you crawl in wet; wool keeps its warmth damp.
      if (this.has('bag')) s += 18 - Math.round(this.s.survivor.wetness * B.BAG_WET_LOSS);
      if (this.has('blanket')) s += 10;
      if (this.has('pad')) s += 8;
      else if (!shelter) { s -= 6; } // cold ground
      if (this.has('groundsheet')) s += 4;
      if (this.count('robe') > 0) s += B.ROBE_WARMTH; // #296
      if (shelter) s += 6; // bough bedding
      t += s;
      if (s) parts.push(`bedding +${s}`);
    }
    return { temp: t, parts };
  }

  /** Shelter warmth, less for snow load and gaps in the chinking. A cabin's shut door adds a little when it blows (#245). */
  shelterWarmth(st: Structure): number {
    if (QZ.isQuinzhee(st)) return QZ.warmth(this, st); // #13: near freezing inside on body heat
    const door = st.doorShut ? -windChill(this.climate.weather) * B.DOOR_WIND : 0;
    return Math.round(((recipe(st.type).warmth ?? 0) + door) * (1 - (st.wear ?? 0) / 250) - CABIN.dawnLoss(this, st)); // #269
  }
  /** How hard the cold before dawn is on a cabin just now, 0..1 (#269). */
  dawnBite(st: Structure): number { return CABIN.dawnLoss(this, st) / B.DAWN_LOSS; }

  lostPct(): number {
    const v = this.s.survivor;
    return (v.startWeight - v.weight) / v.startWeight;
  }
  /** Work slows as you waste away; a well-fed day wins some of it back (issue #10). */
  hungerSlow(): number {
    const lost = this.lostPct();
    const step = B.THIN_SLOW.find(([at]) => lost >= at)?.[1] ?? 0;
    const fed = Math.max(this.s.dayFlags.kcalEaten, this.s.yesterdayKcal ?? 0) >= B.REFEED_KCAL;
    return 1 + step * (fed ? 0.5 : 1);
  }
  /** Working in the dark with no fire to see by, nor a bright moon on the snow. */
  inDark(): boolean {
    return darkness(this.day, this.hour) > 0.5 && !this.fireNear(3.2) && !COUNTRY.lampHere(this) && !DEEP.byMoonlight(this); // #72: the lamp lights your shelter
  }
  /** Fog chunk index for a tile. */
  chunkOf(x: number, y: number): number {
    return Math.floor(y / FOG_CHUNK) * Math.ceil(this.world.w / FOG_CHUNK) + Math.floor(x / FOG_CHUNK);
  }
  /**
   * Shared luck (issue #14): every player on this seed gets the same rolls for the Nth attempt
   * of the same kind, on the same day, at the same place. Your slot and other actions don't matter.
   */
  shared(tag: string, loc: number): Roll {
    const L = (this.s.luck ??= {});
    const key = `${tag}:${loc}`;
    const n = L[key] ?? 0;
    L[key] = n + 1;
    const base = hash2(hash2(hash2(this.s.seed, hashString(tag)), this.day * 65536 + loc), n);
    let i = 0;
    return () => hash2(base, i++) / 4294967296;
  }
  tracksIn(...a: Rest<typeof WILDLIFE.tracksIn>): boolean { return WILDLIFE.tracksIn(this, ...a); }

  survivedMinutes(): number {
    return (this.s.exit ? this.s.exit.minute : this.s.minute) - START_MINUTE;
  }

  atLimit(): boolean {
    return this.maxMinute !== null && this.s.minute >= this.maxMinute;
  }

  // ---------- Log ----------

  log(text: string, tone?: LogEntry['tone']) {
    const e = { minute: this.s.minute, text, tone };
    this.s.log.push(e);
    if (this.s.log.length > 200) this.s.log.splice(0, this.s.log.length - 200);
    this.onLog?.(e);
  }
  event(text: string) {
    this.s.dayFlags.events.push(text);
  }

  intro() {
    const c = this.climate;
    // #84: no temperatures in the log during a run, only how it feels.
    this.log(`The floatplane drops you on the shore and banks away. Day 1. ${capitalize(coldWord(this.air))} and ${weatherWord(c.weather)}.`);
    this.log('Find water, gather wood and get a fire going before dark.', 'radio');
  }

  // ---------- Time ----------

  /** Advance time minute by minute. Stops early if you leave the challenge. */
  advance(minutes: number, activity: Activity, sleeping = false): number {
    let done = 0;
    for (let i = 0; i < minutes; i++) {
      if (this.s.exit || this.atLimit()) break;
      this.step(activity, sleeping);
      done++;
      if (sleeping && this.wakeCheck()) break;
    }
    this.s.rng = this.rng.state;
    return done;
  }

  wakeReason: string | null = null;
  stormWake = false;
  fireWake = false;
  roarWake = false;
  scorchWake = false;
  auroraWake = false;
  medicWake = false;
  sleepingNow = false;
  private bedtime = CABIN.fallAsleep();
  wakeCheck(): boolean {
    const v = this.s.survivor;
    if (this.stormWake) { this.stormWake = false; this.wakeReason = 'The wind tears your shelter apart around you. You are out in the open.'; return true; }
    if (this.fireWake) { this.fireWake = false; this.wakeReason = 'You wake to smoke and crackling: your shelter is on fire.'; return true; }
    if (this.roarWake) { this.roarWake = false; this.wakeReason = 'A roaring in the chimney wakes you, low and steady, like a train a long way off.'; return true; } // #298
    if (this.scorchWake) { this.scorchWake = false; this.wakeReason = 'The stink of burning leather wakes you.'; return true; } // #292
    if (this.medicWake) { this.medicWake = false; this.wakeReason = null; return true; } // #99: step() already said why
    if (this.auroraWake) { this.auroraWake = false; this.wakeReason = 'A strange green light through the trees wakes you.'; return true; }
    if (v.core < 94.5) { this.wakeReason = 'You wake up shivering. Too cold to sleep.'; return true; }
    if (v.hydration < 3) { this.wakeReason = 'You wake up parched.'; return true; }
    if (v.morale < 25 && this.rng.chance(0.0015)) { this.wakeReason = 'You lie awake thinking about home.'; return true; }
    return false;
  }

  step(activity: Activity, sleeping: boolean) {
    const s = this.s;
    const v = s.survivor;
    s.minute++;
    const day = this.day;
    if (day !== s.lastDay) this.newDay(day);
    WILD.minute(this);
    DEEP.minute(this, sleeping);
    if (!sleeping) { YARD.yardMinute(this); MIND.minute(this); ALONE.minute(this, activity <= 1.2); }
    if (s.iceHoles.length && iceState(this.season) === 'solid') this.skinCheck();
    const c = this.climate;
    const feels = this.feelsLike(sleeping).temp;
    const shelter = this.shelterHere();
    const fire = this.fireNear(3.2);

    // Fires burn fuel. A fire inside an A-frame or cabin burns slower and warms the walls.
    for (const st of s.structures) {
      if (st.type !== 'campfire') continue;
      if (st.fuel <= 0) { if ((st.coals ?? 0) > 0) st.coals!--; continue; }
      const cover = this.coverFor(st);
      const exposed = !cover;
      let mult = exposed && (c.weather === 'wind' || c.weather === 'blizzard') ? 1.5 : exposed && c.weather === 'rain' ? 1.3 : 1;
      if (cover) {
        mult *= B.SHELTER_FUEL[cover.type] ?? 1;
        // #113: on an open site the draft through the walls fans the fire, hardest in a gale. Chinked log walls
        // keep it out unless the site is really open; boughs and a tarp let it in wherever it blows.
        const open = cover.type === 'cabin' ? this.openness(cover.x, cover.y) : this.exposureAt(cover.x, cover.y);
        mult *= 1 + B.SITE_FUEL * open * (0.25 + 0.75 * windChill(c.weather) / windChill('blizzard'));
        const hold = this.heatHold(cover);
        if (hold) cover.warmUntil = s.minute + hold[0];
        if (s.minute % 60 === 0) this.sparks(st, cover);
        if (cover.type === 'cabin') FLUE.smoked(cover, st); // #298
      }
      if (s.minute % 60 === 0) WOOD.spits(this, st, cover); // #291
      if (this.has('shovel')) mult *= B.PIT_BURN; // the fire sits in a dug pit
      if (c.mark === 'cold') mult *= B.COLD_FUEL; // a cold spell's dry, heavy air draws it hard
      const was = st.fuel, [gs, gb] = WOOD.greenOf(st);
      st.fuel = Math.max(0, was - mult);
      WOOD.burned(st, was);
      if (st.fuel === 0) {
        st.coals = Math.round(B.COAL_MIN * (1 - (gs + gb) * B.GREEN_COALS));
        if (Math.hypot(st.x - this.s.x, st.y - this.s.y) < 6) this.log('Your fire has burned down to coals. You can still cook on them for a while, or blow them back to life.', 'warn');
      }
    }
    for (const st of s.structures) if (st.doorShut || st.stale) CABIN.airMinute(this, st, shelter, sleeping); // #268
    for (const st of s.structures) if (st.tar) FLUE.minute(this, st, shelter, sleeping); // #298
    if (sleeping) CABIN.asleep(this, shelter, feels, this.bedtime);

    // Wetness.
    const sheet = this.has('groundsheet');
    const damp = (sleeping && sheet ? B.SHEET_WET : 1) * WEAR.leaky(this); // sleeping out, the ground sheet doubles as a cover; a worn coat lets more in (#292)
    WEAR.dryMinute(this, sleeping);
    FROZEN.minute(this, shelter); // #294
    if (!shelter && (c.weather === 'rain')) v.wetness = Math.min(100, v.wetness + 0.25 * damp);
    else if (!shelter && (c.weather === 'snow' || c.weather === 'blizzard')) v.wetness = Math.min(100, v.wetness + 0.08 * damp);
    else if (fire) v.wetness = Math.max(0, v.wetness - 0.6 * WEAR.drying(this));
    else if (this.thawing() && (!shelter || QZ.isQuinzhee(shelter))) v.wetness = Math.min(100, v.wetness + (shelter ? B.THAW_DRIP_IN : B.THAW_WET * damp)); // off every branch, and through a snow roof
    else if (shelter) v.wetness = Math.max(0, v.wetness - 0.12 * (sheet ? B.SHEET_DRY : 1) * (1 - B.SITE_DAMP_DRY * this.groundDamp(shelter)));
    else v.wetness = Math.max(0, v.wetness - 0.04);
    // #42: asleep on wet ground in the rain, it soaks up through your bedding.
    if (shelter && sleeping && c.weather === 'rain') v.wetness = Math.min(100, v.wetness + B.SITE_DAMP_RAIN * this.groundDamp(shelter));

    // Body heat.
    // A sleeping body makes less heat; hard work makes more (#36).
    const comfort = sleeping ? 64 : Math.max(B.WORK_COMFORT_FLOOR, 58 - B.WORK_HEAT * Math.max(0, activity - 1));
    if (feels >= comfort) v.core += (98.6 - v.core) * 0.012;
    else {
      const loss = (comfort - feels) * 0.0005;
      v.core -= loss;
      if (v.core < 97.5) v.core += 0.006; // shivering makes heat, and burns calories
      if (v.core > 98.6) v.core = Math.max(98.6, v.core - 0.01);
    }
    v.core = clamp(v.core, 70, 99.2);
    WINTER.sweat(this, activity, sleeping, feels, comfort); // #77
    WINTER.glareStep(this, sleeping); // #81

    // Calories.
    // #32: a starving body slows down to save itself.
    let burn = B.BURN_PER_ACTIVITY * activity * this.adapted();
    if (feels < 58) burn *= 1 + Math.min(0.8, (58 - feels) * 0.01);
    if (v.core < 97.5) burn += 0.5;
    if (sleeping) burn *= B.SLEEP_BURN;
    const [absorb, leanThirst, leanMorale, leanTired] = this.leanness();
    let absorbed = Math.min(v.stomach, (v.illnessMin > 0 ? burn * 0.6 : burn) * absorb);
    v.stomach -= absorbed;
    const deficit = burn - absorbed;
    if (deficit > 0) v.weight -= deficit / KCAL_PER_LB;
    else if (v.stomach > 2200) { v.stomach -= 0.4; v.weight += 0.4 / KCAL_PER_LB; }
    const lostNow = (v.startWeight - v.weight) / v.startWeight;
    if (lostNow >= 0.1 && !v.warned.thin10) { v.warned.thin10 = true; this.log('Your belt is on its last notch. Everything takes a little longer now. A big day of eating would help.', 'warn'); }
    if (lostNow >= 0.15 && !v.warned.thin15) { v.warned.thin15 = true; this.log('You are getting weak. Chores drag and your hands fumble. Eat well, or the work will keep getting slower.', 'warn'); }

    // Water.
    let thirst = 0.06 * (1 + (activity - 1) * 0.35);
    if (v.illnessMin > 0) thirst *= 2;
    thirst *= leanThirst;
    if (sleeping) thirst *= 0.6;
    v.hydration = clamp(v.hydration - thirst, 0, 100);

    // Fatigue.
    if (sleeping) {
      let q = clamp((feels - 30) / 40, 0.15, 1);
      if (v.morale < 25) q *= 0.6; // restless nights
      q *= CABIN.restIn(shelter); // #268
      v.fatigue = Math.max(0, v.fatigue - 0.22 * q);
    } else v.fatigue = Math.min(100, v.fatigue + 0.06 * (1 + (activity - 1) * 0.25) * leanTired);
    // #48: what the long night weighs is settled at midnight from how the day went.
    if (!sleeping && activity >= B.LONG_NIGHT_BUSY_ACTIVITY) s.dayFlags.workMin = (s.dayFlags.workMin ?? 0) + 1;
    const lamp = COUNTRY.lampHere(this);
    if ((fire || lamp) && this.hour >= 18) s.dayFlags.fireEve = (s.dayFlags.fireEve ?? 0) + 1; // #72: the lamp keeps you company too

    // Morale.
    // Isolation wears on you most in weeks two and three. A recent win takes the edge off.
    let dm = -B.ISOLATION_PER_MIN * B.isolation(day) * (CARVE.companion(this) ? B.COMPANION_ISOLATION : 1); // #90
    if (s.resolveMin > 0) { s.resolveMin--; dm *= B.RESOLVE_DAMPING; }
    if (v.stomach <= 0) dm -= B.HUNGER_MORALE;
    if (v.core < 95) dm -= B.COLD_MORALE; else if (v.core < 97) dm -= B.CHILL_MORALE; // #35: a mild chill wears less than real cold
    if (v.hydration < 25) dm -= 0.005;
    if (v.morale > B.LEAN_FLOOR) dm -= leanMorale; // #40, #271: it never breaks you by itself
    dm -= this.scurvy()[1]; // #39
    if (v.illnessMin > 0) dm -= 0.006;
    if ((s.toothMin ?? 0) > 0) dm -= B.TOOTH_MORALE; // #294
    if (v.cut > 1440) dm -= 0.006;
    if (!sleeping && darkness(day, this.hour) > 0.8 && !fire && !DEEP.byMoonlight(this)) dm -= 0.004;
    if (c.weather === 'blizzard' && !shelter) dm -= 0.004;
    if ((s.snowBlindMin ?? 0) > 0) dm -= B.SNOW_BLIND_MORALE; // #81
    if (lamp && !sleeping) dm += COUNTRY.lampComfort(this, !!fire); // #72, #273
    if (fire && !sleeping) dm += (this.hour >= 18 && this.hour < 23 && shelter) ? B.FIRE_EVENING_MORALE : B.FIRE_MORALE; // a calm evening by the fire
    if (s.frostbite > 0) {
      dm -= B.FROSTBITE_MORALE;
      // Frostbite heals with warmth; slowly otherwise.
      s.frostbite = Math.max(0, s.frostbite - (v.core >= 97 && (fire || shelter) ? 1 : 0.25));
      if (s.frostbite === 0) this.log('The feeling has come back to your toes. The frostbite has healed.', 'good');
    }
    v.morale = clamp(v.morale + dm, 0, 100);
    if (v.morale <= 0.5) this.s.despairMin++;
    else if (v.morale > 15) this.s.despairMin = Math.max(0, this.s.despairMin - 2);
    if (v.morale < B.LOW_MORALE_WARN && !v.warned.low) { v.warned.low = true; this.log('Everything feels heavy. Home has never felt so far away. If this doesn\'t lift, the medics will notice.', 'warn'); }
    if (v.morale > 35) v.warned.low = false;
    // Frostbite: out in deep cold, unsheltered and chilled.
    const bitter = c.mark === 'cold'; // in a cold spell it comes sooner
    if (!this.s.frostbite && v.core < (bitter ? B.COLD_FROSTBITE_CORE : 95) && this.air < 5 && !shelter && !fire && this.rng.chance(B.FROSTBITE_CHANCE * (bitter ? B.COLD_FROSTBITE : 1) * WEAR.bare(this))) {
      this.s.frostbite = B.FROSTBITE_HEAL_MIN;
      this.log('Your toes have gone white and numb. Frostbite. Keep them warm by the fire and treat them with the first-aid kit.', 'bad');
      this.event('got frostbite');
    }

    // Ailments.
    if (v.illnessMin > 0) { v.illnessMin--; if (v.illnessMin === 0) this.log('Your stomach has settled.', 'good'); }
    if ((s.toothMin ?? 0) > 0) { s.toothMin!--; if (s.toothMin === 0) this.log('The tooth has gone quiet at last.', 'good'); }
    if ((s.burnMin ?? 0) > 0) { s.burnMin!--; if (s.burnMin === 0) this.log('The burn on your hand has healed.', 'good'); }
    if (v.sprainMin > 0) { v.sprainMin--; if (v.sprainMin === 0) this.log('Your ankle feels strong again.', 'good'); }
    if (v.cut >= 0) {
      v.cut++;
      if (v.cut === 1440) this.log('The cut on your hand is red and swollen. It is getting infected.', 'warn');
    }

    // While a meal is under way the warning waits for the meal to finish (food.ts eat(), #25).
    if (v.stomach < 300 && !v.warned.hungry) { v.warned.hungry = true; if (!this.eating) this.log(FOOD.HUNGRY_WARNING, 'warn'); }
    if (v.stomach > 800) v.warned.hungry = false;

    // Night visitors, and long evenings alone.
    if (Math.abs(this.hour - 2) < 1 / 120) this.nightEvents();
    if (Math.abs(this.hour - 22) < 1 / 120) { this.eveningEvents(); if (CAMERA.aurora(this) && sleeping) this.auroraWake = true; }
    if (!sleeping && s.minute % 60 === 30) CAMERA.sightings(this);
    // #52: the light and the weather change what you can see from where you stand.
    if (!sleeping && s.minute % 60 === 0) this.explore();

    // #99: the medics, at the minute booked for today. They wake you from a nap.
    if (s.checkinAt && s.minute >= s.checkinAt) {
      const extra = !!s.checkinExtra;
      s.checkinAt = 0; s.checkinExtra = false;
      if (sleeping && !MEDICAL.medicsGrounded(this)) { this.medicWake = true; this.log('You wake to an engine, then footsteps outside. The medics are here.', 'warn'); }
      this.medicalCheckin(extra);
      if (s.exit) return;
    }

    this.checkExits();
  }

  /** Tells you (and redraws the map) the minute an idle ice hole skins over. */
  private skinCheck() {
    const used = this.s.iceUsed ?? {};
    for (const h of this.s.iceHoles) {
      if (used[h] === undefined) continue;
      const idle = this.s.minute - used[h];
      // The moment it closes: a day idle, or the first minute of solid ice for a hole already idle that long.
      const solidNow = iceState(this.seasonOf(dayOf(this.s.minute - 1))) !== 'solid';
      if ((idle === B.ICE_SKIN_MIN || (solidNow && idle >= B.ICE_SKIN_MIN)) && !this.holeOpen(h)) {
        this.log('An ice hole you left alone has frozen over. Chip it open again before you fish there.', 'warn');
        this.onStructures?.();
      }
    }
  }

  /**
   * Once an hour for a fire in or by a shelter (#29): smoke in a closed shelter, and now and then a
   * spark that catches the boughs, likelier while nobody is awake beside it. A cabin's chimney is safe.
   */
  sparks(fire: Structure, cover: Structure) {
    const s = this.s;
    const name = recipe(cover.type).name.toLowerCase();
    const inside = this.shelterHere() === cover;
    const risk = B.SHELTER_FIRE_RISK[cover.type] ?? 0;
    const watched = !this.sleepingNow && Math.hypot(fire.x + 0.5 - s.x, fire.y + 0.5 - s.y) <= 3.2;
    if (risk && this.rng.chance(risk * (watched ? B.FIRE_WATCHED : 1))) {
      cover.built = false;
      cover.lashed = false;
      delete cover.curtain;
      cover.progress = Math.floor(recipe(cover.type).minutes * 0.5);
      cover.wear = 0;
      const last = CAMP.tearTarp(this, cover);
      this.morale(B.SHELTER_FIRE_MORALE);
      if (this.sleepingNow && inside) { this.fireWake = true; this.maybeBurn(0.3); }
      this.log(`Sparks from the fire caught your ${name}. ${watched || inside ? 'You beat the flames out' : 'By the time you get to it the flames are out'}, but ${last ? 'the tarp is burnt through and the lean-to is finished' : 'half of it is burnt and needs rebuilding'}. A log cabin's chimney would carry the sparks away.`, 'bad');
      this.event(`a stray spark burned the ${name}`);
      this.setback();
      this.onStructures?.();
      return;
    }
    const smoke = B.SMOKE_CHANCE[cover.type] ?? 0;
    if (smoke && inside && !s.dayFlags.used.includes('smoke') && this.rng.chance(smoke * WOOD.smokeOf(fire))) {
      s.dayFlags.used.push('smoke');
      this.morale(B.SMOKE_MORALE);
      this.log(`Smoke fills the ${name} and stings your eyes.`, 'warn');
    }
  }

  /** How long a shelter holds the fire's heat after it dies, and how warm: [minutes, °F], or null. */
  heatHold(st: Structure): [number, number] | null {
    const base = B.SHELTER_HOLD[st.type] ?? (st.type === 'debris' && st.tarped ? B.TARP_DEBRIS_HOLD : null);
    if (!base) return null;
    return st.tarped && st.type === 'aframe' ? [base[0] * B.TARP_HOLD, base[1]] : base;
  }

  /**
   * Every felling tool worth a choice (#31): saw, axe, hatchet in that order. The saw beats the hatchet
   * at everything, so with both the hatchet stays out of it.
   */
  fellTools(): B.FellTool[] {
    const out = (['saw', 'axe', 'hatchet'] as const).filter((t) => this.has(t));
    return out.includes('saw') ? out.filter((t) => t !== 'hatchet') : out;
  }

  /** Calories you get out of a catch: a real knife wastes less (review #3), and one kept keen on a stone a little less again (#272). */
  dressed(kcal: number): number {
    return Math.round(kcal * (this.has('knife') ? this.has('stone') ? B.KNIFE_KEEN : B.KNIFE_YIELD : 1));
  }
  /** #272: chopping a hole in the ice: [minutes, how hard it is, what to say first]. With snow lying on it a shovel clears the way to bare ice. */
  chopping(minutes: number): [number, number, string?] {
    if (!this.has('shovel') || snowCover(this.season) <= 0.4) return [minutes, 3];
    return [Math.round(minutes * B.SHOVEL_ICE[0]), B.SHOVEL_ICE[1], 'You shovel the snow off first, a square of it down to bare black ice, and it is half the work.'];
  }

  /** The best shelter over a fire, if any. */
  coverFor(st: Structure): Structure | null { return this.coverAt(st.x, st.y); }
  /** The shelter a fire on this tile would sit in or under, if any. */
  coverAt(x: number, y: number): Structure | null {
    let best: Structure | null = null;
    for (const o of this.s.structures) {
      if (!o.built || !SHELTER_TYPES.includes(o.type) || QZ.isQuinzhee(o) || within(o.x - x, o.y - y, 1.5) === Infinity) continue; // #13: a fire is never inside a quinzhee
      if (!best || (recipe(o.type).warmth ?? 0) > (recipe(best.type).warmth ?? 0)) best = o;
    }
    return best;
  }

  nightEvents(...a: Rest<typeof WILDLIFE.nightEvents>) { return WILDLIFE.nightEvents(this, ...a); }

  /** Long evenings alone get to you, unless you have something to do with your hands (issue #10). */
  eveningEvents() {
    if (this.day < B.LONELY_NIGHT_FROM || this.s.exit) return;
    const used = this.s.dayFlags.used;
    if (['harmonica', 'cards', 'journal', ...CARVE.COMPANY].some((c) => used.includes(c))) return;
    if (!this.rng.chance(B.LONELY_NIGHT_CHANCE)) return;
    const lines = [
      'The dark comes early and the night is very long. You miss people.',
      'You catch yourself rehearsing conversations with people who aren\'t here.',
      'The silence after sundown presses in on you.',
      'You count the days you have left, then stop yourself.',
    ];
    this.morale(B.LONELY_NIGHT_MORALE);
    this.log(lines[Math.floor(this.rng.next() * lines.length)], 'warn');
  }

  /** #48: the long dark wears on you, less with a fire, company and a full day behind you. */
  longNight(day: number) {
    if (this.s.exit) return;
    const f = this.s.dayFlags;
    const o = {
      fire: (f.fireEve ?? 0) >= B.LONG_NIGHT_FIRE_MIN,
      company: ['harmonica', 'cards', 'journal', ...CARVE.COMPANY].some((c) => f.used.includes(c)), // #89/#90: carving and the figure too
      busy: (f.workMin ?? 0) >= B.LONG_NIGHT_BUSY_MIN,
    };
    const drain = longNightDrain(day, o);
    if (drain <= 0) return;
    this.morale(-drain);
    const line = longNightLine(this.s.seed, day, o);
    if (line) this.log(line, 'warn');
  }

  newDay(day: number) {
    const s = this.s;
    const prev = s.lastDay;
    s.lastDay = day;
    // Journal summary of the day that ended.
    const v = s.survivor;
    const lost = v.startWeight - v.weight;
    const ev = s.dayFlags.events.length ? ` ${capitalize(s.dayFlags.events.join(', '))}.` : '';
    s.journal.push({
      day: prev,
      text: `Ate ${num(Math.round(s.dayFlags.kcalEaten))} calories.${ev} ${bodyWords(lost / v.startWeight)} ${spiritWords(v.morale)}`,
    });
    s.yesterdayKcal = s.dayFlags.kcalEaten;
    // #40: a day of plenty with too little fat is a lean day; a fatty day undoes two.
    if (s.dayFlags.kcalEaten >= B.LEAN_MIN_KCAL) {
      const lean = (s.dayFlags.fatKcal ?? 0) / s.dayFlags.kcalEaten < B.LEAN_SHARE;
      s.leanDays = lean ? (s.leanDays ?? 0) + 1 : Math.max(0, (s.leanDays ?? 0) - B.LEAN_RECOVER);
    }
    if ((s.leanDays ?? 0) >= B.LEAN_WARN && !v.warned.lean) { v.warned.lean = true; this.log('You are eating plenty and still feel hollow. You need fat: fish, marrow, or the fat from a kill.', 'warn'); }
    if ((s.leanDays ?? 0) < 3) v.warned.lean = false;
    FOOD.leanWords(this);
    // #39: no fresh food all winter drains your vitamin C.
    v.vitC = Math.max(0, (v.vitC ?? 100) - B.VITC_DRAIN);
    if (v.vitC < B.VITC_WARN && !v.warned.vitc) { v.warned.vitc = true; this.log('Your gums are sore and old scrapes ache. Spruce-needle tea would help.', 'warn'); }
    this.longNight(prev);
    MIND.dayEnds(this, prev);
    COUNTRY.dietNewDay(this); // #56: reads the day that ended
    s.dayFlags = { day, used: [], kcalEaten: 0, events: [], reps: {} };
    s.luck = {};
    s.glare = 0; // #81: a night's rest for your eyes
    const was = dayClimate(s.seed, prev, this.sky);
    WINTER.trailNewDay(this, was.weather); // #104: the day's snow buries the packing
    WOOD.newDay(this, day); // #291
    ARROWS.newDay(this, was.weather); // #290
    CARCASS.newDay(this, day); // #295
    HIDES.newDay(this, day); // #296
    QZ.newDay(this, was.weather, was.mark); // #13: and drifts over the air hole; a thaw makes the roof sag
    COUNTRY.wolfKillNewDay(this, day); // #41
    WILD.newDay(this, day);
    // Spoilage. Raw meat goes off fastest in the warm.
    const c = this.climate;
    if (c.high > 32) {
      const rate = this.s.gear.salt > 0 ? 0.1 : 0.2; // salt only helps while there's some left (issue #16)
      for (const inv of LOAD.stores(this)) for (const [k, def] of Object.entries(RESOURCES)) { // #293: wherever it lies
        if (def.food?.spoils && k !== 'organ' && (inv[k] ?? 0) > 0) inv[k] = Math.floor(inv[k] * (1 - rate * (k === 'meat_raw' ? 1.5 : 1)));
      }
      if (s.carcass && !s.carcass.whole) s.carcass.kcal = Math.floor(s.carcass.kcal * 0.85); // whole, it sours from the inside instead (#295)
    }
    // #295: liver and heart go before anything else does, and even a cool day tells on them.
    for (const inv of LOAD.stores(this)) if (inv.organ > 0) inv.organ = Math.floor(inv.organ * (1 - B.ORGAN_SPOILS[c.high > 32 ? 0 : 1] * (this.s.gear.salt > 0 && c.high > 32 ? 0.7 : 1)));
    // Snow load and gaps in the chinking on big shelters.
    for (const st of s.structures) {
      if (!st.built || (st.type !== 'aframe' && st.type !== 'cabin')) continue;
      const before = st.wear ?? 0;
      const snow = c.weather === 'snow' || c.weather === 'blizzard';
      // #113: damp ground rots the moss chinking out of the gaps faster.
      const damp = dampOf((x, y) => this.tileAt(x, y), st.x, st.y);
      const soaked = damp >= 1;
      st.wear = Math.min(100, before + (snow ? B.WEAR_SNOW * (st.tarped ? B.TARP_SNOW_WEAR : 1) : B.WEAR_DAY) * (st.type === 'cabin' ? 0.7 : 1) * (soaked ? 1 + B.SITE_DAMP_WEAR : 1));
      if (before < 40 && st.wear >= 40) {
        const nm = recipe(st.type).name.toLowerCase();
        // Before the snow stays, it's the chinking working loose that lets the drafts in.
        this.log(snow || snowCover(this.seasonOf(day)) > 0 ? `Snow is piling on your ${nm} and drafts are getting through the gaps. Clear it and re-chink with moss.`
          : `The moss chinking is working loose from your ${nm} and drafts are getting through the gaps. Re-chink it with moss.`, 'warn');
        const felt = (st.felt ??= []);
        if (soaked && !felt.includes('rot')) { felt.push('rot'); this.log('The moss in the lowest gaps is black and sodden: the wet ground is wicking up into the walls.', 'warn'); }
      }
    }
    // Wind knocks down fresh deadfall.
    for (const o of this.world.objects) {
      if (o.type === 'deadfall' && (s.objAmount[o.id] ?? o.amount) < o.amount && this.rng.chance(0.04)) {
        s.objAmount[o.id] = (s.objAmount[o.id] ?? o.amount) + 1;
        this.onObjects?.(o.id);
      }
    }
    // Phase changes, by the season: a hard winter (#117) has its thin ice a week before the calendar says.
    const turn = this.seasonOf(day);
    if (turn === 11) this.log('The first snow is in the air this morning. From now on it will start to stay on the ground, and the berries are nearly finished.', 'warn');
    if (turn === 19) this.log('Skim ice along the shore this morning. The lake will freeze over in a few days. Stock up on fish: under the ice you\'ll need a hole chopped right above your net to keep working it.', 'warn');
    if (turn === 22) this.log('Ice is forming on the lake and the creeks. It is thin and dangerous for a few days. A net set in deep water may keep fishing for a day or two, and with an axe or hatchet you could chop a hole from the shore.', 'warn');
    if (turn === 27) this.log('The lake ice is thick enough to walk on now, and the creeks are frozen hard. Cut a hole to ice fish.', 'good');
    if (turn === 31) this.log('Deep winter has arrived.', 'warn');
    // Loneliness milestones.
    const beats: Record<number, string> = {
      7: 'One week alone. You catch yourself talking out loud to the jays.',
      14: 'Two weeks. You can\'t quite remember the sound of a car.',
      21: 'Three weeks. The quiet is getting louder.',
      30: 'A month out here. Some days you forget why you came. Some days you remember.',
      42: 'Six weeks alone. You know every tree you can see from camp, and which of them will talk in a wind.',
      60: 'Two months. You try to call up the faces of the people at home, and they come slowly, one at a time.',
      90: 'Three months alone. You are not the person they flew in here. You wonder who gets off the plane.',
    };
    if (beats[day]) { this.log(beats[day], 'warn'); this.morale(B.MILESTONE_MORALE); s.journal.push({ day, text: beats[day] }); }
    DEEP.newDay(this, day);
    YARD.yardNewDay(this, day);
    // Cabin fever: days stuck inside by snow and blizzards.
    s.stormDays = c.weather === 'snow' || c.weather === 'blizzard' ? (s.stormDays ?? 0) + 1 : 0;
    if (s.stormDays >= 2) { this.morale(B.CABIN_FEVER_MORALE); this.log('Another day pinned down by the snow. Cabin fever is setting in.', 'warn'); }
    const w = c.weather;
    this.log(`Day ${day}. ${capitalize(weatherWord(w))} and ${c.mark === 'breaks' ? 'milder than it has been' : coldWord(c.high)}.`);
    if (w === 'blizzard' || w === 'wind') this.storm(w === 'blizzard' ? 0.35 : 0.15);
    // #99: a check-in day: the medics come at a daylight minute (step() runs it), not at midnight.
    if (day >= (s.nextCheckinDay ?? s.lastCheckinDay + 4)) { s.pendingCheckinDay = 0; MEDICAL.bookCheckin(this); }
    else if (s.pendingCheckinDay && day >= s.pendingCheckinDay) { s.pendingCheckinDay = 0; MEDICAL.bookCheckin(this, true); }
    if (w === 'clear') v.morale = Math.min(100, v.morale + 3);
    this.onDay?.(day);
  }

  storm(...a: Rest<typeof CAMP.storm>) { return CAMP.storm(this, ...a); }

  medicalCheckin(...a: Rest<typeof MEDICAL.medicalCheckin>) { return MEDICAL.medicalCheckin(this, ...a); }

  checkExits(...a: Rest<typeof MEDICAL.checkExits>) { return MEDICAL.checkExits(this, ...a); }

  callCheckin(...a: Rest<typeof MEDICAL.callCheckin>) { return MEDICAL.callCheckin(this, ...a); }

  /** Calls from inside the sim (depth > 0) aren't inputs. */
  private depth = 0;
  /** The day of the last tick logged. */
  private tickDay = 0;
  /**
   * Runs an input from outside the sim and records it for replay. Inputs while time is frozen
   * (before a challenge starts, after it ends) or after the run is over are ignored.
   */
  outside<T>(entry: Input, fn: () => T): T | undefined {
    const log = this.s.inputs;
    // Nothing happens while the clock is frozen or once the run is over.
    if (this.depth === 0 && (this.s.exit || this.atLimit())) return undefined;
    // An animal in front of you doesn't wait while you do something else: that lets it go, and the rest of the hunt with it (#183).
    const turned = this.depth === 0 && !!this.s.quarry && entry[0] !== 'z';
    if (log && this.depth === 0) {
      const last = log[log.length - 1];
      // Standing still: fold repeated ticks into one. Walking on past midnight starts another: how hard the going is
      // (WINTER.walkEffort) is worked out once for each, and the night's snow changes it.
      if (entry[0] === 't' && last && last[0] === 't' && last[2] === entry[2] && last[3] === entry[3] && last[4] === entry[4] && (!entry[2] || this.tickDay === this.day)) last[1] += entry[1];
      else log.push(entry);
      if (entry[0] === 't') this.tickDay = this.day;
    }
    this.depth++;
    try {
      if (turned) {
        HUNTING.loose(this, null);
        // Hours have gone by. You can still stand or step somewhere, but what you were about to do may not be there any more.
        if (this.s.exit || this.atLimit() || (entry[0] !== 't' && entry[0] !== 'e')) return undefined;
      }
      const out = fn();
      if (this.depth === 1 && entry[0] !== 't') LOAD.settle(this); // #293
      return out;
    } finally {
      this.depth--;
      // Keep the saved dice in step with the live ones, so a reload rolls what a replay rolls.
      if (this.depth === 0) { this.s.rng = this.rng.state; this.onChange?.(); }
    }
  }

  leave(kind: ExitKind, reason: string) {
    if (this.s.exit) return;
    if (this.depth === 0) this.s.inputs?.push(['l', kind, reason]);
    this.s.exit = { kind, reason, minute: this.s.minute };
    this.log(reason, 'bad');
    this.onExit?.(this.s.exit);
  }

  /** Called by the renderer when the player walks onto a new tile. */
  enterTile(x: number, y: number) {
    if (this.atLimit() || this.s.exit) { this.explore(); this.onChange?.(); return; } // looking around the map is free
    this.outside(['e', x, y, this.s.x, this.s.y], () => this.enterTileNow(x, y));
  }
  private enterTileNow(x: number, y: number) {
    this.explore();
    MIND.step(this, x, y);
    this.lookForTracks(x, y);
    const t = this.tileAt(x, y);
    const v = this.s.survivor;
    if (t === Tile.Creek && !this.lakeFrozen()) {
      v.wetness = Math.min(100, v.wetness + B.CREEK_WADE_WET * WEAR.leaky(this, 'boots'));
    }
    if (t === Tile.Creek && iceState(this.season) === 'thin') WINTER.creekIce(this, x, y);
    const lake = t === Tile.Water || t === Tile.Deep;
    if (lake && iceState(this.season) === 'thin') {
      // #43/#44: the first thin-ice step of each day is the warning; every step after it can go through,
      // even after you step back on land and out again.
      if (this.s.iceFreeDay !== this.day) {
        this.s.iceFreeDay = this.day;
        v.warned.ice = true;
        this.log('The ice creaks and flexes under your feet. It may not hold you: test it from the bank, or turn back.', 'warn');
      } else {
        if (!this.s.iceOuting) this.log('The ice groans under you again.', 'warn');
        if (this.rng.chance(t === Tile.Deep ? 0.03 : 0.012)) WINTER.fellThrough(this); // #68: ice picks may get you out
      }
    }
    this.s.iceOuting = lake; // only for the "groans again" note: it never skips a roll
    WINTER.steppedOverflow(this, x, y); // #101
    WINTER.packTrail(this, x, y); // #104
    YARD.yardStep(this, x, y);
    TRAPLINE.runwayStep(this, x, y);
    CARCASS.stepped(this); // #295
    HIDES.laceStep(this, WINTER.deepAt(this, x, y)); // #296
    WEAR.step(this, t, !!this.shelterHere()); // #292
    LOAD.trudge(this); // #293
    if ((t === Tile.Rock || (t !== Tile.Bog && snowCover(this.season) > 0.5) || (this.onIce() && LOAD.loaded(this) > 0.3)) && this.rng.chance(0.0015 * LOAD.footing(this)) && v.sprainMin === 0) {
      v.sprainMin = 2 * 1440;
      this.log(LOAD.loaded(this) > 0.3 ? 'Your foot goes out from under you, and the whole load comes down on one ankle. Walking will be slow for a couple of days.' : 'You rolled your ankle. Walking will be slow for a couple of days.', 'bad');
    }
    WILD.stepped(this, t);
    this.s.rng = this.rng.state;
  }

  lookForTracks(...a: Rest<typeof WILDLIFE.lookForTracks>) { return WILDLIFE.lookForTracks(this, ...a); }

  // ---------- Actions ----------

  dur(base: number): number {
    let m = base;
    if (this.s.survivor.fatigue > 85) m *= 1.5;
    if (this.s.survivor.core < 95) m *= 1.25;
    if (this.s.survivor.morale < 30) m *= 1 + (30 - this.s.survivor.morale) / 60;
    if ((this.s.burnMin ?? 0) > 0) m *= 1.15;
    m *= 1 + this.scurvy()[0]; // #39
    m *= this.hungerSlow();
    if (this.inDark()) m *= B.DARK_WORK;
    if ((this.s.snowBlindMin ?? 0) > 0) m *= B.SNOW_BLIND_WORK; // #81: working half by feel
    return Math.round(m);
  }

  gain(res: string, n: number) {
    this.s.inv[res] = (this.s.inv[res] ?? 0) + n;
    if (RESOURCES[res]?.food) this.s.stats.kcalGathered += n;
  }
  /** Meat from a big-game kill: the fat and marrow go to their own stack (#40). Same calories in all. */
  gainGame(kind: string, kcal: number, far = false) {
    const fat = Math.round(kcal * (B.GAME_FAT[kind] ?? 0));
    LOAD.bring(this, far, { meat_raw: kcal - fat, ...(fat ? { fat } : {}) });
  }
  /** Everything of this you own, at hand or lying somewhere else (#293). */
  owned(res: string): number { return LOAD.owned(this, res); }
  spend(cost: Record<string, number>) {
    for (const [k, n] of Object.entries(cost)) this.s.inv[k] = (this.s.inv[k] ?? 0) - n;
  }
  canAfford(cost: Record<string, number>): boolean {
    return Object.entries(cost).every(([k, n]) => (this.s.inv[k] ?? 0) >= n);
  }
  deplete(o: WorldObject, n = 1) {
    this.s.objAmount[o.id] = Math.max(0, this.amountOf(o) - n);
    // #145: a blazed tree that comes down takes its blaze with it.
    if (this.s.blazed && this.amountOf(o) <= 0 && this.s.blazed.includes(o.id)) this.s.blazed = this.s.blazed.filter((id) => id !== o.id);
    this.onObjects?.(o.id);
  }
  /** #145: is this tree blazed? */
  blazedTree(id: number): boolean { return !!this.s.blazed?.includes(id); }

  /** #147: the camp you haul back to: the nearest built shelter, else the nearest built fire, else none yet. */
  haulAnchor(): { x: number; y: number } | null {
    const near = (list: Structure[]) => list.sort((a, b) => Math.hypot(a.x + 0.5 - this.s.x, a.y + 0.5 - this.s.y) - Math.hypot(b.x + 0.5 - this.s.x, b.y + 0.5 - this.s.y))[0] ?? null;
    return near(this.s.structures.filter((st) => st.built && SHELTER_TYPES.includes(st.type)))
      ?? near(this.s.structures.filter((st) => st.built && st.type === 'campfire'));
  }
  /**
   * #147: extra minutes to get a heavy or bulky load from here back to camp: none within
   * HAUL_FREE_TILES, then so much a tile (more for heavy loads), more through deep snow, capped.
   * Once the snow is deep it's slower still, but not with a packed way home. A toboggan brings three loads in one,
   * so each costs a third (`trip`: the whole of the way there and back all the same).
   */
  haulMinutes(kind: 'heavy' | 'bulky', trip = false): number {
    const a = this.haulAnchor();
    if (!a) return 0;
    const extra = Math.hypot(a.x + 0.5 - this.s.x, a.y + 0.5 - this.s.y) - B.HAUL_FREE_TILES;
    if (extra <= 0) return 0;
    // In the deep snow of late winter a load needs a road: without one it's worse than it was, with one the same.
    const wade = WINTER.deepSnow(this) && !WINTER.roadHome(this);
    const deep = wade ? B.HAUL_DEEPER : snowCover(this.season) > 0.6 && !this.crust() ? B.HAUL_DEEP : 1;
    const per = kind === 'heavy' ? B.HAUL_HEAVY_MIN : B.HAUL_BULKY_MIN, cap = (kind === 'heavy' ? B.HAUL_HEAVY_CAP : B.HAUL_BULKY_CAP) * (wade ? B.HAUL_DEEPER_CAP : 1);
    const min = Math.min(cap, extra * per * deep);
    return Math.round(!trip && SLED.tobogganRuns(this) ? min / B.SLED_LOADS : min);
  }
  /** How a load set out for home: what the way there is like now, for the telling. */
  wayHome(): 'crust' | 'toboggan' | 'path' | 'deep' | 'far' {
    if (!this.haulAnchor()) return 'far';
    return SLED.tobogganRuns(this) ? 'toboggan' : this.crust() ? 'crust' : WINTER.deepSnow(this) ? (WINTER.roadHome(this) ? 'path' : 'deep') : 'far';
  }
  /** #147: a long haul gets a line in the log (in words: never the minutes). `way`: what it was like when you set out. */
  hauled(extra: number, way: ReturnType<Game['wayHome']>) {
    if (extra < B.HAUL_NOTE) return;
    this.log(way === 'crust' ? 'A long way back to camp, but the load slides along on top of the crust.'
      : way === 'toboggan' ? 'A long way back to camp, but the toboggan comes along behind you and hardly tugs.'
        : way === 'path' ? 'A long way back to camp, but it is trodden or frozen hard, and bears you and the load.'
          : way === 'deep' ? `You wade home under the load, in to your thighs at every step.${SLED.hasToboggan(this) ? ' The toboggan only ploughs in and sticks: it wants a packed path.' : ''}`
            : snowCover(this.season) > 0.6 ? 'A heavy haul back to camp through the deep snow.' : 'A long drag getting it back to camp.');
  }
  /** Comforts lift morale less each time you lean on them. */
  comfort(key: string, base: number, fade = 0.88) {
    const n = this.s.comfortUses[key] ?? 0;
    this.s.comfortUses[key] = n + 1;
    this.morale(Math.max(1, base * Math.pow(fade, n)));
  }
  /**
   * Mark the map you can see from here as seen (#52): far from rock, sand or the open ice, little
   * in timber, more from high ground, less at night and in snow, rain or a blizzard (sight.ts).
   */
  explore() {
    const n = Math.ceil(this.world.w / FOG_CHUNK), m = Math.ceil(this.world.h / FOG_CHUNK);
    let e = this.s.explored ?? '';
    if (e.length !== n * m) e = '0'.repeat(n * m);
    const x = Math.min(this.world.w - 1, Math.max(0, Math.floor(this.s.x))), y = Math.min(this.world.h - 1, Math.max(0, Math.floor(this.s.y)));
    const seen = revealChunks(this.world, x, y, this.sightCond(), (k) => e[k] === '1');
    if (seen.every((k) => e[k] === '1')) { this.s.explored = e; return; }
    const arr = e.split('');
    for (const k of seen) arr[k] = '1';
    this.s.explored = arr.join('');
  }
  /** What you can see by right now (#52): the light, the weather and your burning fires. */
  sightCond() {
    const fires = this.s.structures.filter((st) => st.type === 'campfire' && st.built && st.fuel > 0);
    const dark = darkness(this.day, this.hour);
    return { dark: DEEP.brightMoon(this) ? Math.min(dark, B.MOON_SIGHT) : dark, weather: this.climate.weather, fires, blind: (this.s.snowBlindMin ?? 0) > 0 };
  }
  isExplored(tx: number, ty: number): boolean {
    const n = Math.ceil(this.world.w / FOG_CHUNK);
    return (this.s.explored ?? '')[Math.floor(ty / FOG_CHUNK) * n + Math.floor(tx / FOG_CHUNK)] === '1';
  }

  /** A win that keeps you going for a while. */
  lift(minutes: number) { this.s.resolveMin = Math.max(this.s.resolveMin, minutes); }
  /** A hard knock while already low digs the hole deeper. */
  setback() {
    const v = this.s.survivor;
    if (v.morale < 40) { this.morale(-3); this.log('It\'s one thing after another out here.', 'warn'); }
  }
  morale(d: number) {
    const v = this.s.survivor;
    v.morale = clamp(v.morale + d, 0, 100);
  }
  /** Injuries are likelier in the dark and when you're weak. */
  injuryOdds(p: number): number {
    return p * (this.inDark() ? B.DARK_INJURY : 1) * (this.lostPct() >= 0.15 ? B.THIN_INJURY : 1);
  }
  maybeBurn(p: number) {
    if ((this.s.burnMin ?? 0) <= 0 && this.rng.chance(this.injuryOdds(p))) {
      this.s.burnMin = 2 * 1440;
      this.log('A log rolled and you burned your hand. Work will be slower until it heals. First aid helps.', 'bad');
      this.event('burned a hand');
    }
  }
  maybeCut(p: number) {
    if (this.s.survivor.cut < 0 && this.rng.chance(this.injuryOdds(p))) {
      this.s.survivor.cut = 0;
      this.log('You slipped and cut your hand. Clean and dress it with the first-aid kit.', 'bad');
    }
  }

  /** Minutes of game time still allowed right now, or Infinity. */
  timeLeft(): number {
    return this.maxMinute === null ? Infinity : Math.max(0, this.maxMinute - this.s.minute);
  }

  /** The job by this id and label as it stands here right now, if it's on offer. The way a replay finds an 'a' or 'h' input. */
  private offered(id: string, label: string): Action | undefined {
    const it = (o: Action) => o.id === id && o.label === label;
    const a = this.actionsHere().find(it) ?? this.craftOptions().find(it);
    return a && !a.disabled ? a : undefined;
  }
  /**
   * Does that job; false if it isn't on offer. The clock runs under an open menu, so an action picked from one can be
   * out of date: gone (the coals died), or slower than it says (dark has fallen, spirits have sunk). The log only has
   * the id and the label, and a replay does the job as it is at that minute, so that's the one to do here too, or an
   * honest run fails the replay check.
   */
  perform(id: string, label: string): boolean {
    const a = this.offered(id, label);
    if (a) (a.go ?? a.run)();
    return !!a;
  }
  /** Picked from a menu that stood open till it was no longer so: say it, rather than do nothing without a word. */
  private tooLate() { if (!this.s.exit) this.log('Things changed while you thought it over. Have another look.', 'warn'); }

  /**
   * Wraps an action so time passes before its effect. `once` names a once-a-day thing, ticked off as it begins: it counts
   * for the evening you're in, and one that runs on past midnight doesn't use up the next evening's.
   */
  act(id: string, label: string, base: number, activity: number, effect: () => void, disabled?: string, once?: string): Action {
    const minutes = this.dur(base);
    if (!disabled && minutes > this.timeLeft()) disabled = 'Not enough time left in the challenge';
    return {
      id, label, minutes, activity, disabled,
      run: () => { if (!disabled && !this.atLimit() && !this.perform(id, label)) this.tooLate(); },
      go: () => {
        this.outside(['a', id, label, this.s.x, this.s.y], () => {
          if (once) this.s.dayFlags.used.push(once);
          this.s.busyTill = this.s.minute + minutes;
          const done = this.advance(minutes, activity);
          if (this.s.exit) return;
          if (done < minutes) { this.log('You ran out of time before finishing.', 'warn'); this.s.rng = this.rng.state; return; }
          effect();
          this.boredom(id);
          WEAR.worked(this, id); // #292
          this.s.rng = this.rng.state;
        });
      },
    };
  }

  /** Doing the same chore over and over wears on you (issue #10). */
  boredom(id: string) {
    if (!CHORES.has(id)) return;
    const reps = (this.s.dayFlags.reps ??= {});
    const n = (reps[id] = (reps[id] ?? 0) + 1);
    if (n <= B.BOREDOM_FREE) return;
    this.morale(B.BOREDOM_MORALE);
    if (n === B.BOREDOM_FREE + 1) this.log('The same chore again. The days are starting to blur together.', 'warn');
  }

  /** Context actions for whatever is around the player. */
  actionsHere(): Action[] {
    const out: Action[] = [];
    const day = this.season; // berries, frozen ground, snow and ice go by the season (#117: a hard winter runs it early)
    const tools = this.fellTools();
    const dull = 1 + (100 - this.s.gear.edge) / 200; // a dull edge takes up to 50% longer
    const fellBase = (tool: B.FellTool) => B.FELL_MIN[tool] * (this.has('stone') ? 0.8 : 1) * dull;
    /** With two felling tools each tree offers both; the label says what each is good for (#31). */
    const FELL_WHY: Record<B.FellTool, string> = { saw: 'quiet', axe: 'faster', hatchet: 'quieter' };
    const seen = new Set<string>();
    // #147: heavy and bulky loads take longer the further they have to come back to camp.
    const heavy = this.haulMinutes('heavy'), bulky = this.haulMinutes('bulky'), way = this.wayHome();

    for (const o of this.objectsNear()) {
      if (seen.has(o.type)) continue;
      seen.add(o.type);
      const from = out.length;
      switch (o.type) {
        case 'snag': {
          // #42: fell the dead snag before it falls on you. Dry, seasoned wood.
          const tool = this.has('axe') ? 'axe' : this.has('saw') ? 'saw' : null;
          out.push(Object.assign(this.act('snag', 'Fell the dead snag (dry firewood, and it can\'t fall on your camp)', B.SNAG_FELL_MIN + heavy, tool === 'axe' ? 3 : 2, () => {
            if (this.amountOf(o) <= 0) { this.log('The storm brought the snag down before you did.', 'warn'); return; } // and its wood with it (camp.ts storm)
            this.deplete(o);
            LOAD.bring(this, true, { log: B.SNAG_LOGS, stick: 2 });
            this.s.stats.treesFelled++;
            this.log(`You drop the dead snag where you want it: +${B.SNAG_LOGS} dry logs, +2 sticks.`, 'good');
            this.hauled(heavy, way);
            WILD.felled(this);
          }, tool ? undefined : 'Needs an axe or saw'), { tool: tool ?? undefined, target: { x: o.x, y: o.y } }));
          break;
        }
        case 'spruce':
        case 'birch': {
          const nm = o.type === 'spruce' ? 'spruce' : 'birch';
          const fell = (tool: B.FellTool) => {
            const logs = B.FELL_LOGS[tool];
            const label = tools.length > 1 ? `Fell ${nm} tree with the ${tool} (${logs} logs, ${FELL_WHY[tool]})` : `Fell ${nm} tree`;
            return Object.assign(this.act('fell', label, fellBase(tool) + heavy, B.FELL_WORK[tool], () => {
              this.deplete(o);
              const green = o.type === 'spruce' ? 'green_spruce' : 'green_birch'; // #291
              LOAD.bring(this, true, { [green]: logs, stick: 3, ...(o.type === 'birch' ? { bark: 2 } : { bough: 6 }) }); WOOD.stack(this, green, logs);
              this.s.stats.treesFelled++;
              const wear = B.FELL_DULL[tool];
              this.s.gear.edge = Math.max(0, this.s.gear.edge - wear);
              if (this.s.gear.edge <= 40 && this.s.gear.edge + wear > 40) this.log(`Your ${tool === 'saw' ? 'saw blade' : tool} is getting dull. Sharpen it on a stone.`, 'warn');
              this.maybeCut(B.FELL_CUT[tool] * (this.s.gear.edge < 40 ? 2 : 1));
              this.s.noiseUntil = Math.max(this.s.noiseUntil ?? 0, this.s.minute + B.FELL_NOISE[tool]); YARD.yardNoise(this);
              this.log(`Felled a ${nm}${tool === 'saw' ? ' and sawed it into clean rounds' : ''}: +${logs} green logs, +3 sticks${o.type === 'birch' ? ', +2 bark' : ', +6 boughs'}.`);
              this.hauled(heavy, way);
              WILD.felled(this);
            }), { tool, target: { x: o.x, y: o.y } });
          };
          if (tools.length) for (const tool of tools) out.push(fell(tool));
          else out.push(this.act('fell', `Fell ${nm} tree`, fellBase('axe') + heavy, B.FELL_WORK.axe, () => {}, 'Needs an axe, saw or hatchet'));
          if (o.type === 'spruce') {
            out.push(this.act('boughs', 'Cut spruce boughs', 20 + bulky, 2, () => { LOAD.bring(this, true, { bough: 4 }); this.log('+4 spruce boughs.'); this.hauled(bulky, way); }));
            // #39: no pot needed. Chewing the tips is slow vitamin C, but it's something.
            out.push(this.act('chew', 'Chew fresh spruce tips (vitamin C)', 5, 1, () => {
              MEDICAL.usedRemedy(this, 'chew');
              this.vitamin(B.VITC_CHEW);
              this.log('Sour, resinous and green. Your gums feel a little better.', 'good');
            }, MEDICAL.remedyWait(this, 'chew')));
            out.push(this.act('pitch', 'Collect spruce pitch', 25, 1.5, () => { this.gain('pitch', 1); this.log('+1 lump of spruce pitch. Sticky, and good on a wound.'); }, this.count('pitch') >= 4 ? 'You have plenty of pitch' : undefined));
          }
          else out.push(this.act('bark', 'Peel birch bark', 15, 2, () => { this.gain('bark', 2); this.log('+2 birch bark. Good tinder.'); }));
          // #145: cut a pale blaze into the trunk, a mark to find your way back by.
          const blade = B.BLAZE_BLADES.some((k) => this.has(k));
          out.push(this.act('blaze', `Blaze the ${nm} (a mark to find your way back)`, B.BLAZE_MIN, 1.5, () => {
            const list = (this.s.blazed ??= []);
            if (!list.includes(o.id)) list.push(o.id);
            this.log(`You cut a pale blaze into the ${nm} at eye height. It shows from a long way off.`);
            this.onObjects?.(o.id);
          }, !blade ? 'Needs a knife, hatchet, axe or saw' : this.blazedTree(o.id) ? 'Already blazed' : undefined));
          break;
        }
        case 'deadfall':
          out.push(Object.assign(this.act('deadfall', this.has('hatchet') ? 'Limb and buck deadfall with the hatchet' : 'Gather deadfall', 20 + bulky, 2, () => {
            this.deplete(o);
            // A hatchet limbs and bucks the fallen trunk: always a log, and more sticks.
            const hatchet = this.has('hatchet');
            const sticks = hatchet ? 6 : 4;
            const log = hatchet || this.rng.chance(0.35);
            LOAD.bring(this, true, { stick: sticks, ...(log ? { log: 1 } : {}) });
            this.log(`+${sticks} sticks${log ? ', +1 dry log' : ''}.`);
            this.hauled(bulky, way);
          }), { tool: this.has('hatchet') ? 'hatchet' : undefined, target: { x: o.x, y: o.y } }));
          break;
        case 'bush':
          out.push(this.act('berries', 'Pick berries', 30, 1.5, () => {
            this.deplete(o);
            const k = Math.round(this.rng.range(120, 320));
            this.gain('berries', k);
            this.morale(1);
            this.log(`Picked a handful of berries (${k} cal).`, 'good');
          }, day > 15 ? 'The berries are gone for the year' : undefined));
          break;
        case 'mushroom':
          out.push(this.act('mushrooms', 'Pick mushrooms', 15, 1.5, () => {
            this.deplete(o);
            const k = Math.round(this.rng.range(50, 140));
            this.gain('mushrooms', k);
            this.log(`Picked mushrooms (${k} cal). Some of these might not agree with you.`);
          }, day > 14 ? 'Frozen and rotten' : undefined));
          break;
        case 'cattail':
          out.push(this.act('roots', 'Dig cattail roots', 40, 2, () => {
            this.deplete(o);
            const k = Math.round(this.rng.range(180, 380));
            this.gain('roots', k);
            this.wet(15);
            this.log(`Dug cattail roots (${k} cal). Your feet are wet.`);
          }, day > 21 ? 'The ground is frozen' : undefined));
          break;
        case 'rocks':
          out.push(this.act('stones', 'Gather stones', 20 + bulky, 2.5, () => { this.deplete(o); LOAD.bring(this, true, { stone: 3 }); this.log('+3 stones.'); this.hauled(bulky, way); }));
          break;
      }
      // Tapping a thing in the world opens its own actions (looks only, never replayed).
      for (let i = from; i < out.length; i++) out[i].obj ??= o.id;
    }

    const t = this.tileAt(this.tx, this.ty);
    if (t === Tile.Forest || t === Tile.Bog) {
      const deep = snowCover(day) > 0.6;
      out.push({ ...this.act('moss', 'Gather moss', (deep ? 40 : 20) + bulky, 2, () => { LOAD.bring(this, true, { moss: 4 }); this.log('+4 moss for chinking and bedding.'); this.hauled(bulky, way); }), ground: true });
    }
    if (t === Tile.Forest || t === Tile.Meadow || t === Tile.Bog) {
      const blizzard = this.climate.weather === 'blizzard' ? 'Nothing moves in a blizzard' : undefined;
      if (this.has('bow')) {
        const h = this.huntOdds('bow');
        const loud = h.crust ? (h.yard ? 'they break through the crust, you don\'t' : 'the crust is loud underfoot') : '';
        const notes = [h.yard ? 'the moose yard' : h.tracks ? 'fresh tracks' : '', h.light, h.noisy ? 'you\'ve been noisy' : '', h.yard === 'wary' ? 'they have heard you' : '', loud].filter(Boolean).join(', ');
        // #45: the roll uses the odds on the label (the light you set out in), not the light three hours later.
        out.push(this.act('hunt', `Hunt with the bow${notes ? ` (${notes})` : ''}`, h.yard ? B.YARD_HUNT_MIN : B.HUNT_MIN, 2, () => { this.hunt('bow', h); MIND.ranged(this, B.HUNT_MIN); }, blizzard ?? (ARROWS.quiver(this) ? undefined : ARROWS.NO_ARROWS)));
      }
      out.push(...COUNTRY.callAction(this)); // #33
      // The slingshot: a quick hour after grouse (ptarmigan in winter), easy to fit between chores.
      if (this.has('slingshot')) {
        const h = this.huntOdds('sling');
        const notes = [h.light, h.noisy ? 'you\'ve been noisy' : '', h.crust ? 'the crust is loud underfoot' : ''].filter(Boolean).join(', ');
        out.push(this.act('sling', `Hunt small game with the slingshot${notes ? ` (${notes})` : ''}`, B.SLING_MIN, 1.5, () => { this.hunt('sling', h); MIND.ranged(this, B.SLING_MIN); }, blizzard));
      }
    }
    out.push(...ARROWS.seekAction(this), ...CARCASS.carcassActions(this), ...WEAR.wearActions(this), ...FROZEN.tuckActions(this), ...LOAD.loadActions(this)); // #290, #295, #296, #292, #294, #293
    // A kill too big to carry in one go.
    const cc = this.s.carcass;
    if (cc && !cc.whole && cc.kcal > 0 && Math.hypot(cc.x + 0.5 - this.s.x, cc.y + 0.5 - this.s.y) <= 2) {
      // What's left goes on the toboggan if it's more than you'd carry; one load is one trip, with it or without.
      const sled = way === 'toboggan' && cc.kcal > B.CARRY_KCAL, trip = way === 'toboggan' ? this.haulMinutes('heavy', true) + (sled ? B.SLED_BUTCHER : 0) : heavy;
      out.push(this.act('haul', `${sled ? 'Butcher and load the toboggan with' : 'Butcher and pack out'} meat from the ${cc.kind} (${num(cc.kcal)} cal left)`, Math.round(60 * CARCASS.stiff(this, cc)) + trip, 3, () => {
        const c2 = this.s.carcass;
        if (!c2) return;
        if (CARCASS.held(this, c2)) {
          this.morale(B.WOLFKILL_SCARE); this.event('was kept off a kill');
          this.log(this.s.raider!.kind === 'wolves' ? `The wolves are on the ${c2.kind}. They lift their heads and look at you, and not one of them moves. You go home the way you came, with nothing.` : `The wolverine is on the ${c2.kind}, flat over it, and the noise that comes out of it is not one you want to walk towards. You go home with nothing.`, 'bad');
          return;
        }
        const k = Math.min(B.CARRY_KCAL * (sled ? B.SLED_LOADS : 1), c2.kcal);
        c2.kcal -= k;
        this.gainGame(c2.kind, k, trip > 0);
        this.log(c2.kcal > 0 ? `Packed ${num(k)} calories of meat. About ${num(c2.kcal)} are still out here.` : `Packed the last ${num(k)} calories of the ${c2.kind}.`, 'good');
        this.hauled(trip, way);
        if (sled) HIDES.sledHauled(this); // #296
        if (c2.kcal <= 0 && !c2.hide) this.s.carcass = null;
        this.onStructures?.();
      }));
    }

    // Water.
    const water = this.waterNear();
    const frozen = this.lakeFrozen();
    const hole = this.iceHoleNear();
    const creek = this.creekNear();
    const creekOpen = creek && iceState(day) !== 'solid';
    if ((water && !frozen) || hole || creekOpen) {
      const src = hole ? 'the ice hole' : (water && !frozen && this.lakeNear()) ? 'the lake' : 'the creek';
      const sip = this.dur(5), fill = this.dur(3); // how long these take, to know the hole was open when you started
      out.push(this.act('drink-raw', `Drink straight from ${src}`, 5, 1, () => {
        if (hole) this.useHoles(sip);
        this.s.survivor.hydration = Math.min(100, this.s.survivor.hydration + 35);
        ALONE.atWater(this); // #287
        if (this.rng.chance(B.RAW_WATER_ILLNESS)) this.sick('Untreated water. Your gut is cramping. Boil it next time.', 2 * 1440);
        else this.log('Cold, clean-tasting water. Probably fine.');
      }));
      if (this.has('pot')) out.push(this.act('fill', `Fill your pot from ${src} (up to 2 L)`, 3, 1, () => {
        if (hole) this.useHoles(fill);
        ALONE.atWater(this);
        const n = Math.min(2, 4 - this.count('lakewater'));
        this.gain('lakewater', n); this.log(`+${n} L of untreated water. Boil it at your fire before drinking.`);
      }, this.count('lakewater') >= 4 ? 'You can only carry 4 L of unboiled water' : undefined));
      const creekOnly = !((water && !frozen) || hole);
      // Steel hooks first, then carved bone hooks (#46), then the spear.
      const bones = this.s.gear.bonehooks ?? 0;
      const hook = !this.has('line') ? null : this.s.gear.hooks > 0 ? 'steel' : bones > 0 ? 'bone' : null;
      const gear = hook ?? (this.count('spear') > 0 ? 'spear' : null);
      const mult = (hook === 'steel' ? 1 : hook === 'bone' ? B.BONE_HOOK_MULT : 0.6) * (creekOnly ? 0.6 : 1);
      const fishMin = this.dur(120);
      // #103: no odds or risks on the label: the hooks you hold, and where you are, that's all.
      const creek = creekOnly ? 'in the creek; ' : '';
      if (gear) out.push(this.act('fish', gear === 'steel'
        ? `Fish with line and hooks (${creek}${this.s.gear.hooks} hook${this.s.gear.hooks === 1 ? '' : 's'} left)`
        : gear === 'bone' ? `Fish with a bone hook (${creek}${bones} bone hook${bones === 1 ? '' : 's'} left)`
          : `Spear fish${creekOnly ? ' in the creek' : ''}`, 120, 1.5, () => { const sat = hole ? WILDLIFE.sitting(this, fishMin) : 0; if (hole) this.useHoles(fishMin); this.fish(mult, hook, sat); }));
      else out.push({ id: 'fish', label: 'Fish', minutes: 0, activity: 1, disabled: this.has('line') ? 'No hooks left. Carve a bone hook or a spear' : 'Needs fishing line or a carved spear', run: () => {} });
    }
    // #43: test the ice from the bank before you trust it. No dice: thin ice always fails the test, solid ice passes.
    const lake = this.lakeNear();
    const ice = iceState(day);
    const brook = !lake && creek && t !== Tile.Creek;
    if (ice !== 'open' && day < B.ICE_SOLID_DAY + B.ICE_TEST_SOLID_DAYS && !this.onIce() && (lake || brook) && this.canWalk(this.tx, this.ty)) {
      const blade = this.has('axe') ? 'axe' : this.has('hatchet') ? 'hatchet' : null;
      out.push(this.act('icetest', 'Test the ice from the bank', B.ICE_TEST_MIN, 1.5, () => {
        if (!blade) this.spend({ stick: 1 });
        const how = blade ? `You chop at the edge with the ${blade}.` : 'You jab a stick down through the edge ice.';
        if (ice === 'thin' && brook) this.log(`${how} It's a skin over running water, and it cracks right across the creek. It won't hold you.`, 'warn');
        else if (ice === 'thin') {
          this.log(`${how} Barely two inches, and it cracks. It won't hold you: every step out there is a gamble.`, 'warn');
        } else this.log(`${how} Solid, a hand's width thick. It'll hold you now.`, 'good');
      }, blade || this.count('stick') > 0 ? undefined : 'Needs an axe, hatchet or a stick'));
    }
    // Thin ice (days 22-26): lie flat on the bank and chop a hole within reach. Risky, but no walk out.
    if (iceState(day) === 'thin' && !this.onIce() && lake && !hole && this.canWalk(this.tx, this.ty)) {
      const tool = this.has('axe') ? 90 : this.has('hatchet') ? 120 : 0;
      out.push(this.act('shorehole', 'Chop a hole from the shore (risky: the shelf ice may give way)', tool || 90, 3, () => {
        if (this.rng.chance(B.SHORE_HOLE_FALL)) {
          this.wet(70);
          this.s.survivor.core = Math.min(this.s.survivor.core, Math.max(this.s.survivor.core - 1.5, 90)); // never warmer than you went in
          this.morale(-6);
          this.log('The shelf ice gives way and you go in to the waist. You haul yourself out soaked. Get to a fire now.', 'bad');
          this.event('went through the shore ice');
          return;
        }
        this.openHole(this.idx(lake.x, lake.y));
        this.log('You chop a hole through the thin ice within arm\'s reach of the bank. Dark water.', 'good');
      }, tool ? undefined : 'Needs an axe or hatchet'));
    }
    const skinned = hole ? null : this.skinnedHoleNear();
    if (skinned !== null) {
      const tool = this.has('axe') || this.has('hatchet');
      out.push(this.act('rechip', `Chip open the frozen-over ice hole${tool ? '' : ' with a pole'}`, B.ICE_RECHIP_MIN * (tool ? 1 : 2.5), 2.5, () => {
        this.openHole(skinned);
        this.log('You chip out the new skin of ice. Dark water again.', 'good');
      }));
    } else if (this.onIce() && !hole) {
      const tool = this.has('axe') ? 60 : this.has('hatchet') ? 100 : 0;
      const [mins, effort, dug] = this.chopping(tool || 60);
      out.push(this.act('icehole', 'Chop an ice hole', mins, effort, () => {
        this.openHole(this.idx(this.tx, this.ty));
        this.log(dug ? `${dug} You chop through it to dark water.` : 'You chopped through the ice to dark water.', 'good');
      }, tool ? undefined : 'Needs an axe or hatchet'));
    }
    // #37: standing over your net with another hole in reach, you can still chop the one the net needs.
    const here = this.idx(this.tx, this.ty);
    // The same for a net set in the creek, once that freezes too: nobody cuts a hole there for anything else.
    const creekIce = t === Tile.Creek && ice === 'solid';
    if ((creekIce || (this.onIce() && (hole || skinned !== null))) && !this.s.iceHoles.includes(here) && this.s.structures.some((st) => st.type === 'gillnet' && this.idx(st.x, st.y) === here)) {
      const tool = this.has('axe') ? 60 : this.has('hatchet') ? 100 : 0;
      const [mins, effort, dug] = this.chopping(tool || 60);
      out.push(this.act('icehole', 'Chop an ice hole above your net', mins, effort, () => {
        this.openHole(here);
        this.log(`${dug ? `${dug} ` : ''}You chopped through the ice right above your net. You can work it from here.`, 'good');
      }, tool ? undefined : 'Needs an axe or hatchet'));
    }

    out.push(...COUNTRY.beaverActions(this)); // #24
    out.push(...COUNTRY.wolfKillActions(this)); // #41
    // Something worth a photo.
    out.push(...CAMERA.cameraActions(this));

    // Structures.
    // Nearest first. Two of a kind in reach (two fires, two snares) offer the same rows, and a replay runs the
    // first row with that id and label, so the farther one's copies are left out: what you pick is what replays (#108).
    const rows = new Set(out.map((a) => a.id + '|' + a.label));
    const reach = this.structuresNear();
    // Owner, Dec 16: the shelter you're in, and its fire, are in reach from anywhere in it.
    const home = this.shelterHere();
    if (home) for (const st of [home, ...this.firesOf(home)]) if (!reach.includes(st)) reach.push(st);
    for (const st of reach) for (const a of this.structureActions(st)) {
      const k = a.id + '|' + a.label;
      if (rows.has(k)) continue;
      rows.add(k);
      a.st ??= st.id;
      out.push(a);
    }
    const shelter = this.shelterHere();
    if (shelter && this.stormy()) out.push(this.waitAction());
    // Cards need no fire: a game of solitaire anywhere you have shelter or a fire, storm days included.
    const fire = this.fireNear(3.2);
    if (this.has('cards') && !this.s.dayFlags.used.includes('cards') && (shelter || fire)) {
      out.push(this.act('cards', `Play solitaire ${shelter ? 'in your shelter' : 'by the fire'}`, 30, 1, () => {
        this.comfort('cards', 8); this.log('You win a game of solitaire. Small victories.', 'good');
      }, undefined, 'cards'));
    }
    out.push(...CARVE.carveAction(this), ...CARVE.talkAction(this)); // #89, #90
    out.push(...SLED.tobogganAction(this), ...COUNTRY.lampAction(this)); // #72
    out.push(WINTER.coatAction(this)); // #77

    return out;
  }

  /**
   * Sit tight in your shelter while the weather is bad (owner, Dec 13). Time passes awake; you
   * stop early if you get cold or thirsty, or if the shelter stops sheltering you.
   */
  waitAction(): Action {
    const w = this.climate.weather;
    const label = `Wait out the ${w === 'wind' ? 'wind' : w} in your shelter`;
    const left = this.timeLeft();
    const disabled = !this.shelterHere() ? 'Step into your shelter first' : left < 1 ? 'Not enough time left in the challenge'
        : this.s.survivor.core < B.WAIT_COLD ? 'Too cold to sit still: warm up first'
        : this.s.survivor.hydration < B.WAIT_THIRST ? 'Drink something first' : undefined;
    return {
      id: 'wait', label, minutes: B.WAIT_MIN, activity: 1, disabled,
      run: () => { if (!disabled && !this.atLimit() && !this.perform('wait', label)) this.tooLate(); },
      go: () => {
        this.outside(['a', 'wait', label, this.s.x, this.s.y], () => {
          const v = this.s.survivor;
          let done = 0, why = '';
          for (; done < B.WAIT_MIN; done++) {
            if (this.s.exit || this.atLimit()) break;
            if (v.core < B.WAIT_COLD) { why = 'You are getting too cold to sit still.'; break; }
            if (v.hydration < B.WAIT_THIRST) { why = 'You need a drink.'; break; }
            if (!this.shelterHere()) { why = 'Your shelter is gone.'; break; }
            const quiet = !this.shelterHere()!.rumble;
            this.step(1, false);
            if (quiet && this.shelterHere()?.rumble) { why = 'You are on your feet, listening to the chimney.'; done++; break; } // #298
          }
          this.s.rng = this.rng.state;
          if (this.s.exit) return;
          // Cooped up: each wait the same day weighs more, and more again when the storm runs on for days (#29).
          let fever = '';
          if (done >= 30) {
            const reps = (this.s.dayFlags.reps ??= {});
            const n = reps.wait = (reps.wait ?? 0) + 1;
            this.morale(B.WAIT_CONFINED[Math.min(n, B.WAIT_CONFINED.length) - 1] * ((this.s.stormDays ?? 0) >= 2 ? B.WAIT_STORM_RUN : 1));
            fever = n === 1 ? ' Being shut in wears on you.' : ' The walls are closing in.';
          }
          this.log(why ? `${why} ${done < 45 ? 'You barely sat down.' : 'You waited a while.'}${fever}` : `You sat out the worst of the ${w === 'wind' ? 'wind' : w} under cover.${fever}`, why ? 'warn' : undefined);
        });
      },
    };
  }

  wet(n: number) { this.s.survivor.wetness = Math.min(100, this.s.survivor.wetness + n); }
  sick(text: string, minutes = 1440) {
    this.s.survivor.illnessMin = Math.max(this.s.survivor.illnessMin, minutes);
    this.s.survivor.hydration = Math.max(0, this.s.survivor.hydration - 15);
    this.morale(-8);
    this.log(text, 'bad');
    this.event('got sick');
  }

  fishRate(...a: Rest<typeof WILDLIFE.fishRate>): number { return WILDLIFE.fishRate(this, ...a); }

  fish(...a: Rest<typeof WILDLIFE.fish>) { return WILDLIFE.fish(this, ...a); }

  landFish(...a: Rest<typeof WILDLIFE.landFish>) { return WILDLIFE.landFish(this, ...a); }

  huntOdds(...a: Rest<typeof WILDLIFE.huntOdds>): WILDLIFE.HuntOdds { return WILDLIFE.huntOdds(this, ...a); }

  hunt(...a: Rest<typeof WILDLIFE.hunt>) { return WILDLIFE.hunt(this, ...a); }

  /** Hands-on hunting (the 3D game): sets out on the hunt this action offers. If an animal shows, `s.quarry` is set and the shot is yours. */
  stalk(a: Action): void {
    if (a.disabled || !HUNTING.handsOn(a.id)) return;
    const now = this.offered(a.id, a.label); // as it is now, not when the menu opened (perform)
    if (!now) { this.tooLate(); return; }
    const odds = this.huntOdds(HUNTING.weaponOf(a.id)); // as on the label (#45)
    this.outside(['h', a.id, a.label, this.s.x, this.s.y], () => HUNTING.stalk(this, now, odds));
  }
  /** Looses at the animal in front of you, or (null) lets it go. Says what came of it. */
  loose(shot: HUNTING.Shot | null): HUNTING.Outcome | undefined {
    if (!this.s.quarry || !HUNTING.fair(shot)) return undefined;
    return this.outside(['z', shot, this.s.x, this.s.y], () => HUNTING.loose(this, shot));
  }

  structureActions(...a: Rest<typeof CAMP.structureActions>): Action[] { return CAMP.structureActions(this, ...a); }

  strike(): boolean { return TINDER.strike(this); }

  fireActions(...a: Rest<typeof FIRE.fireActions>): Action[] { return FIRE.fireActions(this, ...a); }

  snareOdds(...a: Rest<typeof WILDLIFE.snareOdds>): number { return WILDLIFE.snareOdds(this, ...a); }

  snareActions(...a: Rest<typeof WILDLIFE.snareActions>): Action[] { return WILDLIFE.snareActions(this, ...a); }

  netOdds(...a: Rest<typeof WILDLIFE.netOdds>): number { return WILDLIFE.netOdds(this, ...a); }
  netFrozen(...a: Rest<typeof WILDLIFE.netFrozen>): boolean { return WILDLIFE.netFrozen(this, ...a); }

  netActions(...a: Rest<typeof WILDLIFE.netActions>): Action[] { return WILDLIFE.netActions(this, ...a); }

  tipupActions(...a: Rest<typeof WILDLIFE.tipupActions>): Action[] { return WILDLIFE.tipupActions(this, ...a); }

  setTipup(...a: Rest<typeof WILDLIFE.setTipup>) { return WILDLIFE.setTipup(this, ...a); }

  tipupFlag(...a: Rest<typeof WILDLIFE.tipupFlag>): boolean { return WILDLIFE.tipupFlag(this, ...a); }

  finishBuild(...a: Rest<typeof CAMP.finishBuild>) { return CAMP.finishBuild(this, ...a); }

  /** Minutes until 7 AM. */
  minutesToMorning(): number {
    const h = this.hour;
    return Math.round(h < 7 ? (7 - h) * 60 : (24 - h + 7) * 60);
  }

  sleepAction(minutes?: number): Action {
    const shelter = this.shelterHere();
    const mins = Math.max(1, minutes ?? (this.hour >= 17 || this.hour < 6 ? this.minutesToMorning() : 180));
    const night = minutes === undefined && (this.hour >= 17 || this.hour < 6);
    return {
      id: 'sleep',
      label: night ? `Sleep until morning${shelter ? '' : ' (no shelter nearby)'}` : mins <= 90 ? 'Take a short nap' : 'Take a long nap',
      minutes: mins,
      activity: 1,
      run: () => {
        if (this.atLimit()) return;
        this.outside(['s', minutes ?? null, this.s.x, this.s.y], () => {
          this.wakeReason = null;
          // Two things can come in the same minute and only one wakes you: the other is over by your next sleep.
          this.stormWake = this.fireWake = this.roarWake = this.scorchWake = this.medicWake = this.auroraWake = false;
          this.sleepingNow = true;
          this.bedtime = CABIN.fallAsleep();
          this.s.coatOpen = false; // #77: you do your coat up for bed
          const evening = this.climate.weather;
          if (night) MIND.lieDown(this);
          const bed = this.shelterHere(), aired = !!bed?.vented; // #13: was the quinzhee's air hole open when you lay down?
          const done = this.advance(mins, 1, true);
          this.sleepingNow = false;
          if (this.s.exit) return;
          if (this.wakeReason) this.log(`${this.wakeReason} ${sleptWords(done, night)}`, 'warn');
          else this.log(sleptWords(done, night));
          // #47: the first long sleep that a shelter's site costs you, you feel why.
          const st = this.shelterHere(), told = this.s.log.at(-1);
          if (st && done >= 180) { CAMP.siteHindsight(this, st, evening); if (st === bed) { QZ.slept(this, st, aired); CABIN.woke(this, st, this.bedtime); } }
          ALONE.dream(this, done, !this.wakeReason && this.s.log.at(-1) === told); // #286
        });
      },
    };
  }

  /** Vitamin C in (#39), capped at 100; a stage you climb out of can warn you again later. */
  vitamin(n: number) {
    const v = this.s.survivor;
    v.vitC = Math.min(100, (v.vitC ?? 100) + n);
    if (v.vitC >= 50) v.warned.vitc = false;
  }
  /** #39: [extra work time, extra morale drain a minute] from low vitamin C. */
  scurvy(): readonly [number, number] {
    const c = this.s.survivor.vitC ?? 100;
    for (const [below, work, morale] of B.VITC_STAGES) if (c < below) return [work, morale];
    return [0, 0];
  }
  /** #40: [share absorbed, thirst ×, extra morale drain a minute, how much sooner you tire ×] from too many lean days. */
  leanness(): readonly [number, number, number, number] {
    const n = this.s.leanDays ?? 0;
    for (const [days, absorb, thirst, morale, tired] of B.LEAN_STAGES) if (n >= days) return [Math.max(0.8, absorb), thirst, morale, tired];
    return [1, 1, 0, 1];
  }

  /** Wind exposure of a tile (#42), 0..1. Tiles never change, so it's worked out once per tile. */
  exposureAt(x: number, y: number): number {
    const k = this.idx(x, y);
    let e = this.exposureCache.get(k);
    if (e === undefined) { e = exposureOf((a, b) => this.tileAt(a, b), x, y); this.exposureCache.set(k, e); }
    return e;
  }
  private exposureCache = new Map<number, number>();
  /** #113: how open a site is beyond still air, 0..1. */
  openness(x: number, y: number): number { return Math.max(0, (this.exposureAt(x, y) - B.SITE_STILL) / (1 - B.SITE_STILL)); }

  /** How damp a shelter's ground is (#42), halved by a ground sheet. A cabin has a floor of poles. */
  groundDamp(shelter: Structure): number {
    if (shelter.type === 'cabin' || QZ.isQuinzhee(shelter)) return 0; // poles, or packed snow under the boughs
    return dampOf((a, b) => this.tileAt(a, b), shelter.x, shelter.y) * (this.has('groundsheet') ? B.SHEET_SITE : 1);
  }

  /** Starvation adaptation (#32): the share of normal burn after the weight you've lost. */
  adapted(): number {
    const v = this.s.survivor;
    return 1 - Math.min(B.ADAPT_MAX, B.ADAPT_RATE * Math.max(0, (v.startWeight - v.weight) / v.startWeight));
  }

  /** Rough calories you will burn over the next n minutes (asleep by default). */
  burnEstimate(minutes: number, sleeping = true): number {
    const feels = this.feelsLike(sleeping).temp;
    let burn = B.BURN_PER_ACTIVITY * this.adapted() * (sleeping ? B.SLEEP_BURN : 1.1);
    if (feels < 58) burn *= 1 + Math.min(0.8, (58 - feels) * 0.01);
    return Math.round(burn * minutes);
  }

  buildOptions(...a: Rest<typeof CAMP.buildOptions>): Action[] { return CAMP.buildOptions(this, ...a); }

  buildBlocker(...a: Rest<typeof CAMP.buildBlocker>): string | null { return CAMP.buildBlocker(this, ...a); }

  snareCover(...a: Rest<typeof CAMP.snareCover>): boolean { return CAMP.snareCover(this, ...a); }

  costOf(...a: Rest<typeof CAMP.costOf>): Record<string, number> { return CAMP.costOf(this, ...a); }

  craftOptions(...a: Rest<typeof CAMP.craftOptions>): Action[] { return CAMP.craftOptions(this, ...a); }

  remedyOptions(...a: Rest<typeof MEDICAL.remedyOptions>): Action[] { return MEDICAL.remedyOptions(this, ...a); }

  saltOption(...a: Rest<typeof CAMP.saltOption>): Action[] { return CAMP.saltOption(this, ...a); }

  rawEatWarning(...a: Rest<typeof FOOD.rawEatWarning>): string | null { return FOOD.rawEatWarning(this, ...a); }

  // ---------- Inventory use ----------

  eat(res: string): void { this.outside(['f', res, this.s.x, this.s.y], () => FOOD.eat(this, res)); }

  drink(): void { this.outside(['d', this.s.x, this.s.y], () => FOOD.drink(this)); }

  treat(): void { this.outside(['m', this.s.x, this.s.y], () => MEDICAL.treat(this)); }

  canTreat(...a: Rest<typeof MEDICAL.canTreat>): boolean { return MEDICAL.canTreat(this, ...a); }

  /** Real time ticking while the player walks or stands around. */
  realTick(gameMinutes: number, walking: boolean) {
    // Time passing while you stand or walk counts from the middle of your tile (and so does the rest of a hunt it
    // ends), so the replay only needs the tile and back-to-back ticks on one tile fold into one input.
    const { x, y } = this.s, tx = this.tx, ty = this.ty;
    this.s.x = tx + 0.5; this.s.y = ty + 0.5;
    try { this.outside(['t', gameMinutes, walking ? 1 : 0, tx, ty], () => this.advance(gameMinutes, walking ? WINTER.walkEffort(this) : 1.1)); } // #104: breaking trail is hard work
    finally { this.s.x = x; this.s.y = y; }
  }
}

/** Repetitive chores that get boring. */
const CHORES = new Set(['fell', 'deadfall', 'boughs', 'bark', 'moss', 'stones', 'fish', 'work', 'pitch']);

function capitalize(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1); }

// #84: words, not numbers, for what the log says about the cold, sleep and your body.
/** How cold the air or the day is, in words (°F in, never shown). */
export function coldWord(t: number): string {
  return t >= 55 ? 'mild' : t >= 42 ? 'cool' : t >= 33 ? 'raw' : t >= 20 ? 'freezing' : t >= 0 ? 'bitterly cold' : 'brutally cold';
}
const WEATHER_WORD: Record<string, string> = { clear: 'clear', overcast: 'grey', rain: 'raining', snow: 'snowing', wind: 'windy', blizzard: 'a blizzard blowing' };
export const weatherWord = (w: string) => WEATHER_WORD[w] ?? w;
function sleptWords(done: number, night: boolean): string {
  if (night) return done >= 360 ? 'You slept through the night.' : done >= 120 ? 'You got some sleep.' : 'You barely slept.';
  return done >= 150 ? 'You slept a long while.' : done >= 45 ? 'You dozed a while.' : 'You barely closed your eyes.';
}
/** The journal's line about your body, from the share of your weight you've lost. */
export function bodyWords(lostFrac: number): string {
  return lostFrac < 0.03 ? 'Your clothes fit like the day you came.' : lostFrac < 0.08 ? 'Your clothes are getting looser.'
    : lostFrac < 0.14 ? 'Your belt is down a notch or two.' : lostFrac < 0.2 ? 'You can count your ribs.' : 'You are wasting away.';
}
export function spiritWords(morale: number): string {
  return morale >= 70 ? 'Your spirits are good.' : morale >= 45 ? 'You are holding up.' : morale >= 25 ? 'It is getting hard to keep going.' : 'You are in a dark place.';
}

export { phaseOf, sunTimes, iceState, snowCover, darkness };

import { Rng, clamp, hash2, hashString } from './rng';
import {
  airTemp, dayClimate, dayOf, hourOf, iceState, phaseOf, sunTimes, windChill, snowCover, darkness,
} from './climate';
import { World, WorldObject, Tile, idx, inBounds, isWater, MAP_W, MAP_H } from './world';
import { FISH, FISH_KCAL_PER_LB, RECIPES, RESOURCES, Recipe, SHELTER_TYPES, recipe } from './data';

import {
  SAVE_VERSION, START_MINUTE, STOMACH_MAX, KCAL_PER_LB, FOG_CHUNK, fillDefaults, migrateSave, newGame, hashSeed, worldFor,
} from './state';
import type { ExitKind, Exit, Survivor, Structure, LogEntry, Stats, GameState, Action, Activity } from './state';

/** A stream of random numbers in [0,1). */
type Roll = () => number;
import * as B from './balance';

export { SAVE_VERSION, START_MINUTE, STOMACH_MAX, FOG_CHUNK, migrateSave, newGame, hashSeed, worldFor };
export type { ExitKind, Exit, Survivor, Structure, LogEntry, Stats, GameState, Action, Activity };


export class Game {
  s: GameState;
  world: World;
  rng: Rng;
  private objIndex = new Map<number, WorldObject[]>();
  /** Listeners for UI (log entries and state changes). */
  onLog: ((e: LogEntry) => void) | null = null;
  onExit: ((e: Exit) => void) | null = null;
  onDay: ((day: number) => void) | null = null;
  onStructures: (() => void) | null = null;
  onObjects: ((id: number) => void) | null = null;
  /** Notable moments worth telling the other players about. */
  onPublic: ((text: string) => void) | null = null;
  /** Time can't pass beyond this minute (challenge pace limit or week end). */
  maxMinute: number | null = null;

  constructor(state: GameState) {
    this.s = state;
    fillDefaults(state);
    this.explore();
    this.world = worldFor(state.seed);
    this.rng = new Rng(state.rng);
    for (const o of this.world.objects) {
      const k = idx(o.x, o.y);
      const list = this.objIndex.get(k);
      if (list) list.push(o); else this.objIndex.set(k, [o]);
    }
    if (state.log.length === 0) this.intro();
  }

  // ---------- Queries ----------

  get day(): number { return dayOf(this.s.minute); }
  get hour(): number { return hourOf(this.s.minute); }
  get climate() { return dayClimate(this.s.seed, this.day); }
  get air(): number { return airTemp(this.s.seed, this.s.minute); }
  has(kitId: string): boolean { return this.s.kit.includes(kitId); }
  count(res: string): number { return Math.floor(this.s.inv[res] ?? 0); }
  tileAt(x: number, y: number): Tile {
    if (!inBounds(x, y)) return Tile.Rock;
    return this.world.tiles[idx(x, y)] as Tile;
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
        const list = this.objIndex.get(idx(this.tx + dx, this.ty + dy));
        if (!list || !inBounds(this.tx + dx, this.ty + dy)) continue;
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
      .filter((st) => Math.hypot(st.x + 0.5 - this.s.x, st.y + 0.5 - this.s.y) <= radius)
      .sort((a, b) => Math.hypot(a.x + 0.5 - this.s.x, a.y + 0.5 - this.s.y) - Math.hypot(b.x + 0.5 - this.s.x, b.y + 0.5 - this.s.y));
  }
  /** Where a net goes from here: deep water if it's within reach. */
  netSpot(): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = this.tx + dx, y = this.ty + dy;
        if (!inBounds(x, y) || !isWater(this.tileAt(x, y))) continue;
        if (!best || this.tileAt(x, y) === Tile.Deep) best = { x, y };
      }
    return best;
  }
  waterNear(): { x: number; y: number } | null {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = this.tx + dx, y = this.ty + dy;
        if (inBounds(x, y) && isWater(this.tileAt(x, y))) return { x, y };
      }
    return null;
  }
  lakeFrozen(): boolean { return iceState(this.day) !== 'open'; }
  /** The creek runs fast and stays open until the deep freeze. */
  creekNear(): boolean {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) if (this.tileAt(this.tx + dx, this.ty + dy) === Tile.Creek) return true;
    return false;
  }
  iceHoleNear(): boolean {
    return this.s.iceHoles.some((h) => Math.hypot((h % MAP_W) + 0.5 - this.s.x, Math.floor(h / MAP_W) + 0.5 - this.s.y) <= 1.6);
  }
  onIce(): boolean {
    const t = this.tileAt(this.tx, this.ty);
    return (t === Tile.Deep || t === Tile.Water) && this.lakeFrozen();
  }

  canWalk(x: number, y: number): boolean {
    if (!inBounds(x, y)) return false;
    const t = this.tileAt(x, y);
    if (t === Tile.Deep || t === Tile.Water) return this.lakeFrozen();
    return true;
  }

  /** Walking speed in tiles per real second. */
  walkSpeed(): number {
    let sp = 3.2;
    const t = this.tileAt(this.tx, this.ty);
    if (t === Tile.Bog || t === Tile.Creek) sp *= 0.6;
    if (t === Tile.Rock) sp *= 0.8;
    const snow = snowCover(this.day);
    if (snow > 0.3 && this.count('snowshoes') < 1) sp *= 1 - (snow - 0.3) * 0.6;
    if (this.s.survivor.sprainMin > 0) sp *= 0.55;
    if (this.s.survivor.fatigue > 85) sp *= 0.75;
    if (this.s.survivor.core < 95) sp *= 0.8;
    sp /= 1 + (this.hungerSlow() - 1) * 0.5;
    return sp;
  }

  shelterHere(): Structure | null {
    let best: Structure | null = null;
    for (const st of this.structuresNear(2.3)) {
      if (!st.built || !SHELTER_TYPES.includes(st.type)) continue;
      if (!best || (recipe(st.type).warmth ?? 0) > (recipe(best.type).warmth ?? 0)) best = st;
    }
    return best;
  }
  fireNear(radius: number): Structure | null {
    return this.structuresNear(radius).find((st) => st.type === 'campfire' && st.built && st.fuel > 0) ?? null;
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
      if (this.has('shovel') && snowCover(this.day) > 0.4) { t += 5; parts.push('snow banking +5'); }
    } else {
      const wc = windChill(c.weather);
      if (wc) { t += wc; parts.push(`wind ${wc}`); }
    }
    const fire = this.fireNear(3.2);
    if (fire) {
      const d = Math.hypot(fire.x + 0.5 - this.s.x, fire.y + 0.5 - this.s.y);
      const bonus = d <= 1.6 ? 35 : 16;
      t += bonus;
      parts.push(`fire +${bonus}`);
    } else if (shelter && (shelter.warmUntil ?? 0) > this.s.minute) {
      const hold = B.SHELTER_HOLD[shelter.type]?.[1] ?? 0;
      if (hold) { t += hold; parts.push(`held heat +${hold}`); }
    }
    t += 15; // clothing layers
    parts.push('clothing +15');
    if (!shelter && !fire && darkness(this.day, this.hour) > 0.5) { t -= 6; parts.push('open sky -6'); }
    const wetPenalty = Math.round(this.s.survivor.wetness * 0.2);
    if (wetPenalty > 0) { t -= wetPenalty; parts.push(`wet -${wetPenalty}`); }
    if (sleeping) {
      let s = 0;
      if (this.has('bag')) s += 18;
      if (this.has('blanket')) s += 10;
      if (this.has('pad')) s += 8;
      else if (!shelter) { s -= 6; } // cold ground
      if (this.has('groundsheet')) s += 4;
      if (shelter) s += 6; // bough bedding
      t += s;
      if (s) parts.push(`bedding +${s}`);
    }
    return { temp: t, parts };
  }

  /** Shelter warmth, less for snow load and gaps in the chinking. */
  shelterWarmth(st: Structure): number {
    return Math.round((recipe(st.type).warmth ?? 0) * (1 - (st.wear ?? 0) / 250));
  }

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
  /** Working in the dark with no fire to see by. */
  inDark(): boolean {
    return darkness(this.day, this.hour) > 0.5 && !this.fireNear(3.2);
  }
  /** Fog chunk index for a tile. */
  chunkOf(x: number, y: number): number {
    return Math.floor(y / FOG_CHUNK) * Math.ceil(MAP_W / FOG_CHUNK) + Math.floor(x / FOG_CHUNK);
  }
  /**
   * Shared luck (issue #14): every player on this seed gets the same rolls for the Nth attempt
   * of the same kind, on the same day, at the same place. Your slot and other actions don't matter.
   */
  private shared(tag: string, loc: number): Roll {
    const L = (this.s.luck ??= {});
    const key = `${tag}:${loc}`;
    const n = L[key] ?? 0;
    L[key] = n + 1;
    const base = hash2(hash2(hash2(this.s.seed, hashString(tag)), this.day * 65536 + loc), n);
    let i = 0;
    return () => hash2(base, i++) / 4294967296;
  }
  /** Are there fresh big-game tracks in this chunk today (same for everyone on the seed)? */
  tracksIn(chunk: number, day = this.day): boolean {
    if (day >= 36) return false;
    return hash2(hash2(this.s.seed, 0x7a11c), chunk * 64 + Math.floor(day / 2)) / 4294967296 < B.TRACK_DENSITY;
  }
  /** Rough odds in words. */
  static odds(p: number): string {
    return p >= 0.35 ? 'good' : p >= 0.2 ? 'fair' : p >= 0.1 ? 'slow' : 'poor';
  }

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
  private event(text: string) {
    this.s.dayFlags.events.push(text);
  }

  private intro() {
    const c = this.climate;
    this.log(`The floatplane drops you on the shore and banks away. Day 1. ${Math.round(this.air)} °F and ${c.weather}.`);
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

  private wakeReason: string | null = null;
  private stormWake = false;
  private sleepingNow = false;
  private wakeCheck(): boolean {
    const v = this.s.survivor;
    if (this.stormWake) { this.stormWake = false; this.wakeReason = 'The wind tears your shelter apart around you. You are out in the open.'; return true; }
    if (v.core < 94.5) { this.wakeReason = 'You wake up shivering. Too cold to sleep.'; return true; }
    if (v.hydration < 3) { this.wakeReason = 'You wake up parched.'; return true; }
    if (v.morale < 25 && this.rng.chance(0.0015)) { this.wakeReason = 'You lie awake thinking about home.'; return true; }
    return false;
  }

  private step(activity: Activity, sleeping: boolean) {
    const s = this.s;
    const v = s.survivor;
    s.minute++;
    const day = this.day;
    if (day !== s.lastDay) this.newDay(day);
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
        const hold = B.SHELTER_HOLD[cover.type];
        if (hold) cover.warmUntil = s.minute + hold[0];
      }
      st.fuel = Math.max(0, st.fuel - mult);
      if (st.fuel === 0) {
        st.coals = B.COAL_MIN;
        if (Math.hypot(st.x - this.s.x, st.y - this.s.y) < 6) this.log('Your fire has burned down to coals. You can still cook on them for a while, or blow them back to life.', 'warn');
      }
    }

    // Wetness.
    if (!shelter && (c.weather === 'rain')) v.wetness = Math.min(100, v.wetness + 0.25);
    else if (!shelter && (c.weather === 'snow' || c.weather === 'blizzard')) v.wetness = Math.min(100, v.wetness + 0.08);
    else if (fire) v.wetness = Math.max(0, v.wetness - 0.6);
    else if (shelter) v.wetness = Math.max(0, v.wetness - 0.12);
    else v.wetness = Math.max(0, v.wetness - 0.04);

    // Body heat.
    const comfort = sleeping ? 64 : 58; // a sleeping body makes less heat
    if (feels >= comfort) v.core += (98.6 - v.core) * 0.012;
    else {
      const loss = (comfort - feels) * 0.0005;
      v.core -= loss;
      if (v.core < 97.5) v.core += 0.006; // shivering makes heat, and burns calories
      if (v.core > 98.6) v.core = Math.max(98.6, v.core - 0.01);
    }
    v.core = clamp(v.core, 70, 99.2);

    // Calories.
    let burn = 2.3 * activity;
    if (feels < 58) burn *= 1 + Math.min(0.8, (58 - feels) * 0.01);
    if (v.core < 97.5) burn += 0.5;
    if (sleeping) burn *= 0.85;
    let absorbed = Math.min(v.stomach, v.illnessMin > 0 ? burn * 0.6 : burn);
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
    if (sleeping) thirst *= 0.6;
    v.hydration = clamp(v.hydration - thirst, 0, 100);

    // Fatigue.
    if (sleeping) {
      let q = clamp((feels - 30) / 40, 0.15, 1);
      if (v.morale < 25) q *= 0.6; // restless nights
      v.fatigue = Math.max(0, v.fatigue - 0.22 * q);
    } else v.fatigue = Math.min(100, v.fatigue + 0.06 * (1 + (activity - 1) * 0.25));

    // Morale.
    // Isolation wears on you most in weeks two and three. A recent win takes the edge off.
    let dm = -B.ISOLATION_PER_MIN * B.isolation(day);
    if (s.resolveMin > 0) { s.resolveMin--; dm *= B.RESOLVE_DAMPING; }
    if (v.stomach <= 0) dm -= B.HUNGER_MORALE;
    if (v.core < 97) dm -= 0.01;
    if (v.hydration < 25) dm -= 0.005;
    if (v.illnessMin > 0) dm -= 0.006;
    if (v.cut > 1440) dm -= 0.006;
    if (!sleeping && darkness(day, this.hour) > 0.8 && !fire) dm -= 0.004;
    if (c.weather === 'blizzard' && !shelter) dm -= 0.004;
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
    if (!this.s.frostbite && v.core < 95 && this.air < 5 && !shelter && !fire && this.rng.chance(0.002)) {
      this.s.frostbite = B.FROSTBITE_HEAL_MIN;
      this.log('Your toes have gone white and numb. Frostbite. Keep them warm by the fire and treat them with the first-aid kit.', 'bad');
      this.event('got frostbite');
    }

    // Ailments.
    if (v.illnessMin > 0) { v.illnessMin--; if (v.illnessMin === 0) this.log('Your stomach has settled.', 'good'); }
    if ((s.burnMin ?? 0) > 0) { s.burnMin!--; if (s.burnMin === 0) this.log('The burn on your hand has healed.', 'good'); }
    if (v.sprainMin > 0) { v.sprainMin--; if (v.sprainMin === 0) this.log('Your ankle feels strong again.', 'good'); }
    if (v.cut >= 0) {
      v.cut++;
      if (v.cut === 1440) this.log('The cut on your hand is red and swollen. It is getting infected.', 'warn');
    }

    if (v.stomach < 300 && !v.warned.hungry) { v.warned.hungry = true; this.log('You are almost out of energy. Eat something soon or your body starts burning weight.', 'warn'); }
    if (v.stomach > 800) v.warned.hungry = false;

    // Night visitors, and long evenings alone.
    if (Math.abs(this.hour - 2) < 1 / 120) this.nightEvents();
    if (Math.abs(this.hour - 22) < 1 / 120) this.eveningEvents();

    this.checkExits();
  }

  /** The best shelter over a fire, if any. */
  private coverFor(st: Structure): Structure | null {
    let best: Structure | null = null;
    for (const o of this.s.structures) {
      if (!o.built || !SHELTER_TYPES.includes(o.type) || Math.hypot(o.x - st.x, o.y - st.y) > 1.5) continue;
      if (!best || (recipe(o.type).warmth ?? 0) > (recipe(best.type).warmth ?? 0)) best = o;
    }
    return best;
  }

  private nightEvents() {
    const day = this.day;
    const perishable = ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked'].reduce((a, k) => a + (this.s.inv[k] ?? 0), 0);
    const cache = this.s.structures.find((st) => st.type === 'cache' && st.built);
    const dried = ['fish_dried', 'meat_dried', 'trailmix', 'pemmican', 'bars', 'bannock'].reduce((a, k) => a + (this.s.inv[k] ?? 0), 0);
    if (!cache && dried > 300 && this.rng.chance(0.08)) {
      for (const k of ['fish_dried', 'meat_dried', 'trailmix', 'pemmican', 'bars', 'bannock']) this.s.inv[k] = Math.floor((this.s.inv[k] ?? 0) * 0.85);
      this.morale(-4);
      this.log('Mice got into your food in the night. A raised cache would stop them.', 'bad');
    }
    // Scavengers work on a kill left in the woods.
    const cc = this.s.carcass;
    if (cc) {
      const take = day >= 28 ? 0.4 : 0.25;
      cc.kcal = Math.floor(cc.kcal * (1 - take));
      if (cc.kcal < 500) { this.s.carcass = null; this.log(`Scavengers finished off what was left of the ${cc.kind}.`, 'warn'); }
      else this.log(`${day >= 28 ? 'Wolves' : 'Scavengers'} worked on the ${cc.kind} in the night. About ${cc.kcal.toLocaleString()} calories are left out there.`, 'warn');
      this.onStructures?.();
    }
    // The bear follows its nose: the more fresh meat and fish around camp, the likelier a visit.
    const nearKill = cc && Math.hypot(cc.x - this.s.x, cc.y - this.s.y) < 10 ? cc.kcal * 0.5 : 0;
    const smell = perishable + nearKill;
    if (day < 26 && smell > 700 && !cache && this.rng.chance(Math.min(0.35, 0.04 + smell / 15000))) {
      const fire = this.s.structures.some((st) => st.type === 'campfire' && st.fuel > 0 && Math.hypot(st.x - this.s.x, st.y - this.s.y) < 4);
      if (!fire && this.rng.chance(0.12)) {
        this.leave('evac', 'A bear came into camp after your food and charged. You hit the SOS button.');
        return;
      }
      for (const k of ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked']) this.s.inv[k] = Math.floor((this.s.inv[k] ?? 0) * 0.35);
      this.s.survivor.morale = Math.max(0, this.s.survivor.morale - 15);
      this.log('A bear raided your camp in the night and got most of your fresh food. A food cache or salt-curing would keep it safe.', 'bad');
      this.event('a bear raided camp');
      this.onPublic?.(`had their camp raided by a bear on day ${day}`);
    } else if (day >= 28 && this.rng.chance(0.12)) {
      // Hungry wolves test your traps and stores.
      const snares = this.s.structures.filter((st) => st.type === 'snare' && st.result !== 'lost');
      if (snares.length && this.rng.chance(0.4)) {
        const sn = snares[Math.floor(this.rng.next() * snares.length)];
        sn.result = 'lost';
        this.log('Wolves tore up one of your snares in the night.', 'bad');
        this.onStructures?.();
      } else if (cache && dried > 0 && this.rng.chance(0.3)) {
        for (const k of ['fish_dried', 'meat_dried']) this.s.inv[k] = Math.floor((this.s.inv[k] ?? 0) * 0.85);
        this.log('Wolves clawed at your cache and pulled down some of the smoked food.', 'bad');
      } else this.log('Wolves howl close by in the dark.', 'warn');
      this.s.survivor.morale = Math.max(0, this.s.survivor.morale - 4);
    }
  }

  /** Long evenings alone get to you, unless you have something to do with your hands (issue #10). */
  private eveningEvents() {
    if (this.day < B.LONELY_NIGHT_FROM || this.s.exit) return;
    const used = this.s.dayFlags.used;
    if (['harmonica', 'cards', 'journal'].some((c) => used.includes(c))) return;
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

  private newDay(day: number) {
    const s = this.s;
    const prev = s.lastDay;
    s.lastDay = day;
    // Journal summary of the day that ended.
    const v = s.survivor;
    const lost = v.startWeight - v.weight;
    const ev = s.dayFlags.events.length ? ` ${capitalize(s.dayFlags.events.join(', '))}.` : '';
    s.journal.push({
      day: prev,
      text: `Ate ${Math.round(s.dayFlags.kcalEaten).toLocaleString()} calories.${ev} Weight ${v.weight.toFixed(1)} lb (down ${lost.toFixed(1)}). Morale ${Math.round(v.morale)}.`,
    });
    s.yesterdayKcal = s.dayFlags.kcalEaten;
    s.dayFlags = { day, used: [], kcalEaten: 0, events: [], reps: {} };
    s.luck = {};
    // Spoilage. Raw meat goes off fastest in the warm.
    const c = this.climate;
    if (c.high > 32) {
      const rate = this.has('salt') ? 0.1 : 0.2;
      for (const [k, def] of Object.entries(RESOURCES)) {
        if (def.food?.spoils && (s.inv[k] ?? 0) > 0) s.inv[k] = Math.floor(s.inv[k] * (1 - rate * (k === 'meat_raw' ? 1.5 : 1)));
      }
      if (s.carcass) s.carcass.kcal = Math.floor(s.carcass.kcal * 0.85);
    }
    // Snow load and gaps in the chinking on big shelters.
    for (const st of s.structures) {
      if (!st.built || (st.type !== 'aframe' && st.type !== 'cabin')) continue;
      const before = st.wear ?? 0;
      st.wear = Math.min(100, before + (c.weather === 'snow' || c.weather === 'blizzard' ? B.WEAR_SNOW : B.WEAR_DAY) * (st.type === 'cabin' ? 0.7 : 1));
      if (before < 40 && st.wear >= 40) this.log(`Snow is piling on your ${recipe(st.type).name.toLowerCase()} and drafts are getting through the gaps. Clear it and re-chink with moss.`, 'warn');
    }
    // Wind knocks down fresh deadfall.
    for (const o of this.world.objects) {
      if (o.type === 'deadfall' && (s.objAmount[o.id] ?? o.amount) < o.amount && this.rng.chance(0.04)) {
        s.objAmount[o.id] = (s.objAmount[o.id] ?? o.amount) + 1;
        this.onObjects?.(o.id);
      }
    }
    // Phase changes.
    if (day === 11) this.log('Snow on the ground this morning. The berries are finished soon.', 'warn');
    if (day === 19) this.log('Skim ice along the shore this morning. The lake will freeze over in a few days. Pull your net and stock up on fish.', 'warn');
    if (day === 22) this.log('Ice is forming on the lake. It is thin and dangerous for a few days. A net set in deep water may keep fishing for a day or two, and with an axe you could chop a hole from the shore.', 'warn');
    if (day === 27) this.log('The lake ice is thick enough to walk on now. Cut a hole to ice fish.', 'good');
    if (day === 31) this.log('Deep winter has arrived.', 'warn');
    // Loneliness milestones.
    const beats: Record<number, string> = {
      7: 'One week alone. You catch yourself talking out loud to the jays.',
      14: 'Two weeks. You can\'t quite remember the sound of a car.',
      21: 'Three weeks. The quiet is getting louder.',
      30: 'A month out here. Some days you forget why you came. Some days you remember.',
    };
    if (beats[day]) { this.log(beats[day], 'warn'); this.morale(B.MILESTONE_MORALE); s.journal.push({ day, text: beats[day] }); }
    // Cabin fever: days stuck inside by snow and blizzards.
    s.stormDays = c.weather === 'snow' || c.weather === 'blizzard' ? (s.stormDays ?? 0) + 1 : 0;
    if (s.stormDays >= 2) { this.morale(B.CABIN_FEVER_MORALE); this.log('Another day pinned down by the snow. Cabin fever is setting in.', 'warn'); }
    const w = c.weather;
    this.log(`Day ${day}. ${capitalize(w)}, high ${c.high} °F, low ${c.low} °F.`);
    if (w === 'blizzard' || w === 'wind') this.storm(w === 'blizzard' ? 0.35 : 0.15);
    if (day >= (s.nextCheckinDay ?? s.lastCheckinDay + 4)) { s.pendingCheckinDay = 0; this.medicalCheckin(); }
    else if (s.pendingCheckinDay && day >= s.pendingCheckinDay) { s.pendingCheckinDay = 0; this.medicalCheckin(true); }
    if (w === 'clear') v.morale = Math.min(100, v.morale + 3);
    this.onDay?.(day);
  }

  private storm(p: number) {
    for (const st of [...this.s.structures]) {
      if (!st.built) continue;
      const weak = st.type === 'leanto' || st.type === 'debris';
      const neglected = (st.type === 'aframe' || st.type === 'cabin') && (st.wear ?? 0) >= B.WEAR_STORM_RISK;
      if ((weak || neglected) && this.rng.chance(p * (neglected ? 0.6 : 1) * (st.lashed ? 0.4 : 1))) {
        st.built = false;
        st.lashed = false;
        st.progress = Math.floor(recipe(st.type).minutes * (neglected ? 0.75 : 0.5));
        st.wear = 0;
        if (st.type === 'leanto') this.s.gear.tarp = Math.max(0, this.s.gear.tarp - B.TARP_PER_STORM);
        this.log(st.type === 'leanto' && this.s.gear.tarp <= 0 ? 'The storm shredded your tarp. The lean-to is finished.' : `The storm tore up your ${recipe(st.type).name.toLowerCase()}. It needs repairs.`, 'bad');
        this.morale(-8);
        this.event(`a storm wrecked the ${recipe(st.type).name.toLowerCase()}`);
        if (this.sleepingNow) this.stormWake = true;
        this.setback();
      } else if (st.type === 'gillnet' && this.rng.chance(p * 0.6)) {
        this.s.structures = this.s.structures.filter((x) => x !== st);
        this.s.gear.nets = 0;
        this.log('The wind and waves ripped your gill net away. You could knot a rough new one from cordage.', 'bad');
        this.morale(-6);
        this.event('lost the gill net to a storm');
        this.setback();
      }
    }
    this.onStructures?.();
  }

  /** Every few days the medics radio in. Enough red flags and they come for you. */
  private medicalCheckin(unscheduled = false) {
    const v = this.s.survivor;
    // An extra check-in doesn't move the regular schedule.
    if (!unscheduled) {
      this.s.lastCheckinDay = this.day;
      this.s.nextCheckinDay = this.day + this.rng.int(B.CHECKIN_MIN_DAYS, B.CHECKIN_MAX_DAYS);
    } else this.log('The radio crackles. The medics are calling for the extra check-in.', 'radio');
    const flags: string[] = [];
    const lost = (v.startWeight - v.weight) / v.startWeight;
    if (lost > 0.17) flags.push(`you've lost ${(lost * 100).toFixed(0)}% of your weight`);
    if (v.illnessMin > 0) flags.push("you're sick");
    if (v.cut > 1440) flags.push('that wound is infected');
    if (this.s.frostbite > 0) flags.push('the frostbite');
    if (v.morale < 15) flags.push("you don't sound like yourself");
    if (v.core < 95) flags.push("you're too cold");
    if (flags.length >= 3 || (flags.length >= 2 && v.warned.checkin)) {
      this.leave('medical', `Medical check-in: ${flags.join(', ')}. The medics decided to pull you.`);
      return;
    }
    if (flags.length) {
      v.warned.checkin = true;
      this.log(`Medic check-in: "We're worried: ${flags.join(', ')}. Get that sorted before the next check-in or we pull you."`, 'radio');
    } else {
      v.warned.checkin = false;
      this.log('Medic check-in: "Vitals look okay. Keep it up out there."', 'radio');
    }
  }

  private checkExits() {
    const v = this.s.survivor;
    if (this.s.exit) return;
    if (v.core < 86) return this.leave('evac', 'Severe hypothermia. You lost the ability to help yourself and the rescue team came in.');
    if (v.core < 92) {
      v.hypoMin++;
      if (v.hypoMin === 180 && !v.warned.hypo) { v.warned.hypo = true; this.log('Medic on the radio: "Your core temperature is dangerously low. Get warm now or we are coming to get you."', 'radio'); }
      if (v.hypoMin >= 300) return this.leave('medical', 'Medical pull: moderate hypothermia lasted too long.');
    } else { v.hypoMin = Math.max(0, v.hypoMin - 2); if (v.core > 96) v.warned.hypo = false; }
    const lostPct = (v.startWeight - v.weight) / v.startWeight;
    if (lostPct >= 0.2 && !v.warned.weight) { v.warned.weight = true; this.log('Medic on the radio: "You have lost 20% of your body weight. At 25% we pull you. We\'ll call tomorrow for an extra check-in."', 'radio'); this.callCheckin(); }
    if (lostPct >= 0.25) return this.leave('medical', `Medical pull: you lost ${(lostPct * 100).toFixed(0)}% of your body weight.`);
    if (v.hydration <= 0) {
      v.dehydMin++;
      if (v.dehydMin === 60) this.log('Medic on the radio: "You are severely dehydrated. Drink now."', 'radio');
      if (v.dehydMin >= 240) return this.leave('medical', 'Medical pull: severe dehydration.');
    } else v.dehydMin = 0;
    if (v.cut >= 4 * 1440) return this.leave('medical', 'Medical pull: an infected wound spread.');
    if (this.s.despairMin >= B.DESPAIR_WARN_MIN && !v.warned.despair) { v.warned.despair = true; this.log('Medic on the radio: "We\'re hearing you\'re in a really dark place. We\'ll call tomorrow to check on you. If it doesn\'t lift, we\'re coming in."', 'radio'); this.callCheckin(); }
    if (this.s.despairMin === 0) v.warned.despair = false;
    if (this.s.despairMin >= B.DESPAIR_PULL_MIN) return this.leave('medical', 'Medical pull: after days at rock bottom, the psych team decided it was time to bring you home.');
  }

  /** A warning books an extra check-in for tomorrow, never in the same minute (issue #10). */
  private callCheckin() {
    const s = this.s;
    if (!s.pendingCheckinDay && (s.nextCheckinDay ?? 0) > this.day + 1) s.pendingCheckinDay = this.day + 1;
  }

  leave(kind: ExitKind, reason: string) {
    if (this.s.exit) return;
    this.s.exit = { kind, reason, minute: this.s.minute };
    this.log(reason, 'bad');
    this.onExit?.(this.s.exit);
  }

  /** Called by the renderer when the player walks onto a new tile. */
  enterTile(x: number, y: number) {
    this.explore();
    this.lookForTracks(x, y);
    const t = this.tileAt(x, y);
    const v = this.s.survivor;
    if (t === Tile.Creek && !this.lakeFrozen()) {
      v.wetness = Math.min(100, v.wetness + 25);
    }
    if ((t === Tile.Water || t === Tile.Deep) && iceState(this.day) === 'thin') {
      if (!v.warned.ice) { v.warned.ice = true; this.log('The ice creaks and flexes under your feet.', 'warn'); }
      if (this.rng.chance(t === Tile.Deep ? 0.03 : 0.012)) {
        this.leave('evac', 'You fell through thin ice. Soaked and freezing, you hit the SOS button.');
      }
    }
    if ((t === Tile.Rock || (t !== Tile.Bog && snowCover(this.day) > 0.5)) && this.rng.chance(0.0015) && v.sprainMin === 0) {
      v.sprainMin = 2 * 1440;
      this.log('You rolled your ankle. Walking will be slow for a couple of days.', 'bad');
    }
    this.s.rng = this.rng.state;
  }

  /** Notice fresh big-game tracks when you walk into a chunk that has them. */
  private lookForTracks(x: number, y: number) {
    const t = this.tileAt(x, y);
    if (t !== Tile.Forest && t !== Tile.Meadow && t !== Tile.Bog) return;
    const chunk = this.chunkOf(x, y);
    const seen = this.s.tracks;
    if (seen && seen.chunk === chunk && seen.day === this.day) return;
    if (!this.tracksIn(chunk)) return;
    this.s.tracks = { chunk, day: this.day };
    const kind = hash2(this.s.seed, chunk) % 4 === 0 ? 'moose' : 'deer';
    this.log(`Fresh ${kind} tracks cross the ground here.${this.has('bow') ? ' A good place to hunt at dawn or dusk, if you keep quiet.' : ''}`, 'good');
  }

  // ---------- Actions ----------

  private dur(base: number): number {
    let m = base;
    if (this.s.survivor.fatigue > 85) m *= 1.5;
    if (this.s.survivor.core < 95) m *= 1.25;
    if (this.s.survivor.morale < 30) m *= 1 + (30 - this.s.survivor.morale) / 60;
    if ((this.s.burnMin ?? 0) > 0) m *= 1.15;
    m *= this.hungerSlow();
    if (this.inDark()) m *= B.DARK_WORK;
    return Math.round(m);
  }

  private gain(res: string, n: number) {
    this.s.inv[res] = (this.s.inv[res] ?? 0) + n;
    if (RESOURCES[res]?.food) this.s.stats.kcalGathered += n;
  }
  private spend(cost: Record<string, number>) {
    for (const [k, n] of Object.entries(cost)) this.s.inv[k] = (this.s.inv[k] ?? 0) - n;
  }
  canAfford(cost: Record<string, number>): boolean {
    return Object.entries(cost).every(([k, n]) => (this.s.inv[k] ?? 0) >= n);
  }
  private deplete(o: WorldObject, n = 1) {
    this.s.objAmount[o.id] = Math.max(0, this.amountOf(o) - n);
    this.onObjects?.(o.id);
  }
  /** Comforts lift morale less each time you lean on them. */
  private comfort(key: string, base: number) {
    const n = this.s.comfortUses[key] ?? 0;
    this.s.comfortUses[key] = n + 1;
    this.morale(Math.max(1, base * Math.pow(0.88, n)));
  }
  /** Mark the map around you as seen (about 10 tiles). */
  explore() {
    const n = Math.ceil(MAP_W / FOG_CHUNK), m = Math.ceil(MAP_H / FOG_CHUNK);
    let e = this.s.explored ?? '';
    if (e.length !== n * m) e = '0'.repeat(n * m);
    const cx = Math.floor(this.s.x / FOG_CHUNK), cy = Math.floor(this.s.y / FOG_CHUNK);
    const arr = e.split('');
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (dx * dx + dy * dy > 6) continue;
      const x = cx + dx, y = cy + dy;
      if (x >= 0 && y >= 0 && x < n && y < m) arr[y * n + x] = '1';
    }
    this.s.explored = arr.join('');
  }
  isExplored(tx: number, ty: number): boolean {
    const n = Math.ceil(MAP_W / FOG_CHUNK);
    return (this.s.explored ?? '')[Math.floor(ty / FOG_CHUNK) * n + Math.floor(tx / FOG_CHUNK)] === '1';
  }

  /** A win that keeps you going for a while. */
  private lift(minutes: number) { this.s.resolveMin = Math.max(this.s.resolveMin, minutes); }
  /** A hard knock while already low digs the hole deeper. */
  private setback() {
    const v = this.s.survivor;
    if (v.morale < 40) { this.morale(-3); this.log('It\'s one thing after another out here.', 'warn'); }
  }
  private morale(d: number) {
    const v = this.s.survivor;
    v.morale = clamp(v.morale + d, 0, 100);
  }
  /** Injuries are likelier in the dark and when you're weak. */
  private injuryOdds(p: number): number {
    return p * (this.inDark() ? B.DARK_INJURY : 1) * (this.lostPct() >= 0.15 ? B.THIN_INJURY : 1);
  }
  private maybeBurn(p: number) {
    if ((this.s.burnMin ?? 0) <= 0 && this.rng.chance(this.injuryOdds(p))) {
      this.s.burnMin = 2 * 1440;
      this.log('A log rolled and you burned your hand. Work will be slower until it heals. First aid helps.', 'bad');
      this.event('burned a hand');
    }
  }
  private maybeCut(p: number) {
    if (this.s.survivor.cut < 0 && this.rng.chance(this.injuryOdds(p))) {
      this.s.survivor.cut = 0;
      this.log('You slipped and cut your hand. Clean and dress it with the first-aid kit.', 'bad');
    }
  }

  /** Wraps an action so time passes before its effect. */
  /** Minutes of game time still allowed right now (pace limit), or Infinity. */
  timeLeft(): number {
    return this.maxMinute === null ? Infinity : Math.max(0, this.maxMinute - this.s.minute);
  }

  private act(id: string, label: string, base: number, activity: number, effect: () => void, disabled?: string): Action {
    const minutes = this.dur(base);
    if (!disabled && minutes > this.timeLeft()) disabled = 'Not enough time left today (pace limit)';
    return {
      id, label, minutes, activity, disabled,
      run: () => {
        if (disabled || this.atLimit()) return;
        const done = this.advance(minutes, activity);
        if (this.s.exit) return;
        if (done < minutes) { this.log('You ran out of time before finishing.', 'warn'); this.s.rng = this.rng.state; return; }
        effect();
        this.boredom(id);
        this.s.rng = this.rng.state;
      },
    };
  }

  /** Doing the same chore over and over wears on you (issue #10). */
  private boredom(id: string) {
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
    const day = this.day;
    const fellTool = this.has('axe') ? 'axe' : this.has('saw') ? 'saw' : this.has('hatchet') ? 'hatchet' : null;
    const dull = 1 + (100 - this.s.gear.edge) / 200; // a dull edge takes up to 50% longer
    const fellBase = (fellTool === 'axe' ? 60 : fellTool === 'saw' ? 75 : 100) * (this.has('stone') ? 0.8 : 1) * dull;
    const seen = new Set<string>();

    for (const o of this.objectsNear()) {
      if (seen.has(o.type)) continue;
      seen.add(o.type);
      switch (o.type) {
        case 'spruce':
        case 'birch': {
          const nm = o.type === 'spruce' ? 'spruce' : 'birch';
          out.push(this.act('fell', `Fell ${nm} tree`, fellBase, 3, () => {
            this.deplete(o);
            this.gain('log', 4); this.gain('stick', 3);
            if (o.type === 'birch') this.gain('bark', 2); else this.gain('bough', 6);
            this.s.stats.treesFelled++;
            this.s.gear.edge = Math.max(0, this.s.gear.edge - B.EDGE_PER_TREE);
            if (this.s.gear.edge <= 40 && this.s.gear.edge + B.EDGE_PER_TREE > 40) this.log('Your blade is getting dull. Sharpen it on a stone.', 'warn');
            this.maybeCut(this.s.gear.edge < 40 ? 0.04 : 0.02);
            this.s.noiseUntil = this.s.minute + 180;
            this.log(`Felled a ${nm}: +4 logs, +3 sticks${o.type === 'birch' ? ', +2 bark' : ', +6 boughs'}.`);
          }, fellTool ? undefined : 'Needs an axe, saw or hatchet'));
          if (o.type === 'spruce') {
            out.push(this.act('boughs', 'Cut spruce boughs', 20, 2, () => { this.gain('bough', 4); this.log('+4 spruce boughs.'); }));
            out.push(this.act('pitch', 'Collect spruce pitch', 25, 1.5, () => { this.gain('pitch', 1); this.log('+1 lump of spruce pitch. Sticky, and good on a wound.'); }, this.count('pitch') >= 4 ? 'You have plenty of pitch' : undefined));
          }
          else out.push(this.act('bark', 'Peel birch bark', 15, 2, () => { this.gain('bark', 2); this.log('+2 birch bark. Good tinder.'); }));
          break;
        }
        case 'deadfall':
          out.push(this.act('deadfall', 'Gather deadfall', 20, 2, () => {
            this.deplete(o);
            this.gain('stick', 4);
            const log = this.rng.chance(0.35);
            if (log) this.gain('log', 1);
            this.log(`+4 sticks${log ? ', +1 log' : ''}.`);
          }));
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
          out.push(this.act('stones', 'Gather stones', 20, 2.5, () => { this.deplete(o); this.gain('stone', 3); this.log('+3 stones.'); }));
          break;
      }
    }

    const t = this.tileAt(this.tx, this.ty);
    if (t === Tile.Forest || t === Tile.Bog) {
      const deep = snowCover(day) > 0.6;
      out.push(this.act('moss', 'Gather moss', deep ? 40 : 20, 2, () => { this.gain('moss', 4); this.log('+4 moss for chinking and bedding.'); }));
    }
    if ((t === Tile.Forest || t === Tile.Meadow || t === Tile.Bog) && (this.has('bow') || this.has('slingshot'))) {
      const h = this.huntOdds();
      const notes = [h.tracks ? 'fresh tracks' : '', h.light, h.noisy ? 'you\'ve been noisy' : ''].filter(Boolean).join(', ');
      out.push(this.act('hunt', `Hunt with the ${this.has('bow') ? 'bow' : 'slingshot'} (${notes ? notes + ', ' : ''}${Game.odds(h.small)})`, 180, 2, () => this.hunt(),
        this.climate.weather === 'blizzard' ? 'Nothing moves in a blizzard' : undefined));
    }
    // A kill too big to carry in one go.
    const cc = this.s.carcass;
    if (cc && Math.hypot(cc.x + 0.5 - this.s.x, cc.y + 0.5 - this.s.y) <= 2) {
      out.push(this.act('haul', `Butcher and pack out meat from the ${cc.kind} (${cc.kcal.toLocaleString()} cal left)`, 60, 3, () => {
        const c2 = this.s.carcass;
        if (!c2) return;
        const k = Math.min(B.CARRY_KCAL, c2.kcal);
        c2.kcal -= k;
        this.gain('meat_raw', k);
        this.log(c2.kcal > 0 ? `Packed ${k.toLocaleString()} calories of meat. About ${c2.kcal.toLocaleString()} are still out here.` : `Packed the last ${k.toLocaleString()} calories of the ${c2.kind}.`, 'good');
        if (c2.kcal <= 0) this.s.carcass = null;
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
      const src = hole ? 'the ice hole' : (water && !frozen) ? 'the lake' : 'the creek';
      out.push(this.act('drink-raw', `Drink straight from ${src}`, 5, 1, () => {
        this.s.survivor.hydration = Math.min(100, this.s.survivor.hydration + 35);
        if (this.rng.chance(B.RAW_WATER_ILLNESS)) this.sick('Untreated water. Your gut is cramping. Boil it next time.', 2 * 1440);
        else this.log('Cold, clean-tasting water. Probably fine.');
      }));
      if (this.has('pot')) out.push(this.act('fill', `Fill your pot from ${src} (up to 2 L)`, 3, 1, () => {
        const n = Math.min(2, 4 - this.count('lakewater'));
        this.gain('lakewater', n); this.log(`+${n} L of untreated water. Boil it at your fire before drinking.`);
      }, this.count('lakewater') >= 4 ? 'You can only carry 4 L of unboiled water' : undefined));
      const creekOnly = !((water && !frozen) || hole);
      const gear = this.has('line') && this.s.gear.hooks > 0 ? 'line' : this.count('spear') > 0 ? 'spear' : null;
      const mult = (gear === 'line' ? 1 : 0.6) * (creekOnly ? 0.6 : 1);
      const odds = Game.odds(this.fishRate() * mult);
      if (gear) out.push(this.act('fish', gear === 'line'
        ? `Fish with line and hooks (${odds}; ${this.s.gear.hooks} hook${this.s.gear.hooks === 1 ? '' : 's'} left, ${Math.round(B.HOOK_SNAG * 100)}% snag risk)`
        : `Spear fish (${odds})`, 120, 1.5, () => this.fish(mult, gear === 'line')));
      else out.push({ id: 'fish', label: 'Fish', minutes: 0, activity: 1, disabled: this.has('line') ? 'No hooks left. Carve a spear' : 'Needs fishing line or a carved spear', run: () => {} });
    }
    // Thin ice (days 22-26): lie flat on the bank and chop a hole within reach. Risky, but no walk out.
    if (iceState(day) === 'thin' && !this.onIce() && water && !hole && this.canWalk(this.tx, this.ty)) {
      const tool = this.has('axe') ? 90 : this.has('hatchet') ? 120 : 0;
      out.push(this.act('shorehole', `Chop a hole from the shore (risky: ${Math.round(B.SHORE_HOLE_FALL * 100)}% the shelf ice gives way)`, tool || 90, 3, () => {
        if (this.rng.chance(B.SHORE_HOLE_FALL)) {
          this.wet(70);
          this.s.survivor.core = Math.max(this.s.survivor.core - 1.5, 90);
          this.morale(-6);
          this.log('The shelf ice gives way and you go in to the waist. You haul yourself out soaked. Get to a fire now.', 'bad');
          this.event('went through the shore ice');
          return;
        }
        this.s.iceHoles.push(idx(water.x, water.y));
        this.onStructures?.();
        this.log('You chop a hole through the thin ice within arm\'s reach of the bank. Dark water.', 'good');
      }, tool ? undefined : 'Needs an axe or hatchet'));
    }
    if (this.onIce() && !hole) {
      const tool = this.has('axe') ? 60 : this.has('hatchet') ? 100 : 0;
      out.push(this.act('icehole', 'Chop an ice hole', tool || 60, 3, () => {
        this.s.iceHoles.push(idx(this.tx, this.ty));
        this.onStructures?.();
        this.log('You chopped through the ice to dark water.', 'good');
      }, tool ? undefined : 'Needs an axe or hatchet'));
    }

    // Structures.
    for (const st of this.structuresNear()) out.push(...this.structureActions(st));

    return out;
  }

  private wet(n: number) { this.s.survivor.wetness = Math.min(100, this.s.survivor.wetness + n); }
  private sick(text: string, minutes = 1440) {
    this.s.survivor.illnessMin = Math.max(this.s.survivor.illnessMin, minutes);
    this.s.survivor.hydration = Math.max(0, this.s.survivor.hydration - 15);
    this.morale(-8);
    this.log(text, 'bad');
    this.event('got sick');
  }

  /** Base chance of a fish per rod session for the season. */
  private fishRate(): number {
    const day = this.day;
    return B.FISH_RATE_BY_PHASE[day <= 10 ? 0 : day <= 21 ? 1 : day <= 30 ? 2 : 3];
  }

  private fish(gearMult: number, hooks = false) {
    const roll = this.shared('fish', this.chunkOf(this.tx, this.ty));
    if (hooks && roll() < B.HOOK_SNAG) {
      this.s.gear.hooks = Math.max(0, this.s.gear.hooks - 1);
      this.log(this.s.gear.hooks ? `A snag took one of your hooks. ${this.s.gear.hooks} left.` : 'A snag took your last hook.', 'warn');
    }
    const p = this.fishRate() * gearMult;
    let caught = 0;
    for (let i = 0; i < 2; i++) if (roll() < p * (i === 0 ? 1 : 0.3)) { this.landFish(roll); caught++; }
    if (!caught) { this.morale(-1); this.log('Two hours of fishing and nothing.'); }
  }

  /** Nets catch mostly smaller fish. */
  private landFish(roll: Roll, fromNet = false) {
    const f = FISH[pickWeighted(FISH.map((x) => (fromNet && x.name === 'pike' ? x.weight / 2 : x.weight)), roll)];
    const span = (f.maxLb - f.minLb) * (fromNet ? 0.6 : 1);
    const lb = Math.round((f.minLb + span * roll()) * 10) / 10;
    const kcal = Math.round(lb * FISH_KCAL_PER_LB);
    this.gain('fish_raw', kcal);
    this.s.stats.fishCaught++;
    if (lb > this.s.stats.biggestFishLb) { this.s.stats.biggestFishLb = lb; this.s.stats.biggestFishName = f.name; }
    const big = lb >= 8;
    // The first fish of the day is a thrill; after that it's food.
    const first = !this.s.dayFlags.used.includes('fish-joy');
    if (first) this.s.dayFlags.used.push('fish-joy');
    this.morale(big ? B.BIG_FISH_MORALE : first ? B.FISH_MORALE : 1);
    if (lb >= 5) this.lift(big ? 1440 : 720);
    this.log(`${fromNet ? 'In the net: a' : 'Caught a'} ${lb} lb ${f.name}! (${kcal.toLocaleString()} cal)`, 'good');
    this.event(`caught a ${lb} lb ${f.name}`);
    if (lb >= 8) this.onPublic?.(`landed a ${lb} lb ${f.name} on day ${this.day}`);
  }

  /** Hunting odds right here, right now (issue #11): tracks, light, weather and noise. */
  huntOdds(): { big: number; small: number; tracks: boolean; light: string; noisy: boolean } {
    const day = this.day;
    const chunk = this.chunkOf(this.tx, this.ty);
    const tracks = this.tracksIn(chunk) || this.tracksIn(chunk, day - 1);
    const { rise, set } = sunTimes(day);
    const h = this.hour;
    const golden = Math.abs(h - rise) < 1.5 || Math.abs(h - set) < 1.5;
    const dark = darkness(day, h) > 0.8;
    const time = dark ? 0.3 : golden ? 1.5 : 0.8;
    const w = this.climate.weather;
    const weather = w === 'snow' ? 1.2 : w === 'wind' ? 0.6 : w === 'rain' ? 0.8 : w === 'blizzard' ? 0 : 1;
    const noisy = this.s.minute < (this.s.noiseUntil ?? 0);
    const quiet = noisy ? 0.5 : 1;
    const bow = this.has('bow');
    const big = bow && day < 36 ? (tracks ? B.BIG_GAME_TRACKS : B.BIG_GAME_NO_TRACKS) * time * weather * quiet : 0;
    const winterBirds = day >= 26 ? 0.05 : 0;
    const small = ((bow ? 0.28 : 0.2) + winterBirds) * Math.sqrt(time * weather * quiet);
    return { big, small, tracks, light: dark ? 'too dark' : golden ? 'good light' : '', noisy };
  }

  private hunt() {
    const day = this.day;
    const odds = this.huntOdds();
    const roll = this.shared('hunt', this.chunkOf(this.tx, this.ty));
    if (roll() < odds.big) {
      const moose = roll() < 0.25;
      const kcal = moose ? 90000 : 32000;
      const kind = moose ? 'moose' : 'deer';
      const now = Math.min(B.CARRY_KCAL, kcal);
      this.gain('meat_raw', now);
      this.s.carcass = { x: this.tx, y: this.ty, kcal: kcal - now, kind };
      this.s.stats.gameCaught++;
      this.morale(30);
      this.lift(3 * 1440);
      this.log(`You took down a ${kind}! You pack out ${now.toLocaleString()} calories of meat. About ${(kcal - now).toLocaleString()} more are still on the carcass: come back for it before the scavengers do, and smoke or salt it fast.`, 'good');
      this.event(`shot a ${kind}`);
      this.onPublic?.(`took down a ${kind} on day ${this.day}`);
      this.onStructures?.();
      return;
    }
    if (roll() < odds.small) {
      const winter = day >= 26;
      const k = Math.round(winter ? 450 + 200 * roll() : 350 + 200 * roll());
      const bird = winter ? 'ptarmigan' : 'grouse';
      this.gain('meat_raw', k);
      this.s.stats.gameCaught++;
      this.morale(5);
      this.log(`Got a ${bird} (${k} cal).`, 'good');
      this.event(`got a ${bird}`);
    } else {
      this.morale(-2);
      this.log('Three hours stalking the woods and nothing to show for it.');
    }
  }

  private structureActions(st: Structure): Action[] {
    const out: Action[] = [];
    const r = recipe(st.type);
    if (!st.built) {
      const left = r.minutes - st.progress;
      const session = Math.min(left, r.session ?? left);
      const shredded = st.type === 'leanto' && this.s.gear.tarp <= 0;
      const lighting = st.type === 'campfire' && left <= 5;
      out.push(this.act('work', lighting ? 'Try lighting the fire again' : `Keep building the ${r.name.toLowerCase()} (${Math.round((st.progress / r.minutes) * 100)}% done)`, session, 3, () => {
        st.progress += session;
        if (st.progress >= r.minutes) this.finishBuild(st);
        else this.log(`${r.name}: ${Math.round((st.progress / r.minutes) * 100)}% done.`);
      }, shredded ? 'Your tarp is shredded' : undefined));
      return out;
    }
    if (st.type === 'campfire') out.push(...this.fireActions(st));
    if (st.type === 'snare') out.push(...this.snareActions(st));
    if (st.type === 'gillnet') out.push(...this.netActions(st));
    if (SHELTER_TYPES.includes(st.type)) {
      if ((st.type === 'aframe' || st.type === 'cabin') && (st.wear ?? 0) >= 25) {
        out.push(this.act('upkeep', `Clear the snow and re-chink with moss (${Math.round(st.wear ?? 0)}% worn, 3 moss)`, 40, 2.5, () => {
          this.spend({ moss: 3 }); st.wear = 0; this.log(`Your ${r.name.toLowerCase()} is snug again.`, 'good');
        }, this.count('moss') < 3 ? 'Needs 3 moss' : undefined));
      }
      if (!st.lashed && st.type !== 'cabin') {
        out.push(this.act('lash', `Lash the ${r.name.toLowerCase()} down against storms (2 cordage)`, 30, 2, () => {
          this.spend({ cordage: 2 }); st.lashed = true; this.log('Lashed down tight. It should ride out the next storm better.', 'good');
        }, this.count('cordage') < 2 ? 'Needs 2 cordage' : undefined));
      }
      if (this.has('journal') && !this.s.dayFlags.used.includes('journal') && this.hour >= 16) {
        out.push(this.act('write', 'Write in your journal', 30, 1, () => {
          this.s.dayFlags.used.push('journal'); this.comfort('journal', 7); this.log('You write about the day and about home. It helps.', 'good');
        }));
      }
    }
    return out;
  }

  /** Light a fire: matches almost never fail; the ferro rod struggles in wet and wind (issue #12). */
  private strike(): boolean {
    const w = this.climate.weather;
    const covered = !!this.shelterHere();
    if (this.s.gear.matches > 0) {
      this.s.gear.matches--;
      if (this.s.gear.matches === 0) this.log('That was your last match. Back to the ferro rod.', 'warn');
      if (w === 'blizzard' && !covered && this.rng.chance(0.1)) { this.log('The wind snuffs the match out.', 'warn'); return false; }
      return true;
    }
    const weather = !covered && (w === 'rain' || w === 'snow' || w === 'blizzard' || w === 'wind') ? 0.3 : 0;
    const wet = this.s.survivor.wetness > 40 ? 0.3 : 0;
    const fail = (weather + wet) * (this.has('ferro2') ? 0.3 : 1);
    if (this.rng.chance(fail)) { this.log(wet ? 'Your hands are too wet and cold. The sparks won\'t take.' : 'The sparks won\'t take in this weather.', 'warn'); return false; }
    return true;
  }

  private fireActions(st: Structure): Action[] {
    const out: Action[] = [];
    const live = st.fuel > 0;
    const coals = !live && (st.coals ?? 0) > 0;
    if (this.count('log') > 0) out.push(this.act('fuel-log', 'Add a log to the fire (+2 h)', 2, 1, () => { this.spend({ log: 1 }); this.maybeBurn(0.01); st.fuel = Math.min(900, st.fuel + 120); st.coals = 0; this.onStructures?.(); }, live || coals ? undefined : 'Get the fire going first'));
    if (live && this.count('log') >= 3) out.push(this.act('bank', 'Bank the fire with 3 logs for the night (+8 h)', 5, 1, () => { this.spend({ log: 3 }); st.fuel = Math.min(900, st.fuel + 480); this.log('You bank the fire with three big logs. It will smoulder for hours.'); this.onStructures?.(); }));
    if (live && this.count('stick') > 0) out.push(this.act('fuel-stick', 'Add sticks to the fire (+35 min)', 1, 1, () => { this.spend({ stick: 1 }); st.fuel = Math.min(900, st.fuel + 35); this.onStructures?.(); }));
    if (coals) {
      out.push(this.act('relight', 'Blow the coals back to life (1 stick)', 2, 1, () => {
        this.spend({ stick: 1 }); st.fuel = 45; st.coals = 0; this.onStructures?.(); this.log('The coals glow and the sticks catch.', 'good');
      }, this.count('stick') < 1 ? 'Needs 1 stick' : undefined));
    } else if (!live) {
      const can = this.count('stick') >= 2 && this.count('bark') >= 1;
      const mins = this.s.gear.matches > 0 ? 5 : 15;
      out.push(this.act('relight', `Relight the fire (${this.s.gear.matches > 0 ? 'match' : 'ferro rod'})`, mins, 1.5, () => {
        this.spend({ stick: 2, bark: 1 });
        if (!this.strike()) return;
        st.fuel = 60; this.onStructures?.(); this.log('The fire catches.', 'good');
      }, can ? undefined : 'Needs 2 sticks and 1 birch bark'));
    }
    if (!live && !coals) return out;
    const slow = coals ? B.COAL_COOK : 1;
    const on = coals ? ' on the coals' : '';
    const rawFish = this.count('fish_raw'), rawMeat = this.count('meat_raw');
    if (rawFish + rawMeat > 0) {
      const kcal = rawFish + rawMeat;
      const mins = Math.max(10, Math.round((kcal / 1000) * (this.has('pan') ? 8 : 15) * slow));
      out.push(this.act('cook', `Cook fish and meat${on} (${kcal.toLocaleString()} cal)`, mins, 1.2, () => {
        // Read what is left now: food can spoil or be stolen while it cooks.
        const fishNow = this.count('fish_raw'), meatNow = this.count('meat_raw');
        const bonus = this.has('pot') ? 1.1 : 1;
        this.s.inv.fish_raw = 0; this.s.inv.meat_raw = 0;
        this.gain('fish_cooked', Math.round(fishNow * bonus));
        this.gain('meat_cooked', Math.round(meatNow * bonus));
        this.comfort('cook', this.has('pan') ? 4 : 2);
        this.log(`Cooked ${(fishNow + meatNow).toLocaleString()} calories of food${bonus > 1 ? ' into a stew' : ''}.`, 'good');
      }));
    }
    if (this.count('flour') > 0) {
      out.push(this.act('bannock', `Bake bannock${on} (500 cal of flour)`, Math.round(25 * slow), 1.2, () => {
        const k = Math.min(500, this.count('flour'));
        this.s.inv.flour -= k; this.gain('bannock', k); this.morale(3); this.log(`Baked bannock (${k} cal). Smells like home.`, 'good');
      }));
    }
    if (this.has('pot')) {
      const carried = this.count('lakewater') >= 1;
      const byLake = (this.waterNear() !== null && !this.lakeFrozen()) || (this.creekNear() && iceState(this.day) !== 'solid') || this.iceHoleNear();
      const snow = snowCover(this.day) > 0.2;
      const src = carried ? 'carried' : byLake ? 'lake' : 'snow';
      const label = src === 'carried' ? 'Boil the lake water you carried' : src === 'lake' ? 'Boil lake water (2 L)' : 'Melt and boil snow (2 L)';
      out.push(this.act('boil', label + on, Math.round((src === 'snow' ? 40 : 25) * slow), 1.2, () => {
        const n = src === 'carried' ? Math.min(2, this.count('lakewater')) : 2;
        if (src === 'carried') this.s.inv.lakewater -= n;
        this.gain('water', n); this.log(`+${n} L of clean water.`);
      }, (carried || byLake || snow) ? (this.count('water') >= 6 ? 'You can only carry 6 L' : undefined) : 'Fill your pot at the lake first'));
      // Field medicine: spruce-needle tea settles the gut (issue #12).
      if (this.s.survivor.illnessMin > 0) {
        out.push(this.act('tea', 'Brew spruce-needle tea for your stomach (1 L water, 2 boughs)', Math.round(30 * slow), 1, () => {
          this.spend({ water: 1, bough: 2 });
          const v = this.s.survivor;
          v.illnessMin = Math.floor(v.illnessMin * 0.6);
          v.hydration = Math.min(100, v.hydration + 20);
          this.morale(2);
          this.log('Bitter, piney and hot. Your stomach eases a little.', 'good');
        }, this.count('water') < 1 || this.count('bough') < 2 ? 'Needs 1 L of clean water and 2 spruce boughs' : undefined));
      }
    }
    if (!live) return out;
    const rack = this.s.structures.find((o) => o.type === 'rack' && o.built && Math.hypot(o.x - st.x, o.y - st.y) <= 3);
    const smokeable = ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked'].reduce((a, k) => a + this.count(k), 0);
    if (rack && smokeable > 0) {
      const batch = Math.min(smokeable, B.SMOKE_BATCH);
      out.push(this.act('smoke', `Smoke a batch on the rack (${batch.toLocaleString()} of ${smokeable.toLocaleString()} cal)`, 240, 1.2, () => {
        // The rack holds one batch: fish first, then meat, cooked before raw.
        let room = B.SMOKE_BATCH, fish = 0, meat = 0;
        for (const k of ['fish_cooked', 'fish_raw', 'meat_cooked', 'meat_raw']) {
          const n = Math.min(room, this.count(k));
          this.s.inv[k] = (this.s.inv[k] ?? 0) - n;
          room -= n;
          if (k.startsWith('fish')) fish += n; else meat += n;
        }
        this.s.inv.fish_dried = (this.s.inv.fish_dried ?? 0) + Math.round(fish * 0.9);
        this.s.inv.meat_dried = (this.s.inv.meat_dried ?? 0) + Math.round(meat * 0.9);
        const left = ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked'].reduce((a, k) => a + this.count(k), 0);
        this.log(`Smoked ${(fish + meat).toLocaleString()} calories. It will keep through the winter.${left ? ` ${left.toLocaleString()} still to do.` : ''}`, 'good');
      }));
    }
    for (const c of ['harmonica', 'cards']) {
      if (this.has(c) && !this.s.dayFlags.used.includes(c)) {
        out.push(this.act(c, c === 'harmonica' ? 'Play the harmonica by the fire' : 'Play solitaire by the fire', 30, 1, () => {
          this.s.dayFlags.used.push(c); this.comfort(c, 8); this.log(c === 'harmonica' ? 'You play every song you know twice.' : 'You win a game of solitaire. Small victories.', 'good');
        }));
      }
    }
    return out;
  }

  /** Snare odds: cover, crowding, bait and season (issue #12). */
  snareOdds(st: Structure): number {
    const t = this.tileAt(st.x, st.y);
    const cover = t === Tile.Forest || t === Tile.Bog ? 1 : 0.75;
    const crowd = this.s.structures.filter((o) => o !== st && o.type === 'snare' && o.result !== 'lost' && Math.hypot(o.x - st.x, o.y - st.y) <= 3).length;
    const winter = this.day >= 26 ? 1.15 : 1; // hare tracks in the snow show you the runs
    return Math.min(0.75, B.SNARE_RATE * cover * winter * (st.baited ? B.SNARE_BAIT : 1) / (1 + B.SNARE_CROWD * crowd));
  }

  private snareActions(st: Structure): Action[] {
    const out: Action[] = [];
    if (st.result === 'lost') {
      out.push(this.act('clear', 'Clear away the wrecked snare', 5, 1, () => {
        this.s.structures = this.s.structures.filter((x) => x !== st); this.onStructures?.(); this.log('Nothing left worth saving.');
      }));
      return out;
    }
    const wait = 720 - (this.s.minute - st.lastCheck);
    const last = st.result === 'caught' ? 'last time: a catch' : st.result === 'empty' ? 'last time: empty' : 'not checked yet';
    out.push(this.act('check', `Check the snare (${Game.odds(this.snareOdds(st))}${st.baited ? ', baited' : ''}; ${last})`, 10, 1.5, () => {
      const p = this.snareOdds(st);
      const roll = this.shared('snare', idx(st.x, st.y));
      st.lastCheck = this.s.minute;
      st.baited = false;
      if (roll() < 0.1) {
        st.result = 'lost';
        this.onStructures?.();
        this.log(this.day >= 28 && roll() < 0.5 ? 'Wolves tore the snare apart.' : 'The snare is gone, wire and all. Something big pulled it loose.', 'bad');
        return;
      }
      if (roll() < p) {
        const winter = this.day >= 26;
        const big = roll() < 0.7;
        const name = big ? (winter ? 'snowshoe hare' : 'rabbit') : 'squirrel';
        const k = big ? (winter ? 1100 : 900) : 300;
        this.gain('meat_raw', k); this.s.stats.gameCaught++; this.morale(6);
        st.result = 'caught';
        this.log(`The snare caught a ${name}! (${k} cal)`, 'good'); this.event(`snared a ${name}`);
      } else { st.result = 'empty'; this.log('The snare is empty.'); }
      this.onStructures?.();
    }, wait > 0 ? `Check again in ${Math.ceil(wait / 60)} h` : undefined));
    if (!st.baited) {
      const bait = ['berries', 'roots', 'fish_raw', 'meat_raw'].find((k) => this.count(k) >= 100);
      out.push(this.act('bait', `Bait the snare${bait ? ` (100 cal of ${RESOURCES[bait].name.toLowerCase()})` : ''}`, 5, 1, () => {
        this.s.inv[bait!] -= 100; st.baited = true; this.log('Baited. That should draw something in.');
      }, bait ? undefined : 'Needs 100 cal of berries, roots or raw scraps'));
    }
    return out;
  }

  /** Net odds per fish roll: deep water fishes better; fouling cuts it until mended (issue #11). */
  netOdds(st: Structure): number {
    const deep = this.tileAt(st.x, st.y) === Tile.Deep;
    const thin = iceState(this.day) === 'thin' ? 0.5 : 1;
    return (deep ? B.NET_RATE_DEEP : B.NET_RATE_SHALLOW) * Math.max(B.NET_FOUL_FLOOR, 1 - B.NET_FOUL_PER_CHECK * (st.foul ?? 0)) * thin;
  }
  netFrozen(): boolean {
    const ice = iceState(this.day);
    return ice === 'solid' || (ice === 'thin' && this.day > B.NET_THIN_ICE_LAST_DAY);
  }

  private netActions(st: Structure): Action[] {
    const out: Action[] = [];
    const wait = 720 - (this.s.minute - st.lastCheck);
    const deep = this.tileAt(st.x, st.y) === Tile.Deep;
    out.push(this.act('check', `Check the gill net (${Game.odds(this.netOdds(st) * 2)}, ${deep ? 'deep water' : 'shallows'}${(st.foul ?? 0) >= 2 ? ', fouled' : ''})`, 30, 1.5, () => {
      st.lastCheck = this.s.minute;
      if (this.netFrozen()) { this.log('The net is frozen into the ice. It is done for the year.', 'warn'); return; }
      const p = this.netOdds(st);
      const roll = this.shared('net', idx(st.x, st.y));
      let n = 0;
      for (let i = 0; i < 3; i++) if (roll() < p) { this.landFish(roll, true); n++; }
      st.result = n ? 'caught' : 'empty';
      st.foul = (st.foul ?? 0) + 1;
      if (!n) this.log('The net is empty.');
      if (st.foul === 3) this.log('The net is fouled with weed and slime. Mend and clean it to fish well again.', 'warn');
      if (this.rng.chance(0.15)) this.wet(20);
      this.onStructures?.();
    }, wait > 0 ? `Check again in ${Math.ceil(wait / 60)} h` : undefined));
    if ((st.foul ?? 0) >= 2 && !this.netFrozen()) {
      out.push(this.act('mend', 'Pull, clean and mend the net (1 cordage)', 40, 2, () => {
        this.spend({ cordage: 1 }); st.foul = 0; this.wet(10); this.log('The net is clean and the holes are knotted shut.', 'good');
      }, this.count('cordage') < 1 ? 'Needs 1 cordage' : undefined));
    }
    return out;
  }

  private finishBuild(st: Structure) {
    const r = recipe(st.type);
    if (st.type === 'campfire' && !this.strike()) {
      st.progress = r.minutes - 5; // the fire lay is ready; try again
      this.onStructures?.();
      return;
    }
    st.built = true;
    if (st.type === 'campfire') st.fuel = 60;
    st.lastCheck = this.s.minute;
    this.morale(SHELTER_TYPES.includes(st.type) ? 10 : 3);
    if (SHELTER_TYPES.includes(st.type)) this.lift(st.type === 'cabin' ? 4 * 1440 : st.type === 'aframe' ? 2 * 1440 : 1440);
    this.log(`${r.name} finished.`, 'good');
    if (st.type === 'cabin') this.onPublic?.(`finished a log cabin on day ${this.day}`);
    this.event(`built a ${r.name.toLowerCase()}`);
    this.onStructures?.();
  }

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
      label: night ? `Sleep until morning${shelter ? '' : ' (no shelter nearby)'}` : `Nap for ${Math.round(mins / 60)} hour${mins >= 120 ? 's' : ''}`,
      minutes: mins,
      activity: 1,
      run: () => {
        if (this.atLimit()) return;
        this.wakeReason = null;
        this.sleepingNow = true;
        const done = this.advance(mins, 1, true);
        this.sleepingNow = false;
        if (this.s.exit) return;
        if (this.wakeReason) this.log(`${this.wakeReason} You slept ${(done / 60).toFixed(1)} hours.`, 'warn');
        else this.log(`You slept ${(done / 60).toFixed(1)} hours.`);
      },
    };
  }

  /** Rough calories you will burn over the next n minutes at rest. */
  burnEstimate(minutes: number, sleeping = true): number {
    const feels = this.feelsLike(sleeping).temp;
    let burn = 2.3 * (sleeping ? 0.85 : 1.1);
    if (feels < 58) burn *= 1 + Math.min(0.8, (58 - feels) * 0.01);
    return Math.round(burn * minutes);
  }

  /** Build options at the player's spot. */
  buildOptions(): Action[] {
    return RECIPES.map((r) => {
      const why = this.buildBlocker(r);
      // A match lights a new campfire in 5 minutes instead of 15 with the ferro rod.
      const quick = r.type === 'campfire' && this.s.gear.matches > 0;
      const first = quick ? 5 : r.session ? Math.min(r.session, r.minutes) : r.minutes;
      return {
        id: 'build-' + r.type,
        label: r.name,
        minutes: this.dur(first),
        activity: 3,
        disabled: why ?? (this.dur(first) > this.timeLeft() ? 'Not enough time left today (pace limit)' : undefined),
        run: () => {
          if (this.buildBlocker(r) || this.dur(first) > this.timeLeft()) return;
          this.spend(this.costOf(r));
          if (r.type === 'snare') this.s.gear.snarewire--;
          if (r.type === 'gillnet' && this.s.gear.nets > 0) this.s.gear.nets--;
          const st: Structure = { id: this.s.nextStructId++, type: r.type, x: this.tx, y: this.ty, progress: 0, built: false, fuel: 0, lastCheck: this.s.minute };
          if (r.type === 'gillnet') { const w = this.netSpot()!; st.x = w.x; st.y = w.y; }
          this.s.structures.push(st);
          this.onStructures?.();
          const want = this.dur(first);
          const done = this.advance(want, 3);
          if (this.s.exit) return;
          st.progress += quick ? (done >= want ? r.minutes : 0) : Math.round(first * (done / want));
          if (st.progress >= r.minutes) this.finishBuild(st);
          else this.log(`Started a ${r.name.toLowerCase()}. ${Math.round((st.progress / r.minutes) * 100)}% done. Keep working on it.`);
          this.onStructures?.();
        },
      };
    });
  }

  buildBlocker(r: Recipe): string | null {
    if (r.needsAny && !r.needsAny.some((k) => this.has(k))) return `Needs: ${r.needsAny.join(' or ')}`;
    if (r.type === 'leanto' && this.s.gear.tarp <= 0) return 'Your tarp is shredded';
    if (!this.canAfford(this.costOf(r))) return r.type === 'gillnet' && this.s.gear.nets <= 0 ? 'Your net is gone. Knotting a new one takes 6 cordage' : 'Not enough materials';
    if (r.nearWater && (!this.waterNear() || this.lakeFrozen())) return 'Stand next to open water';
    if (!r.nearWater && !this.canWalk(this.tx, this.ty)) return 'Can\'t build on the ice';
    if (r.type === 'campfire' && this.structuresNear(1).some((s) => s.type === 'campfire')) return 'There is a fire here already';
    if (r.type === 'snare' && this.s.structures.filter((s) => s.type === 'snare' && s.result !== 'lost').length >= 6) return 'All 6 snares are set';
    if (r.type === 'snare' && !this.snareCover()) return 'Snares need cover: set them in the forest, a bog, or beside brush';
    if (r.type === 'snare' && this.s.gear.snarewire <= 0) return 'Out of snare wire';
    if (r.type === 'gillnet' && this.s.structures.some((s) => s.type === 'gillnet')) return 'Your net is already set';
    if (SHELTER_TYPES.includes(r.type) && this.structuresNear(1).some((s) => SHELTER_TYPES.includes(s.type))) return 'Too close to another shelter';
    const ws = this.s.structures.find((s) => s.x === this.tx && s.y === this.ty && r.type !== 'campfire');
    if (ws && r.type !== 'gillnet') return `Your ${recipe(ws.type).name.toLowerCase()} is on this spot. Step to an open one`;
    return null;
  }

  /** Forest or bog, or brush close by. */
  snareCover(): boolean {
    const t = this.tileAt(this.tx, this.ty);
    if (t === Tile.Forest || t === Tile.Bog) return true;
    return this.objectsNear(1.6).some((o) => o.type === 'bush' || o.type === 'spruce' || o.type === 'birch');
  }

  /** What a recipe costs right now (a lost gill net must be knotted from cordage). */
  costOf(r: Recipe): Record<string, number> {
    if (r.type === 'gillnet' && this.s.gear.nets <= 0) return { ...r.cost, cordage: 6 };
    return r.cost;
  }

  craftOptions(): Action[] {
    const knife = this.has('knife') || this.has('multitool');
    return [
      this.act('cordage', 'Twist bark cordage (3 bark)', 30, 1.2, () => { this.spend({ bark: 3 }); this.gain('cordage', 1); this.log('+1 cordage.'); }, this.count('bark') < 3 ? 'Needs 3 birch bark' : undefined),
      this.act('paracord', `Cut cordage from your ${this.has('paracord') ? 'paracord' : 'rope'} (${this.s.gear.cord} left)`, 5, 1, () => {
        const n = Math.min(3, this.s.gear.cord);
        this.s.gear.cord -= n; this.gain('cordage', n); this.s.dayFlags.used.push('cut-cord');
        this.log(this.s.gear.cord ? `+${n} cordage.` : `+${n} cordage. That's the last of it.`);
      }, !(this.has('paracord') || this.has('rope')) ? 'Needs paracord or rope' : this.s.gear.cord <= 0 ? 'All used up. Twist bark cordage instead' : this.s.dayFlags.used.includes('cut-cord') ? 'Once a day, to make it last' : undefined),
      this.act('sharpen', `Sharpen your blade (${this.s.gear.edge}% sharp)`, this.has('stone') ? 15 : 30, 1.2, () => { this.s.gear.edge = 100; this.log('Your edge is keen again.', 'good'); },
        !(this.has('axe') || this.has('saw') || this.has('hatchet')) ? 'No blade to sharpen' : this.s.gear.edge >= 95 ? 'Already sharp' : !this.has('stone') && this.count('stone') < 1 ? 'Needs a stone (gather some from rocks)' : undefined),
      this.act('spear', 'Carve a fishing spear', this.has('knife') ? 40 : 60, 1.5, () => { this.spend({ stick: 1 }); this.gain('spear', 1); this.log('Carved a three-pronged fishing spear.'); },
        !knife ? 'Needs a knife or multi-tool' : this.count('stick') < 1 ? 'Needs 1 stick' : this.count('spear') > 0 ? 'You already have one' : undefined),
      this.act('snowshoes', 'Make snowshoes (6 sticks, 2 cordage)', 180, 1.5, () => { this.spend({ stick: 6, cordage: 2 }); this.gain('snowshoes', 1); this.log('Made a pair of snowshoes. Deep snow is easier now.', 'good'); },
        this.count('snowshoes') > 0 ? 'You already have a pair' : !this.canAfford({ stick: 6, cordage: 2 }) ? 'Needs 6 sticks and 2 cordage' : undefined),
      ...this.remedyOptions(),
      ...this.saltOption(),
    ];
  }

  /** Field medicine for when the first-aid kit runs out (issue #12). Slower and less sure than the kit. */
  remedyOptions(): Action[] {
    const v = this.s.survivor;
    const out: Action[] = [];
    if (v.cut >= 0) {
      out.push(this.act('wash', `Wash the wound with boiled water (1 L)${v.cut >= 1440 ? ' to slow the infection' : ''}`, 15, 1, () => {
        this.spend({ water: 1 });
        if (v.cut < 720) { v.cut = -1; this.log('Washed out clean. It should heal on its own now.', 'good'); }
        else { v.cut = Math.max(0, v.cut - 720); this.log('You flush the wound. It looks a little less angry.', 'good'); }
      }, this.count('water') < 1 ? 'Needs 1 L of clean water' : undefined));
    }
    if (v.cut >= 0 || (this.s.burnMin ?? 0) > 0) {
      out.push(this.act('pitch-dress', 'Dress it with spruce pitch', 20, 1, () => {
        this.spend({ pitch: 1 });
        if (v.cut >= 0) {
          if (v.cut < 1440) { v.cut = -1; this.log('The pitch seals the cut. Old woods medicine.', 'good'); }
          else { v.cut = Math.max(0, v.cut - 1440); this.log('The pitch draws at the infection. It is a little better.', 'good'); }
        } else { this.s.burnMin = Math.floor((this.s.burnMin ?? 0) / 2); this.log('The pitch soothes the burn.', 'good'); }
      }, this.count('pitch') < 1 ? 'Needs spruce pitch (collect it from a spruce)' : undefined));
    }
    return out;
  }

  /** Salt-curing keeps fish and meat through any weather and away from the bear's nose (issue #12). */
  saltOption(): Action[] {
    if (!this.has('salt')) return [];
    const fresh = ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked'].reduce((a, k) => a + this.count(k), 0);
    const batch = Math.min(fresh, B.SALT_BATCH);
    return [this.act('salt', `Salt-cure fish and meat (${batch.toLocaleString()} cal; ${this.s.gear.salt} batch${this.s.gear.salt === 1 ? '' : 'es'} of salt left)`, 60, 1.2, () => {
      let room = B.SALT_BATCH, done = 0;
      for (const k of ['meat_raw', 'fish_raw', 'meat_cooked', 'fish_cooked']) {
        const n = Math.min(room, this.count(k));
        this.s.inv[k] = (this.s.inv[k] ?? 0) - n; room -= n; done += n;
      }
      this.s.inv.salted = (this.s.inv.salted ?? 0) + done;
      this.s.gear.salt--;
      this.log(`Salt-cured ${done.toLocaleString()} calories. It will keep, and it's safe to eat cold.${this.s.gear.salt ? '' : ' That was the last of the salt.'}`, 'good');
    }, this.s.gear.salt <= 0 ? 'Out of salt' : fresh < 100 ? 'Nothing fresh to cure' : undefined)];
  }

  /** Before eating raw fish or meat: is there a better option close by? (issue #13) */
  rawEatWarning(res: string): string | null {
    if (res !== 'fish_raw' && res !== 'meat_raw') return null;
    const fire = this.s.structures.find((st) => st.type === 'campfire' && st.built && Math.hypot(st.x + 0.5 - this.s.x, st.y + 0.5 - this.s.y) <= 3.2);
    const risk = Math.round((RESOURCES[res].food?.risky ?? 0) * 100);
    if (fire && (fire.fuel > 0 || (fire.coals ?? 0) > 0)) return `Your fire is ${fire.fuel > 0 ? 'going' : 'still glowing'}. Cook it first: raw food has up to a ${risk}% chance of making you sick.`;
    if (fire) return `Your fire is out. Relight it and cook this first: raw food has up to a ${risk}% chance of making you sick.`;
    return null;
  }

  // ---------- Inventory use ----------

  eat(res: string): void {
    const v = this.s.survivor;
    const have = this.count(res);
    const room = STOMACH_MAX - v.stomach;
    if (have <= 0 || room < 50) { if (room < 50) this.log('You are too full to eat more.'); return; }
    const def = RESOURCES[res];
    if (res === 'flour') { this.log('Flour has to be baked into bannock at a fire.'); return; }
    if (this.s.exit || this.atLimit()) return;
    const k = Math.min(have, 800, room);
    const done = this.advance(10, 1);
    if (this.s.exit) return;
    if (done < 10) { this.log('You ran out of time before finishing.', 'warn'); return; }
    this.s.inv[res] -= k;
    v.stomach += k;
    this.s.stats.kcalEaten += k;
    this.s.dayFlags.kcalEaten += k;
    // A hot meal lifts you once a day; a second kind of food that day adds a little variety.
    const used = this.s.dayFlags.used;
    const hot = ['fish_cooked', 'meat_cooked', 'bannock'].includes(res) && k >= 400 && !used.includes('hot-meal');
    if (hot) used.push('hot-meal');
    const variety = !used.includes('ate:' + res);
    if (variety) used.push('ate:' + res);
    const kinds = used.filter((u) => u.startsWith('ate:')).length;
    this.morale(def.food?.raw ? 0 : (hot ? 3 : 0) + (variety && kinds >= 2 && kinds <= 3 ? 1 : 0));
    const risk = def.food?.risky ?? 0;
    if (risk && this.rng.chance(risk * (k / 800))) this.sick(res === 'mushrooms' ? 'That mushroom was a mistake. Your gut is churning.' : 'Raw food. Your gut is churning.');
    else this.log(`Ate ${k} calories of ${def.name.toLowerCase()}.`);
    this.s.rng = this.rng.state;
  }

  drink(): void {
    if (this.s.exit || this.atLimit() || this.count('water') < 1) return;
    this.advance(2, 1);
    if (this.s.exit) return;
    this.s.inv.water -= 1;
    this.s.survivor.hydration = Math.min(100, this.s.survivor.hydration + 35);
    this.log('Drank 1 L of clean water.');
  }

  treat(): void {
    const v = this.s.survivor;
    if (this.s.exit || this.atLimit() || !this.canTreat()) return;
    const done = this.advance(15, 1);
    if (this.s.exit || done < 15) return;
    this.s.inv.firstaid -= 1;
    if (v.cut >= 0) { v.cut = -1; this.log('Cleaned and dressed the wound.', 'good'); }
    else if ((this.s.burnMin ?? 0) > 0 && v.illnessMin <= 0) { this.s.burnMin = Math.floor(this.s.burnMin! / 4); this.log('You dress the burn. It feels much better.', 'good'); }
    else if (this.s.frostbite > 0 && v.illnessMin <= 0) {
      this.s.frostbite = Math.max(0, this.s.frostbite - 1440);
      this.log(this.s.frostbite ? 'You rewarm and dress your frostbitten toes. They will need warmth to finish healing.' : 'You dress your toes. The frostbite is healing well.', 'good');
    }
    else { v.illnessMin = Math.floor(v.illnessMin / 3); this.log('Took medicine from the first-aid kit. You feel a bit better.', 'good'); }
  }

  /** Is there anything the first-aid kit can help with? */
  canTreat(): boolean {
    const v = this.s.survivor;
    return this.count('firstaid') >= 1 && (v.cut >= 0 || v.illnessMin > 0 || this.s.frostbite > 0 || (this.s.burnMin ?? 0) > 0);
  }

  /** Real time ticking while the player walks or stands around. */
  realTick(gameMinutes: number, walking: boolean) {
    this.advance(gameMinutes, walking ? 1.5 : 1.1);
  }
}

function pickWeighted(ws: number[], roll: Roll): number {
  const total = ws.reduce((a, b) => a + b, 0);
  let r = roll() * total;
  for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r <= 0) return i; }
  return ws.length - 1;
}

/** Repetitive chores that get boring. */
const CHORES = new Set(['fell', 'deadfall', 'boughs', 'bark', 'moss', 'stones', 'fish', 'work', 'pitch']);

function capitalize(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1); }

export { MAP_W, MAP_H, phaseOf, sunTimes, iceState, snowCover, darkness };

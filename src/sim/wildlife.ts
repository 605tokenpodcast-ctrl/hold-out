/** Wildlife and fishing: rod, net, snares, hunting, tracks, and what comes out at night. Rolls use shared luck (issue #14). */
import type { Game, Roll } from './game';
import * as B from './balance';
import { hash2 } from './rng';
import * as RAIDERS from './raiders';
import * as WILD from './wild';
import * as WINTER from './winter';
import * as DEEP from './deep-winter';
import * as YARD from './yard';
import * as TRAPLINE from './trapline';
import * as ARROWS from './arrows';
import * as CARCASS from './carcass';
import * as HIDES from './hides';
import * as LOAD from './load';
import { iceState, darkness, dayClimate, goldenWindow } from './climate';
import { Tile } from './world';
import { FISH, FISH_KCAL_PER_LB, RESOURCES, num, laterWords, agoWords } from './data';
import type { Structure, Action } from './state';

/**
 * Food luck doesn't depend on where you are (review #1). Your Nth cast, hunt, net, snare or tip-up
 * check of the day rolls exactly what every other player's Nth does, so no drop spot sits on
 * luckier water: what you catch comes down to how often and how well you work for it.
 */
export const ANYWHERE = 65535;

/** Base chance of a fish per rod session for the season. */
export function fishRate(g: Game): number {
  const day = g.season; // the season's water: a hard winter (#117) freezes it early
  return B.FISH_RATE_BY_PHASE[day <= 10 ? 0 : day <= 21 ? 1 : day <= 30 ? 2 : 3] * WILD.lean(g);
}

/** Bones from a catch, for carving hooks (#46). */
export function keepBones(g: Game, n: number) {
  g.s.inv.bone = Math.min(B.BONE_MAX, g.count('bone') + n);
}

/** #270: a spell at the ice hole you were already sitting at: how many before it, in a row. Going off for longer than a moment starts it over. */
export function sitting(g: Game, took: number): number {
  const open = g.holesInReach().filter((h) => g.holeOpen(h, g.s.minute - took)), was = g.s.sit;
  const n = was && open.includes(was.hole) && g.s.minute - took - was.until <= B.SIT_GAP ? was.n + 1 : 0;
  if (open.length) g.s.sit = { hole: n ? was!.hole : open[0], until: g.s.minute, n };
  return n;
}
/** What that makes your odds worth, x a first spell's. */
export const patience = (sat: number): number => 1 + B.SIT_LIFT * Math.min(sat, B.SIT_MOST);
const HOLE_BLANKS = [
  'Nothing takes it. But you have the feel of this hole now, how deep it goes and where the bottom comes up, and something down there nosed the bait.',
  'Twice the line trembles in your fingers and goes still again. They are down there. You sit in closer over the hole with your back to the wind.',
  'A long shape slides under the hole, slow as a cloud, and is gone. You find you have been holding your breath.', // (the last: the one a spear can have)
];

/** `hook`: which hook is on the line, if any (a spear has none). Steel goes first, then bone (#46). `sat`: spells already sat at this ice hole. */
export function fish(g: Game, gearMult: number, hook: 'steel' | 'bone' | null = null, sat = 0) {
  const roll = g.shared('fish', ANYWHERE);
  if (hook === 'steel' && roll() < B.HOOK_SNAG) {
    g.s.gear.hooks = Math.max(0, g.s.gear.hooks - 1);
    g.log(g.s.gear.hooks ? `A snag took one of your hooks. ${g.s.gear.hooks} left.` : 'A snag took your last hook.', 'warn');
  } else if (hook === 'bone' && roll() < B.BONE_HOOK_SNAG) {
    g.s.gear.bonehooks = Math.max(0, (g.s.gear.bonehooks ?? 0) - 1);
    g.log(g.s.gear.bonehooks ? `Your bone hook snapped. ${g.s.gear.bonehooks} left.` : 'Your last bone hook snapped.', 'warn');
  }
  const p = g.fishRate() * gearMult * patience(sat);
  let caught = 0;
  for (let i = 0; i < 2; i++) if (roll() < p * (i === 0 ? 1 : 0.3)) { g.landFish(roll); caught++; }
  if (caught) return;
  g.morale(-1);
  g.log(sat ? HOLE_BLANKS[hook ? (hash2(g.s.seed, g.day) + sat) % HOLE_BLANKS.length : HOLE_BLANKS.length - 1] : 'Two hours of fishing and nothing.');
}

/** #272: the first time there is something big to dress with a knife you keep on a stone. */
export function keen(g: Game) {
  if (g.s.survivor.warned.keen || !g.has('knife') || !g.has('stone')) return;
  g.s.survivor.warned.keen = true;
  g.log('You kept the knife keen on your stone, and it shows. It slips along the bone and leaves next to nothing behind.', 'good');
}
const ROE = ['You scrape the fat from along its belly and keep it by.', 'There is a thick yellow seam of fat in it, and you save every scrap.', 'She was full of roe. You keep it by with the fat.'];
  /** Nets catch mostly smaller fish. */
export function landFish(g: Game, roll: Roll, fromNet = false) {
  const f = FISH[pickWeighted(FISH.map((x) => (fromNet && x.name === 'pike' ? x.weight / 2 : x.weight)), roll)];
  const span = (f.maxLb - f.minLb) * (fromNet ? 0.6 : 1);
  const lb = Math.round((f.minLb + span * roll()) * 10) / 10;
  const kcal = g.dressed(lb * FISH_KCAL_PER_LB);
  // #271: a big one has fat along its belly, and roe: some of what it would have fed you anyway.
  const big = lb >= B.BIG_FISH_LB, fat = big ? Math.round(kcal * B.FISH_FAT) : 0;
  g.gain('fish_raw', kcal - fat);
  if (fat) g.gain('fat', fat);
  keepBones(g, B.BONES_FISH);
  g.s.stats.fishCaught++;
  if (lb > g.s.stats.biggestFishLb) { g.s.stats.biggestFishLb = lb; g.s.stats.biggestFishName = f.name; }
  // The first fish of the day is a thrill; after that it's food.
  const first = !g.s.dayFlags.used.includes('fish-joy');
  if (first) g.s.dayFlags.used.push('fish-joy');
  g.morale(big ? B.BIG_FISH_MORALE : first ? B.FISH_MORALE : 1);
  if (lb >= 5) g.lift(big ? 1440 : 720);
  g.log(`${fromNet ? 'In the net: a' : 'Caught a'} ${lb} lb ${f.name}! (${num(kcal)} cal)${fat ? ` ${ROE[hash2(g.s.seed, g.s.minute) % ROE.length]}` : ''}`, 'good');
  g.event(`caught a ${lb} lb ${f.name}`);
  if (big) keen(g);
  if (big) g.onPublic?.(`landed a ${lb} lb ${f.name} on day ${g.day}`);
}

  /** Hunting odds right here, right now (issue #11): tracks, light, weather and noise. */
export type HuntOdds = { big: number; small: number; tracks: boolean; light: string; noisy: boolean; /** On a crust, loud underfoot: they hear you coming. */ crust?: boolean; /** In the moose yard: have they settled since you came? */ yard?: 'settled' | 'wary' };
export function huntOdds(g: Game, weapon: 'bow' | 'sling' = g.has('bow') ? 'bow' : 'sling'): HuntOdds {
  const day = g.day;
  const chunk = g.chunkOf(g.tx, g.ty);
  const inYard = !!YARD.yardHere(g), tracks = inYard || g.tracksIn(chunk) || g.tracksIn(chunk, day - 1);
  const h = g.hour;
  const golden = goldenWindow(day, h);
  const dark = darkness(day, h) > 0.8;
  const time = dark ? 0.3 : golden ? 1.5 : 0.8;
  const w = g.climate.weather;
  const weather = w === 'snow' ? 1.2 : w === 'wind' ? 0.6 : w === 'rain' ? 0.8 : w === 'blizzard' ? 0 : 1;
  const noisy = g.s.minute < (g.s.noiseUntil ?? 0);
  const quiet = noisy ? 0.5 : 1;
  const bow = weapon === 'bow';
  const sday = g.season; // #117: a hard winter brings the animals' winter early
  // Deep snow: the big animals are all in their yard, where winter doesn't thin them out; anywhere else there's next to nothing.
  const yard = bow && inYard ? YARD.yardMood(g) : undefined;
  const late = yard ? B.YARD_ODDS * (yard === 'wary' ? B.YARD_WARY : 1) : (sday >= B.LATE_GAME_DAY ? B.LATE_GAME : 1) * (YARD.yardOn(g) ? B.YARD_HOME : 1); // #37: deep winter thins the herds out, it doesn't empty the woods
  const big = bow ? (tracks ? B.BIG_GAME_TRACKS : B.BIG_GAME_NO_TRACKS) * time * weather * quiet * late : 0;
  const winterBirds = sday >= 26 ? 0.05 : 0;
  const small = ((bow ? B.SMALL_GAME_BOW : B.SMALL_GAME_SLING) + winterBirds) * Math.sqrt(time * weather * quiet);
  const crust = g.crust();
  const lean = WILD.lean(g) * g.gameLuck * DEEP.moving(g); // #117 wild: a lean spell; twist: a lean year. And the day a cold spell breaks
  const loud = crust ? B.CRUST_LOUD : 1; // but a moose breaks through where you don't
  return { ...(yard ? { yard } : {}), big: big * lean * (crust && yard ? B.YARD_CRUST : loud), small: small * lean * loud, tracks, light: dark ? (DEEP.byMoonlight(g) ? 'only the moon to aim by' : 'too dark') : golden ? 'good light' : '', noisy, crust };
}

/** `shown`: the odds the action's label showed when you set out (#45). Without it, the odds right now. */
export function hunt(g: Game, weapon: 'bow' | 'sling' = g.has('bow') ? 'bow' : 'sling', shown?: HuntOdds) {
  const odds = shown ?? g.huntOdds(weapon);
  const roll = g.shared('hunt', ANYWHERE);
  if (odds.yard) YARD.yardStirred(g);
  const bow = weapon === 'bow', big = roll() < odds.big, kind = big ? bigKind(odds, roll) : null;
  if (!big && !(roll() < odds.small)) {
    huntedForNothing(g, weapon);
    // #290: some of those hunts you never got a shot, and some you did.
    if (bow && roll() < B.HUNT_WILD) { g.log('You had one shot, too far, and took it.'); ARROWS.missed(g, roll, ARROWS.nock(g)); }
    return;
  }
  const rough = bow && ARROWS.nock(g);
  if (rough && roll() < B.ROUGH_MISS) {
    g.log(`You had a ${kind ?? birdOf(g)} in front of you, and the arrow wandered off wide of it.`, 'warn'); g.morale(kind ? B.BIG_MISS_MORALE : -2);
    ARROWS.missed(g, roll, rough); return;
  }
  if (kind) takeBig(g, kind); else takeBird(g, roll);
  if (bow) ARROWS.struck(g, roll, rough, !!kind);
}
/** What a hunt turned up: in the yard they're all moose. */
export const bigKind = (odds: HuntOdds, roll: Roll): 'moose' | 'deer' => (roll() < 0.25 || odds.yard ? 'moose' : 'deer');

/** A deer or moose is down, and lies where you stand till you dress it (#295). */
export function takeBig(g: Game, kind: 'deer' | 'moose') {
  CARCASS.downed(g, kind, g.air < 32 ? `You took down a ${kind}! It lies steaming in the cold. All that meat is still on the bone, and the heat is still in it.`
    : `You took down a ${kind}! It lies there warm and heavy, and there is a long, bloody job ahead of you.`, `shot a ${kind}`, `took down a ${kind}`);
}

/** The bird the season has: grouse, or ptarmigan once they come down in winter. */
export const birdOf = (g: Game) => (g.season >= 26 ? 'ptarmigan' : 'grouse');
export function takeBird(g: Game, roll: Roll, bird = birdOf(g)) {
  const k = g.dressed(bird === 'ptarmigan' ? 450 + 200 * roll() : 350 + 200 * roll());
  g.gain('meat_raw', k);
  ARROWS.plucked(g); // #290
  g.s.stats.gameCaught++;
  g.morale(5);
  g.log(`Got a ${bird} (${k} cal).`, 'good');
  g.event(`got a ${bird}`);
}

/** The usual end of a hunt: nothing. */
export function huntedForNothing(g: Game, weapon: 'bow' | 'sling') {
  if (weapon === 'sling') {
    // #112: a quick hour near camp, no great hopes: a miss costs the hour, not your spirits.
    g.log('An hour with the slingshot and nothing to show for it.');
  } else {
    g.morale(-2);
    g.log(YARD.yardHere(g) ? 'Two hours among their beds and trails and nothing to show for it. The moose kept the timber between you and them.' : 'Three hours stalking the woods and nothing to show for it.');
  }
}

  /** Snare odds: cover, crowding, bait and season (issue #12). */
export function snareOdds(g: Game, st: Structure): number {
  const t = g.tileAt(st.x, st.y);
  const cover = t === Tile.Forest || t === Tile.Bog ? 1 : 0.75;
  const crowd = g.s.structures.filter((o) => o !== st && o.type === 'snare' && o.result !== 'lost' && Math.hypot(o.x - st.x, o.y - st.y) <= 3).length;
  const winter = g.season >= 26 ? 1.15 : 1; // hare tracks in the snow show you the runs
  return Math.min(B.SNARE_TOP, B.SNARE_RATE * cover * winter * (st.baited ? B.SNARE_BAIT : 1) * DEEP.moving(g) * TRAPLINE.snareGround(g, st.x, st.y) / (1 + B.SNARE_CROWD * crowd)) * WILD.lean(g) * g.gameLuck;
}

export function snareActions(g: Game, st: Structure): Action[] {
  const out: Action[] = [];
  if (st.result === 'lost') {
    out.push(g.act('clear', 'Clear away the wrecked snare', 5, 1, () => {
      g.s.structures = g.s.structures.filter((x) => x !== st);
      // #272: a snare torn loose can leave its wire behind, in a snarl that takes pliers to undo.
      const wire = !!st.bent && !st.cord, saved = wire && g.has('multitool');
      if (saved) g.s.gear.snarewire++;
      g.onStructures?.();
      if (saved) g.log('You work the kinks out of the wire with the pliers of your multi-tool, one by one, until it runs straight enough to set again.', 'good');
      else g.log(wire ? 'The wire is one hard knot of kinks. Your fingers can do nothing with it.' : 'Nothing left worth saving.');
    }));
    return out;
  }
  const wait = 720 - (g.s.minute - st.lastCheck);
  const last = st.result === 'caught' ? 'last time: a catch' : st.result === 'empty' ? 'last time: empty' : 'not checked yet';
  out.push(g.act('check', `Check the snare (${st.cord ? 'twisted cord; ' : ''}${TRAPLINE.onRunway(g, st.x, st.y) ? 'on a runway; ' : ''}${st.baited ? 'baited; ' : ''}${last})`, 10, 1.5, () => {
    // #126: torn up by a raider while you walked over: nothing to check (clear it away).
    if (st.result === 'lost') { g.onStructures?.(); g.log('The snare is torn apart. Nothing left worth saving.', 'bad'); return; }
    const p = g.snareOdds(st);
    const roll = g.shared('snare', ANYWHERE);
    // #100: a raider that has found this snare leaves its sign; checking it sends it on by tonight.
    const sign = RAIDERS.snareSign(g, st);
    if (sign) g.log(sign, 'warn');
    st.lastCheck = g.s.minute;
    st.baited = false;
    if (roll() < 0.1) {
      st.result = 'lost';
      st.robbed = false;
      const left = !st.cord && roll() < B.WIRE_LEFT; // #272
      if (left) st.bent = true;
      g.onStructures?.();
      g.log(left ? 'Something big has pulled the snare loose. The stake is out, and the wire is lying there in a twisted snarl.' : `The snare is gone, ${st.cord ? 'cord' : 'wire'} and all. Something big pulled it loose.`, 'bad');
      return;
    }
    if (st.robbed) {
      st.robbed = false;
      st.result = 'empty';
      g.onStructures?.();
      g.log(`Fur and a twist of ${st.cord ? 'cord' : 'wire'}: something got to your catch before you did. You reset the snare.`, 'bad');
      return;
    }
    if (roll() < p) {
      if (st.cord && roll() < B.CORD_BITE) {
        st.result = 'lost'; g.onStructures?.();
        g.log('Tufts of fur, kicked snow and a bitten end of cord. A hare was in it, and chewed itself free.', 'bad');
        return;
      }
      const winter = g.season >= 26;
      const big = roll() < 0.7 || TRAPLINE.onRunway(g, st.x, st.y); // hares wear the runways, so it's hares that come down them
      const name = big ? (winter ? 'snowshoe hare' : 'rabbit') : 'squirrel';
      const k = g.dressed(big ? (winter ? 1100 : 900) : 300);
      g.gain('meat_raw', k); g.s.stats.gameCaught++; g.morale(6);
      st.result = 'caught';
      g.log(`The snare caught a ${name}! (${k} cal)`, 'good'); g.event(`snared a ${name}`);
      if (big) { TRAPLINE.tookHare(g, st.x, st.y); HIDES.furred(g, 'hare'); }
    } else { st.result = 'empty'; g.log('The snare is empty.'); TRAPLINE.wornOut(g, st.x, st.y); }
    g.onStructures?.();
  }, wait > 0 ? `Too soon. Check again ${laterWords(wait)}` : undefined));
  if (!st.baited) {
    const bait = ['berries', 'roots', 'fish_raw', 'meat_raw'].find((k) => g.count(k) >= 100);
    out.push(g.act('bait', `Bait the snare${bait ? ` (100 cal of ${RESOURCES[bait].name.toLowerCase()})` : ''}`, 5, 1, () => {
      // #126: a raid in the middle of the job may have taken the scraps (fresh food is perishable).
      if (g.count(bait!) < 100) { g.log('Nothing left to bait the snare with.', 'warn'); return; }
      g.s.inv[bait!] -= 100; st.baited = true; g.log('Baited. That should draw something in.');
    }, bait ? undefined : 'Needs 100 cal of berries, roots or raw scraps'));
  }
  // #125: an intact snare can come up to be set somewhere else (the wire back; any bait is lost).
  out.push(g.act('snareup', 'Pull up the snare to move it', B.SNARE_PULL_MIN, 1, () => {
    g.s.structures = g.s.structures.filter((x) => x !== st);
    // #126: a raider tore it up while you worked: nothing left worth saving.
    if (st.result === 'lost') { g.onStructures?.(); g.log('Nothing left worth saving.'); return; }
    if (st.cord) g.s.gear.cordsnares = (g.s.gear.cordsnares ?? 0) + 1; else g.s.gear.snarewire++;
    g.onStructures?.();
    g.log(`You unfasten the snare and coil the ${st.cord ? 'cord' : 'wire'}. Set it again from the Build menu.`);
  }));
  return out;
}

  /** Net odds per fish roll: deep water fishes better; fouling cuts it until mended (issue #11). */
export function netOdds(g: Game, st: Structure): number {
  const deep = g.tileAt(st.x, st.y) === Tile.Deep;
  const iced = iceState(g.season) !== 'open' ? B.NET_UNDER_ICE : 1;
  return (deep ? B.NET_RATE_DEEP : B.NET_RATE_SHALLOW) * Math.max(B.NET_FOUL_FLOOR, 1 - B.NET_FOUL_PER_CHECK * (st.foul ?? 0)) * iced * WILD.lean(g);
}

/** Is the net locked in the ice? Once the lake has frozen over, only an open hole right above it lets you work it (#37). */
export function netIced(g: Game, st: Structure): boolean {
  const ice = iceState(g.season);
  // The creek runs open till the deep freeze.
  return ice === 'solid' || (ice === 'thin' && g.season > B.NET_THIN_ICE_LAST_DAY && g.tileAt(st.x, st.y) !== Tile.Creek);
}
export function netFrozen(g: Game, st: Structure): boolean {
  if (!netIced(g, st)) return false;
  const h = g.idx(st.x, st.y);
  return !(g.s.iceHoles.includes(h) && g.holeOpen(h));
}

export function netActions(g: Game, st: Structure): Action[] {
  const out: Action[] = [];
  const wait = 720 - (g.s.minute - st.lastCheck);
  const deep = g.tileAt(st.x, st.y) === Tile.Deep;
  // A midnight storm can rip it away in the middle of a job on it (the storm has said so).
  const gone = () => { const g1 = !g.s.structures.includes(st); if (g1) g.log('There is only a cut line where the net was.', 'warn'); return g1; };
  out.push(g.act('check', `Check the gill net (${deep ? 'deep water' : 'shallows'}${netIced(g, st) ? ', under the ice' : ''}${(st.foul ?? 0) >= 2 ? ', fouled' : ''})`, 30, 1.5, () => {
    if (gone()) return;
    st.lastCheck = g.s.minute;
    if (g.netFrozen(st)) { g.log('The net is frozen into the ice. Chop a hole right above it to work it from under the ice.', 'warn'); return; }
    if (netIced(g, st)) (g.s.iceUsed ??= {})[g.idx(st.x, st.y)] = g.s.minute; // working the net keeps its hole open
    const p = g.netOdds(st);
    const roll = g.shared('net', ANYWHERE);
    let n = 0;
    for (let i = 0; i < 3; i++) if (roll() < p) { g.landFish(roll, true); n++; }
    st.result = n ? 'caught' : 'empty';
    st.foul = (st.foul ?? 0) + 1;
    if (!n) g.log('The net is empty.');
    if (st.foul === 3) g.log('The net is fouled with weed and slime. Mend and clean it to fish well again.', 'warn');
    if (g.rng.chance(0.15)) g.wet(20);
    g.onStructures?.();
  }, wait > 0 ? `Too soon. Check again ${laterWords(wait)}` : undefined));
  if ((st.foul ?? 0) >= 2 && !g.netFrozen(st)) {
    out.push(g.act('mend', 'Pull, clean and mend the net (1 cordage)', 40, 2, () => {
      if (gone()) return;
      g.spend({ cordage: 1 }); st.foul = 0; g.wet(10); g.log('The net is clean and the holes are knotted shut.', 'good');
    }, g.count('cordage') < 1 ? 'Needs 1 cordage' : undefined));
  }
  // Owner, Dec 16: pull the net to set it somewhere else. Under the ice it comes up through the hole, but can't go back
  // until there's open water again (there won't be, this late). Its weed and slime come with it.
  const iced = netIced(g, st);
  out.push(g.act('netup', iced ? 'Pull the gill net up through the hole (it can\'t be set again under the ice)' : 'Pull up the gill net to set it somewhere else', B.NET_PULL_MIN, 2, () => {
    if (gone()) return;
    if (iced) (g.s.iceUsed ??= {})[g.idx(st.x, st.y)] = g.s.minute;
    g.s.structures = g.s.structures.filter((x) => x !== st);
    g.s.gear.nets++;
    if (st.foul) g.s.netFoul = st.foul;
    g.wet(15);
    g.log('You haul the net in hand over hand, cold and dripping, and coil it. Set it again from the Build menu at the water\'s edge.');
    g.onStructures?.();
  }, g.netFrozen(st) ? 'It\'s frozen into the ice. Chop a hole right above it first' : undefined));
  return out;
}

/** Bait and set a tip-up: decide now, from the shared luck, whether and when a fish will take it. */
export function setTipup(g: Game, st: Structure) {
  (g.s.iceUsed ??= {})[g.idx(st.x, st.y)] = g.s.minute; // working a tip-up keeps its hole open
  const roll = g.shared('tipup', ANYWHERE);
  const bait = ['fish_raw', 'meat_raw'].find((k) => g.count(k) >= 50);
  if (bait) g.s.inv[bait] -= 50;
  st.baited = !!bait;
  const p = Math.min(0.85, g.fishRate() * B.TIPUP_BITE * (bait ? 1.3 : 1) * (st.bone ? B.BONE_HOOK_MULT : 1));
  st.biteAt = roll() < p ? g.s.minute + 30 + Math.floor(roll() * (B.TIPUP_WINDOW - 30)) : null;
  st.lastCheck = g.s.minute;
  st.result = undefined;
}

/** Is the flag up? */
export function tipupFlag(g: Game, st: Structure): boolean {
  return st.biteAt != null && g.s.minute >= st.biteAt;
}

export function tipupActions(g: Game, st: Structure): Action[] {
  const out: Action[] = [];
  const flag = g.tipupFlag(st);
  const since = g.s.minute - st.lastCheck;
  out.push(g.act('tipup', flag ? 'The flag is up! Pull in the tip-up line' : `Check the tip-up (flag down, ${agoWords(since)})`, 10, 1.5, () => {
    const roll = g.shared('tipup-pull', ANYWHERE);
    (g.s.iceUsed ??= {})[g.idx(st.x, st.y)] = g.s.minute;
    if (g.tipupFlag(st)) {
      const waited = g.s.minute - st.biteAt!;
      if (roll() < (waited > B.TIPUP_HOLD ? 0.5 : st.bone ? B.BONE_TIPUP_ESCAPE : B.TIPUP_ESCAPE)) {
        const hook = roll() < (st.bone ? B.BONE_TIPUP_LOSE : B.TIPUP_LOSE_HOOK);
        g.morale(-2);
        g.log(`The line is slack. Whatever took it is gone${hook ? `, and so is the ${st.bone ? 'bone ' : ''}hook` : ''}.`, 'warn');
        if (hook) { g.s.structures = g.s.structures.filter((x) => x !== st); g.onStructures?.(); return; }
      } else g.landFish(roll);
    } else g.log(st.baited ? 'Nothing yet. The bait is still on.' : 'Nothing yet.');
    g.setTipup(st);
    g.log(st.baited ? 'You re-bait the hook and reset the flag.' : 'You reset the flag. Raw fish or meat on the hook would help.');
    g.onStructures?.();
  }, !flag && since < 60 ? 'Just set. Give it time' : undefined));
  out.push(g.act('tipup-pull', 'Take the tip-up down (keep the hook)', 5, 1, () => {
    (g.s.iceUsed ??= {})[g.idx(st.x, st.y)] = g.s.minute;
    if (st.bone) g.s.gear.bonehooks = (g.s.gear.bonehooks ?? 0) + 1; else g.s.gear.hooks++;
    g.gain('stick', 2);
    g.s.structures = g.s.structures.filter((x) => x !== st);
    g.onStructures?.();
    g.log('You wind in the line and pocket the hook.');
  }));
  return out;
}

  /** Notice fresh big-game tracks when you walk into a chunk that has them. */
export function lookForTracks(g: Game, x: number, y: number) {
  const t = g.tileAt(x, y);
  if (t !== Tile.Forest && t !== Tile.Meadow && t !== Tile.Bog) return;
  const chunk = g.chunkOf(x, y);
  const seen = g.s.tracks;
  if (seen && seen.chunk === chunk && seen.day === g.day) return;
  if (!g.tracksIn(chunk)) return;
  g.s.tracks = { chunk, day: g.day };
  if (YARD.yardTracks(g, chunk, g.day)) return; // you know what made these
  const kind = trackKind(g, chunk);
  g.log(`Fresh ${kind} tracks cross the ground here.${g.has('bow') ? ' A good place to hunt at dawn or dusk, if you keep quiet.' : ''}`, 'good');
}

/** Which animal left the tracks in a patch of ground: moose, always, where they yard. Told in the log, and drawn and heard in both games. */
export function trackKind(g: Game, chunk: number): 'moose' | 'deer' {
  return YARD.yardTracks(g, chunk, g.day) !== null || hash2(g.s.seed, chunk) % 4 === 0 ? 'moose' : 'deer';
}

  /** Are there fresh big-game tracks in this chunk today (same for everyone on the seed)? */
export function tracksIn(g: Game, chunk: number, day = g.day): boolean {
  const yard = YARD.yardTracks(g, chunk, day);
  if (yard !== null) return yard;
  const density = B.TRACK_DENSITY * (YARD.yardOn(g, day) ? B.YARD_HOME : 1) * (g.seasonOf(day) >= B.LATE_GAME_DAY ? B.LATE_GAME : 1) * (dayClimate(g.s.seed, day, g.sky).mark === 'breaks' ? B.MOVING_TRACKS : 1);
  return hash2(hash2(g.s.seed, 0x7a11c), chunk * 64 + Math.floor(day / 2)) / 4294967296 < density;
}

/** Fresh meat and fish (and fat): what a bear smells, and what draws the camp robbers (#58). */
export const PERISHABLE = ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked', 'organ', 'fat'];
export function perishableKcal(inv: Record<string, number>): number {
  return PERISHABLE.reduce((a, k) => a + (inv[k] ?? 0), 0);
}

/** What a bear smells round you: fresh food you hold, hides still wet (#296), and within 10 tiles half a kill left lying, and the guts of one (#295). */
export function bearSmell(g: Game, cc = g.s.carcass): number {
  const nearKill = cc && Math.hypot(cc.x - g.s.x, cc.y - g.s.y) < 10 ? cc.kcal * 0.5 : 0;
  const p = g.s.guts, nearGuts = p && Math.hypot(p.x - g.s.x, p.y - g.s.y) < 10 ? B.GUTS_BEAR : 0;
  return perishableKcal(g.s.inv) + HIDES.reek(g) + nearKill + nearGuts;
}

/**
 * #93: could a bear come tonight? Before its den (day 26), drawn by enough smell, with no cache in
 * reach and no harmonica this evening. Only the conditions, never the roll: the renderer reads it
 * to show a shape at the treeline, and the night check rolls on top of it. `cc` is the kill as the
 * night found it (scavengers may have just finished it).
 */
export function bearDrawn(g: Game, cc = g.s.carcass): boolean {
  if (g.season >= 26) return false; // denned up (a hard winter, #117, sends it early)
  const cache = g.s.structures.some((st) => st.type === 'cache' && st.built && Math.hypot(st.x + 0.5 - g.s.x, st.y + 0.5 - g.s.y) <= B.CACHE_REACH);
  return bearSmell(g, cc) > 700 && !cache && !musicTonight(g);
}

/** The harmonica by the fire this evening: it keeps a bear off tonight (the kit's promise), the wild one too. */
export function musicTonight(g: Game): boolean {
  return g.s.musicAt !== undefined && g.s.minute - g.s.musicAt < B.MUSIC_BEAR_MIN;
}

export function nightEvents(g: Game) {
  const day = g.day;
  LOAD.night(g); // #293: what lies where you aren't
  // A cache only guards the food if it's near where you spend the night.
  const cache = g.s.structures.find((st) => st.type === 'cache' && st.built && Math.hypot(st.x + 0.5 - g.s.x, st.y + 0.5 - g.s.y) <= B.CACHE_REACH);
  // Energy bars are sealed in foil: the mice can't get at them.
  const dried = ['fish_dried', 'meat_dried', 'trailmix', 'pemmican', 'bannock', 'tallow'].reduce((a, k) => a + (g.s.inv[k] ?? 0), 0);
  if (!cache && dried > 300 && g.rng.chance(0.08)) {
    for (const k of ['fish_dried', 'meat_dried', 'trailmix', 'pemmican', 'bannock', 'tallow']) g.s.inv[k] = Math.floor((g.s.inv[k] ?? 0) * 0.85);
    g.morale(-4);
    g.log('Mice got into your food in the night. A raised cache would stop them.', 'bad');
  }
  // Scavengers work on a kill left in the woods.
  const cc = g.s.carcass;
  if (cc) {
    const wolves = g.seasonOf(day) >= 28;
    const take = wolves ? 0.4 : 0.25;
    cc.kcal = Math.floor(cc.kcal * (1 - take * CARCASS.nightTake(g, cc))); // #295: the guts bring more of them
    if (cc.kcal < 500) { g.s.carcass = null; g.log(`Scavengers finished off what was left of the ${cc.kind}.`, 'warn'); }
    else g.log(`${wolves ? 'Wolves' : 'Scavengers'} worked on the ${cc.kind} in the night. About ${num(cc.kcal)} calories are left out there.`, 'warn');
    g.onStructures?.();
  }
  // #117 wild: on the bold bear's (or the wolves') night every camp gets a visit.
  const bold = WILD.predatorTonight(g);
  if (bold) {
    if (boldNight(g, bold, !!cache, cc)) return;
  // The bear follows its nose: the more fresh meat and fish around camp, the likelier a visit.
  } else if (bearDrawn(g, cc) && g.rng.chance(Math.min(0.35, 0.04 + bearSmell(g, cc) / 15000))) {
    if (WINTER.sprayOff(g, true)) { RAIDERS.raiderNight(g, !!cache); return; } // #58: driven off before it charges or takes anything
    const fire = g.s.structures.some((st) => st.type === 'campfire' && st.fuel > 0 && Math.hypot(st.x - g.s.x, st.y - g.s.y) < 4);
    if (!fire && g.rng.chance(0.12)) {
      g.leave('evac', 'A bear came into camp after your food and charged. You hit the SOS button.');
      return;
    }
    g.s.survivor.morale = Math.max(0, g.s.survivor.morale - 15);
    // Drawn by a kill left near camp, it can come when you hold no fresh food yourself: then there's nothing to take.
    if (perishableKcal(g.s.inv) <= 0) {
      g.log(`A bear came through camp in the night, drawn by the ${cc ? cc.kind : 'smell'}, nosing through everything. You lay still until it was gone. Keep a kill farther from where you sleep.`, 'bad');
      g.event('a bear came through camp');
    } else {
      for (const k of PERISHABLE) g.s.inv[k] = Math.floor((g.s.inv[k] ?? 0) * 0.35);
      g.log('A bear raided your camp in the night and got most of your fresh food. A food cache or salt-curing would keep it safe.', 'bad');
      g.event('a bear raided camp');
      g.onPublic?.(`had their camp raided by a bear on day ${day}`);
    }
  }
  // #100: from the lean late season, raiders that leave sign before they take anything (no more
  // pure-luck wolf nights: they come only for what you leave out, and never through a cache).
  RAIDERS.raiderNight(g, !!cache);
}

function pickWeighted(ws: number[], roll: Roll): number {
  const total = ws.reduce((a, b) => a + b, 0);
  let r = roll() * total;
  for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r <= 0) return i; }
  return ws.length - 1;
}

/**
 * #117 wild: the bold visitor's night. It comes to every camp whether or not it smells food. A cache in
 * reach and a clean camp still send it off; otherwise it takes the fresh food, and a fire no longer
 * keeps it from charging, though it makes a charge much less likely. Everyone in the challenge faces the
 * same roll (WILD.predatorRoll); their own camp decides what it means. True if the run ended.
 */
function boldNight(g: Game, kind: 'bear' | 'wolves', cache: boolean, cc = g.s.carcass): boolean {
  const bear = kind === 'bear';
  // The harmonica keeps a bear off, this one too (wolves don't care).
  if (bear && musicTonight(g)) {
    g.log('Something heavy moved round the edge of camp in the night, but it never came in. The music seems to have put it off.', 'warn');
    return false;
  }
  if (cache && bearSmell(g, cc) <= 700) {
    g.log(bear ? 'Something heavy circled camp in the night, sniffed at the cache, and moved off.' : 'Wolves circled camp in the night. They found nothing to take and drifted off.', 'warn');
    return false;
  }
  if (WINTER.sprayOff(g, bear)) return false; // #58
  const fire = g.s.structures.some((st) => st.type === 'campfire' && st.fuel > 0 && Math.hypot(st.x - g.s.x, st.y - g.s.y) < 4);
  if (WILD.predatorRoll(g) < (fire ? B.WILD_PREDATOR_FIRE : B.WILD_PREDATOR_DARK)) {
    g.leave('evac', bear ? `Emergency evacuation: a bear walked into camp in the night${fire ? ', right past the fire,' : ''} and charged. You hit the SOS button.`
      : 'Emergency evacuation: the wolves came into camp in the night, and one went for you. You hit the SOS button.');
    return true;
  }
  // The fright costs the same either way; only what it says depends on what there was to take (#121).
  g.s.survivor.morale = Math.max(0, g.s.survivor.morale - 15);
  if (perishableKcal(g.s.inv) <= 0) {
    g.log(bear ? 'A bear came through camp in the night, nosing through everything. You lay still until it was gone.'
      : 'Wolves came right into camp in the night, nosing through everything. You lay still until they were gone.', 'bad');
    g.event(bear ? 'a bear came through camp' : 'wolves came through camp');
    return false;
  }
  for (const k of PERISHABLE) g.s.inv[k] = Math.floor((g.s.inv[k] ?? 0) * 0.35);
  g.log(bear ? 'A bear came through camp in the night and got most of your fresh food. It didn\'t care about the fire.' : 'Wolves came right into camp in the night and got most of your fresh food.', 'bad');
  g.event(bear ? 'a bear raided camp' : 'wolves raided camp');
  // The challenge feed hears of it, as it hears of any raid.
  g.onPublic?.(`had their camp raided by ${bear ? 'a bear' : 'wolves'} on day ${g.day}`);
  return false;
}


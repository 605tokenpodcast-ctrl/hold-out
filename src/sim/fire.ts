/** Fire: lighting, cooking, boiling, smoking and evenings by the fire. */
import type { Game } from './game';
import * as B from './balance';
import * as MEDICAL from './medical';
import { iceState, snowCover } from './climate';
import { STOMACH_MAX, type Structure, type Action } from './state';
import { meal } from './food';
import { num } from './data';
import * as COUNTRY from './country';
import { yardNoise } from './yard';

  /** Light a fire: matches almost never fail; the ferro rod struggles in wet and wind (issue #12). */
export function strike(g: Game): boolean {
  const w = g.climate.weather;
  const covered = !!g.shelterHere();
  if (g.s.gear.matches > 0) {
    g.s.gear.matches--;
    if (g.s.gear.matches === 0) g.log('That was your last match. Back to the ferro rod.', 'warn');
    if (w === 'blizzard' && !covered && g.rng.chance(0.1)) { g.log('The wind snuffs the match out.', 'warn'); return false; }
    return true;
  }
  const weather = !covered && (w === 'rain' || w === 'snow' || w === 'blizzard' || w === 'wind') ? 0.3 : 0;
  const wet = g.s.survivor.wetness > 40 ? 0.3 : 0;
  const fail = (weather + wet) * (g.has('ferro2') ? 0.3 : 1);
  if (g.rng.chance(fail)) { g.log(wet ? 'Your hands are too wet and cold. The sparks won\'t take.' : 'The sparks won\'t take in this weather.', 'warn'); return false; }
  return true;
}

/** #272: a handful of flour in the pot makes a meal of a fish broth. You eat it there, out of the pot. */
function broth(g: Game, on: string, mins: number, coalsShort: (m: number) => string | undefined): Action[] {
  const fish = () => Math.min(B.BROTH_FISH, g.count('fish_raw') + g.count('fish_cooked')), flour = () => Math.min(B.BROTH_FLOUR, g.count('flour'));
  if (!g.has('pot') || fish() <= 0) return [];
  // The pot gets as much out of the fish as a stew does.
  const kcal = () => Math.round(fish() * 1.1) + flour();
  return [g.act('broth', `Thicken a fish broth with flour${on}`, mins, 1.2, () => {
    if (fish() <= 0 || flour() <= 0 || g.count('water') < 1) { g.log('There is nothing left to put in the pot.', 'warn'); return; }
    const k = Math.min(kcal(), Math.floor(STOMACH_MAX - g.s.survivor.stomach)); let need = fish();
    if (k <= 0) { g.log('You are too full to eat more.'); return; }
    for (const r of ['fish_cooked', 'fish_raw']) { const n = Math.min(need, g.count(r)); if (n) g.s.inv[r] = g.count(r) - n; need -= n; }
    g.spend({ water: 1, flour: flour() });
    const v = g.s.survivor; v.hydration = Math.min(100, v.hydration + B.BROTH_DRINK);
    if (!g.s.dayFlags.used.includes('broth')) { g.s.dayFlags.used.push('broth'); g.morale(B.BROTH_MORALE); }
    meal(g, 'broth', k, 'Fish broth, thick with flour. You drink it scalding, straight from the pot, and feel it go all the way down.');
  }, g.count('water') < 1 ? 'Needs 1 L of clean water' : STOMACH_MAX - g.s.survivor.stomach < kcal() ? 'You are too full to eat more' : coalsShort(mins))];
}

export function fireActions(g: Game, st: Structure): Action[] {
  const out: Action[] = [];
  const live = st.fuel > 0;
  const coals = !live && (st.coals ?? 0) > 0;
  // A fire holds so much and no more. With no room for even a stick, wood put on it would be gone for nothing.
  const full = st.fuel > B.FIRE_FULL - 35 ? 'The fire is heaped as high as it will go' : undefined;
  const feed = (mins: number) => { st.fuel = Math.min(B.FIRE_FULL, st.fuel + mins); };
  if ((live || coals) && g.count('log') > 0) out.push(g.act('fuel-log', `Add a log to the ${live ? 'fire' : 'coals'}`, 2, 1, () => { g.spend({ log: 1 }); g.maybeBurn(0.01); feed(120); st.coals = 0; g.onStructures?.(); }, full));
  if (live && g.count('log') >= 3) out.push(g.act('bank', 'Bank the fire with 3 logs for the night', 5, 1, () => { g.spend({ log: 3 }); feed(480); g.log('You bank the fire with three big logs. It will smoulder for hours.'); g.onStructures?.(); }, full));
  if (live && g.count('stick') > 0) out.push(g.act('fuel-stick', 'Add sticks to the fire', 1, 1, () => { g.spend({ stick: 1 }); feed(35); g.onStructures?.(); }, full));
  if (coals) {
    out.push(g.act('relight', 'Blow the coals back to life (1 stick)', 2, 1, () => {
      g.spend({ stick: 1 }); st.fuel = 45; st.coals = 0; g.onStructures?.(); g.log('The coals glow and the sticks catch.', 'good');
    }, g.count('stick') < 1 ? 'Needs 1 stick' : undefined));
  } else if (!live) {
    const can = g.count('stick') >= 2 && g.count('bark') >= 1;
    const mins = g.s.gear.matches > 0 ? 5 : 15;
    out.push(g.act('relight', `Relight the fire (${g.s.gear.matches > 0 ? 'match' : 'ferro rod'})`, mins, 1.5, () => {
      g.spend({ stick: 2, bark: 1 });
      if (!g.strike()) return;
      st.fuel = 60; g.onStructures?.(); g.log('The fire catches.', 'good');
    }, can ? undefined : 'Needs 2 sticks and 1 birch bark'));
  }
  if (!live && !coals) return out;
  const slow = coals ? B.COAL_COOK : 1;
  const on = coals ? ' on the coals' : '';
  // Coals only last so long (issue #16): nothing on them may take longer than the heat left.
  const heat = coals ? (st.coals ?? 0) : Infinity;
  const coalsShort = (mins: number) => (mins > heat ? 'Not enough heat left in the coals' : undefined);
  out.push(...COUNTRY.renderOption(g, slow, coalsShort)); // #53
  const rawFish = g.count('fish_raw'), rawMeat = g.count('meat_raw');
  if (rawFish + rawMeat > 0) {
    const perK = (g.has('pan') ? 8 : 15) * slow;
    const kcal = Math.min(rawFish + rawMeat, coals ? Math.floor((heat / perK) * 1000) : Infinity);
    const mins = Math.min(heat, Math.max(10, Math.round((kcal / 1000) * perK)));
    const part = kcal < rawFish + rawMeat ? ` (${num(kcal)} of ${num(rawFish + rawMeat)} cal)` : ` (${num(kcal)} cal)`;
    out.push(g.act('cook', `Cook fish and meat${on}${part}`, mins, 1.2, () => {
      // Read what is left now: food can spoil or be stolen while it cooks. Fish first, then meat, up to the batch.
      const bonus = g.has('pot') ? 1.1 : 1;
      let room = kcal;
      const fishNow = Math.min(room, g.count('fish_raw')); room -= fishNow;
      const meatNow = Math.min(room, g.count('meat_raw'));
      if (fishNow + meatNow <= 0) { g.log('There is nothing left to cook.', 'warn'); return; }
      g.s.inv.fish_raw = g.count('fish_raw') - fishNow; g.s.inv.meat_raw = g.count('meat_raw') - meatNow;
      g.gain('fish_cooked', Math.round(fishNow * bonus));
      g.gain('meat_cooked', Math.round(meatNow * bonus));
      g.comfort('cook', g.has('pan') ? 4 : 2);
      g.log(`Cooked ${num(fishNow + meatNow)} calories of food${bonus > 1 ? ' into a stew' : ''}.`, 'good');
    }, coals && (heat < 10 || kcal <= 0) ? 'Not enough heat left in the coals' : undefined));
  }
  if (g.count('flour') > 0) {
    out.push(g.act('bannock', `Bake bannock${on} (500 cal of flour)`, Math.round(25 * slow), 1.2, () => {
      const k = Math.min(500, g.count('flour'));
      g.s.inv.flour -= k; g.gain('bannock', k); g.morale(3); g.log(`Baked bannock (${k} cal). Smells like home.`, 'good');
    }, coalsShort(Math.round(25 * slow))));
    out.push(...broth(g, on, Math.round(30 * slow), coalsShort));
  }
  if (g.has('pot')) {
    const carried = g.count('lakewater') >= 1;
    const byLake = (g.waterNear() !== null && !g.lakeFrozen()) || (g.creekNear() && iceState(g.season) !== 'solid') || g.iceHoleNear();
    const snow = snowCover(g.season) > 0.2;
    // With no snow on the ground yet (autumn), the only water is the lake's (#24).
    const src = carried ? 'carried' : byLake ? 'lake' : snow ? 'snow' : 'lake';
    const label = src === 'carried' ? 'Boil the lake water you carried' : src === 'lake' ? 'Boil lake water (2 L)' : 'Melt and boil snow (2 L)';
    out.push(g.act('boil', label + on, Math.round((src === 'snow' ? 40 : 25) * slow), 1.2, () => {
      const n = Math.min(2, 6 - g.count('water'), src === 'carried' ? g.count('lakewater') : 2);
      if (src === 'carried') g.s.inv.lakewater -= n;
      g.gain('water', n); g.log(`+${n} L of clean water.`);
    }, (carried || byLake || snow) ? (g.count('water') >= 6 ? 'You can only carry 6 L' : coalsShort(Math.round((src === 'snow' ? 40 : 25) * slow))) : 'Fill your pot at the lake first'));
    // #39: spruce-needle tea keeps scurvy away all winter. Its own id, so the sick-stomach tea below replays unchanged.
    out.push(g.act('tea-c', 'Brew spruce-needle tea (1 L water, 2 boughs)', Math.round(30 * slow), 1, () => {
      g.spend({ water: 1, bough: 2 });
      MEDICAL.usedRemedy(g, 'tea-c');
      g.vitamin(B.VITC_TEA);
      g.s.survivor.hydration = Math.min(100, g.s.survivor.hydration + 20);
      g.morale(1);
      g.log('Hot, bitter and piney: spruce-needle tea. It\'s full of vitamin C.', 'good');
    }, g.count('water') < 1 || g.count('bough') < 2 ? 'Needs 1 L of clean water and 2 spruce boughs' : MEDICAL.remedyWait(g, 'tea-c') ?? coalsShort(Math.round(30 * slow))));
    // Field medicine: spruce-needle tea settles the gut (issue #12).
    if (g.s.survivor.illnessMin > 0) {
      out.push(g.act('tea', 'Brew spruce-needle tea for your stomach (1 L water, 2 boughs)', Math.round(30 * slow), 1, () => {
        g.spend({ water: 1, bough: 2 });
        MEDICAL.usedRemedy(g, 'tea');
        const v = g.s.survivor;
        v.illnessMin = Math.floor(v.illnessMin * B.TEA_ILLNESS);
        v.hydration = Math.min(100, v.hydration + 20);
        g.morale(2);
        g.log('Bitter, piney and hot. Your stomach eases a little.', 'good');
      }, g.count('water') < 1 || g.count('bough') < 2 ? 'Needs 1 L of clean water and 2 spruce boughs' : MEDICAL.remedyWait(g, 'tea') ?? coalsShort(Math.round(30 * slow))));
    }
  }
  // No pot: the frying pan boils a litre at a time, but can't carry water, so only by open water or on snow.
  else if (g.has('pan')) {
    const byLake = (g.waterNear() !== null && !g.lakeFrozen()) || (g.creekNear() && iceState(g.season) !== 'solid') || g.iceHoleNear();
    const snow = snowCover(g.season) > 0.2;
    const src = byLake ? 'lake' : snow ? 'snow' : null;
    const mins = Math.round(B.PAN_BOIL[src === 'snow' ? 1 : 0] * slow);
    out.push(g.act('boil', (src === 'snow' ? 'Melt and boil snow in your pan (1 L)' : 'Boil lake water in your pan (1 L)') + on, mins, 1.2, () => {
      g.gain('water', 1); g.log('+1 L of clean water.');
    }, !src ? 'The pan can\'t carry water: boil it at a fire by the water' : g.count('water') >= 6 ? 'You can only carry 6 L' : coalsShort(mins)));
  }
  if (!live) return out;
  const rack = g.s.structures.find((o) => o.type === 'rack' && o.built && Math.hypot(o.x - st.x, o.y - st.y) <= 3);
  const smokeable = ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked'].reduce((a, k) => a + g.count(k), 0);
  if (rack && smokeable > 0) {
    const batch = Math.min(smokeable, B.SMOKE_BATCH);
    out.push(g.act('smoke', `Smoke a batch on the rack (${num(batch)} of ${num(smokeable)} cal)`, 240, 1.2, () => {
      // The rack holds one batch: fish first, then meat, cooked before raw.
      let room = B.SMOKE_BATCH, fish = 0, meat = 0;
      for (const k of ['fish_cooked', 'fish_raw', 'meat_cooked', 'meat_raw']) {
        const n = Math.min(room, g.count(k));
        g.s.inv[k] = (g.s.inv[k] ?? 0) - n;
        room -= n;
        if (k.startsWith('fish')) fish += n; else meat += n;
      }
      if (fish + meat <= 0) { g.log('There is nothing left to smoke.', 'warn'); return; }
      g.s.inv.fish_dried = (g.s.inv.fish_dried ?? 0) + Math.round(fish * 0.9);
      g.s.inv.meat_dried = (g.s.inv.meat_dried ?? 0) + Math.round(meat * 0.9);
      const left = ['fish_raw', 'fish_cooked', 'meat_raw', 'meat_cooked'].reduce((a, k) => a + g.count(k), 0);
      g.log(`Smoked ${num(fish + meat)} calories. It will keep through the winter.${left ? ` ${num(left)} still to do.` : ''}`, 'good');
    }));
  }
  // The harmonica needs a fire to play by. Its noise keeps the bear off tonight, and spooks the game nearby.
  if (g.has('harmonica') && !g.s.dayFlags.used.includes('harmonica')) {
    out.push(g.act('harmonica', 'Play the harmonica by the fire', 30, 1, () => {
      g.comfort('harmonica', 8);
      g.s.musicAt = g.s.minute;
      g.s.noiseUntil = Math.max(g.s.noiseUntil ?? 0, g.s.minute + B.MUSIC_NOISE); yardNoise(g);
      // The bear comes at 2 AM (nightEvents): say what the music does only if it still carries that far
      // (at 2 AM itself tonight's check has just gone by while you played).
      const toNight = (120 - (g.s.minute % 1440) + 1440) % 1440;
      g.log(toNight > 0 && toNight < B.MUSIC_BEAR_MIN ? 'You play every song you know twice. No bear will come near camp tonight, but the game nearby has gone quiet.'
        : 'You play every song you know twice. It lifts your spirits, but the game nearby has gone quiet. Played in the evening, it would keep a bear off for the night.', 'good');
    }, undefined, 'harmonica'));
  }
  return out;
}

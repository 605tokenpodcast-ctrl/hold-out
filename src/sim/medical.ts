/** The medics: check-ins, pulls, warnings, the first-aid kit and field medicine. */
import type { Game } from './game';
import * as B from './balance';
import { sunTimes } from './climate';
import { hash2 } from './rng';
import type { Action } from './state';
import { laterWords } from './data';
import { daysShut } from './mind';

/** #99: a salt for the hour the medics come, so it shares no stream with anything else. */
const CHECKIN_SALT = 0x0c4ec1;

/**
 * #99: the minute on `day` the medics come, if they come that day: a daylight minute, from an hour
 * after sunrise to an hour before sunset. A pure hash of the seed and the day, never g.rng, so the
 * game's dice roll exactly as before. Never shown.
 */
export function checkinMinute(seed: number, day: number): number {
  const { rise, set } = sunTimes(day);
  const a = Math.ceil((rise + 1) * 60), b = Math.floor((set - 1) * 60);
  return (day - 1) * 1440 + a + (hash2(hash2(seed, CHECKIN_SALT), day) % Math.max(1, b - a + 1));
}

/**
 * #99: at the day change, book today's check-in for a daylight minute. The regular one also sets
 * the next regular day (the same g.rng draw, at the same moment, as before #99). An extra one,
 * called after a warning, doesn't move the regular schedule.
 */
export function bookCheckin(g: Game, extra = false) {
  const s = g.s;
  if (!extra) {
    s.lastCheckinDay = g.day;
    s.nextCheckinDay = g.day + g.rng.int(B.CHECKIN_MIN_DAYS, B.CHECKIN_MAX_DAYS);
  }
  s.checkinAt = checkinMinute(s.seed, g.day);
  s.checkinExtra = extra;
}

/** #99: in a blizzard nobody flies or takes a boat out: the check-in is a call on the radio. */
export const medicsGrounded = (g: Game) => g.climate.weather === 'blizzard';

/**
 * The medics look you over (#99: in person, at the minute booked for today; on the radio in a
 * blizzard). Enough red flags and they take you out. `unscheduled` is the extra check-in after a warning.
 */
export function medicalCheckin(g: Game, unscheduled = false) {
  const v = g.s.survivor;
  const radio = medicsGrounded(g);
  if (radio) g.log(unscheduled
    ? 'The radio crackles. The medics, for the extra check-in: "We can\'t fly in this. We\'ll do it on the radio."'
    : 'The radio crackles. The medics: "We can\'t fly in this. Talk to you on the radio."', 'radio');
  // The medic's words, face to face (or down the radio).
  const said = (words: string) => g.log(radio ? `Medic check-in: "${words}"` : `The medic looks you over. "${words}"`, radio ? 'radio' : 'medic');
  const flags: string[] = [];
  const lost = (v.startWeight - v.weight) / v.startWeight;
  if (lost > B.WEIGHT_FLAG) flags.push("you've lost too much weight");
  if (v.illnessMin > 0) flags.push("you're sick");
  if (v.cut > 1440) flags.push('that wound is infected');
  if (g.s.frostbite > 0) flags.push('the frostbite');
  if (v.morale < 15) flags.push(radio ? "you don't sound like yourself" : "you don't seem like yourself");
  if (v.core < 95) flags.push("you're too cold");
  if (flags.length >= 3 || (flags.length >= 2 && v.warned.checkin)) {
    g.leave('medical', `Medical check-in: ${flags.join(', ')}. The medics decided to pull you.`);
    return;
  }
  // Advice only: vitamin C (#39) and a lean diet (#40) are never reasons to pull you.
  const advice: string[] = [];
  if ((v.vitC ?? 100) < B.VITC_WARN) advice.push('brew some spruce-needle tea for those gums');
  if ((g.s.leanDays ?? 0) >= B.LEAN_WARN) advice.push('get some fat in you: fish, marrow, the fat off a kill');
  if (daysShut(g) >= B.MIND_SEEN) advice.push('get out of sight of camp for an hour or two, you have been looking at the same walls too long');
  const tip = advice.length ? ` And ${advice.join(', and ')}.` : '';
  if (flags.length) {
    v.warned.checkin = true;
    said(`We're worried: ${flags.join(', ')}. Get that sorted before the next check-in or we pull you.${tip}`);
  } else {
    v.warned.checkin = false;
    said(`Vitals look okay. Keep it up out there.${tip}`);
  }
}

export function checkExits(g: Game) {
  const v = g.s.survivor;
  if (g.s.exit) return;
  if (v.core < 86) return g.leave('evac', 'Severe hypothermia. You lost the ability to help yourself and the rescue team came in.');
  if (v.core < 92) {
    v.hypoMin++;
    if (v.hypoMin === 180 && !v.warned.hypo) { v.warned.hypo = true; g.log('Medic on the radio: "Your core temperature is dangerously low. Get warm now or we are coming to get you."', 'radio'); }
    if (v.hypoMin >= 300) return g.leave('medical', 'Medical pull: moderate hypothermia lasted too long.');
  } else { v.hypoMin = Math.max(0, v.hypoMin - 2); if (v.core > 96) v.warned.hypo = false; }
  const lostPct = (v.startWeight - v.weight) / v.startWeight;
  if (lostPct >= B.WEIGHT_WARN && !v.warned.weight) { v.warned.weight = true; g.log('Medic on the radio: "You\'re getting too thin. Any more and we pull you. We\'ll call tomorrow for an extra check-in."', 'radio'); g.callCheckin(); }
  if (lostPct >= B.WEIGHT_PULL) return g.leave('medical', `Medical pull: you lost ${(lostPct * 100).toFixed(0)}% of your body weight.`);
  if (v.hydration <= 0) {
    v.dehydMin++;
    if (v.dehydMin === 60) g.log('Medic on the radio: "You are severely dehydrated. Drink now."', 'radio');
    if (v.dehydMin >= 240) return g.leave('medical', 'Medical pull: severe dehydration.');
  } else v.dehydMin = 0;
  if (v.cut >= 4 * 1440) return g.leave('medical', 'Medical pull: an infected wound spread.');
  if (g.s.despairMin >= B.DESPAIR_WARN_MIN && !v.warned.despair) { v.warned.despair = true; g.log('Medic on the radio: "We\'re hearing you\'re in a really dark place. We\'ll call tomorrow to check on you. If it doesn\'t lift, we\'re coming in."', 'radio'); g.callCheckin(); }
  if (g.s.despairMin === 0) v.warned.despair = false;
  if (g.s.despairMin >= B.DESPAIR_PULL_MIN) return g.leave('medical', 'Medical pull: after too long at rock bottom, the psych team decided it was time to bring you home.');
}

  /** A warning books an extra check-in for tomorrow, never in the same minute (issue #10). */
export function callCheckin(g: Game) {
  const s = g.s;
  if (!s.pendingCheckinDay && (s.nextCheckinDay ?? 0) > g.day + 1) s.pendingCheckinDay = g.day + 1;
}

/** Field remedies can each be used once per 12 game hours (issue #16). Returns why not, or undefined. */
export function remedyWait(g: Game, id: string): string | undefined {
  const last = g.s.remedyAt?.[id];
  if (last === undefined) return undefined;
  const left = last + B.REMEDY_COOLDOWN - g.s.minute;
  return left > 0 ? `Only twice a day. Try again ${laterWords(left)}` : undefined;
}
export function usedRemedy(g: Game, id: string) {
  (g.s.remedyAt ??= {})[id] = g.s.minute;
}

/** Field medicine for when the first-aid kit runs out (issue #12). Slower and less sure than the kit. */
export function remedyOptions(g: Game): Action[] {
  const v = g.s.survivor;
  const out: Action[] = [];
  // Washing and pitch each work once per 12 hours, and can be used together. An infected wound (a day
  // or more old) only gets better with pitch or the first-aid kit: washing alone just slows it down.
  if (v.cut >= 0) {
    const infected = v.cut >= 1440;
    out.push(g.act('wash', infected ? 'Wash the infected wound (1 L): only slows it' : 'Wash the wound with boiled water (1 L)', 15, 1, () => {
      g.spend({ water: 1 });
      usedRemedy(g, 'wash');
      // Field care isn't a sure thing (issue #16): sometimes dirt stays in the cut and it can still go bad.
      // The multi-tool's tweezers get it out (kit tradeoffs, Dec 13).
      if (!infected && !g.has('multitool') && g.rng.chance(B.FIELD_CARE_FAIL)) g.log('You flush it as best you can, but it still looks dirty. Try again later, or use the first-aid kit.', 'warn');
      else if (!infected) { v.cut = -1; g.log('Washed out clean. It should heal on its own now.', 'good'); }
      else { v.cut = Math.max(0, v.cut - B.WASH_INFECTED); g.log('You flush the infected wound. That slows it, but washing alone won\'t beat it: dress it with spruce pitch too.', 'good'); }
    }, g.count('water') < 1 ? 'Needs 1 L of clean water' : remedyWait(g, 'wash')));
  }
  if (v.cut >= 0 || (g.s.burnMin ?? 0) > 0) {
    const label = v.cut >= 1440 ? 'Dress the infection with spruce pitch: draws it out' : v.cut >= 0 ? 'Dress the cut with spruce pitch' : 'Dress the burn with spruce pitch';
    out.push(g.act('pitch-dress', label, 20, 1, () => {
      g.spend({ pitch: 1 });
      usedRemedy(g, 'pitch');
      if (v.cut >= 0) {
        if (v.cut < 1440 && !g.has('multitool') && g.rng.chance(B.FIELD_CARE_FAIL)) g.log('The pitch won\'t take on the wet, dirty cut. It may still go bad.', 'warn');
        else if (v.cut < 1440) { v.cut = -1; g.log('The pitch seals the cut. Old woods medicine.', 'good'); }
        else { v.cut = Math.max(0, v.cut - B.PITCH_INFECTED); g.log('The pitch draws at the infection. Keep at it twice a day.', 'good'); }
      } else { g.s.burnMin = Math.floor((g.s.burnMin ?? 0) / 2); g.log('The pitch soothes the burn.', 'good'); }
    }, g.count('pitch') < 1 ? 'Needs spruce pitch (collect it from a spruce)' : remedyWait(g, 'pitch')));
  }
  return out;
}

export function treat(g: Game): void {
  const v = g.s.survivor;
  if (g.s.exit || g.atLimit() || !g.canTreat()) return;
  const done = g.advance(15, 1);
  if (g.s.exit || done < 15) return;
  g.s.inv.firstaid -= 1;
  if (v.cut >= 0) { v.cut = -1; g.log('Cleaned and dressed the wound.', 'good'); }
  else if ((g.s.burnMin ?? 0) > 0 && v.illnessMin <= 0) { g.s.burnMin = Math.floor(g.s.burnMin! / 4); g.log('You dress the burn. It feels much better.', 'good'); }
  else if (g.s.frostbite > 0 && v.illnessMin <= 0) {
    g.s.frostbite = Math.max(0, g.s.frostbite - 1440);
    g.log(g.s.frostbite ? 'You rewarm and dress your frostbitten toes. They will need warmth to finish healing.' : 'You dress your toes. The frostbite is healing well.', 'good');
  }
  else { v.illnessMin = Math.floor(v.illnessMin / 3); g.log('Took medicine from the first-aid kit. You feel a bit better.', 'good'); }
}

  /** Is there anything the first-aid kit can help with? */
export function canTreat(g: Game): boolean {
  const v = g.s.survivor;
  return g.count('firstaid') >= 1 && (v.cut >= 0 || v.illnessMin > 0 || g.s.frostbite > 0 || (g.s.burnMin ?? 0) > 0);
}

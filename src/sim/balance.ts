/**
 * Balance knobs in one place. Per-minute rates unless noted.
 * After changing these, run `npx vitest run tests/balance.test.ts` (target: tireless bot 25-45 days, mixed exits).
 */

// Morale
export const ISOLATION_PER_MIN = 0.0016;      // base loss from being alone
export const ISOLATION_DAY_CAP = 30;          // isolation stops growing after this day
export const ISOLATION_GROWTH = 1 / 40;       // extra fraction per day until the cap
export const RESOLVE_DAMPING = 0.4;           // isolation multiplier while resolve lasts
export const HUNGER_MORALE = 0.0015;          // with an empty stomach
export const FIRE_MORALE = 0.003;             // awake by a fire
export const FIRE_EVENING_MORALE = 0.007;     // awake by a fire, sheltered, 6-11 PM
export const FROSTBITE_MORALE = 0.0015;
export const MILESTONE_MORALE = -2;           // days 7, 14, 21, 30
export const CABIN_FEVER_MORALE = -2;         // per extra day of snow or blizzard
export const LOW_MORALE_WARN = 20;

// Medical
export const CHECKIN_MIN_DAYS = 3;             // scheduled check-ins come 3-5 days apart
export const CHECKIN_MAX_DAYS = 5;
export const DESPAIR_WARN_MIN = 6 * 60;       // time at rock bottom before the medic warns
export const DESPAIR_PULL_MIN = 18 * 60;      // ...and before the psych pull
export const FROSTBITE_HEAL_MIN = 3 * 1440;

// Water and food
export const RAW_WATER_ILLNESS = 0.22;
export const HOOK_SNAG = 0.12;
export const FISH_RATE_BY_PHASE = [0.42, 0.32, 0.2, 0.1]; // late fall, first freeze, freeze-up, deep winter

// Gear wear
export const EDGE_PER_TREE = 8;               // % sharpness lost per tree felled
export const TARP_PER_STORM = 35;             // % tarp lost when a storm wrecks the lean-to

/**
 * The version of the game rules. Every run records the version it started on as its first input,
 * and a finished run is only replay-checked by a game on that same version: replaying a run with
 * different rules lands somewhere else even when the player was honest.
 *
 * Bump this whenever anything that changes how a run plays out changes: a rule, a number in
 * balance.ts, the world generator, or the label of an action. tests/version.test.ts fails until you do.
 * Runs saved before versions existed have no marker and count as version 1. A run carried across an
 * update gets a second marker where it went on under the new rules (stampVersion in replay.ts).
 */
export const SIM_VERSION = 37;

/** #117/#121: wild challenges began with these rules. An older client plays them luck-free, so a wild challenge can't hold its run. */
export const WILD_SINCE = 16;
/** #117: challenge twists (hard winter, lean year, light pack) began with these rules. */
export const TWIST_SINCE = 21;

/** Allowance for a tab left open across an update. */
const GRACE = 2 * 86_400_000;

/**
 * When the game stopped handing out each older rules version (ms), plus GRACE. Only a challenge that
 * opened before then can honestly hold a run on that version: a later run claiming it is judged 'bad',
 * so a faked or stripped marker can't hide a run from the replay check.
 * When you bump SIM_VERSION, add the old version here with the time the update goes live.
 */
export const SERVED_UNTIL: Record<number, number> = {
  1: Date.parse('2026-12-13T15:38:00Z') + GRACE, // the last copy without markers (the old Netlify link) was turned off (#22)
  2: Date.parse('2026-12-13T10:05:00Z') + GRACE, // v3 went live on Cloudflare Pages (2078bdb)
  3: Date.parse('2026-12-13T18:30:00Z') + GRACE, // v4 (shelter life: wait out the storm, indoor chores) goes live
  4: Date.parse('2026-12-13T18:15:00Z') + GRACE, // v5 (every kit pick has a pro and a con) went live (e29ff19)
  5: Date.parse('2026-12-13T19:00:00Z') + GRACE, // v6 (#29: cabin fever on storm waits, sparks in bough shelters) goes live
  6: Date.parse('2026-12-13T23:30:00Z') + GRACE, // v7 (#30-#43: bigger map, build sites, survival balance, winter food, nutrition) went live 21:33
  7: Date.parse('2026-12-14T00:30:00Z') + GRACE, // v8 (#44 thin ice once a day, #45 hunt odds, #46 bone hooks) goes live
  8: Date.parse('2026-12-14T08:30:00Z') + GRACE, // v9 (#47 no site readout, "Study this spot", hindsight lines) goes live
  9: Date.parse('2026-12-14T18:00:00Z') + GRACE, // v10 (#84 no hours in the fire, wait and nap labels) goes live
  10: Date.parse('2026-12-14T18:30:00Z') + GRACE, // v11 (#99 medics come in daylight, #100 raiders leave sign first) goes live
  11: Date.parse('2026-12-14T22:45:00Z') + GRACE, // v12 (#101 tea label without vitamin C, #102 a raider stays with the kill it found) goes live
  12: Date.parse('2026-12-15T00:30:00Z') + GRACE, // v13 (#48 long dark nights wear on morale, #52 sight by ground, height, light and weather) goes live
  13: Date.parse('2026-12-15T04:00:00Z') + GRACE, // v14 (#103 no odds on labels, #104 no camp on the ice, #106 camp chores count as work) goes live
  14: Date.parse('2026-12-15T06:00:00Z') + GRACE, // v15 (#112 bow and slingshot rebalanced, #113 open and soaked sites cost a cabin too) goes live
  15: Date.parse('2026-12-15T07:30:00Z') + GRACE, // v16 (#117 wild challenges: the mode is part of a run's rules) goes live
  16: Date.parse('2026-12-15T17:45:00Z') + GRACE, // v17 (code audit: labels read the same on every device, tip-up label in words, the harmonica keeps the wild bear off) goes live
  17: Date.parse('2026-12-15T21:30:00Z') + GRACE, // v18 (winter dangers and gear: sweat and layers, snow blindness, ice picks, overflow, bear spray, breaking trail) goes live
  18: Date.parse('2026-12-15T23:30:00Z') + GRACE, // v19 (food from the country: tallow, pemmican, fat lamp, food boredom, moose call, beaver lodge, wolf kill) goes live
  19: Date.parse('2026-12-16T01:00:00Z') + GRACE, // v20 (quinzhee, carving on long evenings, the camp companion; a storm only wakes you if it wrecks the shelter you sleep in) goes live
  20: Date.parse('2026-12-16T00:00:00Z') + GRACE, // v21 (#117 challenge twists: hard winter, lean year, light pack) goes live
  21: Date.parse('2026-12-16T19:30:00Z') + GRACE, // v22 (owner: put out a fire, pull up the gill net to move it) goes live
  22: Date.parse('2026-12-16T20:30:00Z') + GRACE, // v23 (owner: a fire built in an A-frame or cabin goes in it, in reach anywhere inside) goes live
  23: Date.parse('2026-12-16T21:00:00Z') + GRACE, // v24 (owner: every shelter's fire and its own jobs in reach from anywhere in it; one fire per shelter) goes live
  24: Date.parse('2026-12-19T01:00:00Z') + GRACE, // v25 (#122-#125: fat rendered only from what's left, no snow kicked on bare ground, pull up a snare to move it) goes live
  25: Date.parse('2026-12-19T03:45:00Z') + GRACE, // v26 (#126: snare jobs check the snare and the bait again after a raid in the middle of them) goes live
  26: Date.parse('2026-12-22T05:30:00Z') + GRACE, // v27 (#145 blaze a tree, stack a cairn; #147 heavy and bulky loads take longer the further from camp) goes live
  27: Date.parse('2026-12-22T23:45:00Z') + GRACE, // v28 (hands-on hunting in the 3D game: hunts there are logged with the shot you took) goes live
  28: Date.parse('2026-12-23T06:00:00Z') + GRACE, // v29 (#183: turning from an animal to do something else costs the rest of the hunt) goes live
  29: Date.parse('2026-12-25T00:00:00Z') + GRACE, // v30 (jobs work with what midnight and the night raid left of things; one tarp, one lean-to; a full fire takes no more wood; a net in the creek can be worked through the ice) goes live
  30: Date.parse('2026-12-26T06:30:00Z') + GRACE, // v31 (#245: a cabin's door can be shut, a little warmer when it blows) goes live
  31: Date.parse('2026-12-26T15:45:00Z') + GRACE, // v32 (deep winter, step 1: the light comes back, moonlit nights, two cold spells, a thaw and its crust) goes live
  32: Date.parse('2026-12-26T21:00:00Z') + GRACE, // v33 (deep winter, step 2: deep snow, the moose yard, the trapline and the toboggan) goes live
  33: Date.parse('2026-12-27T03:00:00Z') + GRACE, // v34 (deep winter, step 3: days shut in at camp wear on you, new country lifts you, the weeks alone go on being marked) goes live
  34: Date.parse('2026-12-27T04:30:00Z') + GRACE, // v35 (#267 to #273, #286 to #288: salted fish and meat apart, a shut cabin goes stale, cold before dawn, patience at an ice hole, fat from big fish and harder lean weeks, more uses for four things in the kit, a cheaper lamp, dreams) goes live
  35: Date.parse('2026-12-27T09:30:00Z') + GRACE, // v36 (#290 to #298: arrows you can lose, green and dry wood, tar in the chimney, a ferro rod that wears out, dressing a kill and its hide, what you carry weighs, clothes wear, food freezes) goes live
  36: Date.parse('2027-01-01T21:00:00Z') + GRACE, // v37 (owner: thin creek ice can break under you; a start on an islet moves to better ground) goes live
};

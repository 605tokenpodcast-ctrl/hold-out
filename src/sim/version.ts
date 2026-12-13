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
export const SIM_VERSION = 3;

/** Allowance for a tab left open across an update. */
const GRACE = 2 * 86_400_000;

/**
 * When the game stopped handing out each older rules version (ms), plus GRACE. Only a challenge that
 * opened before then can honestly hold a run on that version: a later run claiming it is judged 'bad',
 * so a faked or stripped marker can't hide a run from the replay check.
 * When you bump SIM_VERSION, add the old version here with the time the update goes live.
 * Version 1 stays open while an old copy of the game from before versions existed can still reach the live server (#22).
 */
export const SERVED_UNTIL: Record<number, number> = {
  1: Infinity,
  2: Date.parse('2026-12-13T10:05:00Z') + GRACE, // v3 went live on Cloudflare Pages (2078bdb)
};

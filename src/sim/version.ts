/**
 * The version of the game rules. Every run records the version it started on as its first input,
 * and a finished run is only replay-checked by a game on that same version: replaying a run with
 * different rules lands somewhere else even when the player was honest.
 *
 * Bump this whenever anything that changes how a run plays out changes: a rule, a number in
 * balance.ts, the world generator, or the label of an action. tests/version.test.ts fails until you do.
 * Runs saved before versions existed have no marker and count as version 1.
 */
export const SIM_VERSION = 3;

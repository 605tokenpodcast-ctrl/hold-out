/**
 * How a figure holds itself, metres and radians, in its own space (forward is -z): what people.ts poses its joints from, and what every
 * movement is written in, whether it was recorded off somebody (moves.ts) or made up (acts/).
 */
export const REST = {
  // Hips: where they are, and how they're turned.
  px: 0, py: 0.962, pz: 0, pyaw: 0, ppitch: 0, proll: 0,
  // Back and head: `lean` is forward, `twist` to the left, `nod` down, `tilt` an ear to the left shoulder.
  lean: 0.03, twist: 0, roll: 0, nod: 0, turn: 0, tilt: 0,
  // Free arms: swung forward, out from the side, elbow bent, forearm turned in.
  sL: 0.06, oL: 0.13, eL: 0.3, iL: 0.25, sR: 0.06, oR: 0.13, eR: 0.3, iR: 0.25,
  // Held hands (1: at a place instead of swinging free): where, and which way the fist's hole runs, to the thumb's side. `w`: the elbow swung out from where it would hang.
  gL: 0, lx: -0.15, ly: 1.1, lz: -0.3, lu: 0, lv: 0, lw: -1, wL: 0, gR: 0, rx: 0.15, ry: 1.1, rz: -0.3, ru: 0, rv: 0, rw: -1, wR: 0,
  // Whether that place goes with the chest (1: a strap, a log on the shoulder), as it is standing straight, or with the ground you stand on.
  cL: 0, cR: 0,
  // How far the fingers are opened out: 0 a fist, 1 flat. Whatever holds a tool is closed round it.
  hL: 0.45, hR: 0.45,
  // A tool: a point on its handle, the way its head lies, the way its edge looks.
  tx: 0.1, ty: 1.05, tz: -0.35, tu: 0, tv: 0, tw: -1, bu: 0, bv: -1, bw: 0,
  // Feet when they aren't stepping: where the ankle is over the ground plan, how high, heel up (below 0: toes up), and turned out.
  fxL: -0.115, fyL: 0, fzL: -0.005, fpL: 0, faL: 0.12, fxR: 0.115, fyR: 0, fzR: -0.005, fpR: 0, faR: 0.12,
  // Which way the knees go: out, up, and forward.
  kL: 0.12, uL: 0, vL: 1, kR: 0.12, uR: 0, vR: 1,
  // The pack: 1 is off your back and set down beside you.
  off: 0,
};
export type Hold = typeof REST;
export const KEYS = Object.keys(REST) as (keyof Hold)[];

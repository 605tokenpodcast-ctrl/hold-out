import { darkness, iceState, snowCover, type Weather } from '../../src/sim/climate';
import type { Game } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { thawing } from '../../src/game/room-look';
import { Tile } from '../../src/sim/world';
import { birchLeaves, branchWind } from '../../src/ui/ambience';
import { sound } from '../../src/ui/sound';
import { blows, drySnow, lull, overOpen, shares } from './airs';
import { fireFall } from '../../src/ui/sound-mix';
import { bed, clipOf, going, have, hushBeds, ready, rec, takesOf } from './clips';
import { clamp } from './kit';
import type { Inside } from './recordings';
import { calmed, skimming } from './skim';
import { fireAt, move, spot, standing, type Spot } from './space';
import { flutter, slack } from './tarps';
import { settle, settled } from './timber';

/**
 * The place you stand in, heard all the time and hardly noticed: the wind as these trees and this much of it make it, water where there is
 * water, leaves while there are leaves, rain on whatever is over you, and a gust now and then that comes through the woods and past. How
 * hard it blows and rains, and how loud that is, the shared code decides; this is only what it sounds like here.
 */
const s = sound as unknown as Inside & { cond: { wind: number }; rainLevel: number; roof: boolean; ambWorld: AudioNode; hushGain: GainNode; nextGust: number };
const any = (a: number, b: number) => a + Math.random() * (b - a);

export interface Here {
  weather: Weather; season: number; dark: number; air: number; ice: 'open' | 'thin' | 'solid';
  inside: boolean; /** What's over you. */ roof: 'cabin' | 'tarp' | 'boughs' | 'snow' | null;
  /** How much of what's round you is forest, 0..1; how far the lake's edge and the nearest creek are, tiles. */ trees: number; lake: number; creek: number;
  /** Birches close by, 0..1. */ birches: number;
  /** The wind, from a light air (0) to a gale (1). */ blow: number; /** The snow's melting. */ thaw?: boolean;
}
/** How loud each of the sounds of a place is, 0..1 of its most. The winds and rains share out the loudness the shared code gives them. */
export function placeLevels(h: Here): Record<string, number> {
  const r: Record<string, number> = {}, k = clamp(h.blow), turn = Math.PI / 2, out = h.inside ? 0 : 1;
  // Three winds in the trees, one into the next; and out on the ice or a bare shore, one with no leaves or needles in it.
  const bare = clamp(1 - h.trees * 1.6), wood = Math.sqrt(1 - bare * bare);
  r.windlow = Math.cos(Math.min(1, k * 2) * turn) * Math.max(0.5, wood); r.windmid = Math.sin(clamp(k * 2) * turn) * Math.cos(clamp(k * 2 - 1) * turn) * wood; r.windhigh = Math.sin(clamp(k * 2 - 1) * turn) * wood;
  r.windopen = bare * (0.45 + 0.55 * k);
  r.windin = h.inside ? 0.25 + 0.75 * k : 0;
  // Rain on needles, on a tarp, on bark and boughs, or on the boards over your head.
  r.rainleaf = h.roof ? 0.35 * out : 1; r.raintarp = h.roof === 'tarp' ? 1 : 0; r.rainroof = h.roof === 'cabin' ? 1 : h.roof === 'boughs' ? 0.6 : 0;
  // Dry snow driven against cloth and bark.
  r.sleet = h.weather === 'blizzard' ? 0.5 + 0.5 * out : h.weather === 'snow' ? 0.22 * out : 0;
  // The woods themselves, when nothing else is up.
  const calm = (h.weather === 'clear' || h.weather === 'overcast' ? 1 : h.weather === 'blizzard' ? 0 : 0.35) * (h.inside ? 0.4 : 1), life = h.season <= 20 ? 1 : 0.55;
  r.woods = calm * (1 - h.dark) * life * (0.4 + 0.6 * h.trees); r.night = calm * h.dark * (0.5 + 0.5 * h.trees);
  r.insects = h.season <= 7 && h.air > 44 && h.weather !== 'rain' ? calm * clamp(1.4 * h.dark + 0.15) * (1 - h.season / 9) : 0;
  r.leaves = h.birches * birchLeaves(h.season) * branchWind(h.weather) ** 0.8 * (h.inside ? 0.3 : 1);
  // Water, while it runs and laps.
  const wet = h.ice === 'open' ? 1 : h.ice === 'thin' ? 0.25 : 0, rough = clamp((k - 0.25) * 2);
  const by = (d: number, reach: number) => 1 / (1 + (d / reach) ** 2);
  r.lap = h.lake < 14 ? wet * (1 - 0.75 * rough) * by(h.lake, 3) : 0; r.waves = h.lake < 30 ? wet * rough * by(h.lake, 8) : 0;
  r.creek = h.creek < 24 ? (h.ice === 'open' ? 1 : h.ice === 'thin' ? 0.55 : 0) * by(h.creek, 4) : 0; r.trickle = h.thaw && !h.inside ? 0.5 + 0.5 * h.trees : 0; r.brookice = h.creek < 7 ? (h.ice === 'open' ? 0 : h.ice === 'thin' ? 0.5 : 0.7) * by(h.creek, 2) : 0;
  return r;
}
/** The most each comes to: quiet things, all of them, under a step in the snow. */
export const MOST: Record<string, number> = { woods: 0.05, night: 0.06, insects: 0.05, leaves: 0.13, lap: 0.24, waves: 0.42, creek: 0.27, brookice: 0.24, trickle: 0.045, sleet: 0.09, windin: 0.2 };

/** The nearest tile of these within `max` of you, looked for in rings. */
export function nearest(g: Pick<Game, 'inBounds' | 'tileAt'>, x: number, y: number, max: number, is: (t: Tile) => boolean): { x: number; y: number; d: number } | null {
  const cx = Math.floor(x), cy = Math.floor(y); let best: { x: number; y: number; d: number } | null = null;
  for (let r = 0; r <= max && !(best && best.d < r - 0.8); r++) for (let i = -r; i <= r; i++) for (const [dx, dy] of r ? [[i, -r], [i, r], [-r, i], [r, i]] : [[0, 0]]) {
    const tx = cx + dx, ty = cy + dy; if (!g.inBounds(tx, ty) || !is(g.tileAt(tx, ty))) continue;
    const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y); if (!best || d < best.d) best = { x: tx + 0.5, y: ty + 0.5, d };
  }
  return best;
}
const water = (t: Tile) => t === Tile.Water || t === Tile.Deep;
const COVER: Partial<Record<Structure['type'], Here['roof']>> = { cabin: 'cabin', leanto: 'tarp', debris: 'boughs', aframe: 'boughs', quinzhee: 'snow' };

/** What's round you, as the ears need it. */
export function hereabouts(g: Game, inside: boolean, blow: number) {
  const { x, y } = g.s; let trees = 0, open = 0, n = 0, birches = 0;
  for (let dy = -6; dy <= 6; dy += 2) for (let dx = -6; dx <= 6; dx += 2) { const tx = g.tx + dx, ty = g.ty + dy; n++; const t = g.inBounds(tx, ty) ? g.tileAt(tx, ty) : Tile.Forest; if (t === Tile.Forest) trees++; else if (water(t)) open++; }
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const tx = g.tx + dx, ty = g.ty + dy; if (g.inBounds(tx, ty)) for (const o of g.objIndex.get(g.idx(tx, ty)) ?? []) if (o.type === 'birch' && g.amountOf(o) > 0) birches++; }
  const lake = nearest(g, x, y, 22, water), creek = nearest(g, x, y, 14, (t) => t === Tile.Creek), st = g.shelterHere();
  const here: Here = { weather: g.climate.weather, season: g.season, dark: darkness(g.day, g.hour), air: g.air, ice: iceState(g.season), inside, roof: st ? COVER[st.type] ?? 'boughs' : null, trees: trees / n, lake: lake?.d ?? 99, creek: creek?.d ?? 99, birches: Math.min(1, birches / 4), blow, thaw: thawing(g.air, snowCover(g.season)) };
  return { here, lake, creek, water: open / n };
}

/** The fire you hear, by the shared code's own choice: the nearest with any fuel or coals in it. */
function fireHeard(g: Game): { dx: number; dy: number } | null {
  let near: { dx: number; dy: number; d: number } | null = null;
  for (const st of g.s.structures) { if (st.type !== 'campfire' || !st.built || (st.fuel <= 0 && !(st.coals ?? 0))) continue; const dx = st.x + 0.5 - g.s.x, dy = st.y + 0.5 - g.s.y, d = Math.hypot(dx, dy); if (fireFall(d) > 0 && (!near || d < near.d)) near = { dx, dy, d }; }
  return near;
}

let shore: Spot | null = null, brook: Spot | null = null, nextGust = 0, nextCreak = 0, on = false;
/** The wind always comes from the east: a gust is heard there first, in the trees, and goes by. */
function gusts(g: Game, h: Here, now: number, water: number) {
  if (h.inside || h.blow < 0.3) { nextGust = Math.max(nextGust, now + 4000); return; }
  if (now > nextGust) {
    nextGust = now + any(9, 22) * 1000 * (1.3 - 0.6 * h.blow); const { wood, bare } = shares(h.trees), ctx = s.ctx!, t = ctx.currentTime;
    if (bare > 0.1) overOpen(ctx, s.ambWorld, g.s, h, bare, drySnow(h, water));
    if (wood > 0.1) {
      const from = { x: g.s.x + any(11, 17), y: g.s.y + any(-7, 7) }, v = any(4.5, 6.5), sp = spot(s.ambWorld, from, 1, { x: -v, y: any(-0.6, 0.6) }, 6);
      rec('gust', { gain: 0.34 * (0.5 + 0.7 * h.blow) * (0.5 + 0.5 * h.trees) * wood, out: sp.node, echo: 0, claim: false }); if (bare <= 0.1) blows({ at: (x) => t + (from.x - x) / v, hard: h.blow, rise: 0.9 });
    }
  }
  if (h.trees >= 0.15 && now > nextCreak) { nextCreak = now + any(7, 24) * 1000; const a = any(0, 6.28), d = any(3, 9); rec('treecreak', { gain: 0.16 * (0.4 + 0.8 * h.blow), at: { x: g.s.x + Math.cos(a) * d, y: g.s.y + Math.sin(a) * d }, reach: 9, stray: 0.1 }); }
}

let looked = 0;
/** What this game alone hears of a place, made in code: a tarp in the gusts, skim ice at the shore, the cabin's logs. The sound looks round it at the least every two seconds, and oftener while things change. */
function besides(ctx: AudioContext, g: Game, h: Here, lake: Spot | null, buffeted: boolean) {
  const claim = (ms: number) => s.claim(ms), t = ctx.currentTime, past = Math.min(2, Math.max(0, t - looked)); looked = t; if (buffeted && h.inside) blows({ at: () => t + 0.4, hard: h.blow, rise: 0.35 }); // in a room, the gusts are the shared code's
  flutter(ctx, g, h, s.amb, s.ambWorld, claim); skimming(ctx, h, water(g.tileAt(g.tx, g.ty)), lake?.node ?? null, claim, past);
  const log = settle(ctx, g, h, s.amb, claim, past); if (log) s.mark(`logs:${log}`);
}
const still = () => { lull(); slack(); calmed(); settled(); };

let done = false;
/** Let the shared sound's wind and rain be the wind and rain of the place. Called once, after useRecordings. */
export function useBeds() {
  if (done) return;
  done = true;
  const update = s.update.bind(s), silence = s.silence.bind(s), drops = s.drops.bind(s), own = { wind: false, rain: false, snow: false }; let hz = 0;
  // How hard it blows, as the shared code last asked for it. (Read back off the filter it would stand still, once that no longer leads anywhere.)
  const listen = () => { if (hz) return; hz = 400; const f = s.windFilter.frequency; s.windFilter = { frequency: { setTargetAtTime: (v: number, t: number, c: number) => { hz = v; return f.setTargetAtTime(v, t, c); } } } as unknown as BiquadFilterNode; };
  // Its own noise makes way, a little at a time, once there's something to put in its place that can be played.
  const swap = (ctx: AudioContext, which: 'windGain' | 'rainGain' | 'hushGain', to: AudioNode) => { const old = s[which], g = ctx.createGain(); g.gain.value = old.gain.value; g.connect(to); old.gain.setTargetAtTime(0, ctx.currentTime, 1.5); window.setTimeout(() => old.disconnect(), 12000); s[which] = g; return true; };
  const takeOver = (ctx: AudioContext) => {
    if (own.wind && own.rain && own.snow) return;
    if (!own.wind && clipOf('windlow')) own.wind = swap(ctx, 'windGain', s.gust);
    if (!own.rain && clipOf('rainleaf')) own.rain = swap(ctx, 'rainGain', s.amb);
    if (!own.snow && clipOf('sleet')) own.snow = swap(ctx, 'hushGain', s.ambWorld);
    void ready([!own.wind && 'windlow', !own.rain && 'rainleaf', !own.snow && 'sleet'].filter((n) => n !== false)).catch(() => {});
  };
  // The single drops are in the recording: made ones over it would only patter.
  s.drops = () => { if (own.rain) { s.dropTimer = 0; return; } drops(); };
  s.update = (g, playing, view) => {
    if (s.ctx) { listen(); takeOver(s.ctx); }
    const buffet = s.nextGust; update(g, playing, view);
    const ctx = s.ctx; if (!ctx || !s.enabled || ctx.state !== 'running') return;
    if (!playing) { if (on) { on = false; hushBeds(1); still(); } standing({ trees: 0.6, lake: 0, snow: 0, wind: 0, room: 0 }); if (own.wind) bed('windlow', 1.2, { to: s.windGain }); return; }
    on = true;
    const inside = !!view?.inside, blow = clamp((hz - 420) / 330), { here, lake, creek, water: wide } = hereabouts(g, inside, blow), L = placeLevels(here);
    fireAt(fireHeard(g));
    // The door has to be heard as you go through it, and the room behind it takes a slow phone a moment to put up.
    if (here.roof === 'cabin') void ready(takesOf('dooropen')).catch(() => {});
    standing({ trees: here.trees, lake: inside ? 0 : clamp(wide * 2.2 + (lake ? 0.5 / (1 + lake.d / 5) : 0)), snow: snowCover(g.season), wind: blow, room: inside ? (here.roof === 'cabin' ? 1 : 0.35) : 0 });
    if (own.wind) {
      // The one wind that comes with the first file does for all of them until the rest are in.
      if (!have('windhigh')) bed('windlow', 1.35, { to: s.windGain, wide: 0.8, secs: 1.8 }); else for (const k of ['windlow', 'windmid', 'windhigh', 'windopen']) bed(k, 1.35 * L[k], { to: s.windGain, wide: 0.8, secs: 1.8 });
      bed('windin', MOST.windin * L.windin, { to: s.amb, wide: 0.6, secs: 1.5 });
    }
    if (own.rain) { const rain = s.rainLevel > 0 ? 1 : 0; for (const k of ['rainleaf', 'raintarp', 'rainroof']) bed(k, 1.2 * L[k] * rain, { to: s.rainGain, wide: 0.8 }); }
    if (own.snow) bed('sleet', L.sleet > 0 ? 3.2 : 0, { to: s.hushGain, wide: 0.8 });
    // The air of the woods when there's no wind to speak of: the least breath of it, and lower by night.
    bed('windlow', MOST.woods * L.woods, { to: s.ambWorld, wide: 0.9, secs: 2.5, hz: 5200, rate: 1.12, as: 'woods' }); bed('windlow', MOST.night * L.night, { to: s.ambWorld, wide: 0.9, secs: 2.5, hz: 1400, rate: 0.85, as: 'night' });
    for (const k of ['insects', 'leaves', 'trickle']) bed(k, MOST[k] * L[k], { to: s.ambWorld, wide: 0.85, secs: 2.5 });
    // Water lies where it lies: heard from there, and wider the nearer you are.
    if (lake) { shore ??= spot(s.ambWorld, lake, 1); if (shore.node.context !== ctx) shore = spot(s.ambWorld, lake, 1); move(shore, lake); for (const k of ['lap', 'waves']) bed(k, MOST[k] * L[k], { to: shore.node, wide: 0.45 }); } else for (const k of ['lap', 'waves']) if (shore) bed(k, 0, { to: shore.node });
    if (creek) { brook ??= spot(s.ambWorld, creek, 1); move(brook, creek); for (const k of ['creek', 'brookice']) bed(k, MOST[k] * L[k], { to: brook.node, wide: 0.35 }); } else for (const k of ['creek', 'brookice']) if (brook) bed(k, 0, { to: brook.node });
    gusts(g, here, performance.now(), wide); besides(ctx, g, here, lake && shore, s.nextGust !== buffet);
  };
  s.silence = () => { silence(); on = false; hushBeds(); still(); };
}
export { going };

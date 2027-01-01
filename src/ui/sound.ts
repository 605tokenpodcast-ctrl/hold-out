import type { Game } from '../sim/game';
import { darkness, iceState, dayClimate, goldenWindow, snowCover } from '../sim/climate';
import { weatherBlend, skySigns } from '../game/weather-look';
import { chopVoice, type WorkSound } from '../game/work-look';
import { Opening } from '../game/mind-look';
import { weatherMix, blendMix, windAhead, bodyMix, LIMP_SOFT, fireMix, fireFall, iceBooms, wolvesIn, FIRE_HEAR, STEP, SLIDE, squelch, surfaceAt, towards, readPrefs, WALLS_HZ, gustDepth, roofGroanEvery, dripInsideEvery, prowlRate, conditionMix, meltHiss, unease, uneaseGap, uneaseLevel, uneasePick, wallsPick, type FireMix, type Surface, type Where, type SoundPrefs, type CondMix } from './sound-mix';
import { NO_CUES, type Cues } from '../game/condition';
import { Tile } from '../sim/world';
import type { Structure } from '../sim/state';
import { hash2 } from '../sim/rng';
import { trackKind } from '../sim/wildlife';
import { placeAt, placeFrom, ambienceMix, branchLevel, pickAmb, ambWait, trackCall, tracksAround, tracksAudible, TRACK_EVERY, type Amb, type Call } from './ambience';
import { AMB_VOICE, CALL_VOICE, type Kit } from './voices';
import { robbers, campSmell } from '../game/camp-birds';
import { longNightHours } from '../sim/nights';
import { dripping, thawing, roomHeat, warmth } from '../game/room-look';
import { hardSky, meltNow } from '../game/winter-look';
import { ravensOver, wadeDepth } from '../game/far-look';

type At = { x: number; y: number };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pickOne = <T>(a: T[]): T | null => (a.length ? a[Math.floor(Math.random() * a.length)] : null);

/**
 * Procedural sound (gameplay #10): wind, fire crackle, loons and wolves, all made with WebAudio,
 * so there are no files to download. Randomness here is cosmetic and never touches the sim.
 */
const KEY = 'holdout.sound';
/** #83: at most this many short one-shot grains sounding at once (rain drops, crackle, steps, calls). */
const VOICE_CAP = 24;
/** How far off (tiles) ravens over the moose yard are put, at the most: at the edge of what carries. */
const YARD_HEARD = 17;

/** #99: an engine you steer each frame: level 0..1, pan -1..1, brightness 0 (far) to 1 (close). */
export interface Drone { set(gain: number, pan: number, bright: number): void; stop(): void }

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  /** #83: the ambience and effects buses, and the world outside each, heard through the walls when inside (#81). */
  private amb!: GainNode;
  private fx!: GainNode;
  private ambWorld!: BiquadFilterNode;
  private fxWorld!: BiquadFilterNode;
  /** #81: the wind buffeting the walls in gusts. */
  private gust!: GainNode;
  private nextGust = 0;
  private nextGroan = 0;
  private nextDrip = 0;
  /** #82: something heavy moving round a smelly camp at night. */
  private nextProwl = 0;
  private nextYip = 0;
  private nextRaider = 0;
  /** #83: one-shot grains still sounding; new ones are skipped over VOICE_CAP. */
  private live = 0;
  prefs: SoundPrefs;
  private windGain!: GainNode;
  private windFilter!: BiquadFilterNode;
  private noise!: AudioBuffer;
  /** White noise: the bed for rain, the snow hush and footsteps (#50). */
  private white!: AudioBuffer;
  private rainGain!: GainNode;
  private hushGain!: GainNode;
  private rainLevel = 0;
  private roof = false;
  private dropTimer = 0;
  private nextCreak = 0;
  private fireLevel = 0;
  /** #75: what the nearest fire sounds like from here. */
  private fire: FireMix = { roar: 0, popEvery: 0, popGain: 0, sharp: false, hiss: 0 };
  private roarGain!: GainNode;
  private hissGain!: GainNode;
  private lastFuel = new Map<number, number>();
  private nextBoom = 0;
  private crackleTimer = 0;
  private nextCall = 0;
  /** #48: the next trick of the dark (real ms), and whether the player asked for less motion. */
  private nextUnease = 0;
  private readonly still = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  /** #74: when each body sound is next due (performance.now ms). */
  private nextBreath = 0;
  private nextChatter = 0;
  private nextGrowl = 0;
  private nextCough = 0;
  private nextWince = 0;
  /** #84: how you feel, out loud: a heartbeat, ringing ears, a low thrum, a dry swallow, frost ticking. */
  private cond: CondMix = conditionMix(NO_CUES);
  private nextHeart = 0;
  private lastFrost = 0;
  private ringGain: GainNode | null = null;
  private thrumGain: GainNode | null = null;
  /** #76: where you stand (tiles), for placing sounds round you; and whether walls muffle them. */
  private px = 0;
  private py = 0;
  private indoors = false;
  private firePan: StereoPannerNode | null = null;
  private fireOut!: AudioNode;
  /** #77/#80: when the next track sound and soundscape voice are due (performance.now ms). */
  private nextTrack = 0;
  private nextAmb = 0;
  /** The last few world voices played and where (pan), newest last: for tests and debugging. */
  readonly heard: { v: string; pan: number; gain: number }[] = [];
  private lastPlace = { pan: 0, gain: 1 };
  enabled: boolean;

  constructor() {
    const small = Math.min(window.innerWidth, window.innerHeight) < 600 || matchMedia?.('(pointer: coarse)').matches;
    this.prefs = readPrefs((() => { try { return localStorage.getItem(KEY); } catch { return null; } })(), !!small);
    this.enabled = this.prefs.on;
    // Browsers only allow audio after the player touches or types something.
    const wake = () => { if (this.enabled) this.init(); };
    window.addEventListener('pointerdown', wake, { capture: true });
    window.addEventListener('keydown', wake, { capture: true });
    // #83: a hidden tab stops its timers too, not just the audio clock; update() restarts them.
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) { void this.ctx.suspend(); this.stopTimers(); } else if (this.enabled) void this.ctx.resume();
    });
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    this.save();
    this.opening = new Opening(); this.opened = 0; // what you did unheard is past
    if (this.enabled) { this.init(); void this.ctx?.resume(); } else { void this.ctx?.suspend(); this.stopTimers(); }
    return this.enabled;
  }

  /** #83: set one of the volumes (0..1) and keep it. */
  setLevel(which: 'master' | 'amb' | 'fx', v: number) {
    this.prefs[which] = Math.max(0, Math.min(1, v));
    this.save();
    const node = which === 'master' ? this.master : which === 'amb' ? this.amb : this.fx;
    if (this.ctx && node) node.gain.setTargetAtTime(this.prefs[which], this.ctx.currentTime, 0.05);
  }

  /** #83: the browser hasn't let the sound start yet (it needs a tap or a key). */
  get waiting(): boolean { return this.enabled && (!this.ctx || this.ctx.state !== 'running'); }

  /** #83: a tap on the muted badge: start (or resume) the sound. */
  unlock() { if (this.enabled) { this.init(); void this.ctx?.resume(); } }

  private save() {
    this.prefs.on = this.enabled;
    try { localStorage.setItem(KEY, JSON.stringify(this.prefs)); } catch { /* ignore */ }
  }

  /**
   * A hidden tab, or a browser still waiting for a tap, holds the audio clock still: a sound started
   * now would sit and wait for it, and an hour's worth of raindrops and pops would all go off at once.
   */
  private get asleep(): boolean { return this.ctx?.state !== 'running'; }

  private stopTimers() {
    window.clearTimeout(this.dropTimer); this.dropTimer = 0;
    window.clearTimeout(this.crackleTimer); this.crackleTimer = 0;
  }

  /** #83: claim a voice for `ms`; false when too many are already sounding (skip this grain). */
  private claim(ms: number): boolean {
    if (this.live >= VOICE_CAP) return false;
    this.live++;
    window.setTimeout(() => { this.live--; }, ms);
    return true;
  }

  private init() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    // #83: master volume, then an ambience bus (weather, birds) and an effects bus (steps, fire,
    // work, calls). The world outside goes through a lowpass that closes when you're inside (#81).
    this.master = ctx.createGain(); this.master.gain.value = this.prefs.master; this.master.connect(ctx.destination);
    this.amb = ctx.createGain(); this.amb.gain.value = this.prefs.amb; this.amb.connect(this.master);
    this.fx = ctx.createGain(); this.fx.gain.value = this.prefs.fx; this.fx.connect(this.master);
    const lp = (to: AudioNode) => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.5; f.connect(to); return f; };
    this.ambWorld = lp(this.amb); this.fxWorld = lp(this.fx);
    this.gust = ctx.createGain(); this.gust.connect(this.ambWorld);
    // Two seconds of brown-ish noise, looped: the bed for wind and crackle.
    const n = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'lowpass'; this.windFilter.frequency.value = 400; this.windFilter.Q.value = 0.7;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    src.connect(this.windFilter).connect(this.windGain).connect(this.gust);
    src.start();
    // Gusts: slowly wobble the filter.
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
    const depth = ctx.createGain(); depth.gain.value = 180;
    lfo.connect(depth).connect(this.windFilter.frequency); lfo.start();
    // #50 Rain: a band of white noise, with single drops on top (drops()). Snow: a soft high hush.
    this.white = ctx.createBuffer(1, n, ctx.sampleRate);
    const wd = this.white.getChannelData(0);
    for (let i = 0; i < n; i++) wd[i] = Math.random() * 2 - 1;
    const rsrc = ctx.createBufferSource(); rsrc.buffer = this.white; rsrc.loop = true;
    const rf = ctx.createBiquadFilter(); rf.type = 'bandpass'; rf.frequency.value = 2600; rf.Q.value = 0.5;
    this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0;
    rsrc.connect(rf).connect(this.rainGain).connect(this.amb); rsrc.start(); // rain on the roof is close: not muffled
    const hsrc = ctx.createBufferSource(); hsrc.buffer = this.white; hsrc.loop = true;
    const hf = ctx.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 4200;
    this.hushGain = ctx.createGain(); this.hushGain.gain.value = 0;
    hsrc.connect(hf).connect(this.hushGain).connect(this.ambWorld); hsrc.start(0, 0.7);
    // #75 The fire: a low roar under fresh logs, and a hiss off wet wood and cooling coals.
    // #76: the fire is heard from where it burns.
    this.firePan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (this.firePan) this.firePan.connect(this.fx);
    this.fireOut = this.firePan ?? this.fx;
    const fsrc = ctx.createBufferSource(); fsrc.buffer = this.noise; fsrc.loop = true;
    const ff = ctx.createBiquadFilter(); ff.type = 'lowpass'; ff.frequency.value = 260; ff.Q.value = 0.5;
    this.roarGain = ctx.createGain(); this.roarGain.gain.value = 0;
    fsrc.connect(ff).connect(this.roarGain).connect(this.fireOut); fsrc.start(0, 1.1);
    const ssrc = ctx.createBufferSource(); ssrc.buffer = this.white; ssrc.loop = true;
    const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 5200; sf.Q.value = 1.2;
    this.hissGain = ctx.createGain(); this.hissGain.gain.value = 0;
    ssrc.connect(sf).connect(this.hissGain).connect(this.fireOut); ssrc.start(0, 1.3);
  }

  /** Follow the game: wind, rain and snow with the weather, crackle near a lit fire, now and then a call across the lake. */
  update(g: Game, playing: boolean, view: { inside?: boolean; open?: number; moving?: boolean; working?: boolean; cues?: Cues } = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    const w = g.climate.weather;
    const at: Where = { playing, sheltered: playing && !!g.shelterHere(), inside: playing && !!view.inside, open: view.open ?? 0.5 };
    this.px = g.s.x; this.py = g.s.y; this.indoors = at.inside;
    // #59: the weather's sound fades across midnight like its look, and the wind rises after dusk ahead of a windy day.
    const bl = weatherBlend(g.s.seed, g.day, g.hour, g.sky);
    const mix = windAhead(blendMix(weatherMix(bl.a, at), weatherMix(bl.b, at), bl.t),
      weatherMix(dayClimate(g.s.seed, g.day + 1, g.sky).weather, at), playing ? skySigns(g.s.seed, g.day, g.hour, g.sky).windAhead : 0);
    // #84: chilled to the core, the wind is louder and harsher to you.
    const cues = playing ? view.cues ?? NO_CUES : NO_CUES;
    this.cond = conditionMix(cues);
    this.windGain.gain.setTargetAtTime(mix.wind * this.cond.wind, t, 1.5);
    this.windFilter.frequency.setTargetAtTime(mix.windHz * this.cond.windHz, t, 2);
    this.rainGain.gain.setTargetAtTime(mix.rain, t, 2);
    this.hushGain.gain.setTargetAtTime(mix.hush, t, 2);
    this.roof = at.inside || at.sheltered;
    this.rainLevel = mix.rain;
    if (this.rainLevel && !this.dropTimer) this.drops();
    // #81: inside, the world outside is dull and close through the walls, and the wind buffets them.
    const walls = at.inside ? WALLS_HZ : 20000;
    this.ambWorld.frequency.setTargetAtTime(walls, t, 0.25);
    this.fxWorld.frequency.setTargetAtTime(walls, t, 0.25);
    if (at.inside) this.shelterSounds(g, t, at.open);
    else this.gust.gain.setTargetAtTime(1, t, 0.4);
    // #82: something heavy round a smelly camp at night; yips at a kill.
    if (playing) this.visitors(g);
    // #48: low spirits at night, out in the open: the dark starts to play tricks.
    if (playing) this.uneasy(g, at.inside, cues.walls);
    if (playing) this.outAtLast(g);
    // #47/#50: a dead snag close by creaks in the wind.
    const snag = playing && !at.inside && (w === 'wind' || w === 'blizzard') && performance.now() > this.nextCreak ? this.snagNear(g) : null;
    if (snag) {
      this.nextCreak = performance.now() + 6000 + Math.random() * 9000;
      this.creak(0.5, 1.5, snag);
    }
    // #75: the nearest fire you can hear, by what's left in it and how far off it is.
    let near: { st: Structure; d: number } | null = null;
    if (playing) for (const st of g.s.structures) {
      if (st.type !== 'campfire' || !st.built || (st.fuel <= 0 && !(st.coals ?? 0))) continue;
      const d = Math.hypot(st.x + 0.5 - g.s.x, st.y + 0.5 - g.s.y);
      if (d < FIRE_HEAR && (!near || d < near.d)) near = { st, d };
      // A log going on: a soft whoosh as it catches.
      const last = this.lastFuel.get(st.id);
      if (last !== undefined && st.fuel > last + 20 && d < FIRE_HEAR) this.whoosh(fireFall(d), { x: st.x + 0.5, y: st.y + 0.5 });
      this.lastFuel.set(st.id, st.fuel);
    }
    this.fire = near ? fireMix(near.st.fuel, near.st.coals ?? 0, near.d, at.inside, meltHiss(snowCover(g.season), g.air)) : fireMix(0, 0, 99);
    if (near && this.firePan) this.firePan.pan.setTargetAtTime(placeAt(near.st.x + 0.5 - g.s.x, near.st.y + 0.5 - g.s.y).pan, t, 0.25);
    this.roarGain.gain.setTargetAtTime(this.fire.roar, t, 0.6);
    this.hissGain.gain.setTargetAtTime(this.fire.hiss, t, 0.6);
    this.fireLevel = this.fire.popEvery ? 1 : 0;
    if (this.fireLevel && !this.crackleTimer) this.crackle();
    // #79: the frozen lake booms on cold clear nights, loudest out on the ice.
    if (playing && performance.now() > this.nextBoom && iceBooms(iceState(g.season), g.air, darkness(g.day, g.hour), w)) {
      this.nextBoom = performance.now() + 30000 + Math.random() * 70000;
      const tile = g.tileAt(Math.floor(g.s.x), Math.floor(g.s.y));
      const onIce = tile === Tile.Water || tile === Tile.Deep;
      this.boom(onIce ? 1 : g.waterNear() ? 0.55 : 0.25);
    }
    // Wildlife calls.
    const now = performance.now();
    if (playing) this.body(g, now, !!view.moving, !!view.working);
    this.feel(cues, now, t);
    if (playing && now > this.nextCall) {
      const dark = darkness(g.day, g.hour);
      // #48: the long nights of deep winter are emptier: the calls come further apart.
      this.nextCall = now + (25000 + Math.random() * 50000) * (1 + 0.25 * longNightHours(g.day) * dark);
      // #76: the loon calls from out on the water, the wolves from somewhere off in the night.
      const lake = dark > 0.3 && g.season <= 20 ? this.lakeToward(g, 24, 6) : null;
      if (lake && Math.random() < 0.5) this.loon(lake);
      // Deep winter: the crust carries the wolves anywhere too, and you hear them oftener.
      else if (dark > 0.6 && g.day >= 15 && Math.random() < (g.crust() ? 0.3 : 0.12)) this.wolves(0.5, this.wolfSide(g));
      // #84: owls call from the woods as the light goes and on into the night.
      else if (dark > 0.35 && w !== 'blizzard' && w !== 'rain' && Math.random() < (dark < 0.75 ? 0.55 : 0.3)) this.call('owl', this.around(9, 22), 0.55);
    }
    if (playing && !at.inside) this.tracks(g, now);
    if (playing) this.ambience(g, now, at.inside);
  }

  // ---------- #81 inside a shelter ----------

  private shelterSounds(g: Game, t: number, open: number) {
    const now = performance.now(), w = g.climate.weather;
    // Gusts: a swell on the wind bed, then a lull, harder on an exposed site.
    const depth = gustDepth(w, open);
    if (depth > 0 && now > this.nextGust) {
      this.nextGust = now + rnd(1.5, 4.5) * 1000;
      this.gust.gain.setTargetAtTime(1 + depth * 1.6, t, 0.12);
      this.gust.gain.setTargetAtTime(1 - depth * 0.5, t + rnd(0.5, 1.1), 0.5);
    } else if (!depth) this.gust.gain.setTargetAtTime(1, t, 0.4);
    const st = g.shelterHere();
    if (!st) return;
    // The roof groans under its snow load as the wear climbs; after upkeep it's quiet.
    const groan = roofGroanEvery(st.wear ?? 0);
    if (!groan) this.nextGroan = Math.max(this.nextGroan, now + 20000);
    else if (now > this.nextGroan) {
      this.nextGroan = now + rnd(groan[0], groan[1]) * 1000;
      this.creak(0.45 + 0.35 * Math.min(1, ((st.wear ?? 0) - 40) / 50), 0.55);
      this.mark('groan');
    }
    // A damp site in rain or thaw drips inside.
    // #98: the same rule as the drops you see in there (room-look's dripping).
    const damp = g.groundDamp(st);
    const drip = dripInsideEvery(damp, dripping(damp, w, warmth(roomHeat(g, st)), thawing(g.air, snowCover(g.season))));
    if (drip && now > this.nextDrip) {
      this.nextDrip = now + rnd(drip[0], drip[1]) * 1000;
      this.dripIn();
    }
  }

  /** A fat drip off the roof onto the floor: deeper and slower than rain. */
  private dripIn() {
    if (this.asleep) return;
    const ctx = this.ctx!, t = ctx.currentTime + 0.02;
    const o = ctx.createOscillator(); o.type = 'sine';
    const f = rnd(700, 1000);
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.05);
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.09, t + 0.004); gn.gain.exponentialRampToValueAtTime(0.0005, t + 0.12);
    o.connect(gn).connect(this.fx); o.start(t); o.stop(t + 0.14);
    this.mark('drip-in');
  }

  // ---------- #82 visitors ----------

  /**
   * At night, round a camp that smells of fresh fish and meat (no cache in reach, no harmonica,
   * before the bears den up): a heavy huff, a snapping branch, something pushing through brush at
   * the edge of camp, now here, now there. More food, more often; a burning fire keeps it out
   * further. Near a kill left out at night: yips. It only makes the risk readable: the odds are
   * the sim's own and unchanged.
   */
  private visitors(g: Game) {
    const now = performance.now(), dark = darkness(g.day, g.hour);
    const { smell, guarded } = campSmell(g);
    const rate = prowlRate(smell, g.season, dark, guarded);
    if (rate <= 0) this.nextProwl = Math.max(this.nextProwl, now + 15000);
    else if (now > this.nextProwl) {
      this.nextProwl = now + (60 / rate) * rnd(0.6, 1.4) * 1000;
      const fire = g.s.structures.some((st) => st.type === 'campfire' && st.fuel > 0 && Math.hypot(st.x - g.s.x, st.y - g.s.y) < 4);
      const where = this.around(fire ? 10 : 5, fire ? 15 : 9);
      const v = Math.random();
      this.call(v < 0.4 ? 'huff' : v < 0.7 ? 'snap' : 'brush', where, fire ? 0.6 : 1);
    }
    // #100: a raider round what it found, at night: you hear it before you lose anything.
    const rd = g.s.raider;
    if (!rd || dark < 0.6) this.nextRaider = Math.max(this.nextRaider, now + 8000);
    else if (now > this.nextRaider) {
      this.nextRaider = now + rnd(30, 80) * 1000;
      const call = rd.kind === 'marten' ? 'chitter' : rd.kind === 'wolverine' ? 'growl' : 'howl';
      // Wolves carry from far off; a marten or a wolverine only if you're near.
      this.call(call, { x: rd.x + 0.5 + rnd(-1.5, 1.5), y: rd.y + 0.5 + rnd(-1.5, 1.5) }, rd.kind === 'wolves' ? 1 : 0.9);
    }
    const cc = g.s.carcass ?? g.s.guts; // or what's left where you dressed one (#295)
    const kill = cc && dark > 0.6 && Math.hypot(cc.x + 0.5 - g.s.x, cc.y + 0.5 - g.s.y) < 12 ? cc : null;
    if (!kill) this.nextYip = Math.max(this.nextYip, now + 10000);
    else if (now > this.nextYip) {
      this.nextYip = now + rnd(25, 70) * 1000;
      this.call(g.season >= 28 ? 'wolfyip' : 'yip', { x: kill.x + 0.5 + rnd(-2, 2), y: kill.y + 0.5 + rnd(-2, 2) }, 0.9);
    }
  }

  /**
   * #48: morale low, night, out in the open: now and then a sound with nothing behind it, a branch
   * breaking far off, a twig snapping close by, a murmur from nowhere. Once a minute at most, quiet,
   * and never with reduced motion asked for (the look still changes; only these stingers stop).
   * Deep winter: inside, after days that never left camp, it's the walls easing, and that same murmur.
   */
  private uneasy(g: Game, inside: boolean, walls: number) {
    const now = performance.now();
    const k = this.still ? 0 : unease(g.s.survivor.morale, darkness(g.day, g.hour), inside, walls);
    if (k <= 0) { this.nextUnease = Math.max(this.nextUnease, now + 20000); return; }
    if (now < this.nextUnease) return;
    this.nextUnease = now + uneaseGap(k, Math.random()) * 1000;
    if (inside) {
      if (wallsPick(Math.random()) === 'creak') { this.creak(0.3 + 0.3 * k, 0.75); this.mark('walls'); } else this.call('murmur', null, uneaseLevel(k));
      return;
    }
    const kind = uneasePick(Math.random());
    this.call(kind, kind === 'murmur' ? null : kind === 'crack' ? this.around(14, 26) : this.around(2.5, 4.5), uneaseLevel(k));
  }

  private opening = new Opening();
  private opened = 0;
  /** Deep winter: out of camp at last, or somewhere you've never been: one long breath, in and out. */
  private outAtLast(g: Game) {
    const k = this.opening.step(g, performance.now());
    if (k > 0 && !this.opened) { this.breath(0.05, 5.5); this.mark('out'); }
    this.opened = k;
  }

  // ---------- #76 where sounds come from ----------

  /**
   * A node to play a one-shot into, placed at a world tile (pan by its side of you, quieter with
   * distance; half-loud at `reach` tiles), or centred with no place. Walls muffle it indoors.
   */
  private place(at: At | null, reach = 12, level = 1, bus: 'amb' | 'fx' = 'fx'): AudioNode {
    const ctx = this.ctx!;
    const gn = ctx.createGain();
    const to = bus === 'amb' ? this.ambWorld : this.fxWorld;
    let gain = level * (this.indoors ? 0.6 : 1); // #81: the walls' lowpass does most of the muffling now
    this.lastPlace = { pan: 0, gain };
    if (at) {
      const p = placeAt(at.x - this.px, at.y - this.py, reach);
      gain *= p.gain;
      this.lastPlace = { pan: p.pan, gain };
      if (ctx.createStereoPanner) {
        const sp = ctx.createStereoPanner(); sp.pan.value = p.pan;
        gn.gain.value = gain; gn.connect(sp).connect(to);
        return gn;
      }
    }
    gn.gain.value = gain; gn.connect(to);
    return gn;
  }

  private mark(v: string) {
    this.heard.push({ v, ...this.lastPlace });
    if (this.heard.length > 40) this.heard.shift();
  }

  /** A spot round you: `min` to `max` tiles off in a random direction. */
  private around(min: number, max: number): At {
    const a = Math.random() * Math.PI * 2, d = rnd(min, max);
    return { x: this.px + Math.cos(a) * d, y: this.py + Math.sin(a) * d };
  }

  /** The nearest open lake water within `max` tiles (16 directions), pushed `out` tiles further across it. */
  private lakeToward(g: Game, max: number, out = 0): At | null {
    let best: { d: number; ux: number; uy: number } | null = null;
    for (let i = 0; i < 16; i++) {
      const ux = Math.cos((i / 16) * Math.PI * 2), uy = Math.sin((i / 16) * Math.PI * 2);
      for (let d = 0; d <= max && (!best || d < best.d); d++) {
        const x = Math.floor(g.s.x + ux * d), y = Math.floor(g.s.y + uy * d);
        if (!g.inBounds(x, y)) break;
        const t = g.tileAt(x, y);
        if (t === Tile.Water || t === Tile.Deep) { best = { d, ux, uy }; break; }
      }
    }
    return best ? { x: g.s.x + best.ux * (best.d + out), y: g.s.y + best.uy * (best.d + out) } : null;
  }

  /** The pack's side of the night: one direction per night, far off. */
  private wolfSide(g: Game): At {
    const a = (hash2(g.s.seed ^ 0x3017, g.day) / 4294967296) * Math.PI * 2;
    return { x: g.s.x + Math.cos(a) * 40, y: g.s.y + Math.sin(a) * 40 };
  }

  private get kit(): Kit { return { ctx: this.ctx!, noise: this.noise, white: this.white }; }

  // ---------- #77 wildlife you hear before you see ----------

  /** A sighting arriving (from Critters, where it shows up): its own call from that spot. */
  call(kind: Call, at: At | null, level = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running' || !this.claim(2500)) return;
    CALL_VOICE[kind](this.kit, this.place(at, 14, level), ctx.currentTime + 0.05);
    this.mark('call:' + kind);
  }

  /**
   * At dawn and dusk, something big moving in a nearby chunk with fresh tracks today: brush and a
   * snapping twig, a moose grunting or a cow calling in the early fall rut, a deer's snort. Only
   * where there really are tracks, and not right after a loud noise has scared them off.
   */
  private tracks(g: Game, now: number) {
    if (now < this.nextTrack) return;
    if (!tracksAudible(g.day, g.hour, g.s.minute < (g.s.noiseUntil ?? 0), g.climate.weather)) return;
    const found = tracksAround(g, g.s.x, g.s.y);
    // The nearest fresh tracks are heard most: often and loud close by, rarer and fainter further off.
    found.sort((a, b) => Math.hypot(a.x - g.s.x, a.y - g.s.y) - Math.hypot(b.x - g.s.x, b.y - g.s.y));
    const f = found[Math.random() < 0.75 ? 0 : Math.floor(Math.random() * found.length)];
    const far = f ? Math.min(1, Math.hypot(f.x - g.s.x, f.y - g.s.y) / 14) : 1;
    this.nextTrack = now + (TRACK_EVERY[0] + (TRACK_EVERY[1] - TRACK_EVERY[0]) * (0.5 * far + 0.5 * Math.random())) * 1000;
    if (!f) return;
    const kind = trackKind(g, f.chunk);
    this.call(trackCall(kind, g.day, Math.random()), { x: f.x + rnd(-1.5, 1.5), y: f.y + rnd(-1.5, 1.5) }, 0.8);
  }

  // ---------- #80 the soundscape ----------

  private ambience(g: Game, now: number, inside: boolean) {
    if (now < this.nextAmb) return;
    const tiles: Tile[] = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = g.tx + dx, y = g.ty + dy;
      tiles.push(g.inBounds(x, y) ? g.tileAt(x, y) : Tile.Forest);
    }
    const frozen = g.lakeFrozen();
    // #58: ravens over a kill and jays round camp are heard from where they are.
    const rb = robbers(g);
    const yard = ravensOver(g); // over the moose yard at first light they carry a long way: heard from its side of you
    const kill = rb.ravens && Math.hypot(rb.ravens.x - g.s.x, rb.ravens.y - g.s.y) < 30 ? rb.ravens : yard && towards(g.s, yard, YARD_HEARD);
    const camp = rb.camp && rb.jays && Math.hypot(rb.camp.x + 0.5 - g.s.x, rb.camp.y + 0.5 - g.s.y) < 12 ? rb.camp : null;
    const birch = this.birchesNear(g);
    const mix = ambienceMix({
      day: g.season, hour: g.hour, dark: darkness(g.day, g.hour), place: placeFrom(tiles, frozen), weather: g.climate.weather,
      air: g.air, frozen, hushed: g.s.minute < (g.s.noiseUntil ?? 0), golden: goldenWindow(g.day, g.hour),
      carrion: kill ? 1 : 0, robbers: camp ? rb.jays : 0, longNight: longNightHours(g.day), birches: birch.length,
      hard: hardSky(g.s.seed, g.day, g.hour, g.sky), melt: meltNow(g.s.seed, g.day, g.hour, g.sky),
    });
    this.nextAmb = now + ambWait(mix, Math.random()) * 1000 * this.cond.ambWait; // #84: low spirits, a thinner world
    const v = pickAmb(mix, Math.random());
    if (!v || !this.ctx || this.ctx.state !== 'running' || !this.claim(2500)) return;
    const water = (out: number) => this.lakeToward(g, 3, out) ?? this.around(2, 4);
    const where: Record<Amb, () => At | null> = {
      song: () => this.around(3, 12), chickadee: () => this.around(2, 10), woodpecker: () => this.around(5, 14),
      squirrel: () => this.around(3, 10),
      jay: () => camp && Math.random() < 0.7 ? { x: camp.x + 0.5 + rnd(-2, 2), y: camp.y + 0.5 + rnd(-2, 2) } : this.around(2, 8), grouse: () => this.around(8, 18), ptarmigan: () => this.around(4, 12),
      raven: () => kill && Math.random() < 0.75 ? { x: kill.x + rnd(-3, 3), y: kill.y + rnd(-3, 3) } : this.around(8, 24), geese: () => null, pop: () => this.around(4, 22),
      lap: () => water(0.5), gull: () => water(rnd(5, 14)), plop: () => water(rnd(0.5, 3)), drip: () => this.around(1, 4),
      // #144: from one of the birches round you.
      rustle: () => pickOne(birch) ?? this.around(2, 5), rattle: () => pickOne(birch) ?? this.around(2, 5),
    };
    const level = (inside ? 0.8 : 1) * this.cond.ambLevel * (v === 'rustle' || v === 'rattle' ? branchLevel(g.climate.weather) : 1);
    AMB_VOICE[v](this.kit, this.place(where[v](), v === 'pop' ? 18 : 12, level, 'amb'), this.ctx.currentTime + 0.05);
    this.mark('amb:' + v);
  }

  /** #74: breathing, chattering teeth, a growling stomach, a cough: how you feel, out loud. */
  private body(g: Game, now: number, moving: boolean, working: boolean) {
    const v = g.s.survivor;
    const hurt = v.sprainMin > 0 || v.cut >= 0 || (g.s.burnMin ?? 0) > 0 || g.s.frostbite > 0;
    const m = bodyMix(v, moving, working, hurt);
    const due = (next: number, span: [number, number] | null) => !!span && now > next;
    const after = (span: [number, number]) => now + (span[0] + Math.random() * (span[1] - span[0])) * 1000;
    if (m.breath && now > this.nextBreath) { this.nextBreath = now + m.breathEvery * 1000 * (0.9 + Math.random() * 0.2); this.breath(m.breath, m.breathEvery); }
    if (!m.chatter) this.nextChatter = Math.max(this.nextChatter, now + 4000);
    else if (due(this.nextChatter, m.chatter)) { this.nextChatter = after(m.chatter); this.chatter(v.core < 95 ? 1 : 0.7); }
    if (!m.growl) this.nextGrowl = Math.max(this.nextGrowl, now + 20000);
    else if (due(this.nextGrowl, m.growl)) { this.nextGrowl = after(m.growl); this.growl(); }
    if (!m.cough) this.nextCough = Math.max(this.nextCough, now + 8000);
    else if (due(this.nextCough, m.cough)) { this.nextCough = after(m.cough); this.cough(); }
    if (!m.wince) this.nextWince = Math.max(this.nextWince, now + 2500);
    else if (due(this.nextWince, m.wince)) { this.nextWince = after(m.wince); this.wince(); }
  }

  /** #84: a sharp breath in through the teeth: a quick rising hiss. */
  private wince() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.white;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.2;
    f.frequency.setValueAtTime(2200, t); f.frequency.exponentialRampToValueAtTime(4200, t + 0.22);
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.07, t + 0.05); gn.gain.exponentialRampToValueAtTime(0.0005, t + 0.26);
    src.connect(f).connect(gn).connect(this.fx); src.start(t, Math.random(), 0.3);
    this.mark('wince');
  }

  /**
   * #84: how you feel, out loud. Near a pull your heart thuds in your ears (faster the closer it
   * gets) with a faint high ringing under it; very weak, a low thrum; parched, a dry swallow now
   * and then; and as the frost creeps in at the edges, a faint crystalline ticking. Quiet, close and
   * centred: it's you, not the world.
   */
  private feel(c: Cues, now: number, t: number) {
    const ctx = this.ctx!, m = this.cond;
    if (m.ring > 0 && !this.ringGain) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 7300;
      const trem = ctx.createOscillator(); trem.frequency.value = 0.27;
      const td = ctx.createGain(); td.gain.value = 0.35;
      this.ringGain = ctx.createGain(); this.ringGain.gain.value = 0;
      const wob = ctx.createGain(); wob.gain.value = 1;
      trem.connect(td).connect(wob.gain);
      o.connect(wob).connect(this.ringGain).connect(this.fx); o.start(); trem.start();
    }
    this.ringGain?.gain.setTargetAtTime(m.ring, t, 1.5);
    if (m.thrum > 0 && !this.thrumGain) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 41;
      const lf = ctx.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 140;
      this.thrumGain = ctx.createGain(); this.thrumGain.gain.value = 0;
      o.connect(lf).connect(this.thrumGain).connect(this.fx); o.start();
    }
    this.thrumGain?.gain.setTargetAtTime(m.thrum, t, 2);
    if (m.heartEvery > 0 && now > this.nextHeart) {
      this.nextHeart = now + m.heartEvery * 1000;
      this.heartbeat(m.heartGain);
    } else if (!m.heartEvery) this.nextHeart = Math.max(this.nextHeart, now + 1000);
    // (#116: the dry swallow is timed by the world screen, so the survivor's swallow and the sound land together: thirst().)
    // Frost growing a step: a faint tick of ice crystals forming.
    if (c.frost > this.lastFrost + 0.04) this.frostTick(0.4 + 0.6 * c.frost);
    if (c.frost > this.lastFrost + 0.04 || c.frost < this.lastFrost) this.lastFrost = c.frost;
  }

  /** Lub-dub: two low, soft thumps. */
  private heartbeat(gain: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const [at, hz, g] of [[0, 58, gain], [0.24, 50, gain * 0.7]] as const) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(hz, t + at); o.frequency.exponentialRampToValueAtTime(hz * 0.6, t + at + 0.14);
      const gn = ctx.createGain(); gn.gain.setValueAtTime(0, t + at); gn.gain.linearRampToValueAtTime(g, t + at + 0.015); gn.gain.exponentialRampToValueAtTime(0.0005, t + at + 0.16);
      o.connect(gn).connect(this.fx); o.start(t + at); o.stop(t + at + 0.18);
    }
    this.mark('heart');
  }

  /** #116: parched, out loud: a dry swallow, and when it's bad a rasping cough first. */
  thirst(rasp: boolean) {
    if (rasp) this.rasp();
    this.swallow(rasp ? 0.3 : 0);
  }

  /** A dry rasp in the throat: two short, thin, scratchy catches of breath (not the chesty cough of #74). */
  private rasp() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const [at, g] of [[0, 0.06], [0.26, 0.045]] as const) {
      const src = ctx.createBufferSource(); src.buffer = this.white;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 2.2;
      const gn = ctx.createGain(); gn.gain.setValueAtTime(0, t + at); gn.gain.linearRampToValueAtTime(g, t + at + 0.012); gn.gain.exponentialRampToValueAtTime(0.0005, t + at + 0.16);
      src.connect(f).connect(gn).connect(this.fx); src.start(t + at, Math.random(), 0.2);
    }
    this.mark('rasp');
  }

  /** A dry swallow: a little click of the tongue, then a short low gulp (`late` seconds in). */
  private swallow(late = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + late;
    const src = ctx.createBufferSource(); src.buffer = this.white;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 5;
    const g1 = ctx.createGain(); g1.gain.setValueAtTime(0, t); g1.gain.linearRampToValueAtTime(0.06, t + 0.003); g1.gain.exponentialRampToValueAtTime(0.0005, t + 0.03);
    src.connect(f).connect(g1).connect(this.fx); src.start(t, Math.random(), 0.05);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(320, t + 0.12); o.frequency.exponentialRampToValueAtTime(150, t + 0.3);
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(0, t + 0.12); g2.gain.linearRampToValueAtTime(0.05, t + 0.15); g2.gain.exponentialRampToValueAtTime(0.0005, t + 0.32);
    o.connect(g2).connect(this.fx); o.start(t + 0.12); o.stop(t + 0.34);
    this.mark('swallow');
  }

  /** Frost forming: a few tiny, very high ticks. */
  private frostTick(level: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime, n = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      if (!this.claim(80)) break;
      const at = t + Math.random() * 0.5;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 6000 + Math.random() * 3500;
      const gn = ctx.createGain(); gn.gain.setValueAtTime(0, at); gn.gain.linearRampToValueAtTime(0.012 * level, at + 0.002); gn.gain.exponentialRampToValueAtTime(0.0002, at + 0.04);
      o.connect(gn).connect(this.fx); o.start(at); o.stop(at + 0.05);
    }
    this.mark('frost');
  }

  /** One breath: in, then a longer, lower breath out. Band-passed noise. */
  private breath(level: number, every: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime, inn = every * 0.32, out = every * 0.45;
    for (const [at, len, hz, gain] of [[0, inn, 1300, level * 0.8], [inn + 0.05, out, 750, level]] as const) {
      const src = ctx.createBufferSource(); src.buffer = this.white; src.loop = true; // the noise is two seconds long, and a slow breath longer
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
      f.frequency.setValueAtTime(hz * 0.85, t + at); f.frequency.linearRampToValueAtTime(hz * 1.1, t + at + len);
      const gn = ctx.createGain();
      gn.gain.setValueAtTime(0, t + at); gn.gain.linearRampToValueAtTime(gain, t + at + len * 0.35); gn.gain.linearRampToValueAtTime(0, t + at + len);
      src.connect(f).connect(gn).connect(this.fx);
      src.start(t + at, Math.random() * 1.5, len + 0.05);
    }
  }

  /** Teeth chattering: a quick run of tiny clicks. */
  private chatter(level: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime, n = 6 + Math.floor(Math.random() * 5);
    for (let i = 0; i < n; i++) {
      const at = t + i * (0.035 + Math.random() * 0.02);
      const src = ctx.createBufferSource(); src.buffer = this.white;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2600 + Math.random() * 1400;
      const gn = ctx.createGain(); gn.gain.setValueAtTime(0, at); gn.gain.linearRampToValueAtTime(0.06 * level, at + 0.001); gn.gain.exponentialRampToValueAtTime(0.0005, at + 0.012);
      src.connect(f).connect(gn).connect(this.fx);
      src.start(at, Math.random() * 1.8, 0.02);
    }
  }

  /** An empty stomach: a low, wobbling rumble. */
  private growl() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(78, t); o.frequency.linearRampToValueAtTime(58, t + 0.9); o.frequency.linearRampToValueAtTime(70, t + 1.3);
    const wob = ctx.createOscillator(); wob.frequency.value = 7 + Math.random() * 4;
    const wd = ctx.createGain(); wd.gain.value = 14;
    wob.connect(wd).connect(o.frequency);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320;
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.11, t + 0.25); gn.gain.setValueAtTime(0.09, t + 0.9); gn.gain.exponentialRampToValueAtTime(0.0005, t + 1.4);
    o.connect(f).connect(gn).connect(this.fx);
    o.start(t); wob.start(t); o.stop(t + 1.45); wob.stop(t + 1.45);
  }

  /** A cough: two short, rough bursts. */
  private cough() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const [at, gain] of [[0, 0.16], [0.3, 0.1]] as const) {
      const src = ctx.createBufferSource(); src.buffer = this.noise;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 650 + Math.random() * 150; f.Q.value = 1.1;
      const gn = ctx.createGain(); gn.gain.setValueAtTime(0, t + at); gn.gain.linearRampToValueAtTime(gain, t + at + 0.015); gn.gain.exponentialRampToValueAtTime(0.0005, t + at + 0.2);
      src.connect(f).connect(gn).connect(this.fx);
      src.start(t + at, Math.random(), 0.25);
    }
  }

  /** #78: one beat of work, timed by the pose (an axe biting, a saw stroke, ice chips...). */
  work(kind: WorkSound, edge: number) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const noise = (at: number, len: number, type: BiquadFilterType, hz: number, q: number, gain: number, buf = this.white, hz2?: number) => {
      const src = ctx.createBufferSource(); src.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(hz, at);
      if (hz2) f.frequency.exponentialRampToValueAtTime(hz2, at + len);
      const gn = ctx.createGain(); gn.gain.setValueAtTime(0, at); gn.gain.linearRampToValueAtTime(gain, at + 0.004); gn.gain.exponentialRampToValueAtTime(0.0005, at + len);
      src.connect(f).connect(gn).connect(this.fx); src.start(at, Math.random() * 1.5, len + 0.03);
    };
    const thump = (at: number, hz: number, len: number, gain: number, to = hz * 0.6) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(hz, at); o.frequency.exponentialRampToValueAtTime(to, at + len);
      const gn = ctx.createGain(); gn.gain.setValueAtTime(gain, at); gn.gain.exponentialRampToValueAtTime(0.0005, at + len);
      o.connect(gn).connect(this.fx); o.start(at); o.stop(at + len + 0.02);
    };
    switch (kind) {
      case 'axe': case 'hatchet': {
        const v = chopVoice(edge, kind);
        noise(t, 0.07, 'bandpass', v.hz, v.q, v.crack);
        thump(t, v.thumpHz, 0.12, v.thump);
        break;
      }
      case 'saw': noise(t, 0.22, 'bandpass', 2600 + Math.random() * 500, 2.5, 0.07, this.white, 1900); noise(t + 0.02, 0.18, 'bandpass', 5200, 4, 0.025); break;
      case 'ice': for (let i = 0; i < 4; i++) noise(t + i * 0.012, 0.03, 'highpass', 3800 + Math.random() * 2000, 1, 0.05); thump(t, 230, 0.16, 0.14, 150); break;
      case 'sharpen': noise(t, 0.24, 'bandpass', 4200, 3, 0.04, this.white, 6200); break;
      case 'knock': thump(t, 170 + Math.random() * 40, 0.1, 0.18); noise(t, 0.04, 'bandpass', 1200, 2, 0.05); if (Math.random() < 0.25) this.creak(0.35, 1.6); break;
      case 'cast': noise(t, 0.16, 'bandpass', 3500, 2, 0.05, this.white, 900); thump(t + 0.45, 420, 0.12, 0.08, 160); break;
      case 'bowstring': thump(t, 118, 0.22, 0.2, 92); thump(t, 236, 0.1, 0.07, 190); noise(t, 0.05, 'bandpass', 1500, 1.2, 0.09); noise(t + 0.02, 0.2, 'bandpass', 3800, 1.5, 0.025, this.white, 1400); break;
      case 'rubber': thump(t, 420, 0.07, 0.1, 190); noise(t, 0.045, 'bandpass', 2300, 1.5, 0.1); break;
      case 'strike': thump(t, 210, 0.09, 0.1, 120); noise(t, 0.05, 'bandpass', 1700, 1.6, 0.06); break;
      case 'hit': thump(t, 120, 0.12, 0.2, 66); noise(t, 0.05, 'lowpass', 700, 0.8, 0.12, this.noise); break;
      case 'log': thump(t, 140, 0.14, 0.22); noise(t, 0.08, 'lowpass', 800, 0.7, 0.1, this.noise); break;
      case 'gather': noise(t, 0.12, 'bandpass', 2200 + Math.random() * 1200, 0.8, 0.03); break;
    }
  }

  /** #78: a tree going over: the hinge creaks, then the crash and the long settle. */
  fall(at: At | null = null) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    this.creak(0.9, 0.8, at);
    const out = at ? this.place(at, Infinity) : this.fx;
    const t = ctx.currentTime + 0.32;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(160, t + 1.4);
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.6, t + 0.03); gn.gain.exponentialRampToValueAtTime(0.0005, t + 1.6);
    src.connect(f).connect(gn).connect(out); src.start(t, Math.random(), 1.7);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.6);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.35, t); og.gain.exponentialRampToValueAtTime(0.0005, t + 0.7);
    o.connect(og).connect(out); o.start(t); o.stop(t + 0.75);
  }

  /**
   * #72: the ride that comes for you: an outboard's putter, a helicopter's thud or a bush plane's
   * drone, swelling as it comes in and idling down once it's there (or fading as it leaves).
   */
  engine(kind: 'boat' | 'heli' | 'plane', secs: number, leaving = false) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    this.stopEngine();
    const t = ctx.currentTime, end = t + secs;
    const out = ctx.createGain(); out.connect(this.fx);
    const peak = kind === 'heli' ? 0.34 : kind === 'plane' ? 0.26 : 0.24;
    out.gain.setValueAtTime(0.0001, t);
    if (leaving) {
      out.gain.linearRampToValueAtTime(peak, t + 0.3);
      out.gain.exponentialRampToValueAtTime(0.0005, end);
    } else {
      out.gain.exponentialRampToValueAtTime(peak, t + secs * 0.5);
      out.gain.setTargetAtTime(peak * 0.45, t + secs * 0.6, 0.6);
      out.gain.setTargetAtTime(0.0001, end - 0.5, 0.2);
    }
    // The motor, falling a little in pitch as it passes or slows.
    const f0 = kind === 'boat' ? 92 : kind === 'plane' ? 118 : 52;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 1.1, t); o.frequency.linearRampToValueAtTime(f0 * (leaving ? 0.82 : 0.9), end);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'heli' ? 260 : 750; lp.Q.value = 2;
    const og = ctx.createGain(); og.gain.value = kind === 'heli' ? 0.5 : 0.35;
    o.connect(lp).connect(og).connect(out);
    // Air or water rushing under it.
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = kind === 'boat' ? 900 : kind === 'heli' ? 380 : 1300; bp.Q.value = 0.7;
    const ng = ctx.createGain(); ng.gain.value = kind === 'heli' ? 0.5 : 0.25;
    n.connect(bp).connect(ng).connect(out);
    // The putter of the outboard, the thud of the blades.
    const lfo = ctx.createOscillator(); lfo.frequency.value = kind === 'heli' ? 11 : kind === 'boat' ? 7 : 3;
    const depth = ctx.createGain(); depth.gain.value = kind === 'heli' ? 0.45 : 0.12;
    lfo.connect(depth); depth.connect(og.gain); if (kind === 'heli') depth.connect(ng.gain);
    for (const src of [o, n, lfo]) { src.start(t); src.stop(end + 0.3); }
    this.engineOut = { out, srcs: [o, n, lfo] };
    this.heard.push({ v: `engine:${kind}`, pan: 0, gain: peak });
    if (this.heard.length > 40) this.heard.shift();
  }
  private engineOut: { out: GainNode; srcs: AudioScheduledSourceNode[] } | null = null;
  /** Cut the ride's engine short (the pickup was skipped). */
  stopEngine() {
    const ctx = this.ctx, e = this.engineOut;
    if (!ctx || !e) return;
    const t = ctx.currentTime;
    e.out.gain.cancelScheduledValues(t); e.out.gain.setTargetAtTime(0.0001, t, 0.1);
    for (const s of e.srcs) { try { s.stop(t + 0.5); } catch { /* already stopped */ } }
    this.engineOut = null;
  }

  /**
   * #99: a ride's engine whose level, side and distance the caller sets every frame (a check-in visit
   * heard long before it shows, a bush plane droning past). Returns null with sound off.
   */
  drone(kind: 'boat' | 'heli' | 'plane', label = 'visit'): Drone | null {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return null;
    const t = ctx.currentTime;
    const peak = kind === 'heli' ? 0.34 : kind === 'plane' ? 0.26 : 0.24;
    const out = ctx.createGain(); out.gain.value = 0.0001;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    // Far off, only the low drone carries: a lowpass that opens as it comes near.
    const far = ctx.createBiquadFilter(); far.type = 'lowpass'; far.frequency.value = 300; far.Q.value = 0.5;
    out.connect(far); if (pan) far.connect(pan).connect(this.fx); else far.connect(this.fx);
    const f0 = kind === 'boat' ? 92 : kind === 'plane' ? 118 : 52;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'heli' ? 260 : 750; lp.Q.value = 2;
    const og = ctx.createGain(); og.gain.value = kind === 'heli' ? 0.5 : 0.35;
    o.connect(lp).connect(og).connect(out);
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = kind === 'boat' ? 900 : kind === 'heli' ? 380 : 1300; bp.Q.value = 0.7;
    const ng = ctx.createGain(); ng.gain.value = kind === 'heli' ? 0.5 : 0.25;
    n.connect(bp).connect(ng).connect(out);
    const lfo = ctx.createOscillator(); lfo.frequency.value = kind === 'heli' ? 11 : kind === 'boat' ? 7 : 3;
    const depth = ctx.createGain(); depth.gain.value = kind === 'heli' ? 0.45 : 0.12;
    lfo.connect(depth); depth.connect(og.gain); if (kind === 'heli') depth.connect(ng.gain);
    for (const src of [o, n, lfo]) src.start(t);
    let stopped = false, last = { gain: 0, pan: 0 };
    const heard = this.heard;
    const d: Drone = {
      set: (gain: number, side: number, bright: number) => {
        if (stopped) return;
        const now = ctx.currentTime;
        out.gain.setTargetAtTime(Math.max(0.0001, gain * peak), now, 0.15);
        pan?.pan.setTargetAtTime(side, now, 0.2);
        far.frequency.setTargetAtTime(300 + 2700 * bright * bright, now, 0.3);
        o.frequency.setTargetAtTime(f0 * (0.92 + 0.12 * bright), now, 0.5); // the pitch drops as it passes
        // For checks: each time it gets clearly louder or swings across.
        if (Math.abs(gain - last.gain) > 0.1 || Math.abs(side - last.pan) > 0.3) {
          last = { gain, pan: side };
          heard.push({ v: `drone:${label}:${kind}`, pan: side, gain: gain * peak });
          if (heard.length > 40) heard.shift();
        }
      },
      stop: () => {
        if (stopped) return;
        stopped = true;
        const now = ctx.currentTime;
        out.gain.cancelScheduledValues(now); out.gain.setTargetAtTime(0.0001, now, 0.15);
        for (const src of [o, n, lfo]) { try { src.stop(now + 0.8); } catch { /* already stopped */ } }
      },
    };
    heard.push({ v: `drone:${label}:${kind}`, pan: 0, gain: 0 });
    if (heard.length > 40) heard.shift();
    return d;
  }

  /** #99: knuckles on the door of your shelter: the medics are here. */
  doorKnock() {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const [i, at] of [0, 0.22, 0.42].entries()) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(190 - i * 8, t + at); o.frequency.exponentialRampToValueAtTime(110, t + at + 0.09);
      const gn = ctx.createGain(); gn.gain.setValueAtTime(0.28, t + at); gn.gain.exponentialRampToValueAtTime(0.0005, t + at + 0.1);
      o.connect(gn).connect(this.fx); o.start(t + at); o.stop(t + at + 0.12);
      const src = ctx.createBufferSource(); src.buffer = this.white;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 2;
      const ng = ctx.createGain(); ng.gain.setValueAtTime(0.06, t + at); ng.gain.exponentialRampToValueAtTime(0.0005, t + at + 0.04);
      src.connect(f).connect(ng).connect(this.fx); src.start(t + at, Math.random(), 0.06);
    }
    this.heard.push({ v: 'knock', pan: 0, gain: 0.28 });
    if (this.heard.length > 40) this.heard.shift();
  }

  /** #72: the radio at a check-in: a squelch, a burst of crackling static that comes and goes like a voice, a squelch. */
  radio() {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const beep = (at: number, f: number) => {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
      const gn = ctx.createGain(); gn.gain.setValueAtTime(0.0001, at); gn.gain.linearRampToValueAtTime(0.045, at + 0.005);
      gn.gain.setValueAtTime(0.045, at + 0.07); gn.gain.linearRampToValueAtTime(0.0001, at + 0.08);
      o.connect(gn).connect(this.fx); o.start(at); o.stop(at + 0.1);
    };
    beep(t, 1250);
    const n = ctx.createBufferSource(); n.buffer = this.white; n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 1.3;
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0.0001, t + 0.1);
    for (let i = 0; i < 18; i++) gn.gain.linearRampToValueAtTime(0.015 + Math.random() * 0.07, t + 0.14 + i * 0.09);
    gn.gain.linearRampToValueAtTime(0.0001, t + 1.85);
    n.connect(bp).connect(gn).connect(this.fx); n.start(t + 0.1, Math.random()); n.stop(t + 1.9);
    beep(t + 1.92, 950);
    this.heard.push({ v: 'radio', pan: 0, gain: 1 });
    if (this.heard.length > 40) this.heard.shift();
  }

  /** Fade everything out (back at the title screen). */
  silence() {
    this.opening = new Opening(); this.opened = 0; // and nothing of the run is kept
    if (!this.ctx) return;
    for (const gn of [this.windGain, this.rainGain, this.hushGain, this.roarGain, this.hissGain, this.ringGain, this.thrumGain]) gn?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.5);
    this.fireLevel = 0;
    this.rainLevel = 0;
  }

  /** A foot lands where you are now, in the walk cycle of either game. `soft`: the bad foot of a sprain. `drags`: the toboggan behind you, as it's drawn. */
  walk(g: Game, soft: boolean, drags: keyof typeof SLIDE | null) {
    this.step(surfaceAt(g.tileAt(g.tx, g.ty), snowCover(g.season), iceState(g.season), g.air, g.crust(), wadeDepth(g)), soft, squelch(g.s.survivor.wetness));
    if (drags) this.slide(drags);
  }
  /** The toboggan sliding along behind you, a beat after your step. */
  private slide(how: keyof typeof SLIDE) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running' || !this.claim(550)) return;
    const v = SLIDE[how], t = ctx.currentTime + 0.12, dur = v.ms / 1000;
    const src = ctx.createBufferSource(); src.buffer = this.white;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = v.q;
    f.frequency.setValueAtTime(v.hz * (0.9 + Math.random() * 0.2), t); f.frequency.exponentialRampToValueAtTime(v.sweep, t + dur);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(v.gain * (0.8 + Math.random() * 0.4), t + dur * 0.35); gn.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    src.connect(f).connect(gn).connect(this.fx); src.start(t, Math.random() * 1.4, dur + 0.02);
  }
  /** One footstep on this kind of ground (#50). */
  step(surface: Surface, soft = false, wet = 0) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running' || !this.claim(150)) return;
    // #74: with a sprain the bad foot lands softer, a beat late.
    const v = STEP[surface], t = ctx.currentTime + (soft ? 0.06 : 0), dur = v.ms / 1000;
    const level = v.gain * (0.85 + Math.random() * 0.3) * (soft ? LIMP_SOFT : 1);
    if (v.kind === 'thump') {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(v.hz, t); o.frequency.exponentialRampToValueAtTime(v.sweep, t + dur);
      const gn = ctx.createGain(); gn.gain.setValueAtTime(level, t); gn.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      o.connect(gn).connect(this.fx); o.start(t); o.stop(t + dur + 0.02);
    }
    // #84: soaked boots squelch on every step, whatever the ground.
    if (wet > 0) {
      const at = t + 0.02, len = 0.13;
      const src = ctx.createBufferSource(); src.buffer = this.noise;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.4;
      f.frequency.setValueAtTime(620, at); f.frequency.exponentialRampToValueAtTime(170, at + len);
      const gn = ctx.createGain(); gn.gain.setValueAtTime(0, at); gn.gain.linearRampToValueAtTime(0.09 * wet, at + 0.01); gn.gain.exponentialRampToValueAtTime(0.0005, at + len);
      src.connect(f).connect(gn).connect(this.fx); src.start(at, Math.random() * 1.5, len + 0.02);
    }
    // #79 Thin ice: now and then a zing runs off across it from your foot.
    if (v.zing && Math.random() < v.zing) this.zing(level * 0.9, t + 0.03);
    // Noise grains (for ice, a little click on top of the knock; thin ice tinkles).
    const grains = v.kind === 'thump' ? (v.zing ? v.grains : 1) : v.grains;
    for (let i = 0; i < grains; i++) {
      const at = t + i * (dur / (grains + 1)) * (0.7 + Math.random() * 0.6);
      const len = v.kind === 'thump' ? (v.zing ? 0.02 : 0.012) : dur / Math.max(1, grains * 0.7);
      const src = ctx.createBufferSource(); src.buffer = this.white;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = v.q;
      const hz = v.kind === 'thump' ? (v.zing ? 4200 + Math.random() * 2400 : 2400) : v.hz;
      f.frequency.setValueAtTime(hz * (0.9 + Math.random() * 0.2), at); f.frequency.exponentialRampToValueAtTime(v.kind === 'thump' ? 1600 : v.sweep, at + len);
      const gn = ctx.createGain();
      const peak = v.kind === 'thump' ? level * 0.25 : level / Math.sqrt(grains);
      gn.gain.setValueAtTime(0, at); gn.gain.linearRampToValueAtTime(peak, at + 0.004); gn.gain.exponentialRampToValueAtTime(0.0005, at + len);
      src.connect(f).connect(gn).connect(this.fx);
      src.start(at, Math.random() * 1.8, len + 0.02);
    }
  }

  /** Single raindrops on leaves, or pattering on the roof over you. */
  private drops() {
    const ctx = this.ctx!;
    if (!this.rainLevel || !this.enabled || this.asleep) { this.dropTimer = 0; return; }
    const t = ctx.currentTime;
    const n = this.roof ? 3 : 2;
    for (let i = 0; i < n; i++) {
      if (!this.claim(60)) break;
      const at = t + Math.random() * 0.12;
      const src = ctx.createBufferSource(); src.buffer = this.white;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 6;
      f.frequency.value = this.roof ? 900 + Math.random() * 900 : 2500 + Math.random() * 3500;
      const gn = ctx.createGain();
      gn.gain.setValueAtTime(0, at); gn.gain.linearRampToValueAtTime(this.rainLevel * (this.roof ? 2.4 : 1.4) * Math.random(), at + 0.002); gn.gain.exponentialRampToValueAtTime(0.0005, at + 0.03);
      src.connect(f).connect(gn).connect(this.amb);
      src.start(at, Math.random() * 1.8, 0.05);
    }
    this.dropTimer = window.setTimeout(() => this.drops(), (this.roof ? 40 : 70) + Math.random() * 120);
  }

  /** A creak: wood or ice under strain. A low sawtooth that slides down and wavers, with a little grit. */
  private creak(level: number, pitch = 1, at: At | null = null) {
    if (this.asleep) return;
    const ctx = this.ctx!, t = ctx.currentTime + 0.05;
    const out = at ? this.place(at, 6) : this.fx;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const base = (70 + Math.random() * 25) * pitch;
    o.frequency.setValueAtTime(base * 1.6, t); o.frequency.exponentialRampToValueAtTime(base, t + 0.35); o.frequency.linearRampToValueAtTime(base * 0.7, t + 0.9);
    const wob = ctx.createOscillator(); wob.frequency.value = 11 + Math.random() * 6;
    const wd = ctx.createGain(); wd.gain.value = base * 0.08;
    wob.connect(wd).connect(o.frequency);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420 * pitch; f.Q.value = 1.4;
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.09 * level, t + 0.08); gn.gain.setValueAtTime(0.09 * level, t + 0.55); gn.gain.exponentialRampToValueAtTime(0.0005, t + 1);
    o.connect(f).connect(gn).connect(out);
    o.start(t); wob.start(t); o.stop(t + 1.05); wob.stop(t + 1.05);
    // Grit: the fibres giving.
    const src = ctx.createBufferSource(); src.buffer = this.white;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1800 * pitch; nf.Q.value = 3;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.03 * level, t + 0.1); ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.8);
    src.connect(nf).connect(ng).connect(out); src.start(t, Math.random(), 0.85);
  }

  /** #144: the birches still standing within 3 tiles of you, as sound spots. */
  private birchesNear(g: Game): At[] {
    const out: At[] = [], tx = g.tx, ty = g.ty;
    for (let y = ty - 3; y <= ty + 3; y++) for (let x = tx - 3; x <= tx + 3; x++) {
      if (!g.inBounds(x, y)) continue;
      for (const o of g.objIndex.get(g.idx(x, y)) ?? []) if (o.type === 'birch' && g.amountOf(o) > 0) out.push({ x: o.x + 0.5, y: o.y + 0.5 });
    }
    return out;
  }

  private snagNear(g: Game): At | null {
    const tx = g.tx, ty = g.ty;
    for (let y = ty - 2; y <= ty + 2; y++) for (let x = tx - 2; x <= tx + 2; x++) {
      if (!g.inBounds(x, y)) continue;
      for (const o of g.objIndex.get(g.idx(x, y)) ?? []) if (o.type === 'snag' && g.amountOf(o) > 0) return { x: o.x + 0.5, y: o.y + 0.5 };
    }
    return null;
  }

  /** React to things that happen in the game log. */
  onLog(text: string, g: Game) {
    if (!this.ctx || !this.enabled) return;
    if (/^The (creek )?ice creaks/.test(text)) this.creak(1);
    else if (/^The creek ice gives way/.test(text)) { this.creak(1); this.splash(false, { x: g.s.x, y: g.s.y }); }
    else if (wolvesIn(text)) this.wolves(1, this.wolfSide(g));
    else if (/loon/i.test(text)) this.loon(this.lakeToward(g, 24, 6));
    else if (/^(Caught a|In the net)/.test(text)) { const w = g.netSpot() ?? g.waterNear(); this.splash(iceState(g.season) === 'solid', w ? { x: w.x + 0.5, y: w.y + 0.5 } : null); }
  }

  private crackle() {
    const ctx = this.ctx!;
    if (!this.fireLevel || !this.enabled || this.asleep) { this.crackleTimer = 0; return; }
    const t = ctx.currentTime;
    const m = this.fire;
    // A big fire crackles in bursts; a dying one gives single sharp pops.
    const pops = m.sharp ? 1 : 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < pops; i++) {
      if (!this.claim(120)) break;
      const src = ctx.createBufferSource(); src.buffer = this.noise;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = m.sharp ? 3200 + Math.random() * 3000 : 1500 + Math.random() * 3500; f.Q.value = 4;
      const gn = ctx.createGain();
      const at = t + i * (0.02 + Math.random() * 0.06);
      gn.gain.setValueAtTime(0, at); gn.gain.linearRampToValueAtTime((0.25 + Math.random() * 0.35) * m.popGain, at + 0.003); gn.gain.exponentialRampToValueAtTime(0.001, at + (m.sharp ? 0.025 : 0.04) + Math.random() * 0.05);
      src.connect(f).connect(gn).connect(this.fireOut);
      src.start(at, Math.random() * 1.5, 0.12);
    }
    this.crackleTimer = window.setTimeout(() => this.crackle(), m.popEvery * (0.3 + Math.random() * 1.4));
  }

  /** #79: the zing of a crack running through ice: a resonant tone sweeping fast from high to low. */
  private zing(level: number, at: number, pan = 0) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(3600 + Math.random() * 1200, at); o.frequency.exponentialRampToValueAtTime(280 + Math.random() * 120, at + 0.32);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(3000, at); f.frequency.exponentialRampToValueAtTime(400, at + 0.32);
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0, at); gn.gain.linearRampToValueAtTime(level * 0.5, at + 0.01); gn.gain.exponentialRampToValueAtTime(0.0005, at + 0.4);
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    o.connect(f).connect(gn).connect(p).connect(this.fxWorld); o.start(at); o.stop(at + 0.45);
  }

  /** #79: the lake booming on a cold night: a deep groan with a long tail, and pings running away across the ice. */
  private boom(level: number) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    const t = ctx.currentTime, pan = Math.random() * 1.6 - 0.8;
    const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(this.fxWorld);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(95 + Math.random() * 30, t); o.frequency.exponentialRampToValueAtTime(32, t + 2.6);
    const og = ctx.createGain(); og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.3 * level, t + 0.06); og.gain.exponentialRampToValueAtTime(0.0005, t + 3);
    o.connect(og).connect(p); o.start(t); o.stop(t + 3.1);
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.5 * level, t + 0.05); ng.gain.exponentialRampToValueAtTime(0.0005, t + 3.4);
    src.connect(f).connect(ng).connect(p); src.start(t, Math.random(), 3.5);
    // The pings: zings that travel and fade, one after another.
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) this.zing(0.12 * level * (1 - i / (n + 1)), t + 0.2 + i * (0.18 + Math.random() * 0.25), Math.max(-1, Math.min(1, pan + (Math.random() - 0.5) * 0.6)));
  }

  /** A log catching (#75): a soft rush of air that rises and falls. */
  private whoosh(level: number, at: At | null = null) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || this.asleep || level <= 0) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(200, t); f.frequency.linearRampToValueAtTime(1100, t + 0.35); f.frequency.exponentialRampToValueAtTime(300, t + 1.2);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.35 * level, t + 0.25); gn.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    src.connect(f).connect(gn).connect(at ? this.place(at, Infinity) : this.fx);
    src.start(t, Math.random(), 1.4);
  }

  /** The long tremolo wail of a loon. */
  private loon(at: At | null = null) {
    if (this.asleep) return;
    const ctx = this.ctx!, t = ctx.currentTime + 0.1;
    const out = this.place(at, 22);
    this.mark('loon');
    const o = ctx.createOscillator(); o.type = 'sine';
    const vib = ctx.createOscillator(); vib.frequency.value = 7;
    const vd = ctx.createGain(); vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(18, t + 1.6);
    vib.connect(vd).connect(o.frequency);
    o.frequency.setValueAtTime(620, t); o.frequency.linearRampToValueAtTime(940, t + 0.6); o.frequency.setValueAtTime(940, t + 1.4); o.frequency.linearRampToValueAtTime(780, t + 2.4);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.09, t + 0.3); gn.gain.setValueAtTime(0.09, t + 1.9); gn.gain.linearRampToValueAtTime(0, t + 2.5);
    const echo = ctx.createDelay(); echo.delayTime.value = 0.42;
    const eg = ctx.createGain(); eg.gain.value = 0.35;
    o.connect(gn); gn.connect(out); gn.connect(echo).connect(eg).connect(out);
    o.start(t); vib.start(t); o.stop(t + 2.6); vib.stop(t + 2.6);
  }

  /** A few wolves howling, a little out of step. */
  private wolves(level: number, at: At | null = null) {
    if (this.asleep) return;
    const ctx = this.ctx!;
    const out = this.place(at, Infinity);
    this.mark('wolves');
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = ctx.currentTime + 0.1 + i * (0.5 + Math.random() * 0.9);
      const base = 330 + Math.random() * 120;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      o.frequency.setValueAtTime(base * 0.8, t); o.frequency.linearRampToValueAtTime(base * 1.35, t + 0.9); o.frequency.setValueAtTime(base * 1.35, t + 2.2); o.frequency.linearRampToValueAtTime(base * 0.9, t + 3.2);
      const gn = ctx.createGain();
      gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.035 * level, t + 0.6); gn.gain.setValueAtTime(0.035 * level, t + 2.4); gn.gain.linearRampToValueAtTime(0, t + 3.3);
      o.connect(f).connect(gn).connect(out);
      o.start(t); o.stop(t + 3.4);
    }
  }

  private splash(ice: boolean, at: At | null = null) {
    if (this.asleep) return;
    const ctx = this.ctx!, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(ice ? 1800 : 900, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.4);
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0.5, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    src.connect(f).connect(gn).connect(at ? this.place(at, Infinity) : this.fx);
    src.start(t, Math.random(), 0.5);
  }
}

export const sound = new Sound();

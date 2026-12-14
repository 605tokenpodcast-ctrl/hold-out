import type { Game } from '../sim/game';
import { darkness, iceState, dayClimate } from '../sim/climate';
import { weatherBlend, skySigns } from '../game/weather-look';
import { chopVoice, type WorkSound } from '../game/work-look';
import { weatherMix, blendMix, windAhead, bodyMix, LIMP_SOFT, fireMix, fireFall, iceBooms, FIRE_HEAR, STEP, type FireMix, type Surface, type Where } from './sound-mix';
import { Tile } from '../sim/world';
import type { Structure } from '../sim/state';

/**
 * Procedural sound (gameplay #10): wind, fire crackle, loons and wolves, all made with WebAudio,
 * so there are no files to download. Randomness here is cosmetic and never touches the sim.
 */
const KEY = 'holdout.sound';

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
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
  /** #74: when each body sound is next due (performance.now ms). */
  private nextBreath = 0;
  private nextChatter = 0;
  private nextGrowl = 0;
  private nextCough = 0;
  enabled: boolean;

  constructor() {
    this.enabled = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();
    // Browsers only allow audio after the player touches or types something.
    const wake = () => { if (this.enabled) this.init(); };
    window.addEventListener('pointerdown', wake, { capture: true });
    window.addEventListener('keydown', wake, { capture: true });
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) void this.ctx.suspend(); else if (this.enabled) void this.ctx.resume(); });
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    try { localStorage.setItem(KEY, this.enabled ? 'on' : 'off'); } catch { /* ignore */ }
    if (this.enabled) { this.init(); void this.ctx?.resume(); } else void this.ctx?.suspend();
    return this.enabled;
  }

  private init() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain(); this.master.gain.value = 0.7; this.master.connect(ctx.destination);
    // Two seconds of brown-ish noise, looped: the bed for wind and crackle.
    const n = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'lowpass'; this.windFilter.frequency.value = 400; this.windFilter.Q.value = 0.7;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    src.connect(this.windFilter).connect(this.windGain).connect(this.master);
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
    rsrc.connect(rf).connect(this.rainGain).connect(this.master); rsrc.start();
    const hsrc = ctx.createBufferSource(); hsrc.buffer = this.white; hsrc.loop = true;
    const hf = ctx.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 4200;
    this.hushGain = ctx.createGain(); this.hushGain.gain.value = 0;
    hsrc.connect(hf).connect(this.hushGain).connect(this.master); hsrc.start(0, 0.7);
    // #75 The fire: a low roar under fresh logs, and a hiss off wet wood and cooling coals.
    const fsrc = ctx.createBufferSource(); fsrc.buffer = this.noise; fsrc.loop = true;
    const ff = ctx.createBiquadFilter(); ff.type = 'lowpass'; ff.frequency.value = 260; ff.Q.value = 0.5;
    this.roarGain = ctx.createGain(); this.roarGain.gain.value = 0;
    fsrc.connect(ff).connect(this.roarGain).connect(this.master); fsrc.start(0, 1.1);
    const ssrc = ctx.createBufferSource(); ssrc.buffer = this.white; ssrc.loop = true;
    const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 5200; sf.Q.value = 1.2;
    this.hissGain = ctx.createGain(); this.hissGain.gain.value = 0;
    ssrc.connect(sf).connect(this.hissGain).connect(this.master); ssrc.start(0, 1.3);
  }

  /** Follow the game: wind, rain and snow with the weather, crackle near a lit fire, now and then a call across the lake. */
  update(g: Game, playing: boolean, view: { inside?: boolean; open?: number; moving?: boolean; working?: boolean } = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    const w = g.climate.weather;
    const at: Where = { playing, sheltered: playing && !!g.shelterHere(), inside: playing && !!view.inside, open: view.open ?? 0.5 };
    // #59: the weather's sound fades across midnight like its look, and the wind rises after dusk ahead of a windy day.
    const bl = weatherBlend(g.s.seed, g.day, g.hour);
    const mix = windAhead(blendMix(weatherMix(bl.a, at), weatherMix(bl.b, at), bl.t),
      weatherMix(dayClimate(g.s.seed, g.day + 1).weather, at), playing ? skySigns(g.s.seed, g.day, g.hour).windAhead : 0);
    this.windGain.gain.setTargetAtTime(mix.wind, t, 1.5);
    this.windFilter.frequency.setTargetAtTime(mix.windHz, t, 2);
    this.rainGain.gain.setTargetAtTime(mix.rain, t, 2);
    this.hushGain.gain.setTargetAtTime(mix.hush, t, 2);
    this.roof = at.inside || at.sheltered;
    this.rainLevel = mix.rain;
    if (this.rainLevel && !this.dropTimer) this.drops();
    // #47/#50: a dead snag close by creaks in the wind.
    if (playing && !at.inside && (w === 'wind' || w === 'blizzard') && performance.now() > this.nextCreak && this.snagNear(g)) {
      this.nextCreak = performance.now() + 6000 + Math.random() * 9000;
      this.creak(0.5, 1.5);
    }
    // #75: the nearest fire you can hear, by what's left in it and how far off it is.
    let near: { st: Structure; d: number } | null = null;
    if (playing) for (const st of g.s.structures) {
      if (st.type !== 'campfire' || !st.built || (st.fuel <= 0 && !(st.coals ?? 0))) continue;
      const d = Math.hypot(st.x + 0.5 - g.s.x, st.y + 0.5 - g.s.y);
      if (d < FIRE_HEAR && (!near || d < near.d)) near = { st, d };
      // A log going on: a soft whoosh as it catches.
      const last = this.lastFuel.get(st.id);
      if (last !== undefined && st.fuel > last + 20 && d < FIRE_HEAR) this.whoosh(fireFall(d));
      this.lastFuel.set(st.id, st.fuel);
    }
    this.fire = near ? fireMix(near.st.fuel, near.st.coals ?? 0, near.d, at.inside) : fireMix(0, 0, 99);
    this.roarGain.gain.setTargetAtTime(this.fire.roar, t, 0.6);
    this.hissGain.gain.setTargetAtTime(this.fire.hiss, t, 0.6);
    this.fireLevel = this.fire.popEvery ? 1 : 0;
    if (this.fireLevel && !this.crackleTimer) this.crackle();
    // #79: the frozen lake booms on cold clear nights, loudest out on the ice.
    if (playing && performance.now() > this.nextBoom && iceBooms(iceState(g.day), g.air, darkness(g.day, g.hour), w)) {
      this.nextBoom = performance.now() + 30000 + Math.random() * 70000;
      const tile = g.tileAt(Math.floor(g.s.x), Math.floor(g.s.y));
      const onIce = tile === Tile.Water || tile === Tile.Deep;
      this.boom(onIce ? 1 : g.waterNear() ? 0.55 : 0.25);
    }
    // Wildlife calls.
    const now = performance.now();
    if (playing) this.body(g, now, !!view.moving, !!view.working);
    if (playing && now > this.nextCall) {
      this.nextCall = now + 25000 + Math.random() * 50000;
      const dark = darkness(g.day, g.hour);
      if (dark > 0.3 && g.day <= 20 && g.waterNear() && Math.random() < 0.5) this.loon();
      else if (dark > 0.6 && g.day >= 15 && Math.random() < 0.25) this.wolves(0.5);
    }
  }

  /** #74: breathing, chattering teeth, a growling stomach, a cough: how you feel, out loud. */
  private body(g: Game, now: number, moving: boolean, working: boolean) {
    const v = g.s.survivor;
    const m = bodyMix(v, moving, working);
    const due = (next: number, span: [number, number] | null) => !!span && now > next;
    const after = (span: [number, number]) => now + (span[0] + Math.random() * (span[1] - span[0])) * 1000;
    if (m.breath && now > this.nextBreath) { this.nextBreath = now + m.breathEvery * 1000 * (0.9 + Math.random() * 0.2); this.breath(m.breath, m.breathEvery); }
    if (!m.chatter) this.nextChatter = Math.max(this.nextChatter, now + 4000);
    else if (due(this.nextChatter, m.chatter)) { this.nextChatter = after(m.chatter); this.chatter(v.core < 95 ? 1 : 0.7); }
    if (!m.growl) this.nextGrowl = Math.max(this.nextGrowl, now + 20000);
    else if (due(this.nextGrowl, m.growl)) { this.nextGrowl = after(m.growl); this.growl(); }
    if (!m.cough) this.nextCough = Math.max(this.nextCough, now + 8000);
    else if (due(this.nextCough, m.cough)) { this.nextCough = after(m.cough); this.cough(); }
  }

  /** One breath: in, then a longer, lower breath out. Band-passed noise. */
  private breath(level: number, every: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime, inn = every * 0.32, out = every * 0.45;
    for (const [at, len, hz, gain] of [[0, inn, 1300, level * 0.8], [inn + 0.05, out, 750, level]] as const) {
      const src = ctx.createBufferSource(); src.buffer = this.white;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
      f.frequency.setValueAtTime(hz * 0.85, t + at); f.frequency.linearRampToValueAtTime(hz * 1.1, t + at + len);
      const gn = ctx.createGain();
      gn.gain.setValueAtTime(0, t + at); gn.gain.linearRampToValueAtTime(gain, t + at + len * 0.35); gn.gain.linearRampToValueAtTime(0, t + at + len);
      src.connect(f).connect(gn).connect(this.master);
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
      src.connect(f).connect(gn).connect(this.master);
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
    o.connect(f).connect(gn).connect(this.master);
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
      src.connect(f).connect(gn).connect(this.master);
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
      src.connect(f).connect(gn).connect(this.master); src.start(at, Math.random() * 1.5, len + 0.03);
    };
    const thump = (at: number, hz: number, len: number, gain: number, to = hz * 0.6) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(hz, at); o.frequency.exponentialRampToValueAtTime(to, at + len);
      const gn = ctx.createGain(); gn.gain.setValueAtTime(gain, at); gn.gain.exponentialRampToValueAtTime(0.0005, at + len);
      o.connect(gn).connect(this.master); o.start(at); o.stop(at + len + 0.02);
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
      case 'log': thump(t, 140, 0.14, 0.22); noise(t, 0.08, 'lowpass', 800, 0.7, 0.1, this.noise); break;
      case 'gather': noise(t, 0.12, 'bandpass', 2200 + Math.random() * 1200, 0.8, 0.03); break;
    }
  }

  /** #78: a tree going over: the hinge creaks, then the crash and the long settle. */
  fall() {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    this.creak(0.9, 0.8);
    const t = ctx.currentTime + 0.32;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(160, t + 1.4);
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.6, t + 0.03); gn.gain.exponentialRampToValueAtTime(0.0005, t + 1.6);
    src.connect(f).connect(gn).connect(this.master); src.start(t, Math.random(), 1.7);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.6);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.35, t); og.gain.exponentialRampToValueAtTime(0.0005, t + 0.7);
    o.connect(og).connect(this.master); o.start(t); o.stop(t + 0.75);
  }

  /** Fade everything out (back at the title screen). */
  silence() {
    if (!this.ctx) return;
    for (const gn of [this.windGain, this.rainGain, this.hushGain, this.roarGain, this.hissGain]) gn.gain.setTargetAtTime(0, this.ctx.currentTime, 0.5);
    this.fireLevel = 0;
    this.rainLevel = 0;
  }

  /** One footstep on this kind of ground (#50), called as a foot lands in the walk cycle. */
  step(surface: Surface, soft = false) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    // #74: with a sprain the bad foot lands softer, a beat late.
    const v = STEP[surface], t = ctx.currentTime + (soft ? 0.06 : 0), dur = v.ms / 1000;
    const level = v.gain * (0.85 + Math.random() * 0.3) * (soft ? LIMP_SOFT : 1);
    if (v.kind === 'thump') {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(v.hz, t); o.frequency.exponentialRampToValueAtTime(v.sweep, t + dur);
      const gn = ctx.createGain(); gn.gain.setValueAtTime(level, t); gn.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      o.connect(gn).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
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
      src.connect(f).connect(gn).connect(this.master);
      src.start(at, Math.random() * 1.8, len + 0.02);
    }
  }

  /** Single raindrops on leaves, or pattering on the roof over you. */
  private drops() {
    const ctx = this.ctx!;
    if (!this.rainLevel || !this.enabled) { this.dropTimer = 0; return; }
    const t = ctx.currentTime;
    const n = this.roof ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const at = t + Math.random() * 0.12;
      const src = ctx.createBufferSource(); src.buffer = this.white;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 6;
      f.frequency.value = this.roof ? 900 + Math.random() * 900 : 2500 + Math.random() * 3500;
      const gn = ctx.createGain();
      gn.gain.setValueAtTime(0, at); gn.gain.linearRampToValueAtTime(this.rainLevel * (this.roof ? 2.4 : 1.4) * Math.random(), at + 0.002); gn.gain.exponentialRampToValueAtTime(0.0005, at + 0.03);
      src.connect(f).connect(gn).connect(this.master);
      src.start(at, Math.random() * 1.8, 0.05);
    }
    this.dropTimer = window.setTimeout(() => this.drops(), (this.roof ? 40 : 70) + Math.random() * 120);
  }

  /** A creak: wood or ice under strain. A low sawtooth that slides down and wavers, with a little grit. */
  private creak(level: number, pitch = 1) {
    const ctx = this.ctx!, t = ctx.currentTime + 0.05;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const base = (70 + Math.random() * 25) * pitch;
    o.frequency.setValueAtTime(base * 1.6, t); o.frequency.exponentialRampToValueAtTime(base, t + 0.35); o.frequency.linearRampToValueAtTime(base * 0.7, t + 0.9);
    const wob = ctx.createOscillator(); wob.frequency.value = 11 + Math.random() * 6;
    const wd = ctx.createGain(); wd.gain.value = base * 0.08;
    wob.connect(wd).connect(o.frequency);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420 * pitch; f.Q.value = 1.4;
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.09 * level, t + 0.08); gn.gain.setValueAtTime(0.09 * level, t + 0.55); gn.gain.exponentialRampToValueAtTime(0.0005, t + 1);
    o.connect(f).connect(gn).connect(this.master);
    o.start(t); wob.start(t); o.stop(t + 1.05); wob.stop(t + 1.05);
    // Grit: the fibres giving.
    const src = ctx.createBufferSource(); src.buffer = this.white;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1800 * pitch; nf.Q.value = 3;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.03 * level, t + 0.1); ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.8);
    src.connect(nf).connect(ng).connect(this.master); src.start(t, Math.random(), 0.85);
  }

  private snagNear(g: Game): boolean {
    const tx = g.tx, ty = g.ty;
    for (let y = ty - 2; y <= ty + 2; y++) for (let x = tx - 2; x <= tx + 2; x++) {
      if (!g.inBounds(x, y)) continue;
      for (const o of g.objIndex.get(g.idx(x, y)) ?? []) if (o.type === 'snag' && g.amountOf(o) > 0) return true;
    }
    return false;
  }

  /** React to things that happen in the game log. */
  onLog(text: string, g: Game) {
    if (!this.ctx || !this.enabled) return;
    if (/^The ice creaks/.test(text)) this.creak(1);
    else if (/wolves|wolf/i.test(text)) this.wolves(1);
    else if (/loon/i.test(text)) this.loon();
    else if (/^(Caught a|In the net)/.test(text)) this.splash(iceState(g.day) === 'solid');
  }

  private crackle() {
    const ctx = this.ctx!;
    if (!this.fireLevel || !this.enabled) { this.crackleTimer = 0; return; }
    const t = ctx.currentTime;
    const m = this.fire;
    // A big fire crackles in bursts; a dying one gives single sharp pops.
    const pops = m.sharp ? 1 : 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < pops; i++) {
      const src = ctx.createBufferSource(); src.buffer = this.noise;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = m.sharp ? 3200 + Math.random() * 3000 : 1500 + Math.random() * 3500; f.Q.value = 4;
      const gn = ctx.createGain();
      const at = t + i * (0.02 + Math.random() * 0.06);
      gn.gain.setValueAtTime(0, at); gn.gain.linearRampToValueAtTime((0.25 + Math.random() * 0.35) * m.popGain, at + 0.003); gn.gain.exponentialRampToValueAtTime(0.001, at + (m.sharp ? 0.025 : 0.04) + Math.random() * 0.05);
      src.connect(f).connect(gn).connect(this.master);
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
    o.connect(f).connect(gn).connect(p).connect(this.master); o.start(at); o.stop(at + 0.45);
  }

  /** #79: the lake booming on a cold night: a deep groan with a long tail, and pings running away across the ice. */
  private boom(level: number) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    const t = ctx.currentTime, pan = Math.random() * 1.6 - 0.8;
    const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(this.master);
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
  private whoosh(level: number) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || level <= 0) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(200, t); f.frequency.linearRampToValueAtTime(1100, t + 0.35); f.frequency.exponentialRampToValueAtTime(300, t + 1.2);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.35 * level, t + 0.25); gn.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    src.connect(f).connect(gn).connect(this.master);
    src.start(t, Math.random(), 1.4);
  }

  /** The long tremolo wail of a loon. */
  private loon() {
    const ctx = this.ctx!, t = ctx.currentTime + 0.1;
    const o = ctx.createOscillator(); o.type = 'sine';
    const vib = ctx.createOscillator(); vib.frequency.value = 7;
    const vd = ctx.createGain(); vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(18, t + 1.6);
    vib.connect(vd).connect(o.frequency);
    o.frequency.setValueAtTime(620, t); o.frequency.linearRampToValueAtTime(940, t + 0.6); o.frequency.setValueAtTime(940, t + 1.4); o.frequency.linearRampToValueAtTime(780, t + 2.4);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.09, t + 0.3); gn.gain.setValueAtTime(0.09, t + 1.9); gn.gain.linearRampToValueAtTime(0, t + 2.5);
    const echo = ctx.createDelay(); echo.delayTime.value = 0.42;
    const eg = ctx.createGain(); eg.gain.value = 0.35;
    o.connect(gn); gn.connect(this.master); gn.connect(echo).connect(eg).connect(this.master);
    o.start(t); vib.start(t); o.stop(t + 2.6); vib.stop(t + 2.6);
  }

  /** A few wolves howling, a little out of step. */
  private wolves(level: number) {
    const ctx = this.ctx!;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = ctx.currentTime + 0.1 + i * (0.5 + Math.random() * 0.9);
      const base = 330 + Math.random() * 120;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      o.frequency.setValueAtTime(base * 0.8, t); o.frequency.linearRampToValueAtTime(base * 1.35, t + 0.9); o.frequency.setValueAtTime(base * 1.35, t + 2.2); o.frequency.linearRampToValueAtTime(base * 0.9, t + 3.2);
      const gn = ctx.createGain();
      gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.035 * level, t + 0.6); gn.gain.setValueAtTime(0.035 * level, t + 2.4); gn.gain.linearRampToValueAtTime(0, t + 3.3);
      o.connect(f).connect(gn).connect(this.master);
      o.start(t); o.stop(t + 3.4);
    }
  }

  private splash(ice: boolean) {
    const ctx = this.ctx!, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(ice ? 1800 : 900, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.4);
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0.5, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    src.connect(f).connect(gn).connect(this.master);
    src.start(t, Math.random(), 0.5);
  }
}

export const sound = new Sound();

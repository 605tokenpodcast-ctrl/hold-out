/**
 * Procedural wildlife and soundscape voices (#77, #80). Each plays once into `out` (a panner and
 * gain set up by Sound.place, #76) at time t. All WebAudio, no files; randomness is cosmetic.
 */
import type { Amb, Call } from './ambience';

export interface Kit { ctx: AudioContext; noise: AudioBuffer; white: AudioBuffer }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** A short sine (or other) note with a pitch glide and a quick envelope. */
function note(k: Kit, out: AudioNode, t: number, f0: number, f1: number, dur: number, gain: number, type: OscillatorType = 'sine', attack = 0.01) {
  const o = k.ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = k.ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  return o;
}

/** A burst of filtered noise. */
function burst(k: Kit, out: AudioNode, t: number, hz: number, q: number, dur: number, gain: number, type: BiquadFilterType = 'bandpass', buf: 'noise' | 'white' = 'white', attack = 0.003) {
  const src = k.ctx.createBufferSource(); src.buffer = buf === 'noise' ? k.noise : k.white;
  const f = k.ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q;
  const g = k.ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  src.connect(f).connect(g).connect(out); src.start(t, Math.random() * 1.5, dur + 0.05);
  return f;
}

/** A buzzy, nasal tone (square or saw through a formant band), for honks, croaks and calls. */
function nasal(k: Kit, out: AudioNode, t: number, f0: number, f1: number, dur: number, gain: number, formant: number, q = 3, type: OscillatorType = 'square') {
  const o = k.ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const f = k.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = formant; f.Q.value = q;
  const g = k.ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.015); g.gain.setValueAtTime(gain, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}

// ---------- #80 the soundscape ----------

/** A songbird's short warbling phrase: a few quick high notes that slide. */
function song(k: Kit, out: AudioNode, t: number) {
  const n = 4 + Math.floor(Math.random() * 5), base = rnd(2600, 4200);
  for (let i = 0; i < n; i++) {
    const f = base * rnd(0.8, 1.3);
    note(k, out, t + i * rnd(0.07, 0.13), f, f * rnd(0.75, 1.35), rnd(0.05, 0.11), 0.045);
  }
}

/** Chick-a-dee-dee-dee, or the clear fee-bee whistle. */
function chickadee(k: Kit, out: AudioNode, t: number) {
  if (Math.random() < 0.35) {
    note(k, out, t, 3950, 3900, 0.32, 0.04, 'sine', 0.04);
    note(k, out, t + 0.4, 3350, 3300, 0.3, 0.035, 'sine', 0.04);
    return;
  }
  note(k, out, t, 6800, 5600, 0.05, 0.035); note(k, out, t + 0.08, 6400, 5200, 0.05, 0.03);
  const dees = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < dees; i++) {
    const at = t + 0.2 + i * 0.17;
    const o = k.ctx.createOscillator(); o.frequency.value = 3600 + rnd(-60, 60);
    const buzz = k.ctx.createOscillator(); buzz.type = 'square'; buzz.frequency.value = 38;
    const bg = k.ctx.createGain(); bg.gain.value = 0.5;
    const g = k.ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.025, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, at + 0.14);
    const am = k.ctx.createGain(); am.gain.value = 0.5;
    buzz.connect(bg).connect(am.gain);
    o.connect(am).connect(g).connect(out);
    o.start(at); buzz.start(at); o.stop(at + 0.16); buzz.stop(at + 0.16);
  }
}

/** A woodpecker drumming on a dead trunk, or a few single pecks. */
function woodpecker(k: Kit, out: AudioNode, t: number) {
  const drum = Math.random() < 0.6;
  const n = drum ? 14 + Math.floor(Math.random() * 8) : 2 + Math.floor(Math.random() * 3);
  const gap = drum ? rnd(0.05, 0.065) : rnd(0.35, 0.7);
  const hz = rnd(1000, 1500);
  for (let i = 0; i < n; i++) burst(k, out, t + i * gap, hz, 6, 0.035, (drum ? 0.3 * (1 - (i / n) * 0.5) : 0.25), 'bandpass', 'white', 0.001);
}

/** A skein of geese going over: honks from several birds, crossing from one side to the other. */
function geese(k: Kit, out: AudioNode, t: number) {
  const ctx = k.ctx;
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  const g = ctx.createGain();
  const dur = rnd(4, 6.5), from = Math.random() < 0.5 ? -0.7 : 0.7;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + dur * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (p) { p.pan.setValueAtTime(from, t); p.pan.linearRampToValueAtTime(-from, t + dur); g.connect(p).connect(out); } else g.connect(out);
  const birds = 3 + Math.floor(Math.random() * 4);
  let at = t;
  while (at < t + dur - 0.3) {
    const b = Math.floor(Math.random() * birds), f = 330 + b * 22 + rnd(-8, 8);
    nasal(k, g, at, f * 0.92, f * 1.12, rnd(0.13, 0.2), 0.16, 1200 + b * 60, 2.5);
    at += rnd(0.12, 0.45);
  }
}

/** A red squirrel's chatter: a fast rattle of clicks that runs down. */
function squirrel(k: Kit, out: AudioNode, t: number) {
  const n = 25 + Math.floor(Math.random() * 25);
  let at = t;
  for (let i = 0; i < n; i++) {
    burst(k, out, at, rnd(3200, 4200) * (1 - (i / n) * 0.25), 5, 0.02, 0.15, 'bandpass', 'white', 0.001);
    at += 0.045 + (i / n) * 0.03;
  }
}

/** A raven's croak (kraa) once or a few times, or its hollow knock. */
function raven(k: Kit, out: AudioNode, t: number) {
  const n = 1 + Math.floor(Math.random() * 3);
  const knock = Math.random() < 0.25;
  for (let i = 0; i < n; i++) {
    const at = t + i * rnd(0.45, 0.7);
    if (knock) { nasal(k, out, at, 520, 480, 0.07, 0.08, 900, 6, 'triangle'); continue; }
    const f = rnd(300, 380);
    nasal(k, out, at, f, f * 0.8, rnd(0.28, 0.4), 0.07, 850, 2.2, 'sawtooth');
  }
}

/** A grey jay's soft whistle sliding down, sometimes a second. */
function jay(k: Kit, out: AudioNode, t: number) {
  const n = Math.random() < 0.4 ? 2 : 1;
  for (let i = 0; i < n; i++) note(k, out, t + i * 0.55, rnd(2400, 2800), rnd(1600, 1900), 0.42, 0.035, 'sine', 0.05);
}

/** Ruffed grouse drumming: low wing-beats that speed up into a whirr. Felt more than heard. */
function grouse(k: Kit, out: AudioNode, t: number) {
  let at = t, gap = 0.6;
  while (gap > 0.045) {
    note(k, out, at, 85, 55, 0.12, 0.18, 'sine', 0.008);
    at += gap; gap *= 0.8;
  }
  for (let i = 0; i < 20; i++) note(k, out, at + i * 0.04, 80, 60, 0.08, 0.14 * (1 - i / 20), 'sine', 0.005);
}

/** Willow ptarmigan: a croaky go-back go-back. */
function ptarmigan(k: Kit, out: AudioNode, t: number) {
  const n = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const at = t + i * 0.32;
    nasal(k, out, at, 640, 560, 0.1, 0.06, 1100, 2, 'sawtooth');
    nasal(k, out, at + 0.13, 760, 520, 0.14, 0.06, 1100, 2, 'sawtooth');
  }
}

/** A tree popping as its sap freezes: a sharp crack like a rifle shot, ringing off the woods. */
function pop(k: Kit, out: AudioNode, t: number) {
  const ctx = k.ctx;
  const echo = ctx.createDelay(); echo.delayTime.value = rnd(0.18, 0.32);
  const eg = ctx.createGain(); eg.gain.value = 0.3;
  const mixer = ctx.createGain(); mixer.connect(out); mixer.connect(echo).connect(eg).connect(out);
  burst(k, mixer, t, 2400, 0.6, 0.09, 0.32, 'highpass', 'white', 0.001);
  note(k, mixer, t, 160, 60, 0.15, 0.18, 'sine', 0.002);
}

/** Water lapping on the shore: two or three soft low swells with a glug. */
function lap(k: Kit, out: AudioNode, t: number) {
  const n = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < n; i++) {
    const at = t + i * rnd(0.5, 0.9);
    burst(k, out, at, 450, 0.8, 0.45, 0.09, 'lowpass', 'noise', 0.12);
    burst(k, out, at + 0.15, rnd(260, 360), 6, 0.18, 0.05, 'bandpass', 'noise', 0.02);
  }
}

/** A gull's kyow, kyow. */
function gull(k: Kit, out: AudioNode, t: number) {
  const n = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const at = t + i * rnd(0.3, 0.45), f = rnd(1100, 1350);
    nasal(k, out, at, f * 1.2, f * 0.7, 0.24, 0.05, 1600, 2, 'sawtooth');
  }
}

/** Something small dropping into water (a frog, a fish rising): a quick falling plop. */
function plop(k: Kit, out: AudioNode, t: number) {
  note(k, out, t, rnd(800, 1100), 260, 0.06, 0.12, 'sine', 0.002);
  burst(k, out, t, 1400, 1.5, 0.08, 0.05);
}

/** Water dripping in the bog: one to three small rising blips. */
function drip(k: Kit, out: AudioNode, t: number) {
  const n = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) { const f = rnd(1200, 1900); note(k, out, t + i * rnd(0.3, 0.9), f, f * 1.6, 0.03, 0.05, 'sine', 0.001); }
}

// ---------- #77 wildlife ----------

/** A great horned owl: hoo, h'hoo, hoo, hoo. */
function owl(k: Kit, out: AudioNode, t: number) {
  const f = rnd(290, 330);
  const beats: [number, number][] = [[0, 0.32], [0.55, 0.14], [0.72, 0.3], [1.25, 0.3], [1.8, 0.35]];
  for (const [at, d] of beats) note(k, out, t + at, f, f * 0.93, d, 0.09, 'sine', 0.05);
}

/** A bald eagle's chittering: thin, high, falling notes, surprisingly weak for its size. */
function eagle(k: Kit, out: AudioNode, t: number) {
  const n = 5 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) { const f = 3600 - i * 140 + rnd(-80, 80); note(k, out, t + i * 0.09, f * 1.08, f * 0.9, 0.07, 0.035); }
  note(k, out, t + n * 0.09 + 0.05, 3000, 2200, 0.35, 0.03, 'sine', 0.03);
}

/** A red fox's sharp yap, two or three times. */
function fox(k: Kit, out: AudioNode, t: number) {
  const n = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < n; i++) { const f = rnd(620, 760); nasal(k, out, t + i * rnd(0.45, 0.7), f, f * 0.7, 0.13, 0.08, 1300, 1.8, 'sawtooth'); }
}

/** A loon's tremolo: a quavering laugh, fast wobble on a high note. */
function tremolo(k: Kit, out: AudioNode, t: number) {
  const ctx = k.ctx, dur = rnd(1.3, 1.9);
  const o = ctx.createOscillator(); o.frequency.setValueAtTime(880, t); o.frequency.linearRampToValueAtTime(980, t + dur * 0.4); o.frequency.linearRampToValueAtTime(900, t + dur);
  const am = ctx.createGain(); am.gain.value = 0.5;
  const lfo = ctx.createOscillator(); lfo.frequency.value = rnd(9, 11);
  const ld = ctx.createGain(); ld.gain.value = 0.5;
  lfo.connect(ld).connect(am.gain);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.1); g.gain.setValueAtTime(0.07, t + dur - 0.25); g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(am).connect(g).connect(out);
  o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
}

/** An otter's high chirps. */
function otter(k: Kit, out: AudioNode, t: number) {
  const n = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) { const f = rnd(2400, 3200); note(k, out, t + i * rnd(0.12, 0.22), f * 0.85, f * 1.2, 0.06, 0.04); }
}

/** Brush pushed aside and a twig snapping underfoot. */
function brush(k: Kit, out: AudioNode, t: number, big = false) {
  const n = big ? 6 : 3;
  for (let i = 0; i < n; i++) burst(k, out, t + i * rnd(0.12, 0.3), rnd(700, 2000), 0.9, rnd(0.15, 0.3), big ? 0.12 : 0.08, 'bandpass', 'white', 0.04);
  const snap = t + rnd(0.1, n * 0.2);
  burst(k, out, snap, 2600, 2, 0.035, big ? 0.22 : 0.15, 'bandpass', 'white', 0.001);
}

/** A bull moose's short low grunt. */
function grunt(k: Kit, out: AudioNode, t: number) {
  const n = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) nasal(k, out, t + i * rnd(1, 1.6), rnd(95, 115), 80, 0.28, 0.14, 380, 1.5, 'sawtooth');
}

/** A cow moose calling: a long nasal moan that cracks downward. */
function cow(k: Kit, out: AudioNode, t: number) {
  nasal(k, out, t, rnd(260, 300), 170, rnd(1.4, 2), 0.08, 650, 1.6, 'sawtooth');
}

/** A deer's alarm snort: an explosive blow of air. */
function snort(k: Kit, out: AudioNode, t: number) {
  burst(k, out, t, 1400, 0.8, 0.35, 0.2, 'bandpass', 'white', 0.004);
  if (Math.random() < 0.5) burst(k, out, t + 0.7, 1300, 0.8, 0.3, 0.15, 'bandpass', 'white', 0.004);
}

/** A snowshoe hare: nearly silent, just a soft thump of a hind foot. */
function hare(k: Kit, out: AudioNode, t: number) {
  note(k, out, t, 110, 60, 0.09, 0.12, 'sine', 0.003);
  if (Math.random() < 0.5) note(k, out, t + 0.25, 110, 60, 0.09, 0.09, 'sine', 0.003);
}

// ---------- #82 night visitors ----------

/** A bear's heavy huff: a low, breathy blow through a big chest, sometimes twice, now and then a jaw pop. */
function huff(k: Kit, out: AudioNode, t: number) {
  const n = Math.random() < 0.5 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const at = t + i * rnd(0.45, 0.7);
    burst(k, out, at, 380, 0.7, 0.4, 0.3, 'lowpass', 'noise', 0.03);
    burst(k, out, at + 0.02, 240, 3, 0.3, 0.12, 'bandpass', 'noise', 0.03);
  }
  if (Math.random() < 0.3) burst(k, out, t + n * 0.6, 1800, 4, 0.03, 0.12, 'bandpass', 'white', 0.001);
}

/** A dry branch snapping under something heavy: a crack with a short wooden ring, then a smaller one. */
function snap(k: Kit, out: AudioNode, t: number) {
  burst(k, out, t, 2600, 1.2, 0.04, 0.3, 'bandpass', 'white', 0.001);
  note(k, out, t, rnd(1500, 2100), 1200, 0.07, 0.06, 'triangle', 0.001);
  if (Math.random() < 0.6) burst(k, out, t + rnd(0.15, 0.4), 3000, 1.5, 0.03, 0.15, 'bandpass', 'white', 0.001);
}

/** Coyotes or foxes at a kill: a run of high yips breaking into a short wavering wail. */
function yip(k: Kit, out: AudioNode, t: number) {
  const n = 4 + Math.floor(Math.random() * 5);
  let at = t;
  for (let i = 0; i < n; i++) { const f = rnd(600, 800); nasal(k, out, at, f, f * 1.6, 0.09, 0.05, 1300, 1.6, 'sawtooth'); at += rnd(0.1, 0.2); }
  nasal(k, out, at + 0.1, 900, 700, 0.8, 0.04, 1100, 1.4, 'sawtooth');
}

/** Wolves at a kill: lower barks and yelps, then a short howl. */
function wolfyip(k: Kit, out: AudioNode, t: number) {
  const n = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) { const f = rnd(420, 520); nasal(k, out, t + i * rnd(0.25, 0.4), f, f * 1.4, 0.12, 0.06, 900, 1.5, 'sawtooth'); }
  nasal(k, out, t + n * 0.4 + 0.2, 380, 460, 1.4, 0.035, 800, 1.2, 'sawtooth');
}

/** #100: a marten: a quick, scolding chuckle, harsher and lower than a squirrel's rattle. */
function chitter(k: Kit, out: AudioNode, t: number) {
  const n = 6 + Math.floor(Math.random() * 6);
  for (let i = 0; i < n; i++) { const f = rnd(1300, 1700); nasal(k, out, t + i * rnd(0.06, 0.085), f, f * 0.8, 0.05, 0.035, 1800, 2.5, 'sawtooth'); }
  if (Math.random() < 0.5) burst(k, out, t + n * 0.08 + 0.1, 2400, 1.5, 0.12, 0.03);
}
/** #100: a wolverine: a low, rough growl that rises and falls, with a snarl at the end. */
function growl(k: Kit, out: AudioNode, t: number) {
  const dur = rnd(1.1, 1.8);
  const o = k.ctx.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(rnd(70, 85), t); o.frequency.linearRampToValueAtTime(rnd(95, 115), t + dur * 0.6); o.frequency.linearRampToValueAtTime(75, t + dur);
  const f = k.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 3;
  const g = k.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.15); g.gain.setValueAtTime(0.07, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  // The rasp: a fast flutter on the level.
  const lfo = k.ctx.createOscillator(); lfo.frequency.value = rnd(22, 30);
  const depth = k.ctx.createGain(); depth.gain.value = 0.035; lfo.connect(depth).connect(g.gain);
  o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05);
  burst(k, out, t + dur * 0.85, 900, 1.2, 0.25, 0.03, 'bandpass', 'noise');
}
/** #100: a wolf's howl: a long rising, wavering note that falls away, sometimes answered. */
function howl(k: Kit, out: AudioNode, t: number) {
  const one = (at: number, base: number, gain: number) => {
    const dur = rnd(2.4, 3.4);
    const o = k.ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(base * 0.8, at); o.frequency.exponentialRampToValueAtTime(base * 1.25, at + dur * 0.3);
    o.frequency.setValueAtTime(base * 1.25, at + dur * 0.65); o.frequency.exponentialRampToValueAtTime(base * 0.7, at + dur);
    const vib = k.ctx.createOscillator(); vib.frequency.value = 5.5; const vd = k.ctx.createGain(); vd.gain.value = base * 0.02; vib.connect(vd).connect(o.frequency);
    const g = k.ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.4); g.gain.setValueAtTime(gain, at + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0005, at + dur);
    o.connect(g).connect(out); o.start(at); o.stop(at + dur + 0.05); vib.start(at); vib.stop(at + dur + 0.05);
  };
  one(t, rnd(400, 460), 0.05);
  if (Math.random() < 0.6) one(t + rnd(1.2, 2), rnd(480, 540), 0.035);
}

/** #65: a flock bursting out of the trees: a whirr of small wings and a few thin alarm calls. */
function flush(k: Kit, out: AudioNode, t: number) {
  const n = 7 + Math.floor(Math.random() * 5);
  for (let i = 0; i < n; i++) {
    const at = t + rnd(0, 0.45), beats = 3 + Math.floor(Math.random() * 3), hz = rnd(380, 720);
    for (let j = 0; j < beats; j++) burst(k, out, at + j * rnd(0.035, 0.05), hz, 1.4, 0.04, 0.09 * (1 - j / (beats + 1)), 'bandpass', 'white', 0.004);
  }
  const chips = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < chips; i++) { const f = rnd(6800, 7800); note(k, out, t + rnd(0.05, 0.7), f, f * 0.88, 0.05, 0.03); }
}

/** #144: a gust through birch leaves: a soft shh that swells and falls, with a few papery flutters on top. */
function rustle(k: Kit, out: AudioNode, t: number) {
  const dur = rnd(1.2, 2.4), src = k.ctx.createBufferSource(); src.buffer = k.white;
  const f = k.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8;
  f.frequency.setValueAtTime(rnd(2400, 3200), t); f.frequency.linearRampToValueAtTime(rnd(3400, 4600), t + dur * 0.45); f.frequency.linearRampToValueAtTime(rnd(2200, 2800), t + dur);
  const g = k.ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + dur * 0.4); g.gain.linearRampToValueAtTime(0.0005, t + dur);
  src.connect(f).connect(g).connect(out); src.start(t, Math.random() * 1.5, dur + 0.05);
  const n = 4 + Math.floor(Math.random() * 6);
  for (let i = 0; i < n; i++) burst(k, out, t + dur * rnd(0.15, 0.8), rnd(4500, 7000), 2, rnd(0.03, 0.07), rnd(0.012, 0.025));
}

/** #144: bare twigs knocking together in the wind: a thin, dry tick-tick, quieter than leaves. */
function rattle(k: Kit, out: AudioNode, t: number) {
  const n = 5 + Math.floor(Math.random() * 8);
  let at = t;
  for (let i = 0; i < n; i++) {
    at += rnd(0.04, 0.22);
    burst(k, out, at, rnd(1800, 3200), 6, rnd(0.012, 0.025), rnd(0.03, 0.06), 'bandpass', 'white', 0.001);
  }
  burst(k, out, t, rnd(1500, 2200), 0.9, at - t + 0.3, 0.012, 'bandpass', 'white', 0.2);
}

export const AMB_VOICE: Record<Amb, (k: Kit, out: AudioNode, t: number) => void> = {
  song, chickadee, woodpecker, geese, squirrel, raven, jay, grouse, ptarmigan, pop, lap, gull, plop, drip, rustle, rattle,
};

/** #48: a branch breaking somewhere off in the dark: a splintering crunch, then a dull thud. */
function crack(k: Kit, out: AudioNode, t: number) {
  const n = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) burst(k, out, t + i * rnd(0.02, 0.05), rnd(1100, 1700), 1.4, 0.05, 0.22 - i * 0.03, 'bandpass', 'white', 0.001);
  note(k, out, t + n * 0.04 + rnd(0.15, 0.35), 95, 48, 0.3, 0.16, 'sine', 0.004);
}

/** #48: a low murmur with nothing behind it, like voices a long way off, there and then not. */
function murmur(k: Kit, out: AudioNode, t: number) {
  const n = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < n; i++) {
    const at = t + i * rnd(0.6, 1.1);
    burst(k, out, at, rnd(240, 320), 5, rnd(0.9, 1.5), 0.11, 'bandpass', 'noise', 0.35);
    burst(k, out, at + 0.12, rnd(480, 620), 7, rnd(0.6, 1.0), 0.05, 'bandpass', 'noise', 0.3);
  }
}

export const CALL_VOICE: Record<Call, (k: Kit, out: AudioNode, t: number) => void> = {
  owl, eagle, fox, tremolo, otter, hare, grunt, cow, snort,
  huff, snap, yip, wolfyip, flush, chitter, growl, howl, crack, murmur,
  brush: (k, out, t) => brush(k, out, t),
  moose: (k, out, t) => brush(k, out, t, true),
};

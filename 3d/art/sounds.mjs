// Makes src/art/sounds.bin: the recordings the game plays (public domain and CC0; see CREDITS.md), cut and levelled as sounds.json says and packed as small mono MP3s. Needs ffmpeg.
//
//   node art/sounds.mjs <folder to keep the originals in>      (downloads any it doesn't have)
//
// The ones marked "by hand" it can't: BigSoundBank asks that no program fetch its sounds, so a person downloads
// them (CREDITS.md has the page) and puts them in that folder.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const RATE = 32000, PAD = 0.12, SITE = 'https://www.nps.gov/nps-audiovideo/';
const dir = process.argv[2], { from, clips } = JSON.parse(readFileSync(new URL('./sounds.json', import.meta.url)));
mkdirSync(dir, { recursive: true });
const run = (args, input) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], { input, maxBuffer: 1 << 28 });

const heads = [], blobs = [];
for (const c of clips) {
  const file = `${dir}/${from[c.from].split('/').pop()}`;
  if (!existsSync(file) && from[c.from].startsWith('by hand/')) throw new Error(`Download ${file.split('/').pop()} by hand first: see CREDITS.md`);
  if (!existsSync(file)) execFileSync('curl', ['-sSfL', '-o', file, SITE + from[c.from]]);
  // Cut it out, a little early so the filters have settled, and take off the rumble (and hiss) round the sound.
  const early = Math.min(0.3, c.at), take = c.len + (c.loop ?? 0);
  const filters = [`highpass=f=${c.hp}`, `highpass=f=${c.hp}`, c.lp && `lowpass=f=${c.lp}`, c.nr && `afftdn=nr=${c.nr}:tn=1`, `aresample=${RATE}`].filter(Boolean).join(',');
  const raw = run(['-ss', String(c.at - early), '-t', String(take + early + 0.1), '-i', file, '-af', filters, '-ac', '1', '-f', 'f32le', '-']);
  const all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), skip = Math.round(early * RATE);
  let a = all.slice(skip, skip + Math.round(take * RATE));
  if (c.loop) {
    // The end fades into the start, so it goes round without a seam; then a little more of the round at both
    // ends, because an MP3 comes back a moment late.
    const n = Math.round(c.len * RATE), x = a.length - n, pad = Math.round(PAD * RATE), round = a.slice(0, n);
    for (let i = 0; i < x; i++) { const k = (i + 0.5) / x * Math.PI / 2; round[i] = a[i] * Math.sin(k) + a[n + i] * Math.cos(k); }
    a = Float32Array.from({ length: n + pad * 2 }, (_, i) => round[(i - pad + n) % n]);
  } else {
    const up = Math.round((c.in ?? 0.004) * RATE), down = Math.round((c.fade ?? 0.08) * RATE);
    for (let i = 0; i < up; i++) a[i] *= i / up;
    for (let i = 0; i < down; i++) a[a.length - 1 - i] *= i / down;
  }
  // Beds are levelled by how loud they are over all, single sounds by their loudest 50 ms; nothing clips.
  // (`drive` first presses the odd sharp crack down, so the small ones round it can be heard.)
  if (c.drive) { const k = 10 ** (c.drive / 20); for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] * k); }
  const w = c.loop ? a.length : Math.min(a.length, Math.round(0.05 * RATE)); let loud = 0, peak = 0;
  for (let i = 0; i + w <= a.length; i += w) { let s = 0; for (let j = i; j < i + w; j++) s += a[j] * a[j]; loud = Math.max(loud, Math.sqrt(s / w)); }
  for (const v of a) peak = Math.max(peak, Math.abs(v));
  const gain = Math.min((c.loop ? 0.12 : 0.25) / loud, 0.92 / peak);
  for (let i = 0; i < a.length; i++) a[i] *= gain;
  const mp3 = run(['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', `${c.kbps ?? 48}k`, '-map_metadata', '-1', '-id3v2_version', '0', '-f', 'mp3', '-'], Buffer.from(a.buffer));
  heads.push({ name: c.name, bytes: mp3.length, ...(c.loop ? { loop: [PAD / 2, PAD / 2 + c.len] } : {}) });
  blobs.push(mp3);
  console.log(c.name.padEnd(10), (a.length / RATE).toFixed(2).padStart(6), 's', (mp3.length / 1024).toFixed(1).padStart(6), 'KB  gain', (20 * Math.log10(gain)).toFixed(1).padStart(6), 'dB');
}
const head = Buffer.from(JSON.stringify(heads)), n = Buffer.alloc(4); n.writeUInt32LE(head.length);
const out = Buffer.concat([n, head, ...blobs]);
writeFileSync(new URL('../src/art/sounds.bin', import.meta.url), out);
console.log(clips.length, 'clips,', (out.length / 1024).toFixed(0), 'KB');

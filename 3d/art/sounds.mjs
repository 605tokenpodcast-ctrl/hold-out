// Makes src/art/sounds.bin and src/art/foley.bin: the recordings the game plays (public domain, CC0 and CC BY; see
// CREDITS.md), cut and levelled as sounds.json and foley.json say and packed as small mono MP3s. Needs ffmpeg.
//
//   node art/sounds.mjs <folder to keep the originals in>      (downloads any it doesn't have)
//   node art/sounds.mjs <folder> --list <a.json> [--out <a.bin>] [--wav <folder>]      (try one list, and keep each cut to look at)
//
// The ones marked "by hand" it can't: BigSoundBank asks that no program fetch its sounds, so a person downloads
// them (CREDITS.md has the page) and puts them in that folder. "ia:" ones are from the Internet Archive (item, then
// file); the rest are the National Park Service's.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RATE = 32000, PAD = 0.12, SITE = 'https://www.nps.gov/nps-audiovideo/', ARCHIVE = 'https://archive.org/cors/';
const [dir, ...rest] = process.argv.slice(2), flag = (k) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : null);
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
mkdirSync(dir, { recursive: true });
const run = (args, input) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], { input, maxBuffer: 1 << 28 });

/** Where the original of `from` is kept, fetched first if it isn't here. */
function original(from) {
  const ia = from.startsWith('ia:') ? from.slice(3) : null, file = `${dir}/${ia ? ia.replace(/[/?]/g, '_') : from.split('/').pop()}`;
  if (existsSync(file)) return file;
  if (from.startsWith('by hand/')) throw new Error(`Download ${file.split('/').pop()} by hand first: see CREDITS.md`);
  execFileSync('curl', ['-sSfL', '--retry', '3', '-o', `${file}.part`, ia ? ARCHIVE + ia.split('/').map(encodeURIComponent).join('/') : SITE + from]);
  renameSync(`${file}.part`, file);
  return file;
}

function cut(c, from) {
  const file = original(from[c.from]);
  // Cut it out, a little early so the filters have settled, and take off the rumble (and hiss) round the sound.
  const early = Math.min(0.3, c.at), take = c.len + (c.loop ?? 0);
  const filters = [`highpass=f=${c.hp}`, `highpass=f=${c.hp}`, c.lp && `lowpass=f=${c.lp}`, c.nr && `afftdn=nr=${c.nr}:tn=1`,
    ...(c.eq ?? []).map(([hz, db, q]) => `equalizer=f=${hz}:t=q:w=${q ?? 1}:g=${db}`), `aresample=${RATE}`].filter(Boolean).join(',');
  const raw = run(['-ss', String(c.at - early), '-t', String(take + early + 0.1), '-i', file, '-af', filters, '-ac', '1', '-f', 'f32le', '-']);
  const all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), skip = Math.round(early * RATE);
  let a = all.slice(skip, skip + Math.round(take * RATE));
  if (a.length < Math.round(take * RATE) - 40) throw new Error(`${c.name}: the original ends before ${c.at + take} s`);
  if (c.loop) {
    // The end fades into the start, so it goes round without a seam; then a little more of the round at both
    // ends, because an MP3 comes back a moment late.
    const n = Math.round(c.len * RATE), x = a.length - n, pad = Math.round(PAD * RATE), round = a.slice(0, n);
    for (let i = 0; i < x; i++) { const k = (i + 0.5) / x * Math.PI / 2; round[i] = a[i] * Math.sin(k) + a[n + i] * Math.cos(k); }
    a = Float32Array.from({ length: n + pad * 2 }, (_, i) => round[(i - pad + n) % n]);
  } else {
    if (c.gate) {
      // What lies more than `gate` dB under the sound's own top is pushed down twice as far: the hiss of an old tape round a knock.
      const w = Math.round(0.004 * RATE), env = new Float32Array(a.length); let e = 0, top = 0;
      for (let i = 0; i < a.length; i++) { e = Math.max(Math.abs(a[i]), e * (1 - 1 / (w * 4))); env[i] = e; top = Math.max(top, e); }
      const line = top * 10 ** (-c.gate / 20); let k = 1;
      for (let i = a.length - 1; i >= 0; i--) { const want = env[i] < line ? (env[i] / line) : 1; k += (want - k) / w; a[i] *= Math.min(1, k); }
    }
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
  return { a, gain };
}

function pack(list, out, wav) {
  const { from, clips } = JSON.parse(readFileSync(list)), heads = [], blobs = [];
  if (wav) mkdirSync(wav, { recursive: true });
  for (const c of clips) {
    const { a, gain } = cut(c, from), pcm = ['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-'];
    const mp3 = run([...pcm, ...(c.hz ? ['-ar', String(c.hz)] : []), '-c:a', 'libmp3lame', '-b:a', `${c.kbps ?? 48}k`, '-map_metadata', '-1', '-id3v2_version', '0', '-f', 'mp3', '-'], Buffer.from(a.buffer));
    if (wav) run([...pcm, '-y', `${wav}/${c.name}.wav`], Buffer.from(a.buffer));
    heads.push({ name: c.name, bytes: mp3.length, ...(c.loop ? { loop: [PAD / 2, PAD / 2 + c.len] } : {}) });
    blobs.push(mp3);
    console.log(c.name.padEnd(10), (a.length / RATE).toFixed(2).padStart(6), 's', (mp3.length / 1024).toFixed(1).padStart(6), 'KB  gain', (20 * Math.log10(gain)).toFixed(1).padStart(6), 'dB');
  }
  const head = Buffer.from(JSON.stringify(heads)), n = Buffer.alloc(4); n.writeUInt32LE(head.length);
  const file = Buffer.concat([n, head, ...blobs]);
  if (out) writeFileSync(out, file);
  console.log(clips.length, 'clips,', (file.length / 1024).toFixed(0), 'KB');
}

if (flag('--list')) pack(flag('--list'), flag('--out'), flag('--wav'));
else for (const k of ['sounds', 'foley']) pack(here(`./${k}.json`), here(`../src/art/${k}.bin`), null);

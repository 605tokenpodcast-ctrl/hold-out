// Makes src/art/lods.bin: simpler versions of the scanned things and of the survivor's body, for things further
// off and for slower devices. They use the same corners as the full shapes and only list fewer triangles, so run
// this again whenever scans.bin or figure.bin is remade. Needs the meshoptimizer package.
//
//   node art/lods.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { MeshoptSimplifier: M } = createRequire(process.cwd() + '/')('meshoptimizer');
await M.ready;
const art = (f) => new URL(`../src/art/${f}`, import.meta.url);
/** The head of a packed file and a reader for what follows it. */
const open = (f) => { const b = readFileSync(art(f)), n = b.readUInt32LE(0); let at = 4 + n; return { head: JSON.parse(b.subarray(4, 4 + n).toString()), take: (bytes) => { const s = b.subarray(at, at + bytes); at += bytes; return Uint8Array.from(s).buffer; } }; };
const head = { scans: {}, figure: [] }, blobs = [];
const keep = (ix) => { blobs.push(Buffer.from(Uint16Array.from(ix).buffer)); return ix.length; };

const scans = open('scans.bin'), few = new Map(JSON.parse(readFileSync(new URL('./scans.json', import.meta.url))).things.map((t) => [t.name, t.low])); // (`low`: how many, where a quarter would be too many for so small a thing)
for (const h of scans.head) {
  const c = h.corners, pos = Float32Array.from(new Int16Array(scans.take(c * 6)), (v) => v / 32767 * h.size), uv = Float32Array.from(new Uint16Array(scans.take(c * 4)), (v) => v / 65535);
  scans.take(c * 3 + c % 2);
  const ix = Uint32Array.from(new Uint16Array(scans.take(h.corner3 * 2)));
  const [low] = M.simplifyWithAttributes(ix, pos, 3, uv, 2, [0.4, 0.4], null, (few.get(h.name) ?? Math.round(h.corner3 / 3 * 0.26)) * 3, 1, ['Permissive']);
  head.scans[h.name] = keep(low); console.log(h.name, h.corner3 / 3, '->', low.length / 3);
}

const fig = open('figure.bin'), c = fig.head.corners, runs = fig.head.runs, tris = runs.reduce((a, v) => a + v, 0) * 3;
const pos = Float32Array.from(new Int16Array(fig.take(c * 6)), (v) => v / 16384), index = Uint32Array.from(new Uint16Array(fig.take(tris * 2))), normal = new Int8Array(fig.take(c * 3));
fig.take(c * 8);
const slot = new Uint8Array(fig.take(c)), look = new Float32Array(c * 6);
// Which way it faces is weighed, and what it's made of far more, so a cuff or a strap keeps its edge.
for (let i = 0; i < c; i++) { for (let k = 0; k < 3; k++) look[i * 6 + k] = normal[i * 3 + k] / 127; for (let k = 0; k < 3; k++) look[i * 6 + 3 + k] = (slot[i] * [7, 11, 13][k] % 17) / 17; }
let from = 0;
for (const r of runs) {
  const ix = index.subarray(from, from += r * 3), [low] = M.simplifyWithAttributes(ix, pos, 3, look, 6, [0.15, 0.15, 0.15, 1, 1, 1], null, Math.round(r * 0.32) * 3, 0.02, ['LockBorder']);
  head.figure.push(keep(low)); console.log('figure', r, '->', low.length / 3);
}
let text = Buffer.from(JSON.stringify(head)); text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]);
const n = Buffer.alloc(4); n.writeUInt32LE(text.length);
const all = Buffer.concat([n, text, ...blobs]); writeFileSync(fileURLToPath(art('lods.bin')), all); console.log(all.length >> 10, 'KB');

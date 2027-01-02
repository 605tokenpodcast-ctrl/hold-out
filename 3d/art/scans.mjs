// Makes src/art/scans.bin: scanned things (Poly Haven, CC0; see CREDITS.md) cut down to a few hundred triangles
// each, with their pictures' places kept. `bake.py scans` lays their pictures out in one (src/art/scans.webp).
// The two scraps of bark come from blender/scraps.py, which has to be run first. Needs the meshoptimizer package.
//
// Given names, it makes only those again and leaves the rest as they lie in the file. Run art/lods.mjs after it.
//
//   node art/scans.mjs <folder of originals, as for bake.py> [names]
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const [src, ...only] = process.argv.slice(2), { MeshoptSimplifier: M } = createRequire(process.cwd() + '/')('meshoptimizer');
await M.ready;
const layout = JSON.parse(readFileSync(new URL('./scans.json', import.meta.url)));
const heads = [], blobs = [], file = new URL('../src/art/scans.bin', import.meta.url), was = new Map();
if (only.length) { const b = readFileSync(file), n = b.readUInt32LE(0); let at = 4 + n; for (const h of JSON.parse(b.subarray(4, at).toString())) { const size = h.corners * 13 + h.corners % 2 + h.corner3 * 2; was.set(h.name, [h, b.subarray(at, at += size)]); } }
for (const { name, from, parts, tris, cell, flat, loose, hold = 0.4, above } of layout.things) {
  if (was.has(name) && !only.includes(name)) { const [h, b] = was.get(name); heads.push(h); blobs.push(b); continue; }
  const g = JSON.parse(readFileSync(`${src}/m/${from}/${from}.gltf`)), bin = readFileSync(`${src}/m/${from}/${from}.bin`);
  const get = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType], n = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], at = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0); return new T(bin.buffer.slice(at, at + n * T.BYTES_PER_ELEMENT)); };
  const P = [], N = [], UV = [], I = [];
  g.nodes.forEach((node) => {
    if (node.mesh === undefined || (parts && !parts.includes(node.mesh))) return;
    for (const p of g.meshes[node.mesh].primitives) {
      const base = P.length / 3, pos = get(p.attributes.POSITION), nor = get(p.attributes.NORMAL), uv = get(p.attributes.TEXCOORD_0), [tx, ty, tz] = flat ? [0, 0, 0] : node.translation ?? [0, 0, 0], [x, y, z, w] = node.rotation ?? [0, 0, 0, 1], k = node.scale ?? [1, 1, 1];
      const turn = (a, b, c) => { const ix = w * a + y * c - z * b, iy = w * b + z * a - x * c, iz = w * c + x * b - y * a, iw = -x * a - y * b - z * c; return [ix * w - iw * x - iy * z + iz * y, iy * w - iw * y - iz * x + ix * z, iz * w - iw * z - ix * y + iy * x]; };
      for (let i = 0; i < pos.length; i += 3) { const q = turn(pos[i] * k[0], pos[i + 1] * k[1], pos[i + 2] * k[2]); P.push(q[0] + tx, q[1] + ty, q[2] + tz); N.push(...turn(nor[i], nor[i + 1], nor[i + 2])); }
      for (const v of uv) UV.push(v);
      for (const i of get(p.indices)) I.push(base + i);
    }
  });
  // Of a stump scanned with the earth about it, only what stands `above` so many metres of it.
  if (above) { let low = 1e9; for (let i = 1; i < P.length; i += 3) low = Math.min(low, P[i]); const all = I.splice(0); for (let i = 0; i < all.length; i += 3) if ([0, 1, 2].some((k) => P[all[i + k] * 3 + 1] > low + above)) I.push(all[i], all[i + 1], all[i + 2]); }
  // Both the shape and where it falls on its picture are weighed, so the picture doesn't slide (`hold`: how much the second; things whose picture is in many pieces need more, or their bark is smeared from one to the next).
  const V = Float32Array.from(P), ix = Uint32Array.from(I); let [cut] = M.simplifyWithAttributes(ix, V, 3, Float32Array.from(UV), 2, [hold, hold], null, tris * 3, 1, loose ? ['Permissive'] : []);
  const used = new Map(), order = [], out = [];
  for (const i of cut) { if (!used.has(i)) { used.set(i, order.length); order.push(i); } out.push(used.get(i)); }
  // On its middle over the ground, resting on it; and its own size, in metres.
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of order) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], V[i * 3 + c]); hi[c] = Math.max(hi[c], V[i * 3 + c]); }
  const mid = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2], size = Math.max(...hi.map((h, c) => h - lo[c])), [cx, cy, cw, ch] = cell, [W, H] = layout.size, in01 = (v) => Math.min(1, Math.max(0, v - Math.floor(v + 1e-6)));
  blobs.push(Buffer.from(Int16Array.from(order.flatMap((i) => [0, 1, 2].map((c) => Math.round((V[i * 3 + c] - mid[c]) / size * 32767)))).buffer), Buffer.from(Uint16Array.from(order.flatMap((i) => [(cx + 2 + in01(UV[i * 2]) * (cw - 4)) / W, (cy + 2 + in01(UV[i * 2 + 1]) * (ch - 4)) / H].map((v) => Math.round(v * 65535)))).buffer), Buffer.from(Int8Array.from(order.flatMap((i) => [0, 1, 2].map((c) => Math.round(N[i * 3 + c] * 127)))).buffer), Buffer.alloc(order.length % 2), Buffer.from(Uint16Array.from(out).buffer));
  heads.push({ name, corners: order.length, corner3: out.length, size: +size.toFixed(4) });
  console.log(name, I.length / 3, '->', out.length / 3, 'triangles,', order.length, 'corners', hi.map((h, c) => (h - lo[c]).toFixed(2)).join(' x '));
}
let head = Buffer.from(JSON.stringify(heads)); head = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)]);
const n = Buffer.alloc(4); n.writeUInt32LE(head.length); const all = Buffer.concat([n, head, ...blobs]);
writeFileSync(fileURLToPath(file), all); console.log(all.length >> 10, 'KB');

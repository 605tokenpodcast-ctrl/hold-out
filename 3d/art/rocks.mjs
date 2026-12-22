// Makes src/art/rocks.ts: real scanned rocks (Poly Haven, CC0; see CREDITS.md) cut down to a few hundred
// triangles each. Needs the meshoptimizer package.
//
//   node art/rocks.mjs <folder of originals, as for bake.py>
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const src = process.argv[2], { MeshoptSimplifier: M } = createRequire(process.cwd() + '/')('meshoptimizer');
await M.ready;
/** Which scans, and triangles kept: four boulders for the woods and the camp, then more for the camp alone. */
const PICK = [['rock_moss_set_02', 1, 260], ['rock_moss_set_02', 3, 220], ['rock_moss_set_02', 5, 200], ['rock_moss_set_01', 2, 160], ['namaqualand_stones_01', 1, 150], ['namaqualand_stones_01', 2, 150], ['namaqualand_stones_01', 3, 130], ['stone_01', 0, 150]];
const out = [];
for (const [name, k, tris] of PICK) {
  const g = JSON.parse(readFileSync(`${src}/m/${name}/${name}.gltf`)), bin = readFileSync(`${src}/m/${name}/${name}.bin`);
  const get = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType], n = a.count * { SCALAR: 1, VEC3: 3 }[a.type], at = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0); return new T(bin.buffer.slice(at, at + n * T.BYTES_PER_ELEMENT)); };
  const p = g.meshes[k].primitives[0], pos = get(p.attributes.POSITION), ix = get(p.indices);
  // Joined by place: the scans are split where their pictures were.
  const seen = new Map(), v = [], fine = pos.some((x) => Math.abs(x) > 0.5) ? 2000 : 20000, map = [];
  for (let i = 0; i < pos.length / 3; i++) { const q = [...pos.subarray(i * 3, i * 3 + 3)], key = q.map((x) => Math.round(x * fine)).join(); if (!seen.has(key)) { seen.set(key, v.length / 3); v.push(...q); } map.push(seen.get(key)); }
  const V = Float32Array.from(v), [cut] = M.simplify(Uint32Array.from(ix, (i) => map[i]), V, 3, tris * 3, 1);
  // Middle on the origin over the ground plane, widest side 1 across, and only the corners still used.
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], used = new Map(), P = [], I = [];
  for (const i of cut) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], V[i * 3 + c]); hi[c] = Math.max(hi[c], V[i * 3 + c]); }
  const s = 1 / Math.max(hi[0] - lo[0], hi[2] - lo[2]);
  for (const i of cut) { if (!used.has(i)) { used.set(i, used.size); for (let c = 0; c < 3; c++) P.push(Math.round((V[i * 3 + c] - (lo[c] + hi[c]) / 2) * s * 1000)); } I.push(used.get(i)); }
  out.push({ p: P, i: I });
  console.log(name, k, ix.length / 3, '->', I.length / 3, 'triangles, height', ((hi[1] - lo[1]) * s).toFixed(2));
}
writeFileSync(fileURLToPath(new URL('../src/art/rocks.ts', import.meta.url)), `/** Scanned rocks, made by art/rocks.mjs: corners (thousandths, 1000 across, middle at 0) and triangles. */\nexport const ROCKS: { p: number[]; i: number[] }[] = ${JSON.stringify(out).replace(/"(p|i)"/g, '$1')};\n`);

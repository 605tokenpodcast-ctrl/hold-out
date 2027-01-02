// Fewer triangles where a surface is near flat: node simpler.mjs in.glb out.glb name:share:error ...   (error in metres; places, directions and colours all count)
import { readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module';
const { MeshoptSimplifier: M } = createRequire(new URL('../../../', import.meta.url))('meshoptimizer'); await M.ready;
const [from, to, ...plan] = process.argv.slice(2), want = Object.fromEntries(plan.map((p) => { const [n, k, e] = p.split(':'); return [n, [+k, +e]]; }));
const b = readFileSync(from), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n)), bin = Buffer.from(b.subarray(28 + n));
const get = (i, T, k) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], o = bin.byteOffset + v.byteOffset; return new T(bin.buffer.slice(o, o + a.count * k * 4)); };
for (const m of g.meshes) {
  const [share, err] = want[m.name] ?? want['*'] ?? [0, 0]; if (!err) continue; const p = m.primitives[0], A = p.attributes, pos = get(A.POSITION, Float32Array, 3), nor = get(A.NORMAL, Float32Array, 3), col = get(A.COLOR_0, Float32Array, 3), uv = get(A.TEXCOORD_0, Float32Array, 2), ix = get(p.indices, Uint32Array, 1), c = pos.length / 3, at = new Float32Array(c * 8);
  for (let i = 0; i < c; i++) { for (let k = 0; k < 3; k++) { at[i * 8 + k] = nor[i * 3 + k]; at[i * 8 + 3 + k] = Math.sqrt(col[i * 3 + k]); } at[i * 8 + 6] = uv[i * 2]; at[i * 8 + 7] = uv[i * 2 + 1]; }
  const [out, was] = M.simplifyWithAttributes(ix, pos, 3, at, 8, [0.06, 0.06, 0.06, 0.6, 0.6, 0.6, 0.02, 0.02], null, Math.round(ix.length / 3 * share) * 3, err, ['ErrorAbsolute', 'Prune']);
  const v = g.bufferViews[g.accessors[p.indices].bufferView]; Buffer.from(out.buffer, out.byteOffset, out.byteLength).copy(bin, v.byteOffset); g.accessors[p.indices].count = out.length; console.log(m.name, ix.length / 3, out.length / 3, was);
}
let j = Buffer.from(JSON.stringify(g)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]); const h = Buffer.alloc(20), t = Buffer.alloc(8); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + j.length + bin.length, 8); h.writeUInt32LE(j.length, 12); h.writeUInt32LE(0x4e4f534a, 16); t.writeUInt32LE(bin.length, 0); t.writeUInt32LE(0x004e4942, 4); writeFileSync(to, Buffer.concat([h, j, t, bin]));

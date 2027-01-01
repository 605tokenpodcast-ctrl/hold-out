// What each part of the world's shaders costs Direct3D's compiler: a few of them, with one part taken out at a time, one after another.
import { chromium } from 'playwright-core'; import { readFileSync } from 'node:fs'; import http from 'node:http';
const win = process.platform === 'win32', src = JSON.parse(readFileSync('src.json', 'utf8')), s = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<canvas></canvas>'); }); await new Promise((ok) => s.listen(8098, '127.0.0.1', ok));
const b = await chromium.launch({ ...(win ? { channel: 'chrome' } : { executablePath: '/opt/pw-browsers/chromium' }), args: win ? ['--use-angle=d3d11-warp', '--ignore-gpu-blocklist', '--enable-gpu'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); await p.goto('http://127.0.0.1:8098/');
/** The function's body, or the block after a mark, made into `to`. */
const body = (t, from, to) => { const i = t.indexOf(from); if (i < 0) return t; let j = t.indexOf('{', i + from.length - 1) + 1, n = 1, k = j; for (; n; k++) n += (t[k] === '{') - (t[k] === '}'); return `${t.slice(0, j)} ${to} ${t.slice(k - 1)}`; };
const V = {
  base: (t) => t, mist: (t) => body(t, 'if (run > 0.0) {', ''), mistDear: (t) => body(t, 'if (uSheen > 0.5) {\n            // A flat', ''), occluded: (t) => body(t, 'void occluded(vec3 at) {', ''), aired: (t) => body(t, 'vec3 aired(vec3 c, vec3 at, vec3 eye) {', 'return c;'),
  sunny: (t) => body(t, 'float sunnyHere(highp sampler2DShadow map, vec4 c, float bias, float wide) {', 'return 1.0;'), tone: (t) => body(t, 'vec3 AgXToneMapping( vec3 color ) {', 'return color;'), cut: (t) => body(t, 'if (uCut > 0.5) {', ''), snow: (t) => body(t, 'if (uSnow > 0.25 || uRime > 0.0) {', ''), inShade: (t) => body(t, 'float shadeHere(', 'return 1.0;'),
};
V.all = (t) => Object.entries(V).filter(([k]) => !['base', 'all'].includes(k)).reduce((q, [, f]) => f(q), t);
if (process.env.MORE) for (const k of Object.keys(V)) if (!['base', 'all'].includes(k)) delete V[k];
Object.assign(V, process.env.MORE ? (await import('./more.mjs')).default(body) : {});
if (process.env.DRY) for (const [k, f] of Object.entries(V)) { globalThis.__missed = 0; for (const [, fs] of src) f(fs); if (globalThis.__missed) console.log('missed', k, globalThis.__missed); }
for (const [name, f] of [['warmup', V.base], ...Object.entries(V), ['base2', V.base]]) { const row = []; for (const [vs, fs] of src) { const r = await p.evaluate(([vs, fs]) => { const g = (window.g ??= document.querySelector('canvas').getContext('webgl2')), mk = (t, x) => { const q = g.createShader(t); g.shaderSource(q, x); g.compileShader(q); return q; }, t = performance.now(), pr = g.createProgram(), a = mk(g.VERTEX_SHADER, vs), c = mk(g.FRAGMENT_SHADER, fs); g.attachShader(pr, a); g.attachShader(pr, c); g.linkProgram(pr); const ok = g.getProgramParameter(pr, g.LINK_STATUS), ms = Math.round(performance.now() - t); return ok ? ms : 'BAD ' + (g.getShaderInfoLog(c) || g.getProgramInfoLog(pr)).slice(0, 200); }, [`${vs}\n// ${name}`, `${f(fs)}\n// ${name}`]); row.push(r); } console.log(name.padEnd(10), row.join('\t')); }
await b.close(); s.close();

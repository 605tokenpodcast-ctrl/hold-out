// How long a run keeps you waiting, and that nothing halts it after that, on a browser that makes shaders on the side: nearly every Windows PC, Mac and iPhone, but not
// the one these checks run in. So the page is told that it does, and each shader is held back for a while, a few at a time, as a graphics card's maker would have it.
//
//   npm run build && npm run e2e:start
//
// A shader that's used while it's still held back is one that would stop the picture: it's told here with what was drawn.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url), here = fileURLToPath(new URL('../', import.meta.url)), PORT = 4195, T0 = Date.now();
let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
let failed = 0; const say = (ok, msg, more) => { if (!ok) failed++; console.log(`  ${((Date.now() - T0) / 1000).toFixed(0).padStart(3)}s  ${ok ? '✓' : '✗'} ${msg}${ok || more === undefined ? '' : `: ${JSON.stringify(more)}`}`); };
const server = spawn(process.execPath, [here + '../node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort', '--bypass-lock'], { cwd: here, stdio: 'ignore' });
for (let i = 0; ; i++) { if (await new Promise((r) => { const s = net.connect(PORT, '127.0.0.1'); s.once('connect', () => { s.end(); r(true); }); s.once('error', () => r(false)); })) break; if (i > 100) throw new Error('the preview server never came up'); await new Promise((r) => setTimeout(r, 150)); }
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

/** In the page: makes shaders on the side, `each` ms apiece and four at once, and notes what's wanted too soon. */
const aside = ([each, card]) => {
  if (!card) localStorage.setItem('holdout3d.pace5', '6'); // drawn by the processor, it's slow enough as it is
  const G = WebGL2RenderingContext.prototype, { linkProgram, getProgramParameter, getProgramInfoLog, getExtension, getSupportedExtensions } = G, due = new WeakMap(), ends = [0, 0, 0, 0], known = new WeakSet(), T = window.T = { made: 0, first: 0, soon: [], cards: new Set(), draws: () => '' };
  G.getExtension = function (n) { return n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 0x91b1 } : getExtension.call(this, n); };
  G.getSupportedExtensions = function () { return [...getSupportedExtensions.call(this) ?? [], 'KHR_parallel_shader_compile']; };
  if (card) { const { getParameter } = G; G.getParameter = function (k) { return k === 0x9246 ? card : getParameter.call(this, k); }; }
  G.linkProgram = function (p) { const t = performance.now(), i = ends.indexOf(Math.min(...ends)); ends[i] = Math.max(t, ends[i]) + each; due.set(p, ends[i]); T.made++; T.cards.add(this); linkProgram.call(this, p); };
  G.getProgramParameter = function (p, k) { return k === 0x91b1 ? performance.now() >= due.get(p) : getProgramParameter.call(this, p, k); };
  // three.js asks for this the first time it draws with a shader, and would wait for it there.
  G.getProgramInfoLog = function (p) { const left = due.get(p) - performance.now(); if (left > 0 && T.first && !known.has(p)) T.soon.push(`${T.draws()} (${Math.round(left)} ms early, ${Math.round(performance.now() - T.first)} ms in)`); known.add(p); return getProgramInfoLog.call(this, p); };
};
/** Starts a run and waits for its first picture: how many shaders were made for it, and whether the page said that it was waiting. */
async function start(p) {
  const press = async (q) => { await p.waitForSelector(q, { state: 'attached' }); await p.evaluate((x) => document.querySelector(x).click(), q); };
  await press('#new'); await p.waitForTimeout(100); if (!await p.$('#kpreset')) await press('#new'); await press('#kpreset');
  return p.evaluate(async () => {
    const had = T.made; T.first = 0; document.querySelector('#go').click(); let told = false; const at = performance.now(), bar = [];
    const look = () => { const b = document.querySelector('.fetching'); bar.push(b ? +b.getAttribute('aria-valuenow') : -1); }; look();
    while (!holdout.phaser) { await new Promise((r) => { setTimeout(r, 1); }); look(); }
    const r = holdout.phaser.renderer, draw = r.renderBufferDirect, step = holdout.phaser.step;
    r.renderBufferDirect = function (c, s, g, m, o, ...a) { T.draws = () => `${m.type} ${m.customProgramCacheKey?.().slice(0, 30)} on ${o.type} ${o.name}`; return draw.call(this, c, s, g, m, o, ...a); };
    // (what's on the canvas can only be read in the same breath as it's drawn)
    const gl = r.getContext(), blank = () => { const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px); return px.every((v, i) => i % 4 === 3 || v < 3); };
    let bare; holdout.phaser.step = function (...a) { step.apply(this, a); if (!T.first) { T.first = performance.now(); T.then = T.made; } if (bare === undefined && !document.querySelector('.fetching.under')) bare = blank(); };
    while (!T.first) { told ||= !!document.querySelector('.fetching.under'); look(); if (performance.now() - at > 90000) return null; await new Promise((q) => { setTimeout(q, 20); }); }
    while (bare === undefined && performance.now() - T.first < 60000) await new Promise((q) => { setTimeout(q, 20); });
    return { new: T.then - had, all: T.then, told, bare, gone: bar.filter((v) => v < 0).length, back: bar.findIndex((v, i) => i && v < bar[i - 1]), ends: bar.at(-1) };
  });
}
const settled = (p, ms = 150000) => p.evaluate(async (ms) => { const end = performance.now() + ms; const still = () => holdout.scene.rest && !holdout.scene.settled; while (still() && performance.now() < end) await new Promise((r) => { setTimeout(r, 100); }); return !still(); }, ms);
const open = async (each, card = '') => {
  const p = await (await browser.newContext({ viewport: { width: 64, height: 42 } })).newPage(), errors = []; p.setDefaultTimeout(160000);
  p.on('pageerror', (e) => errors.push(String(e.stack).slice(0, 400))); p.on('console', (m) => { if (m.type() === 'error' || /THREE|could not|WebGL.*(error|INVALID)/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await p.addInitScript(aside, [each, card]); await p.goto(`http://127.0.0.1:${PORT}/?local=1`); await p.waitForFunction(() => window.holdout && document.querySelector('#new')); return { p, errors };
};

console.log('a start at once');
{
  const { p, errors } = await open(120), run = await start(p), before = run?.all;
  say(run && run.told && run.bare === false, 'the page says that it waits for its shaders, till there is a picture behind it', run);
  say(run && !run.gone && run.back < 0 && run.ends > 90, 'a bar is there from the press of the button on, and only ever goes forward', run);
  say(await settled(p), 'the rest of them are made as the game goes on');
  const then = await p.evaluate(() => ({ made: T.made, soon: T.soon })); say(before < then.made * 0.75, 'the first picture waits for no more than it needs', { before, all: then.made });
  say(!then.soon.length, 'and nothing halts for one that isn\'t ready', then.soon.slice(0, 6)); say(!errors.length, 'no page errors', errors.slice(0, 3)); await p.context().close();
}
console.log('a start on a strong card that has never been timed');
{
  const { p, errors } = await open(20, 'NVIDIA GeForce RTX 2060'), run = await start(p); say(run && run.bare === false, 'there is a picture behind what it says too', run); say(!errors.length, 'no page errors', errors.slice(0, 3)); await p.context().close();
}
console.log('a start after a while on the title screen, and another');
{
  const { p, errors } = await open(5); const at = Date.now();
  // (Till it's through with all of it, and has put its canvas away: as small as it goes. Then till the processor, which draws here, is through with what it was handed.)
  await p.waitForFunction(() => { const [gl] = T.cards; return gl?.canvas.width === 1; }, null, { polling: 500, timeout: 400000 }); await p.evaluate(() => { const [gl] = T.cards; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); });
  const was = await p.evaluate(() => T.made); console.log(`        (${Math.round((Date.now() - at) / 1000)} s behind the title screen)`);
  say(was > 100, 'they\'re made behind the title screen', was); const a = await start(p); say(a && a.new <= 6, 'so the run has next to none to wait for', a);
  await settled(p); await p.evaluate(() => { const was = window.was = holdout.scene; was.taps = 0; was.tapAt = () => { was.taps++; }; clearInterval(holdout.hudTimer); holdout.phaser.destroy(true); holdout.phaser = null; holdout.scene = null; holdout.showTitle(); });
  const b = await start(p); say(b && b.new <= 3, 'nor has the one after it', b); say(await p.evaluate(() => T.cards.size) === 1, 'all on one canvas');
  // (The canvas is the one that the run before it was played on: that one mustn't hear of it any more.)
  const taps = await p.evaluate(() => {
    const now = holdout.scene, cv = now.renderer.domElement, by = { pointerId: 7, pointerType: 'mouse', button: 0, clientX: 40, clientY: 20, bubbles: true, cancelable: true }; let n = 0; now.tapAt = () => { n++; }; cv.setPointerCapture = () => {};
    const zoom = was.cam.dist; holdout.closePanel(); for (const k of ['pointerdown', 'pointerup']) cv.dispatchEvent(new PointerEvent(k, by)); cv.dispatchEvent(new WheelEvent('wheel', { deltaY: 90, cancelable: true })); delete now.tapAt;
    return { now: n, before: was.taps, turned: was.cam.dist !== zoom };
  });
  say(taps.now === 1 && taps.before === 0 && !taps.turned, 'a tap is for the run you are in, and not for the one before it', taps); say(!errors.length, 'no page errors', errors.slice(0, 3)); await p.context().close();
}
await browser.close(); server.kill(); console.log(failed ? `${failed} failed` : 'all well'); process.exit(failed ? 1 : 0);

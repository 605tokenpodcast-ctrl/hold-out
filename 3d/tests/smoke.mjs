// Plays the first minutes of the built 3D game in headless Chromium, as a laptop and as a phone.
//
//   npm run build && npm run e2e            (needs the playwright package, or playwright-core and CHROME_PATH)
//
// It starts a practice run (?local=1, so no network), then walks, looks round, taps a tree to fell it,
// goes in and out of a cabin, reloads into the saved run, and ends the run to see the pickup and the end card.
// Any page error fails it. Screenshots go to test-results/. `node tests/smoke.mjs phone` runs one of the two.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
const here = fileURLToPath(new URL('../', import.meta.url)), OUT = here + 'test-results/', only = process.argv[2];
mkdirSync(OUT, { recursive: true });
const PORT = only === 'phone' ? 4194 : 4193, URL3 = process.env.E2E_URL ?? `http://127.0.0.1:${PORT}/`;
const VIEWS = [
  { name: 'laptop', viewport: { width: 840, height: 540 } },
  { name: 'phone', viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true },
].filter((v) => !only || v.name === only);

let failed = 0;
const T0 = Date.now();
const say = (ok, msg, more) => { if (!ok) failed++; console.log(`  ${((Date.now() - T0) / 1000).toFixed(0).padStart(3)}s  ${ok ? '✓' : '✗'} ${msg}${ok || more === undefined ? '' : `: ${JSON.stringify(more)}`}`); return ok; };
const until = async (page, fn, arg, ms = 12000) => { const end = Date.now() + ms; for (;;) { const v = await page.evaluate(fn, arg); if (v) return v; if (Date.now() > end) return null; await page.waitForTimeout(80); } };

/** Clicks by script: a software-drawn page is too slow for Playwright's own wait for stillness. */
const press = async (page, sel) => { await page.waitForSelector(sel, { state: 'attached' }); await page.evaluate((q) => document.querySelector(q).click(), sel); };

let server;
if (!process.env.E2E_URL) {
  server = spawn(process.execPath, [here + '../node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort', '--bypass-lock'], { cwd: here, stdio: 'ignore' });
  for (let i = 0; ; i++) {
    const up = await new Promise((r) => { const s = net.connect(PORT, '127.0.0.1'); s.once('connect', () => { s.end(); r(true); }); s.once('error', () => r(false)); });
    if (up) break;
    if (i > 100) throw new Error('the preview server never came up');
    await new Promise((r) => setTimeout(r, 150));
  }
}
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function play(v) {
  console.log(v.name);
  const page = await (await browser.newContext(v)).newPage(), errors = [], touch = !!v.hasTouch;
  page.on('pageerror', (e) => errors.push(String(e.stack).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error' || /THREE|WebGL.*(error|INVALID)/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(URL3 + '?local=1');
  if (v.hasTouch) await page.touchscreen.tap(5, 5);
  say(/3D/.test(await page.textContent('.title h1')), 'the title says 3D');
  await press(page, '#new'); await press(page, '#kpreset'); await press(page, '#go');
  await until(page, () => document.querySelector('#ok'));
  const card = await page.evaluate(() => { document.querySelector('#intro-next').click(); return document.querySelector('#panel').textContent; });
  say(touch ? /Right thumb/.test(card) : /WASD/.test(card), 'the opening cards explain the 3D controls', card);
  while (await page.$('#intro-next')) await press(page, '#intro-next');
  await press(page, '#ok');
  say((await page.textContent('#day')).trim() === 'Day 1', 'the run starts on Day 1');
  say(await until(page, () => window.holdout.scene.rides.group.children.length > 0), 'the floatplane flies off');
  await page.evaluate(() => { const sc = window.holdout.scene; sc.intro = null; sc.rides.stop(); });

  const cdp = touch ? await page.context().newCDPSession(page) : null, W = v.viewport.width, H = v.viewport.height;
  const at = () => page.evaluate(() => { const sc = window.holdout.scene, s = window.holdout.game.s; return { x: s.x, y: s.y, yaw: sc.cam.yaw }; });
  const drag = async (x0, y0, x1, y1, hold) => {
    if (!touch) { await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 5 }); await hold?.(); await page.mouse.up(); return; }
    const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    await send('touchStart', x0, y0); for (let i = 1; i <= 5; i++) await send('touchMove', x0 + (x1 - x0) * i / 5, y0 + (y1 - y0) * i / 5);
    await hold?.(); await send('touchEnd');
  };
  // Look round, then walk away from the water.
  let a = await at();
  await drag(W * 0.6, H * 0.4, W * 0.9, H * 0.4);
  let b = await at();
  say(Math.abs(b.yaw - a.yaw) > 0.3 && Math.hypot(b.x - a.x, b.y - a.y) < 0.05, 'dragging on the right looks round without walking', { a, b });
  await page.evaluate(() => { const sc = window.holdout.scene, g = window.holdout.game; let best = -1; for (let i = 0; i < 16; i++) { const t = i / 16 * 6.283; let n = 0; for (let d = 0.5; d < 5; d += 0.5) { if (!g.canWalk(Math.floor(g.s.x + Math.sin(t) * d), Math.floor(g.s.y - Math.cos(t) * d))) break; n++; } if (n > best) { best = n; sc.cam.yaw = t; } } });
  a = await at();
  // Held till you've got somewhere, not for a set time: drawn in software, one frame can take over a second.
  const walked = () => until(page, (p) => Math.hypot(window.holdout.game.s.x - p.x, window.holdout.game.s.y - p.y) > 0.7, a, 15000);
  if (touch) await drag(W * 0.25, H * 0.5, W * 0.25, H * 0.5 - 70, walked); else { await page.keyboard.down('w'); await walked(); await page.keyboard.up('w'); }
  b = await at();
  const went = Math.hypot(b.x - a.x, b.y - a.y), off = Math.abs(Math.atan2(Math.sin(Math.atan2(b.x - a.x, a.y - b.y) - a.yaw), Math.cos(Math.atan2(b.x - a.x, a.y - b.y) - a.yaw)));
  say(went > 0.6 && off < 0.9, touch ? 'the left thumb walks you the way you look' : 'W walks you the way you look', { went, off });
  await page.screenshot({ path: `${OUT}${v.name}-walk.png` });

  // Tap a tree: walk to it, its menu opens, fell it.
  const tapAt = (p) => (touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
  const findTree = () => page.evaluate(() => {
    const sc = window.holdout.scene, g = window.holdout.game, W = innerWidth, H = innerHeight, keep = sc.cam.yaw;
    for (let turn = 0; turn < 12; turn++) {
      sc.cam.yaw = keep + turn * Math.PI / 6; sc.cam.lookAt = performance.now() + 1e6; sc.draw(0);
      const out = [];
      for (const sp of sc.plants.spots.values()) {
        const o = sp.o, d = Math.hypot(o.x + 0.5 - g.s.x, o.y + 0.5 - g.s.y);
        if (!/spruce|birch/.test(o.type) || g.amountOf(o) <= 0 || d < 2.5 || d > 9) continue;
        const p = sc.camera.position.clone().set(sp.x, sp.y + 1.2, sp.z).project(sc.camera), x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H;
        if (p.z > 1 || x < 20 || x > W - 20 || y < 110 || y > H * 0.62) continue;
        const h = sc.thingAt(x, y); if (h?.kind === 'obj' && h.id === o.id) out.push({ id: o.id, x, y, d });
      }
      out.sort((p, q) => p.d - q.d); if (out[0]) return out[0];
    }
    return null;
  });
  const tree = await findTree();
  if (say(!!tree, 'a tree near by can be picked out')) {
    await tapAt(tree);
    const menu = await until(page, () => { const p = document.querySelector('#panel'); return p && !p.classList.contains('hidden') && /tree/i.test(p.querySelector('h3')?.textContent ?? '') && [...p.querySelectorAll('.mi .l')].map((l) => l.textContent); }, null, 30000);
    if (say(menu?.some((l) => /^Fell/.test(l)), 'tapping it walks you over and opens its menu', menu ?? await page.evaluate(() => ({ goal: window.holdout.scene.goal, log: document.querySelector('#log')?.textContent.slice(-150) })))) {
      await page.evaluate(() => [...document.querySelectorAll('#panel .mi')].find((m) => /^Fell/.test(m.querySelector('.l').textContent)).click());
      await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}${v.name}-fell.png` });
      say(await until(page, (id) => { const g = window.holdout.game; return !window.holdout.scene.isBusy() && g.amountOf(g.world.objects.find((o) => o.id === id)) <= 0; }, tree.id), 'felling it leaves a stump');
    }
    await page.evaluate(() => document.querySelector('#panel .px')?.click());
  }

  // The run so far, for checking outside the browser that its recorded steps replay (tests/rules.check.ts).
  if (process.env.E2E_DUMP) writeFileSync(process.env.E2E_DUMP + v.name + '.json', await page.evaluate(() => JSON.stringify(window.holdout.game.s)));

  // In and out of a cabin.
  await page.evaluate(() => { const g = window.holdout.game; g.s.structures.push({ id: 9901, type: 'cabin', x: g.tx, y: g.ty, progress: 9999, built: true, fuel: 0, lastCheck: 0 }); g.onStructures?.(); });
  await until(page, () => window.holdout.scene.enterable());
  await page.evaluate(() => window.holdout.scene.toggleInside());
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}${v.name}-cabin.png` });
  say(await page.evaluate(() => !!window.holdout.scene.inside && !!window.holdout.scene.room), 'you can go into a cabin');
  await page.evaluate(() => window.holdout.scene.toggleInside());
  say(await until(page, () => !window.holdout.scene.inside), 'and come out again');
  await page.evaluate(() => { const g = window.holdout.game; g.s.structures = g.s.structures.filter((s) => s.id !== 9901); g.onStructures?.(); window.holdout.save(); });

  // The save is this game's own, and opens again.
  const keys = await page.evaluate(() => Object.keys(localStorage));
  say(keys.some((k) => k.startsWith('holdout3d.save')) && !keys.some((k) => k.startsWith('holdout.save')), 'the save has its own slot, apart from the 2D game', keys);
  await page.goto(URL3 + '?local=1'); await press(page, '#continue');
  say(await until(page, () => window.holdout.scene?.camera && document.querySelector('#day')?.textContent === 'Day 1'), 'the run carries on after a reload');

  // Deep winter, then the end of the run.
  await page.evaluate(() => { const g = window.holdout.game; g.s.minute = 41 * 1440 + 12 * 60; g.s.checkinAt = g.s.minute + 9999; g.onDay?.(); });
  await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}${v.name}-winter.png` });
  await page.evaluate(() => { const g = window.holdout.game; g.s.survivor.warmth = 0; g.s.survivor.health = 0; g.s.survivor.bodyTemp = 80; for (let i = 0; i < 600 && !g.s.exit; i++) g.realTick(5, false); });
  const pick = await until(page, () => !!window.holdout.scene?.pick, null, 5000);
  if (say(pick, 'the medics come when your run ends', await page.evaluate(() => window.holdout.game?.s.survivor))) {
    await page.waitForTimeout(6000); await page.screenshot({ path: `${OUT}${v.name}-pickup.png` });
    say(await until(page, () => /day/i.test(document.querySelector('.screen')?.textContent ?? '') && document.querySelector('.screen').textContent.length > 60, null, 25000), 'and the end card shows how you did');
  }
  await page.screenshot({ path: `${OUT}${v.name}-end.png` });
  say(!errors.length, 'no page errors', errors.slice(0, 4));
  await page.context().close();
}
try { for (const v of VIEWS) await play(v); } catch (e) { failed++; console.error(e); } finally { await browser.close(); server?.kill(); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);

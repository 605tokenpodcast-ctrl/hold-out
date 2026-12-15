// Browser smoke test (#49): starts the built game in headless Chrome and plays the first minute.
//
//   npm run build && npm run e2e
//
// It serves dist/ with `vite preview` on port 4173 (or uses E2E_URL if set), then for a laptop
// window and a phone it opens a practice run, picks the recommended kit, flies in and checks that
// the game really draws: no page or console errors, the HUD says Day 1, the canvas has a size, the
// ground worker painted chunks, the screen isn't blank, the Build menu opens and a cabin can be
// entered and left. Screenshots go to test-results/e2e/.
//
// It is kept out of vitest so `npm test` stays fast and needs no browser. Chrome comes from
// CHROME_PATH (default /usr/bin/google-chrome, which GitHub's ubuntu-latest has). Practice runs
// use the ?local=1 backend, so no network or Supabase keys are needed. E2E_SLOW=100 throttles the
// CPU for the timing checks, to try them at CI's speed.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');

const OUT = 'test-results/e2e';
const PORT = 4173;
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
// Chrome's own performance note when the light map reads pixels back; not an error of ours.
const IGNORE = [/GPU stall due to ReadPixels/i];
// Hides everything but the game canvas for the blank-screen checks.
const HUD_OFF = '* { visibility: hidden !important; } #game-host, #game-host * { visibility: visible !important; }';

const VIEWPORTS = [
  { name: 'laptop', viewport: { width: 1280, height: 800 } },
  { name: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
];

mkdirSync(OUT, { recursive: true });
const failures = [];
const fail = (where, msg) => { failures.push(`${where}: ${msg}`); console.error(`  ✗ ${msg}`); };
const pass = (msg) => console.log(`  ✓ ${msg}`);

function waitForPort(port, ms) {
  const end = Date.now() + ms;
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      const s = net.connect(port, '127.0.0.1');
      s.once('connect', () => { s.end(); resolve(); });
      s.once('error', () => { s.destroy(); if (Date.now() > end) reject(new Error(`nothing listening on ${port}`)); else setTimeout(tryOnce, 250); });
    };
    tryOnce();
  });
}

/** Polls fn in the page until it returns something truthy, or gives up after ms. */
async function until(page, fn, arg, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await page.evaluate(fn, arg).catch(() => null);
    if (v) return v;
    if (Date.now() > end) return v;
    await page.waitForTimeout(200);
  }
}

let server = null;
let base = process.env.E2E_URL;
if (!base) {
  if (!existsSync('dist/index.html')) { console.error('No dist/ build: run `npm run build` (or `npx vite build`) first.'); process.exit(2); }
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], { stdio: 'ignore' });
  await waitForPort(PORT, 30000);
  base = `http://127.0.0.1:${PORT}/`;
}

const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

try {
  for (const vp of VIEWPORTS) {
    const where = vp.name;
    console.log(`${where} (${vp.viewport.width}x${vp.viewport.height})`);
    const { name: _n, ...opts } = vp;
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !IGNORE.some((r) => r.test(m.text()))) errors.push(`console: ${m.text()}`); });
    page.on('requestfailed', (r) => { if (r.url().startsWith(base)) errors.push(`request failed: ${r.url()} (${r.failure()?.errorText})`); });

    // Laptop: real key presses. Phone: the same entry point the touch buttons call.
    const key = (k) => vp.hasTouch ? page.evaluate((x) => window.holdout.press(x), k) : page.keyboard.press(k === 'escape' ? 'Escape' : k);

    try {
      await page.goto(new URL('?local=1', base).href);
      await page.click('#new');
      await page.click('#kpreset');
      await page.click('#go');

      const day = await until(page, () => { const t = document.querySelector('#day')?.textContent?.trim(); return t && t.length ? t : null; }, null);
      if (day === 'Day 1') pass('HUD shows Day 1'); else fail(where, `#day reads ${JSON.stringify(day)}, wanted "Day 1"`);

      const helpOpen = await until(page, () => { const p = document.querySelector('#panel'); return !!p && !p.classList.contains('hidden') && !!p.querySelector('#ok'); }, null, 8000);
      if (helpOpen) pass('help panel opens on the first run'); else fail(where, 'help panel (#panel with "Let\'s go") did not open');
      if (helpOpen) await page.click('#ok');

      // #84: no bars, clock or temperatures on the HUD during a run; log rows carry only the day.
      const hud = await page.evaluate(() => ({
        text: [...document.querySelectorAll('.hud > :not(#panel)')].map((e) => e.innerText ?? '').join(' '),
        bars: !!document.querySelector('#vitals'), stamps: [...document.querySelectorAll('#log .t')].map((e) => e.textContent),
      }));
      if (!hud.bars && !/°|\d{1,2}:\d{2}\s?(AM|PM)/i.test(hud.text) && hud.stamps.every((t) => /^D\d+$/.test(t))) pass('HUD shows no bars, clock or °F');
      else fail(where, `HUD shows numbers: ${JSON.stringify(hud).slice(0, 300)}`);

      const size = await page.evaluate(() => { const c = document.querySelector('#game-host canvas'); return c ? { w: c.clientWidth, h: c.clientHeight, bw: c.width, bh: c.height } : null; });
      if (size && size.w > 0 && size.h > 0 && size.bw > 0 && size.bh > 0) pass(`canvas ${size.w}x${size.h} css, ${size.bw}x${size.bh} px`);
      else fail(where, `game canvas missing or empty: ${JSON.stringify(size)}`);

      // The ground is painted by module workers. If they fail to load the game quietly paints on
      // the main thread instead (slow on phones), so check the chunks really came from a worker.
      const chunks = await until(page, () => { const g = window.holdout?.scene?.ground; const s = g?.stats?.(); return s && s.current >= 1 ? s : null; }, null, 20000);
      if (!chunks) fail(where, 'the ground never painted a chunk');
      else if (!chunks.workers || !chunks.fromWorker) fail(where, `ground painted on the main thread: the worker didn't load (${JSON.stringify(chunks)})`);
      else pass(`${chunks.workers} ground worker(s) painted ${chunks.fromWorker} chunks`);

      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${OUT}/${where}-world.png` });
      // The same frame with the HUD hidden: a real scene is hundreds of KB, a blank canvas a few.
      const shot = await page.screenshot({ path: `${OUT}/${where}-canvas.png`, style: HUD_OFF });
      if (shot.length > 50_000) pass(`scene drawn (${Math.round(shot.length / 1024)} KB without the HUD)`); else fail(where, `canvas looks blank: ${shot.length} bytes without the HUD`);

      await key('b');
      const build = await until(page, () => { const p = document.querySelector('#panel'); return !!p && !p.classList.contains('hidden') && /Campfire/.test(p.textContent ?? '') ? p.textContent : null; }, null, 5000);
      if (build) pass('Build menu lists Campfire'); else fail(where, 'Build menu did not list Campfire');
      // #47: you read a camp spot yourself; the menu never grades it.
      if (build && /Study this spot/.test(build) && !/sheltered|open to the wind|damp ground|wet ground|snag/i.test(build)) pass('Build menu offers "Study this spot" and no site rating');
      else if (build) fail(where, 'Build menu grades the site or lacks "Study this spot"');
      await key('escape');

      // Put a finished cabin next to the player and step inside (looks only, nothing is recorded).
      await page.evaluate(() => {
        const ui = window.holdout, g = ui.game;
        g.s.structures.push({ id: 9901, type: 'cabin', x: Math.floor(g.s.x), y: Math.floor(g.s.y) - 1, progress: 9999, built: true, fuel: 0, lastCheck: 0 });
        ui.scene.drawStructures();
      });
      await key('g');
      const inside = await until(page, () => !!window.holdout.scene.inside && window.holdout.scene.scene.isActive('Interior'), null, 5000);
      if (inside) pass('went inside the cabin'); else fail(where, 'could not go inside the cabin');
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${OUT}/${where}-cabin.png` });
      const room = await page.screenshot({ style: HUD_OFF });
      if (room.length > 20_000) pass(`cabin drawn (${Math.round(room.length / 1024)} KB without the HUD)`); else fail(where, `cabin looks blank: ${room.length} bytes without the HUD`);
      await key('g');
      const out = await until(page, () => !window.holdout.scene.inside && window.holdout.scene.cameras.main.visible, null, 5000);
      if (out) pass('came back out'); else fail(where, 'could not leave the cabin');

      // Tap to act: tap the cabin for its own menu, and yourself for everything you can do here.
      await key('escape');
      await page.waitForTimeout(1200); // let the camera settle after stepping out
      const clientOf = (wx, wy) => page.evaluate(([wx, wy]) => {
        const sc = window.holdout.scene, cam = sc.cameras.main, cv = sc.game.canvas, r = cv.getBoundingClientRect(), v = cam.worldView;
        return { x: r.left + (wx - v.x) * cam.zoomX * (r.width / cv.width), y: r.top + (wy - v.y) * cam.zoomY * (r.height / cv.height) };
      }, [wx, wy]);
      const tapAt = async (p) => (vp.hasTouch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
      const menuTitle = () => until(page, () => { const p = document.querySelector('#panel'); return p && !p.classList.contains('hidden') ? p.querySelector('h3')?.textContent : null; }, null, 4000);
      // (Aim at the roof, well clear of you standing at its door.)
      const cabinAt = await page.evaluate(() => { const sc = window.holdout.scene, img = sc.structById.get(9901), b = img.getBounds(); return { x: b.centerX, y: b.y + b.height * 0.3 }; });
      await tapAt(await clientOf(cabinAt.x, cabinAt.y));
      const cabinMenu = await until(page, () => { const p = document.querySelector('#panel'); return p && !p.classList.contains('hidden') ? { t: p.querySelector('h3')?.textContent, inside: !!p.querySelector('[data-ui="in"]') } : null; }, null, 4000);
      if (cabinMenu && /cabin/i.test(cabinMenu.t ?? '') && cabinMenu.inside) pass(`tapping the cabin opens its menu ("${cabinMenu.t}", with Go inside)`); else fail(where, `tapping the cabin opened ${JSON.stringify(cabinMenu)}`);
      await key('escape');
      await page.waitForTimeout(1200); // let the camera settle after the walk out of the cabin
      const meAt = await page.evaluate(() => { const b = window.holdout.scene.player.getBounds(); return { x: b.centerX, y: b.centerY }; });
      await tapAt(await clientOf(meAt.x, meAt.y));
      const meMenu = await menuTitle();
      if (meMenu === 'What do you do?') pass('tapping yourself opens everything you can do here'); else fail(where, `tapping yourself opened ${JSON.stringify(meMenu)}`);
      await key('escape');

      // E2E_SLOW=100 slows the CPU from here on, to try the timing checks below at CI's speed.
      if (process.env.E2E_SLOW) {
        await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: +process.env.E2E_SLOW });
        const fps = await page.evaluate(() => new Promise((done) => { let n = 0; const t0 = performance.now(); const f = () => (++n < 10 ? requestAnimationFrame(f) : done(n / ((performance.now() - t0) / 1000))); requestAnimationFrame(f); }));
        console.log(`  (CPU slowed ${process.env.E2E_SLOW}x: ${fps.toFixed(1)} frames a second)`);
      }

      // #50: footsteps land as you walk (and not while you stand), and the thin-ice warning creaks once.
      if (!vp.hasTouch) {
        await page.evaluate(() => {
          const snd = window.holdout.sound; window.__steps = []; window.__creaks = 0;
          const step = snd.step.bind(snd); snd.step = (x) => { window.__steps.push(x); step(x); };
          const creak = snd.creak.bind(snd); snd.creak = (level, ...a) => { if (level === 1) window.__creaks++; creak(level, ...a); }; // ice only: a snag may creak in the wind
        });
        // CI's software GL can run at a few frames a second, so walk a while and ask for only 2 steps.
        let steps = 0;
        for (const k of ['d', 'a', 's', 'w']) {
          await page.keyboard.down(k); await page.waitForTimeout(2500); await page.keyboard.up(k);
          steps = await page.evaluate(() => window.__steps.length);
          if (steps >= 4) break;
        }
        await page.waitForTimeout(300);
        const before = await page.evaluate(() => window.__steps.length);
        await page.waitForTimeout(1000);
        const still = (await page.evaluate(() => window.__steps.length)) - before;
        if (steps >= 2 && still === 0) pass(`${steps} footsteps walking, none standing still`); else fail(where, `footsteps: ${steps} walking, ${still} standing still`);
        await page.evaluate(() => window.holdout.game.log('The ice creaks and flexes under your feet. It may not hold you: test it from the bank, or turn back.', 'warn'));
        const creaks = await page.evaluate(() => window.__creaks);
        if (creaks === 1) pass('the thin-ice warning creaks once'); else fail(where, `thin-ice warning made ${creaks} creaks`);
      }

      // A fox sighting puts a fox in the world, and it leaves when the sighting ends. Generous waits:
      // CI's software GL runs a few frames a second, and the animals animate in game frames.
      await page.evaluate(() => { const g = window.holdout.game; g.s.sighting = { kind: 'fox', until: g.s.minute + 600 }; });
      const fox = await until(page, () => window.holdout.scene.critters?.animals?.some((a) => a.kind === 'fox' && a.img.active && a.img.alpha > 0.3) || null, null, 20000);
      const zoo = () => page.evaluate(() => JSON.stringify(window.holdout.scene.critters?.animals?.map((a) => ({ k: a.kind, p: a.phase, a: +a.img.alpha.toFixed(2) })) ?? null));
      if (fox) pass('a spotted fox shows up in the world'); else fail(where, `the spotted fox never showed up: ${await zoo()}`);
      await page.evaluate(() => { window.holdout.game.s.sighting = null; });
      const gone = await until(page, () => window.holdout.scene.critters?.animals?.length === 0, null, 20000);
      if (gone) pass('and trots off when the sighting ends'); else fail(where, `the fox never left: ${await zoo()}`);
      // Install like an app: a manifest with icons, and a service worker that makes a practice run
      // work with the network off.
      if (!vp.hasTouch) {
        const man = await page.evaluate(async () => {
          const href = document.querySelector('link[rel=manifest]')?.getAttribute('href');
          if (!href) return null;
          const m = await (await fetch(href)).json();
          const icons = await Promise.all(m.icons.map(async (i) => (await fetch(new URL(i.src, new URL(href, location.href)))).ok));
          return { display: m.display, icons: icons.length, ok: icons.every(Boolean) };
        });
        if (man && man.ok && man.icons >= 3) pass(`manifest (${man.display}, ${man.icons} icons)`); else fail(where, `manifest: ${JSON.stringify(man)}`);
        const sw = await until(page, () => !!navigator.serviceWorker?.controller || null, null, 20000);
        if (!sw) fail(where, 'no service worker took charge of the page');
        else {
          await page.waitForTimeout(1500); // let the install finish caching
          await ctx.setOffline(true);
          await page.reload();
          await page.waitForSelector('#new', { timeout: 15000 });
          if (await page.$('#continue')) await page.click('#continue');
          else { await page.click('#new'); await page.click('#kpreset'); await page.click('#go'); }
          const day = await until(page, () => /^Day \d+/.test(document.querySelector('#day')?.textContent ?? '') || null, null, 15000);
          const painted = await until(page, () => (window.holdout?.scene?.ground?.stats?.().fromWorker ?? 0) > 0 || null, null, 20000);
          if (day && painted) pass('with the network off, the game reloads and plays from the offline copy'); else fail(where, `offline: day ${day}, ground ${painted}`);
          await ctx.setOffline(false);
        }
      }
    } catch (e) {
      fail(where, `stopped early: ${String(e?.message ?? e).split('\n')[0]}`);
    }
    await page.waitForTimeout(500);
    if (errors.length) for (const e of errors) fail(where, e); else pass('no page or console errors');
    await ctx.close();
  }
} finally {
  await browser.close();
  server?.kill();
}

writeFileSync(`${OUT}/result.txt`, failures.length ? failures.join('\n') + '\n' : 'ok\n');
if (failures.length) { console.error(`\n${failures.length} check(s) failed`); process.exit(1); }
console.log('\nSmoke test passed');

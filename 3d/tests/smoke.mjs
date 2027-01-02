// Plays the first minutes of the built 3D game in headless Chromium, as a laptop and as a phone.
//
//   npm run build && npm run e2e            (needs the playwright package, or playwright-core and CHROME_PATH)
//
// It starts a practice run (?local=1, so no network), then walks, looks round, taps a tree to fell it, hunts a deer by hand,
// goes in and out of a cabin, reloads into the saved run, and ends the run to see the pickup and the end card.
// Any page error fails it. Screenshots go to test-results/. `node tests/smoke.mjs phone` runs one of the two.
// Each of the two plays a new practice map and says which, as "(map loon-cove-15:5)"; E2E_MAP=loon-cove-15:5 plays that one again.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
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

/** What only a run needs, and a new one not in its first minutes (#243). */
const LATER = ['beasts', 'moose', 'deer', 'grouse', 'jay', 'bow', 'medic', 'foley'];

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
  const page = await (await browser.newContext(v)).newPage(), errors = [], touch = !!v.hasTouch; page.setDefaultTimeout(90000); // (a slow runner has taken over half a minute for one picture as a cabin's shaders are made)
  page.on('pageerror', (e) => errors.push(String(e.stack).slice(0, 400)));
  // What's said when the graphics are taken away on purpose, below, is no error.
  page.on('console', (m) => { if (m.type() === 'error' || /THREE|WebGL.*(error|INVALID)/i.test(m.text()) && !/Context (Lost|Restored)|does not belong to this context/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  const bins = new Set(); page.on('response', (r) => { const m = /\/(\w+)-[^/]*\.bin$/.exec(r.url()); if (m && r.ok()) bins.add(m[1]); });
  const asked = new Set(); page.on('request', (r) => { const m = /\/([\w-]+)-[\w-]{8}\.\w+$/.exec(r.url()); if (m) asked.add(m[1]); });
  /** #162: before the first tap wakes the sound, its badge mustn't sit on Act at any size, and must still start it. */
  const badge = async () => {
    const p = await (await browser.newContext({ ...v, viewport: { width: 390, height: 844 } })).newPage(); p.setDefaultTimeout(90000);
    await p.goto(URL3 + '?local=1'); await press(p, '#new'); await press(p, '#kpreset'); await press(p, '#go');
    await until(p, () => window.holdout.scene?.frames > 0 && document.querySelector('#ok'), null, 90000); // (the cards come a moment before the first picture, and here the page stands still while that is made)
    while (await p.$('#intro-next')) await press(p, '#intro-next'); await press(p, '#ok');
    say(await until(p, () => !document.querySelector('#sndbadge').classList.contains('hidden')), 'the sound badge shows while the sound waits');
    const over = [], bar = [];
    for (const [width, height] of [[390, 844], [360, 780], [320, 568], [844, 390]]) {
      await p.setViewportSize({ width, height }); await p.waitForTimeout(150);
      over.push(...await p.evaluate(() => {
        const b = document.querySelector('#sndbadge'), r = b.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        const hit = [...document.querySelectorAll('.hud button, #day, .hud .stat, .hud .cond')].filter((e) => { const q = e.getBoundingClientRect(); return e !== b && q.width && getComputedStyle(e).visibility !== 'hidden' && q.x < r.right && q.right > r.x && q.y < r.bottom && q.bottom > r.y; });
        return [...hit.map((e) => `${innerWidth}: covers ${e.id || e.textContent.trim().slice(0, 20)}`), ...(top === b ? [] : [`${innerWidth}: under ${top?.id || top?.className}`]), ...(r.x < 0 || r.right > innerWidth ? [`${innerWidth}: off the edge`] : [])];
      }));
      // Owner, Jan 1: how far along a job is stood right over what you were doing.
      bar.push(...await p.evaluate(() => {
        window.holdout.showProgress("Fell the dead snag (dry firewood, and it can't fall on your camp)", 45, 60000);
        const box = (q) => document.querySelector(q).getBoundingClientRect(), r = box('#progress'), you = { left: innerWidth * 0.4, right: innerWidth * 0.6, top: innerHeight * 0.3, bottom: innerHeight * 0.7 };
        const on = (q) => q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top, hit = [['you', you], ...['#actbar', '#log', '#sndbadge', '.top-left'].map((q) => [q, box(q)])].filter(([, q]) => on(q)).map(([n]) => `${innerWidth}: over ${n}`);
        window.holdout.hideProgress(); return [...hit, ...(r.width > 0 && r.top >= 0 && r.bottom <= innerHeight ? [] : [`${innerWidth}: not in sight`])];
      }));
    }
    say(over.length === 0, 'it covers nothing you tap, at four phone sizes', over);
    say(bar.length === 0, 'how far along a job is stands clear of you and of all else', bar);
    await p.screenshot({ path: OUT + `${v.name}-badge.png` });
    const at = await p.evaluate(() => { const r = document.querySelector('#sndbadge').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await p.touchscreen.tap(...at);
    say(await until(p, () => document.querySelector('#sndbadge').classList.contains('hidden')), 'tapping it starts the sound and it goes');
    await p.context().close();
  };
  /** #184: a spruce that comes in after the run has started takes the old one's place, near and far. (The wait for it is cut short here.) */
  const slow = async () => {
    const p = await (await browser.newContext(v)).newPage(), wrong = []; let release; const held = new Promise((r) => { release = r; });
    p.on('pageerror', (e) => wrong.push(String(e.stack).slice(0, 400))); p.on('console', (m) => { if (m.type() === 'error') wrong.push(m.text().slice(0, 300)); });
    await p.addInitScript(() => { const wait = window.setTimeout; window.setTimeout = (f, ms, ...a) => wait(f, ms === 12000 ? 3000 : ms, ...a); });
    await p.route(/\/spruce-[^/]*\.bin$/, async (r) => { await held; await r.continue(); });
    await p.goto(URL3 + '?local=1'); await press(p, '#new'); await press(p, '#kpreset'); await press(p, '#go');
    await until(p, () => document.querySelector('#ok, #intro-next') && window.holdout.scene?.frames > 0, null, 90000); while (await p.$('#intro-next')) await press(p, '#intro-next'); await press(p, '#ok');
    const look = () => p.evaluate(() => { // (the cards are there before the first picture is, which the page then stands still for: half a minute here)
      const w = window.holdout.scene, P = w?.plants, k = P?.kinds.get('spruce0'); if (!k || !P.baked) return null;
      const g = window.holdout.game; if (!g.s.blazed?.length) { g.s.blazed = [g.world.objects.find((o) => o.type === 'spruce').id]; P.touch(); }
      const near = [...k.meshes, ...k.low ?? []]; window.trees ??= near;
      return { made: near.some((m) => m.material === P.mats.needles), mixed: window.trees !== near && window.trees.some((m) => near.includes(m)), gone: window.trees.every((m) => !m.parent), beyond: P.beyond[0].geometry === k.far.mesh.geometry && P.beyond[0].material.map === k.far.rt.texture, blaze: P.blazes.children[0]?.uuid };
    });
    let was = null; for (let i = 0; i < 200 && !was?.blaze; i++) { was = await look(); await p.waitForTimeout(100); }
    release(); let now = null; for (let i = 0; i < 200 && !(now?.made && now.blaze && now.blaze !== was?.blaze); i++) { now = await look(); await p.waitForTimeout(100); }
    say(was && !was.made && now?.made && now.gone && !now.mixed && now.beyond && now.blaze && now.blaze !== was.blaze, 'a spruce that loads late takes over in the run, far trees and blazes too (#184)', { was, now });
    say(!wrong.length, 'with no page errors', wrong.slice(0, 3)); await p.context().close();
  };
  /** A first visit on a slow connection: the wait runs out with none of the shapes in, and the run has to draw what's put together in code. */
  const nothing = async () => {
    const p = await (await browser.newContext(v)).newPage(), wrong = []; p.on('pageerror', (e) => wrong.push(String(e.stack).slice(0, 400)));
    await p.route(/\.bin$/, (r) => r.abort()); await p.goto(URL3 + '?local=1'); await press(p, '#new'); await press(p, '#kpreset'); await press(p, '#go');
    const drawn = await until(p, () => window.holdout.scene?.frames > 3 && window.holdout.scene.frames, null, 90000); // 28 to 34 s with this machine to itself, for 130 shaders drawn by the processor; a busy one needs longer
    say(drawn && !wrong.length, 'a run starts and draws with none of its shapes in', { drawn, wrong: wrong.slice(0, 2) }); await p.context().close();
  };
  await page.goto(URL3 + '?local=1');
  if (v.hasTouch) await page.touchscreen.tap(5, 5); else await page.mouse.click(5, 5); // a real one: the sound waits for it
  if (touch) await badge(); else { await slow(); await nothing(); }
  say(/3D/.test(await page.textContent('.title h1')), 'the title says 3D');
  const map = process.env.E2E_MAP?.split(':'); await page.waitForSelector('#new', { state: 'attached' });
  if (map) await page.evaluate(([code, drop]) => window.holdout.showKit(code, Number(drop ?? 0)), map); else await press(page, '#new');
  await press(page, '#kpreset');
  // A phone on a slow line pays for everything the title sends for. By now that's all in.
  const early = [...asked].filter((n) => LATER.includes(n.replace(/_n$/, ''))), pictures = [...asked].filter((n) => n.startsWith('title-'));
  say(asked.has('survivor') && !early.length, 'the title and the kit send for no animals, bow or medics (#243)', early);
  say(pictures.join() === (touch ? 'title-tall' : 'title-wide'), 'and for the one title picture that suits the screen (#243)', pictures);
  await press(page, '#go');
  await until(page, () => document.querySelector('#ok'));
  const card = await page.evaluate(() => { document.querySelector('#intro-next').click(); return document.querySelector('#panel').textContent; });
  say(touch ? /Right thumb/.test(card) : /WASD/.test(card), 'the opening cards explain the 3D controls', card);
  while (await page.$('#intro-next')) await press(page, '#intro-next');
  await press(page, '#ok');
  say((await page.textContent('#day')).trim() === 'Day 1', 'the run starts on Day 1');
  console.log(`        (map ${await page.evaluate(() => { const s = window.holdout.game.s; return `${s.seedText.replace(/^practice~/, '')}:${s.slot}`; })})`);
  say(await until(page, /* (the page can be used before its world is all there) */ () => window.holdout.scene?.rides.group.children.length > 0), 'the floatplane flies off');
  say(await until(page, () => window.holdout.sound.recorded() > 400, null, 20000), 'the recorded sounds load', await page.evaluate(() => window.holdout.sound.recorded()));
  say(await until(page, () => ['windlow', 'windmid', 'windhigh', 'windopen'].some((k) => window.holdout.sound.beds()[k] > 0.05), null, 20000), 'and the wind in these trees is heard', await page.evaluate(() => window.holdout.sound.beds()));
  // It comes about five game minutes in. A frame counts for 0.1 s at most, so where one takes over a second the clock crawls: 4 minutes in 45 s on GitHub.
  say(await until(page, () => window.holdout.music.heard[0] === 'dawn', null, 150000), 'the first morning has its music', await page.evaluate(() => ({ minute: window.holdout.game.s.minute, heard: window.holdout.music.heard })));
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
  const walked = () => until(page, (p) => Math.hypot(window.holdout.game.s.x - p.x, window.holdout.game.s.y - p.y) > 0.7, a, 40000);
  if (touch) await drag(W * 0.25, H * 0.5, W * 0.25, H * 0.5 - 70, walked); else { await page.keyboard.down('w'); await walked(); await page.keyboard.up('w'); }
  b = await at();
  const went = Math.hypot(b.x - a.x, b.y - a.y), off = Math.abs(Math.atan2(Math.sin(Math.atan2(b.x - a.x, a.y - b.y) - a.yaw), Math.cos(Math.atan2(b.x - a.x, a.y - b.y) - a.yaw)));
  say(went > 0.6 && off < 0.9, touch ? 'the left thumb walks you the way you look' : 'W walks you the way you look', { went, off });
  await page.screenshot({ path: `${OUT}${v.name}-walk.png` });

  // #132: behind an open menu, a drag or a scroll on the forest round it leaves the view alone.
  const view = () => page.evaluate(() => { const c = window.holdout.scene.cam; return { yaw: c.yaw, pitch: c.pitch, dist: c.dist }; });
  await page.evaluate(() => window.holdout.openPanel('help'));
  const bare = await page.evaluate(() => {
    const cv = document.querySelector('#view3d'), on = (x, y) => document.elementFromPoint(x, y) === cv;
    for (let y = 0.12; y < 0.9; y += 0.04) for (let x = 0.96; x > 0.55; x -= 0.03) { const p = { x: innerWidth * x, y: innerHeight * y }; if (on(p.x, p.y) && on(p.x - 40, p.y)) return p; }
    return null;
  });
  if (bare) {
    const v0 = await view();
    await drag(bare.x, bare.y, bare.x - 40, bare.y + 6);
    if (!touch) { await page.mouse.move(bare.x, bare.y); await page.mouse.wheel(0, 400); await page.waitForTimeout(100); }
    const v1 = { ...await view(), scroll: await page.evaluate(() => [scrollX, scrollY, document.scrollingElement?.scrollTop ?? 0, document.querySelector('#game-host')?.scrollTop ?? 0].join()) };
    say(v1.yaw === v0.yaw && v1.pitch === v0.pitch && v1.dist === v0.dist && v1.scroll === '0,0,0,0', 'with a menu open, dragging or scrolling the forest round it leaves the view alone (#132)', { v0, v1 });
  } else say(true, 'with a menu open, no forest shows round it to drag (#132)');
  await page.evaluate(() => window.holdout.closePanel());

  // #146 (was #130's map arrow): no live map; the pocket compass starts stowed, C takes it out, and its
  // card turns with the view in the same frame so the red needle keeps pointing north.
  const arrow = await page.evaluate(() => {
    const ui = window.holdout, host = ui.phaser, sc = ui.scene, c = document.querySelector('#compass'), out = {};
    const shown = () => !!c && !c.classList.contains('hidden');
    out.map = !!document.querySelector('#minimap') || !!document.querySelector('#look3d') || !!document.querySelector('.ab[data-k="m"]');
    host.hold = true;
    try {
      const key = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }));
      out.start = shown();
      if (!out.start) key();
      out.open = shown();
      const turn = () => Number(/rotate\(([-\d.e]+)rad\)/.exec(document.querySelector('#dial')?.style.transform ?? '')?.[1]);
      const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      sc.cam.yaw += 1; host.step(performance.now());
      const r = turn();
      out.turned = Math.abs(wrap(r + sc.cam.yaw)) < 0.05; // N sits at minus the view's yaw
      out.yaw = sc.cam.yaw; out.card = r;
      out.digits = /\d/.test(c.textContent);
      key(); host.step(performance.now());
      out.hid = !shown();
      key(); host.step(performance.now());
      out.back = shown();
      key(); host.step(performance.now());
    } finally { host.hold = false; }
    return out;
  });
  say(!arrow.map && !arrow.start && arrow.open && arrow.turned && !arrow.digits && arrow.hid && arrow.back, 'no minimap; the pocket compass starts stowed, C opens and closes it, and its needle turns with the view to point north (#146)', arrow);

  // #129: walking with the left thumb while looking round with the right keeps you walking: no pinch.
  if (touch) {
    const pt = (id, x, y) => ({ id, x, y });
    const L = { x: W * 0.25, y: H * 0.62 }, R = { x: W * 0.72, y: H * 0.45 };
    const t = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await t('touchStart', [pt(1, L.x, L.y)]);
    for (let i = 1; i <= 5; i++) await t('touchMove', [pt(1, L.x, L.y - 12 * i)]);
    const v0 = await view();
    await t('touchStart', [pt(1, L.x, L.y - 60), pt(2, R.x, R.y)]);
    for (let i = 1; i <= 5; i++) await t('touchMove', [pt(1, L.x, L.y - 60), pt(2, R.x + 16 * i, R.y)]);
    // A slow frame can still be holding the last of the swipe: read once the view has had it.
    await until(page, (y) => Math.abs(window.holdout.scene.cam.yaw - y) > 0.1, v0.yaw, 20000);
    const both = await page.evaluate(() => { const sc = window.holdout.scene; return { pinch: sc.pinch, push: { ...sc.push }, yaw: sc.cam.yaw, dist: sc.cam.dist }; });
    await t('touchEnd', []);
    say(both.pinch === 0 && Math.hypot(both.push.x, both.push.y) > 0.1 && Math.abs(both.yaw - v0.yaw) > 0.1 && both.dist === v0.dist, 'walking with the left thumb while looking with the right keeps you walking, with no pinch (#129)', { v0, both });
    await until(page, () => { const p = window.holdout.scene.push; return !p.x && !p.y; }, null, 3000);
    // #134: the other way round: the right thumb is already looking when the left one comes down to walk.
    const u0 = await view();
    await t('touchStart', [pt(2, R.x, R.y)]);
    await t('touchStart', [pt(2, R.x, R.y), pt(1, L.x, L.y)]);
    for (let i = 1; i <= 5; i++) await t('touchMove', [pt(2, R.x - 16 * i, R.y), pt(1, L.x, L.y - 12 * i)]);
    const rev = await page.evaluate(() => { const sc = window.holdout.scene; return { pinch: sc.pinch, push: { ...sc.push }, yaw: sc.cam.yaw, dist: sc.cam.dist }; });
    await t('touchEnd', []);
    say(rev.pinch === 0 && Math.hypot(rev.push.x, rev.push.y) > 0.1 && Math.abs(rev.yaw - u0.yaw) > 0.1 && rev.dist === u0.dist, 'looking first, then walking with the left thumb, walks too, with no pinch (#134)', { u0, rev });
    await until(page, () => { const p = window.holdout.scene.push; return !p.x && !p.y; }, null, 3000);
  }

  // Tap a tree: walk to it, its menu opens, fell it. Only where the forest itself takes the tap, not the map or a button over it.
  // Put down somewhere new, you're drawn there by the next frame the game makes itself, and till then every view is still from the old
  // place. A slow machine can take longer over that frame than any fixed wait, so this waits for it, and for the view to come to your
  // height there. (A tile is two metres across.)
  const drawnHere = () => until(page, () => { const { me, own, cam } = window.holdout.scene, { x, y } = window.holdout.game.s; return Math.hypot(me.x - x * 2, me.z - y * 2) < 0.01 && Math.abs(cam.y - own.y) < 0.02 && cam.near < 0.01 && cam.low < 0.01; }, null, 60000);
  /** Till the eye hasn't moved for three pictures running. By pictures, and not by the clock: a slow machine may draw none for a second, and the eye seems at rest. */
  const eyeRests = async () => { const at = () => page.evaluate(() => { const sc = window.holdout.scene, e = sc.camera.position; return [sc.frames, e.x, e.y, e.z]; }); let a = await at(); for (const end = Date.now() + 60000; Date.now() < end;) { await page.waitForTimeout(100); const b = await at(); if (b[0] - a[0] < 3) continue; if (Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]) < 0.004) return; a = b; } };
  const tapAt = (p) => (touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
  // Only a tree on your side of any creek: a tap never wades one (#107), it says you'd have to. So a refusal here is a fault.
  const findTree = (tried = []) => page.evaluate((tried) => {
    const sc = window.holdout.scene, g = window.holdout.game, W = innerWidth, H = innerHeight, keep = sc.cam.yaw;
    const x0 = Math.floor(g.s.x), y0 = Math.floor(g.s.y), dry = new Set([g.idx(x0, y0)]), todo = [[x0, y0]];
    while (todo.length) {
      const [x, y] = todo.shift();
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (Math.hypot(nx - x0, ny - y0) > 16 || !g.inBounds(nx, ny) || dry.has(g.idx(nx, ny)) || !g.canWalk(nx, ny) || g.tileAt(nx, ny) === 7 || !sc.canSee(nx, ny)) continue;
        dry.add(g.idx(nx, ny)); todo.push([nx, ny]);
      }
    }
    for (let turn = 0; turn < 12; turn++) {
      sc.cam.yaw = keep + turn * Math.PI / 6; sc.cam.lookAt = performance.now() + 1e6; sc.draw(0);
      const out = [];
      for (const sp of sc.plants.spots.values()) {
        const o = sp.o, d = Math.hypot(o.x + 0.5 - g.s.x, o.y + 0.5 - g.s.y);
        if (tried.includes(o.id) || !/spruce|birch/.test(o.type) || g.amountOf(o) <= 0 || d < 2.5 || d > 14 || !dry.has(g.idx(o.x, o.y))) continue;
        for (const up of [1.2, 0.6, 2.2]) {
          const p = sc.camera.position.clone().set(sp.x, sp.y + up, sp.z).project(sc.camera), x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H;
          if (p.z > 1 || x < 20 || x > W - 20 || y < 20 || y > H - 20 || document.elementFromPoint(x, y) !== sc.renderer.domElement) continue;
          const h = sc.thingAt(x, y); if (h?.kind === 'obj' && h.id === o.id) { out.push({ id: o.id, x, y, d }); break; }
        }
      }
      out.sort((p, q) => p.d - q.d); if (out[0]) return out[0];
    }
    return null;
  }, tried);
  // Deep in a thicket (nine trees or more within two steps, about one forest spot in 250) the nearest trunks take every tap,
  // so none further off can be aimed at; and on a spit between creeks every tree near by can be over the water. Then it goes to the
  // clearest ground close by with a few trees round it and nothing wet on the way to them, and looks again.
  const stepOut = () => page.evaluate(() => {
    const g = window.holdout.game, from = { x: g.s.x, y: g.s.y }, x0 = Math.floor(from.x), y0 = Math.floor(from.y);
    const tree = (x, y) => (g.objIndex.get(g.idx(x, y)) ?? []).some((o) => /spruce|birch|snag/.test(o.type) && g.amountOf(o) > 0);
    const land = (x, y) => g.inBounds(x, y) && g.canWalk(x, y) && ![0, 1, 7].includes(g.tileAt(x, y));
    const round = (x, y) => {
      let close = 0, off = 0;
      for (let b = -7; b <= 7; b++) for (let a = -7; a <= 7; a++) {
        const d = Math.hypot(a, b); if (d > 7 || !g.inBounds(x + a, y + b) || !tree(x + a, y + b)) continue;
        if (d < 2.5) close++; else if (Array.from({ length: 14 }, (_, i) => i / 14).every((k) => land(Math.floor(x + 0.5 + a * k), Math.floor(y + 0.5 + b * k)))) off++;
      }
      return { close, off };
    };
    const was = round(x0, y0); let best = null;
    for (let r = 0; r <= 40 && !(best && best.score < r / 4); r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !land(x0 + dx, y0 + dy)) continue;
      const at = round(x0 + dx, y0 + dy), score = at.close + r / 4;
      if (at.off >= 4 && (!best || score < best.score)) best = { x: x0 + dx + 0.5, y: y0 + dy + 0.5, ...at, score };
    }
    if (best) { g.s.x = best.x; g.s.y = best.y; g.explore(); }
    return { from, was, to: best };
  });
  let tree = await findTree(), moved = null;
  if (!tree) { moved = await stepOut(); await drawnHere(); tree = await findTree(); }
  if (say(!!tree, 'a tree near by can be picked out', { moved, seed: await page.evaluate(() => window.holdout.game.world.seed) })) {
    // The practice map is new each run: a walk that gets stuck on trunks on the way gives up (as it should),
    // so then it taps another tree from where it stopped, up to three in all.
    let menu = null; const tries = [];
    for (let go = 0, t = tree; go < 3 && t && !menu; go++) {
      await tapAt(t);
      await page.waitForTimeout(300);
      const goal = await page.evaluate(() => { const q = window.holdout.scene.goal; return q && { kind: q.kind, id: q.id, steps: q.path.length }; });
      const end = await until(page, () => {
        const p = document.querySelector('#panel');
        if (p && !p.classList.contains('hidden') && /tree/i.test(p.querySelector('h3')?.textContent ?? '')) return [...p.querySelectorAll('.mi .l')].map((l) => l.textContent);
        return !window.holdout.scene.goal && 'stopped';
      }, null, 90000); // (GitHub's slowest machines take two seconds over a frame, and a walk like this is 10 to 20 frames, or 35 more if a trunk is in the way.)
      menu = Array.isArray(end) ? end : null;
      tries.push({ id: t.id, far: +t.d.toFixed(1), goal, end: menu ? 'menu' : end });
      // The view settles a little between the aim and the tap, so in a thicket it can be the next tree that's tapped: from here on it's the one whose menu this is.
      if (menu) tree.id = await page.evaluate(() => window.holdout.focus?.id ?? -1);
      if (!menu && end === 'stopped') { await page.evaluate(() => document.querySelector('#panel .px')?.click()); t = await findTree(tries.map((q) => q.id)); if (t) tree.id = t.id; }
    }
    if (say(menu?.some((l) => /^Fell/.test(l)), 'tapping it walks you over and opens its menu', { menu, tries, log: await page.evaluate(() => document.querySelector('#log')?.textContent.slice(0, 200)) })) {
      await page.evaluate(() => [...document.querySelectorAll('#panel .mi')].find((m) => /^Fell/.test(m.querySelector('.l').textContent)).click());
      await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}${v.name}-fell.png` });
      // If it ever fails again, say which trees did come down and how the one it watched stands.
      say(await until(page, (id) => { const g = window.holdout.game; return !window.holdout.scene.isBusy() && g.amountOf(g.world.objects.find((o) => o.id === id) ?? { id, amount: 1 }) <= 0; }, tree.id), 'felling it leaves a stump', await page.evaluate((id) => {
        const { game: g, scene: s } = window.holdout, trees = g.world.objects.filter((o) => ['spruce', 'birch', 'snag'].includes(o.type));
        return { watched: id, left: g.amountOf(trees.find((o) => o.id === id) ?? { id, amount: 1 }), felled: g.s.stats?.treesFelled, down: trees.filter((o) => g.amountOf(o) <= 0).map((o) => o.id), busy: s.isBusy() };
      }, tree.id));
    }
    await page.evaluate(() => document.querySelector('#panel .px')?.click());
  }

  // The run so far, for checking outside the browser that its recorded steps replay (tests/shared.check.ts). Written out here, since
  // from here on the checks set things up by hand (they stand you beside a tree, and put a camp down), which no replay knows of.
  if (process.env.E2E_DUMP) writeFileSync(process.env.E2E_DUMP + v.name + '.json', await page.evaluate(() => JSON.stringify(window.holdout.game.s)));

  // Owner, Dec 24: on a phone the tap that opened a tree's menu also pressed the row that came up under the finger, and felled it.
  // A tap with a tree in reach only opens the menu, wherever on the forest it lands; a second press on the row does the job.
  if (touch) {
    // The finger lifts after 50 ms whether or not the page has drawn a frame since: waiting for its answer made a slow machine's tap a long press.
    const tap = async (x, y) => { const down = cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await new Promise((r) => setTimeout(r, 50)); await Promise.all([down, cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })]); };
    const state = () => page.evaluate(() => { const s = window.holdout; return { panel: s.panel, busy: s.scene.isBusy(), felled: s.game.s.stats.treesFelled, title: document.querySelector('#panel h3')?.textContent }; });
    const by = await page.evaluate(() => {
      const ui = window.holdout, g = ui.game, sc = ui.scene; ui.closePanel();
      const o = g.world.objects.find((o) => o.type === 'spruce' && g.amountOf(o) > 0 && g.canWalk(o.x, o.y + 1) && !g.s.structures.length); g.s.x = o.x + 0.5; g.s.y = o.y + 1.3;
      sc.thingAt = () => ({ kind: 'obj', id: o.id, at: { x: o.x + 0.5, y: o.y + 0.5 } });
      return g.s.stats.treesFelled;
    });
    const got = [];
    for (const [x, y] of [[0.65, 0.54], [0.65, 0.66], [0.3, 0.6]]) {
      await tap(W * x, H * y); await until(page, () => window.holdout.panel === 'actions', null, 15000); await page.waitForTimeout(400);
      const s = await state(); if (s.panel !== 'actions' || s.busy || s.felled !== by) got.push(s);
      await page.evaluate(() => window.holdout.closePanel());
    }
    say(!got.length, 'a tap on a tree in reach opens its menu and never fells it by itself', got);
    await tap(W * 0.65, H * 0.54); await until(page, () => window.holdout.panel === 'actions', null, 15000); await page.waitForTimeout(500);
    const row = await page.evaluate(() => { const r = [...document.querySelectorAll('#panel .mi')].find((m) => /^Fell/.test(m.querySelector('.l').textContent)).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await tap(row.x, row.y);
    say(await until(page, (n) => window.holdout.game.s.stats.treesFelled === n + 1, by), 'a second press, on its row, does');
    // A rack with a tree beside it: its own menu, with no felling in it.
    const rack = await page.evaluate(() => {
      const ui = window.holdout, g = ui.game, sc = ui.scene; delete sc.thingAt; ui.closePanel();
      const o = g.world.objects.find((o) => o.type === 'spruce' && g.amountOf(o) > 0 && g.canWalk(o.x, o.y + 1)); g.s.x = o.x + 0.5; g.s.y = o.y + 1.4;
      g.s.structures.push({ id: 990, type: 'rack', x: o.x, y: o.y + 1, progress: 999, built: true, fuel: 0, lastCheck: 0 });
      ui.openFor({ kind: 'st', id: 990 }); const p = document.querySelector('#panel'), out = { title: p.querySelector('h3').textContent, rows: [...p.querySelectorAll('.mi .l')].map((l) => l.textContent), text: p.textContent };
      g.s.structures.pop(); ui.closePanel(); return out;
    });
    say(/rack/i.test(rack.title) && !rack.rows.some((l) => /^Fell/.test(l)) && /needs a fire/.test(rack.text), 'the smoking rack has its own menu, not the tree\'s beside it', rack);
  }

  // #135: a tree that falls takes its shade off the ground in the same frame, not at the next hour.
  const shade = await page.evaluate(() => {
    const ui = window.holdout, sc = ui.scene, g = ui.game, host = ui.phaser;
    const o = g.world.objects.find((q) => q.type === 'spruce' && g.amountOf(q) > 0 && Math.hypot(q.x - g.s.x, q.y - g.s.y) < 30);
    if (!o) return { none: true };
    host.hold = true;
    try {
      host.step(performance.now());
      const i = g.idx(o.x, o.y), before = sc.land.shade[i], hour = Math.floor(g.hour);
      g.deplete(o, g.amountOf(o));
      host.step(performance.now());
      return { before, after: sc.land.shade[i], sameHour: hour === Math.floor(g.hour) };
    } finally { host.hold = false; }
  });
  say(shade.none || shade.sameHour && shade.after < shade.before, 'a felled tree takes its shade with it in the same frame (#135)', shade);

  // The music has a volume of its own.
  await page.evaluate(() => window.holdout.openPanel('more'));
  say(await until(page, () => { const i = document.querySelector('#panel .vols [data-music]'); if (!i) return false; i.value = '40'; i.dispatchEvent(new Event('input')); return window.holdout.music.volume === 0.4 && document.querySelectorAll('[data-music]').length === 1; }), 'the music has its own volume in the More menu');
  await page.screenshot({ path: `${OUT}${v.name}-volumes.png` });
  await page.evaluate(() => { window.holdout.music.setVolume(1); window.holdout.closePanel(); });

  // Owner, Dec 25: the Act list in groups, a question before a job that undoes work, the round of your traps, and a tap on the water.
  // (The camp for it is put down by hand here, and yours is put back at the end.)
  {
    const ORDER = ['Right now', 'Fire', 'Food and drink', 'Water', 'Traps and lines', 'Trees and ground', 'Hunting', 'Camp and comfort', 'Pack up'];
    const list = await page.evaluate(() => {
      const ui = window.holdout, g = ui.game, s = g.s, x = Math.floor(s.x), y = Math.floor(s.y); ui.closePanel();
      ui.keptForMenu = { structures: s.structures, inv: { ...s.inv }, holes: [...s.iceHoles] };
      const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => g.canWalk(x + a, y + b)) ?? [1, 0];
      s.structures = [{ id: 9931, type: 'campfire', x: x + dx, y: y + dy, progress: 99, built: true, fuel: 200, lastCheck: s.minute }];
      Object.assign(s.inv, { log: 8, water: 3, fish_cooked: 1200 }); g.onStructures?.();
      ui.press('e');
      const p = document.querySelector('#panel'), row = (re) => [...p.querySelectorAll('.mi')].find((m) => re.test(m.querySelector('.l')?.textContent ?? ''));
      const out = { heads: [...p.querySelectorAll('.gh')].map((h) => h.textContent), says: p.querySelector('.says')?.textContent ?? '', own: [...p.querySelectorAll('.mi.own .l')].map((l) => l.textContent) };
      row(/^Put the fire out/)?.click();
      out.asks = document.querySelector('#panel .confirm.ask p')?.textContent ?? null; out.fires = s.structures.length;
      document.querySelector('#panel [data-no]')?.click();
      out.after = { asking: !!document.querySelector('#panel .confirm.ask'), fires: s.structures.length, panel: ui.panel };
      ui.closePanel(); s.structures = []; g.onStructures?.();
      return out;
    });
    say(list.heads.every((h, i) => ORDER.includes(h) && (i === 0 || ORDER.indexOf(h) > ORDER.indexOf(list.heads[i - 1]))) && ['Fire', 'Food and drink', 'Pack up'].every((h) => list.heads.includes(h))
      && list.says.length > 8 && !/\d/.test(list.says) && ['Build the fire up', 'Drink clean water', 'Eat cooked fish'].every((l) => list.own.some((o) => o.startsWith(l))),
    'the Act list is in groups, with the fire\'s state in words and rows of its own for a meal, a drink and a row of logs', list);
    say(/^Put this fire out\?/.test(list.asks ?? '') && list.fires === 1 && !list.after.asking && list.after.fires === 1 && list.after.panel === 'actions', '"Put the fire out" asks first, and "Leave it burning" leaves it burning', list);

    /** Dry ground you know and can walk to, by steps from where you stand, nearest first, with nothing growing on it. */
    const ground = (far) => page.evaluate((far) => {
      const g = window.holdout.game, x0 = Math.floor(g.s.x), y0 = Math.floor(g.s.y);
      const ok = (x, y) => g.inBounds(x, y) && g.canWalk(x, y) && ![0, 1, 7].includes(g.tileAt(x, y)) && g.isExplored(x, y);
      const steps = new Map([[`${x0},${y0}`, 0]]), todo = [[x0, y0]], out = [];
      while (todo.length) {
        const [x, y] = todo.shift(), d = steps.get(`${x},${y}`);
        if (d >= far) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (steps.has(`${nx},${ny}`) || !ok(nx, ny)) continue;
          steps.set(`${nx},${ny}`, d + 1); todo.push([nx, ny]);
          if (!(g.objIndex.get(g.idx(nx, ny)) ?? []).some((o) => g.amountOf(o) > 0)) out.push({ x: nx, y: ny, d: d + 1 });
        }
      }
      return out;
    }, far);
    // The round: a snare two steps off and one beyond it, both due a look. One press walks to each and checks it.
    // (The map is new each run: a walk can end at a trunk in the way, and then the round says so and goes on to the next.)
    const pair = (spots) => { const a = spots.find((t) => t.d >= 2), b = a && spots.filter((t) => t.d >= 4 && Math.hypot(t.x - a.x, t.y - a.y) >= 3).at(-1); return b ? [a, b] : null; };
    await page.evaluate(() => window.holdout.game.explore());
    let spots = await ground(6);
    // (The walks and moves above can leave you in thick forest, or on a spit of rock: then it goes to the nearest open country first.)
    if (!pair(spots) || spots.length < 25) {
      await page.evaluate(() => {
        const ui = window.holdout, g = ui.game, x0 = g.tx, y0 = g.ty;
        const free = (x, y) => g.inBounds(x, y) && g.canWalk(x, y) && ![0, 1, 7].includes(g.tileAt(x, y)) && !(g.objIndex.get(g.idx(x, y)) ?? []).some((o) => g.amountOf(o) > 0);
        let best = null;
        for (let y = y0 - 45; y <= y0 + 45; y++) for (let x = x0 - 45; x <= x0 + 45; x++) {
          if (!free(x, y)) continue;
          let n = 0; for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) if (free(x + a, y + b)) n++;
          const score = Math.min(n, 60) * 3 - Math.hypot(x - x0, y - y0); if (!best || score > best.score) best = { x, y, score };
        }
        if (best) { ui.closePanel(); ui.scene.cancelGoal(); g.s.x = best.x + 0.5; g.s.y = best.y + 0.5; g.explore(); }
      });
      await page.waitForTimeout(1500); spots = await ground(6);
    }
    const [first, second] = pair(spots) ?? [];
    if (say(!!second, 'there is open ground near by to set two snares on', { free: spots.length })) {
      const laid = await page.evaluate(([a, b]) => {
        const ui = window.holdout, g = ui.game, s = g.s;
        s.structures = [{ id: 9941, type: 'snare', x: a.x, y: a.y, progress: 99, built: true, fuel: 0, lastCheck: s.minute - 800 }, { id: 9942, type: 'snare', x: b.x, y: b.y, progress: 99, built: true, fuel: 0, lastCheck: s.minute - 800 }];
        g.onStructures?.(); ui.press('e');
        const row = [...document.querySelectorAll('#panel .mi')].find((m) => /^Walk your round/.test(m.querySelector('.l')?.textContent ?? ''));
        const label = row?.querySelector('.l').textContent ?? null; row?.click();
        return { label, minute: s.minute, walking: !!ui.round };
      }, [first, second]);
      const end = await until(page, () => {
        const ui = window.holdout, g = ui.game;
        if (ui.round || ui.panel !== 'actions' || ui.scene.isBusy()) return null;
        const st = (id) => g.s.structures.find((x) => x.id === id);
        return { title: document.querySelector('#panel h3')?.textContent, said: [...document.querySelectorAll('#panel .result .entry')].map((e) => e.textContent), a: st(9941)?.lastCheck ?? null, b: st(9942)?.lastCheck ?? null };
      }, null, 150000);
      const looked = (t) => t === null || t >= laid.minute, blocked = !!end && end.said.some((t) => /^You can't get to the snare/.test(t));
      say(laid.label === 'Walk your round: 2 snares' && laid.walking && !!end && end.said.length > 0 && (looked(end.a) || blocked), `the round of your traps walks to them and checks them (${end ? end.said.at(-1)?.slice(0, 44) : 'never ended'})`, { laid, end, first, second });
    }
    await page.evaluate(() => { const ui = window.holdout; ui.closePanel(); ui.game.s.structures = []; ui.game.onStructures?.(); });

    /** Where on the screen a tile's middle is, from a view that shows it with nothing over it: a tap there lands on that tile. */
    const onScreen = (tiles, wet) => page.evaluate(([tiles, wet]) => {
      const sc = window.holdout.scene, g = window.holdout.game, W = innerWidth, H = innerHeight, keep = sc.cam.yaw, S = Math.round(sc.me.x / g.s.x * 100) / 100 || 2;
      for (let turn = 0; turn < 12; turn++) {
        sc.cam.yaw = keep + turn * Math.PI / 6; sc.cam.lookAt = performance.now() + 1e6; sc.draw(0);
        for (const t of tiles) {
          const p = sc.camera.position.clone().set((t.x + 0.5) * S, wet ? 0 : sc.floor(t.x + 0.5, t.y + 0.5), (t.y + 0.5) * S).project(sc.camera), x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H;
          if (p.z > 1 || x < 20 || x > W - 20 || y < 20 || y > H - 20 || document.elementFromPoint(x, y) !== sc.renderer.domElement) continue;
          const h = sc.thingAt(x, y);
          if (h?.kind === 'spot' && (wet ? [0, 1].includes(g.tileAt(Math.floor(h.at.x), Math.floor(h.at.y))) : Math.floor(h.at.x) === t.x && Math.floor(h.at.y) === t.y)) return { ...t, x, y, turn, tile: [t.x, t.y] };
        }
      }
      return null;
    }, [tiles, wet]);
    const menuOrStop = () => until(page, () => { const p = document.querySelector('#panel'), g = window.holdout.game; return p && !p.classList.contains('hidden') ? { title: p.querySelector('h3')?.textContent, keys: [...p.querySelectorAll('.mi[data-key]')].map((b) => b.dataset.key), near: !!g.waterNear(), x: g.s.x, y: g.s.y } : !window.holdout.scene.goal && 'stopped'; }, null, 90000);
    const WATER = ['drink-raw', 'fill', 'fish', 'icetest', 'shorehole', 'rechip', 'icehole'], waters = (m) => !!m?.keys?.length && m.keys.every((k) => k === 'ui:drink' || WATER.includes(k.split(':')[0]));

    // In winter the water is at your ice holes: a tap on one walks you to its edge and opens the water's own menu.
    // (The lake is open this early, so the hole is cut in dry ground: the walk and the menu are the same.)
    // (Looked for more than once: the eye takes a moment to settle where the view was turned to, and a tree may stand in it by then. And only once it
    // has leaned back out from the last job, which it watches from nearer by. Your round of traps may have left you in a thicket, a step off
    // where you stand on the map besides: with nothing in sight there, it looks again from somewhere more open, as for the tree above.)
    let hole = null;
    for (let i = 0; i < 2 && !hole; i++) {
      if (i) await stepOut();
      await drawnHere(); const dry = (await ground(5)).filter((t) => t.d >= 3);
      // (Till it's found twice running at one spot of the screen, without a turn of the view between and with the eye at rest there: tapped while that is still on its way, a tree can be there by then.)
      for (let n = 0, was = await onScreen(dry, false); n < 10 && was && !hole; n++) { await eyeRests(); const now = await onScreen(dry, false); if (now && !now.turn && String(now.tile) === String(was.tile) && Math.hypot(now.x - was.x, now.y - was.y) < 3) hole = now; was = now; }
    }
    if (say(!!hole, 'there is open ground in sight to cut a test ice hole in')) {
      await page.evaluate(([x, y]) => { const g = window.holdout.game; g.s.iceHoles.push(g.idx(x, y)); g.onStructures?.(); }, hole.tile);
      const sees = ([x, y]) => { const sc = window.holdout.scene, t = sc.thingAt(x, y), e = sc.camera.position; return [t?.kind, t?.id, sc.frames, ...[e.x, e.y, e.z, sc.own.x, sc.own.z, sc.cam.yaw].map((v) => Math.round(v * 1000) / 1000)]; }, before = await page.evaluate(sees, [hole.x, hole.y]);
      await tapAt(hole); const after = await page.evaluate(sees, [hole.x, hole.y]); await page.waitForTimeout(400);
      const menu = await menuOrStop(), off = await page.evaluate(([x, y]) => Math.hypot(window.holdout.game.s.x - x - 0.5, window.holdout.game.s.y - y - 0.5), hole.tile);
      // (A walk that a trunk stops is no fault of the hole's: then only that it set off for the water is checked.)
      say(menu === 'stopped' ? off < hole.d : menu?.title === 'Ice hole' && waters(menu) && off <= 1.6, 'a tap on an ice hole walks you to it and opens the water\'s own menu', { menu, off, hole, before, after });
    }
    await page.evaluate(() => { const ui = window.holdout; ui.closePanel(); ui.game.s.iceHoles = [...ui.keptForMenu.holes]; ui.game.onStructures?.(); });

    // A tap on open water: you walk to the bank, and the menu there is the water's. (It used to say "You can't get there from here.")
    // It stands a few steps back from the lake first, where nothing grows between you and the water. The map is new each run,
    // so it tries a few such places, and at each the view is turned until some water shows with nothing over it.
    // The best of them have nothing growing within a step of the way down. In thick forest there may be none (at 1 start in 60, #253),
    // so after those come the ones with only the way itself clear.
    const shores = await page.evaluate(() => {
      const g = window.holdout.game, x0 = g.tx, y0 = g.ty, out = [];
      if (g.lakeFrozen()) return out;
      const wet = (x, y) => g.inBounds(x, y) && [0, 1].includes(g.tileAt(x, y));
      const land = (x, y) => g.inBounds(x, y) && g.canWalk(x, y) && ![0, 1, 7].includes(g.tileAt(x, y));
      const bare = (x, y) => !(g.objIndex.get(g.idx(x, y)) ?? []).some((o) => g.amountOf(o) > 0);
      const wide = (x, y) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!bare(x + a, y + b)) return false; return true; };
      for (const open of [wide, bare]) for (let r = 0; r < 70 && out.length < 5; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = x0 + dx, y = y0 + dy; let near = null;
        if (!land(x, y) || !open(x, y) || out.some((o) => Math.hypot(o.x - x, o.y - y) < 6)) continue;
        for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) { const d = Math.hypot(a, b); if (wet(x + a, y + b) && (!near || d < near.d)) near = { a, b, d }; }
        if (!near || near.d < 3 || near.d > 5) continue;
        let clear = true;
        for (let i = 1; i < 10 && clear; i++) { const px = Math.floor(x + 0.5 + near.a * i / 10), py = Math.floor(y + 0.5 + near.b * i / 10); clear = wet(px, py) || (land(px, py) && open(px, py)); }
        if (clear) out.push({ x, y, w: near.d, wide: open === wide });
      }
      return out;
    });
    if (say(shores.length > 0, 'there is a lake shore to stand a few steps back from, with open ground down to the water')) {
      const lakeTiles = () => page.evaluate(() => { const g = window.holdout.game, out = []; for (let y = g.ty - 10; y <= g.ty + 10; y++) for (let x = g.tx - 10; x <= g.tx + 10; x++) { const d = Math.hypot(x + 0.5 - g.s.x, y + 0.5 - g.s.y); if (g.inBounds(x, y) && [0, 1].includes(g.tileAt(x, y)) && d >= 3 && d <= 10) out.push({ x, y, d }); } return out.sort((a, b) => a.d - b.d); });
      let menu = null, from = null; const tries = [];
      for (const shore of shores) {
        await page.evaluate((p) => { const ui = window.holdout, g = ui.game; ui.closePanel(); ui.scene.cancelGoal(); g.s.x = p.x + 0.5; g.s.y = p.y + 0.5; g.explore(); }, shore);
        if (!await drawnHere()) { tries.push('never drawn there'); continue; }
        from = await at();
        // (A walk can end at a trunk in the way, as it should: then it taps the water again from where it stopped, up to three times.)
        for (let go = 0; go < 4 && !menu?.title; go++) {
          // (Aimed till it finds the same water in the same place twice: the eye goes on settling after the view is turned, and a
          // tree on the bank can come under the tap by then. With a deadfall or a spruce beside the pond that was one run in two.)
          let lake = null, was;
          for (let i = 0; i < 8; i++) {
            was = lake; lake = await onScreen(await lakeTiles(), true);
            if (!lake || was && Math.hypot(was.x - lake.x, was.y - lake.y) < 1) break;
            await page.waitForTimeout(600);
          }
          if (!lake) { tries.push('no water in sight'); break; }
          // (On a slow machine the eye can still be moving after all of those, and then a birch or you yourself come under the tap, which opens their menu: so what was there at the very
          // moment it landed is asked before the game hears of it, and a tap that didn't land on the water is taken back and made again.)
          await page.evaluate(() => { window.__under = null; window.addEventListener('pointerup', (e) => { const g = window.holdout.game, h = window.holdout.scene.thingAt(e.clientX, e.clientY); window.__under = h?.kind !== 'spot' ? h?.kind ?? 'nothing' : [0, 1].includes(g.tileAt(Math.floor(h.at.x), Math.floor(h.at.y))) ? 'water' : 'ground'; }, { capture: true, once: true }); });
          await tapAt(lake); const under = await until(page, () => window.__under, null, 30000); await page.waitForTimeout(400);
          if (under !== 'water') { tries.push(`came under the tap: ${under}`); await page.evaluate(() => { window.holdout.scene.cancelGoal(); window.holdout.closePanel(); }); await page.waitForTimeout(1500); continue; }
          menu = await menuOrStop(); tries.push(menu?.title ?? menu);
        }
        if (menu?.title) break;
      }
      const said = await page.evaluate(() => [...document.querySelectorAll('#log .entry')].slice(-2).map((e) => e.textContent).join(' | '));
      say(menu?.title === 'Lake' && menu.near && waters(menu) && menu.keys.some((k) => k.startsWith('drink-raw')) && Math.hypot(menu.x - from.x, menu.y - from.y) >= 1 && !/can't get there/i.test(said), 'a tap on the lake walks you to the bank and opens the water\'s own menu', { menu, tries, said, shores });
      await page.screenshot({ path: `${OUT}${v.name}-lake-menu.png` });
      await page.evaluate(() => window.holdout.closePanel());
      if (menu?.near) {
        const hint = await until(page, () => document.querySelector('#prompt')?.textContent || null, null, 6000);
        say(!!hint && !/Drink straight/i.test(hint), 'at the water the one-tap hint is not the raw drink', hint);
        // Up against a trunk on the bank, short of where the walk was going, but with the water in reach.
        await page.evaluate(() => { const sc = window.holdout.scene, { x, y } = window.holdout.game.s; sc.goal = { kind: 'water', id: 0, path: [{ x: x + 3, y }], at: { x: x + 3, y }, last: { x, y }, still: 0, near: 0, slow: 9 }; });
        const stuck = await until(page, () => (window.holdout.panel === 'actions' ? document.querySelector('#panel h3')?.textContent : null), null, 6000);
        say(stuck === 'Lake', 'a walk to the water that something on the bank stops still opens the water\'s menu once it is in reach', stuck);
        await page.evaluate(() => window.holdout.closePanel());
      }
    }
    await page.evaluate(() => {
      const ui = window.holdout, g = ui.game, s = g.s, k = ui.keptForMenu; ui.closePanel();
      s.structures = k.structures; s.iceHoles = k.holes; for (const key of Object.keys(s.inv)) delete s.inv[key]; Object.assign(s.inv, k.inv); delete ui.keptForMenu; g.onStructures?.();
    });
  }

  // Hunting by hand: a hunt that's sure to find a deer, drawn and loosed with a real thumb or mouse button.
  const hunt = (big) => page.evaluate((big) => {
    const ui = window.holdout, g = ui.game, sc = ui.scene;
    if (!g.s.kit.includes('bow')) g.s.kit.push('bow');
    g.s.gear.arrows = 9; g.s.gear.rough = 0; // #290: a quiverful, however the last hunt went
    // The map is new each run and the walk above can end on rock or shore, where nobody hunts: go to the nearest forest, meadow or bog.
    const on = (x, y) => [3, 4, 6].includes(g.tileAt(x, y)) && g.canWalk(x, y); // Tile.Meadow, Forest, Bog
    if (!on(g.tx, g.ty)) {
      let best = null;
      for (let y = g.ty - 40; y <= g.ty + 40; y++) for (let x = g.tx - 40; x <= g.tx + 40; x++) { const d = Math.hypot(x - g.tx, y - g.ty); if (on(x, y) && (!best || d < best.d)) best = { x, y, d }; }
      if (best) { g.s.x = best.x + 0.5; g.s.y = best.y + 0.5; }
    }
    g.huntOdds = () => ({ big, small: 1 - big });
    const a = g.actionsHere().find((x) => x.id === 'hunt' && !x.disabled);
    if (a) { window.holdout.sent = g.s.inputs.length; ui.run(a); }
    return !!a;
  }, big);
  if (say(await hunt(1), 'with a bow you can set out on a hunt', await page.evaluate(() => { const g = window.holdout.game; return { tile: g.tileAt(g.tx, g.ty), weather: g.climate.weather, hunts: g.actionsHere().filter((x) => x.id === 'hunt').map((x) => x.disabled ?? 'open') }; }))) {
    say(await until(page, () => window.holdout.scene.stalk?.began && document.querySelector('.stalk.ready'), null, 60000), 'an animal shows, and the shot is yours');
    const m0 = await page.evaluate(() => window.holdout.game.s.minute);
    const clear = await page.evaluate(() => { const seen = (e) => e && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0; return { bar: seen(document.querySelector('#actbar')), draw: seen(document.querySelector('.st-draw')), leave: seen(document.querySelector('.st-leave')) }; });
    say(!clear.bar && clear.leave && clear.draw === touch, 'only the hunt is on screen', clear);
    // What you see is what you hit: the heart of the animal drawn is where the rules have it, slope or none.
    const off = await page.evaluate(() => {
      const s = window.holdout.scene.stalk, C = window.holdout.scene.camera, big = s.q.kind === 'moose', V = C.position.constructor, h = document.querySelector('.st-heart').getBoundingClientRect();
      s.m.root.updateMatrixWorld(true);
      const p = new V(0, big ? 1.38 : 0.85, big ? -0.33 : -0.22).applyMatrix4(s.m.root.matrixWorld).project(C);
      return { px: Math.hypot((p.x + 1) / 2 * innerWidth - h.x - h.width / 2, (1 - p.y) / 2 * innerHeight - h.y - h.height / 2), r: h.width / 2 };
    });
    say(off.r > 1 && off.px < off.r * 0.6, 'the ring sits on the heart of the animal you see', off);
    const aim0 = await page.evaluate(() => window.holdout.scene.stalk.aim.yaw);
    await page.screenshot({ path: `${OUT}${v.name}-hunt.png` });
    const full = () => until(page, () => { const s = window.holdout.scene.stalk; return !s || s.pull >= 1; }, null, 20000);
    if (touch) {
      const at = await page.evaluate(() => { const r = document.querySelector('.st-draw').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      const t = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      await t('touchStart', [{ ...at, id: 1 }]); await t('touchMove', [{ x: at.x - 30, y: at.y, id: 1 }]); await full();
      await page.screenshot({ path: `${OUT}${v.name}-drawn.png` }); await t('touchEnd', []);
    } else {
      await page.mouse.move(W * 0.5, H * 0.5); await page.mouse.move(W * 0.5 - 30, H * 0.5); await page.mouse.down(); await full();
      await page.screenshot({ path: `${OUT}${v.name}-drawn.png` }); await page.mouse.up();
    }
    const shot = await page.evaluate(() => ({ shot: window.holdout.scene.stalk?.shot, aim: window.holdout.scene.stalk?.aim.yaw, minute: window.holdout.game.s.minute }));
    say(shot.shot?.[1] === 100 && shot.aim < aim0 && shot.minute === m0, 'drawing, aiming and letting go looses an arrow, and the clock stands still till then', { shot, aim0, m0 });
    say(await until(page, () => !window.holdout.scene.stalk && !window.holdout.scene.isBusy(), null, 90000), 'and then you are back on your feet');
    const after = await page.evaluate((m) => { const g = window.holdout.game, z = g.s.inputs.slice(window.holdout.sent).map((i) => i[0]); return { z, on: g.s.minute > m, quarry: g.s.quarry ?? null, hud: !document.querySelector('.hud').classList.contains('stalking'), cut: document.querySelectorAll('.stalk').length }; }, m0);
    say(after.z.includes('h') && after.z.includes('z') && after.on && !after.quarry && after.hud && !after.cut, 'the hunt and the shot are in the log, and the rest of the time goes by', after);
    // Closing the game on an animal lets it go: no second look at the same one.
    await hunt(1); await until(page, () => window.holdout.scene.stalk?.began, null, 25000);
    await page.keyboard.press('b');
    say(await page.evaluate(() => window.holdout.panel === null && !!window.holdout.game.s.quarry), 'no menu opens over it');
    await page.goto(URL3 + '?local=1'); await press(page, '#continue'); await until(page, () => window.holdout.scene?.camera && window.holdout.game);
    say(await page.evaluate(() => !window.holdout.game.s.quarry && /drifts back into the timber/.test(window.holdout.game.s.log.map((e) => e.text).join())), 'closing the game on it lets it go');
    await page.evaluate(() => { const sc = window.holdout.scene; sc.intro = null; sc.introDue = false; sc.rides.stop(); });
  }

  // In and out of a cabin.
  await page.evaluate(() => { const g = window.holdout.game; g.s.structures.push({ id: 9901, type: 'cabin', x: g.tx, y: g.ty, progress: 9999, built: true, fuel: 0, lastCheck: 0 }); g.onStructures?.(); });
  await until(page, () => window.holdout.scene.enterable());
  await page.evaluate(() => window.holdout.scene.toggleInside());
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}${v.name}-cabin.png` });
  say(await page.evaluate(() => !!window.holdout.scene.inside && !!window.holdout.scene.room), 'you can go into a cabin');
  // A cabin is a room you stand in: the camera is in there with you, the country outside has been looked at for its door, and the compass still knows north.
  const room = await page.evaluate(() => {
    const ui = window.holdout, sc = ui.scene, host = ui.phaser, r = sc.room, u = sc.walls.view.uniforms, [dx, dy] = sc.camp.dirOf(sc.inside), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const c = document.querySelector('#compass'), shown = () => !!c && !c.classList.contains('hidden'), key = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' })), was = shown();
    const turn = () => Number(/rotate\(([-\d.e]+)rad\)/.exec(document.querySelector('#dial')?.style.transform ?? '')?.[1]);
    host.hold = true;
    try {
      if (!was) key();
      r.spin.yaw = 2.5; host.step(performance.now());
      const p = sc.camera.position, north = turn();
      if (!was) key();
      return { walled: r.walled, cam: [p.x, p.y, p.z].map((n) => +n.toFixed(2)), picture: [u.seen.value.image.width, u.seen.value.image.height], light: +r.bright.toFixed(2), north: +wrap(north + 2.5 + Math.atan2(dx, -dy)).toFixed(3) };
    } finally { host.hold = false; }
  });
  say(room.walled && Math.abs(room.cam[0]) < 2.2 && Math.abs(room.cam[2]) < 2 && room.cam[1] > 0.8 && room.cam[1] < 2, 'the camera is in the room with you, at head height', room);
  say(room.picture[0] >= 64 && room.light >= 0, 'the country outside has been looked at for its door and window', room);
  say(Math.abs(room.north) < 0.05, 'and the compass still points north in there', room);
  await page.evaluate(() => window.holdout.scene.toggleInside());
  say(await until(page, () => !window.holdout.scene.inside), 'and come out again');
  // A menu lists the jobs of where you opened it. Go in or out, by G or otherwise, and it's gone: no felling trees from indoors (#244).
  const stale = await page.evaluate(() => {
    const ui = window.holdout, sc = ui.scene, up = () => !document.querySelector('#panel').classList.contains('hidden'), left = [];
    for (const menu of ['e', 'b', 'z']) for (const inside of [true, false]) { ui.press(menu); const opened = up(); ui.press('g'); if (!opened || up() || !!sc.inside !== inside) left.push(`${menu}, going ${inside ? 'in' : 'out'}`); ui.closePanel(); }
    sc.toggleInside(); ui.press('e'); sc.leaveShelter(); if (up()) left.push('e, fetched out'); ui.closePanel(); // by the medics, or on foot by the door
    return left;
  });
  say(!stale.length, 'going in or out closes the Act, Build and Sleep menus (#244)', stale);
  // The door (#245): it's on the cabin's menu in there, or you tap the door itself. You see it close, and it never shuts you in.
  const doorway = () => page.evaluate(() => { // from a few strides inside, looking out: the middle of the doorway on the screen, and the logs beside it
    const sc = window.holdout.scene, r = sc.room, V = sc.me.constructor, H = innerHeight, W = innerWidth; r.pos.x = 0.1; r.pos.z = 0.4; r.spin.yaw = Math.PI; r.spin.pitch = 0.1; sc.draw(0);
    const on = (x, y) => { const p = new V(x, y, 2).project(sc.camera); return { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H }; }, door = on(0, 1), wall = on(0.8, 1);
    return { door, wall, hover: [sc.hoverAt(door.x, door.y), sc.hoverAt(wall.x, wall.y)], over: document.elementFromPoint(door.x, door.y)?.closest('button')?.id ?? null };
  });
  const doorIs = () => page.evaluate(() => { const ui = window.holdout, sc = ui.scene, st = ui.game.s.structures.find((o) => o.id === 9901); return { shut: !!st.doorShut, closed: sc.room?.closed ?? null, inside: !!sc.inside, busy: sc.isBusy(), panel: ui.panel, again: ui.lastAction?.id ?? null }; });
  const nowIs = (shut) => until(page, (shut) => { const ui = window.holdout, sc = ui.scene; return !sc.isBusy() && !!ui.game.s.structures.find((o) => o.id === 9901).doorShut === shut && sc.room?.closed === (shut ? 1 : 0); }, shut, 45000); // (the door swings by frames, no more than a tenth of a second each: a busy machine has taken 20 s over it and been one short)
  const menuRow = (words) => page.evaluate((words) => { const ui = window.holdout; if (!ui.panel) ui.press('e'); const b = [...document.querySelectorAll('#panel .mi')].find((e) => e.querySelector('.l')?.textContent === words); if (b) b.click(); return !!b; }, words);
  await page.evaluate(() => { const ui = window.holdout; ui.lastAction = null; ui.scene.toggleInside(); });
  const way = await doorway(); say(way.hover[0] && !way.hover[1] && !way.over, "the door is a thing to tap, and the wall isn't", way);
  await tapAt(way.wall); await page.waitForTimeout(500); const idle = await doorIs(); say(!idle.busy && !idle.panel && !idle.shut, 'a tap on the wall does nothing', idle);
  await tapAt((await doorway()).door); say(await nowIs(true), 'a tap on the door shuts it', await doorIs());
  await page.screenshot({ path: `${OUT}${v.name}-door.png` });
  say(await menuRow('Open the door') && await nowIs(false), 'and the menu opens it again', await doorIs()); const seen = await doorIs(); say(!seen.panel && seen.again === null, "with no menu in the way of seeing it, and it isn't the chore that Again repeats", seen);
  await menuRow('Shut the door'); await nowIs(true);
  await page.evaluate(() => window.holdout.scene.room.drop(0)); await doorway(); await page.evaluate(() => { const sc = window.holdout.scene; sc.room.pos.x = 0; sc.room.pos.z = 1.4; sc.keys.add('w'); }); // (looking out of the door again: the view goes to your side for a job)
  const gone = await until(page, () => !window.holdout.scene.inside, null, 30000); await page.evaluate(() => window.holdout.scene.keys.delete('w')); const left = await doorIs(); say(gone && left.shut, 'you can walk out of a shut cabin, and it stays shut behind you', left);
  await page.evaluate(() => { const ui = window.holdout; delete ui.game.s.structures.find((o) => o.id === 9901).doorShut; ui.game.onStructures?.(); });
  // How worn a shelter is shows on its walls, never as a number: not on the menu, nor on the bar while you work at it (#252). (The job here does nothing.)
  const chink = await page.evaluate(() => {
    const ui = window.holdout, g = ui.game, st = g.s.structures.find((o) => o.id === 9901), had = g.s.inv.moss; st.wear = 55; g.s.inv.moss = 3; ui.press('e');
    const menu = document.querySelector('#panel').textContent, row = [...document.querySelectorAll('#panel .mi .l')].map((l) => l.textContent).find((l) => /re-chink/.test(l)) ?? null;
    ui.closePanel(); ui.scene.runAction({ ...g.actionsHere().find((a) => a.id === 'upkeep'), run() {} }); const bar = document.querySelector('#pl').textContent;
    st.wear = 0; if (had === undefined) delete g.s.inv.moss; else g.s.inv.moss = had; return { row, bar, number: /% worn/.test(menu) };
  });
  say(chink.row === 'Clear the snow and re-chink with moss (3 moss)' && chink.bar.startsWith(chink.row) && !chink.number, 'a worn cabin is offered new chinking with no number for how worn it is (#252)', chink);
  await until(page, () => !window.holdout.scene.isBusy());
  // Every shader is a stop of a frame or more: what has been drawn once in a run doesn't have its own made again. (They're numbered as they're made.)
  // Other things may turn up meanwhile, a bird say, or what's made ahead of its time (ahead.ts), so it's the fewest of three more times that counts.
  const anew = await page.evaluate(() => {
    const ui = window.holdout, sc = ui.scene, me = ui.game.s, host = ui.phaser, R = sc.rides, end = R.stop; let made = 0; host.hold = true;
    const draw = () => { host.step(performance.now()); made = Math.max(made, ...host.renderer.info.programs.map((p) => p.id)); }, again = (go) => { draw(); go(); return Math.min(...[1, 2, 3].map(() => { const n = made; go(); return made - n; })); };
    const room = () => { sc.toggleInside(); draw(); sc.toggleInside(); draw(); };
    const visit = () => { R.start('boat'); R.stop = () => {}; R.people([{ x: me.x + 1, y: me.y, dx: 1, dy: 0, moving: false }], 0.03, 0); draw(); R.stop = end; R.stop(); draw(); };
    try { return { room: again(room), visit: again(visit) }; } finally { R.stop = end; host.hold = false; }
  });
  say(!anew.room && !anew.visit, 'going indoors again and another visit have no shader made anew', anew);
  await page.evaluate(() => { const g = window.holdout.game; g.s.structures = g.s.structures.filter((s) => s.id !== 9901); g.onStructures?.(); window.holdout.save(); });

  // #131: leaving a run mid-job: the job's end never lands on the run that's gone.
  const late = await page.evaluate(async () => {
    const ui = window.holdout, sc = ui.scene, r = ui.phaser.renderer; let ran = false;
    // Which shapes stay behind, for when too many do.
    const kept = new Map(); sc.scene.traverse((o) => { const q = o.geometry; if (!q || kept.has(q.uuid)) return; let n = ''; for (let p = o; p; p = p.parent) n = `${p.name || p.type}/${n}`; kept.set(q.uuid, `${n} ${q.type} ${q.attributes.position?.count}`); q.addEventListener('dispose', () => kept.delete(q.uuid)); });
    sc.runAction({ id: 'wait', label: 'A test job', minutes: 30, disabled: false, run() { ran = true; } });
    window.clearInterval(ui.hudTimer); ui.phaser.destroy(true); const left = { ...r.info.memory }; // (what it drew on is kept for the next run, so what it left there would stay)
    await new Promise((r) => setTimeout(r, 1500));
    return { ran, left, kept: [...kept.values()] };
  });
  say(!late.ran, "leaving a run in the middle of a job cancels the job's end (#131)");
  // Kept for the next run: the shapes everyone shares and the cloth's weave.
  say(late.left?.textures <= 1 && late.left.geometries <= 4, 'a run that ends frees its pictures and shapes (#157)', late);
  const heldNow = await page.evaluate(() => window.holdout.sound.unpacked());
  say(heldNow.n > 5 && heldNow.mb < 26, 'no more than some 20 MB of sound is unpacked at a time', heldNow);
  say(['figure', 'scans', 'sounds', ...LATER].every((n) => bins.has(n)), 'the shapes and sounds come as files of their own (#156)', [...bins]);

  // The save is this game's own, and opens again.
  const keys = await page.evaluate(() => Object.keys(localStorage));
  say(keys.some((k) => k.startsWith('holdout3d.save')) && !keys.some((k) => k.startsWith('holdout.save')), 'the save has its own slot, apart from the 2D game', keys);
  await page.evaluate(() => { const ui = window.holdout, g = ui.game; g.s.carcass = { x: g.tx + 1, y: g.ty, kcal: 160000, kind: 'moose' }; ui.save(); });
  await page.goto(URL3 + '?local=1'); await page.waitForSelector('#continue', { state: 'attached' });
  // How it looks as the world is made, and not after a while.
  const kill = await page.evaluate(() => new Promise((r) => {
    const end = Date.now() + 15000, look = () => { const k = window.holdout.scene?.camp?.kills[0]; if (k || Date.now() > end) r(k?.look ?? 'no kill'); else setTimeout(look, 10); };
    document.querySelector('#continue').click(); look();
  }));
  say(/true/.test(kill), 'a run you come back to opens with the kill by its camp in place (#243)', kill);
  await page.evaluate(() => { window.holdout.game.s.carcass = null; });
  say(await until(page, () => window.holdout.scene?.camera && document.querySelector('#day')?.textContent === 'Day 1'), 'the run carries on after a reload');
  if (v.hasTouch) await page.touchscreen.tap(5, 5); else await page.mouse.click(5, 5); // wakes the sound again

  // The graphics can be taken away (memory runs short, a driver restarts) and come back empty: the far trees, drawn once and kept, are drawn again.
  if (!touch) {
    const far = () => page.evaluate(() => { const r = window.holdout.phaser.renderer, t = window.holdout.scene.plants.kinds.get('spruce0').far.rt, px = new Uint16Array(t.width * t.height * 4); r.readRenderTargetPixels(t, 0, 0, t.width, t.height, px); return px.filter((q, i) => i % 4 === 3 && q > 0).length; });
    await until(page, () => window.holdout.scene.ready); const was = await far();
    const ran = await page.evaluate(async () => { const x = window.gpu = window.holdout.phaser.renderer.getContext().getExtension('WEBGL_lose_context'), rest = (ms) => new Promise((r) => setTimeout(r, ms)); x.loseContext(); await rest(200); const t = window.holdout.scene.now; await rest(600); return window.holdout.scene.now - t; });
    say(ran === 0, 'with the graphics gone the world waits', ran);
    await page.evaluate(() => window.gpu.restoreContext());
    await until(page, () => !window.holdout.phaser.renderer.getContext().isContextLost() && window.holdout.scene.ready, null, 60000);
    const now = await far(); say(was > 1000 && now === was, 'and once they are back so is the far forest', { was, now });
  }

  // Deep winter, then the end of the run.
  await page.evaluate(() => { const g = window.holdout.game; g.s.minute = 41 * 1440 + 12 * 60; g.s.checkinAt = g.s.minute + 9999; g.onDay?.(); });
  await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}${v.name}-winter.png` });
  // Its far country: the moose in their yard, seen from where they don't hear you yet, and the toboggan on its line behind you.
  await page.evaluate(() => {
    const g = window.holdout.game, y = window.holdout.scene.far.about().yard, W = g.world; g.s.minute = 56 * 1440 + 12 * 60; g.s.lastDay = 57; g.s.checkinAt = g.s.minute + 9999; g.s.inv.toboggan = 1; g.s.survivor.core = 98.6;
    let at = null; for (let j = -17; j <= 17; j++) for (let i = -17; i <= 17; i++) { const d = Math.hypot(i, j), a = y.x + i, b = y.y + j; if (d > 15 && d < 17 && a > 0 && b > 0 && a < W.w && b < W.h && g.canWalk(a, b) && !(g.objIndex.get(g.idx(a, b)) ?? []).length) at ??= [a, b]; }
    [g.s.x, g.s.y] = [at[0] + 0.5, at[1] + 0.5];
  });
  const country = await until(page, () => { const a = window.holdout.scene.far.about(); return a.moose.length && a.sled.how === 'behind' ? { moose: a.moose.length } : null; }, null, 60000);
  say(country, 'in deep winter there are moose in their yard and a toboggan behind you', await page.evaluate(() => { const h = window.holdout, a = h.scene.far.about(); return [a.moose.length, a.sled.how, h.game.day, h.game.s.x, h.game.s.y]; }));
  await page.screenshot({ path: `${OUT}${v.name}-yard.png` });
  await page.evaluate(() => { const g = window.holdout.game; g.s.survivor.warmth = 0; g.s.survivor.health = 0; g.s.survivor.bodyTemp = 80; for (let i = 0; i < 600 && !g.s.exit; i++) g.realTick(5, false); });
  const pick = await until(page, () => !!window.holdout.scene?.pick, null, 5000);
  if (say(pick, 'the medics come when your run ends', await page.evaluate(() => window.holdout.game?.s.survivor))) {
    await page.waitForTimeout(6000); await page.screenshot({ path: `${OUT}${v.name}-pickup.png` });
    say(await until(page, () => /day/i.test(document.querySelector('.screen')?.textContent ?? '') && document.querySelector('.screen').textContent.length > 60, null, 25000), 'and the end card shows how you did');
    say(await until(page, () => window.holdout.music.heard.at(-1) === 'end'), 'with the music of the end of a run', await page.evaluate(() => ({ heard: window.holdout.music.heard, ctx: window.holdout.sound.ctx?.state })));
  }
  await page.screenshot({ path: `${OUT}${v.name}-end.png` });
  say(!errors.length, 'no page errors', errors.slice(0, 4));
  await page.context().close();
}
if (!process.env.E2E_URL) { const dir = here + 'dist/assets/', fat = readdirSync(dir).filter((f) => f.endsWith('.js') && /[A-Za-z0-9+/]{20000}/.test(readFileSync(dir + f, 'latin1'))); say(!fat.length, 'no shapes or sounds are written into the scripts (#156)', fat); }
try { for (const v of VIEWS) await play(v); } catch (e) { failed++; console.error(e); } finally { await browser.close(); server?.kill(); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);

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
// CPU for the timing checks, to try them at CI's speed. Each pass plays a new practice map and says
// which; E2E_MAP=<code>:<drop> plays that one again.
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

// `node tests/e2e/smoke.mjs phone` (or laptop) plays just that one.
const VIEWPORTS = [
  { name: 'laptop', viewport: { width: 1280, height: 800 } },
  { name: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
].filter((v) => !process.argv[2] || v.name === process.argv[2]);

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
/**
 * Tap to act (#107-#110): a tree tap walks you there and fells that tree; taps while Pack is open or
 * while busy do nothing; a drag that starts on a tree walks without a menu; with two fires the far
 * one's menu comes only once you're at it; at night a tree out of sight can't be picked.
 */
/** #117: the create screen offers Standard and Wild in words only; a wild challenge's lobby says so. */
async function wildCheck(page, where) {
  await page.goto(new URL('?local=1', base).href);
  await page.click('#create');
  const mode = await until(page, () => { const f = document.querySelector('#cmode'); return f && !f.hidden ? f.innerText : null; }, null, 5000);
  if (mode && /Standard/.test(mode) && /Wild/.test(mode) && !/\d|%/.test(mode)) pass('create screen offers Standard or Wild, with no odds or numbers');
  else { fail(where, `create screen mode choice: ${JSON.stringify(mode)}`); return; }
  const std = await page.evaluate(() => document.querySelector('input[name=cmode][value=standard]')?.checked);
  if (std) pass('Standard is picked unless the host picks Wild'); else fail(where, 'Standard is not the default');
  await page.check('input[name=cmode][value=wild]');
  await page.click('#cgo');
  const tag = await until(page, () => document.querySelector('.wild-tag')?.textContent ?? null, null, 8000);
  if (tag === 'Wild: includes bad luck') pass('a wild challenge\'s lobby says "Wild: includes bad luck"');
  else fail(where, `wild lobby tag: ${JSON.stringify(tag)}`);
}

/** A lobby left open offers the run when the challenge starts, keeps the day notes being read open, and doesn't come back once you've left it. */
async function lobbyCheck(page, where) {
  await page.goto(new URL('?local=1', base).href);
  await page.click('#create');
  await page.click('#cgo');
  await page.fill('#pname', 'Ann');
  await page.click('#join');
  await page.waitForSelector('#play');
  /** Changes the pretend server's one challenge (this browser's newest) behind the page's back. */
  const server = (f) => page.evaluate((src) => {
    const code = new URLSearchParams(location.search).get('c'), db = JSON.parse(localStorage.getItem('holdout.localdb'));
    (0, eval)(src)(db.challenges[code], db.players[code], (db.events[code] ??= []));
    localStorage.setItem('holdout.localdb', JSON.stringify(db));
  }, `(${f})`);
  await server((c) => { c.startsAt = Date.now() + 2500; c.endsAt = c.startsAt + 7 * 864e5; c.blind = false; });
  await page.reload();
  await page.waitForSelector('#home');
  const early = !(await page.$('#play'));
  const play = await until(page, () => document.querySelector('#play')?.textContent ?? null, null, 9000);
  if (early && play === 'Fly in') pass('a lobby left open offers to fly in when the challenge starts'); else fail(where, `lobby at the start: early ${early}, then ${JSON.stringify(play)}`);

  await server((c, ps, evs) => {
    ps[0].status = 'medical'; ps[0].survivedMin = 900;
    ps.push({ ...ps[0], userId: 'bob', name: 'Bob', slot: 1, status: 'in', survivedMin: 2000 }, { ...ps[0], userId: 'cat', name: 'Cat', slot: 2, status: 'in', survivedMin: 2100 });
    for (const [userId, name] of [['bob', 'Bob'], ['cat', 'Cat']]) evs.push({ id: evs.length + 90, name, text: 'Day 1: a quiet day.', at: Date.now(), kind: 'day', userId });
  });
  await page.reload();
  await page.click('details.watch summary');
  await page.evaluate(() => window.dispatchEvent(new Event('holdout:verified'))); // the board is drawn again
  await page.waitForTimeout(1700);
  const open = await page.$$eval('details.watch', (ds) => ds.map((d) => d.open));
  if (open.length === 2 && open[0] && !open[1]) pass('day notes being read stay open when the board is drawn again'); else fail(where, `day notes after a redraw: ${JSON.stringify(open)}`);
  const left = await page.evaluate(async () => {
    const ui = window.holdout;
    void ui.showLobby(new URLSearchParams(location.search).get('c'));
    ui.showKit('somewhere', 0); // moved on before the server answered
    await new Promise((d) => setTimeout(d, 400));
    return !!document.querySelector('.kit-card');
  });
  if (left) pass('a lobby that loads too late stays away'); else fail(where, 'a lobby you had left came back over the next screen');
}

/**
 * Waits till the camera has stopped: 3 or more frames that move it under 0.3 px (a slow frame can't pass for a still one).
 * The box at the top is brought up to date and measured first. Left alone, a line that has to go from it ("In your A-frame",
 * once a check has cleared the camp away) goes up to a second later, and then near the map's top edge the view jumps by as
 * much as a tile: a tap aimed just before that lands beside the thing.
 */
async function camSettled(page) {
  await page.evaluate(() => { const ui = window.holdout; ui.refresh(); ui.insetsAt = -1e9; });
  const read = () => page.evaluate(() => { const sc = window.holdout.scene, w = sc.cameras.main.worldView; return { x: w.x, y: w.y, f: sc.game.loop.frame }; });
  let last = await read();
  for (let i = 0; i < 80; i++) {
    await page.waitForTimeout(100);
    const v = await read();
    if (v.f - last.f < 3) continue;
    if (Math.abs(v.x - last.x) < 0.3 && Math.abs(v.y - last.y) < 0.3) return true;
    last = v;
  }
  return false;
}

async function tapChecks(page, vp, where, key, clientOf, tapAt) {
  const settled = () => camSettled(page);
  const panelOf = () => page.evaluate(() => { const p = document.querySelector('#panel'); return p && !p.classList.contains('hidden') ? { cls: p.className, t: p.querySelector('h3')?.textContent ?? '', items: [...p.querySelectorAll('.mi .l')].map((x) => x.textContent) } : null; });
  await page.evaluate(() => { const g = window.holdout.game; g.s.minute = Math.floor(g.s.minute / 1440) * 1440 + 11 * 60; });
  await page.waitForTimeout(300);
  /** A tree in sight 2.5-7 tiles off whose trunk a tap lands on, a few pixels to any side of it too (something may lie at its foot), as a client point (or null). */
  const findTree = (skip = [], far = 7) => page.evaluate(([skip, far]) => {
    const sc = window.holdout.scene, g = window.holdout.game, cam = sc.cameras.main, cv = sc.game.canvas, r = cv.getBoundingClientRect(), v = cam.worldView;
    const client = (wx, wy) => ({ x: r.left + (wx - v.x) * cam.zoomX * (r.width / cv.width), y: r.top + (wy - v.y) * cam.zoomY * (r.height / cv.height) });
    const out = [];
    for (const o of g.world.objects) {
      if ((o.type !== 'spruce' && o.type !== 'birch') || g.amountOf(o) <= 0 || skip.includes(o.id)) continue;
      const d = Math.hypot(o.x + 0.5 - g.s.x, o.y + 0.5 - g.s.y);
      if (d < 2.5 || d > far) continue;
      const img = sc.objImages.get(o.id);
      if (!img || !img.visible || img.alpha < 0.9) continue;
      const b = img.getBounds();
      // At the foot, or else further up: in a thicket the next tree's crown stands before every foot (map raven-island-27:5).
      for (const up of [0.1, 0.2, 0.35, 0.5, 0.65]) {
        const c = client(b.centerX, b.bottom - b.height * up);
        if (c.x < 30 || c.x > r.width - 30 || c.y < 140 || c.y > r.height - 220) continue;
        const on = [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].every(([x, y]) => { const hit = sc.thingAt(c.x + x, c.y + y); return hit.kind === 'obj' && hit.id === o.id; });
        if (on) { out.push({ id: o.id, type: o.type, d, ...c }); break; }
      }
    }
    out.sort((a, b) => a.d - b.d);
    return out[0] ?? null;
  }, [skip, far]);

  // #118: in daylight, everything drawn within 6 tiles can be tapped: a tap on its foot picks something, never bare ground.
  const r118 = await page.evaluate(() => {
    const sc = window.holdout.scene, g = window.holdout.game, cam = sc.cameras.main, cv = sc.game.canvas, r = cv.getBoundingClientRect(), v = cam.worldView;
    const client = (wx, wy) => ({ x: r.left + (wx - v.x) * cam.zoomX * (r.width / cv.width), y: r.top + (wy - v.y) * cam.zoomY * (r.height / cv.height) });
    const kinds = ['spruce', 'birch', 'deadfall', 'bush', 'rocks', 'snag'];
    const out = { drawn: 0, missed: [] };
    for (const o of g.world.objects) {
      if (!kinds.includes(o.type) || g.amountOf(o) <= 0 || Math.hypot(o.x + 0.5 - g.s.x, o.y + 0.5 - g.s.y) > 6) continue;
      const img = sc.objImages.get(o.id);
      if (!img || !img.visible || img.alpha < 0.9) continue;
      const b = img.getBounds(), c = client(b.centerX, b.bottom - b.height * 0.1);
      if (c.x < 0 || c.y < 0 || c.x > r.width || c.y > r.height) continue;
      out.drawn++;
      const hit = sc.thingAt(c.x, c.y);
      if (hit.kind === 'spot') out.missed.push(`${o.type} at ${Math.hypot(o.x + 0.5 - g.s.x, o.y + 0.5 - g.s.y).toFixed(1)}`);
    }
    return out;
  });
  if (r118.drawn > 0 && !r118.missed.length) pass(`by day, all ${r118.drawn} things drawn within 6 tiles can be tapped`);
  else fail(where, `by day, drawn but untappable: ${JSON.stringify(r118)}`);

  // 0. #114: pick Fish (or the first job there is) from the Act menu: the menu that comes back says what came of it.
  await key('e');
  await page.waitForTimeout(300);
  const job = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#panel .mi[data-i]')];
    const i = rows.findIndex((b) => !b.disabled && /^Fish/.test(b.querySelector('.l')?.textContent ?? ''));
    const j = i >= 0 ? i : rows.findIndex((b) => !b.disabled);
    return j >= 0 ? { i: j, label: rows[j].querySelector('.l').textContent } : null;
  });
  if (job) {
    const b = (await page.$$('#panel .mi[data-i]'))[job.i];
    vp.hasTouch ? await b.tap() : await b.click();
    const res = await until(page, () => { const r = document.querySelector('#panel:not(.hidden) .result'); return r && !window.holdout.scene.isBusy() ? r.textContent : null; }, null, 10000);
    const logged = await page.evaluate(() => [...document.querySelectorAll('#log .entry')].map((e) => e.textContent).join(' | '));
    if (res && res.length > 3 && logged.includes(res.slice(0, 20))) pass(`"${job.label.slice(0, 30)}": the menu comes back with what happened ("${res.slice(0, 40)}...")`);
    else fail(where, `"${job.label}": no result in the reopened menu (${JSON.stringify(res)}; log: ${logged.slice(-200)})`);
  }
  await key('escape');
  await page.waitForTimeout(300);

  // 1. Tap a trunk: walk over, its menu, fell it, and that tree is the stump.
  // The map is a new one every run, and now and then the nearest tree stands across a creek (a tap never wades one, #107: it
  // says so and you stay) or round a bay. So it's the nearest one a tap sets you walking to, and the wait is as long as its way:
  // 4 s a tile, for CI's laptop pass draws 2 to 4 frames a second and each frame walks you a tenth of a second's worth at most.
  let tree = null, way = 0;
  for (const not = []; !tree && not.length < 8;) {
    await settled(); // or the picture has moved on by the time the tap lands: on the deadfall beside the trunk (map wolf-bay-31:11)
    const t = await findTree(not);
    if (!t) break;
    const f0 = await page.evaluate(() => window.holdout.scene.game.loop.frame);
    await tapAt(t);
    const set = await until(page, (f0) => { const sc = window.holdout.scene; return sc.game.loop.frame < f0 + 3 ? null : { tiles: sc.goal?.kind === 'obj' ? sc.goal.path.length : -1, open: !document.querySelector('#panel').classList.contains('hidden') }; }, f0, 6000);
    if (set && (set.open || set.tiles >= 0)) { tree = t; way = Math.max(0, set.tiles); }
    else { not.push(t.id); await page.evaluate(() => window.holdout.scene.cancelGoal()); } // (a tap that missed the trunk walks you to the spot)
  }
  if (!tree) { fail(where, 'tap checks: no tree in sight that a tap walks you to'); return; }
  const menu = await until(page, () => { const p = document.querySelector('#panel'); return p && !p.classList.contains('hidden') && /tree/i.test(p.querySelector('h3')?.textContent ?? '') ? [...p.querySelectorAll('.mi')].map((b) => b.querySelector('.l')?.textContent) : null; }, null, Math.max(8000, 4000 + 4000 * way));
  if (!menu) { fail(where, `tapping a ${tree.type} didn't open its menu: ${JSON.stringify(await panelOf())}`); return; }
  // The view settles a little between the aim and the tap, so in a thicket it can be the next tree that's tapped: from here on it's the one whose menu this is.
  Object.assign(tree, await page.evaluate(() => { const ui = window.holdout, o = ui.game.world.objects.find((x) => ui.focus?.kind === 'obj' && x.id === ui.focus.id); return { id: o?.id ?? -1, type: o?.type ?? 'nothing' }; }));
  const fellAt = menu.findIndex((l) => /^Fell/.test(l ?? ''));
  if (fellAt < 0) { fail(where, `the ${tree.type} menu has no Fell: ${JSON.stringify(menu)}`); return; }
  await page.waitForTimeout(350); // a menu takes no press in its first 0.3 s (MENU_SETTLE), and a quick machine gets here in half that
  const btn = (await page.$$('#panel .mi'))[fellAt];
  vp.hasTouch ? await btn.tap() : await btn.click();
  const felled = await until(page, (id) => { const g = window.holdout.game, o = g.world.objects.find((x) => x.id === id); return o && !window.holdout.scene.isBusy() && g.amountOf(o) <= 0 || null; }, tree.id, 12000);
  if (felled) pass(`tap a ${tree.type} → walk there → Fell → that ${tree.type} is a stump`); else fail(where, `the tapped ${tree.type} wasn't felled`);
  // #114: the menu that comes back shows what the job did, clear of the close button.
  const said = await until(page, () => {
    const r = document.querySelector('#panel:not(.hidden) .result'), x = document.querySelector('#panel .px');
    if (!r) return null;
    const a = r.getBoundingClientRect(), b = x.getBoundingClientRect();
    return { text: r.textContent, covered: !(b.bottom <= a.top || b.top >= a.bottom || b.right <= a.left || b.left >= a.right) };
  }, null, 5000);
  if (said && /Felled/.test(said.text) && !said.covered) pass(`the menu shows the job's result ("${said.text.slice(0, 50)}…")`); else fail(where, `no job result in the menu: ${JSON.stringify(said)}`);
  await key('escape');
  await page.waitForTimeout(600);

  // 2. With the Pack open, a tap on the map does nothing.
  const other = await findTree([tree.id], 10);
  await key('i');
  await page.waitForTimeout(300);
  if (other) {
    await tapAt(other);
    await page.waitForTimeout(500);
    const st = await page.evaluate(() => ({ goal: !!window.holdout.scene.goal, panel: document.querySelector('#panel').className }));
    if (!st.goal && /panel-pack/.test(st.panel)) pass('with the Pack open, a tap on a tree does nothing'); else fail(where, `tap with the Pack open: ${JSON.stringify(st)}`);
  } else console.log('  (no second tree in sight: Pack-open tap not tried)');
  await key('escape');
  await page.waitForTimeout(300);

  // 3. A 40 px drag that starts on a tree walks you, and opens no menu.
  const t3 = await findTree([tree.id], 10);
  if (t3) {
    const p0 = await page.evaluate(() => ({ x: window.holdout.game.s.x, y: window.holdout.game.s.y }));
    if (vp.hasTouch) {
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
      await touch('touchStart', t3.x, t3.y);
      for (let k = 1; k <= 8; k++) { await touch('touchMove', t3.x + k * 5, t3.y); await page.waitForTimeout(30); }
      await page.waitForTimeout(700);
      await touch('touchEnd');
      await cdp.detach();
    } else {
      await page.mouse.move(t3.x, t3.y); await page.mouse.down();
      await page.mouse.move(t3.x + 40, t3.y, { steps: 8 });
      await page.waitForTimeout(700);
      await page.mouse.up();
    }
    await page.waitForTimeout(400);
    const st = await page.evaluate((p0) => ({ moved: Math.hypot(window.holdout.game.s.x - p0.x, window.holdout.game.s.y - p0.y), panel: !document.querySelector('#panel').classList.contains('hidden'), goal: !!window.holdout.scene.goal }), p0);
    if (st.moved > 0.05 && !st.panel && !st.goal) pass(`a 40 px drag from a tree walks (${st.moved.toFixed(2)} tiles) and opens no menu`); else fail(where, `drag from a tree: ${JSON.stringify(st)}`);
  }

  // 4. While busy (a job's progress bar), a tap does nothing.
  const t4 = await findTree([tree.id], 10);
  const started = await page.evaluate(() => {
    const ui = window.holdout, a = ui.game.actionsHere().find((x) => !x.disabled && x.minutes >= 20 && x.id !== 'sleep');
    if (!a) return false;
    ui.run(a);
    return ui.scene.isBusy();
  });
  if (started && t4) {
    await tapAt(t4);
    await page.waitForTimeout(300);
    const st = await page.evaluate(() => ({ goal: !!window.holdout.scene.goal }));
    if (!st.goal) pass('a tap while you\'re busy does nothing'); else fail(where, 'a tap while busy set off a walk');
  }
  // (Let the job finish either way: taps are ignored until it does.)
  await until(page, () => !window.holdout.scene.isBusy() || null, null, 8000);
  await key('escape');
  await page.waitForTimeout(400);

  // 5. Two fires (#108): tap the far one and you walk to it before its menu opens.
  // (You're set down by them, on the nearest dry ground three tiles wide: beside a lake there may be none in your own row.)
  const spot = await page.evaluate(() => {
    const g = window.holdout.game, x0 = Math.floor(g.s.x), y0 = Math.floor(g.s.y), wide = [0, 1, 2];
    const dry = (x, y) => g.inBounds(x, y) && g.canWalk(x, y) && ![0, 1, 7].includes(g.tileAt(x, y)) && g.isExplored(x, y);
    const bare = (x, y) => !(g.objIndex.get(g.idx(x, y)) ?? []).some((o) => g.amountOf(o) > 0);
    let best = null;
    for (let y = y0 - 14; y <= y0 + 14; y++) for (let x = x0 - 14; x <= x0 + 14; x++) {
      if (!wide.every((i) => dry(x + i, y))) continue;
      const far = Math.hypot(x + 1 - x0, y - y0) + (wide.every((i) => bare(x + i, y)) ? 0 : 100); // (among trees only if there's nowhere else)
      if (!best || far < best.far) best = { x, y, far };
    }
    return best;
  });
  if (!spot) throw new Error('no dry ground three tiles wide within 14 tiles to set two fires on');
  await page.evaluate(({ x, y }) => {
    const ui = window.holdout, g = ui.game;
    // Only the two fires: the test cabin from earlier can stand right behind them and take the tap.
    ui.keptForFires = g.s.structures.filter((s) => s.id !== 9911 && s.id !== 9912);
    g.s.structures = [];
    g.s.structures.push({ id: 9911, type: 'campfire', x, y, progress: 99, built: true, fuel: 300, lastCheck: g.s.minute });
    g.s.structures.push({ id: 9912, type: 'campfire', x: x + 2, y, progress: 99, built: true, fuel: 300, lastCheck: g.s.minute });
    ui.scene.drawStructures();
    // Stand between them, nearer the first.
    g.s.x = x + 1.3; g.s.y = y + 0.5;
  }, spot);
  // (#120: the camera eases after the jump, 0.15 a frame; a fixed wait let it drift onto you or a tree.)
  await page.waitForTimeout(300);
  await settled();
  const far = await page.evaluate(() => { const b = window.holdout.scene.structById.get(9912).getBounds(); return { x: b.centerX, y: b.y + b.height * 0.5 }; });
  await tapAt(await clientOf(far.x, far.y));
  const fireMenu = await until(page, () => { const p = document.querySelector('#panel'); return p && !p.classList.contains('hidden') ? p.querySelector('h3')?.textContent : null; }, null, 6000);
  const at = await page.evaluate(() => {
    const g = window.holdout.game, d = (id) => { const f = g.s.structures.find((s) => s.id === id); return Math.hypot(g.s.x - f.x - 0.5, g.s.y - f.y - 0.5); };
    return { far: d(9912), near: d(9911) };
  });
  if (fireMenu === 'Campfire' && at.far < at.near) pass('two fires: tapping the far one walks you to it, then its menu opens'); else fail(where, `two fires: menu ${JSON.stringify(fireMenu)}, distances ${JSON.stringify(at)}`);
  // The menu shows no odds or percentages (#103, #107).
  const items = (await panelOf())?.items ?? [];
  if (!items.some((l) => /\d+\s?%|\b(good|fair|poor)\b/.test(l))) pass('the menu shows no odds or percentages'); else fail(where, `menu shows odds: ${JSON.stringify(items)}`);
  await key('escape');
  await page.evaluate(() => { const ui = window.holdout; ui.game.s.structures = ui.keptForFires ?? ui.game.s.structures.filter((s) => s.id !== 9911 && s.id !== 9912); delete ui.keptForFires; ui.scene.drawStructures(); });

  // 6. At midnight a tree out of sight can't be picked: no walk, no menu, no ring, no hand cursor (#109).
  await page.evaluate(() => { const g = window.holdout.game; g.s.minute = Math.floor(g.s.minute / 1440) * 1440 + 24 * 60 - 20; });
  await page.waitForTimeout(800);
  const dark = await page.evaluate(() => {
    const sc = window.holdout.scene, g = window.holdout.game, cam = sc.cameras.main, cv = sc.game.canvas, r = cv.getBoundingClientRect(), v = cam.worldView;
    for (const o of g.world.objects) {
      if ((o.type !== 'spruce' && o.type !== 'birch') || g.amountOf(o) <= 0 || sc.canSee(o.x, o.y)) continue;
      const img = sc.objImages.get(o.id);
      if (!img || !img.visible) continue;
      const b = img.getBounds();
      const c = { x: r.left + (b.centerX - v.x) * cam.zoomX * (r.width / cv.width), y: r.top + (b.bottom - b.height * 0.1 - v.y) * cam.zoomY * (r.height / cv.height) };
      // Aim where the ground under the finger is unknown too, so the tap can't fall through to a walk.
      const w = sc.worldAt(c.x, c.y), TS = 16;
      if (c.x > 30 && c.x < r.width - 30 && c.y > 140 && c.y < r.height - 220 && !g.isExplored(Math.floor(w.x / TS), Math.floor(w.y / TS)) && sc.thingAt(c.x, c.y).kind === 'spot') return { ...c, id: o.id };
    }
    return null;
  });
  if (dark) {
    if (!vp.hasTouch) {
      await page.mouse.move(dark.x, dark.y);
      await page.waitForTimeout(300);
      const cur = await page.evaluate(() => document.querySelector('#game-host').style.cursor);
      if (cur !== 'pointer') pass('at night, no hand cursor over a tree out of sight'); else fail(where, 'hand cursor over a tree out of sight');
    }
    await tapAt(dark);
    await page.waitForTimeout(500);
    const st = await page.evaluate(() => ({ goal: !!window.holdout.scene.goal, panel: !document.querySelector('#panel').classList.contains('hidden') }));
    if (!st.goal && !st.panel) pass('at night, a tap on a tree out of sight does nothing'); else fail(where, `night tap on an unseen tree: ${JSON.stringify(st)}`);
  } else console.log('  (no unseen tree on screen at night to try)');
  await page.evaluate(() => { const g = window.holdout.game; g.s.minute = Math.floor(g.s.minute / 1440) * 1440 + 12 * 60; });
  await page.waitForTimeout(300);
}

/**
 * Owner, Dec 25: the Act list in groups with what can't be done folded away, rows of its own that save taps
 * (a meal, a row of logs, the round of your traps), a question before a job that undoes work, and a tap on
 * the water. It makes its own camp (a low fire beside you, wood, food, water) and puts yours back at the end.
 */
async function menuChecks(page, vp, where, key, tapAt) {
  const ORDER = ['Right now', 'Fire', 'Food and drink', 'Water', 'Traps and lines', 'Trees and ground', 'Hunting', 'Camp and comfort', 'Pack up'];
  const WATER = ['drink-raw', 'fill', 'fish', 'icetest', 'shorehole', 'rechip', 'icehole'];
  const idle = (ms = 15000) => until(page, () => !window.holdout.scene.isBusy() && window.holdout.panel === 'actions', null, ms);
  const state = () => page.evaluate(() => { const s = window.holdout.game.s; return { inv: { ...s.inv }, fires: s.structures.filter((x) => x.type === 'campfire').map((x) => Math.round(x.fuel)) }; });
  const openList = async () => { await key('escape'); await page.waitForTimeout(200); await key('e'); await page.waitForTimeout(400); };
  /** A row of the open list, by how its label starts: where to press it, where it sits in the menu, and its number. `lift` scrolls it to the middle of the menu, or to its bottom edge ('low'). */
  const rowAt = (start, lift = true) => page.evaluate(([start, lift]) => {
    const p = document.querySelector('#panel'), b = [...p.querySelectorAll('.mi')].find((x) => (x.querySelector('.l')?.textContent ?? '').startsWith(start));
    if (!b) return null;
    if (lift === 'low') p.scrollTop += b.getBoundingClientRect().bottom - p.getBoundingClientRect().top - p.clientHeight + 2;
    else if (lift) p.scrollTop += b.getBoundingClientRect().top - p.getBoundingClientRect().top - p.clientHeight * 0.45;
    const r = b.getBoundingClientRect(), pr = p.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top - pr.top, shown: r.top >= pr.top && r.bottom <= pr.bottom, room: p.scrollHeight - p.clientHeight, k: b.querySelector('.k')?.textContent ?? '', label: b.querySelector('.l').textContent, off: b.disabled };
  }, [start, lift]);
  /** Press it as a player would: the menu has to have been up a moment first (see guardMenus). */
  const pressRow = async (start, lift) => { const r = await rowAt(start, lift); if (!r) return null; await page.waitForTimeout(350); await tapAt(r); return r; };
  const pressIn = async (sel) => { const c = await page.evaluate((q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; }, sel); if (c) await tapAt(c); return !!c; };
  const done = async (ms) => { await page.waitForTimeout(250); const ok = await idle(ms); await page.waitForTimeout(300); return ok; };
  /** Dry ground you know and can walk to, by steps from where you stand (up to 8), nearest first; `free`: nothing grows on it. */
  const ground = () => page.evaluate(() => {
    const g = window.holdout.game, x0 = Math.floor(g.s.x), y0 = Math.floor(g.s.y);
    const ok = (x, y) => g.inBounds(x, y) && g.canWalk(x, y) && ![0, 1, 7].includes(g.tileAt(x, y)) && g.isExplored(x, y);
    const steps = new Map([[`${x0},${y0}`, 0]]), todo = [[x0, y0]], out = [];
    while (todo.length) {
      const [x, y] = todo.shift(), d = steps.get(`${x},${y}`);
      if (d >= 8) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (steps.has(`${nx},${ny}`) || !ok(nx, ny)) continue;
        steps.set(`${nx},${ny}`, d + 1);
        todo.push([nx, ny]);
        out.push({ x: nx, y: ny, d: d + 1, free: !(g.objIndex.get(g.idx(nx, ny)) ?? []).some((o) => g.amountOf(o) > 0) && !g.s.structures.some((st) => st.x === nx && st.y === ny) });
      }
    }
    return out;
  });

  await key('escape');
  await page.evaluate(() => {
    const ui = window.holdout, g = ui.game, s = g.s, x = Math.floor(s.x), y = Math.floor(s.y);
    ui.keptForMenu = { structures: s.structures, inv: { ...s.inv }, stomach: s.survivor.stomach, holes: [...s.iceHoles] };
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => g.canWalk(x + a, y + b)) ?? [1, 0];
    s.structures = [{ id: 9931, type: 'campfire', x: x + dx, y: y + dy, progress: 99, built: true, fuel: 200, lastCheck: s.minute }];
    // (Nothing but this to carry: with a fish caught and a spruce felled on the way here, and a loon in sight by the lake, the list had
    // nine other rows first and no number was left for the drink below.)
    for (const k of Object.keys(s.inv)) delete s.inv[k];
    Object.assign(s.inv, { log: 8, water: 3, fish_cooked: 1200, berries: 300 });
    s.survivor.stomach = Math.min(s.survivor.stomach, 300);
    ui.scene.drawStructures();
  });

  // 1. One list, in groups, always in the same order; the fire's own group says how the fire is doing.
  await openList();
  const list = await page.evaluate(() => {
    const p = document.querySelector('#panel');
    return { heads: [...p.querySelectorAll('.gh')].map((h) => h.textContent), says: p.querySelector('.says')?.textContent ?? '', rows: [...p.querySelectorAll('.mi[data-key]')].map((b) => b.dataset.key) };
  });
  const inOrder = list.heads.every((h, i) => ORDER.includes(h) && (i === 0 || ORDER.indexOf(h) > ORDER.indexOf(list.heads[i - 1])));
  if (inOrder && ['Fire', 'Food and drink', 'Pack up'].every((h) => list.heads.includes(h)) && list.heads.at(-1) === 'Pack up') pass(`the Act list is in groups, in their fixed order (${list.heads.join(', ')})`);
  else fail(where, `the Act list's groups: ${JSON.stringify(list)}`);
  if (list.says.length > 8 && !/\d/.test(list.says)) pass(`the fire's group says how the fire is doing, in words ("${list.says}")`); else fail(where, `the fire's line in the list: ${JSON.stringify(list.says)}`);

  // 2. A meal from the list: what it did shows at the top, and the row is still where your finger is.
  const had = await state();
  const eat = await pressRow('Eat cooked fish');
  await done();
  const eat2 = await rowAt('Eat cooked fish', false);
  const said = await page.evaluate(() => {
    const p = document.querySelector('#panel'), r = p.querySelector('.result'), x = p.querySelector('.px');
    if (!r) return null;
    const a = r.getBoundingClientRect(), b = x.getBoundingClientRect(), pr = p.getBoundingClientRect();
    return { text: r.textContent, shown: a.top >= pr.top - 1 && a.bottom <= pr.bottom + 1, covered: !(b.bottom <= a.top || b.top >= a.bottom || b.right <= a.left || b.left >= a.right) };
  });
  const ate = had.inv.fish_cooked - (await state()).inv.fish_cooked;
  if (eat && ate > 0 && said && /^Ate /.test(said.text) && said.shown && !said.covered) pass(`a meal from the list: "${said.text}" shows at the top of the menu, clear of the close button`);
  else fail(where, `a meal from the list: ${JSON.stringify({ eat, ate, said })}`);
  const scrolls = !!eat && eat.room >= 80;
  if (eat && eat2 && eat2.shown && eat2.k === eat.k && (!scrolls || Math.abs(eat2.top - eat.top) <= 3)) pass(scrolls ? `the list comes back with the row where it was (${Math.abs(eat2.top - eat.top).toFixed(1)} px off) and its number unchanged` : 'the list comes back with the row in sight and its number unchanged');
  else fail(where, `the list lost its place after a job: ${JSON.stringify({ before: eat, after: eat2 })}`);
  // Its number key still means that row after the job (the numbers used to move as rows came and went).
  if (!vp.hasTouch) {
    const drink = await rowAt('Drink clean water', false), w0 = (await state()).inv.water;
    if (drink?.k) {
      await page.keyboard.press(drink.k);
      await done();
      const w1 = (await state()).inv.water, k1 = (await rowAt('Drink clean water', false))?.k;
      if (w1 === w0 - 1 && k1 === drink.k) pass(`number key ${drink.k} drinks, and is still that row's key afterwards`); else fail(where, `number key ${drink.k} on "Drink clean water": water ${w0} → ${w1}, key now ${JSON.stringify(k1)}`);
    } else fail(where, `"Drink clean water" has no number key: ${JSON.stringify(drink)}`);
  }

  // The close button stays on top with a result showing, wherever the list is scrolled to (at its top the menu's
  // title once lay over the button and took its presses), and one press of it shuts the menu.
  {
    const x = await page.evaluate(() => {
      const p = document.querySelector('#panel');
      const on = () => { const b = p.querySelector('.px').getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, e = document.elementFromPoint(x, y); return { x, y, on: e?.closest('.px') ? 'the close button' : `${e?.tagName}.${e?.className}` }; };
      const scrolled = { ...on(), by: p.scrollTop };
      p.scrollTop = 0;
      return { scrolled, ...on(), result: !!p.querySelector('.result') };
    });
    await page.waitForTimeout(350);
    await tapAt(x);
    const shut = await until(page, () => window.holdout.panel === null, null, 2000);
    if (x.result && x.on === 'the close button' && x.scrolled.on === 'the close button' && shut) pass('with a result showing, the close button is on top of the list and of its title, and one press of it shuts the menu');
    else fail(where, `the close button after a job: ${JSON.stringify({ ...x, shut: !!shut })}`);
    if (!shut) await key('escape');
  }

  // 3. A touchscreen laptop: the list is laid out for the mouse until a finger comes down, and then its rows
  // grow under that finger. The tap must do the row it was pressed on or nothing, never a neighbour.
  if (vp.hasTouch) {
    await page.evaluate(() => { window.holdout.game.s.survivor.stomach = 300; });
    await openList();
    const h3 = await page.evaluate(() => { const r = document.querySelector('#panel h3').getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; });
    await page.mouse.click(h3.x, h3.y);
    await page.waitForTimeout(150);
    const b0 = await state(), row = await rowAt('Eat berries');
    await page.waitForTimeout(350);
    if (row) await page.touchscreen.tap(row.x, row.y);
    await page.waitForTimeout(500);
    await idle();
    await page.waitForTimeout(300);
    const b1 = await state();
    const changed = (a, b) => Object.keys({ ...a.inv, ...b.inv }).filter((k) => (a.inv[k] ?? 0) !== (b.inv[k] ?? 0));
    const diff = changed(b0, b1);
    if (row && !diff.length) {
      // Nothing happened: the row had moved from under the finger. The next tap finds it.
      const b = await pressRow('Eat berries');
      await done();
      const d2 = changed(b1, await state());
      if (b && d2.length === 1 && d2[0] === 'berries') pass('a first touch after the mouse does nothing when the rows shift under it, and the next tap does that row');
      else fail(where, `after a touch that did nothing, the next tap on "Eat berries" changed ${JSON.stringify(d2)}`);
    } else if (row && diff.length === 1 && diff[0] === 'berries') pass('a first touch after the mouse does the row it was pressed on');
    else fail(where, `a first touch after the mouse on "Eat berries" changed ${JSON.stringify(diff)} (another row's job)`);
  }

  // 4. "Build the fire up": one tap for a row of logs, each one the game's own "Add a log".
  await openList();
  const f0 = await state();
  const feed = await pressRow('Build the fire up');
  await done(45000);
  const f1 = await state(), fed = await page.evaluate(() => [...document.querySelectorAll('#panel .result .entry')].map((e) => e.textContent));
  const used = f0.inv.log - f1.inv.log, m = /^You put (a log|\d+ logs) on\. (\D+)$/.exec(fed.at(-1) ?? ''), told = m ? (m[1] === 'a log' ? 1 : parseInt(m[1], 10)) : -1;
  // (One log in a hundred rolls and burns your hand, and the row of logs rightly stops there.)
  const burned = fed.some((t) => /burned your hand/.test(t));
  // (Heaped is past 865. It is read a moment after the last log went on, and the fire has burned a little by then.)
  if (feed && told === used && (burned ? used >= 1 : used >= 2 && (f1.fires[0] > 825 || f1.inv.log === 0))) pass(`"Build the fire up" put ${used} log${used === 1 ? '' : 's'} on in one tap${burned ? ' (and stopped at a burned hand)' : ''}, and says how the fire is now ("${m[2]}")`);
  else fail(where, `"Build the fire up": ${JSON.stringify({ feed, used, fed, fire: f1.fires, logs: f1.inv.log })}`);

  // 5. Opened afresh, what can't be done now is folded into one line at the bottom, each row with why.
  // (A fire heaped full, with logs and sticks in hand: three rows that can't be done, whatever else there is.)
  await key('escape');
  await page.evaluate(() => { const s = window.holdout.game.s; s.structures.find((x) => x.id === 9931).fuel = 900; Object.assign(s.inv, { log: 5, stick: 2 }); });
  await openList();
  const fold = await page.evaluate(() => {
    const p = document.querySelector('#panel'), d = p.querySelector('details.cant');
    return { greyInSight: [...p.querySelectorAll('.mi:disabled')].filter((b) => !b.closest('details')).length, n: d?.querySelectorAll('.mi:disabled').length ?? 0, live: d?.querySelectorAll('.mi:not(:disabled)').length ?? 0,
      title: d?.querySelector('summary')?.textContent ?? null, open: !!d?.open, last: !!d && !d.nextElementSibling?.matches('.menu, details'), why: [...(d?.querySelectorAll('.mi .m') ?? [])].map((x) => x.textContent.trim()) };
  });
  if (fold.n >= 3 && !fold.greyInSight && !fold.live && fold.title === `Can't be done now (${fold.n})` && !fold.open && fold.last && fold.why.every((w) => w.length > 5)) pass(`what can't be done is folded away at the bottom ("${fold.title}"), each row with why`);
  else fail(where, `the fold of rows that can't be done: ${JSON.stringify(fold)}`);

  // 6. A job that undoes work asks first, under its own row. No leaves everything as it was; yes does it.
  const fires = async () => (await state()).fires.length;
  const answer = async (yes) => { await page.waitForTimeout(400); if (vp.hasTouch) await pressIn(yes ? '#panel [data-yes]' : '#panel [data-no]'); else await page.keyboard.press(yes ? 'y' : 'n'); await page.waitForTimeout(400); };
  // (Pressed right at the bottom edge of the menu: the question comes up under the row, and has to be brought into sight.)
  const out = await pressRow('Put the fire out', 'low');
  await page.waitForTimeout(400);
  const q1 = await page.evaluate(() => {
    const p = document.querySelector('#panel'), q = p.querySelector('.confirm.ask'), r = q?.getBoundingClientRect(), pr = p.getBoundingClientRect(), on = document.activeElement, said = document.getElementById(on?.getAttribute('aria-describedby') ?? '');
    return { text: q?.querySelector('p')?.textContent ?? null, yes: q?.querySelector('[data-yes]')?.innerText ?? null, no: q?.querySelector('[data-no]')?.innerText ?? null, busy: window.holdout.scene.isBusy(),
      inSight: !!r && r.top >= pr.top - 1 && r.bottom <= pr.top + p.clientHeight + 1, focus: on?.matches('#panel [data-no]') ?? false, readOut: said?.textContent ?? null };
  });
  const n1 = await fires();
  await answer(false);
  const q2 = await page.evaluate(() => ({ asking: !!document.querySelector('#panel .confirm.ask'), panel: window.holdout.panel, focus: document.activeElement?.closest('#panel .mi')?.querySelector('.l')?.textContent ?? null }));
  const n2 = await fires(), hint = (k) => (vp.hasTouch ? '' : ` (${k})`); // the keys that answer, where there are keys
  if (out && /^Put this fire out\?/.test(q1.text ?? '') && q1.yes === `Yes, put it out${hint('Y')}` && q1.no === `Leave it burning${hint('N')}` && !q1.busy && n1 === 1 && !q2.asking && q2.panel === 'actions' && n2 === 1) pass(`"Put the fire out" asks first, and "Leave it burning${hint('N')}" leaves it burning`);
  else fail(where, `"Put the fire out" should ask first: ${JSON.stringify({ out, q1, n1, q2, n2 })}`);
  if (q1.inSight && q1.focus && q1.readOut === q1.text && /^Put the fire out/.test(q2.focus ?? '')) pass('the question comes into sight below the last row, a screen reader or the Tab key starts on its "no", and its row has the focus again after');
  else fail(where, `the question's place: ${JSON.stringify({ q1, q2 })}`);
  await pressRow('Put the fire out');
  await answer(true);
  await done();
  const n3 = await fires();
  if (n3 === 0) pass('and its "Yes, put it out" puts it out'); else fail(where, `"Yes, put it out" left ${n3} fire(s)`);

  // 7. The round: two snares due a look, one a few steps off (torn apart, which the list doesn't know) and one beyond it. One
  // tap walks to the first, says what is left of it, and goes on to check the second.
  await key('escape');
  const spots = (await ground()).filter((t) => t.free);
  const first = spots.find((t) => t.d >= 3), second = first && spots.filter((t) => t.d >= 6 && Math.hypot(t.x - first.x, t.y - first.y) >= 3).at(-1);
  const laid = !second ? null : await page.evaluate(([a, b]) => {
    const ui = window.holdout, g = ui.game, s = g.s, x = Math.floor(s.x), y = Math.floor(s.y);
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([i, j]) => g.canWalk(x + i, y + j)) ?? [1, 0];
    s.structures = [{ id: 9941, type: 'snare', x: a.x, y: a.y, progress: 99, built: true, fuel: 0, lastCheck: s.minute - 800, result: 'lost' }, { id: 9942, type: 'snare', x: b.x, y: b.y, progress: 99, built: true, fuel: 0, lastCheck: s.minute - 800 },
      { id: 9943, type: 'campfire', x: x + dx, y: y + dy, progress: 99, built: true, fuel: 400, lastCheck: s.minute }];
    ui.scene.drawStructures();
    return { a, b, minute: s.minute };
  }, [first, second]);
  if (laid) {
    // Due a look, the round is offered with the traps' own rows in the whole list, and in the fire's own menu too (the day starts there).
    const offered = () => page.evaluate(() => {
      const p = document.querySelector('#panel'), row = [...p.querySelectorAll('.mi')].find((b) => /^Walk your round/.test(b.querySelector('.l')?.textContent ?? ''));
      let h = row ?? null;
      while (h && !h.matches('.gh')) h = h.previousElementSibling; // the heading its row comes under
      return { title: p.querySelector('h3')?.textContent, row: row?.querySelector('.l').textContent ?? null, off: row?.disabled ?? null, group: h?.textContent ?? null };
    });
    await page.evaluate(() => window.holdout.openFor({ kind: 'st', id: 9943 }));
    await page.waitForTimeout(300);
    const atFire = await offered();
    await openList();
    const inList = await offered();
    if ([atFire, inList].every((h) => h.row === 'Walk your round: 2 snares' && h.off === false && h.group === 'Traps and lines') && atFire.title === 'Campfire' && inList.title !== 'Campfire') pass('due a look, the round is offered under "Traps and lines", in the list and in the fire\'s own menu');
    else fail(where, `where the round is offered: ${JSON.stringify({ atFire, inList })}`);
    const round = await pressRow('Walk your round');
    await page.waitForTimeout(400);
    const end = await until(page, () => {
      const ui = window.holdout, g = ui.game;
      if (ui.round || ui.panel !== 'actions' || ui.scene.isBusy()) return null;
      const st = (id) => g.s.structures.find((x) => x.id === id);
      return { title: document.querySelector('#panel h3')?.textContent, said: [...document.querySelectorAll('#panel .result .entry')].map((e) => ({ text: e.textContent, tone: e.className.replace('entry', '').trim() })), a: st(9941)?.lastCheck ?? null, b: st(9942)?.lastCheck ?? null, x: g.s.x, y: g.s.y };
    }, null, 60000);
    const looked = (t) => t === null || t >= laid.minute; // looked at (or gone: a snare can be carried off)
    const wreck = !!end && end.said.findIndex((e) => /^The snare is torn apart/.test(e.text));
    if (round?.label === 'Walk your round: 2 snares' && end && wreck === 0 && looked(end.b) && end.said.length >= 2) pass(`"${round.label}": one tap walked to the first ("${end.said[0].text.slice(0, 27)}...") and on to the next, and checked it ("${end.said[1].text.slice(0, 50)}")`);
    else fail(where, `the round of your traps: ${JSON.stringify({ round, end, laid })}`);

    // The round is off, without a word, as soon as you do something else: go to bed, or into your shelter. And while the
    // medics have hold of you it doesn't set off, nor call a snare out of reach.
    await key('escape');
    const off = (await ground()).filter((t) => t.free && t.d >= 4).at(-1);
    const start = () => page.evaluate((at) => {
      const ui = window.holdout, g = ui.game, s = g.s;
      ui.closePanel();
      s.structures = [{ id: 9944, type: 'aframe', x: Math.floor(s.x), y: Math.floor(s.y), progress: 999, built: true, fuel: 0, lastCheck: s.minute, wear: 0 }, { id: 9945, type: 'snare', x: at.x, y: at.y, progress: 99, built: true, fuel: 0, lastCheck: s.minute - 800 }];
      ui.scene.drawStructures();
      const said = document.querySelectorAll('#log .entry').length;
      ui.startRound();
      return { going: !!ui.round && !!ui.scene.goal, said };
    }, off);
    const now = () => page.evaluate(() => { const ui = window.holdout, g = ui.game; return { round: !!ui.round, goal: !!ui.scene.goal, panel: ui.panel, inside: !!ui.scene.inside, x: g.s.x, y: g.s.y, cant: [...document.querySelectorAll('#log .entry')].some((e) => /^You can't get to/.test(e.textContent)), looked: g.s.structures.find((x) => x.id === 9945).lastCheck }; });
    if (off) {
      const s1 = await start();
      await key('z');
      const z = await now();
      await key('escape');
      await page.waitForTimeout(700);
      const z2 = await now();
      if (s1.going && z.panel === 'sleep' && !z.round && !z.goal && !z2.goal && Math.hypot(z2.x - z.x, z2.y - z.y) < 0.05) pass('going to bed ends the round: you don\'t walk on when you close the card'); else fail(where, `the round and the Sleep card: ${JSON.stringify({ s1, z, z2 })}`);
      const s2 = await start();
      await key('g');
      const in1 = await now();
      await page.waitForTimeout(1500);
      await key('g');
      await page.waitForTimeout(700);
      const in2 = await now();
      if (s2.going && in1.inside && !in1.round && !in1.goal && !in2.inside && !in2.goal && !in2.cant) pass('going into your shelter ends the round: nothing is out of reach, and you don\'t walk on when you come out'); else fail(where, `the round and your shelter: ${JSON.stringify({ s2, in1, in2 })}`);
      const held = await page.evaluate(() => { const ui = window.holdout, sc = ui.scene; sc.medicHold = () => true; ui.startRound(); const r = { round: !!ui.round, goal: !!sc.goal, panel: ui.panel }; delete sc.medicHold; return r; });
      const h2 = await now();
      if (!held.round && !held.goal && held.panel === 'actions' && !h2.cant) pass('while the medics have hold of you the round doesn\'t set off, and nothing is called out of reach'); else fail(where, `the round while the medics hold you: ${JSON.stringify({ held, h2 })}`);
    } else fail(where, 'no free ground 4 steps off to set a snare on');
  } else fail(where, `no ground near by to set two snares on for the round (${spots.length} free tiles in reach)`);
  await key('escape');
  await page.evaluate(() => { const ui = window.holdout; ui.game.s.structures = []; ui.scene.drawStructures(); });

  // 8. In winter the water is at your ice holes: a tap on one walks you to its edge and opens the water's own
  // menu. (The lake is open this early, so the hole is cut in dry ground: the walk and the menu are the same.)
  await page.waitForTimeout(300);
  await camSettled(page);
  // Where a tile is on the screen, or null if there's anything but it to tap there. The view goes on easing by a few
  // pixels after you stop, so there has to be clear ground all round the middle too, or a tree's edge gets the tap.
  await page.evaluate(() => {
    const TS = 16;
    window.clearTile = (x, y) => {
      const sc = window.holdout.scene, cam = sc.cameras.main, cv = sc.game.canvas, r = cv.getBoundingClientRect(), v = cam.worldView;
      const c = { x: r.left + ((x + 0.5) * TS - v.x) * cam.zoomX * (r.width / cv.width), y: r.top + ((y + 0.5) * TS - v.y) * cam.zoomY * (r.height / cv.height) };
      if (c.x < 30 || c.x > r.width - 30 || c.y < 140 || c.y > r.height - 220) return null;
      const spot = (dx, dy) => { const h = sc.thingAt(c.x + dx, c.y + dy); return h.kind === 'spot' ? h.at : null; };
      const at = spot(0, 0);
      return at && Math.floor(at.x) === x && Math.floor(at.y) === y && [[-6, 0], [6, 0], [0, -6], [0, 6]].every(([a, b]) => spot(a, b)) ? c : null;
    };
  });
  const hole = await page.evaluate((tiles) => {
    const ui = window.holdout, g = ui.game;
    // In thick woods there may be no such spot: then what stands over one comes down first.
    const cleared = (t) => {
      for (const o of g.world.objects) if (Math.abs(o.x - t.x) <= 3 && o.y >= t.y - 1 && o.y <= t.y + 6 && g.amountOf(o) > 0) { g.s.objAmount[o.id] = 0; g.onObjects?.(o.id); }
      return window.clearTile(t.x, t.y);
    };
    const t = tiles.find((t) => window.clearTile(t.x, t.y)) ?? tiles.find(cleared);
    if (!t) return null;
    g.s.iceHoles.push(g.idx(t.x, t.y));
    ui.scene.drawStructures();
    return t;
  }, (await ground()).filter((t) => t.free && t.d >= 3 && t.d <= 6));
  if (hole) {
    // (A tap on bare ground only walks: a menu at the end of the walk is the hole's doing.)
    hole.c = await page.evaluate(([x, y]) => window.clearTile(x, y), [hole.x, hole.y]);
    if (hole.c) await tapAt(hole.c);
    const menu = await until(page, () => { const p = document.querySelector('#panel'); return p && !p.classList.contains('hidden') ? { title: p.querySelector('h3')?.textContent, keys: [...p.querySelectorAll('.mi[data-key]')].map((b) => b.dataset.key) } : null; }, null, 20000);
    const off = await page.evaluate(([x, y]) => Math.hypot(window.holdout.game.s.x - x - 0.5, window.holdout.game.s.y - y - 0.5), [hole.x, hole.y]);
    const waters = !!menu && menu.keys.length > 0 && menu.keys.every((k) => k === 'ui:drink' || WATER.includes(k.split(':')[0]));
    if (menu?.title === 'Ice hole' && waters && off <= 1.6 && off >= 0.4) pass(`a tap on an ice hole ${hole.d} steps off walks you to its edge (${off.toFixed(1)} tiles from its middle) and opens the water's own menu`);
    else fail(where, `a tap on an ice hole: ${JSON.stringify({ menu, off, hole })}`);
  } else fail(where, 'no open ground in sight to cut a test ice hole in');
  await key('escape');
  await page.evaluate(() => { const ui = window.holdout; ui.game.s.iceHoles = [...ui.keptForMenu.holes]; ui.scene.drawStructures(); });

  // 9. A tap on open water: you walk to the bank, and the menu there is the water's. (It used to say "You can't get there from here.")
  await page.waitForTimeout(300);
  const water = async () => page.evaluate(() => {
    const g = window.holdout.game, out = [];
    for (let y = Math.floor(g.s.y) - 14; y <= Math.floor(g.s.y) + 14; y++) for (let x = Math.floor(g.s.x) - 14; x <= Math.floor(g.s.x) + 14; x++) {
      if (!g.inBounds(x, y) || ![0, 1].includes(g.tileAt(x, y))) continue;
      const d = Math.hypot(x + 0.5 - g.s.x, y + 0.5 - g.s.y);
      if (d < 3 || d > 12) continue;
      const c = window.clearTile(x, y);
      if (c) out.push({ x, y, d, c });
    }
    return out.sort((a, b) => a.d - b.d)[0] ?? null;
  });
  const frozen = await page.evaluate(() => window.holdout.game.lakeFrozen());
  // Stand a few steps back from the shore first (3 to 5 tiles from the lake), so that there is a walk to make.
  // From some of them trees, or the box at the top, hide all the water there is to tap: then from the next one, a little way off.
  const banks = frozen ? [] : await page.evaluate(() => {
    const g = window.holdout.game, x0 = Math.floor(g.s.x), y0 = Math.floor(g.s.y);
    const land = (x, y) => g.inBounds(x, y) && g.canWalk(x, y) && ![0, 1, 7].includes(g.tileAt(x, y));
    const lakeBy = (x, y) => { let w = 1e9; for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) if (g.inBounds(x + a, y + b) && [0, 1].includes(g.tileAt(x + a, y + b))) w = Math.min(w, Math.hypot(a, b)); return w; };
    const out = [];
    for (let r = 0; r < 70; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = x0 + dx, y = y0 + dy, w = land(x, y) ? lakeBy(x, y) : 0;
      if (w >= 3 && w <= 5 && out.every((o) => Math.hypot(o.x - x, o.y - y) >= 3)) { out.push({ x, y, w }); if (out.length === 12) return out; }
    }
    return out;
  });
  let back = null, lake = null;
  for (const spot of banks) {
    back = spot; await page.evaluate(({ x, y }) => { const g = window.holdout.game; g.s.x = x + 0.5; g.s.y = y + 0.5; }, spot);
    await page.waitForTimeout(600); await camSettled(page); if ((lake = await water())) break;
  }
  if (lake) {
    const from = await page.evaluate(() => ({ x: window.holdout.game.s.x, y: window.holdout.game.s.y }));
    await tapAt(lake.c);
    const menu = await until(page, () => { const p = document.querySelector('#panel'), g = window.holdout.game; return p && !p.classList.contains('hidden') ? { title: p.querySelector('h3')?.textContent, keys: [...p.querySelectorAll('.mi[data-key]')].map((b) => b.dataset.key), near: !!g.waterNear(), x: g.s.x, y: g.s.y } : null; }, null, 30000);
    const waters = !!menu && menu.keys.some((k) => k.startsWith('drink-raw')) && menu.keys.every((k) => k === 'ui:drink' || WATER.includes(k.split(':')[0]));
    const said = await page.evaluate(() => [...document.querySelectorAll('#log .entry')].slice(-2).map((e) => e.textContent).join(' | '));
    const walked = menu ? Math.hypot(menu.x - from.x, menu.y - from.y) : 0;
    if (menu?.title === 'Lake' && menu.near && waters && walked >= 1 && !/can't get there/i.test(said)) pass(`a tap on the lake ${lake.d.toFixed(0)} tiles off walks you ${walked.toFixed(1)} tiles to the bank and opens the water's own menu`);
    else fail(where, `a tap on the lake: ${JSON.stringify({ menu, walked, said, lake, back })}`);
    // And the one-tap hint, standing at the water, never names a drink of unboiled water.
    await key('escape');
    const hint = await until(page, () => { const t = document.querySelector('#prompt')?.textContent ?? ''; return t.length ? t : null; }, null, 5000);
    if (hint && !/Drink straight/i.test(hint)) pass(`at the water the one-tap hint is not the raw drink ("${hint.trim().slice(0, 60)}")`); else fail(where, `the one-tap hint at the water: ${JSON.stringify(hint)}`);
  } else if (frozen) console.log('  (the lake is frozen: the open-water tap not tried)');
  else fail(where, `no lake water in sight to tap from a few steps back from the shore: ${JSON.stringify(banks)}`);

  await key('escape');
  await page.evaluate(() => {
    const ui = window.holdout, s = ui.game.s, k = ui.keptForMenu;
    s.structures = k.structures; s.survivor.stomach = k.stomach; s.iceHoles = k.holes;
    for (const key of Object.keys(s.inv)) delete s.inv[key];
    Object.assign(s.inv, k.inv);
    delete ui.keptForMenu;
    ui.scene.drawStructures();
  });
  await page.waitForTimeout(300);
}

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
      if (where === 'laptop') { await wildCheck(page, where); await lobbyCheck(page, where); }
      await page.goto(new URL('?local=1', base).href);
      const map = process.env.E2E_MAP ? process.env.E2E_MAP.split(':') : null;
      if (map) await page.evaluate(([code, drop]) => window.holdout.showKit(code, Number(drop ?? 0)), map); else await page.click('#new');
      // Recommended kits: each style chip fills a full kit and shows how to play it; the first (#kpreset) is the all-rounder.
      const styles = await page.$$eval('.kit-styles button', (bs) => bs.map((b) => b.dataset.style));
      for (const st of styles) {
        await page.click(`.kit-styles button[data-style="${st}"]`);
        const k = await page.evaluate(() => ({ n: document.querySelector('#kit-count')?.textContent, go: !document.querySelector('#go').disabled, how: document.querySelector('#kit-how')?.textContent ?? '', hidden: document.querySelector('#kit-how').hidden, on: document.querySelector('.kit-styles button.on')?.dataset.style }));
        if (k.n !== '10 / 10' || !k.go || k.hidden || k.how.length < 40 || k.on !== st) fail(where, `style kit ${st}: ${JSON.stringify(k)}`);
      }
      if (styles.length >= 6) pass(`${styles.length} recommended kits each fill 10 items and explain themselves`); else fail(where, `only ${styles.length} style kits`);
      await page.click('.kit-item input[value="knife"]');
      if (await page.evaluate(() => document.querySelector('#kit-how').hidden && !document.querySelector('.kit-styles button.on'))) pass('changing a pick drops the style label'); else fail(where, 'style label stayed after changing a pick');
      await page.click('#kpreset');
      await page.click('#go');

      const day = await until(page, () => { const t = document.querySelector('#day')?.textContent?.trim(); return t && t.length ? t : null; }, null);
      if (day === 'Day 1') pass('HUD shows Day 1'); else fail(where, `#day reads ${JSON.stringify(day)}, wanted "Day 1"`);
      console.log(`  (map ${await page.evaluate(() => { const s = window.holdout.game?.s; return s ? `${s.seedText.replace(/^practice~/, '')}:${s.slot}` : '?'; })})`);

      const helpOpen = await until(page, () => { const p = document.querySelector('#panel'); return !!p && !p.classList.contains('hidden') && !!p.querySelector('#ok'); }, null, 8000);
      if (helpOpen) pass('intro cards open on the first run'); else fail(where, 'intro cards (#panel with Skip) did not open');
      if (helpOpen) {
        // Owner, Dec 16: short cards to tap through. Next through all of them; the last one starts the day.
        let cards = 1;
        while (await page.$('#intro-next')) { await page.click('#intro-next'); cards++; if (cards > 10) break; }
        const last = await page.evaluate(() => document.querySelector('#panel #ok')?.textContent ?? '');
        if (cards >= 3 && /go/i.test(last)) pass(`intro: ${cards} cards, last one says "${last}"`); else fail(where, `intro: ${cards} cards, last button "${last}"`);
        await page.click('#ok');
      }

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

      // Trees out of sight stay off the display list: Phaser sorts and filters the whole of it every frame.
      const listed = await page.evaluate(() => ({ on: window.holdout.scene.children.length, all: window.holdout.game.world.objects.length }));
      if (listed.on < listed.all / 2) pass(`${listed.on} things to draw, of a map of ${listed.all}`); else fail(where, `${listed.on} things on the display list for a map of ${listed.all}`);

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
      // #119: parched in the cabin, a dry swallow still dips the figure (as it does outside, #116).
      const dip = await page.evaluate(async () => {
        const ui = window.holdout, sc = ui.scene, v = ui.game.s.survivor, was = v.hydration;
        v.hydration = 30; ui.refresh?.();
        await new Promise((d) => setTimeout(d, 600));
        const p = sc.interior()?.player, y0 = p?.y ?? 0;
        let lo = 0, hi = 0;
        sc.thirstNext = 0;
        for (let i = 0; i < 40 && p; i++) { await new Promise((d) => setTimeout(d, 20)); lo = Math.min(lo, p.y - y0); hi = Math.max(hi, p.y - y0); }
        v.hydration = was; ui.refresh?.();
        return { range: hi - lo, still: !!ui.cues?.reducedMotion };
      });
      if (dip.still || dip.range > 0.5) pass(`a dry swallow dips the figure in the cabin too (${dip.range.toFixed(2)} px)`); else fail(where, `no thirst dip in the cabin (${dip.range.toFixed(2)} px)`);
      // A tap while you're inside does nothing (the stick walks you round the room instead).
      { const vw = vp.viewport; vp.hasTouch ? await page.touchscreen.tap(vw.width * 0.5, vw.height * 0.25) : await page.mouse.click(vw.width * 0.5, vw.height * 0.25); }
      await page.waitForTimeout(400);
      const insideTap = await page.evaluate(() => ({ goal: !!window.holdout.scene.goal, panel: !document.querySelector('#panel').classList.contains('hidden') }));
      if (!insideTap.goal && !insideTap.panel) pass('a tap inside the cabin does nothing'); else fail(where, `a tap inside the cabin did something: ${JSON.stringify(insideTap)}`);
      await key('g');
      const out = await until(page, () => !window.holdout.scene.inside && window.holdout.scene.cameras.main.visible, null, 5000);
      if (out) pass('came back out'); else fail(where, 'could not leave the cabin');
      // In and out within one frame (a double tap on a slow phone): you're outside, with no room left drawn over the world.
      const twice = await page.evaluate(async () => {
        const sc = window.holdout.scene, f0 = sc.game.loop.frame;
        window.holdout.press('g'); window.holdout.press('g');
        for (let i = 0; i < 100 && sc.game.loop.frame < f0 + 3; i++) await new Promise((d) => setTimeout(d, 50));
        return { inside: !!sc.inside, room: sc.scene.isActive('Interior'), world: sc.cameras.main.visible };
      });
      if (!twice.inside && !twice.room && twice.world) pass('in and out in one frame leaves you outside'); else fail(where, `in and out in one frame: ${JSON.stringify(twice)}`);
      // #244: a menu lists the jobs of where you opened it. Go in or out, by G or otherwise, and it's gone: no felling trees from indoors.
      const stale = await page.evaluate(() => {
        const ui = window.holdout, sc = ui.scene, up = () => !document.querySelector('#panel').classList.contains('hidden'), left = [];
        for (const menu of ['e', 'b', 'z']) for (const inside of [true, false]) {
          ui.press(menu); const opened = up();
          ui.press('g');
          if (!opened || up() || !!sc.inside !== inside) left.push(`${menu}, going ${inside ? 'in' : 'out'}`);
          ui.closePanel();
        }
        sc.toggleInside(); ui.press('e'); sc.leaveShelter(); // the medics fetch you out, or you walk out by the door
        if (up()) left.push('e, fetched out');
        ui.closePanel();
        return left;
      });
      if (!stale.length) pass('going in or out closes the Act, Build and Sleep menus'); else fail(where, `a menu stayed open: ${stale.join('; ')}`);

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
      const cabinMenu = await until(page, () => { const p = document.querySelector('#panel'); return p && !p.classList.contains('hidden') ? { t: p.querySelector('h3')?.textContent, inside: !!p.querySelector('[data-ui="in"]'), door: /the door/.test(p.textContent ?? '') } : null; }, null, 4000);
      if (cabinMenu && /cabin/i.test(cabinMenu.t ?? '') && cabinMenu.inside) pass(`tapping the cabin opens its menu ("${cabinMenu.t}", with Go inside)`); else fail(where, `tapping the cabin opened ${JSON.stringify(cabinMenu)}`);
      if (cabinMenu && !cabinMenu.door) pass("a cabin's door isn't offered here, where it can't be seen (#245)"); else fail(where, 'the cabin menu offers its door, which only the 3D game shows');
      await key('escape');
      // #252: how worn a shelter is shows on its walls, never as a number on its menu.
      const chink = await page.evaluate(() => {
        const ui = window.holdout, st = ui.game.s.structures.find((o) => o.id === 9901); st.wear = 55; ui.press('e');
        const p = document.querySelector('#panel'), row = [...p.querySelectorAll('.mi .l')].map((l) => l.textContent).find((l) => /re-chink/.test(l)) ?? null, number = /% worn/.test(p.textContent);
        ui.closePanel(); st.wear = 0; return { row, number };
      });
      if (chink.row === 'Clear the snow and re-chink with moss (3 moss)' && !chink.number) pass('a worn cabin is offered new chinking with no number for how worn it is (#252)'); else fail(where, `the worn cabin's menu reads ${JSON.stringify(chink)}`);
      await page.waitForTimeout(1200); // let the camera settle after the walk out of the cabin
      const meAt = await page.evaluate(() => { const b = window.holdout.scene.player.getBounds(); return { x: b.centerX, y: b.centerY }; });
      await tapAt(await clientOf(meAt.x, meAt.y));
      const meMenu = await menuTitle();
      if (meMenu === 'What do you do?') pass('tapping yourself opens everything you can do here'); else fail(where, `tapping yourself opened ${JSON.stringify(meMenu)}`);
      // #77: the coat is in that menu, and picking it opens the coat.
      const coat = await page.evaluate(() => [...document.querySelectorAll('#panel button, #panel [data-i]')].find((b) => /Open your coat/.test(b.textContent ?? ''))?.textContent ?? null);
      if (coat) pass('the coat toggle is in your own menu'); else fail(where, 'no "Open your coat" row in your own menu');
      await key('escape');
      // #101/#104: deep winter draws the overflow patches on the lake ice and a packed path where you've walked.
      const marks = await page.evaluate(async () => {
        const ui = window.holdout, g = ui.game, m0 = g.s.minute, d0 = g.s.lastDay, t0 = g.s.trail;
        g.s.minute = 39 * 1440 + 12 * 60; g.s.lastDay = 40;
        g.s.trail = {}; for (let i = 0; i < 6; i++) g.s.trail[g.idx(g.tx + i, g.ty)] = 4;
        for (let i = 0; i < 50 && ui.scene.paths.drawn.packed < 4; i++) await new Promise((d) => setTimeout(d, 100));
        const drawn = { ...ui.scene.paths.drawn };
        g.s.minute = m0; g.s.lastDay = d0; g.s.trail = t0;
        return drawn;
      });
      if (marks.packed >= 4) pass(`a packed path shows in the snow (${marks.packed} tiles)`); else fail(where, `packed path not drawn: ${JSON.stringify(marks)}`);
      // #24/#41: the beaver lodge is drawn by every drop point, and a wolf kill shows (and can be tapped) when the ravens find it.
      const places = await page.evaluate(async () => {
        const ui = window.holdout, g = ui.game, k0 = g.s.wolfKill;
        const before = ui.scene.placeImgs.map((q) => q.id);
        g.s.wolfKill = { x: g.tx + 2, y: g.ty, kcal: 9000, day: g.day }; g.onStructures?.();
        const during = ui.scene.placeImgs.map((q) => q.id);
        g.s.wolfKill = k0 ?? null; g.onStructures?.();
        return { before, during, after: ui.scene.placeImgs.map((q) => q.id) };
      });
      if (places.before.includes(1) && !places.before.includes(2) && places.during.includes(2) && !places.after.includes(2)) pass('the beaver lodge is drawn, and a wolf kill comes and goes');
      else fail(where, `lodge/kill not drawn as expected: ${JSON.stringify(places)}`);
      // #13/#90: a quinzhee draws as its snow dome (air hole and all), and the carved figure sits by the fire.
      const snowy = await page.evaluate(async () => {
        const ui = window.holdout, g = ui.game, sc = ui.scene, n0 = g.s.structures.length, c0 = g.s.carved;
        const q = { id: 9001, type: 'quinzhee', x: g.tx + 2, y: g.ty + 1, progress: 300, built: true, fuel: 0, lastCheck: g.s.minute, vented: true };
        g.s.structures.push(q); g.s.carved = ['figure']; g.onStructures?.();
        const key = sc.structById.get(9001)?.texture.key ?? null;
        const fig = sc.structGroup.getChildren().some((o) => o.texture?.key === 'figurine');
        g.s.structures.splice(n0); g.s.carved = c0; g.onStructures?.();
        return { key, fig, fires: g.s.structures.filter((s) => s.type === 'campfire' && s.built).length };
      });
      if (snowy.key === 'quinzhee_vent' && (snowy.fig || !snowy.fires)) pass('a quinzhee shows its dome and air hole, and the carved figure sits by the fire');
      else fail(where, `quinzhee/figure not drawn: ${JSON.stringify(snowy)}`);
      await tapChecks(page, vp, where, key, clientOf, tapAt);
      await menuChecks(page, vp, where, key, tapAt);

      // #146: no live map any more; the issued pocket compass starts stowed and C (or its button) takes it out.
      const cmp = await page.evaluate(async () => {
        const ui = window.holdout, c = document.getElementById('compass'), shown = () => !c.classList.contains('hidden');
        const out = { map: !!document.getElementById('minimap') || !!document.getElementById('minikey'), start: shown() };
        ui.press('c'); await new Promise((d) => setTimeout(d, 50));
        const letters = [...c.querySelectorAll('.dial b')].map((b) => b.textContent).join('');
        out.open = shown(); out.letters = letters; out.digits = /\d/.test(c.textContent);
        out.north = document.getElementById('dial').style.transform;
        ui.press('c'); out.closed = !shown();
        document.querySelector('.ab[data-k="c"]').click(); out.button = shown();
        out.mapButton = !!document.querySelector('.ab[data-k="m"]');
        return out;
      });
      if (!cmp.map && !cmp.start && cmp.open && cmp.letters === 'NESW' && !cmp.digits && /rotate\(0(\.0+)?rad\)/.test(cmp.north) && cmp.closed && cmp.button && !cmp.mapButton) pass('no minimap; the pocket compass starts stowed, opens and closes with C or its button, N at the top');
      else fail(where, `pocket compass: ${JSON.stringify(cmp)}`);

      // The browser's own shortcuts aren't the game's keys: Ctrl+C is a copy, and Ctrl+1 with a menu open must not do its first job.
      if (!vp.hasTouch) {
        const now = () => page.evaluate(() => { const ui = window.holdout; return [!document.getElementById('compass').classList.contains('hidden'), ui.panel, ui.scene.isBusy(), ui.game.s.minute]; });
        await page.keyboard.press('Escape');
        await page.keyboard.press('e');
        const was = await now();
        for (const k of ['Control+c', 'Control+1', 'Alt+1', 'Meta+h']) await page.keyboard.press(k);
        const is = await now();
        if (was[1] === 'actions' && !is[2] && is[0] === was[0] && is[1] === was[1]) pass('browser shortcuts (Ctrl+C, Ctrl+1) do nothing in the game'); else fail(where, `browser shortcuts acted in the game: ${JSON.stringify([was, is])}`);
        await page.keyboard.press('Escape');
      }

      // #105: with a full log and a long G/E/Q/Z prompt at night, the log, compass and prompt don't overlap,
      // no prompt chip runs off the end, and the key hints stay below the action bar.
      const lay = await page.evaluate(async () => {
        const ui = window.holdout, g = ui.game, m0 = g.s.minute;
        g.s.minute = Math.floor(g.s.minute / 1440) * 1440 + 21 * 60;
        for (let i = 0; i < 7; i++) g.log(`A long line of news number ${i}: the wind is up in the spruce tops and something moves along the far shore.`);
        const a = g.actionsHere().filter((x) => !x.disabled).sort((p, q) => q.label.length - p.label.length)[0];
        if (a) ui.lastAction = { id: a.id, label: a.label };
        ui.refresh();
        await new Promise((d) => setTimeout(d, 300));
        const box = (e) => (e && getComputedStyle(e).display !== 'none' ? e.getBoundingClientRect() : null);
        const ov = (a, b) => (a && b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : 0);
        const pb = box(document.getElementById('prompt'));
        const log = [...document.getElementById('log').children].map(box).filter((b) => b && b.height > 0).reduce((n, b) => n + ov(b, pb), 0);
        const mm = document.getElementById('compass'); // #146: left open by the check above
        const map = mm && !mm.classList.contains('hidden') ? ov(box(mm), pb) + [...document.getElementById('log').children].map(box).filter((b) => b && b.height > 0).reduce((n, b) => n + ov(b, box(mm)), 0) : 0;
        const cut = [...document.querySelectorAll('#prompt > span[data-k]')].filter((c) => { const b = box(c); return b && (b.right > pb.right + 0.5 || b.left < pb.left - 0.5); }).length;
        const keys = ov(box(document.querySelector('.keys')), box(document.querySelector('.actbar')));
        g.s.minute = m0;
        return { log: Math.round(log), map: Math.round(map), cut, keys: Math.round(keys) };
      });
      if (!lay.log && !lay.map && !lay.cut && !lay.keys) pass('log, compass, prompt and key hints keep clear of each other'); else fail(where, `HUD overlaps: ${JSON.stringify(lay)}`);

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
      const fox = await until(page, () => (window.__fox = window.holdout.scene.critters?.animals?.find((a) => a.kind === 'fox' && a.img.active && a.img.alpha > 0.3)) ? true : null, null, 20000);
      const zoo = () => page.evaluate(() => JSON.stringify(window.holdout.scene.critters?.animals?.map((a) => ({ k: a.kind, p: a.phase, a: +a.img.alpha.toFixed(2) })) ?? null));
      if (fox) pass('a spotted fox shows up in the world'); else fail(where, `the spotted fox never showed up: ${await zoo()}`);
      await page.evaluate(() => { window.holdout.game.s.sighting = null; });
      // (That fox, not every animal: with its sighting over, the hour's own luck may send an eagle over while it trots off.)
      const gone = await until(page, () => !window.holdout.scene.critters.animals.includes(window.__fox), null, 20000);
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
        // The worker copies the whole game before it takes charge, which a busy CI machine can stretch past 20 s.
        const sw = await until(page, () => !!navigator.serviceWorker?.controller || null, null, 60000);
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
      // The run opened again in a second tab goes on there: the first one stops, and never puts its older copy back.
      if (!vp.hasTouch) {
        await page.evaluate(() => { window.holdout.closePanel?.(); window.holdout.save(); });
        const two = await ctx.newPage();
        await two.goto(page.url());
        await two.click('#continue');
        await two.waitForSelector('#day');
        const later = await two.evaluate(() => { const ui = window.holdout; ui.closePanel?.(); ui.game.realTick(30, false); ui.save(); return ui.game.s.minute; });
        await two.close();
        const told = await until(page, () => { const l = document.getElementById('limit'); return l && !l.classList.contains('hidden') && /another tab/.test(l.textContent) ? l.textContent : null; }, null, 5000);
        await page.reload();
        await page.waitForSelector('#continue');
        const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('holdout.save.v1')).minute);
        if (told && kept >= later) pass('a run opened in a second tab goes on there, and the first tab leaves its save alone'); else fail(where, `two tabs: banner ${JSON.stringify(told)}, saved minute ${kept}, played to ${later}`);
        await page.click('#continue');
        await until(page, () => !!window.holdout.scene?.player || null, null, 15000);
      }
      // Deep winter's far country: the moose in their yard, seen from where they don't hear you yet, and the toboggan on its line behind you.
      await page.evaluate(() => {
        const ui = window.holdout, g = ui.game, y = ui.scene.far.about().yard, W = g.world;
        ui.closePanel?.(); g.s.minute = 56 * 1440 + 12 * 60; g.s.lastDay = 57; g.s.checkinAt = 0; g.s.nextCheckinDay = 999; g.s.inv.toboggan = 1; g.s.survivor.core = 98.6;
        let at = null; for (let j = -17; j <= 17; j++) for (let i = -17; i <= 17; i++) { const d = Math.hypot(i, j), a = y.x + i, b = y.y + j; if (d > 15 && d < 17 && a > 0 && b > 0 && a < W.w && b < W.h && g.canWalk(a, b) && !(g.objIndex.get(g.idx(a, b)) ?? []).length) at ??= [a, b]; }
        [g.s.x, g.s.y] = [at[0] + 0.5, at[1] + 0.5];
      });
      const far = await until(page, () => { const a = window.holdout.scene.far.about(); return a.moose.length && a.sled === 'behind' && window.holdout.scene.paths.drawn.trod > 0 ? a : null; }, null, 20000);
      if (far) pass(`in deep winter there are moose in their yard (${far.moose.length}), trails trodden in the snow, and a toboggan behind you`);
      else fail(where, `the far country: ${await page.evaluate(() => { const h = window.holdout; return JSON.stringify([h.scene.far.about().moose, h.scene.far.about().sled, h.scene.paths.drawn, h.game.day, h.game.s.x, h.game.s.y]); })}`);
      // Phaser's own shader asks for its pictures by the nearest number (src/game/pick-texture.ts).
      if (await page.evaluate(() => Object.getPrototypeOf(window.holdout.phaser.renderer).nearest === true)) pass('turned pictures are drawn whole'); else fail(where, 'the texture fix is not in Phaser\'s renderer');
      // After the run ends, the map takes no taps.
      if (await page.evaluate(() => !!window.holdout?.game && !window.holdout.game.s.exit)) {
        await page.evaluate(() => window.holdout.game.leave('medical', 'Smoke test: the medics take you out.'));
        await page.waitForTimeout(800);
        const vw = vp.viewport;
        vp.hasTouch ? await page.touchscreen.tap(vw.width * 0.5, vw.height * 0.3) : await page.mouse.click(vw.width * 0.5, vw.height * 0.3);
        await page.waitForTimeout(400);
        if (await page.evaluate(() => !window.holdout.scene.goal)) pass('after the run ends, a tap on the map does nothing'); else fail(where, 'a tap after the run ended set off a walk');
        const bare = await until(page, () => !document.getElementById('prompt').textContent, null, 4000);
        if (bare) pass('and nothing is left on the hint bar to press'); else fail(where, `after the run ended the hint bar still says "${await page.textContent('#prompt')}"`);
        // Back at the title screen the run is let go: its ground workers stop (left running, they kept its whole world).
        const had = page.workers().length;
        await page.keyboard.press('x'); // skip the pickup
        await page.waitForSelector('#again', { timeout: 20000 });
        await page.click('#again');
        await page.waitForSelector('#new', { timeout: 15000 });
        for (let i = 0; i < 50 && page.workers().length; i++) await page.waitForTimeout(100);
        if (had && !page.workers().length) pass(`leaving a run stops its ground workers (${had})`); else fail(where, `ground workers: ${had} in the run, ${page.workers().length} after leaving it`);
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

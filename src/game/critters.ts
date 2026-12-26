/**
 * The animals your camera spots, shown in the world for as long as the sighting lasts, plus fresh
 * big-game tracks in the chunks around you and a bear's prints round camp after a raid.
 * Looks only: it reads the game state and never changes it.
 */
import Phaser from 'phaser';
import type { Game } from '../sim/game';
import { FOG_CHUNK } from '../sim/state';
import { snowCover } from '../sim/climate';
import { hash2 } from '../sim/rng';
import { TS } from './textures';
import { OBJ_ART } from './art/sprites';
import { CRITTER_FRAMES } from './art/critters';
import { UP, lift } from './view';
import { HABITAT, spotFor, trackTrail, raidTrail, raiderTrail, scatSpot, isWet, hareChunk, hareRun, birdSignChunk, birdSign, type CritterKind, type Print } from './critter-spots';
import { trackKind } from '../sim/wildlife';
import { runsWorn, runways } from '../sim/trapline';
import { yardOn } from '../sim/yard';
import { runwayPrints, yardSigns } from './far-look';

/** #100: whose prints a raider leaves. */
const RAIDER_PAW = { marten: 'paw_marten', wolverine: 'paw_wolverine', wolves: 'paw_wolf' } as const;

type Phase = 'arrive' | 'idle' | 'leave';
interface Animal {
  kind: CritterKind;
  img: Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Image;
  ripples: { img: Phaser.GameObjects.Image; t: number }[];
  /** Where it is now, and its spot (world px, at its feet; for birds in flight, the ground below). */
  x: number; y: number; hx: number; hy: number;
  /** Unit vector from you towards its spot when it appeared: it comes in and goes off along this. */
  dx: number; dy: number;
  phase: Phase; t: number; dur: number;
  /** Depth when perched (just in front of its tree). */
  perchDepth?: number;
  next: number; pose: number;
  /** #92: the next idle move gives it away more (you've just stopped to look); a small step under way. */
  big?: boolean;
  step?: { from: number; to: number; t: number };
  /** Image scale. */
  sc: number;
}

/** Seconds to arrive, and to leave, per animal. */
const ARRIVE: Record<CritterKind, number> = { moose: 3.4, fox: 1.8, hare: 1, loon: 0.9, otter: 0.6, eagle: 3, owl: 2.2 };
const LEAVE: Record<CritterKind, number> = { moose: 4.5, fox: 2, hare: 1.4, loon: 0.9, otter: 1.2, eagle: 3.5, owl: 2.6 };
/** Tiles each animal walks in from, and goes off to. */
const REACH: Record<CritterKind, number> = { moose: 2.6, fox: 3, hare: 1.6, loon: 0, otter: 0.8, eagle: 13, owl: 5 };
/** #92: what an animal can stand behind. */
const COVER = new Set(['spruce', 'birch', 'snag', 'bush']);
const AIR = 26; // world px an eagle circles above the ground
/** Drawn a little larger than life next to you, so a moose stands taller than a person. */
const SIZE: Record<CritterKind, number> = { moose: 1.3, fox: 1.1, hare: 1.2, loon: 1.1, otter: 1.1, eagle: 1, owl: 1.15 };

const ease = (t: number) => t * t * (3 - 2 * t);

export class Critters {
  private animals: Animal[] = [];
  private key = '';
  private trails = new Map<string, Phaser.GameObjects.Image[]>();
  private trailCheck = '';

  constructor(
    private scene: Phaser.Scene,
    private g: Game,
    /** The tree image standing on a tile, if any (owls perch on them). */
    private treeAt: (x: number, y: number) => Phaser.GameObjects.Image | null,
    /** #77: an animal showing up, heard from where it is (tiles). */
    private heard?: (kind: CritterKind, x: number, y: number) => void,
    /** #92: a twig snapping or brush moving under an animal that shifts in cover (tiles). */
    private rustle?: (x: number, y: number) => void,
  ) {}
  private wasWalking = false;

  /** `walking`: you're on the move (stop to look, and the next thing that moves gives itself away, #92). */
  update(dt: number, walking = false) {
    if (this.wasWalking && !walking) {
      for (const a of this.animals) if (a.phase === 'idle' && (a.kind === 'moose' || a.kind === 'fox' || a.kind === 'hare')) { a.next = Math.min(a.next, 0.9 + Math.random() * 1.2); a.big = true; }
    }
    this.wasWalking = walking;
    this.sightings();
    for (const a of [...this.animals]) this.animate(a, dt);
    this.tracks();
  }

  // ---------- Sightings ----------

  private sightings() {
    const s = this.g.s, sg = s.sighting;
    const live = sg && s.minute < sg.until && sg.kind !== 'aurora' ? sg : null;
    const key = live ? `${live.kind}@${live.until}` : '';
    if (key === this.key) return;
    this.key = key;
    for (const a of this.animals) if (a.phase !== 'leave') { a.phase = 'leave'; a.t = 0; a.dur = LEAVE[a.kind]; }
    if (live) this.spawn(live.kind as CritterKind, live.until);
  }

  private spawn(kind: CritterKind, until: number) {
    const g = this.g, s = g.s;
    const built = new Set(s.structures.map((st) => g.idx(st.x, st.y)));
    const spot = spotFor(g.world, kind, s.x, s.y, hash2(g.world.seed, until), {
      blocked: (x, y) => built.has(g.idx(x, y)),
      hasTree: (x, y) => !!this.treeAt(x, y),
      cover: (x, y) => g.inBounds(x, y) && (g.objIndex.get(g.idx(x, y)) ?? []).some((o) => COVER.has(o.type) && g.amountOf(o) > 0),
    });
    if (!spot) return;
    this.heard?.(kind, spot.x + 0.5, spot.y + 0.5);
    let hx = (spot.x + 0.5) * TS, hy = (spot.y + 0.5) * TS;
    let perchDepth: number | undefined;
    if (kind === 'owl') {
      const tree = this.treeAt(spot.x, spot.y)!;
      hx = tree.x + 1.5; hy = tree.y - tree.displayHeight * 0.42;
      perchDepth = tree.depth + 0.5;
    } else if (HABITAT[kind] === 'land') hy = (spot.y + 0.85) * TS;
    let dx = hx - s.x * TS, dy = hy - s.y * TS;
    const d = Math.hypot(dx, dy);
    if (d < 1) { dx = 1; dy = 0; } else { dx /= d; dy /= d; }
    const sc = SIZE[kind] / OBJ_ART;
    // #86: an animal stands up off the ground (its Y kept at full height); one in the air is seen from above.
    const img = this.scene.add.image(hx, hy, this.restTexture(kind)).setOrigin(0.5, 1).setScale(sc, sc * UP).setAlpha(0);
    const a: Animal = { kind, img, ripples: [], x: hx, y: hy, hx, hy, dx, dy, phase: 'arrive', t: 0, dur: ARRIVE[kind], perchDepth, next: 2, pose: 0, sc };
    if (kind === 'eagle' || kind === 'owl') {
      img.setOrigin(0.5, 0.5).setScale(sc);
      a.shadow = this.scene.add.image(hx, hy, img.texture.key).setOrigin(0.5, 0.5).setScale(sc).setTint(0x000000).setAlpha(0).setDepth(-2);
    }
    this.animals.push(a);
  }

  private restTexture(kind: CritterKind): string {
    switch (kind) {
      case 'moose': return 'moose_stand';
      case 'fox': return 'fox_stand';
      case 'hare': return 'hare_sit';
      case 'loon': return 'loon';
      case 'otter': return 'otter';
      case 'eagle': return 'eagle_fly0';
      case 'owl': return 'owl';
    }
  }

  private ripple(a: Animal, x: number, y: number) {
    const img = this.scene.add.image(x, y, 'ripple').setScale(0.6 / OBJ_ART).setAlpha(0.6).setDepth(-2.5);
    a.ripples.push({ img, t: 0 });
  }

  private animate(a: Animal, dt: number) {
    a.t += dt;
    const p = Math.min(1, a.t / a.dur);
    const px = this.g.s.x * TS;
    const img = a.img;
    // Ripples spread and fade.
    for (const r of [...a.ripples]) {
      r.t += dt;
      r.img.setScale((0.6 + r.t * 0.9) / OBJ_ART).setAlpha(Math.max(0, 0.6 - r.t * 0.4));
      if (r.t > 1.5) { r.img.destroy(); a.ripples.splice(a.ripples.indexOf(r), 1); }
    }
    switch (a.kind) {
      case 'moose': case 'fox': case 'hare': this.walker(a, p, dt, px); break;
      case 'loon': this.swimmer(a, p, dt); break;
      case 'otter': this.otter(a, p, dt); break;
      case 'eagle': this.eagle(a, p, dt); break;
      case 'owl': this.owl(a, p, dt, px); break;
    }
    if (a.phase === 'arrive' && p >= 1) { a.phase = 'idle'; a.t = 0; }
    if (a.phase === 'leave' && p >= 1) {
      img.destroy(); a.shadow?.destroy();
      for (const r of a.ripples) r.img.destroy();
      this.animals.splice(this.animals.indexOf(a), 1);
    }
  }

  /** Moose, fox and hare: walk in from the trees, stand and watch, then move off. */
  private walker(a: Animal, p: number, dt: number, px: number) {
    const img = a.img, reach = REACH[a.kind] * TS;
    const moving = a.phase !== 'idle' || !!a.step;
    if (a.phase === 'arrive') {
      const e = ease(p);
      a.x = a.hx + a.dx * reach * (1 - e); a.y = a.hy + a.dy * reach * (1 - e);
      img.setFlipX(a.dx > 0); // walking towards you
      img.setAlpha(Math.min(1, a.t / 0.7));
    } else if (a.phase === 'leave') {
      const e = p * p;
      a.x = a.hx + a.dx * reach * 1.8 * e; a.y = a.hy + a.dy * reach * 1.8 * e;
      img.setFlipX(a.dx < 0); // walking away
      img.setAlpha(Math.max(0, 1 - Math.max(0, p - 0.45) / 0.55));
    } else {
      img.setAlpha(1);
      img.setFlipX(px < a.x); // face you
      a.next -= dt;
      if (a.next <= 0) {
        // #92: still in cover it's hard to see; a head turn, an ear, now and then a step gives it away.
        a.pose = 1 - a.pose;
        const big = !!a.big;
        a.big = false;
        if (big || Math.random() < 0.3) {
          a.step = { from: a.x, to: a.hx + (Math.random() < 0.5 ? -1 : 1) * (big ? 4 : 2.5), t: 0 };
          this.rustle?.(a.x / TS, a.y / TS);
        }
        a.next = a.pose ? 1.4 + Math.random() : 2.5 + Math.random() * 3;
      }
      if (a.step) {
        a.step.t += dt;
        const k = Math.min(1, a.step.t / 0.45);
        a.x = a.step.from + (a.step.to - a.step.from) * ease(k);
        if (k >= 1) a.step = undefined;
      }
    }
    let hop = 0;
    if (a.kind === 'moose') img.setTexture(moving ? `moose_walk${Math.floor(a.t * 3.2) % CRITTER_FRAMES}` : 'moose_stand');
    else if (a.kind === 'fox') img.setTexture(moving ? `fox_trot${Math.floor(a.t * (a.phase === 'leave' ? 12 : 8)) % CRITTER_FRAMES}` : a.pose ? 'fox_look' : 'fox_stand');
    else {
      const ph = (a.t * 3.2) % 1;
      img.setTexture(moving && ph < 0.55 ? 'hare_hop' : 'hare_sit');
      if (moving) hop = Math.sin((ph / 0.55) * Math.PI) * 3 * (ph < 0.55 ? 1 : 0);
      else img.setScale(a.sc, a.sc * UP * (a.pose ? 0.97 : 1)); // breathing, ears twitching
    }
    img.setPosition(a.x, a.y - lift(hop)).setDepth(a.y);
  }

  /** The loon surfaces, bobs and drifts, and dives when it goes. */
  private swimmer(a: Animal, p: number, dt: number) {
    const img = a.img;
    if (a.phase === 'arrive') {
      if (a.t === dt || !a.ripples.length && a.t < 0.2) this.ripple(a, a.hx, a.hy);
      img.setAlpha(ease(p)).setScale(a.sc, a.sc * UP * (0.4 + 0.6 * ease(p)));
    } else if (a.phase === 'leave') {
      if (a.t === dt) this.ripple(a, a.x, a.y);
      img.setRotation(p * 0.5).setAlpha(1 - p).setScale(a.sc, a.sc * UP * Math.max(0.05, 1 - p));
    } else {
      img.setAlpha(1).setScale(a.sc, a.sc * UP);
      a.x = a.hx + Math.sin(a.t / 2.6) * 6;
      img.setFlipX(Math.cos(a.t / 2.6) < 0);
      a.next -= dt;
      if (a.next <= 0) { this.ripple(a, a.x, a.y); a.next = 3 + Math.random() * 2; }
    }
    img.setPosition(a.x, a.y + 3 + Math.sin(a.t * 2.2) * 0.4).setDepth(a.y);
  }

  /** The otter pops up on the shore or ice edge, chews, and slips away. */
  private otter(a: Animal, p: number, dt: number) {
    const img = a.img;
    // Facing the nearest water, so it slides into it when it goes.
    if (a.phase === 'arrive' && a.t === dt) {
      const tx = Math.floor(a.hx / TS), ty = Math.floor(a.hy / TS);
      let best = 1e9, wx = a.dx, wy = a.dy;
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if ((x || y) && isWet(this.g.world, tx + x, ty + y) && Math.hypot(x, y) < best) { best = Math.hypot(x, y); wx = x / best; wy = y / best; }
      a.dx = wx; a.dy = wy;
      img.setFlipX(a.dx < 0);
    }
    if (a.phase === 'arrive') img.setAlpha(ease(p)).setScale(a.sc, a.sc * UP * (0.2 + 0.8 * ease(p)));
    else if (a.phase === 'leave') {
      a.x = a.hx + a.dx * REACH.otter * TS * p; a.y = a.hy + a.dy * REACH.otter * TS * p;
      img.setTexture('otter').setAlpha(1 - p);
      if (p > 0.6 && !a.ripples.length) this.ripple(a, a.x, a.y);
    } else {
      img.setAlpha(1).setScale(a.sc, a.sc * UP);
      a.next -= dt;
      if (a.next <= 0) { a.pose = 1 - a.pose; a.next = 0.8 + Math.random() * 1.4; img.setTexture(a.pose ? 'otter_chew' : 'otter'); }
    }
    img.setPosition(a.x, a.y + 4).setDepth(a.y);
  }

  /** The eagle sweeps in, circles over the water, and flies off. */
  private eagle(a: Animal, p: number, dt: number) {
    const img = a.img, r = 2.2 * TS, far = REACH.eagle * TS;
    let x: number, y: number, head: number;
    if (a.phase === 'arrive') {
      // In from far off, straight to the edge of its circle.
      const sx = a.hx + a.dx * far, sy = a.hy + a.dy * far, ex = a.hx + a.dy * r, ey = a.hy - a.dx * r;
      const e = ease(p);
      x = sx + (ex - sx) * e; y = sy + (ey - sy) * e;
      head = Math.atan2(ey - sy, ex - sx);
      img.setAlpha(Math.min(1, a.t / 0.6));
    } else if (a.phase === 'leave') {
      head = Math.atan2(a.dy, a.dx) + 0.4;
      x = a.x + Math.cos(head) * 110 * dt; y = a.y + Math.sin(head) * 110 * dt;
      img.setAlpha(1 - Math.max(0, p - 0.6) / 0.4);
    } else {
      // Circling: start where the approach ended.
      const ang0 = Math.atan2(-a.dx, a.dy);
      const ang = ang0 + a.t * 0.55;
      x = a.hx + Math.cos(ang) * r; y = a.hy + Math.sin(ang) * r;
      head = ang + Math.PI / 2;
      img.setAlpha(1);
    }
    a.x = x; a.y = y;
    // Mostly gliding, a few wingbeats now and then.
    a.next -= dt;
    if (a.next <= -1.1) a.next = 2.5 + Math.random() * 2.5;
    const frame = a.next < 0 ? Math.floor(-a.next * 9) % CRITTER_FRAMES : 0;
    img.setTexture(`eagle_fly${frame}`).setRotation(head).setPosition(x, y - lift(AIR)).setDepth(5e5);
    a.shadow!.setTexture(`eagle_fly${frame}`).setRotation(head).setPosition(x + 9, y + 6).setAlpha(img.alpha * 0.2);
  }

  /** The owl glides in silently, sits and turns its head, then lifts off. */
  private owl(a: Animal, p: number, dt: number, px: number) {
    const img = a.img, far = REACH.owl * TS;
    if (a.phase === 'arrive' || a.phase === 'leave') {
      const sx = a.hx + a.dx * far, sy = a.hy + a.dy * far - lift(30);
      const e = a.phase === 'arrive' ? ease(p) : 1 - p * p;
      a.x = sx + (a.hx - sx) * e; a.y = sy + (a.hy - sy) * e;
      const head = a.phase === 'arrive' ? Math.atan2(a.hy - sy, a.hx - sx) : Math.atan2(sy - a.hy, sx - a.hx);
      const flying = a.phase === 'leave' || p < 0.9;
      // In the air it's seen from above (squashed like the ground); perched it stands up (#86).
      img.setOrigin(0.5, flying ? 0.5 : 1).setScale(a.sc, a.sc * (flying ? 1 : UP));
      img.setTexture(flying ? `owl_fly${Math.floor(a.t * 5) % CRITTER_FRAMES}` : 'owl').setRotation(flying ? head : 0);
      img.setAlpha(a.phase === 'arrive' ? Math.min(1, a.t / 0.6) : 1 - Math.max(0, p - 0.5) / 0.5);
      img.setPosition(a.x, a.y).setDepth(flying ? 5e5 : a.perchDepth!);
      a.shadow!.setTexture(img.texture.key).setRotation(img.rotation).setPosition(a.x + 9, a.y + lift(24)).setAlpha(flying ? img.alpha * 0.16 : 0);
      return;
    }
    img.setOrigin(0.5, 1).setScale(a.sc, a.sc * UP).setRotation(0).setAlpha(1).setPosition(a.hx, a.hy).setDepth(a.perchDepth!);
    a.shadow!.setAlpha(0);
    img.setFlipX(px < a.hx - 2);
    a.next -= dt;
    if (a.next <= 0) { a.pose = 1 - a.pose; a.next = a.pose ? 1.2 + Math.random() : 2.5 + Math.random() * 3; }
    img.setTexture(a.pose ? 'owl_turned' : 'owl');
  }

  // ---------- Tracks ----------

  /** Fresh tracks in the chunks round you, and a bear's prints round camp the day after a raid. */
  private tracks() {
    const g = this.g, s = g.s, day = g.day;
    const ccx = Math.floor(s.x / FOG_CHUNK), ccy = Math.floor(s.y / FOG_CHUNK);
    const raid = this.raid();
    const snow = snowCover(g.season);
    const deep = snow > 0.25, winter = g.season >= 26;
    // #100: a raider's tracks and scat round what it found, a fresh round of tracks each night it comes.
    const rd = s.raider;
    const rkey = rd ? `r${rd.kind}${rd.foundDay}:${rd.x},${rd.y}:${Math.min(3, day - rd.foundDay + 1)}` : '';
    const worn = runsWorn(g);
    const check = `${ccx},${ccy},${day},${raid?.key ?? ''},${deep ? 1 : 0},${rkey}`;
    if (check === this.trailCheck) return;
    this.trailCheck = check;
    const want = new Map<string, () => { tex: string; prints: (Print & { roost?: boolean; scat?: boolean })[] }>();
    const R = 3, cw = Math.ceil(g.world.w / FOG_CHUNK), chh = Math.ceil(g.world.h / FOG_CHUNK);
    for (let cy = ccy - R; cy <= ccy + R; cy++) for (let cx = ccx - R; cx <= ccx + R; cx++) {
      if (cx < 0 || cy < 0 || cx >= cw || cy >= chh) continue;
      const chunk = cy * cw + cx;
      if (!g.tracksIn(chunk)) continue;
      const pair = Math.floor(day / 2);
      want.set(`t${chunk}|${pair}`, () => {
        const kind = trackKind(g, chunk);
        return { tex: kind === 'moose' ? 'hoof_big' : 'hoof', prints: trackTrail(g.world, cx * FOG_CHUNK, cy * FOG_CHUNK, FOG_CHUNK, hash2(hash2(s.seed, chunk), pair), kind) };
      });
    }
    // #64: once snow lies, hare runs in good snare cover (the snare odds' "runs you can see"),
    // and from day 26 grouse and ptarmigan sign with a snow roost. Not tied to the big-game tracks.
    // Open snow for a roost: no tree on the tile, nor one just below whose crown would cover it.
    const open = (x: number, y: number) => !this.treeAt(x, y) && !this.treeAt(x, y + 1) && !this.treeAt(x, y + 2);
    if (deep) for (let cy = ccy - R; cy <= ccy + R; cy++) for (let cx = ccx - R; cx <= ccx + R; cx++) {
      if (cx < 0 || cy < 0 || cx >= cw || cy >= chh) continue;
      const chunk = cy * cw + cx, x0 = cx * FOG_CHUNK, y0 = cy * FOG_CHUNK;
      if (!worn && hareChunk(g.world, s.seed, chunk, x0, y0, FOG_CHUNK)) want.set(`h${chunk}`, () => ({ tex: 'hare_print', prints: hareRun(g.world, x0, y0, FOG_CHUNK, hash2(s.seed ^ 0x4a3e, chunk)) }));
      if (winter && birdSignChunk(s.seed, chunk)) want.set(`b${chunk}`, () => ({ tex: 'bird_print', prints: birdSign(g.world, x0, y0, FOG_CHUNK, hash2(s.seed ^ 0xb12d, chunk), open) }));
    }
    // Deep winter: the hares keep to their runways, and the moose to the trails of their yard.
    const near = (p: { x: number; y: number }, pad = 0) => Math.abs(p.x - (ccx + 0.5) * FOG_CHUNK) < (R + 0.5) * FOG_CHUNK + pad && Math.abs(p.y - (ccy + 0.5) * FOG_CHUNK) < (R + 0.5) * FOG_CHUNK + pad;
    if (worn) runways(g.world, s.slot).lines.forEach((line, i) => { if (line.some((p) => near(p))) want.set(`w${i}`, () => ({ tex: 'hare_print', prints: runwayPrints(line) })); });
    if (yardOn(g)) {
      const all = yardSigns(g.world, s.slot).prints, part = all.filter((p) => near({ x: p.x / TS, y: p.y / TS }, 4));
      if (part.length) want.set(`y${ccx},${ccy}`, () => ({ tex: 'hoof_big', prints: part }));
    }
    if (raid) want.set(raid.key, () => ({ tex: 'paw_bear', prints: raidTrail(g.world, raid.x, raid.y, raid.minute) }));
    if (rd) want.set(rkey, () => {
      const salt = hash2(s.seed ^ 0x7a1d, rd.foundDay * 4096 + rd.x * 64 + rd.y);
      const prints: (Print & { scat?: boolean })[] = raiderTrail(g.world, rd.x, rd.y, salt, rd.kind, day - rd.foundDay + 1);
      const sc = scatSpot(g.world, rd.x, rd.y, salt);
      if (sc) prints.push({ ...sc, rot: (salt % 628) / 100, scat: true });
      return { tex: RAIDER_PAW[rd.kind], prints };
    });
    for (const [k, imgs] of this.trails) if (!want.has(k)) { for (const i of imgs) i.destroy(); this.trails.delete(k); }
    const tint = snow > 0.25 ? 0x5c6f90 : 0x241a10, alpha = snow > 0.25 ? 0.55 : 0.45;
    for (const [k, make] of want) {
      const old = this.trails.get(k);
      if (old) { for (const i of old) if (i.texture.key !== 'scat') i.setTint(tint).setAlpha(alpha); continue; }
      const { tex, prints } = make();
      this.trails.set(k, prints.map((p) => p.scat
        ? this.scene.add.image(p.x, p.y, 'scat').setRotation(p.rot).setScale(1 / OBJ_ART).setAlpha(0.95).setDepth(-3)
        : this.scene.add.image(p.x, p.y, p.roost ? 'roost' : tex).setRotation(p.rot).setScale(1 / OBJ_ART).setTint(tint).setAlpha(alpha).setDepth(-3)));
    }
  }

  /** A bear raid in the last day, and the camp it raided (your nearest shelter or fire). */
  private raid(): { key: string; x: number; y: number; minute: number } | null {
    const s = this.g.s;
    let e = null;
    for (let i = s.log.length - 1; i >= 0; i--) {
      const l = s.log[i];
      if (s.minute - l.minute > 1440) break;
      if (/^A bear (raided your camp|came through camp)/.test(l.text)) { e = l; break; }
    }
    if (!e) return null;
    let best = null, bd = 40;
    for (const st of s.structures) {
      if (!st.built || !['leanto', 'debris', 'aframe', 'quinzhee', 'cabin', 'campfire'].includes(st.type)) continue;
      const d = Math.hypot(st.x - s.x, st.y - s.y) + (st.type === 'campfire' ? 2 : 0);
      if (d < bd) { bd = d; best = st; }
    }
    return best ? { key: `bear${e.minute}`, x: best.x, y: best.y, minute: e.minute } : null;
  }

  /**
   * #67: the faces that breathe in the cold: a moose's or fox's nose (world px) while you can see it.
   * Art faces right; a flipped image faces left.
   */
  /** #92: moose, fox and hare in view (feet, world px), so the cutaway round you doesn't uncover one standing further off. */
  grounded(): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = [];
    for (const a of this.animals) if ((a.kind === 'moose' || a.kind === 'fox' || a.kind === 'hare') && a.img.alpha >= 0.3) out.push({ x: a.img.x, y: a.img.y });
    return out;
  }

  mouths(): { id: string; x: number; y: number; dir: number; dy: number; big: number; depth: number }[] {
    const out = [];
    for (const a of this.animals) {
      if ((a.kind !== 'moose' && a.kind !== 'fox') || a.img.alpha < 0.3) continue;
      const img = a.img, dir = img.flipX ? -1 : 1;
      const look = img.texture.key === 'fox_look';
      const [fx, fy] = a.kind === 'moose' ? [0.44, -0.41] : look ? [0.28, -0.47] : [0.45, -0.55];
      out.push({
        id: `${a.kind}${this.animals.indexOf(a)}`, x: img.x + dir * fx * img.displayWidth, y: img.y + fy * img.displayHeight,
        dir: look ? 0 : dir, dy: look ? 1 : 0, big: a.kind === 'moose' ? 2.2 : 0.8, depth: img.depth + 1,
      });
    }
    return out;
  }

  destroy() {
    for (const a of this.animals) { a.img.destroy(); a.shadow?.destroy(); for (const r of a.ripples) r.img.destroy(); }
    this.animals = [];
    for (const imgs of this.trails.values()) for (const i of imgs) i.destroy();
    this.trails.clear();
  }
}

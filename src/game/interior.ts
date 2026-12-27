/**
 * The inside of your shelter: step in from the world and walk round a room drawn from what you
 * actually have: your bedding, the fire (burning, coals or cold), the woodpile, food hung to dry,
 * tools against the wall, your comforts, and a cabin window showing the weather outside.
 *
 * Looks only: the sim still has you standing beside the shelter, so every action, the warmth and
 * the clock work exactly as they do outside, and nothing here is recorded in the run's inputs.
 */
import Phaser from 'phaser';
import type { Structure } from '../sim/state';
import { timber } from '../sim/wood';
import { darkness, dayOf, hourOf, snowCover } from '../sim/climate';
import { view } from './textures';
import { OBJ_ART, FLAME_FRAMES, WALK_FRAMES, survTexture, radioTexture, type Facing, type Ctx, type Pt, make, rnd, shadow, poly, circle, ellipse, line, rrect, sideLit } from './art/sprites';
import type { WorldScene } from './WorldScene';
import { whenGone } from './gone';
import { bodyLook, bodyKey, bodyMotion, limpRate } from './body';
import { FIRE_SIZE, fireKey, fireLook, fireTier, coalStep, type FireLook, type FireTier } from './fire-look';
import { Breath, type Mouth } from './breathLayer';
import { VIEW_K, UP, lift, stand, roomY, roomZoom } from './view';
import { frostLevel, frostRings, roomAir, roomTone, warmth, wetPatches, dripping, thawing, roomHeat, puddle, dripGap, smokeHaze, type Heat } from './room-look';

export { hasInterior } from './interior-kinds';

type Kind = 'debris' | 'aframe' | 'cabin';
interface Layout {
  w: number; h: number;
  /** #85: where the back wall meets the floor (room units): above it stands up, below it lies flat. */
  wall: number;
  /** Where you can walk (room units). */
  floor: { x0: number; y0: number; x1: number; y1: number };
  /** The way out: walk down through here to leave. */
  door: { x0: number; x1: number; y: number };
  fire: Pt; bed: Pt; wood: Pt; food: Pt; tools: Pt; comfort: Pt;
  window?: { x: number; y: number; w: number; h: number };
  /** #68: where the floor gets wet on damp ground, where the roof drips, and where the rain pools. */
  wet: Pt[]; drips: Pt[]; pool?: Pt;
}
/** How close to the fire's middle you can stand in a room (room px). */
const FIRE_CLEAR = 9;
const LAYOUTS: Record<Kind, Layout> = {
  cabin: {
    w: 200, h: 150, wall: 34,
    floor: { x0: 22, y0: 46, x1: 178, y1: 136 },
    door: { x0: 86, x1: 114, y: 138 },
    fire: [40, 40], bed: [158, 66], wood: [26, 84], food: [96, 22], tools: [66, 30], comfort: [118, 96],
    window: { x: 128, y: 8, w: 28, h: 18 },
    wet: [], drips: [], // a floor of poles off the ground, and chinked walls
  },
  aframe: {
    w: 170, h: 130, wall: 40,
    floor: { x0: 40, y0: 44, x1: 130, y1: 118 },
    door: { x0: 72, x1: 98, y: 120 },
    fire: [85, 88], bed: [85, 58], wood: [44, 92], food: [85, 18], tools: [118, 74], comfort: [114, 52], // fire mid-floor, clear of the doorway
    wet: [[54, 64], [114, 104], [66, 112]], drips: [[56, 50], [118, 90]], pool: [102, 113],
  },
  debris: {
    w: 150, h: 100, wall: 22,
    floor: { x0: 38, y0: 34, x1: 112, y1: 80 },
    door: { x0: 32, x1: 56, y: 84 },
    fire: [44, 94], bed: [82, 52], wood: [106, 76], food: [60, 30], tools: [106, 40], comfort: [62, 66],
    wet: [[50, 58], [96, 70], [74, 76]], drips: [[56, 46], [92, 72]], pool: [60, 76],
  },
};

/**
 * #85: paints a room-sized texture for the tilted view: the wall band above L.wall stretched by UP,
 * the floor below it as painted (roomY). Drawn in two clipped passes of the same painting.
 */
function makeRoom(scene: Phaser.Scene, key: string, L: Layout, draw: (c: Ctx) => void) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const A = OBJ_ART, W = Math.ceil(L.w * A), split = L.wall * UP * A, H = Math.ceil(roomY(L.h, L.wall) * A);
  const t = scene.textures.createCanvas(key, W, H)!;
  const c = t.getContext();
  for (const wall of [true, false]) {
    c.save();
    c.beginPath();
    if (wall) c.rect(0, 0, W, split); else c.rect(0, split, W, H - split);
    c.clip();
    if (wall) c.scale(A, A * UP);
    else { c.translate(0, L.wall * (UP - 1) * A); c.scale(A, A); }
    c.lineJoin = 'round'; c.lineCap = 'round';
    draw(c);
    c.restore();
  }
  t.refresh();
}

/** What the room shows; it's redrawn only when this changes. */
function roomKey(ws: WorldScene, st: Structure, extra: string): string {
  const g = ws.game2, s = g.s;
  const fire = coverFire(ws, st);
  const inv = s.inv;
  const food = ['fish_raw', 'fish_cooked', 'fish_dried', 'meat_raw', 'meat_cooked', 'meat_dried', 'fish_salted', 'meat_salted', 'fat', 'berries', 'mushrooms', 'roots', 'bannock', 'flour', 'trailmix', 'pemmican', 'bars']
    .map((k) => Math.min(3, Math.ceil(inv[k] ?? 0))).join('');
  return [fire ? fireKey(fire.fuel, fire.coals) : '-', Math.min(9, timber(g)), Math.min(6, g.count('stick')), g.count('bark') > 0 ? 1 : 0,
    food, s.kit.join(','), (st.wear ?? 0) > 50 ? 1 : 0, snowCover(g.season) > 0.4 ? 1 : 0, st.tarped ? 1 : 0, g.count('water') > 0 ? 1 : 0, g.count('firstaid') > 0 ? 1 : 0,
    g.count('cordage') > 0 ? 1 : 0, g.count('bough') > 0 ? 1 : 0, g.count('spear') > 0 ? 1 : 0, g.count('snowshoes') > 0 ? 1 : 0, (s.gear?.bonehooks ?? 0) > 0 ? 1 : 0, (s.carved ?? []).join(','), extra].join('|');
}
function coverFire(ws: WorldScene, st: Structure): Structure | null {
  const g = ws.game2;
  return g.s.structures.find((f) => f.type === 'campfire' && f.built && g.coverFor(f)?.id === st.id) ?? null;
}

export class InteriorScene extends Phaser.Scene {
  private ws!: WorldScene;
  private st!: Structure;
  private kind: Kind = 'cabin';
  private L!: Layout;
  private room!: Phaser.GameObjects.Image;
  private fire: Phaser.GameObjects.Image | null = null;
  private tier: FireTier = 2;
  private look: FireLook = fireLook(200, 0);
  private glow: Phaser.GameObjects.Image | null = null;
  private burning = false;
  private player!: Phaser.GameObjects.Image;
  private pos = { x: 0, y: 0 };
  private facing: Facing = 'up';
  /** Real ms you've stood where you are. */
  private stood = 0;
  private walkT = 0;
  private flameAcc = 0;
  private key = '';
  private light!: Phaser.Textures.CanvasTexture;
  private win: Phaser.Textures.CanvasTexture | null = null;
  private flakes: { x: number; y: number; z: number }[] = [];
  private t = 0;
  private smoke: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  // #68: the warmth and the damp.
  private damp = 0;
  private warm = 0;
  private frostShown = 0;
  private frostImgs: Phaser.GameObjects.Image[] = [];
  private wet = { patches: 0, drip: false, pool: false };
  private drips: { x: number; y: number; next: number; fall: number; drop: Phaser.GameObjects.Image; splash: Phaser.GameObjects.Image }[] = [];
  private haze: { img: Phaser.GameObjects.Image; x: number; y: number; ph: number }[] = [];
  private breath!: Breath;
  private center = { x: 0, y: 0 };

  constructor() { super('Interior'); }

  init(data: { world: WorldScene; shelter: Structure }) {
    this.ws = data.world;
    this.st = data.shelter;
    this.kind = data.shelter.type as Kind;
    this.L = LAYOUTS[this.kind];
    this.key = '';
    this.fire = null; this.glow = null; this.smoke = null; this.win = null;
    this.damp = data.world.game2.groundDamp(data.shelter);
    this.frostImgs = []; this.drips = []; this.haze = [];
  }

  create() {
    const L = this.L;
    this.cameras.main.setBackgroundColor('#000000');
    this.room = this.add.image(0, 0, '__DEFAULT').setOrigin(0, 0).setDepth(0);
    this.refresh();
    // #68: frost creeps in from the walls in three rings; it's drawn once per kind of shelter.
    for (let k = 0; k < 3; k++) {
      const key = `int_frost_${this.kind}_${k}`;
      if (!this.textures.exists(key)) makeRoom(this, key, L, (c) => frostRing(c, this.kind, L, k));
      this.frostImgs.push(this.add.image(0, 0, key).setOrigin(0, 0).setScale(1 / OBJ_ART).setDepth(2).setAlpha(0));
    }
    this.warm = warmth(this.heat());
    this.frostShown = frostLevel(this.heat(), this.ws.game2.air);
    this.showFrost();
    if (!this.textures.exists('int_splash')) make(this, 'int_splash', 6, 3, (c) => {
      c.beginPath(); c.ellipse(3, 1.5, 2.4, 1, 0, 0, Math.PI * 2); c.strokeStyle = 'rgba(200,222,245,0.9)'; c.lineWidth = 0.35; c.stroke();
    });
    for (const [x, y] of L.drips) {
      this.drips.push({
        x, y, next: Math.random() * 1.5, fall: -1,
        drop: stand(this.add.image(x, this.ry(y), 'drip'), 1 / OBJ_ART).setDepth(4000).setVisible(false),
        splash: this.add.image(x, this.ry(y), 'int_splash').setScale(1 / OBJ_ART).setDepth(y - 1).setVisible(false),
      });
    }
    if (this.kind === 'debris') {
      for (const [x, y, size] of [[52, 34, 56], [80, 28, 64], [104, 38, 52], [70, 48, 60]]) {
        const img = this.add.image(x, this.ry(y), 'puff').setScale(size / 8 / OBJ_ART).setTint(0xb4b8bc).setDepth(4500).setAlpha(0);
        this.haze.push({ img, x, y: this.ry(y), ph: Math.random() * 6.28 });
      }
    }
    this.breath = new Breath(this, UP);
    if (L.window) {
      const k = 'int_window';
      if (this.textures.exists(k)) this.textures.remove(k);
      this.win = this.textures.createCanvas(k, L.window.w * 4, L.window.h * 4)!;
      stand(this.add.image(L.window.x, this.ry(L.window.y), k).setOrigin(0, 0), 0.25).setDepth(1);
    }
    // Light: a soft map multiplied over the room (half a room unit per texel).
    if (this.textures.exists('int_light')) this.textures.remove('int_light');
    this.light = this.textures.createCanvas('int_light', Math.ceil(L.w / 2), Math.ceil(this.ry(L.h) / 2))!;
    this.add.image(0, 0, 'int_light').setOrigin(0, 0).setScale(2).setDepth(5000).setBlendMode(Phaser.BlendModes.MULTIPLY);
    // You come in through the door.
    this.pos = { x: (L.door.x0 + L.door.x1) / 2, y: L.floor.y1 - 2 };
    this.facing = 'up'; this.stood = 0;
    this.player = stand(this.add.image(this.pos.x, this.ry(this.pos.y), 'surv_up0').setOrigin(0.5, 1), 1 / OBJ_ART);
    this.fit();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.fit, this);
    whenGone(this, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.fit, this));
  }

  /** The whole room fits the screen, a little smaller on phones to leave room for the buttons. */
  private fit() {
    const cam = this.cameras.main, L = this.L;
    const W = this.scale.width, H = this.scale.height;
    const cssW = W / view.dpr;
    // Leave the HUD its corners: the info box at the top and the buttons at the bottom.
    const padTop = (cssW < 700 ? 150 : 150) * view.dpr, padBottom = (cssW < 700 ? 150 : 135) * view.dpr;
    // #85: the same tilted camera as the world (zoomed VIEW_K as much up and down).
    const tall = this.ry(L.h);
    const z = roomZoom(W, H, view.dpr, { w: L.w, tall }, (padTop + padBottom) / view.dpr);
    cam.setSize(W, H);
    cam.setZoom(z, z * VIEW_K);
    this.center = { x: L.w / 2, y: tall / 2 - ((padTop - padBottom) / 2) / (z * VIEW_K) };
    cam.centerOn(this.center.x, this.center.y);
  }

  /** #84: the room swims a little when you're weak (CSS px, from the World scene each frame). */
  swayBy(x: number, y: number) {
    const cam = this.cameras?.main;
    if (!cam || !this.room) return;
    cam.centerOn(this.center.x + x * view.dpr / cam.zoomX, this.center.y + y * view.dpr / cam.zoomY);
  }

  /** Redraws the room if what's in it changed. */
  refresh() {
    if (!this.ws || !this.room) return;
    const g = this.ws.game2, wx = g.climate.weather;
    this.wet = { patches: wetPatches(this.damp), drip: dripping(this.damp, wx, this.warm, thawing(g.air, snowCover(g.season))), pool: puddle(this.damp, wx) };
    const k = roomKey(this.ws, this.st, `${this.wet.patches}${this.wet.drip ? 1 : 0}${this.wet.pool ? 1 : 0}`);
    if (k === this.key) return;
    this.key = k;
    const tex = `int_room_${this.kind}`;
    const L = this.L;
    makeRoom(this, tex, L, (c) => this.drawRoom(c));
    this.room.setTexture(tex).setScale(1 / OBJ_ART);
    this.placeFire();
  }

  private placeFire() {
    this.fire?.destroy(); this.glow?.destroy(); this.smoke?.destroy();
    this.fire = null; this.glow = null; this.smoke = null;
    const f = coverFire(this.ws, this.st);
    if (!f) { this.burning = false; return; }
    this.burning = f.fuel > 0;
    // #54: the same fuel-by-eye look as outside.
    this.tier = fireTier(f.fuel);
    this.look = fireLook(f.fuel, f.coals);
    const coals = !this.burning && coalStep(f.coals) > 0;
    const [fx, fy] = this.L.fire;
    const key = this.burning ? `fire${this.tier}_0` : coals ? `coals${coalStep(f.coals)}` : 'campfire_out';
    const sc = this.kind === 'cabin' ? 0.95 : 1.15;
    // The stone ring sits 4 px above the bottom on every fire texture.
    const tex = this.textures.get(key).getSourceImage() as { height: number };
    const hh = tex.height / OBJ_ART;
    const y = this.ry(fy);
    this.fire = stand(this.add.image(fx, y, key).setOrigin(0.5, (hh - 3.24) / hh), sc / OBJ_ART).setDepth(fy);
    if (this.burning || coals) this.glow = stand(this.add.image(fx, y - lift(4), 'glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(6000), (this.burning ? 4 * FIRE_SIZE[this.tier] : 1.6 * this.look.glowA) / OBJ_ART);
    if (this.burning && this.kind !== 'cabin') {
      this.smoke = this.add.particles(fx, y - lift(8), 'puff', {
        lifespan: { min: 1800, max: 2600 }, frequency: this.look.smokeEvery * 1.25, quantity: 1,
        speedY: { min: -12, max: -6 }, speedX: { min: -2, max: 2 },
        scale: { start: 0.16, end: this.look.smokeEnd * 0.9 }, alpha: { start: this.look.smokeA * 0.75, end: 0 }, tint: 0xcfd3d6,
      }).setDepth(fy + 1).setScale(1, UP);
    }
  }

  /** #85: where a room point (room units) is drawn in the tilted room. */
  private ry(y: number) { return roomY(y, this.L.wall); }

  update(_t: number, deltaMs: number) {
    const ws = this.ws, g = ws.game2;
    const dt = Math.min(deltaMs, 100) / 1000;
    this.t += dt;
    if (!ws.inside) return;
    // The fire, food and woodpile change as you work: check now and then.
    this.flameAcc += dt;
    if (this.flameAcc > 0.11) {
      this.flameAcc = 0;
      if (this.burning && this.fire) this.fire.setTexture(`fire${this.tier}_${(Math.random() * FLAME_FRAMES) | 0}`);
      this.refresh();
    }
    if (this.glow) this.glow.setAlpha((this.burning ? 0.55 : 0.35) * this.look.glowA * (0.85 + (Math.sin(this.time.now / 120) * 0.08 + Math.random() * 0.07) * (1 + this.look.flicker * 2)));
    const dark = darkness(dayOf(g.s.minute), hourOf(g.s.minute));
    // #68: the fire's heat held in the walls, and the frost when it's gone. It melts slower than you'd like.
    const heat = this.heat();
    this.warm = warmth(heat);
    const frost = frostLevel(heat, g.air);
    this.frostShown = frost > this.frostShown ? Math.min(frost, this.frostShown + dt * 0.5) : Math.max(frost, this.frostShown - dt * 0.12);
    this.showFrost();
    this.drawLight(dark);
    this.drawWindow(dt, dark);
    this.animateDrips(dt);
    this.animateHaze();

    // Walking round the room (looks only).
    const busy = ws.isBusy() || ws.ui.paused() || !!g.s.exit;
    const { mx, my, throttle } = busy ? { mx: 0, my: 0, throttle: 0 } : ws.moveInput();
    const moving = mx !== 0 || my !== 0;
    const motion = bodyMotion(g.s.survivor, g.s.frostbite);
    const F = this.L.floor, D = this.L.door;
    if (moving) {
      const len = Math.hypot(mx, my) || 1;
      const sp = 34 * throttle;
      let nx = this.pos.x + (mx / len) * sp * dt, ny = this.pos.y + (my / len) * sp * dt;
      const atDoor = nx > D.x0 + 4 && nx < D.x1 - 4;
      nx = Math.max(F.x0, Math.min(F.x1, nx));
      if (ny > F.y1 && atDoor) {
        // Out through the door.
        if (ny > F.y1 + 6) { ws.leaveShelter(); return; }
      } else ny = Math.max(F.y0, Math.min(F.y1, ny));
      // You walk round the fire, not through it.
      const [fx, fy] = this.L.fire;
      if (coverFire(ws, this.st) && Math.hypot(nx - fx, ny - fy) < FIRE_CLEAR && Math.hypot(nx - fx, ny - fy) < Math.hypot(this.pos.x - fx, this.pos.y - fy)) { nx = this.pos.x; ny = this.pos.y; }
      this.pos.x = nx; this.pos.y = ny;
      this.facing = Math.abs(mx) > Math.abs(my) * 1.1 ? 'side' : my < 0 ? 'up' : 'down';
      if (Math.abs(mx) > 0.2) this.player.setFlipX(mx < 0);
      const f0 = Math.floor(this.walkT) % WALK_FRAMES;
      this.walkT += dt * 7.5 * Math.max(0.5, throttle) * motion.cadence * (motion.limp ? limpRate(f0) : 1);
    } else this.walkT = 0;
    // Deep winter: shut in for days, you can't stand still in here either.
    this.stood = moving || busy || ws.radioUp() ? 0 : this.stood + dt * 1000;
    const fidget = ws.fidget(this.stood);
    if (fidget) { this.facing = fidget.facing; this.player.setFlipX(fidget.flip); }
    if (this.facing !== 'side') this.player.setFlipX(false);
    const frame = moving ? Math.floor(this.walkT) % WALK_FRAMES : fidget?.frame ?? 0;
    // #53: the same body as outside: its look, a shiver or a sway standing still.
    const look = bodyKey(bodyLook(g.s.survivor, g.s.frostbite));
    // #72: the radio up for a check-in.
    this.player.setTexture(!moving && ws.radioUp() ? radioTexture(this, this.facing, look) : survTexture(this, this.facing, frame, look));
    const now = this.time.now;
    const shake = moving ? 0 : (motion.shiver ? (Math.floor(now / 45) % 2 ? 1 : -1) * motion.shiver : 0) + Math.sin(now / 700) * motion.sway;
    // #119: and the dry swallow, the cough and the parched bob, timed with their sound by the world screen.
    this.player.setPosition(this.pos.x + shake, this.ry(this.pos.y) + 1 + ws.thirstDy(moving)).setDepth(this.pos.y);
    // #67/#68: your breath shows in a cold room.
    this.breath.update(dt, roomAir(g.air, this.warm), ws.isBusy() ? 'work' : moving ? 'walk' : 'rest', g.s.exit ? [] : [this.mouth()]);
  }

  /** For checks: what the room shows of its warmth and damp. */
  stats() {
    return {
      frost: this.frostShown, warm: this.warm, patches: this.wet.patches, drip: this.wet.drip, pool: this.wet.pool,
      drops: this.drips.filter((d) => d.drop.visible || d.splash.visible).length, haze: this.haze.filter((h) => h.img.visible).length, breaths: this.breath.count(),
    };
  }

  /** What the room knows about its fire and the heat in its walls. */
  private heat(): Heat {
    return roomHeat(this.ws.game2, this.st);
  }

  private showFrost() {
    const rings = frostRings(this.frostShown);
    this.frostImgs.forEach((img, k) => img.setAlpha(rings[k] * 0.9).setVisible(rings[k] > 0.01));
  }

  /** Your face, as outside (#67). */
  private mouth(): Mouth {
    const p = this.player, d = p.depth;
    if (this.facing === 'side') { const dir = p.flipX ? -1 : 1; return { id: 'you', x: p.x + dir * 4, y: p.y - lift(17), dir, dy: 0, big: 1, depth: d + 1 }; }
    if (this.facing === 'up') return { id: 'you', x: p.x, y: p.y - lift(19), dir: 0, dy: -1, big: 1, depth: d - 1 };
    return { id: 'you', x: p.x, y: p.y - lift(16), dir: 0, dy: 1, big: 1, depth: d + 1 };
  }

  /** #68: a drop now and then from the roof on a damp site, with a little splash where it lands. */
  private animateDrips(dt: number) {
    const on = this.wet.drip;
    this.drips.forEach((d, i) => {
      if (!on || i >= (this.damp >= 1 ? 2 : 1)) { d.drop.setVisible(false); d.splash.setVisible(false); d.fall = -1; return; }
      if (d.fall < 0) {
        d.next -= dt;
        if (d.next <= 0) { d.fall = 0; d.next = dripGap(this.damp, Math.random()); }
        return;
      }
      d.fall += dt;
      const FALL = 0.3, SPLASH = 0.35;
      if (d.fall < FALL) {
        const k = d.fall / FALL;
        d.drop.setVisible(true).setPosition(d.x, this.ry(d.y) - lift(16 - 16 * k * k)).setAlpha(0.95);
      } else if (d.fall < FALL + SPLASH) {
        const k = (d.fall - FALL) / SPLASH;
        d.drop.setVisible(false);
        d.splash.setVisible(true).setScale((0.6 + k * 0.9) / OBJ_ART).setAlpha(0.8 * (1 - k));
      } else { d.splash.setVisible(false); d.fall = -1; }
    });
  }

  /** #68: wood smoke hanging under the roof of a debris hut with a fire going. */
  private animateHaze() {
    const k = smokeHaze(this.kind, this.burning, this.look.smokeA), t = this.time.now / 1000;
    for (const h of this.haze) {
      h.img.setVisible(k > 0);
      if (k > 0) h.img.setPosition(h.x + Math.sin(t * 0.21 + h.ph) * 5, h.y + Math.sin(t * 0.13 + h.ph * 2) * 2).setAlpha(k * (0.2 + 0.05 * Math.sin(t * 0.4 + h.ph)));
    }
  }

  private drawLight(dark: number) {
    const c = this.light.getContext(), L = this.L;
    const w = this.light.width, h = this.light.height;
    // Daylight comes in dimmer than outside; a hut of leaves is dim all day.
    const dayIn = this.kind === 'cabin' ? [218, 208, 192] : this.kind === 'aframe' ? [196, 188, 172] : [170, 160, 142];
    const night = [46, 46, 70];
    const k = Math.pow(dark, 1.1);
    // #68: amber while the walls hold the fire's heat, blue-grey once the frost is in.
    const tone = roomTone(this.warm, this.frostShown);
    const col = [0, 1, 2].map((i) => Math.min(255, (dayIn[i] + (night[i] - dayIn[i]) * k) * tone[i]));
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'lighter';
    const pool = (x: number, y0: number, r: number, rgb: string, a: number) => {
      const y = this.ry(y0);
      const g = c.createRadialGradient(x / 2, y / 2, 0, x / 2, y / 2, r / 2);
      g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.5, `rgba(${rgb},${a * 0.45})`); g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    };
    const [fx, fy] = L.fire;
    const flick = 1 + (Math.sin(this.time.now / 90) * 0.04 + Math.random() * 0.03) * (1 + this.look.flicker * 2.4);
    if (this.burning) pool(fx, fy - 6, 160 * (this.look.r / 96) * flick, '250,176,100', 0.9 * this.look.a / 0.87);
    else if (this.glow) pool(fx, fy - 2, 40 * (this.look.r / 28), '255,110,60', 0.4 * this.look.a / 0.52);
    // Daylight through the window and the doorway.
    const day = 1 - dark;
    if (day > 0.05) {
      if (L.window) pool(L.window.x + L.window.w / 2, L.window.y + 34, 70, '255,250,235', 0.35 * day);
      pool((L.door.x0 + L.door.x1) / 2, L.door.y, 60, '250,250,240', 0.3 * day);
    }
    // Your headlamp when there's no fire after dark.
    if (!this.burning && dark > 0.3) pool(this.pos.x, this.pos.y - 10, 60, '205,214,232', 0.6);
    this.light.refresh();
  }

  /** The cabin window: the sky outside by time of day, with the weather falling past. */
  private drawWindow(dt: number, dark: number) {
    if (!this.win || !this.L.window) return;
    const g = this.ws.game2, wx = g.climate.weather;
    const c = this.win.getContext(), W = this.win.width, H = this.win.height;
    const day = [176, 204, 226], dusk = [236, 150, 110], night = [14, 20, 44], grey = [170, 178, 188];
    const cloudy = wx === 'overcast' || wx === 'rain' || wx === 'snow' || wx === 'blizzard';
    let top = cloudy ? grey : day;
    const twi = Math.max(0, Math.sin(Math.min(1, dark * 1.6) * Math.PI));
    top = top.map((v, i) => v + (dusk[i] - v) * twi * 0.5);
    top = top.map((v, i) => v + (night[i] - v) * Math.pow(dark, 1.2));
    const grd = c.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, `rgb(${top.map((v) => v | 0).join(',')})`);
    grd.addColorStop(1, `rgb(${top.map((v) => Math.min(255, v * 1.15 + 10) | 0).join(',')})`);
    c.fillStyle = grd; c.fillRect(0, 0, W, H);
    // Spruce tops against the sky, snow on the ground.
    const snowy = snowCover(g.season) > 0.4;
    c.fillStyle = dark > 0.6 ? '#0a1210' : '#22402e';
    for (let i = 0; i < 6; i++) {
      const x = (i + 0.3) * W / 5.5, b = H * 0.8, hh = H * (0.35 + ((i * 37) % 5) * 0.05);
      c.beginPath(); c.moveTo(x, b - hh); c.lineTo(x + W * 0.09, b); c.lineTo(x - W * 0.09, b); c.closePath(); c.fill();
    }
    c.fillStyle = snowy ? (dark > 0.6 ? '#4a5470' : '#e6edf4') : (dark > 0.6 ? '#141a14' : '#5a6a3a');
    c.fillRect(0, H * 0.78, W, H * 0.22);
    if (dark > 0.7 && !cloudy) {
      c.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 9; i++) c.fillRect((i * 53) % W, (i * 29) % (H * 0.5), 1.5, 1.5);
    }
    // Falling snow or rain.
    const n = wx === 'snow' ? 26 : wx === 'blizzard' ? 60 : wx === 'rain' ? 30 : 0;
    while (this.flakes.length < n) this.flakes.push({ x: Math.random() * W, y: Math.random() * H, z: Math.random() });
    if (this.flakes.length > n) this.flakes.length = n;
    for (const f of this.flakes) {
      const v = wx === 'rain' ? 220 : wx === 'blizzard' ? 90 : 26;
      f.y += (v + f.z * v) * dt; f.x -= (wx === 'blizzard' ? 120 : 14) * dt;
      if (f.y > H) { f.y = -2; f.x = Math.random() * (W + 40); }
      if (f.x < -2) f.x += W + 4;
      if (wx === 'rain') { c.fillStyle = 'rgba(200,215,235,0.7)'; c.fillRect(f.x, f.y, 1, 5); }
      else { c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(f.x, f.y, 1 + f.z * 1.2, 0, 6.283); c.fill(); }
    }
    // Frost in the corners when it's cold, and over the glass once the cabin's heat is gone (#68).
    const fa = Math.max(snowy ? 0.45 : 0, this.frostShown);
    if (fa > 0.01) {
      const corner = (x: number, y: number, r: number, a: number) => {
        const fr = c.createRadialGradient(x, y, 0, x, y, r);
        fr.addColorStop(0, `rgba(230,240,250,${a})`); fr.addColorStop(1, 'rgba(230,240,250,0)');
        c.fillStyle = fr; c.fillRect(0, 0, W, H);
      };
      corner(0, H, W * (0.4 + 0.35 * fa), 0.65 * fa + 0.1);
      if (this.frostShown > 0.3) corner(W, 0, W * 0.5 * this.frostShown, 0.55 * this.frostShown);
    }
    this.win.refresh();
  }

  // ------------------------------------------------------------------ Drawing the room

  private drawRoom(c: Ctx) {
    const ws = this.ws, g = ws.game2, st = this.st, L = this.L;
    const has = (k: string) => g.s.kit.includes(k);
    const snowy = snowCover(g.season) > 0.4;
    const worn = (st.wear ?? 0) > 50;
    if (this.kind === 'cabin') cabinShell(c, L, snowy, worn);
    else if (this.kind === 'aframe') aframeShell(c, L, snowy, worn, !!st.tarped);
    else debrisShell(c, L, snowy, worn);
    // #68: damp ground: dark wet patches, beads on the walls, wet spots under the drips, a puddle in the rain.
    if (this.wet.patches > 0) damp(c, L, this.kind, this.wet.patches, this.damp, this.wet.drip, this.wet.pool, st.id);

    const fire = coverFire(ws, st);
    if (this.kind === 'cabin') hearth(c, L.fire, !!fire);
    else if (fire) fireBed(c, L.fire);

    // Bedding: boughs underneath, then whatever you brought.
    bed(c, L.bed, { sheet: has('groundsheet'), pad: has('pad'), bag: has('bag'), blanket: has('blanket'), boughs: true }, this.kind);
    woodpile(c, L.wood, timber(g), g.count('stick'), g.count('bark') > 0, g.count('bough') > 0);
    const inv = g.s.inv;
    foodLine(c, L.food, this.kind, {
      fish: Math.ceil((inv.fish_raw ?? 0) + (inv.fish_cooked ?? 0)), dried: Math.ceil((inv.fish_dried ?? 0) + (inv.meat_dried ?? 0) + (inv.fish_salted ?? 0) + (inv.meat_salted ?? 0)),
      meat: Math.ceil((inv.meat_raw ?? 0) + (inv.meat_cooked ?? 0) + (inv.fat ?? 0)),
    });
    tools(c, L.tools, this.kind, (k) => has(k), {
      spear: g.count('spear') > 0, snowshoes: g.count('snowshoes') > 0, cord: g.count('cordage') > 0 || has('paracord') || has('rope'),
    });
    floorThings(c, L, this.kind, (k) => has(k), {
      water: g.count('water') > 0, firstaid: g.count('firstaid') > 0,
      packs: ['trailmix', 'pemmican', 'bars', 'flour', 'bannock'].filter((k) => (inv[k] ?? 0) > 0).length,
      berries: (inv.berries ?? 0) + (inv.mushrooms ?? 0) + (inv.roots ?? 0) > 0,
      carved: g.s.carved ?? [],
    });
  }
}

// ------------------------------------------------------------------ Frost and damp (#68)

/** A stretch of wall foot: where it runs, the way into the room, and (if any) the way up the wall face we can see. */
interface WallFoot { a: Pt; b: Pt; inward: number; up?: number }

function wallFeet(kind: Kind, L: Layout): WallFoot[] {
  const D = L.door, down = Math.PI / 2, up = -Math.PI / 2;
  if (kind === 'cabin') {
    return [
      { a: [12, 34], b: [188, 34], inward: down, up },
      { a: [12, 34], b: [12, 140], inward: 0, up: Math.PI },
      { a: [188, 34], b: [188, 140], inward: Math.PI, up: 0 },
      { a: [12, 140], b: [D.x0, 140], inward: up },
      { a: [D.x1, 140], b: [188, 140], inward: up },
    ];
  }
  if (kind === 'aframe') {
    return [
      { a: [38, 40], b: [132, 40], inward: down, up },
      { a: [38, 30], b: [38, 122], inward: 0, up: Math.PI },
      { a: [132, 30], b: [132, 122], inward: Math.PI, up: 0 },
    ];
  }
  // The debris hut's ring of leaves, all the way round but the way in.
  const out: WallFoot[] = [], cx = L.w / 2, cy = L.h / 2 + 4, rx = L.w / 2 - 14, ry = L.h / 2 - 13, n = 28;
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * Math.PI * 2, t1 = ((i + 1) / n) * Math.PI * 2;
    const a: Pt = [cx + Math.cos(t0) * rx, cy + Math.sin(t0) * ry], b: Pt = [cx + Math.cos(t1) * rx, cy + Math.sin(t1) * ry];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    if (my > L.h - 22 && mx > D.x0 - 8 && mx < D.x1 + 8) continue;
    const inward = Math.atan2(cy - my, cx - mx);
    out.push({ a, b, inward, up: inward + Math.PI });
  }
  return out;
}

/** One frost fern: a wandering stem with feathered barbs, and barbs on the barbs. Added to the current path. */
function fern(c: Ctx, x: number, y: number, ang: number, len: number, r: () => number, depth: number) {
  const steps = Math.max(3, Math.round(len / 1.3)), seg = len / steps;
  let px = x, py = y, a = ang;
  const knots: [number, number, number, number][] = [];
  c.moveTo(px, py);
  for (let i = 1; i <= steps; i++) {
    a += (r() - 0.5) * 0.3;
    px += Math.cos(a) * seg; py += Math.sin(a) * seg;
    c.lineTo(px, py);
    knots.push([px, py, a, i]);
  }
  if (depth <= 0) return;
  for (const [bx, by, ba, i] of knots) {
    const bl = len * (1 - i / steps) * 0.42 + 0.7;
    for (const side of [-1, 1]) {
      const sa = ba + side * (0.9 + r() * 0.3);
      if (depth > 1 && bl > 2.6) fern(c, bx, by, sa, bl, r, depth - 1);
      else { c.moveTo(bx, by); c.lineTo(bx + Math.cos(sa) * bl, by + Math.sin(sa) * bl); }
    }
  }
}

/**
 * Frost ring k (0 at the wall foot, 2 furthest out): a rime of white along the walls and ferns of
 * frost growing out over the floor and up the wall faces, longer and thicker in the corners.
 */
function frostRing(c: Ctx, kind: Kind, L: Layout, k: number) {
  const r = rnd(611 + k * 17 + kind.length * 101);
  const feet = wallFeet(kind, L);
  // A thin, patchy rime along the foot of the walls.
  const band = [4, 7, 10][k], bandA = [0.13, 0.07, 0.045][k];
  for (const f of feet) {
    const len = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
    for (let d = 0; d <= len; d += 3) {
      const x = f.a[0] + (f.b[0] - f.a[0]) * (d / len), y = f.a[1] + (f.b[1] - f.a[1]) * (d / len);
      const a = bandA * (0.3 + r() * 1.1), rad = band * (0.7 + r() * 0.6);
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(232,240,250,${a})`); g.addColorStop(1, 'rgba(232,240,250,0)');
      c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }
  // Ferns of frost: up the wall faces we can see, and shorter ones out over the floor.
  const lens = [[4, 8], [7, 13], [10, 18]][k], every = [8, 7, 6.5][k];
  c.beginPath();
  for (const f of feet) {
    const len = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
    const n = Math.max(1, Math.round(len / every));
    for (let i = 0; i < n; i++) {
      const t = (i + r()) / n;
      const x = f.a[0] + (f.b[0] - f.a[0]) * t, y = f.a[1] + (f.b[1] - f.a[1]) * t;
      // Corners frost first and furthest.
      const corner = Math.min(t, 1 - t) * len < 10 ? 1.4 : 1;
      const l = (lens[0] + r() * (lens[1] - lens[0])) * corner;
      if (f.up !== undefined && r() < 0.75) fern(c, x, y, f.up + (r() - 0.5) * 1.1, l, r, 2);
      if (r() < 0.6) fern(c, x, y, f.inward + (r() - 0.5) * 1.2, l * 0.65, r, 1);
    }
  }
  // A soft glow round the crystals, then the crystals themselves.
  c.strokeStyle = 'rgba(220,232,248,0.16)'; c.lineWidth = 0.7; c.stroke();
  c.strokeStyle = 'rgba(240,247,255,0.8)'; c.lineWidth = 0.17; c.stroke();
  // Glints where the crystals catch the light.
  for (const f of feet) for (let i = 0; i < 3 + k * 2; i++) {
    const t = r(), back = f.up ?? f.inward, d = r() * lens[1];
    circle(c, f.a[0] + (f.b[0] - f.a[0]) * t + Math.cos(back) * d, f.a[1] + (f.b[1] - f.a[1]) * t + Math.sin(back) * d, 0.28, 'rgba(255,255,255,0.95)');
  }
}

/** Damp ground (#68): dark wet patches on the floor, beads of water on the walls, wet spots under the drips, a puddle in the rain. */
function damp(c: Ctx, L: Layout, kind: Kind, patches: number, wetness: number, drip: boolean, pool: boolean, id: number) {
  const r = rnd(900 + id);
  // Soaked ground: soft dark blots that run together, with a wet sheen here and there.
  const blot = (x: number, y: number, size: number, a: number) => {
    for (let i = 0; i < 6; i++) {
      const bx = x + (r() - 0.5) * size, by = y + (r() - 0.5) * size * 0.6, rad = size * (0.35 + r() * 0.3);
      const g = c.createRadialGradient(bx, by, 0, bx, by, rad);
      g.addColorStop(0, `rgba(12,8,4,${a})`); g.addColorStop(0.6, `rgba(12,8,4,${a * 0.7})`); g.addColorStop(1, 'rgba(12,8,4,0)');
      c.save(); c.translate(bx, by); c.scale(1, 0.6); c.translate(-bx, -by);
      c.fillStyle = g; c.fillRect(bx - rad, by - rad, rad * 2, rad * 2);
      c.restore();
    }
    for (let i = 0; i < 3; i++) ellipse(c, x + (r() - 0.5) * size * 0.7, y + (r() - 0.5) * size * 0.35, 1 + r() * 1.2, 0.3, 'rgba(200,218,238,0.3)', (r() - 0.5) * 0.5);
  };
  for (let i = 0; i < Math.min(patches, L.wet.length); i++) blot(L.wet[i][0], L.wet[i][1], 10 + wetness * 6, 0.26 + wetness * 0.1);
  if (drip) for (const [x, y] of L.drips) blot(x, y, 5, 0.26);
  if (pool && L.pool) {
    // Standing water: dark at the edge, the grey sky in it, a glint.
    const [x, y] = L.pool;
    ellipse(c, x, y, 11.5, 4.8, 'rgba(14,10,6,0.35)');
    const g = c.createLinearGradient(x, y - 4, x, y + 4);
    g.addColorStop(0, 'rgba(150,166,186,0.75)'); g.addColorStop(0.55, 'rgba(92,106,124,0.75)'); g.addColorStop(1, 'rgba(60,70,82,0.7)');
    ellipse(c, x, y, 10, 3.9, g);
    line(c, [[x - 6, y - 1.5], [x - 1, y - 2.2]], 'rgba(235,242,250,0.7)', 0.35);
    line(c, [[x + 2, y + 1.2], [x + 5, y + 0.8]], 'rgba(235,242,250,0.4)', 0.25);
  }
  // Beads of water on the inside of the walls.
  const feet = wallFeet(kind, L);
  for (let i = 0; i < Math.round(wetness * 30); i++) {
    const f = feet[(r() * feet.length) | 0], t = r();
    const back = f.up ?? f.inward + Math.PI, d = 1 + r() * 6;
    const x = f.a[0] + (f.b[0] - f.a[0]) * t + Math.cos(back) * d, y = f.a[1] + (f.b[1] - f.a[1]) * t + Math.sin(back) * d;
    circle(c, x, y, 0.42, 'rgba(140,168,200,0.55)');
    circle(c, x - 0.12, y - 0.15, 0.13, 'rgba(240,248,255,0.85)');
  }
}

// ------------------------------------------------------------------ Shells

function planks(c: Ctx, x0: number, y0: number, x1: number, y1: number) {
  const r = rnd(5);
  for (let x = x0, i = 0; x < x1; x += 11, i++) {
    const w = Math.min(11, x1 - x);
    const tone = ['#8a6844', '#7f5f3c', '#94724c', '#866440'][i % 4];
    c.fillStyle = tone; c.fillRect(x, y0, w, y1 - y0);
    // Grain and knots.
    for (let k = 0; k < 6; k++) { const gx = x + 1 + r() * (w - 2); line(c, [[gx, y0 + r() * (y1 - y0) * 0.5], [gx + (r() - 0.5), y0 + (0.4 + r() * 0.6) * (y1 - y0)]], 'rgba(60,40,20,0.22)', 0.35); }
    if (r() < 0.6) ellipse(c, x + 2 + r() * (w - 4), y0 + r() * (y1 - y0), 0.9, 1.3, 'rgba(70,44,24,0.55)');
    // Board ends and the gap between boards.
    const cut = y0 + 18 + r() * (y1 - y0 - 30);
    line(c, [[x, cut], [x + w, cut]], 'rgba(40,26,14,0.5)', 0.4);
    line(c, [[x, y0], [x, y1]], 'rgba(36,22,12,0.7)', 0.6);
    circle(c, x + 1.6, cut - 1.5, 0.35, '#3a3632'); circle(c, x + w - 1.6, cut + 1.5, 0.35, '#3a3632');
  }
}

function logRow(c: Ctx, x0: number, x1: number, y: number, h: number, seed: number) {
  const r = rnd(seed);
  const grd = c.createLinearGradient(0, y, 0, y + h);
  grd.addColorStop(0, '#9a7048'); grd.addColorStop(0.35, '#7d5634'); grd.addColorStop(1, '#4a301c');
  rrect(c, x0, y, x1 - x0, h, h / 2, grd);
  for (let k = 0; k < (x1 - x0) / 7; k++) {
    const x = x0 + r() * (x1 - x0);
    line(c, [[x, y + h * 0.3], [x + 3 + r() * 5, y + h * 0.3 + (r() - 0.5)]], 'rgba(50,30,16,0.35)', 0.35);
  }
  // Chinking between the logs.
  line(c, [[x0 + 1, y + h - 0.2], [x1 - 1, y + h - 0.2]], '#b9ad92', 0.8);
}

function cabinShell(c: Ctx, L: Layout, snowy: boolean, worn: boolean) {
  const W = L.w, H = L.h;
  // Floor first, with soft shade along the walls.
  planks(c, 12, 34, W - 12, H - 10);
  const occl = (x0: number, y0: number, x1: number, y1: number) => {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(20,12,6,0.45)'); g.addColorStop(1, 'rgba(20,12,6,0)');
    return g;
  };
  c.fillStyle = occl(0, 34, 0, 52); c.fillRect(12, 34, W - 24, 18);
  c.fillStyle = occl(12, 0, 24, 0); c.fillRect(12, 34, 12, H - 44);
  c.fillStyle = occl(W - 12, 0, W - 24, 0); c.fillRect(W - 24, 34, 12, H - 44);
  // The back wall: stacked logs, seen face on.
  for (let i = 0; i < 5; i++) logRow(c, 4, W - 4, 1 + i * 6.8, 6.8, 30 + i);
  // Side walls: log tops running down the room, with the round ends at the corners.
  const sideLog = (x: number) => {
    rrect(c, x, 30, 12, H - 34, 4, sideLit(c, x, x + 12, '#a27a50', '#4c321c', '#7a5534'));
    for (let y = 40; y < H - 10; y += 9) line(c, [[x + 3, y], [x + 4, y + 5]], 'rgba(50,30,16,0.35)', 0.4);
  };
  sideLog(0); sideLog(W - 12);
  for (const x of [5, W - 5]) for (let i = 0; i < 5; i++) {
    circle(c, x, 4 + i * 6.8, 3.2, '#c49a68'); circle(c, x, 4 + i * 6.8, 2.2, '#a87e50');
    c.beginPath(); c.arc(x, 4 + i * 6.8, 1.2, 0, 6.28); c.strokeStyle = 'rgba(90,60,30,0.6)'; c.lineWidth = 0.3; c.stroke();
  }
  // The front wall (low, we're looking over it) with the doorway.
  const D = L.door;
  rrect(c, 0, H - 10, D.x0, 10, 4, sideLit(c, 0, 0, '#8a6440', '#4c321c'));
  rrect(c, D.x1, H - 10, W - D.x1, 10, 4, sideLit(c, 0, 0, '#8a6440', '#4c321c'));
  c.fillStyle = snowy ? '#dfe7ef' : '#6d7a46'; c.fillRect(D.x0, H - 9, D.x1 - D.x0, 9); // outside, through the door
  line(c, [[D.x0, H - 10], [D.x0, H]], '#3a2616', 1.4); line(c, [[D.x1, H - 10], [D.x1, H]], '#3a2616', 1.4);
  // The door itself, swung open against the wall.
  rrect(c, D.x1 + 1, H - 30, 4, 22, 0.8, sideLit(c, D.x1 + 1, D.x1 + 5, '#7a5634', '#4a301c'));
  // The window frame (the view is drawn live on top).
  if (L.window) {
    const w = L.window;
    rrect(c, w.x - 2.5, w.y - 2.5, w.w + 5, w.h + 5, 1, '#5a3c22');
    c.fillStyle = '#1a2030'; c.fillRect(w.x, w.y, w.w, w.h);
    // Sill.
    rrect(c, w.x - 4, w.y + w.h + 1.5, w.w + 8, 3, 1, '#6e4a2a');
  }
  if (worn) gaps(c, [[30, 12], [170, 20], [8, 90], [192, 110]], snowy);
}

function aframeShell(c: Ctx, L: Layout, snowy: boolean, worn: boolean, tarped: boolean) {
  const W = L.w, H = L.h;
  // The floor: bare dirt under a thick bed of spruce boughs.
  rrect(c, 34, 28, W - 68, H - 34, 4, '#4e3f2e');
  boughMat(c, 38, 36, W - 76, H - 48, 7);
  // The far end: the "A" itself, poles leaning together, thatched with boughs (or the tarp).
  const top = 2, base = 40, half = 56;
  c.save();
  c.beginPath(); c.moveTo(W / 2, top); c.lineTo(W / 2 + half, base); c.lineTo(W / 2 - half, base); c.closePath(); c.clip();
  c.fillStyle = tarped ? '#2f6a92' : '#2c4424'; c.fillRect(W / 2 - half, top, half * 2, base - top);
  if (!tarped) boughMat(c, W / 2 - half, top, half * 2, base - top, 21);
  else for (let i = -4; i <= 4; i++) line(c, [[W / 2, top], [W / 2 + i * 14, base]], 'rgba(20,50,80,0.35)', 0.5);
  const dim = c.createLinearGradient(0, top, 0, base);
  dim.addColorStop(0, 'rgba(10,8,4,0.55)'); dim.addColorStop(1, 'rgba(10,8,4,0.1)');
  c.fillStyle = dim; c.fillRect(W / 2 - half, top, half * 2, base - top);
  c.restore();
  for (const sgn of [-1, 1]) {
    line(c, [[W / 2, top - 1], [W / 2 + sgn * half, base + 1]], '#6a4a2c', 2.4);
    line(c, [[W / 2 - sgn * 0.5, top], [W / 2 + sgn * (half - 1), base]], 'rgba(170,130,80,0.6)', 0.5);
  }
  // The ridge poles cross above the peak.
  line(c, [[W / 2 - 7, top + 7], [W / 2 + 6, top - 3]], '#6a4a2c', 1.8);
  line(c, [[W / 2 + 7, top + 7], [W / 2 - 6, top - 3]], '#6a4a2c', 1.8);
  // The two sides: poles leaning in over you, boughs layered between them.
  const wall = (x0: number, x1: number, seed: number, left: boolean) => {
    c.save();
    c.beginPath(); c.rect(x0, 26, x1 - x0, H - 30); c.clip();
    c.fillStyle = '#263a20'; c.fillRect(x0, 26, x1 - x0, H - 30);
    boughMat(c, x0, 26, x1 - x0, H - 30, seed);
    for (let y = 32; y < H - 4; y += 8.5) {
      const a: Pt = [x0 - 2, left ? y - 2.5 : y + 2.5], b: Pt = [x1 + 2, left ? y + 2.5 : y - 2.5];
      line(c, [a, b], '#6a4a2c', 2.4);
      line(c, [[a[0], a[1] - 0.8], [b[0], b[1] - 0.8]], 'rgba(170,130,80,0.55)', 0.5);
    }
    // Darker away from the fire's side of the room, as the roof closes over.
    const g = c.createLinearGradient(left ? x0 : x1, 0, left ? x1 : x0, 0);
    g.addColorStop(0, 'rgba(8,10,6,0.6)'); g.addColorStop(1, 'rgba(8,10,6,0)');
    c.fillStyle = g; c.fillRect(x0, 26, x1 - x0, H - 30);
    if (tarped) { c.fillStyle = 'rgba(40,100,150,0.18)'; c.fillRect(x0, 26, x1 - x0, H - 30); }
    c.restore();
  };
  wall(14, 38, 31, true); wall(W - 38, W - 14, 37, false);
  // The open front, looking out.
  const D = L.door;
  c.fillStyle = snowy ? '#dfe7ef' : '#6d7a46'; c.fillRect(D.x0 - 8, H - 8, D.x1 - D.x0 + 16, 8);
  line(c, [[D.x0 - 8, H - 8], [D.x1 + 8, H - 8]], 'rgba(30,20,10,0.5)', 0.6);
  if (worn) gaps(c, [[24, 60], [146, 84]], snowy);
}

function debrisShell(c: Ctx, L: Layout, snowy: boolean, worn: boolean) {
  const W = L.w, H = L.h;
  // A low oval of piled leaves and sticks round a nest of litter.
  ellipse(c, W / 2, H / 2 + 4, W / 2 - 2, H / 2 - 4, snowy ? '#cfd8e2' : '#4a3a26');
  ellipse(c, W / 2, H / 2 + 4, W / 2 - 10, H / 2 - 10, '#3a2c1c');
  const r = rnd(9);
  for (let k = 0; k < 70; k++) {
    const a = r() * Math.PI * 2, rr = 0.86 + r() * 0.12;
    const x = W / 2 + Math.cos(a) * (W / 2 - 6) * rr, y = H / 2 + 4 + Math.sin(a) * (H / 2 - 7) * rr;
    line(c, [[x, y], [x - Math.cos(a) * 7, y - Math.sin(a) * 5]], ['#6a4a2a', '#7a5a34', '#5a3c22'][k % 3], 1.1);
  }
  // Leaf litter on the floor.
  ellipse(c, W / 2, H / 2 + 4, W / 2 - 16, H / 2 - 16, '#5a4228');
  for (let k = 0; k < 160; k++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    const x = W / 2 + Math.cos(a) * (W / 2 - 18) * d, y = H / 2 + 4 + Math.sin(a) * (H / 2 - 18) * d;
    ellipse(c, x, y, 1.6, 0.9, ['#8a5a2a', '#a0702e', '#6e4a24', '#7a6a3a'][k % 4], r() * 3);
  }
  // The way in, low at the bottom left.
  const D = L.door;
  c.fillStyle = snowy ? '#dfe7ef' : '#6d7a46';
  c.beginPath(); c.ellipse((D.x0 + D.x1) / 2, H - 6, (D.x1 - D.x0) / 2, 7, 0, 0, Math.PI * 2); c.fill();
  if (worn) gaps(c, [[110, 20], [130, 60]], snowy);
}

/** Wear: chinks of daylight, and a little drift of snow blown in. */
function gaps(c: Ctx, at: Pt[], snowy: boolean) {
  for (const [x, y] of at) {
    line(c, [[x - 3, y], [x + 3, y + 0.6]], 'rgba(255,250,230,0.85)', 0.8);
    if (snowy) ellipse(c, x, y + 5, 5, 2, 'rgba(235,242,250,0.9)');
  }
}

function boughMat(c: Ctx, x: number, y: number, w: number, h: number, seed: number) {
  const r = rnd(seed);
  for (let k = 0; k < (w * h) / 14; k++) {
    const bx = x + r() * w, by = y + r() * h, a = r() * Math.PI * 2, len = 4 + r() * 4;
    const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len;
    line(c, [[bx, by], [ex, ey]], '#3a2a1a', 0.35);
    for (let j = 1; j < 5; j++) {
      const t = j / 5, px = bx + (ex - bx) * t, py = by + (ey - by) * t;
      line(c, [[px, py], [px + Math.cos(a + 1) * 1.6, py + Math.sin(a + 1) * 1.6]], ['#2e5a36', '#3c6e42', '#26482c'][(k + j) % 3], 0.5);
      line(c, [[px, py], [px + Math.cos(a - 1) * 1.6, py + Math.sin(a - 1) * 1.6]], ['#2e5a36', '#3c6e42', '#26482c'][(k + j + 1) % 3], 0.5);
    }
  }
}

// ------------------------------------------------------------------ Furnishings

function hearth(c: Ctx, [x, y]: Pt, _lit: boolean) {
  // A stone fireplace built into the back wall, with a hearthstone apron in front.
  const r = rnd(41);
  rrect(c, x - 20, y - 40, 40, 44, 3, '#6a6660');
  for (let row = 0; row < 7; row++) for (let k = 0; k < 4; k++) {
    const sx = x - 19 + k * 10 + (row % 2) * 4 + (r() - 0.5) * 2, sy = y - 39 + row * 6;
    if (sx > x + 16) continue;
    rrect(c, sx, sy, 8 + r() * 2, 5, 1.6, sideLit(c, sx, sx + 9, '#a39e96', '#64605a'));
  }
  // The firebox.
  c.fillStyle = '#1a1410';
  c.beginPath(); c.moveTo(x - 12, y + 2); c.lineTo(x - 12, y - 14); c.quadraticCurveTo(x, y - 22, x + 12, y - 14); c.lineTo(x + 12, y + 2); c.closePath(); c.fill();
  const soot = c.createLinearGradient(0, y - 22, 0, y);
  soot.addColorStop(0, 'rgba(0,0,0,0.6)'); soot.addColorStop(1, 'rgba(60,40,30,0.2)');
  c.fillStyle = soot; c.fill();
  // Hearthstones.
  for (let k = 0; k < 5; k++) rrect(c, x - 22 + k * 9, y + 2, 8.4, 8, 1.6, sideLit(c, x - 22 + k * 9, x - 13 + k * 9, '#9a958c', '#5c5852'));
  shadow(c, x, y + 11, 22, 2.5, 0.25);
}

function fireBed(c: Ctx, [x, y]: Pt) {
  // Bare earth round the fire, so the boughs don't catch.
  ellipse(c, x, y, 16, 8, '#4a3a2a');
  ellipse(c, x, y, 13, 6, '#3a2e22');
}

function bed(c: Ctx, [x, y]: Pt, b: { sheet: boolean; pad: boolean; bag: boolean; blanket: boolean; boughs: boolean }, kind: Kind) {
  const w = kind === 'debris' ? 34 : 30, h = kind === 'debris' ? 30 : 46;
  const x0 = x - w / 2, y0 = y - h / 2;
  shadow(c, x, y + h / 2, w * 0.6, 3, 0.3);
  if (kind === 'cabin') {
    // A pole bunk frame.
    rrect(c, x0 - 3, y0 - 3, w + 6, h + 6, 2, sideLit(c, x0 - 3, x0 + w + 3, '#9a7048', '#5a3a20'));
    rrect(c, x0 - 1, y0 - 1, w + 2, h + 2, 1, '#3a2818');
  }
  if (b.boughs) boughMat(c, x0, y0, w, h, 77);
  if (b.sheet) rrect(c, x0 + 1, y0 + 2, w - 2, h - 3, 2, 'rgba(84,96,74,0.92)');
  if (b.pad) {
    rrect(c, x0 + 4, y0 + 3, w - 8, h - 6, 3, sideLit(c, x0 + 4, x0 + w - 4, '#4a7cb0', '#2a5280'));
    for (let k = 1; k < 6; k++) line(c, [[x0 + 5, y0 + 3 + k * (h - 6) / 6], [x0 + w - 5, y0 + 3 + k * (h - 6) / 6]], 'rgba(20,40,70,0.35)', 0.4);
  }
  if (b.bag) {
    // A mummy bag, hood at the top, zip down the side.
    c.beginPath();
    c.moveTo(x - 7, y0 + 6); c.quadraticCurveTo(x, y0 + 1, x + 7, y0 + 6);
    c.lineTo(x + 6, y0 + h - 6); c.quadraticCurveTo(x, y0 + h - 1, x - 6, y0 + h - 6); c.closePath();
    c.fillStyle = sideLit(c, x - 7, x + 7, '#5f8a4a', '#2e4a24', '#4a723a'); c.fill();
    for (let k = 1; k < 7; k++) line(c, [[x - 6.2, y0 + 6 + k * (h - 12) / 7], [x + 6.2, y0 + 6 + k * (h - 12) / 7]], 'rgba(20,40,16,0.4)', 0.5);
    ellipse(c, x, y0 + 7, 4, 2.6, '#1f2e18');
    line(c, [[x + 5.2, y0 + 9], [x + 4.6, y0 + h - 8]], '#c9c2a8', 0.4);
  }
  if (b.blanket) {
    // A red wool blanket folded across the foot.
    const by = y0 + h * (b.bag ? 0.62 : 0.3), bh = h * (b.bag ? 0.3 : 0.6);
    rrect(c, x0 + 1, by, w - 2, bh, 2, sideLit(c, x0, x0 + w, '#b8443a', '#7a2420'));
    for (let k = 0; k < 3; k++) line(c, [[x0 + 2, by + 2 + k * 3], [x0 + w - 2, by + 2 + k * 3]], 'rgba(20,20,20,0.45)', 0.5);
    line(c, [[x0 + 2, by + bh - 1], [x0 + w - 2, by + bh - 1]], 'rgba(240,220,180,0.5)', 0.4);
  }
  if (!b.bag && !b.blanket && !b.pad) {
    // Nothing but boughs: a rolled jacket for a pillow.
    rrect(c, x - 6, y0 + 2, 12, 5, 2.5, sideLit(c, x - 6, x + 6, '#6a6e7a', '#3a3e48'));
  }
}

function woodpile(c: Ctx, [x, y]: Pt, logs: number, sticks: number, bark: boolean, boughs: boolean) {
  shadow(c, x + 6, y + 6, 14, 3, 0.3);
  // Logs stacked end-on: a little pyramid.
  const n = Math.min(9, logs);
  let k = 0;
  for (let row = 0; k < n; row++) {
    const inRow = Math.max(1, 4 - row);
    for (let i = 0; i < inRow && k < n; i++, k++) {
      const lx = x + i * 6.4 + row * 3.2, ly = y - row * 5.4;
      rrect(c, lx - 3, ly - 3, 14, 6, 3, sideLit(c, lx - 3, lx + 11, '#7a5634', '#4a301c'));
      circle(c, lx - 2.6, ly, 3, '#c9a070'); circle(c, lx - 2.6, ly, 2, '#b08654');
      c.beginPath(); c.arc(lx - 2.6, ly, 1.1, 0, 6.28); c.strokeStyle = 'rgba(100,70,40,0.6)'; c.lineWidth = 0.3; c.stroke();
    }
  }
  // A bundle of sticks leaning beside it.
  for (let i = 0; i < Math.min(6, sticks); i++) line(c, [[x + 24 + i * 1.3, y + 4], [x + 20 + i * 2.2, y - 14 - (i % 3) * 2]], ['#6a4a2a', '#7a5a36', '#5a3c22'][i % 3], 0.9);
  if (bark) { rrect(c, x - 2, y + 4, 9, 3, 1.4, '#ece6d8'); line(c, [[x, y + 5], [x + 3, y + 5]], '#2c2a28', 0.4); }
  if (boughs) for (let i = 0; i < 3; i++) line(c, [[x - 8, y + 2 - i * 3], [x - 2, y - 6 - i * 3]], '#2e5a36', 1.2);
}

function foodLine(c: Ctx, [x, y]: Pt, kind: Kind, f: { fish: number; dried: number; meat: number }) {
  const items: ('fish' | 'dried' | 'meat')[] = [];
  for (let i = 0; i < Math.min(3, f.fish); i++) items.push('fish');
  for (let i = 0; i < Math.min(3, f.dried); i++) items.push('dried');
  for (let i = 0; i < Math.min(2, f.meat); i++) items.push('meat');
  if (!items.length) return;
  // A cord strung across, with the catch hung from it to dry in the warm air.
  const span = Math.max(30, items.length * 9 + 10);
  const x0 = x - span / 2, x1 = x + span / 2;
  const cy = kind === 'cabin' ? y + 12 : y + 8;
  c.beginPath(); c.moveTo(x0, cy); c.quadraticCurveTo(x, cy + 4, x1, cy); c.strokeStyle = '#d8cfb0'; c.lineWidth = 0.5; c.stroke();
  items.forEach((it, i) => {
    const ix = x0 + 8 + i * 9, iy = cy + 2.5 - Math.abs(ix - x) * -0.02;
    line(c, [[ix, iy - 2], [ix, iy + 1]], '#d8cfb0', 0.4);
    if (it === 'fish') {
      ellipse(c, ix, iy + 6, 2.2, 5, sideLit(c, ix - 2, ix + 2, '#c0c8c8', '#6a7a7a'));
      poly(c, [[ix, iy + 10], [ix - 2.4, iy + 13], [ix + 2.4, iy + 13]], '#7a8a8a');
      circle(c, ix - 0.6, iy + 2.6, 0.4, '#1a1a1a');
    } else if (it === 'dried') {
      ellipse(c, ix, iy + 6, 2, 4.8, sideLit(c, ix - 2, ix + 2, '#b0763a', '#6a3e1c'));
      poly(c, [[ix, iy + 10], [ix - 2.2, iy + 12.5], [ix + 2.2, iy + 12.5]], '#7a4a22');
    } else {
      rrect(c, ix - 2.4, iy + 1, 4.8, 9, 1.6, sideLit(c, ix - 2.4, ix + 2.4, '#b04a3a', '#6a2018'));
      line(c, [[ix - 1.6, iy + 4], [ix + 1.6, iy + 4.5]], 'rgba(240,220,200,0.6)', 0.5);
    }
  });
}

function tools(c: Ctx, [x, y]: Pt, kind: Kind, has: (k: string) => boolean, more: { spear: boolean; snowshoes: boolean; cord: boolean }) {
  // Leaning against the wall, left to right.
  let at = x;
  const next = (w: number) => { const v = at; at += w; return v; };
  const lean = (x0: number, h: number, draw: () => void) => { c.save(); c.translate(x0, y); c.rotate(0.12); c.translate(-x0, -y); draw(); c.restore(); shadow(c, x0 + 2, y + 1, 4, 1.2, 0.3); void h; };
  if (has('axe')) { const ax = next(9); lean(ax, 26, () => {
    line(c, [[ax, y], [ax, y - 24]], '#a07a4a', 1.4);
    poly(c, [[ax - 0.6, y - 24], [ax + 5, y - 26], [ax + 6, y - 19], [ax - 0.6, y - 20]], sideLit(c, ax, ax + 6, '#d8dde2', '#6a7078'));
  }); }
  if (has('hatchet')) { const hx = next(8); lean(hx, 14, () => {
    line(c, [[hx, y], [hx, y - 13]], '#a07a4a', 1.2);
    poly(c, [[hx - 0.5, y - 13], [hx + 3.6, y - 14.5], [hx + 4.2, y - 9.5], [hx - 0.5, y - 10]], sideLit(c, hx, hx + 4, '#d8dde2', '#6a7078'));
  }); }
  if (has('saw')) { const sx = next(14); lean(sx, 20, () => {
    c.beginPath(); c.moveTo(sx, y); c.quadraticCurveTo(sx + 6, y - 26, sx + 10, y - 2); c.strokeStyle = '#c84a2a'; c.lineWidth = 1.1; c.stroke();
    line(c, [[sx, y], [sx + 10, y - 2]], '#c8ccd0', 0.6);
  }); }
  if (has('bow')) { const bx = next(9); lean(bx, 30, () => {
    c.beginPath(); c.moveTo(bx, y); c.quadraticCurveTo(bx + 5, y - 15, bx, y - 30); c.strokeStyle = '#7a4a24'; c.lineWidth = 1.3; c.stroke();
    line(c, [[bx, y], [bx, y - 30]], '#e8e2cc', 0.3);
    rrect(c, bx + 3, y - 18, 3, 14, 1, '#5a3c22');
    for (let i = 0; i < 3; i++) line(c, [[bx + 3.6 + i * 0.8, y - 18], [bx + 3.4 + i * 0.8, y - 21]], '#e0d8c0', 0.4);
  }); }
  if (has('line')) { const lx = next(8); lean(lx, 28, () => {
    line(c, [[lx, y], [lx + 1, y - 28]], '#8a6a40', 0.8);
    c.beginPath(); c.arc(lx + 0.2, y - 6, 1.6, 0, 6.28); c.strokeStyle = '#d8d0b0'; c.lineWidth = 0.4; c.stroke();
  }); }
  if (more.spear) { const px = next(6); lean(px, 30, () => {
    line(c, [[px, y], [px + 0.6, y - 30]], '#8a6a40', 0.9);
    for (const d of [-1, 0, 1]) line(c, [[px + 0.6, y - 30], [px + 0.6 + d * 1.2, y - 34]], '#8a6a40', 0.5);
  }); }
  if (has('slingshot')) { const s = next(6); lean(s, 10, () => {
    line(c, [[s, y], [s, y - 6]], '#7a5a34', 1); line(c, [[s, y - 6], [s - 2, y - 10]], '#7a5a34', 1); line(c, [[s, y - 6], [s + 2, y - 10]], '#7a5a34', 1);
  }); }
  if (more.snowshoes) { const s = next(12); lean(s, 22, () => {
    for (const dx of [0, 5]) {
      c.beginPath(); c.ellipse(s + dx, y - 10, 2.6, 10, 0, 0, Math.PI * 2); c.strokeStyle = '#8a6440'; c.lineWidth = 0.9; c.stroke();
      for (let k = -2; k <= 2; k++) line(c, [[s + dx - 2, y - 10 + k * 3], [s + dx + 2, y - 10 + k * 3]], 'rgba(220,210,180,0.7)', 0.3);
    }
  }); }
  if (more.cord) { const r = next(8); c.beginPath(); for (let i = 0; i < 4; i++) c.ellipse(r + 2, y - 14, 3 - i * 0.3, 4 - i * 0.3, 0, 0, Math.PI * 2); c.strokeStyle = has('paracord') ? '#d0602a' : '#c8b080'; c.lineWidth = 0.6; c.stroke(); line(c, [[r + 2, y - 18], [r + 2, y - 21]], '#5a3c22', 0.8); }
  void kind;
}

function floorThings(c: Ctx, L: Layout, kind: Kind, has: (k: string) => boolean, s: { water: boolean; firstaid: boolean; packs: number; berries: boolean; carved: string[] }) {
  const [fx, fy] = L.fire;
  const [cx, cy] = L.comfort;
  // Cookware by the fire.
  const potAt: Pt = kind === 'cabin' ? [fx + 26, fy + 10] : [fx + 20, fy - 2];
  if (has('pot')) {
    shadow(c, potAt[0], potAt[1] + 3, 5, 1.5, 0.3);
    rrect(c, potAt[0] - 4.5, potAt[1] - 6, 9, 8, 2, sideLit(c, potAt[0] - 4.5, potAt[0] + 4.5, '#b8bcc0', '#4a4e54'));
    ellipse(c, potAt[0], potAt[1] - 6, 4.5, 1.6, s.water ? '#4a7088' : '#2a2c30');
    c.beginPath(); c.arc(potAt[0], potAt[1] - 6, 5, Math.PI, 0); c.strokeStyle = '#6a6e74'; c.lineWidth = 0.4; c.stroke();
  } else if (has('pan')) {
    shadow(c, potAt[0], potAt[1] + 2, 6, 1.5, 0.3);
    ellipse(c, potAt[0], potAt[1], 5, 2.6, '#2a2c30'); ellipse(c, potAt[0], potAt[1] - 0.3, 4.2, 2, '#3a3c42');
    line(c, [[potAt[0] + 4.6, potAt[1]], [potAt[0] + 11, potAt[1] - 1.5]], '#2a2c30', 1.1);
  }
  if (s.water && !has('pot')) {
    // A water bottle.
    rrect(c, potAt[0] - 10, potAt[1] - 7, 4, 8, 1.4, 'rgba(120,170,210,0.85)'); rrect(c, potAt[0] - 9.6, potAt[1] - 8.5, 3.2, 2, 0.6, '#2a4a6a');
  }
  // Your comforts, by where you sit.
  let k = 0;
  const spot = (): Pt => { const p: Pt = [cx + (k % 3) * 11, cy + Math.floor(k / 3) * 9]; k++; return p; };
  if (has('journal')) {
    const [x, y] = spot();
    shadow(c, x, y + 3, 5, 1.3, 0.25);
    rrect(c, x - 4, y - 3, 8, 6, 0.6, '#5a3a24'); rrect(c, x - 3.4, y - 2.6, 6.8, 5.2, 0.4, '#efe6cf');
    line(c, [[x, y - 2.6], [x, y + 2.6]], '#8a7a60', 0.3);
    for (let i = 0; i < 3; i++) line(c, [[x - 2.8, y - 1.4 + i * 1.3], [x - 0.6, y - 1.4 + i * 1.3]], 'rgba(60,60,80,0.6)', 0.2);
    line(c, [[x + 2, y + 1], [x + 5, y - 2]], '#d8a83a', 0.6);
  }
  if (has('cards')) {
    const [x, y] = spot();
    for (let i = 0; i < 4; i++) { c.save(); c.translate(x, y + 2); c.rotate(-0.5 + i * 0.3); rrect(c, -1.6, -5, 3.2, 4.6, 0.4, i === 3 ? '#f4f0e6' : '#b83a32'); c.restore(); }
    circle(c, x + 0.6, y - 1.4, 0.5, '#b83a32');
  }
  if (has('harmonica')) {
    const [x, y] = spot();
    rrect(c, x - 4, y - 1.4, 8, 2.8, 0.6, sideLit(c, x - 4, x + 4, '#e8eaee', '#8a8e96'));
    for (let i = 0; i < 6; i++) rrect(c, x - 3.4 + i * 1.2, y - 0.2, 0.6, 0.9, 0.1, '#3a3c42');
  }
  if (s.firstaid) {
    const [x, y] = spot();
    shadow(c, x, y + 3, 4.5, 1.2, 0.25);
    rrect(c, x - 3.6, y - 3, 7.2, 5.6, 1, '#d23a30'); rrect(c, x - 0.6, y - 2.2, 1.2, 4, 0.2, '#fff'); rrect(c, x - 2, y - 0.8, 4, 1.2, 0.2, '#fff');
  }
  if (s.packs) {
    const [x, y] = spot();
    for (let i = 0; i < Math.min(3, s.packs); i++) rrect(c, x - 4 + i * 3, y - 2 - i, 5, 3.4, 0.8, ['#d8a83a', '#8a5a2a', '#5a8ac8'][i]);
  }
  if (s.berries) {
    const [x, y] = spot();
    ellipse(c, x, y, 4, 2, '#6a4a2a'); for (let i = 0; i < 6; i++) circle(c, x - 2.4 + (i % 3) * 2.2, y - 0.6 + Math.floor(i / 3) * 1, 0.8, '#b3263a');
  }
  // #89: what you've carved on the long evenings, in pale birch.
  const wood = (x0: number, x1: number) => sideLit(c, x0, x1, '#ecd4a4', '#9a7a48');
  if (s.carved.includes('figure')) {
    const [x, y] = spot();
    shadow(c, x, y + 2.6, 2.6, 0.9, 0.3);
    ellipse(c, x, y + 1, 2, 1.8, wood(x - 2, x + 2)); circle(c, x, y - 1.8, 1.4, wood(x - 1.4, x + 1.4));
  }
  if (s.carved.includes('spoon')) {
    const [x, y] = spot();
    line(c, [[x - 4, y + 1.4], [x + 1, y - 0.4]], '#c9a978', 0.8); ellipse(c, x + 2.4, y - 0.9, 1.9, 1.2, wood(x + 0.5, x + 4.3));
  }
  if (s.carved.includes('cup')) {
    const [x, y] = spot();
    shadow(c, x, y + 2.8, 3.4, 1, 0.3);
    rrect(c, x - 2.6, y - 2.4, 5.2, 5, 1.4, wood(x - 2.6, x + 2.6)); ellipse(c, x, y - 2.4, 2.6, 0.9, '#6a4e2c');
  }
  if (s.carved.includes('pieces')) {
    const [x, y] = spot();
    for (let i = 0; i < 8; i++) circle(c, x - 3.5 + (i % 4) * 2.3, y - 0.8 + Math.floor(i / 4) * 2, 0.8, i < 4 ? '#e8d2a2' : '#5a3a22');
  }
  // A knife or multi-tool on a stump seat.
  if (has('knife') || has('multitool')) {
    const sx = kind === 'debris' ? cx - 12 : cx - 14, sy = cy + 2;
    shadow(c, sx, sy + 4, 5, 1.4, 0.3);
    rrect(c, sx - 4.5, sy - 2, 9, 6, 2.5, sideLit(c, sx - 4.5, sx + 4.5, '#7a5634', '#4a301c'));
    ellipse(c, sx, sy - 2, 4.5, 1.8, '#c49a68');
    if (has('knife')) { line(c, [[sx - 3, sy - 2], [sx + 0.5, sy - 2.6]], '#4a3020', 1); line(c, [[sx + 0.5, sy - 2.6], [sx + 4, sy - 3]], '#d8dde2', 0.8); }
    else rrect(c, sx - 2.4, sy - 3.2, 4.8, 1.6, 0.6, '#c0303a');
  }
  void kind;
}

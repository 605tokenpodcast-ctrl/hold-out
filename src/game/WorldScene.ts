import Phaser from 'phaser';
import { Game, Action } from '../sim/game';
import type { WorldObject } from '../sim/world';
import { walkFrame, GAME_MIN_PER_SEC } from '../sim/move';
import { darkness, iceState, snowCover, dayOf, hourOf } from '../sim/climate';
import { makeTextures, paintMap, TS } from './textures';
import type { Ui } from '../ui/ui';

/** Game minutes that pass per real second while walking around. */
export { GAME_MIN_PER_SEC };

interface Drop { x: number; y: number; vy: number; vx: number }

export class WorldScene extends Phaser.Scene {
  game2!: Game;
  ui!: Ui;
  private player!: Phaser.GameObjects.Image;
  private objImages = new Map<number, Phaser.GameObjects.Image>();
  private structGroup!: Phaser.GameObjects.Group;
  private glows: Phaser.GameObjects.Image[] = [];
  /** The ring round the shelter nearby: how close you have to be to be in it (owner, Dec 13). */
  private ring!: Phaser.GameObjects.Graphics;
  private ringKey = '';
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private minuteAcc = 0;
  private busy = false;
  private lastTile = -1;
  private mapKey = 'ground';
  private mapLook = '';
  private atmo!: Phaser.Textures.CanvasTexture;
  private atmoImg!: Phaser.GameObjects.Image;
  private drops: Drop[] = [];
  private saveAcc = 0;
  /** Touch joystick direction, each axis -1..1. */
  stick = { x: 0, y: 0 };

  constructor() {
    super('World');
  }

  init(data: { game: Game; ui: Ui }) {
    this.game2 = data.game;
    this.ui = data.ui;
    data.ui.scene = this;
  }

  create() {
    const g = this.game2;
    makeTextures(this);
    this.repaintGround(true);
    this.add.image(0, 0, this.mapKey).setOrigin(0, 0).setDepth(-10);

    for (const o of g.world.objects) {
      const img = this.add.image(o.x * TS + TS / 2, o.y * TS + TS, this.objTexture(o)).setOrigin(0.5, 1);
      img.setDepth(o.y * TS + TS);
      this.objImages.set(o.id, img);
      this.refreshObject(o);
    }
    this.structGroup = this.add.group();
    this.drawStructures();
    this.ring = this.add.graphics().setDepth(-4);

    this.player = this.add.image(g.s.x * TS, g.s.y * TS, 'player').setOrigin(0.5, 1);
    const cam = this.cameras.main;
    cam.setBounds(0, 0, g.world.w * TS, g.world.h * TS);
    this.fitZoom();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.fitZoom, this);
    cam.startFollow(this.player, true, 0.15, 0.15);
    cam.setRoundPixels(true);
    cam.setBackgroundColor('#1b2430');

    this.makeAtmosphere();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.makeAtmosphere, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.scale.off(Phaser.Scale.Events.RESIZE, this.makeAtmosphere, this); this.scale.off(Phaser.Scale.Events.RESIZE, this.fitZoom, this); });

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SHIFT') as Record<string, Phaser.Input.Keyboard.Key>;

    g.onObjects = (id) => {
      const o = g.world.objects.find((x) => x.id === id);
      if (o) this.refreshObject(o);
    };
    g.onStructures = () => this.drawStructures();
    g.onDay = () => { this.repaintGround(false); this.refreshAllObjects(); this.drawStructures(); };
    g.onLog = (e) => this.ui.addLog(e);
    g.onExit = () => { this.ui.save(); window.setTimeout(() => this.ui.showEnd(), 1200); };
  }

  // ---------- Look ----------

  private autumn(): number {
    const d = this.game2.day;
    return d <= 12 ? Math.min(1, d / 8) : 0;
  }
  private repaintGround(force: boolean) {
    const g = this.game2;
    const snow = Math.round(snowCover(g.day) * 10) / 10;
    const ice = iceState(g.day);
    const look = `${snow}-${ice}-${Math.round(this.autumn() * 4)}`;
    if (!force && look === this.mapLook) return;
    this.mapLook = look;
    paintMap(this, g.world, this.mapKey, snow, ice, this.autumn());
  }

  private objTexture(o: WorldObject): string {
    const g = this.game2;
    const day = g.day;
    const left = g.amountOf(o);
    const snowy = snowCover(day) > 0.4;
    switch (o.type) {
      case 'spruce': return left <= 0 ? 'stump' : snowy ? 'spruce_snow' : 'spruce';
      case 'birch': return left <= 0 ? 'stump' : day > 16 ? 'birch_bare' : day > 5 ? 'birch_autumn' : 'birch';
      case 'snag': return left <= 0 ? 'stump' : 'snag';
      case 'bush': return day > 15 || left <= 0 ? 'bush_bare' : 'bush';
      case 'cattail': return day > 21 || left <= 0 ? 'cattail_dead' : 'cattail';
      default: return o.type;
    }
  }
  private refreshObject(o: WorldObject) {
    const img = this.objImages.get(o.id);
    if (!img) return;
    const left = this.game2.amountOf(o);
    img.setTexture(this.objTexture(o));
    const hideWhenEmpty = o.type === 'deadfall' || o.type === 'mushroom' || o.type === 'rocks';
    img.setVisible(!(hideWhenEmpty && left <= 0) && !(o.type === 'mushroom' && this.game2.day > 14) && this.inView(o));
  }
  /**
   * The big map has thousands of trees (#41): only the ones around the camera are drawn. The view
   * is re-checked whenever the player crosses into another block of the map, or the zoom changes.
   */
  private view = { x0: 0, y0: 0, x1: 0, y1: 0, key: '' };
  private inView(o: WorldObject): boolean {
    const v = this.view;
    return o.x >= v.x0 && o.x <= v.x1 && o.y >= v.y0 && o.y <= v.y1;
  }
  private updateView(force = false) {
    const cam = this.cameras.main;
    const g = this.game2;
    const halfW = Math.ceil(cam.width / cam.zoom / TS / 2) + 10, halfH = Math.ceil(cam.height / cam.zoom / TS / 2) + 10;
    const block = 8;
    const bx = Math.floor(g.s.x / block), by = Math.floor(g.s.y / block);
    const key = `${bx},${by},${halfW},${halfH}`;
    if (!force && key === this.view.key) return;
    const cx = (bx + 0.5) * block, cy = (by + 0.5) * block;
    this.view = { x0: cx - halfW - block, x1: cx + halfW + block, y0: cy - halfH - block, y1: cy + halfH + block, key };
    for (const o of g.world.objects) this.refreshObject(o);
  }
  private refreshAllObjects() {
    for (const o of this.game2.world.objects) this.refreshObject(o);
  }

  /** What the camp looks like: flames, coals or cold ash per fire, and whether a kill is lying out. */
  campLook(): string {
    const s = this.game2.s;
    return s.structures.map((st) => (st.fuel > 0 ? 'f' : (st.coals ?? 0) > 0 ? 'c' : st.type === 'tipup' && this.game2.tipupFlag(st) ? 't' : '-')).join('') + (s.carcass ? `k${s.carcass.x},${s.carcass.y}` : '');
  }

  drawStructures() {
    this.structGroup.clear(true, true);
    this.glows = [];
    const g = this.game2;
    for (const st of g.s.structures) {
      let key: string = st.type;
      if (!st.built) key = 'frame';
      else if (st.type === 'campfire') key = st.fuel > 0 ? 'campfire' : (st.coals ?? 0) > 0 ? 'campfire_coals' : 'campfire_out';
      else if (st.type === 'tipup') key = g.tipupFlag(st) ? 'tipup_flag' : 'tipup';
      const img = this.add.image(st.x * TS + TS / 2, st.y * TS + TS, key).setOrigin(0.5, 1);
      img.setDepth(st.y * TS + TS - (st.type === 'gillnet' ? 20 : 0));
      if (st.type === 'gillnet') img.setY(st.y * TS + TS - 2);
      this.structGroup.add(img);
      if (st.type === 'campfire' && st.fuel > 0) {
        const glow = this.add.image(st.x * TS + TS / 2, st.y * TS + TS / 2, 'glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(st.y * TS + TS + 1).setScale(1.4);
        this.structGroup.add(glow);
        this.glows.push(glow);
      } else if (st.type === 'campfire' && (st.coals ?? 0) > 0) {
        // Coals: a faint glow, still good for cooking.
        const glow = this.add.image(st.x * TS + TS / 2, st.y * TS + TS / 2 + 3, 'glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(st.y * TS + TS + 1).setScale(0.6).setAlpha(0.55);
        this.structGroup.add(glow);
      }
    }
    // A kill too big to carry in one trip.
    const cc = g.s.carcass;
    if (cc) {
      const img = this.add.image(cc.x * TS + TS / 2, cc.y * TS + TS, 'carcass').setOrigin(0.5, 1).setDepth(cc.y * TS + TS - 1);
      this.structGroup.add(img);
    }
    for (const h of g.s.iceHoles) {
      // A hole that has frozen over shows as a pale scar in the ice until you chip it open.
      const t = g.tileXY(h);
      const img = this.add.image(t.x * TS + TS / 2, t.y * TS + TS / 2, 'icehole').setDepth(-5).setAlpha(g.holeOpen(h) ? 1 : 0.35);
      this.structGroup.add(img);
    }
  }

  /** Phones see more of the forest at a smaller zoom. */
  private fitZoom() {
    const small = Math.min(this.scale.width, this.scale.height) < 560;
    this.cameras.main.setZoom(small ? 2 : 3);
    if (this.objImages.size) this.updateView(true);
  }

  private makeAtmosphere() {
    const w = Math.ceil(this.scale.width / 2), h = Math.ceil(this.scale.height / 2);
    if (this.textures.exists('atmo')) { this.atmoImg?.destroy(); this.textures.remove('atmo'); }
    this.atmo = this.textures.createCanvas('atmo', w, h)!;
    this.atmoImg = this.add.image(0, 0, 'atmo').setOrigin(0, 0).setScrollFactor(0).setDepth(1e6);
    // The camera zoom also scales scroll-factor-0 images around the screen centre, so undo it.
    const z = this.cameras.main.zoom;
    this.atmoImg.setScale(2 / z);
    this.atmoImg.setPosition((this.scale.width / 2) * (1 - 1 / z), (this.scale.height / 2) * (1 - 1 / z));
  }

  private drawAtmosphere(dt: number) {
    const g = this.game2;
    const ctx = this.atmo.getContext();
    const w = this.atmo.width, h = this.atmo.height;
    ctx.clearRect(0, 0, w, h);
    const weather = g.climate.weather;
    // Precipitation.
    const want = weather === 'rain' ? 220 : weather === 'snow' ? 160 : weather === 'blizzard' ? 420 : 0;
    while (this.drops.length < want) this.drops.push({ x: Math.random() * w, y: Math.random() * h, vy: 0, vx: 0 });
    if (this.drops.length > want) this.drops.length = want;
    const rain = weather === 'rain';
    const windX = weather === 'blizzard' ? -260 : weather === 'snow' ? -30 : -40;
    for (const d of this.drops) {
      d.vy = rain ? 420 : weather === 'blizzard' ? 150 : 45;
      d.y += d.vy * dt; d.x += (windX + (rain ? 0 : Math.sin(d.y * 0.05) * 20)) * dt;
      if (d.y > h) { d.y = -4; d.x = Math.random() * (w + 200); }
      if (d.x < -10) d.x = w + 5;
      if (rain) { ctx.fillStyle = 'rgba(170,190,220,0.45)'; ctx.fillRect(d.x, d.y, 1, 4); }
      else { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(d.x, d.y, weather === 'blizzard' ? 2 : 1, 1); }
    }
    if (weather === 'blizzard') { ctx.fillStyle = 'rgba(220,228,236,0.28)'; ctx.fillRect(0, 0, w, h); }
    if (weather === 'overcast' || weather === 'rain' || weather === 'snow') { ctx.fillStyle = 'rgba(40,50,60,0.12)'; ctx.fillRect(0, 0, w, h); }

    // Night.
    const dark = darkness(dayOf(g.s.minute), hourOf(g.s.minute));
    if (dark > 0) {
      const cam = this.cameras.main;
      ctx.save();
      ctx.fillStyle = `rgba(8,12,30,${0.82 * dark})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'destination-out';
      const toScreen = (wx: number, wy: number) => {
        const v = cam.getWorldPoint(0, 0);
        return { x: ((wx - v.x) * cam.zoom) / 2, y: ((wy - v.y) * cam.zoom) / 2 };
      };
      const hole = (wx: number, wy: number, r: number, strength: number) => {
        const p = toScreen(wx, wy);
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        grad.addColorStop(0, `rgba(0,0,0,${strength})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      };
      for (const st of g.s.structures) {
        if (st.type === 'campfire' && st.built && st.fuel > 0) {
          const flick = 1 + Math.sin(this.time.now / 90) * 0.04 + Math.random() * 0.03;
          hole(st.x * TS + TS / 2, st.y * TS + TS / 2, 95 * flick, 1);
        }
        if (st.type === 'cabin' && st.built) hole(st.x * TS + TS / 2, st.y * TS + TS / 2, 40, 0.6);
      }
      hole(this.player.x, this.player.y - 8, 55, 0.85); // headlamp
      ctx.restore();
    }
    this.atmo.refresh();
  }

  // ---------- Loop ----------

  update(_time: number, deltaMs: number) {
    const g = this.game2;
    const dt = Math.min(deltaMs, 100) / 1000;
    for (const gl of this.glows) gl.setAlpha(0.8 + Math.sin(this.time.now / 120) * 0.1 + Math.random() * 0.08);
    this.drawAtmosphere(dt);
    if (g.s.exit || this.busy || this.ui.paused()) return;

    // Movement.
    let mx = 0, my = 0;
    const k = this.keys;
    if (k.A.isDown || k.LEFT.isDown) mx -= 1;
    if (k.D.isDown || k.RIGHT.isDown) mx += 1;
    if (k.W.isDown || k.UP.isDown) my -= 1;
    if (k.S.isDown || k.DOWN.isDown) my += 1;
    let throttle = 1;
    if (mx === 0 && my === 0 && (this.stick.x || this.stick.y)) {
      mx = this.stick.x; my = this.stick.y;
      throttle = Math.min(1, Math.max(0.35, Math.hypot(mx, my)));
    }
    // While the clock is frozen before a challenge starts you stay at your drop point (issue #17).
    const frozen = g.atLimit() && !g.s.exit;
    const moving = !frozen && (mx !== 0 || my !== 0);
    if (moving) {
      this.lastTile = walkFrame(g, mx, my, throttle, dt, this.lastTile);
      if (Math.abs(mx) > 0.2) this.player.setFlipX(mx < 0);
      this.player.setTexture(my < -0.3 ? 'player_back' : 'player');
    }
    this.player.setPosition(Math.round(g.s.x * TS), Math.round(g.s.y * TS + 6));
    this.player.setDepth(g.s.y * TS + 6);
    this.updateView();
    this.drawShelterRing();

    // Time passes.
    this.minuteAcc += dt * GAME_MIN_PER_SEC;
    g.s.realMsPlayed += deltaMs;
    if (this.minuteAcc >= 1) {
      const n = Math.floor(this.minuteAcc);
      this.minuteAcc -= n;
      const was = this.campLook();
      g.realTick(n, moving);
      if (this.campLook() !== was) this.drawStructures();
    }
    this.saveAcc += dt;
    if (this.saveAcc > 10) { this.saveAcc = 0; this.ui.save(); }
  }

  /** A ring round your shelter when you're near it: warm and filled when you're in it, faint when not. */
  drawShelterRing() {
    const g = this.game2, s = g.s;
    const inside = g.shelterHere();
    let st = inside;
    if (!st) {
      let bd = 6;
      for (const o of s.structures) {
        if (!o.built || !['leanto', 'debris', 'aframe', 'cabin'].includes(o.type)) continue;
        const d = Math.hypot(o.x + 0.5 - s.x, o.y + 0.5 - s.y);
        if (d < bd) { bd = d; st = o; }
      }
    }
    const key = st ? `${st.id}|${inside ? 1 : 0}` : '';
    if (key === this.ringKey) return;
    this.ringKey = key;
    this.ring.clear();
    if (!st) return;
    const cx = (st.x + 0.5) * TS, cy = (st.y + 0.5) * TS, r = 2.3 * TS;
    if (inside) {
      this.ring.fillStyle(0xffc070, 0.12).fillCircle(cx, cy, r);
      this.ring.lineStyle(2, 0xffc070, 0.85).strokeCircle(cx, cy, r);
    } else {
      this.ring.lineStyle(2, 0xffffff, 0.35).strokeCircle(cx, cy, r);
    }
  }

  isBusy() { return this.busy; }

  /** Plays the action's progress bar, then lets the time pass and applies it. */
  runAction(a: Action, after?: () => void) {
    if (this.busy || a.disabled || this.game2.s.exit) return;
    this.busy = true;
    const real = a.id === 'sleep' ? 2600 : Math.min(3200, Math.max(500, a.minutes * 22));
    this.ui.showProgress(a.label, a.minutes, real);
    if (a.id === 'sleep') this.cameras.main.fadeOut(900, 0, 0, 0);
    window.setTimeout(() => {
      const was = this.campLook();
      a.run();
      if (this.campLook() !== was) this.drawStructures();
      if (a.id === 'sleep') this.cameras.main.fadeIn(900, 0, 0, 0);
      this.busy = false;
      this.ui.hideProgress();
      this.ui.save();
      this.ui.refresh();
      after?.();
    }, real);
  }
}

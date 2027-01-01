import Phaser from 'phaser';
import { Game, Action } from '../sim/game';
import { exposureOf, dampOf, Tile, type WorldObject } from '../sim/world';
import type { Structure } from '../sim/state';
import { HEARTHS } from '../sim/data';
import { walkFrame, GAME_MIN_PER_SEC } from '../sim/move';
import { darkness, iceState, snowCover, dayOf, hourOf, goldenLight, phaseOf } from '../sim/climate';
import { TS, view } from './textures';
import { makeSprites, ensureStructTexture, ensureBlazeTexture, ensureRackTexture, ensureWoodTexture, survTexture, radioTexture, poseTexture, fallTexture, FALL_ANGLES, OBJ_ART, TREE_VARIANTS, WALK_FRAMES, FLAME_FRAMES, type Facing } from './art/sprites';
import { structKey, shelterLook, WEATHERED } from './struct-look';
import { hashXY } from './art/noise';
import { GroundLayer } from './groundLayer';
import { whenGone } from './gone';
import { groundLookFor } from './art/ground';
import { fireKey, fireLook, fireTier, coalStep, type FireLook, type FireTier } from './fire-look';
import { Sky, type Light } from './sky';
import { weatherBlend, skySigns } from './weather-look';
import { InteriorScene, hasInterior } from './interior';
import { makeCritterSprites } from './art/critters';
import { Critters } from './critters';
import { SiteCues } from './siteCues';
import { WaterFx } from './waterFx';
import { TrailLayer } from './trailLayer';
import { SnowMarks } from './snowMarks';
import { PathLayer } from './pathLayer';
import { FarLayer, cropFeet, type Me } from './farLayer';
import { wadeDepth, wadedAt, yardSigns } from './far-look';
import { yardOn } from '../sim/yard';
import { lodgeOf } from '../sim/country';
import { brokenCreek } from '../sim/winter';
import { companion } from '../sim/carving';
import { printKind } from './trail';
import { breathDrift, buffet, windHere } from './site-look';
import { bodyLook, bodyKey, bodyMotion, limpRate, thirstDip } from './body';
import { workFor, POSE_FRAMES, type Work } from './work-look';
import type { Ui } from '../ui/ui';
import { sound } from '../ui/sound';
import { pickNearest } from './pick-texture';
import { conditionMix } from '../ui/sound-mix';
import { SIGHT_CALL } from '../ui/ambience';
import { CampRobbers } from './scavengers';
import { Songbirds } from './songbirdLayer';
import { Breath, type Mouth } from './breathLayer';
import { rimeAt, rimeTint } from './cold-look';
import { hardSky, meltNow, shedNow } from './winter-look';
import { moonlight } from './night-sky';
import { shadowCast, shadowTint, cloudShadows } from './sun-shadow';
import { Shadows } from './shadowLayer';
import { LATE_GAME_DAY } from '../sim/balance';
import { carcassStage, killStage, CAMP_SEEN } from './camp-birds';
import { shod } from '../sim/hides';
import { campStock } from '../sim/load';
import { logsIn } from '../sim/wood';
import { woodStep, stickStep, boneStep, rackLoad, rackKey, lastBigGame, storeSpots } from './camp-stores';
import { PickupLayer } from './pickupLayer';
import { Plumes } from './plumeLayer';
import { BearShape } from './bearLayer';
import { FireLitTrees } from './firelitLayer';
import { FIRELIT_DARK } from './firelit';
import { lookout, LOOKOUT_MAX } from './lookout';
import { Opening, OPEN_ZOOM, RESTLESS_FROM, restless } from './mind-look';
import { shutIn } from '../sim/mind';
import {
  planPickup, planVisit, introFlight, framing, meetAt, visitSound, decoyOn, decoySound, toneFor,
  TOTAL, INTRO, LEAD, ARRIVE, WALK, HEAR, MEET_AT, BACK_AT, LANDED_AT, DECOY_SECS, type Ground, type Pickup, type Decoy,
} from './pickup';
import { medicsGrounded } from '../sim/medical';
import type { LogEntry } from '../sim/state';
import type { Drone } from '../ui/sound';
import { RadioFx, RADIO_MS } from './radioFx';
import { START_MINUTE } from '../sim/state';
import { applyGrade } from './grade';
import { moodOf, NO_MOOD, lonelyOf, cheerOf, type Mood } from './mood';
import { swayAt } from './condition';
import { VIEW_K, UP, lift, stand, fallScaleY, rowsCovered } from './view';
import { FOOT, drawOrder, frontDepth, treeDepth, type Wide } from './depth';
import { steer, leadTo, pickSprite, inReach, sightNow, tapSees, PLACE_LODGE, PLACE_KILL, type Cand, type Pt, type SetOff, type TapKind, type WalkEnd } from './tap';
import { mossClump, mossShowing, type Clump } from './art/moss';

pickNearest(Phaser.Renderer.WebGL.WebGLRenderer); // before any game is made, so before any shader is

/** Game minutes that pass per real second while walking around. */
export { GAME_MIN_PER_SEC };

interface Fire {
  st: Structure; img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image | null; burning: boolean;
  /** #54: flame size by fuel left, and how it looks and lights at that size. */
  tier: FireTier; look: FireLook; sparks: Phaser.GameObjects.Particles.ParticleEmitter | null;
}
const SHELTERS = ['leanto', 'debris', 'aframe', 'quinzhee', 'cabin'];
/** The headlamp comes on at this much dark. */
const LAMP_FROM = 0.3;
/** #95: how far ahead of you the headlamp's beam centres (world px). */
const LAMP_AHEAD = 24;

/** #87: rows below you a tree can stand in and still reach up over you (the tallest spruce, seen at the angle). */
const OCCLUDE_ROWS = rowsCovered(46);
/** #89: how far the camera looks ahead of you (world px): up the map at rest, further where you walk. */
const CAM_LEAD = { rest: 0.6 * TS, walk: 1.4 * TS };
/** #89: the bottom of the screen (under the log and buttons) where near trees are softened. */
const SOFT_BAND = 0.18;

/** #67: what hoarfrost grows on. */
const FROSTS = new Set(['spruce', 'birch', 'snag', 'bush', 'cattail', 'deadfall']);

export class WorldScene extends Phaser.Scene {
  game2!: Game;
  ui!: Ui;
  private player!: Phaser.GameObjects.Image;
  private playerShadowY = 5;
  /** #72: the ride and the medics when a run ends, the day-1 floatplane, and the radio at a check-in. */
  private pickup!: PickupLayer;
  private pickupPlan: Pickup | null = null;
  private introDue = false;
  private radioFx!: RadioFx;
  private radio = { heard: 0, until: 0 };
  /**
   * #99: a check-in visit: the sim minute it's for, the engine, the medic's words waiting until
   * they reach you, and whether they've knocked on your shelter. Plus the last bush plane over.
   */
  private visitFor = 0;
  private visitDrone: Drone | null = null;
  private medicWords: LogEntry[] = [];
  private knocked = false;
  private decoy: { d: Decoy; drone: Drone | null } | null = null;
  private decoyFor = 0;
  private facing: Facing = 'down';
  private walkT = 0;
  private lastStride = 0;
  /** Walking this frame (for the breathing, #74). */
  walking = false;
  private drips: { img: Phaser.GameObjects.Image; t: number; ms: number; fall: number }[] = [];
  /** #66: the work under way, if the action has a pose. */
  private work: { w: Work; t0: number; last: number; left: boolean; edge: number; tool?: string } | null = null;
  private nextDrip = 0;
  /** Drops off the trees in deep winter's thaw: when the next is due, and how much is melting (0..1). */
  private nextBough = 0;
  private melt = 0;
  private lookHour = -1;
  /** Fuel each fire had last frame, to throw sparks when a log goes on (#54). */
  private lastFuel = new Map<number, number>();
  private objImages = new Map<number, Phaser.GameObjects.Image>();
  private objVariant = new Map<number, number>();
  /** Object images by map tile, to fade the ones standing in front of you. */
  private tileObjs = new Map<number, Phaser.GameObjects.Image[]>();
  private faded = new Set<Phaser.GameObjects.Image>();
  /** Trees standing over a fire or shelter stay half see-through, so camp is never hidden. */
  private campFaded = new Set<Phaser.GameObjects.Image>();
  /** #87: how see-through each occluder in front of you is (most right over you); reused each frame. */
  private fadeWant = new Map<Phaser.GameObjects.Image, number>();
  private fadeA = new Map<Phaser.GameObjects.Image, number>();
  /** #87: how many faded things still stand over your middle this frame. */
  private covered = 0;
  /** #87: your outline, shown through whatever stands over you. */
  private ghost!: Phaser.GameObjects.Image;
  /** #87: trees standing in front of thin ice by you. */
  private iceFade: Phaser.GameObjects.Image[] = [];
  private iceKey = '';
  /** #89: near trees at the bottom of the screen (under the log and buttons), their crowns softened. */
  private soft = new Set<Phaser.GameObjects.Image>();
  private softKey = '';
  /** #88: each tree's own depth (its foot), and the ones moved behind a wide footprint. */
  private objFoot = new Map<Phaser.GameObjects.Image, number>();
  private pushedBack = new Set<Phaser.GameObjects.Image>();
  /** #89: the camera's lead (world px), eased toward the way you're walking; and that way. */
  private lead = { x: 0, y: CAM_LEAD.rest };
  private walkDir = { x: 0, y: 0 };
  private structGroup!: Phaser.GameObjects.Group;
  private structImgs: Phaser.GameObjects.Image[] = [];
  private fires: Fire[] = [];
  private trail!: TrailLayer;
  /** #101 overflow patches and #104 packed paths. */
  snowMarks!: SnowMarks;
  /** Your packed paths, the moose's and the hares'. */
  paths!: PathLayer;
  /** Deep winter: the moose in their yard, the toboggan, and you wading. */
  far!: FarLayer;
  /** The ground you stand on (world px): where your feet are drawn, but for the deep snow you're down in. */
  private footY = 0;
  private lastPrint = { x: 0, y: 0, left: false };
  /** The ring round the shelter nearby: how close you have to be to be in it (owner, Dec 13). */
  private ring!: Phaser.GameObjects.Graphics;
  private ringKey = '';
  /** #69: a batch smoking on the rack right now (fresh calories going on), for its look. */
  private smoking: { fish: number; meat: number } | null = null;
  private trophyMemo = { n: -1, sig: '', v: null as 'moose' | 'deer' | null };
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private minuteAcc = 0;
  private busy = false;
  private lastTile = -1;
  private ground!: GroundLayer;
  private sky!: Sky;
  private critters!: Critters;
  private robbers!: CampRobbers;
  private songbirds!: Songbirds;
  private plumes!: Plumes;
  private bear!: BearShape;
  private firelit!: FireLitTrees;
  private breath!: Breath;
  private shadows!: Shadows;
  private rimeKey = '';
  private cues!: SiteCues;
  private water!: WaterFx;
  /** Wind exposure per tile, the sim's own measure (#42): windswept trees and weather show it (#47). */
  private expo!: Float32Array;
  /** Snags, which sway and creak in the wind (#47). */
  private snags: { o: WorldObject; img: Phaser.GameObjects.Image; ph: number }[] = [];
  private saveAcc = 0;
  private flameAcc = 0;
  /** Frame-rate check: real seconds and frames counted since the ground finished painting. */
  private perf = { wait: 3, t: 0, frames: 0, done: false };
  /** The shelter you've gone into (looks only: the sim still has you standing beside it). */
  inside: Structure | null = null;
  /** Touch joystick direction, each axis -1..1. */
  stick = { x: 0, y: 0 };
  /** Tap to act: where you're walking to and what for (a thing to open the menu on, or just a spot). */
  private goal: { kind: TapKind | 'spot'; id: number; path: Pt[]; mark: Pt; last: Pt; still: number; then?: (how: WalkEnd) => void } | null = null;
  private tapMark!: Phaser.GameObjects.Graphics;
  private structById = new Map<number, Phaser.GameObjects.Image>();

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
    makeSprites(this);
    makeCritterSprites(this);
    this.expo = new Float32Array(g.world.w * g.world.h);
    for (let y = 0; y < g.world.h; y++) for (let x = 0; x < g.world.w; x++) this.expo[g.idx(x, y)] = exposureOf((a, b) => g.tileAt(a, b), x, y);
    this.ground = new GroundLayer(this, g.world);
    this.ground.setLook(this.groundLook());

    // Only what's in view goes on Phaser's display list (refreshObject): it sorts and sifts the whole list every
    // frame, and the thousands of trees out of sight were most of a frame's work. So a tree can join the list late,
    // each carries its number, and level things are still drawn in the order they always were (depth.ts).
    this.children.sortByDepth = (a, b) => drawOrder(a as Phaser.GameObjects.Image, b as Phaser.GameObjects.Image);
    let nth = -g.world.objects.length;
    for (const o of g.world.objects) {
      // A little jitter in place and size, so the forest doesn't stand in rows.
      const h = hashXY(o.x, o.y, o.id);
      const jx = ((h & 15) - 7.5) * 0.36, jy = (((h >>> 4) & 15) - 7.5) * 0.16;
      const tree = o.type === 'spruce' || o.type === 'birch' || o.type === 'snag';
      this.objVariant.set(o.id, (h >>> 16) % TREE_VARIANTS);
      const img = new Phaser.GameObjects.Image(this, o.x * TS + TS / 2 + jx, o.y * TS + TS - 1 + jy, this.objTexture(o)).setOrigin(0.5, 1).setState(nth++);
      stand(img, (tree ? 0.86 + (((h >>> 8) & 15) / 15) * 0.26 : 0.9 + (((h >>> 8) & 15) / 15) * 0.2) / OBJ_ART);
      const foot = o.y * TS + TS + jy;
      img.setDepth(foot);
      this.objFoot.set(img, foot);
      // #47: lone trees out in the wind lean downwind (west); spruce are flagged too (objTexture).
      if (tree && this.windswept(o.x, o.y)) img.setRotation(-0.05 - ((h >>> 20) & 7) * 0.006);
      if (o.type === 'snag') this.snags.push({ o, img, ph: (h & 255) / 40 });
      this.objImages.set(o.id, img);
      const ti = g.idx(o.x, o.y);
      const list = this.tileObjs.get(ti);
      if (list) list.push(img); else this.tileObjs.set(ti, [img]);
      this.refreshObject(o);
    }
    this.structGroup = this.add.group();
    this.drawStructures();
    this.ring = this.add.graphics().setDepth(-4);
    this.tapMark = this.add.graphics().setDepth(-3);
    this.critters = new Critters(this, g, (x, y) => this.treeAt(x, y), (kind, x, y) => sound.call(SIGHT_CALL[kind], { x, y }), (x, y) => sound.call('snap', { x, y }, 0.45));
    this.cues = new SiteCues(this, g);
    this.robbers = new CampRobbers(this, g, (x, y) => this.treeAt(x, y));
    this.songbirds = new Songbirds(this, g, (x, y) => this.treeAt(x, y), (x, y) => sound.call('flush', { x, y }));
    this.plumes = new Plumes(this, g);
    this.firelit = new FireLitTrees();
    this.bear = new BearShape(this, g, (x, y) => !!this.treeAt(x, y),
      (x, y) => g.s.structures.some((st) => st.x === x && st.y === y), (x, y) => sound.call('huff', { x, y }, 0.8));
    this.breath = new Breath(this, UP);
    this.pickup = new PickupLayer(this);
    this.radioFx = new RadioFx(this, UP);
    whenGone(this, () => {
      this.pickup.destroy(); this.radioFx.destroy(); this.pickupPlan = null;
      this.visitDrone?.stop(); this.visitDrone = null; this.decoy?.drone?.stop(); this.decoy = null;
      this.medicWords = []; // the log on screen by now is the next run's
    });
    // #72: day 1, the floatplane that dropped you banks away (once the opening notes are read).
    this.introDue = !this.ui.touring && g.day === 1 && g.s.minute < START_MINUTE + 30 && !g.s.exit && g.s.log.some((e) => /floatplane drops you/.test(e.text));
    this.water = new WaterFx(this, g, () => this.exposureHere());
    this.trail = new TrailLayer(this, g.s.seed, this.ui.touring ? '' : `${g.s.seedText}|${g.s.slot}`, g.s.minute, g.sky, (p) => wadedAt(g, p)); // a tour keeps no trail
    this.snowMarks = new SnowMarks(this);
    this.paths = new PathLayer(this);
    this.far = new FarLayer(this, g, (x, y) => this.treeAt(x, y), (x, y, off) => sound.call(off ? 'brush' : 'snap', { x, y }, off ? 0.8 : 0.4));
    whenGone(this, () => { this.far.destroy(); this.paths.destroy(); this.critters.destroy(); this.robbers.destroy(); this.songbirds.destroy(); this.breath.destroy(); this.cues.destroy(); this.water.destroy(); this.trail.destroy(); this.snowMarks.destroy(); });

    this.player = stand(this.add.image(g.s.x * TS, g.s.y * TS, 'surv_down0').setOrigin(0.5, 1), 1 / OBJ_ART);
    this.ghost = stand(this.add.image(0, 0, 'surv_down0').setOrigin(0.5, 1), 1 / OBJ_ART).setAlpha(0.5).setDepth(4e5).setVisible(false);
    this.footY = g.s.y * TS + this.playerShadowY;
    this.shadows = new Shadows(this, () => this.castersNear(), this.player, () => this.footY);
    whenGone(this, () => this.shadows.destroy());
    const cam = this.cameras.main;
    cam.setBounds(0, 0, g.world.w * TS, g.world.h * TS);
    cam.setBackgroundColor('#1b2430');
    // #70: what lies under a point for the night's glints: snow (1) or open water holding the stars (2).
    this.sky = new Sky(this, g.s.seed, (wx, wy) => {
      const tx = Math.floor(wx / TS), ty = Math.floor(wy / TS);
      if (!g.inBounds(tx, ty)) return 0;
      const t = g.tileAt(tx, ty), snowy = snowCover(g.season) > 0.3;
      if (t === Tile.Water || t === Tile.Deep || t === Tile.Creek) return iceState(g.season) !== 'solid' ? 2 : snowy ? 1 : 0;
      if (!snowy || t === Tile.Forest || this.treeAt(tx, ty) || this.treeAt(tx, ty + 1) || this.treeAt(tx, ty + 2)) return 0;
      return 1;
    });
    this.fitZoom();
    cam.startFollow(this.player, false, 0.15, 0.15);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    whenGone(this, () => { this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this); });

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SHIFT') as Record<string, Phaser.Input.Keyboard.Key>;

    g.onObjects = (id) => {
      const o = g.world.objects.find((x) => x.id === id);
      if (o) this.refreshObject(o);
    };
    g.onStructures = () => this.drawStructures();
    g.onDay = () => { this.ground.setLook(this.groundLook()); this.refreshAllObjects(); this.drawStructures(); };
    g.onLog = (e) => {
      // #99: the medic's words show when the medic reaches you.
      if (e.tone === 'medic' && this.holdMedicWords(e)) return;
      this.ui.addLog(e);
      // #72: a check-in: up comes the radio (as soon as you're free).
      if (e.tone === 'radio' && !g.s.exit) this.radio.heard = this.time.now;
    };
    g.onExit = () => { this.leaveShelter(); this.ui.save(); this.startPickup(); };
  }

  private onResize() {
    this.sky.resize();
    this.fitZoom();
  }

  // ---------- Look ----------

  private groundLook() {
    return groundLookFor(this.game2.season, hourOf(this.game2.s.minute));
  }
  /** 0..1: birch leaves still to come down (bare by the first freeze), for leaves blowing on a windy day. */
  private leaves(): number {
    const d = this.game2.season;
    return d > 11 ? 0 : 1;
  }

  private objTexture(o: WorldObject): string {
    const key = this.objTextureBase(o);
    // #145: a blazed tree shows its pale scar on the trunk.
    if ((o.type === 'spruce' || o.type === 'birch') && this.game2.blazedTree(o.id) && this.game2.amountOf(o) > 0) return ensureBlazeTexture(this, key, o.type);
    return key;
  }
  private objTextureBase(o: WorldObject): string {
    const g = this.game2;
    const day = g.season; // leaves, berries and snow go by the season (#117: a hard winter runs it early)
    const left = g.amountOf(o);
    const snow = snowCover(day);
    const snowy = snow > 0.4;
    const v = this.objVariant.get(o.id) ?? 0;
    switch (o.type) {
      case 'spruce': {
        if (left <= 0) return snowy ? 'stump_snow' : 'stump';
        // Deep winter: bitten bare as high as a moose reaches, where they're yarded.
        const flag = yardOn(g) && yardSigns(g.world, g.s.slot).bitten.has(o.id) ? '_bitten' : this.windswept(o.x, o.y) ? '_flag' : '';
        return snowy && !this.boughsBare() ? `spruce${flag}_snow${v}` : `spruce${flag}${v}`;
      }
      // Owner, Dec 17 (make the scene fit the text): it's "Late fall" from day 1, so the birches are
      // already gold, thin out, and stand bare by the first freeze; bushes turn red, then hold only berries.
      case 'birch': return left <= 0 ? (snowy ? 'stump_snow' : 'stump') : snowy && !this.boughsBare() ? `birch_snow${v}` : day > 9 ? `birch_bare${v}` : day > 4 ? `birch_thin${v}` : `birch_autumn${v}`;
      case 'snag': return left <= 0 ? (snowy ? 'stump_snow' : 'stump') : 'snag';
      case 'bush': return day > 15 || left <= 0 ? 'bush_bare' : day > 7 ? 'bush_berries' : 'bush_autumn';
      case 'cattail': return day > 21 || left <= 0 ? 'cattail_dead' : 'cattail';
      case 'rocks': return snowy ? 'rocks_snow' : 'rocks';
      default: return o.type;
    }
  }
  /** Has the thaw had the snow off the trees, and none fallen since? (Worked out once a day.) */
  private bare = { day: -1, on: false };
  private boughsBare(): boolean {
    const g = this.game2;
    if (g.day !== this.bare.day) this.bare = { day: g.day, on: shedNow(g.s.seed, g.day, 12, g.sky) > 0.5 };
    return this.bare.on;
  }
  private refreshObject(o: WorldObject) {
    const img = this.objImages.get(o.id);
    if (!img) return;
    const left = this.game2.amountOf(o);
    img.setTexture(this.objTexture(o));
    if (left <= 0 && img.rotation) img.setRotation(0); // a stump stands straight
    const hideWhenEmpty = o.type === 'deadfall' || o.type === 'mushroom' || o.type === 'rocks';
    const show = !(hideWhenEmpty && left <= 0) && !(o.type === 'mushroom' && this.game2.day > 14) && this.inView(o);
    img.setVisible(show);
    if (show && !img.displayList) img.addToDisplayList(); else if (!show && img.displayList) img.removeFromDisplayList();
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
    // #89: a few tiles round the camera (its lead and lag included in the block slack), and below
    // it the rows whose trees reach up into view. Off-screen images still cost a phone time.
    const halfW = Math.ceil(cam.width / cam.zoomX / TS / 2) + 3, halfH = Math.ceil(cam.height / cam.zoomY / TS / 2) + 3;
    const block = 8;
    const bx = Math.floor(g.s.x / block), by = Math.floor(g.s.y / block);
    const key = `${bx},${by},${halfW},${halfH}`;
    if (!force && key === this.view.key) return;
    const cx = (bx + 0.5) * block, cy = (by + 0.5) * block;
    this.view = { x0: cx - halfW - block, x1: cx + halfW + block, y0: cy - halfH - block, y1: cy + halfH + block + OCCLUDE_ROWS, key };
    for (const o of g.world.objects) if (this.inView(o) || this.objImages.get(o.id)?.visible) this.refreshObject(o);
  }
  private refreshAllObjects() {
    for (const o of this.game2.world.objects) this.refreshObject(o);
  }

  /** What the camp looks like: flames, coals or cold ash per fire, and whether a kill is lying out. */
  campLook(): string {
    const g = this.game2, s = g.s, cover = snowCover(g.season);
    // #56/#57: wear, snow, tarp, lashing, build stage, bait, a lost snare and a fouled or frozen net redraw too.
    return s.structures.map((st) => (st.type === 'campfire' ? fireKey(st.fuel, st.coals) : st.type === 'tipup' && g.tipupFlag(st) ? 't' : structKey(st, cover, st.type === 'gillnet' && g.netFrozen(st)) ?? '-')).join(',') + (s.carcass ? `k${s.carcass.x},${s.carcass.y},${killStage(s.carcass, g.season >= LATE_GAME_DAY)}` : '')
      + `|${this.storesLook()}|${brokenCreek(g).join()}`;
  }

  /** #69: what the camp's stores look like: woodpile and sticks, the rack's load, bones, a hide, and which camp. */
  private storesLook(): string {
    const g = this.game2, s = g.s;
    const load = this.rackNow(), kept = campStock(g);
    const home = storeSpots(s.structures, s.x, s.y, CAMP_SEEN, () => false).home;
    return `${woodStep(logsIn(kept))}${stickStep(kept.stick ?? 0)}${load.fish}${load.meat}${boneStep(kept.bone ?? 0)}${this.trophy() ?? '-'}${snowCover(g.season) > 0.4 ? 's' : ''}${home ? `@${home.x},${home.y}` : ''}`;
  }
  private rackNow() {
    const inv = campStock(this.game2);
    return rackLoad(inv.fish_dried ?? 0, inv.meat_dried ?? 0, this.smoking);
  }
  /** The deer or moose you last took down, while the log still tells of it (its hide dries by camp). */
  private trophy(): 'moose' | 'deer' | null {
    const log = this.game2.s.log, last = log[log.length - 1];
    const sig = last ? `${last.minute}|${last.text.length}` : '';
    const m = this.trophyMemo;
    if (m.n !== log.length || m.sig !== sig) this.trophyMemo = { n: log.length, sig, v: lastBigGame(log) };
    return this.trophyMemo.v;
  }

  /** #69: the woodpile, a drying hide and fish bones by the camp you're nearest. */
  private drawStores() {
    const g = this.game2, s = g.s;
    const LAND = [Tile.Meadow, Tile.Forest, Tile.Sand, Tile.Bog];
    const free = (x: number, y: number) => g.inBounds(x, y) && LAND.includes(g.tileAt(x, y)) && !g.objIndex.get(g.idx(x, y))?.length;
    const spots = storeSpots(s.structures, s.x, s.y, CAMP_SEEN, free);
    if (!spots.home) return;
    const snowy = snowCover(g.season) > 0.4;
    const put = (t: { x: number; y: number }, key: string) => {
      const bx = t.x * TS + TS / 2, by = t.y * TS + TS - 1;
      const img = stand(this.add.image(bx, by, key).setOrigin(0.5, 1), 1 / OBJ_ART).setDepth(by);
      this.structGroup.add(img);
      return img;
    };
    const kept = campStock(g), wood = woodStep(logsIn(kept)), sticks = stickStep(kept.stick ?? 0);
    if (spots.wood && (wood || sticks)) {
      const key = `wood_${wood}${sticks}${snowy && wood ? '_snow' : ''}`;
      ensureWoodTexture(this, key);
      put(spots.wood, key);
    }
    const trophy = this.trophy();
    if (spots.hide && trophy) put(spots.hide, `hide_${trophy}`);
    // Fish bones by the fire nearest the camp.
    const bones = boneStep(kept.bone ?? 0);
    const fire = s.structures.find((st) => st.built && st.type === 'campfire' && Math.hypot(st.x - spots.home!.x, st.y - spots.home!.y) <= 4);
    if (fire && bones) {
      for (let i = 0; i < bones; i++) {
        const [dx, dy, r] = [[9, -2, 0.3], [-9, 0, -0.5], [7, 3, 2.8]][i];
        const img = this.add.image(fire.x * TS + TS / 2 + dx, fire.y * TS + TS - 3 + dy, 'fishbones').setRotation(r).setScale(1 / OBJ_ART).setDepth(-3).setAlpha(snowy ? 0.85 : 1);
        this.structGroup.add(img);
      }
    }
  }

  /** #24, #41: the beaver lodge and the wolf kill, for taps (redrawn with the structures). */
  private placeImgs: { id: number; img: Phaser.GameObjects.Image; at: Pt }[] = [];
  drawStructures() {
    this.structGroup.clear(true, true);
    this.placeImgs = [];
    this.structById.clear();
    this.firelit?.invalidate();
    this.fires = [];
    this.structImgs = [];
    for (const img of [...this.faded]) if (!img.active) { this.faded.delete(img); this.fadeA.delete(img); }
    const g = this.game2;
    const cover = snowCover(g.season);
    const wind = g.climate.weather === 'blizzard' ? -30 : g.climate.weather === 'wind' ? -18 : -5;
    for (const st of g.s.structures) {
      // Owner, Dec 16: a fire built in an A-frame or cabin burns on its floor. Out here you see its light and smoke, not the fire.
      if (st.type === 'campfire' && inHearth(g, st)) continue;
      let key: string = st.type;
      const look = structKey(st, cover, st.type === 'gillnet' && g.netFrozen(st));
      if (look) { key = look; ensureStructTexture(this, key); }
      else if (!st.built) key = 'frame';
      else if (st.type === 'campfire') key = st.fuel > 0 ? `fire${fireTier(st.fuel)}_0` : coalStep(st.coals) ? `coals${coalStep(st.coals)}` : 'campfire_out';
      else if (st.type === 'tipup') key = g.tipupFlag(st) ? 'tipup_flag' : 'tipup';
      else if (st.type === 'rack') { key = rackKey(this.rackNow()); ensureRackTexture(this, key); } // #69 what's smoked hangs on it
      else if (st.type === 'cairn') key = cover >= 0.3 ? 'cairn_snow' : 'cairn'; // #145
      const bx = st.x * TS + TS / 2, by = st.y * TS + TS;
      const img = stand(this.add.image(bx, by, key).setOrigin(0.5, 1), 1 / OBJ_ART);
      this.structById.set(st.id, img);
      // #88: wide things sort by their front edge (trees inside their footprint go behind: sortAroundWide).
      img.setDepth(frontDepth(st.type, by));
      if (st.type === 'gillnet') img.setY(by - 2);
      this.structGroup.add(img);
      if (st.built && SHELTERS.includes(st.type)) {
        this.structImgs.push(img);
        // #94: snow piles up in the lee (west) of a shelter, the wind being from the east.
        if (cover >= 0.3) {
          const half = FOOT[st.type]?.half ?? 14, back = FOOT[st.type]?.back ?? 12;
          const k = Math.min(1, (cover - 0.2) / 0.6);
          const drift = this.add.image(bx - half + 3, by - back * 0.45, 'snowdrift').setOrigin(1, 0.5)
            .setScale((0.75 + 0.5 * k) * (half / 16) / OBJ_ART, (back / 14) / OBJ_ART).setDepth(-4.5).setAlpha(0.55 + 0.4 * k);
          this.structGroup.add(drift);
        }
      }
      if (st.built && st.type === 'cabin' && g.fireInside(st)) {
        // Wood smoke from the chimney: someone's home.
        const smoke = this.add.particles(bx + 12.3, by - lift(38), 'puff', {
          lifespan: { min: 3000, max: 4500 }, frequency: 200, quantity: 1,
          speedY: { min: -14, max: -8 }, speedX: { min: -2, max: 2 }, accelerationX: wind,
          scale: { start: 0.12, end: 0.8 }, alpha: { start: 0.4, end: 0 }, tint: 0xdfe2e4,
        }).setDepth(by + 40).setScale(1, UP);
        this.structGroup.add(smoke);
      }
      if (st.type === 'campfire' && st.built) {
        // #54: the fire shows what's left in it: flame height, light, smoke and sparks by fuel.
        const burning = st.fuel > 0, coals = !burning && coalStep(st.coals) > 0;
        const look = fireLook(st.fuel, st.coals), tier = fireTier(st.fuel);
        let glow: Phaser.GameObjects.Image | null = null;
        if (burning || coals) {
          glow = stand(this.add.image(bx, by - lift(6), 'glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(by + 1), look.glow / OBJ_ART);
          this.structGroup.add(glow);
        }
        if (look.smokeEvery) {
          // Smoke drifting off downwind: a thick column off fresh logs, a thin wisp off coals.
          const smoke = this.add.particles(bx, by - lift(9), 'puff', {
            lifespan: { min: 2600, max: 4000 }, frequency: look.smokeEvery, quantity: 1,
            speedY: { min: -15, max: -8 }, speedX: { min: -3, max: 3 }, accelerationX: wind,
            scale: { start: 0.12, end: look.smokeEnd }, alpha: { start: look.smokeA, end: 0 }, tint: 0xd6dadc,
          }).setDepth(by + 40).setScale(1, UP);
          this.structGroup.add(smoke);
        }
        let sparks: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
        if (look.sparkEvery) {
          sparks = this.add.particles(bx, by - lift(8), 'spark', {
            lifespan: { min: 600, max: 1100 }, frequency: look.sparkEvery, quantity: 1,
            speedY: { min: -36, max: -18 }, speedX: { min: -8, max: 8 },
            scale: { start: 0.18, end: 0 }, alpha: { start: 1, end: 0 }, blendMode: Phaser.BlendModes.ADD,
          }).setDepth(by + 41).setScale(1, UP);
          this.structGroup.add(sparks);
        }
        this.fires.push({ st, img, glow, burning, tier, look, sparks });
      }
    }
    // A kill too big to carry in one trip.
    const cc = g.s.carcass;
    if (cc) {
      const stage = killStage(cc, g.season >= LATE_GAME_DAY);
      const img = stand(this.add.image(cc.x * TS + TS / 2, cc.y * TS + TS, stage ? `carcass_${stage}` : 'carcass').setOrigin(0.5, 1).setDepth(frontDepth('carcass', cc.y * TS + TS)), 1 / OBJ_ART);
      this.structGroup.add(img);
    }
    // #41: the moose the wolves pulled down, while there's anything left on it.
    const wk = g.s.wolfKill;
    if (wk) {
      const stage = carcassStage(wk.kcal, 'moose', true);
      const img = stand(this.add.image(wk.x * TS + TS / 2, wk.y * TS + TS, stage ? `carcass_${stage}` : 'carcass').setOrigin(0.5, 1).setDepth(frontDepth('carcass', wk.y * TS + TS)), 1.2 / OBJ_ART);
      this.structGroup.add(img);
      this.placeImgs.push({ id: PLACE_KILL, img, at: { x: wk.x + 0.5, y: wk.y + 0.5 } });
    }
    // #90: the little carved figure sits by the fire nearest your shelter.
    if (companion(g)) {
      const fires = g.s.structures.filter((f) => f.type === 'campfire' && f.built && !inHearth(g, f)); // a fire inside: its pieces are on the floor in there
      const homes = g.s.structures.filter((h) => h.built && SHELTERS.includes(h.type));
      const near = (f: Structure) => Math.min(99, ...homes.map((h) => Math.hypot(h.x - f.x, h.y - f.y)));
      const f = fires.sort((a, b) => near(a) - near(b))[0];
      if (f) {
        const fy = f.y * TS + TS * 0.95;
        this.structGroup.add(stand(this.add.image(f.x * TS + TS * 0.95, fy, 'figurine').setOrigin(0.5, 1).setDepth(fy), 1 / OBJ_ART));
      }
    }
    // #24: your beaver lodge, out in the shallows.
    const lg = lodgeOf(g);
    if (lg) {
      const img = stand(this.add.image(lg.x * TS + TS / 2, lg.y * TS + TS * 0.85, snowCover(g.season) > 0.3 ? 'lodge_snow' : 'lodge').setOrigin(0.5, 1).setDepth(lg.y * TS + TS * 0.85), 1 / OBJ_ART);
      this.structGroup.add(img);
      this.placeImgs.push({ id: PLACE_LODGE, img, at: { x: lg.x + 0.5, y: lg.y + 0.5 } });
    }
    for (const h of g.s.iceHoles) {
      // A hole that has frozen over shows as a pale scar in the ice until you chip it open.
      const t = g.tileXY(h);
      const img = this.add.image(t.x * TS + TS / 2, t.y * TS + TS / 2, 'icehole').setDepth(-5).setAlpha(g.holeOpen(h) ? 1 : 0.35).setScale(1 / OBJ_ART);
      this.structGroup.add(img);
    }
    for (const k of brokenCreek(g)) { const t = g.tileXY(k); this.structGroup.add(this.add.image(t.x * TS + TS / 2, t.y * TS + TS / 2, 'icehole').setDepth(-5).setScale(1.5 / OBJ_ART, 1.2 / OBJ_ART)); }
    this.drawStores();
    this.sortAroundWide();
    this.fadeOverCamp();
    this.interior()?.refresh();
  }

  /**
   * #88: trees standing inside a wide footprint (beside the cabin, half a tile back) go behind it,
   * roof and all; the rest keep their own foot. Re-done whenever the camp changes.
   */
  private sortAroundWide() {
    const g = this.game2;
    for (const img of this.pushedBack) img.setDepth(this.objFoot.get(img) ?? img.depth);
    this.pushedBack.clear();
    const wides: Wide[] = [];
    for (const st of g.s.structures) if (st.built && (FOOT[st.type]?.back ?? 0) >= 10) wides.push({ type: st.type, cx: st.x * TS + TS / 2, front: st.y * TS + TS });
    const cc = g.s.carcass;
    if (cc) wides.push({ type: 'carcass', cx: cc.x * TS + TS / 2, front: cc.y * TS + TS });
    for (const w of wides) {
      const f = FOOT[w.type]!;
      const x0 = Math.floor((w.cx - f.half) / TS), x1 = Math.floor((w.cx + f.half) / TS);
      const y0 = Math.floor((w.front - f.back) / TS), y1 = Math.floor((w.front + 2) / TS);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (!g.inBounds(x, y)) continue;
        for (const img of this.tileObjs.get(g.idx(x, y)) ?? []) {
          const foot = this.objFoot.get(img);
          if (foot === undefined) continue;
          const d = treeDepth(img.x, foot, wides);
          if (d !== foot) { img.setDepth(d); this.pushedBack.add(img); }
        }
      }
    }
  }

  /**
   * #87/#89: one place decides how see-through a tree or shelter is: faded in front of you (most
   * right over you), half see-through over camp, crown softened at the bottom of the screen.
   */
  private restyle(img: Phaser.GameObjects.Image) {
    if (!img.active) return;
    const a = this.faded.has(img) ? this.fadeA.get(img) ?? 0.45 : this.campFaded.has(img) ? 0.55 : 1;
    if (a === 1 && this.soft.has(img)) img.setAlpha(0.42, 0.42, 1, 1); // top corners, then bottom
    else img.setAlpha(a);
  }

  private fadeOverCamp() {
    const g = this.game2;
    const was = [...this.campFaded];
    this.campFaded.clear();
    for (const img of was) this.restyle(img);
    for (const st of g.s.structures) {
      if (!st.built || !(st.type === 'campfire' || SHELTERS.includes(st.type))) continue;
      const sx = st.x * TS + TS / 2, sy = st.y * TS + TS;
      const halfW = st.type === 'cabin' ? 20 : st.type === 'campfire' ? 9 : 15, top = sy - lift(st.type === 'cabin' ? 36 : st.type === 'campfire' ? 14 : 26);
      for (let y = st.y; y <= st.y + OCCLUDE_ROWS; y++) for (let x = st.x - 2; x <= st.x + 2; x++) {
        if (!g.inBounds(x, y)) continue;
        for (const img of this.tileObjs.get(g.idx(x, y)) ?? []) {
          if (img.depth <= sy - 1) continue;
          const l = img.x - img.displayWidth * 0.4, r = img.x + img.displayWidth * 0.4, t = img.y - img.displayHeight * 0.9;
          if (r > sx - halfW && l < sx + halfW && img.y > top && t < sy) { this.campFaded.add(img); this.restyle(img); }
        }
      }
    }
  }

  /** Phones see more of the forest at a smaller zoom. */
  /** #72: what the pickup needs to know of the map: its tiles, and what stands on them. */
  private pickupGround(): Ground {
    const g = this.game2;
    return {
      w: g.world.w, h: g.world.h, tile: (x, y) => g.tileAt(x, y),
      blocked: (x, y) => (g.objIndex.get(g.idx(x, y))?.length ?? 0) > 0 || g.s.structures.some((st) => st.x === x && st.y === y),
    };
  }

  /**
   * #72: the run is over: a ride comes in for you and the medics walk over, then the end card.
   * Any key or a tap on the map skips to the card; it shows by itself after TOTAL seconds at most.
   */
  private startPickup() {
    const g = this.game2, e = g.s.exit;
    if (!e) return;
    const you = { x: g.s.x, y: g.s.y };
    // #99: pulled at a check-in: the ride that came for it takes you, from wherever the visit had got to.
    const v = this.pickup.visiting ? this.pickup.visitRide : null, vt = this.pickup.visitT;
    const plan = v ? { ...v, you, meet: meetAt(you, v.stop), tone: toneFor(e.kind, e.reason) } : planPickup(this.pickupGround(), you, g.season, e.kind, e.reason);
    const t0 = !v ? 0 : vt < HEAR ? 0 : vt < LANDED_AT ? LEAD + (vt - HEAR) : LEAD + ARRIVE + Math.min(WALK, vt - LANDED_AT);
    this.visitDrone?.stop(); this.visitDrone = null;
    for (const w of this.medicWords.splice(0)) this.ui.addLog(w);
    this.pickupPlan = plan;
    this.radio.until = 0;
    let ended = false;
    const skip = () => this.pickup.skip();
    const end = () => {
      if (ended) return;
      ended = true;
      this.input.keyboard?.off('keydown', skip);
      this.input.off('pointerdown', skip);
      sound.stopEngine();
      this.ui.showEnd();
    };
    this.cameras.main.stopFollow();
    this.pickup.start(plan, end, t0);
    if (TOTAL - t0 > 0.5) sound.engine(plan.ride, TOTAL - t0);
    this.input.keyboard?.on('keydown', skip);
    this.input.on('pointerdown', skip);
    // A hidden tab stops drawing frames: the card still comes.
    window.setTimeout(end, (TOTAL - t0 + 1.5) * 1000);
    // You turn to watch it come in.
    const dx = plan.stop.x - g.s.x, dy = plan.stop.y - g.s.y;
    this.facing = Math.abs(dx) > Math.abs(dy) ? 'side' : dy < 0 ? 'up' : 'down';
    this.player.setTexture(survTexture(this, this.facing, 0, bodyKey(bodyLook(g.s.survivor, g.s.frostbite)))).setFlipX(this.facing === 'side' && dx < 0);
  }

  /** #72: ease the camera out and over to take in you and the ride. */
  private framePickup(dt: number) {
    const cam = this.cameras.main, f = framing(this.pickupPlan!), base = this.baseZoom();
    // Always draw back a little, more if the ride's further off.
    const want = Math.max(base * 0.6, Math.min(base * 0.8, cam.width / (f.w * TS), cam.height / (f.h * TS * VIEW_K)));
    const k = Math.min(1, dt * 1.4);
    this.applyZoom(cam.zoomX + (want - cam.zoomX) * k);
    const mid = cam.midPoint;
    cam.centerOn(mid.x + (f.x * TS - mid.x) * k, mid.y + (f.y * TS - mid.y) * k);
    this.sky.fit();
    this.updateView();
  }

  /**
   * #99: the medics' visit on a check-in day. The engine starts about half a minute of play before
   * the sim's check-in minute, so they reach you as it decides; they wait by you until it has. A
   * check-in that came while you slept or worked is already landed when you're free. In a
   * blizzard nobody comes: it's the radio. Also, now and then, a bush plane drones over (#99 decoys).
   */
  private visitWatch(vdt: number) {
    const g = this.game2, s = g.s;
    if (this.pickupPlan || s.exit || this.ui.touring) return;
    if (this.pickup.visiting) {
      let t = this.pickup.visitT;
      // They stay by you until the sim has had its say.
      if (t > MEET_AT && s.checkinAt === this.visitFor && s.minute < s.checkinAt) this.pickup.visitT = t = MEET_AT;
      if (t >= MEET_AT) for (const w of this.medicWords.splice(0)) this.ui.addLog(w);
      // At your shelter: a knock as they reach the door, and you step out to them.
      if (this.inside && t >= MEET_AT - 0.8 && !this.knocked) { this.knocked = true; sound.doorKnock(); }
      if (this.inside && this.knocked && t >= MEET_AT - 0.1 && !this.busy) this.leaveShelter();
      const p = this.pickup.visitRide;
      if (p) { const m = visitSound(p, t, { x: s.x, y: s.y }); this.visitDrone?.set(m.gain, m.pan, m.bright); }
      return;
    }
    if (this.visitDrone) { this.visitDrone.stop(); this.visitDrone = null; }
    const at = s.checkinAt ?? 0;
    if (at && at !== this.visitFor && !medicsGrounded(g) && at - s.minute <= MEET_AT * GAME_MIN_PER_SEC) this.startVisit(at, 0);
    this.decoyWatch();
    void vdt;
  }
  private startVisit(forMinute: number, t0: number) {
    const g = this.game2;
    this.visitFor = forMinute;
    this.knocked = false;
    const cam = this.cameras.main;
    this.pickup.visit(planVisit(this.pickupGround(), { x: g.s.x, y: g.s.y }, g.season, cam.height > cam.width * 1.15), { x: g.s.x, y: g.s.y }, t0);
    this.visitDrone?.stop();
    this.visitDrone = sound.drone(this.pickup.visitRide!.ride, 'visit');
  }
  /** #99: true if the medic's words should wait for the medic (who may not have come yet). */
  private holdMedicWords(e: LogEntry): boolean {
    const g = this.game2;
    if (g.s.exit || this.pickupPlan) return false;
    if (this.pickup.visiting) {
      if (this.pickup.visitT >= MEET_AT) return false;
      this.medicWords.push(e);
      return true;
    }
    // You slept through the engine, or were busy: they've landed and are walking over.
    if (this.visitFor !== e.minute) {
      this.startVisit(e.minute, LANDED_AT);
      this.medicWords.push(e);
      // A hidden tab draws no frames: the words still come.
      window.setTimeout(() => { for (const w of this.medicWords.splice(0)) this.ui.addLog(w); }, (MEET_AT - LANDED_AT + 30) * 1000);
      return true;
    }
    return false;
  }
  private decoyWatch() {
    const g = this.game2, s = g.s;
    if (this.decoy) {
      const t = this.pickup.decoyT;
      if (t === null) { this.decoy.drone?.stop(); this.decoy = null; return; }
      const m = decoySound(this.decoy.d, { x: s.x, y: s.y }, t);
      this.decoy.drone?.set(m.gain, m.pan, m.bright);
      return;
    }
    const d = decoyOn(s.seed, g.day);
    if (!d || this.decoyFor === d.minute || s.minute < d.minute) return;
    this.decoyFor = d.minute;
    // Not if the minute went by while you worked or slept, nor close to a visit.
    if (s.minute > d.minute + 20 || (s.checkinAt && Math.abs(s.checkinAt - d.minute) < 90)) return;
    this.pickup.flyOver(d, { x: s.x, y: s.y });
    this.decoy = { d, drone: sound.drone('plane', 'decoy') };
    window.setTimeout(() => { if (this.decoy?.d === d) { this.decoy.drone?.stop(); this.decoy = null; } }, (DECOY_SECS + 3) * 1000);
  }
  /** #99: the medic is looking you over: stand still, facing them. */
  private medicHold(): boolean {
    if (!this.pickup.visiting || this.inside) return false;
    const t = this.pickup.visitT;
    return t >= MEET_AT - 0.4 && t < BACK_AT;
  }

  private flyIntro() {
    this.introDue = false;
    const g = this.game2;
    this.pickup.fly(introFlight(this.pickupGround(), { x: g.s.x, y: g.s.y }));
    sound.engine('plane', INTRO, true);
  }

  /** #72: is the radio up to your face right now? */
  radioUp() { return this.radio.until > this.time.now; }

  /**
   * #72: up comes the radio for a check-in, once you're free to answer it (within a few seconds of
   * the call), with its light blinking and a fizz of static. Walking off puts it away.
   * `walking` is null while you're busy, paused or done.
   */
  private radioPose(walking: boolean | null) {
    const now = this.time.now;
    if (this.radio.heard && now - this.radio.heard > 8000) this.radio.heard = 0;
    if (walking === null) { if (this.radio.until > now && this.busy) this.radio.until = 0; this.radioFx.hide(); return; }
    if (this.radio.heard && !walking) {
      this.radio.heard = 0;
      this.radio.until = now + RADIO_MS;
      sound.radio();
    }
    if (walking) this.radio.until = 0;
    const p = this.player;
    if (this.inside) { this.radioFx.hide(); return; }
    this.radioFx.update(this.radio.until - now, p.x, p.y, this.facing, p.flipX, p.depth, now);
  }

  /** The camera's usual zoom: closer on a bigger screen. */
  private baseZoom() {
    const cssW = this.scale.width / view.dpr, cssH = this.scale.height / view.dpr;
    return (Math.min(cssW, cssH) < 560 ? 2 : 3) * view.dpr;
  }
  /**
   * #85/#86: the tilted view is the camera's own: the ground is foreshortened by drawing the world
   * VIEW_K as tall as it is wide. Everything that stands up is counter-scaled (view.ts stand/lift).
   */
  applyZoom(z: number) {
    this.cameras.main.setZoom(z, z * VIEW_K);
  }
  /** Real ms you've stood where you are. */
  private stood = 0;
  /** Deep winter: how you've turned about, `still` ms after you stopped (mind-look.ts); the room inside asks too. */
  fidget(still: number) {
    const shut = this.ui.cues?.reducedMotion ? 0 : shutIn(this.game2);
    if (still < 1000) this.restive = shut; // as bad as it was when you stopped, so the turns keep time while it eases
    return shut < RESTLESS_FROM ? null : restless(this.restive, still);
  }
  private restive = 0;
  /** #90: how far the view has eased out for high ground (1 = usual), what it's easing to, and for which tile. */
  private outNow = 1;
  private outWant = 1;
  private outTile = -1;
  private readonly opening = new Opening();
  private lookOut(dt: number) {
    const g = this.game2, s = g.s;
    if (this.pickupPlan || this.inside) return;
    const tx = Math.floor(s.x), ty = Math.floor(s.y), ti = g.inBounds(tx, ty) ? g.idx(tx, ty) : -1;
    if (ti !== this.outTile) {
      this.outTile = ti;
      this.outWant = lookout(g.world.heights, g.world.w, g.world.h, tx, ty, (x, y) => !!this.treeAt(x, y));
    }
    // Deep winter: and for a few seconds when you get out of camp at last, or stand somewhere you've never been.
    const open = this.opening.step(g, this.time.now), want = Math.max(1 - LOOKOUT_MAX - OPEN_ZOOM / 2, this.outWant - (this.ui.cues?.reducedMotion ? 0 : OPEN_ZOOM * open));
    if (Math.abs(want - this.outNow) < 0.002) return;
    // Slow and smooth: the land opens out as you top the rise.
    const k = Math.min(1, dt * 0.9);
    this.outNow += (want - this.outNow) * k;
    if (Math.abs(want - this.outNow) < 0.002) this.outNow = want;
    this.applyZoom(this.baseZoom() * this.outNow);
    this.sky.fit();
    this.updateView();
  }
  private fitZoom() {
    if (this.pickupPlan) return; // the pickup is framing the shot
    this.applyZoom(this.baseZoom() * this.outNow);
    this.sky?.fit();
    if (this.objImages.size) this.updateView(true);
  }

  private lightList(dark: number): Light[] {
    const g = this.game2, out: Light[] = [];
    const t = this.time.now;
    for (const f of this.fires) {
      const st = f.st;
      const x = st.x * TS + TS / 2, y = st.y * TS + TS - lift(6);
      const L = f.look;
      if (f.burning) {
        // A low fire's light wavers: it can't hold its reach.
        const k = 1 + 2.4 * L.flicker;
        const flick = 1 + (Math.sin(t / 90) * 0.035 + Math.sin(t / 37) * 0.02 + Math.random() * 0.025) * k;
        out.push({ x, y, r: L.r * flick, color: [236, 162, 74], a: L.a });
      } else if (L.r > 0) out.push({ x, y, r: L.r * (1 + Math.sin(t / 400) * 0.04), color: [255, 120, 60], a: L.a });
    }
    for (const st of g.s.structures) {
      if (!st.built || !WEATHERED.includes(st.type)) continue;
      const lit = g.fireInside(st);
      if (st.type === 'cabin' && lit) out.push({ x: st.x * TS + TS / 2 + 8, y: st.y * TS + TS - lift(10), r: 40, color: [255, 200, 130], a: 0.55 });
      if (st.type === 'aframe' && lit) out.push({ x: st.x * TS + TS / 2, y: st.y * TS + TS - lift(6), r: 30, color: [255, 186, 110], a: 0.5 }); // out of the open front
      // #56: firelight leaking through the gaps of a worn roof or chinking.
      if (lit && shelterLook(st, 0).gaps) {
        const w = 1 + Math.sin(t / 70 + st.id) * 0.06 + Math.random() * 0.05;
        out.push({ x: st.x * TS + TS / 2 - 3, y: st.y * TS + TS - lift(st.type === 'cabin' ? 22 : 12), r: 22 * w, color: [255, 176, 96], a: 0.4 });
      }
    }
    // #94: firelight up the side of the trunks round a burning fire.
    this.firelit?.lights(out, dark);
    // Your headlamp after dark (#95): a beam on what's ahead of you, a little spill round you.
    if (dark > LAMP_FROM) {
      const f = this.facing, ax = f === 'side' ? (this.player.flipX ? -1 : 1) : 0, ay = f === 'up' ? -1 : f === 'down' ? 1 : 0;
      const px = this.player.x, py = this.player.y - lift(10);
      out.push({ x: px, y: py, r: 32, color: [205, 214, 232], a: 0.5 });
      out.push({ x: px + ax * LAMP_AHEAD, y: py + ay * LAMP_AHEAD, r: 50, color: [205, 214, 232], a: 0.74 });
    }
    return out;
  }

  /** Wind exposure 0..1 where you stand (#47), for the weather's look and sound. */
  exposureHere(): number {
    const g = this.game2;
    return this.expo?.[g.idx(Math.floor(g.s.x), Math.floor(g.s.y))] ?? 0.5;
  }
  /** Dec 18: the wind you feel where you stand (0..1), as "Study this spot" describes it. */
  windNow(): number { return windHere(this.game2.climate.weather, this.exposureHere()); }
  /** Out in the wind (#47): the same exposure the sim uses for a camp there. */
  windswept(x: number, y: number): boolean { return this.expo[this.game2.idx(x, y)] > 0.62; }

  /** Snags near you rock a little in a wind or blizzard (#47). */
  private swaySnags() {
    const g = this.game2, wx = g.climate.weather;
    const k = wx === 'blizzard' ? 1 : wx === 'wind' ? 0.75 : wx === 'snow' || wx === 'rain' ? 0.25 : 0;
    const t = this.time.now / 1000;
    for (const sn of this.snags) {
      if (!sn.img.visible || g.amountOf(sn.o) <= 0) continue; // (a stump stands straight)
      const gust = Math.sin(t * 0.7 + sn.ph) * 0.5 + 0.5;
      sn.img.setRotation(k ? -0.035 * k + Math.sin(t * 1.9 + sn.ph) * 0.03 * k * gust : 0);
    }
  }

  /** #66: loop the work pose; at each hit, the sound and (for wood) a spray of chips. */
  private animateWork() {
    const W = this.work!, w = W.w, g = this.game2;
    const n = Math.floor((this.time.now - W.t0) / w.frameMs);
    const frame = n % POSE_FRAMES;
    this.player.setTexture(poseTexture(this, w.pose, frame, bodyKey(bodyLook(g.s.survivor, g.s.frostbite))));
    this.player.setFlipX(W.left).setRotation(0);
    if (n === W.last) return;
    W.last = n;
    if (!w.hits.includes(frame) || (w.once && n >= POSE_FRAMES)) return;
    if (w.sound) sound.work(w.sound, W.edge);
    if (w.chips) {
      const dir = W.left ? -1 : 1;
      const x = this.player.x + dir * 6, y = this.player.y - lift(4);
      const chips = this.add.particles(x, y, 'spark', {
        lifespan: { min: 250, max: 500 }, speedX: { min: -10 * dir, max: 40 * dir }, speedY: { min: -40, max: -10 }, gravityY: 160,
        scale: { start: 0.35, end: 0.2 }, alpha: { start: 1, end: 0 }, tint: 0xb08a5a, emitting: false,
      }).setDepth(this.player.depth + 1).setScale(1, UP);
      chips.explode(5); // at the emitter (explode's x, y are added to its own position)
      window.setTimeout(() => chips.destroy(), 700);
    }
  }

  /** #66: the felled tree goes over (away from you) and crashes down; the stump is already there. */
  private fallTree(x: number, y: number, key: string, left: boolean) {
    this.firelit.invalidate();
    const bx = x * TS + TS / 2, by = y * TS + TS;
    const steps = [1, 2, 3, 4].map((k) => fallTexture(this, key, k));
    if (steps.some((f) => !f)) return;
    // #86: standing it keeps its height; lying flat it's as long on the ground as it was tall.
    const scaleAt = (k: number) => [1 / OBJ_ART, fallScaleY(FALL_ANGLES[k]!) / OBJ_ART] as const;
    const img = this.add.image(bx, by, steps[0]!.name).setOrigin(steps[0]!.originX, 1).setScale(...scaleAt(0)).setFlipX(left).setDepth(by + 1);
    const t0 = this.time.now, times = [0, 140, 260, 350];
    sound.fall({ x: x + 0.5 + (left ? -1.5 : 1.5), y: y + 0.5 });
    const tick = () => {
      const dt = this.time.now - t0;
      let k = 0;
      while (k < 3 && dt >= times[k + 1]) k++;
      if (img.texture.key !== steps[k]!.name) img.setTexture(steps[k]!.name).setScale(...scaleAt(k));
      if (dt > 350) img.setAlpha(Math.max(0, 1 - (dt - 350) / 900));
      if (dt > 1250 || !img.active) { img.destroy(); return; }
      window.setTimeout(tick, 30);
    };
    tick();
  }

  /** #71: what casts a sun shadow round the camera: standing trees and snags, and shelters. */
  private castersNear(): Phaser.GameObjects.Image[] {
    const g = this.game2, wv = this.cameras.main.worldView, m = 5 * TS;
    const out: Phaser.GameObjects.Image[] = [];
    const x0 = Math.floor((wv.x - m) / TS), x1 = Math.ceil((wv.right + m) / TS);
    const y0 = Math.floor((wv.y - m) / TS), y1 = Math.ceil((wv.bottom + m * 2) / TS);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!g.inBounds(x, y)) continue;
      for (const img of this.tileObjs.get(g.idx(x, y)) ?? []) if (img.active && img.visible && /^(spruce|birch|snag)/.test(img.texture.key)) out.push(img);
    }
    for (const img of this.structImgs) if (img.active) out.push(img);
    return out;
  }

  /** You, as the toboggan on its line sees you. */
  private me(): Me {
    const g = this.game2, side = this.facing === 'side';
    return { x: g.s.x * TS, y: g.s.y * TS + this.playerShadowY, depth: this.player.depth, walking: this.walking, away: !!this.inside || !!g.s.exit, dx: side ? (this.player.flipX ? -1 : 1) : 0, dy: side ? 0 : this.facing === 'up' ? -1 : 1 };
  }

  /** #67: where your breath comes from: your face, by the way you're facing (or turned to your work). */
  private myMouth(): Mouth {
    const p = this.player, d = p.depth;
    const side = (dir: number): Mouth => ({ id: 'you', x: p.x + dir * 4, y: p.y - lift(17), dir, dy: 0, big: 1, depth: d + 1 });
    if (this.work) return side(this.work.left ? -1 : 1);
    if (this.facing === 'side') return side(p.flipX ? -1 : 1);
    if (this.facing === 'up') return { id: 'you', x: p.x, y: p.y - lift(19), dir: 0, dy: -1, big: 1, depth: d - 1 };
    return { id: 'you', x: p.x, y: p.y - lift(16), dir: 0, dy: 1, big: 1, depth: d + 1 };
  }

  /**
   * #67 hoarfrost: on the trees in view, a screen tint that lifts their dark greens and browns to a
   * frosted blue-grey, as thick as the night was cold, gone by midday. Re-applied as the view moves.
   */
  private frostTrees() {
    const g = this.game2;
    const r = Math.round(rimeAt(g.s.seed, g.day, g.hour, g.sky) * 20) / 20;
    const key = `${r}|${this.view.key}`;
    if (key === this.rimeKey) return;
    this.rimeKey = key;
    const tint = rimeTint(r);
    for (const o of g.world.objects) {
      if (!FROSTS.has(o.type) || !this.inView(o)) continue;
      const img = this.objImages.get(o.id);
      if (!img) continue;
      if (r > 0) img.setTint(tint).setTintMode(Phaser.TintModes.SCREEN);
      else if (img.tintMode !== Phaser.TintModes.MULTIPLY) img.clearTint();
    }
  }

  /** A standing tree on this tile (an owl's perch), if one is there. */
  /** #94: tree images whose foot stands in a box (world px). */
  private treesIn(x0: number, y0: number, x1: number, y1: number): Phaser.GameObjects.Image[] {
    const g = this.game2, out: Phaser.GameObjects.Image[] = [];
    for (let y = Math.floor(y0 / TS) - 1; y <= Math.floor(y1 / TS); y++) for (let x = Math.floor(x0 / TS); x <= Math.floor(x1 / TS); x++) {
      if (!g.inBounds(x, y)) continue;
      for (const img of this.tileObjs.get(g.idx(x, y)) ?? []) if (img.active && /^(spruce|birch|snag)/.test(img.texture.key)) out.push(img);
    }
    return out;
  }
  private treeAt(x: number, y: number): Phaser.GameObjects.Image | null {
    const g = this.game2;
    if (!g.inBounds(x, y)) return null;
    return this.tileObjs.get(g.idx(x, y))?.find((img) => img.active && /^(spruce|birch|snag)/.test(img.texture.key)) ?? null;
  }

  // ---------- Inside a shelter (looks only) ----------

  /**
   * #84: how you feel on screen: the colour grade on this camera (and the shelter's), the world
   * swimming when you're weak, and the overlay's pulse and blinks.
   */
  /** #96: the season's, hour's and weather's grade, worked out once a game minute. */
  private mood: Mood = NO_MOOD;
  private moodKey = '';
  private moodNow(): Mood {
    const g = this.game2, w = g.climate.weather, cheer = cheerOf(g.s.survivor.morale), key = `${g.s.minute}|${w}|${cheer}`;
    if (key !== this.moodKey) {
      this.moodKey = key;
      const day = dayOf(g.s.minute), hour = hourOf(g.s.minute);
      this.melt = meltNow(g.s.seed, day, hour, g.sky);
      this.mood = moodOf(day, hour, w, darkness(day, hour), cheer, g.seasonOf(day), { hard: hardSky(g.s.seed, day, hour, g.sky), melt: this.melt });
    }
    return this.mood;
  }
  private conditionLook() {
    const cf = this.ui.cues;
    if (!cf) return;
    const now = performance.now(), c = cf.now;
    cf.tick(now, this.ui.paused());
    cf.gradeHere = !applyGrade(this, this.cameras.main, c, this.inside ? NO_MOOD : this.moodNow());
    const int = this.interior();
    if (int) applyGrade(int, int.cameras.main, c);
    const cam = this.cameras.main;
    const sw = cf.reducedMotion || this.pickupPlan ? { x: 0, y: 0 } : swayAt(now, c.sway);
    // #89: lead the way (world px; a positive offset puts the camera up and left of you).
    const L = this.lead, d = this.walkDir, ease = Math.min(1, (this.game.loop.delta / 1000) * 1.1);
    // Owner, Dec 17: you stand in the middle of the map you can see, not of the screen behind the
    // bottom bar and log; and the map's edges can scroll clear of them.
    const ins = this.mapClear();
    const wx = -d.x * CAM_LEAD.walk, wy = CAM_LEAD.rest - ins - d.y * CAM_LEAD.walk;
    L.x += (wx - L.x) * ease; L.y += (wy - L.y) * ease;
    // Sway: CSS px -> world px (the camera is squashed up and down: #86).
    cam.setFollowOffset(L.x + sw.x * view.dpr / cam.zoomX, L.y + sw.y * view.dpr / cam.zoomY);
    int?.swayBy(sw.x, sw.y);
  }

  /** World px to shift the view down so you sit mid-way in the clear map; keeps the camera's bounds padded to match. */
  private clearKey = '';
  private mapClear(): number {
    const cam = this.cameras.main, g = this.game2;
    const ins = this.ui.touring || this.pickupPlan ? { top: 0, bottom: 0 } : this.ui.mapInsets();
    const k = view.dpr / cam.zoomY;
    const key = `${Math.round(ins.top)},${Math.round(ins.bottom)},${cam.zoomY.toFixed(3)}`;
    if (key !== this.clearKey) {
      this.clearKey = key;
      const top = ins.top * k, bottom = ins.bottom * k;
      cam.setBounds(0, -top, g.world.w * TS, g.world.h * TS + top + bottom);
      this.softKey = ''; // the softened band follows the bottom bar
    }
    return ((ins.bottom - ins.top) / 2) * k;
  }

  private interior(): InteriorScene | null {
    const sc = this.scene.get('Interior') as InteriorScene | null;
    return sc && this.scene.isActive('Interior') ? sc : null;
  }
  /** The shelter you could step into from here, if any. */
  enterable(): Structure | null {
    const st = this.game2.shelterHere();
    return st && hasInterior(st.type) ? st : null;
  }
  /** Tap to act: can you go into this shelter from where you stand? */
  canEnter(id: number): boolean { return !this.inside && this.enterable()?.id === id; }
  enterShelter() {
    const st = this.enterable();
    if (!st || this.inside || this.game2.s.exit) return;
    this.inside = st;
    this.stick = { x: 0, y: 0 };
    this.cancelGoal(); // you've gone in: the walk you were on is over, not waiting for you outside
    if (!this.scene.get('Interior')) this.scene.add('Interior', InteriorScene, false);
    this.scene.launch('Interior', { world: this, shelter: st });
    this.cameras.main.setVisible(false);
    this.ui.refresh();
  }
  leaveShelter() {
    if (!this.inside) return;
    this.inside = null;
    // Even if the room hasn't opened yet: a quick in and out within one frame queues its start, and this goes in behind it.
    this.scene.stop('Interior');
    this.cameras.main.setVisible(true);
    this.ui.refresh();
  }
  toggleInside() { if (this.inside) this.leaveShelter(); else this.enterShelter(); }

  /** Keyboard and stick direction, -1..1 each way. */
  moveInput(): { mx: number; my: number; throttle: number } {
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
    // Keys or a drag take over from a tap's walk; otherwise the tap steers.
    if (mx || my) this.cancelGoal();
    else if (this.goal) {
      const g = this.game2, dir = steer({ x: g.s.x, y: g.s.y }, this.goal.path);
      if (dir) { mx = dir.x; my = dir.y; }
    }
    return { mx, my, throttle };
  }

  // ---------- Loop ----------

  update(_time: number, smoothMs: number) {
    const g = this.game2;
    // Phaser smooths the frame time, but below 5 fps it hands over a stale ~17 ms every frame, so a
    // very slow device would run in slow motion and look fast to the frame-rate check. Use the real
    // time for those long frames.
    const raw = this.game.loop.rawDelta;
    const deltaMs = raw > 200 ? raw : smoothMs;
    const dt = Math.min(deltaMs, 100) / 1000;
    this.checkFrameRate(raw);
    const day = dayOf(g.s.minute), hour = hourOf(g.s.minute);
    const dark = darkness(day, hour);
    if (!this.inside) {
      this.animateFires(dt, dark);
      // #94: trunks round a burning fire catch its light on the side facing it.
      this.firelit.update(dark, dark < FIRELIT_DARK ? [] : this.fires.filter((f) => f.burning).map((f) => ({ x: f.st.x * TS + TS / 2, y: f.st.y * TS + TS, r: f.look.r, a: f.look.a, flicker: f.look.flicker })),
        (x0, y0, x1, y1) => this.treesIn(x0, y0, x1, y1), this.structImgs);
      this.sky.draw(dt, {
        dark, weather: g.climate.weather, lights: this.lightList(dark), snowGround: snowCover(g.season),
        blend: weatherBlend(g.s.seed, day, hour, g.sky), signs: skySigns(g.s.seed, day, hour, g.sky),
        open: this.exposureHere(), leaves: this.leaves(), focus: { x: this.player.x, y: this.player.y },
        aurora: g.s.sighting?.kind === 'aurora' && g.s.minute < g.s.sighting.until,
        golden: Math.round(goldenLight(day, hour) * 20) / 20, phase: phaseOf(g.season),
        moon: moonlight(g.s.seed, day, hour), clouds: cloudShadows(g.climate.weather, g.season),
        lonely: g.s.exit ? 0 : lonelyOf(g.s.survivor.morale),
      });
      // The ground's look can change within a day (#62 morning skim ice): check each game hour.
      const hr = Math.floor(hourOf(g.s.minute));
      if (hr !== this.lookHour) { this.lookHour = hr; this.ground.setLook(this.groundLook()); }
      this.lookOut(Math.min(deltaMs, 500) / 1000);
      this.ground.update(this.cameras.main.worldView);
      this.trail.update(this.cameras.main.worldView, g.s.minute);
      this.snowMarks.update(g, this.cameras.main.worldView);
      this.paths.update(g, this.cameras.main.worldView);
      // Looks-only layers keep real time even on a slow device (dt above is capped for the walk).
      const real = Math.min(deltaMs, 500) / 1000;
      this.critters.update(real, this.walking);
      this.robbers.update(real);
      this.far.update(real, this.me());
      this.songbirds.update(real, dark);
      this.plumes.update(real, dark);
      this.bear.update(real, this.busy);
      // #71: shadows turn and stretch with the sun (off in fast graphics, to spare slow phones).
      const fast = view.canBeSharp && view.dpr === 1;
      this.shadows.update(real, fast ? null : shadowCast(day, hour, g.climate.weather), shadowTint(snowCover(g.season)), this.view.key);
      // #67: breath in the cold, and hoarfrost on the trees after a bitter clear night.
      this.breath.update(real, g.air, this.work ? 'work' : this.walking ? 'walk' : 'rest', [...(g.s.exit ? [] : [this.myMouth()]), ...this.critters.mouths(), ...this.far.mouths()], breathDrift(this.windNow()));
      this.frostTrees();
      this.swaySnags();
      this.cues.update(real, g.s.exit ? null : { x: g.s.x * TS, y: g.s.y * TS + this.playerShadowY, still: !this.walking });
      this.water.update(real);
    } else { this.far.update(Math.min(deltaMs, 500) / 1000, this.me()); this.songbirds.watch(); this.plumes.hide(); this.bear.update(Math.min(deltaMs, 500) / 1000, true); }
    if (this.inside && (!this.enterable() || this.enterable()!.id !== this.inside.id)) this.leaveShelter();
    if (this.busy && this.work && !this.inside) this.animateWork();
    // #72: the pickup, the day-1 floatplane, and the radio at a check-in.
    const realDt = Math.min(deltaMs, 500) / 1000;
    if (this.introDue && !this.ui.paused() && !this.inside && !g.s.exit) this.flyIntro();
    const vdt = this.ui.paused() ? 0 : dt;
    if (this.pickup.update(realDt, vdt, { x: g.s.x, y: g.s.y }) && this.pickupPlan) this.framePickup(realDt);
    this.visitWatch(vdt);
    this.radioPose(g.s.exit || this.busy || this.ui.paused() ? null : this.walking);
    this.conditionLook();
    this.boughsDrip(this.time.now);
    this.dripsFall(this.time.now);
    // At work you've trodden yourself a place in the snow.
    if (this.far.sunk && (g.s.exit || this.busy)) this.player.y = this.footY + lift(this.far.wade(dt, 0, this.player, { x: this.player.x, y: this.footY }, false));
    if (g.s.exit || this.busy || this.ui.paused()) { this.walking = false; this.walkDir.x = 0; this.walkDir.y = 0;
      // Not left with a foot in the air behind a menu, if you were just turning about.
      if (this.stood && !this.work) this.player.setTexture(survTexture(this, this.facing, 0, bodyKey(bodyLook(g.s.survivor, g.s.frostbite))));
      this.stood = 0;
      this.syncGhost(); return;
    }

    const v = g.s.survivor, motion = bodyMotion(v, g.s.frostbite);
    // Movement (not while you're inside: then the stick walks you round the shelter instead).
    const hold = this.medicHold();
    const { mx, my, throttle } = this.inside || hold ? { mx: 0, my: 0, throttle: 0 } : this.moveInput();
    if (hold && this.pickup.visitRide) {
      // Face the medics (they stop between you and their ride).
      const r = this.pickup.visitRide, dx = r.stop.x - g.s.x, dy = r.stop.y - g.s.y;
      this.facing = Math.abs(dx) > Math.abs(dy) ? 'side' : dy < 0 ? 'up' : 'down';
      this.player.setFlipX(this.facing === 'side' && dx < 0);
    }
    // While the clock is frozen before a challenge starts you stay at your drop point (issue #17).
    const frozen = g.atLimit() && !g.s.exit && !this.ui.touring; // #124: a camp tour walks round a held clock
    const moving = !frozen && (mx !== 0 || my !== 0);
    if (moving) {
      this.lastTile = walkFrame(g, mx, my, throttle, dt, this.lastTile);
      this.facing = Math.abs(mx) > Math.abs(my) * 1.1 ? 'side' : my < 0 ? 'up' : 'down';
      if (Math.abs(mx) > 0.2) this.player.setFlipX(mx < 0);
      // #53: a spent or frostbitten survivor takes shorter, slower strides; a sprain limps.
      const f0 = Math.floor(this.walkT) % WALK_FRAMES;
      this.walkT += dt * 7.5 * Math.max(0.5, throttle) * motion.cadence * (motion.limp ? limpRate(f0) : 1);
    } else this.walkT = 0;
    this.walking = moving;
    // Deep winter: after days shut in at camp you can't stand still; you turn about, a step or two on the spot.
    this.stood = moving || this.goal || this.inside || hold || this.radioUp() ? 0 : this.stood + dt * 1000;
    const fidget = dark > LAMP_FROM ? null : this.fidget(this.stood); // (by headlamp you keep the beam on what's in front of you)
    if (fidget) { this.facing = fidget.facing; this.player.setFlipX(fidget.flip); }
    // #89: the camera leads the way you walk (keys or stick), back to resting a little up the map.
    const ml = Math.hypot(mx, my);
    this.walkDir.x = moving && ml ? mx / ml : 0; this.walkDir.y = moving && ml ? my / ml : 0;
    const frame = moving ? Math.floor(this.walkT) % WALK_FRAMES : fidget?.frame ?? 0;
    // #50: a footstep as each foot lands (frames 1 and 3), on whatever the ground is. Counted by
    // stride rather than by the frame shown, so a slow device that skips frames still hears them.
    // #74: with a sprain, the bad foot (frame 1) lands soft.
    const stride = Math.floor((this.walkT + 1) / 2);
    if (moving && stride !== this.lastStride) {
      sound.walk(g, motion.limp && stride % 2 === 1, this.far.drags);
    }
    this.lastStride = stride;
    this.player.setTexture(survTexture(this, this.facing, frame, bodyKey(bodyLook(v, g.s.frostbite))));
    if (this.facing !== 'side') this.player.setFlipX(false);
    if (!moving && this.radioUp()) this.player.setTexture(radioTexture(this, this.facing, bodyKey(bodyLook(v, g.s.frostbite))));
    // #53: standing still, the cold shakes you and exhaustion sways you.
    const now = this.time.now;
    // (A sway is a slow side-to-side shift: rotating the sprite clips it in Phaser 4.)
    const shake = moving ? 0 : (motion.shiver ? (Math.floor(now / 45) % 2 ? 1 : -1) * motion.shiver : 0) + Math.sin(now / 700) * motion.sway
      + (this.ui.cues?.reducedMotion || this.inside ? 0 : buffet(this.windNow(), now)); // Dec 18: gusts tug at you in the open
    if (v.wetness > 40) this.drip(now);
    this.thirstTick(now);
    const footX = g.s.x * TS + shake;
    this.footY = g.s.y * TS + this.playerShadowY;
    this.player.setDepth(g.s.y * TS + 6);
    const sunk = this.far.wade(dt, this.inside ? 0 : wadeDepth(g), this.player, { x: footX, y: this.footY }, moving);
    this.player.setPosition(footX, this.footY + this.thirstDy(moving) + lift(sunk));
    if (this.goal) this.followGoal(dt);
    if (moving) this.footprint();
    this.updateView();
    this.thinIceFade();
    this.fadeOccluders();
    this.softenBottom();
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

  /**
   * A phone that can't hold a smooth frame rate at full sharpness drops to 1x pixels (once, and
   * remembered). Measured over 4 s, after the ground around you has finished painting.
   */
  /** Measures the real frame rate (raw, unsmoothed ms) once the ground is painted. */
  private checkFrameRate(deltaMs: number) {
    const p = this.perf;
    if (p.done || !view.canGoLower || document.hidden) return;
    if (deltaMs > 1000) { p.t = 0; p.frames = 0; return; } // a stall or a background tab, not a slow phone
    if (p.wait > 0) { if (this.ground.stats().pending === 0) p.wait -= deltaMs / 1000; return; }
    p.t += deltaMs / 1000; p.frames++;
    if (p.t < 4) return;
    const fps = p.frames / p.t;
    p.done = true;
    if (fps < 40) this.ui.lowerResolution();
  }

  private animateFires(dt: number, dark: number) {
    this.flameAcc += dt;
    const step = this.flameAcc > 0.11;
    if (step) this.flameAcc = 0;
    const t = this.time.now;
    for (const f of this.fires) {
      if (f.burning && step) f.img.setTexture(`fire${f.tier}_${(Math.random() * FLAME_FRAMES) | 0}`);
      if (f.glow) {
        const wobble = 1 + f.look.flicker * 2;
        const flick = 0.85 + (Math.sin(t / 120) * 0.08 + Math.random() * 0.07) * wobble;
        f.glow.setAlpha((f.burning ? 0.14 + dark * 0.7 : 0.12 + dark * 0.4) * flick * f.look.glowA);
      }
      // A log going on throws up a shower of sparks.
      const last = this.lastFuel.get(f.st.id);
      if (last !== undefined && f.st.fuel > last + 20) f.sparks?.explode(14);
      this.lastFuel.set(f.st.id, f.st.fuel);
    }
  }

  /**
   * Trees and shelters standing in front of you go see-through, so you never lose yourself (#87):
   * feathered, most see-through right over you and less toward their edges. If one still covers
   * your middle, your outline shows through it. Trees in front of thin ice by you fade too.
   * No allocations per frame: the want map and sets are reused.
   */
  private fadeOccluders() {
    const g = this.game2, s = g.s, p = this.player;
    const want = this.fadeWant;
    want.clear();
    this.covered = 0;
    const tx = Math.floor(s.x), ty = Math.floor(s.y);
    const mid = p.y - p.displayHeight * 0.5;
    for (let y = ty; y <= ty + OCCLUDE_ROWS; y++) for (let x = tx - 2; x <= tx + 2; x++) {
      if (!g.inBounds(x, y)) continue;
      const list = this.tileObjs.get(g.idx(x, y));
      if (list) for (const img of list) this.occludes(img, p.x, p.y, p.depth, mid);
    }
    for (const img of this.structImgs) this.occludes(img, p.x, p.y, p.depth, mid);
    // #92: the cutaway is for you: a tree that also hides an animal more than two tiles off stays solid.
    const far = want.size ? [...this.critters.grounded(), ...this.far.grounded()].filter((a) => Math.hypot(a.x - p.x, a.y - p.y) > 2 * TS) : [];
    for (const a of far) for (const img of [...want.keys()]) if (img.y > a.y && Math.abs(img.x - a.x) < img.displayWidth * 0.42 && a.y > img.y - img.displayHeight * 0.92) want.delete(img);
    for (const img of this.iceFade) if (img.visible) want.set(img, Math.min(want.get(img) ?? 1, 0.45));
    for (const img of this.faded) if (!want.has(img)) { this.faded.delete(img); this.fadeA.delete(img); this.restyle(img); }
    for (const [img, a] of want) {
      if (this.faded.has(img) && Math.abs((this.fadeA.get(img) ?? 0) - a) < 0.02) continue;
      this.faded.add(img); this.fadeA.set(img, a); this.restyle(img);
    }
    // One see-through tree still shows you; behind two or more, you show through them, faintly.
    const gh = this.ghost;
    if (this.covered >= 2 && !this.inside) {
      if (gh.texture.key !== p.texture.key) gh.setTexture(p.texture.key);
      gh.setVisible(true).setPosition(p.x, p.y).setFlipX(p.flipX).setScale(p.scaleX, p.scaleY).setAngle(p.angle);
    cropFeet(gh, this.far.sunk);
    } else if (gh.visible) gh.setVisible(false);
  }
  /**
   * #102: while you work, wait or ride out (no walking, so fadeOccluders doesn't run), your outline
   * behind the trees follows your pose every frame; it goes once the run is over or you're inside.
   */
  private syncGhost() {
    const gh = this.ghost, p = this.player;
    if (!gh.visible) return;
    if (this.game2.s.exit || this.inside) { gh.setVisible(false); return; }
    if (gh.texture.key !== p.texture.key) gh.setTexture(p.texture.key);
    gh.setPosition(p.x, p.y).setFlipX(p.flipX).setScale(p.scaleX, p.scaleY).setAngle(p.angle);
    cropFeet(gh, this.far.sunk);
  }
  /** #87: if `img` stands in front of a figure at (x, y), how see-through it should be (into fadeWant). */
  private occludes(img: Phaser.GameObjects.Image, x: number, y: number, depth: number, mid: number) {
    if (!img.visible || img.depth <= depth) return;
    const hw = img.displayWidth * 0.42, top = img.y - img.displayHeight * 0.92, dx = Math.abs(img.x - x);
    if (!(dx < hw && y - 14 < img.y && y > top)) return;
    const k = dx / hw;
    const a = 0.28 + 0.5 * k * k;
    const was = this.fadeWant.get(img);
    if (was === undefined || a < was) this.fadeWant.set(img, a);
    if (k < 0.55 && mid > top && img.y > y) this.covered++;
  }

  /**
   * #87: thin ice is never hidden: trees standing in front of a stretch of shore within two tiles
   * of you while the ice is thin. Worked out when you move to another tile or the day turns.
   */
  private thinIceFade() {
    const g = this.game2, s = g.s;
    const tx = Math.floor(s.x), ty = Math.floor(s.y);
    const thin = iceState(g.season) === 'thin';
    const key = thin ? `${tx},${ty},${g.day}` : '';
    if (key === this.iceKey) return;
    this.iceKey = key;
    this.iceFade.length = 0;
    if (!thin) return;
    const wet = (x: number, y: number) => g.inBounds(x, y) && (g.tileAt(x, y) === Tile.Water || g.tileAt(x, y) === Tile.Deep);
    for (let y = ty - 2; y <= ty + 2; y++) for (let x = tx - 2; x <= tx + 2; x++) {
      if (!wet(x, y) || (wet(x - 1, y) && wet(x + 1, y) && wet(x, y - 1) && wet(x, y + 1))) continue;
      const px = (x + 0.5) * TS, py = (y + 0.5) * TS;
      for (let oy = y; oy <= y + OCCLUDE_ROWS; oy++) for (let ox = x - 2; ox <= x + 2; ox++) {
        if (!g.inBounds(ox, oy)) continue;
        for (const img of this.tileObjs.get(g.idx(ox, oy)) ?? []) {
          const hw = img.displayWidth * 0.42, top = img.y - img.displayHeight * 0.92;
          if (img.y > py && Math.abs(img.x - px) < hw && py > top && !this.iceFade.includes(img)) this.iceFade.push(img);
        }
      }
    }
  }

  /**
   * #89: near trees standing in the bottom of the screen (under the log and the buttons) reach up
   * into the view taller now: their crowns are softened, fading toward the top. Re-done as the
   * camera moves a tile.
   */
  private softenBottom() {
    const g = this.game2, wv = this.cameras.main.worldView;
    const ins = this.ui.touring ? null : this.ui.mapInsets();
    const band = wv.bottom - wv.height * Math.max(SOFT_BAND, ins ? Math.min(0.32, (ins.bottom + 8) / Math.max(1, window.innerHeight)) : 0);
    const key = this.pickupPlan || this.inside ? '' : `${Math.floor(wv.x / TS)},${Math.floor(band / TS)},${Math.floor(wv.width / TS)}`;
    if (key === this.softKey) return;
    this.softKey = key;
    const was = [...this.soft];
    this.soft.clear();
    if (key) {
      const x0 = Math.floor(wv.x / TS) - 1, x1 = Math.ceil(wv.right / TS) + 1;
      const y0 = Math.floor(band / TS), y1 = Math.ceil(wv.bottom / TS) + OCCLUDE_ROWS;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (!g.inBounds(x, y)) continue;
        for (const img of this.tileObjs.get(g.idx(x, y)) ?? []) if (img.y > band && img.y - img.displayHeight * 0.5 < wv.bottom) this.soft.add(img);
      }
    }
    for (const img of was) if (!this.soft.has(img)) this.restyle(img);
    for (const img of this.soft) this.restyle(img);
  }

  /** The drops on their way down. Every frame, so none is left hanging when you start work, open a menu or dry off. */
  private dripsFall(now: number) {
    for (const d of this.drips) {
      if (!d.img.visible) continue;
      const k = (now - d.t) / d.ms;
      if (k >= 1) d.img.setVisible(false); else d.img.setPosition(d.img.x, d.img.getData('y0') + d.fall * k).setAlpha(0.8 * (1 - k));
    }
  }
  /** Lets one drop go from (x, y0) in world pixels, down `fall` of them in `ms`, unless `most` are on their way already. */
  private dropAt(x: number, y0: number, fall: number, ms: number, depth: number, now: number, most: number) {
    let d = this.drips.find((q) => !q.img.visible);
    if (!d) { if (this.drips.length >= most) return; d = { img: stand(this.add.image(0, 0, 'drip'), 1 / OBJ_ART), t: 0, ms, fall }; this.drips.push(d); }
    d.img.setPosition(x, y0).setData('y0', y0).setDepth(depth).setAlpha(0.8).setVisible(true);
    d.t = now; d.ms = ms; d.fall = fall;
  }
  /** Deep winter's thaw: the snow on the boughs round you runs off them in drops. */
  private boughsDrip(now: number) {
    if (now < this.nextBough || this.inside) return;
    const melt = this.melt;
    this.nextBough = now + (melt > 0.05 ? (90 + Math.random() * 160) / melt : 2000);
    if (melt <= 0.05) return;
    const p = this.player, near = this.treesIn(p.x - 7 * TS, p.y - 6 * TS, p.x + 7 * TS, p.y + 8 * TS).filter((q) => q.texture.key.startsWith('spruce'));
    const t = near[Math.floor(Math.random() * near.length)]; if (!t) return;
    // Wide and low, or narrow and high: a drop leaves the edge of the tree, not the air beside it.
    const up = 0.12 + 0.5 * Math.random(), side = (Math.random() * 2 - 1) * (0.72 - up) * 0.6, fall = up * t.displayHeight;
    this.dropAt(t.x + side * t.displayWidth, t.y - fall, fall, 260 + 90 * Math.sqrt(fall), t.depth + 0.5, now, 24);
  }
  /** #53: a soaked parka drips. */
  private drip(now: number) {
    if (now < this.nextDrip) return;
    this.nextDrip = now + 500 + Math.random() * 1100;
    this.dropAt(this.player.x + (Math.random() * 3 - 1.5), this.player.y - lift(1.6), lift(3), 450, this.player.depth + 1, now, 24);
  }

  /**
   * Boot prints behind you (#60): in snow, or shallow ones in sand and bog. They last in game
   * time until the weather fills them (trail.ts), so you can follow your own trail home.
   */
  private footprint() {
    const g = this.game2;
    const x = this.player.x, y = this.footY - 1;
    const lp = this.lastPrint;
    const d = Math.hypot(x - lp.x, y - lp.y);
    if (d < 5) return;
    const ang = Math.atan2(y - lp.y, x - lp.x);
    lp.x = x; lp.y = y; lp.left = !lp.left;
    if (d > 20) return; // a jump (new run, teleport): no print
    const tx = Math.floor(g.s.x), ty = Math.floor(g.s.y);
    const wetGround = g.inBounds(tx, ty) && g.tileAt(tx, ty) !== Tile.Rock ? dampOf((a, b) => g.tileAt(a, b), tx, ty) : 0;
    const kind = printKind(snowCover(g.season), g.tileAt(tx, ty), Tile.Sand, Tile.Bog, wetGround);
    if (!kind) return;
    const side = lp.left ? -1.3 : 1.3;
    const px = x + Math.cos(ang + Math.PI / 2) * side, py = y + Math.sin(ang + Math.PI / 2) * side;
    this.trail.add({ x: px, y: py, ang: ang + Math.PI / 2, minute: g.s.minute, soft: kind === 'soft', ...(kind === 'snow' && g.crust() ? { crust: true } : {}), ...(kind === 'snow' && shod(g) ? { shoe: true } : {}) });
  }

  /** A ring round your shelter when you're near it: warm and filled when you're in it, faint when not. */
  drawShelterRing() {
    const g = this.game2, s = g.s;
    const inside = g.shelterHere();
    let st = inside;
    if (!st) {
      let bd = 6;
      for (const o of s.structures) {
        if (!o.built || !SHELTERS.includes(o.type)) continue;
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
      this.ring.fillStyle(0xffc070, 0.1).fillCircle(cx, cy, r);
      this.ring.lineStyle(1.5, 0xffc070, 0.85).strokeCircle(cx, cy, r);
    } else {
      this.ring.lineStyle(1.5, 0xffffff, 0.35).strokeCircle(cx, cy, r);
    }
  }

  // ---------- Tap a thing to act on it ----------

  /** Screen (client) pixels to world pixels, through the tilted camera. */
  private worldAt(cx: number, cy: number): Pt {
    const cv = this.game.canvas, r = cv.getBoundingClientRect();
    const p = this.cameras.main.getWorldPoint((cx - r.left) * (cv.width / r.width), (cy - r.top) * (cv.height / r.height));
    return { x: p.x, y: p.y };
  }

  /**
   * #109: what you can see from here right now, worked out once per tile, game hour, weather and fire count;
   * #118: by day, also what's drawn plainly near you and ground you've explored (tapSees).
   */
  private sightKey = '';
  private sightFn: (tx: number, ty: number) => boolean = () => false;
  private canSee(tx: number, ty: number): boolean {
    const g = this.game2, c = g.sightCond();
    const key = `${g.tx},${g.ty},${Math.floor(g.s.minute / 60)},${c.weather},${c.fires.map((f) => f.x + ':' + f.y).join(';')},${c.dark < 0.5}`; // explored only grows on a new tile or hour
    if (key !== this.sightKey) { this.sightKey = key; this.sightFn = tapSees(g, sightNow(g)); }
    return this.sightFn(tx, ty);
  }

  /** What's under a tap: you, a world object, a structure, or just the ground there. */
  private thingAt(cx: number, cy: number): { kind: 'me' | TapKind | 'spot'; id: number; at: Pt } {
    const g = this.game2, w = this.worldAt(cx, cy), cam = this.cameras.main;
    // A fingertip (22 CSS px) in world units, across and down: the view is squashed top to bottom (#110).
    const css = this.game.canvas.width / this.game.canvas.getBoundingClientRect().width;
    const finger = { x: (22 * css) / cam.zoomX, y: (22 * css) / cam.zoomY };
    type C = { kind: 'me' | 'obj' | 'st' | 'place'; id: number; at: Pt };
    const cands: Cand<C>[] = [];
    const box = (img: Phaser.GameObjects.Image, item: C, tree = false) => {
      if (!img.active || !img.visible) return;
      const b = img.getBounds();
      // A tree faded out of your way (#87) is see-through: what's behind it comes first (#120).
      cands.push({ item, x0: b.x, y0: b.y, x1: b.right, y1: b.bottom, depth: img.depth, tree, faded: img.alpha < 0.6, opaque: (p) => this.solidAt(img, p) });
    };
    // You, first of all (even half hidden behind a tree, your outline shows).
    const pb = this.player.getBounds();
    if (w.x >= pb.x && w.x <= pb.right && w.y >= pb.y && w.y <= pb.bottom) return { kind: 'me', id: 0, at: { x: g.s.x, y: g.s.y } };
    const tx = Math.floor(w.x / TS), ty = Math.floor(w.y / TS);
    // Tall things stand up from their foot, so look down the map from the tap as well as round it.
    for (let y = ty - 1; y <= ty + 6; y++) for (let x = tx - 3; x <= tx + 3; x++) {
      if (!g.inBounds(x, y) || !this.canSee(x, y)) continue; // #109: only what you can see from here
      for (const o of g.objIndex.get(g.idx(x, y)) ?? []) {
        if (g.amountOf(o) <= 0) continue;
        const img = this.objImages.get(o.id);
        if (img) box(img, { kind: 'obj', id: o.id, at: { x: o.x + 0.5, y: o.y + 0.5 } }, o.type === 'spruce' || o.type === 'birch' || o.type === 'snag');
      }
    }
    // Your own camp you always know.
    for (const st of g.s.structures) {
      if (Math.abs(st.x - tx) > 4 || st.y < ty - 2 || st.y > ty + 6) continue;
      const img = this.structById.get(st.id);
      if (img) box(img, { kind: 'st', id: st.id, at: { x: st.x + 0.5, y: st.y + 0.5 } });
    }
    // The beaver lodge and the wolf kill, once you can see them.
    for (const p of this.placeImgs) if (this.canSee(Math.floor(p.at.x), Math.floor(p.at.y))) box(p.img, { kind: 'place', id: p.id, at: p.at });
    const hit = pickSprite(cands, w, finger);
    return hit ?? this.mossAt(w, finger) ?? { kind: 'spot', id: 0, at: { x: w.x / TS, y: w.y / TS } };
  }

  /** #115: a clump of moss on the ground under the finger (while the snow still lets it show). */
  private mossAt(w: Pt, finger: { x: number; y: number }): { kind: 'moss'; id: number; at: Pt } | null {
    const g = this.game2, wd = g.world;
    if (mossShowing(groundLookFor(g.season).snow) < 0.3) return null;
    const px = w.x / TS, py = w.y / TS, fx = finger.x / TS, fy = finger.y / TS;
    const at = (x: number, y: number) => wd.tiles[Math.max(0, Math.min(wd.h - 1, y)) * wd.w + Math.max(0, Math.min(wd.w - 1, x))];
    let best: { d: number; x: number; y: number; c: Clump } | null = null;
    for (let y = Math.floor(py) - 1; y <= Math.floor(py) + 1; y++) for (let x = Math.floor(px) - 1; x <= Math.floor(px) + 1; x++) {
      if (!g.inBounds(x, y) || !this.canSee(x, y)) continue;
      const c = mossClump(wd.tiles, wd.w, wd.h, wd.seed, x, y, dampOf(at, x, y));
      if (!c) continue;
      // A fingertip's grace round the clump, across and down.
      const d = Math.hypot((px - c.x) / (c.r + fx / 2), (py - c.y) / (c.r * 0.8 + fy / 2));
      if (d <= 1 && (!best || d < best.d)) best = { d, x, y, c };
    }
    return best ? { kind: 'moss', id: g.idx(best.x, best.y), at: { x: best.c.x, y: best.c.y } } : null;
  }

  /** Is the sprite's picture really there at this world point (not a gap in a crown)? (#110) */
  private solidAt(img: Phaser.GameObjects.Image, p: Pt): boolean | undefined {
    const l = img.getLocalPoint(p.x, p.y); // texture pixels: getLocalPoint already adds the origin
    if (l.x < 0 || l.y < 0 || l.x >= img.frame.width || l.y >= img.frame.height) return false;
    const a = this.textures.getPixelAlpha(Math.floor(l.x), Math.floor(l.y), img.texture.key, img.frame.name);
    return a === null || a === undefined ? undefined : a > 40;
  }

  /** PC: a hand cursor over things you can click. */
  hoverAt(cx: number, cy: number): boolean {
    if (this.inside || this.busy || this.game2.s.exit) return false;
    return this.thingAt(cx, cy).kind !== 'spot';
  }

  /**
   * A tap (or click) on the world: on a thing, walk over to it (round open water) and show what you
   * can do with it; on yourself, everything you can do here; on ground you know, walk there.
   */
  tapAt(cx: number, cy: number) {
    if (!this.mayHead()) return;
    const t = this.thingAt(cx, cy);
    this.cancelGoal();
    if (t.kind === 'me') { this.ui.openFor(null); return; }
    this.head({ kind: t.kind, id: t.id, at: t.at }, true);
  }

  /** May a tap (or the round of your traps) set you walking just now? */
  private mayHead(): boolean {
    const g = this.game2;
    return !(this.inside || this.busy || g.s.exit || this.ui.paused() || (g.atLimit() && !this.ui.touring) || this.medicHold());
  }

  /**
   * The round of your traps (owner, Dec 25): walk to a thing you know of, as a tap on it would, and tell
   * `then` how the walk ended instead of opening its menu. (`then` hears nothing unless you're off.)
   */
  goTo(kind: TapKind, id: number, at: Pt, then: (how: WalkEnd) => void): SetOff {
    if (!this.mayHead()) return 'not now';
    this.cancelGoal();
    return this.head({ kind, id, at }, false, then) ? 'off' : 'no way';
  }

  /** Sets off for a thing or a spot (leadTo). True once you're on your way, or there already. `say`: tell the player why not. */
  private head(t: { kind: TapKind | 'spot'; id: number; at: Pt }, say: boolean, then?: (how: WalkEnd) => void): boolean {
    const g = this.game2, to = leadTo(g, t, (x, y) => this.canSee(x, y));
    const word = typeof to === 'string' ? to : to?.word;
    if (say && word) this.ui.addLog({ minute: g.s.minute, text: word });
    if (!to || typeof to === 'string') return false;
    if (to.there) { if (then) then('there'); else this.openAt(to.kind, to.id); return true; }
    this.goal = { kind: to.kind, id: to.id, path: to.path, mark: to.mark, last: { x: g.s.x, y: g.s.y }, still: 0, then };
    this.drawTapMark();
    return true;
  }
  private openAt(kind: TapKind | 'spot', id: number) { if (kind !== 'spot') this.ui.openFor({ kind, id }); }

  /**
   * #116: thirst shows on you, not just in words. Now and then a dry swallow (the head dips), and
   * when it's bad a rasping cough first (two sharp jerks); standing parched, a slow bob up and down
   * (hunger sways you side to side, the cold shakes you fast). The sound is timed here, in one place,
   * so the swallow and the sound land together, outside or in a shelter (#119: the room's figure
   * reads thirstDy()).
   */
  private thirstNext = 0;
  private thirstAt = -1e9;
  private thirstRasp = false;
  private thirstTick(now: number) {
    const cf = this.ui.cues;
    if (!cf) return;
    const mix = conditionMix(cf.now);
    if (!mix.dry) { this.thirstNext = Math.max(this.thirstNext, now + 15000); return; }
    if (now > this.thirstNext && !this.busy) {
      this.thirstNext = now + (mix.dry[0] + Math.random() * (mix.dry[1] - mix.dry[0])) * 1000;
      this.thirstAt = now; this.thirstRasp = mix.rasp;
      sound.thirst(mix.rasp);
    }
  }
  /** The figure's offset down the screen for thirst right now (px; 0 with reduced motion). */
  thirstDy(moving: boolean): number {
    const cf = this.ui.cues;
    if (!cf || cf.reducedMotion) return 0;
    const mix = conditionMix(cf.now);
    if (!mix.dry) return 0;
    const now = this.time.now;
    return thirstDip(now - this.thirstAt, this.thirstRasp, !moving && mix.rasp, now);
  }

  /** Close enough to work on it, and the nearest of its kind, so the replay acts on the same one (#108). */
  private reached(kind: TapKind | 'spot', id: number): boolean { return inReach(this.game2, kind, id); }

  private followGoal(dt: number) {
    const g = this.game2, goal = this.goal!, { kind, id, then } = goal;
    // (The water you tapped is reached at the bank the walk ends on, not at the first water you pass.)
    if (kind !== 'spot' && kind !== 'water' && this.reached(kind, id)) {
      goal.then = undefined;
      this.cancelGoal();
      if (then) then('there'); else this.openAt(kind, id);
      return;
    }
    const moved = Math.hypot(g.s.x - goal.last.x, g.s.y - goal.last.y);
    goal.last = { x: g.s.x, y: g.s.y };
    goal.still = moved < 0.002 && !this.medicHold() ? goal.still + dt : 0; // the medics stop you to talk: wait
    // At the end of the path a spot is reached; a thing that still isn't in reach is gone or blocked. Or you're
    // stuck (on something the path didn't know about): give up rather than push into it forever.
    const over = !goal.path.length;
    if (!over && goal.still <= 0.8) return;
    this.cancelGoal('blocked');
    if (kind === 'water' && this.reached('water', 0)) this.openAt('water', 0); // the water is in reach all the same
    else if (over && kind !== 'spot' && !then) this.ui.openFor(null);
  }

  /** `how`: for whoever asked for the walk (goTo). You took the stick back, or the way was blocked. */
  cancelGoal(how: WalkEnd = 'dropped') {
    if (!this.goal) return;
    const then = this.goal.then;
    this.goal = null;
    this.tapMark.clear();
    then?.(how);
  }

  /** A soft ring on the ground at what you tapped, while you walk there. */
  private drawTapMark() {
    const m = this.goal!.mark;
    this.tapMark.clear();
    this.tapMark.lineStyle(2, 0xffffff, 0.75).strokeEllipse(m.x * TS, (m.y + 0.35) * TS, TS * 1.1, TS * 0.7);
    this.tapMark.fillStyle(0xffffff, 0.12).fillEllipse(m.x * TS, (m.y + 0.35) * TS, TS * 1.1, TS * 0.7);
  }

  isBusy() { return this.busy; }

  /** Plays the action's progress bar, then lets the time pass and applies it. */
  runAction(a: Action, after?: () => void) {
    if (this.busy || a.disabled || this.game2.s.exit) return;
    this.busy = true;
    const real = a.id === 'sleep' ? 2600 : Math.min(3200, Math.max(500, a.minutes * 22));
    this.ui.showProgress(a.label, a.minutes, real);
    const cam = () => this.interior()?.cameras.main ?? this.cameras.main;
    if (a.id === 'sleep') cam().fadeOut(900, 0, 0, 0);
    // #66/#78: the survivor works at it, and you hear it.
    const w = workFor(a.id, a.tool);
    const g = this.game2;
    const tree = w?.fall && a.target ? this.treeAt(a.target.x, a.target.y) : null;
    // #69: a batch going on the rack shows on it while it smokes.
    if (a.id === 'smoke') {
      const n = (k: string) => g.count(k);
      this.smoking = { fish: n('fish_raw') + n('fish_cooked'), meat: n('meat_raw') + n('meat_cooked') };
      this.drawStructures();
    }
    this.work = w ? { w, t0: this.time.now, last: -1, left: a.target ? a.target.x + 0.5 < g.s.x : this.player.flipX, edge: g.s.gear.edge, tool: a.tool } : null;
    window.setTimeout(() => {
      const was = this.campLook();
      const fallKey = tree?.texture.key;
      this.work = null;
      this.smoking = null;
      a.run();
      // It comes down only if the work got done: a run that ended half way (a medical pull) leaves it standing.
      if (tree && fallKey && a.target && this.treeAt(a.target.x, a.target.y) !== tree) this.fallTree(a.target.x, a.target.y, fallKey, this.player.x > tree.x);
      if (this.campLook() !== was) this.drawStructures();
      if (a.id === 'sleep') cam().fadeIn(900, 0, 0, 0);
      this.busy = false;
      this.ui.hideProgress();
      this.ui.save();
      this.ui.refresh();
      this.interior()?.refresh();
      after?.();
    }, real);
  }
}

/** A fire on the floor of the A-frame or cabin over it (drawn inside, not on the ground out here). */
export function inHearth(g: Game, st: Structure): boolean {
  const c = g.coverFor(st);
  return !!c && HEARTHS.includes(c.type) && c.x === st.x && c.y === st.y;
}

/**
 * The 3D world the shared interface drives. It stands where the 2D game's WorldScene does: it draws the
 * game's state, turns the stick, keys and taps into the very same recorded steps, and plays actions,
 * check-in visits and pickups. It never changes the rules: everything that happens goes through Game.
 */
import * as THREE from 'three';
import type { Action, Game } from '../../src/sim/game';
import type { LogEntry, Structure } from '../../src/sim/state';
import { ASIDE as OWN_TIME, Ahead, cardOf, hurry, Veils, playedIn, type Coming } from './ahead';
import { Shafts, shaftsShow } from './shafts';
import { Casts, castNow, finenessOf } from './casts';
import { HOW, LAMP_SOFT, LAMP_WIDE } from './shade';
import { Beam } from './beam';
import { LampGlow } from './lampglow';
import { BeastAir, POOL, airMuch, looseAt } from './beastair';
import { CANOPY, GIVEN, GIVEN_SNOW, canopyMap, overheadAt } from './canopy';
import { exposed, FIRE_DECAY, indoors, LAMP_DECAY } from './tone';
import { START_MINUTE } from '../../src/sim/state';
import { RESOURCES, SHELTER_TYPES } from '../../src/sim/data';
import { dampOf, exposureOf, isWater, Tile, type WorldObject } from '../../src/sim/world';
import { GAME_MIN_PER_SEC, walkFrame } from '../../src/sim/move';
import { iceState, snowCover } from '../../src/sim/climate';
import { medicsGrounded } from '../../src/sim/medical';
import { OVERFLOW_SNOW, TRAIL_PACKED } from '../../src/sim/balance';
import { packed, slushAt } from '../../src/sim/winter';
import { wadeDepth } from '../../src/game/far-look';
import { view } from '../../src/game/textures';
import { needsOf, stateOf, type Needs } from './needs';
import { bodyLook, bodyMotion, thirstDip } from '../../src/game/body';
import { breathGap, breathLook } from '../../src/game/cold-look';
import { buffet, windHere } from '../../src/game/site-look';
import { conditionMix, fireFall, squelch } from '../../src/ui/sound-mix';
import { groundLookFor } from '../../src/game/art/ground';
import { hasInterior } from '../../src/game/interior-kinds';
import { mossClump, mossShowing } from '../../src/game/art/moss';
import { workFor, type Pose } from '../../src/game/work-look';
import { printKind } from '../../src/game/trail';
import { sound, type Drone } from '../../src/ui/sound';
import { gust } from './airs';
import { BIRCH, SNAG, SPRUCE, WIND, blowOn, leanAt } from './wind';
import { FULL, blowsAt, drift } from './drape';
import { SIGHT_CALL } from '../../src/ui/ambience';
import { swayAt } from '../../src/game/condition';
import { PLACE_KILL, PLACE_LODGE, inReach, leadTo, sightNow, steer, tapCost, tapSees, type Pt, type SetOff, type TapKind, type WalkEnd } from '../../src/game/tap';
import {
  ARRIVE, BACK_AT, DECOY_SECS, HEAR, LANDED_AT, LEAD, MEET_AT, TOTAL, VISIT_TOTAL, WALK, decoyAt, decoyOn, decoySound, framing, medicsAt,
  meetAt, planPickup, planVisit, rideAt, toneFor, visitMedicsAt, visitRideAt, visitSound, type Decoy, type Pickup, type RidePose,
} from '../../src/game/pickup';
import type { Ui } from '../../src/ui/ui';
import type { World } from './host';
import { Build, S, U, clamp, cutMid, dispose, ease, mix, treeGone, WHOLE } from './kit';
import { freeTextures, makeTextures, painted, type Textures } from './paint';
import { CUTS, Land } from './land';
import { UPRIGHT, fallenAs, fallenReady } from './logs';
import { Plants, TURN, isTree, leafOn, type Spot } from './plants';
import { BODY } from './figure';
import { DETAIL, freeModels, modelReady } from './models';
import { SKY_AHEAD, Sky } from './sky';
import { photosReady } from './photos';
import { Camp, inHearth, ringOf } from './camp';
import { beatsIn, begin, lastsFor, packOff, saysOf, type Act, type Doing as Showing } from './acts';
import { ACTS, actFor, loadActs } from './acts/late';
import { Animals, facing } from './animals';
import { Way, reach, round, standFor, type Aim } from './approach';
import { FUR, beastsReady, type Creature } from './beasts';
import { freeFur } from './fur';
import { freeSkins } from './hides3d';
import { Stalk, findPlace } from './stalk';
import { handsOn } from '../../src/sim/hunting';
import { shod } from '../../src/sim/hides';
import { running } from './gait';
import { Person, type PersonState } from './people';
import { Along, Coast, Swing } from './coast';
import type { Going, Landing } from './walker';
import { SOON } from './walks';
import { undone } from './undone';
import { Clothes } from './worn';
import { bearing, lifting, type Bearing } from './carry';
import { Labour, begins, bites, clunk, ends, gnaw, hard, letDown, takeUp, tooth, tread, wince } from './gearsounds';
import { rime } from './rime';
import { Flame, Marks, PUFF, Puffs, Smoke } from './fx';
import { Drips, dripGap, type Hang } from './drips';
import { clumpDown, dripOutside, quicken, stepIn } from './recordings';
import { brokeThrough, door, hushChimney, onTheFire, openHoles, simmer, slosh, underFire } from './noises';
import { chips } from './chips';
import { treeDown } from './bodysounds';
import type { Fell } from './felled';
import { AWAY, Doing, LASTS, LAYING, TOOL, deedOf, from, type Place } from './deeds';
import { cough, pop } from './firenoise';
import { HandOver, shown } from './handover';
import { HuntLook, jobSpot, type JobSpot } from './hunt3d';
import { lieOf } from './guts';
import type { Press } from './wake';
import { departAt, departure, roomFor, type Depart, type Site } from './depart';
import { RideShow, craft, lookOver, freeRides, medic, presses, rideStuffs } from './rides';
import { KNEELING, Room, RoomMats, OUTLOOK } from './room';
import { MOUTH } from './den';
import { type Kind, outOf } from './indoors';
import { BODY as EYED } from './eye';
import { Tracks, wade } from './tracks';
import { Contact, type Patch } from './contact';
import { Brush } from './brush';
import { Drifts } from './drifts';
import { Wade } from './wade';
import { FarCountry } from './far3d';
import { Grooves } from './grooves';
import { Pressed, loose } from './pressed';
import { highStep, holeDeep, looseSnow, sunkBy } from './wading';
import { Glow } from './glow';
import { Shimmer } from './shimmer';
import { Mess, tidyUp } from './mess';
import { steamOff } from './pot';
import { Drying, dryingSteam, steamThin, steamTone } from './drying';
import { Clumps, clumpGap } from './clumps';
import { shedNow } from '../../src/game/winter-look';
import { Rubs } from './rubs';
import { cam as look3d } from './view3d';
import { begun, foley } from './foley';
import { aim, ears } from './space';
import { Opening, OPEN_BACK } from '../../src/game/mind-look';
import { NONE, TOP, about, clearTo, clearView, openSide, standOff, wallBy, workAt } from './eye';
import { Mirror } from './mirror';
import { Shore } from './shore';
import { Frame, type Air } from './frame';
import { SUN, SunShade } from './sunshade';
import { pace, STRONG, timeFrames } from './pace';
import { PARTS, WaitBar } from './waitbar';

type Goal = { kind: TapKind | 'spot'; id: number; path: Pt[]; at: Pt; last: Pt; still: number; near: number; slow: number; then?: (how: WalkEnd) => void };
type Hit = { kind: 'me' | TapKind | 'spot'; id: number; at: Pt };
/** Whether it's one of the small things that come without notice (your breath, sparks, drips, powder): their shaders are short, and asked for with the first picture's. */
const brief = (m?: THREE.Material | THREE.Material[]) => (m as THREE.ShaderMaterial | undefined)?.isShaderMaterial && (m as THREE.ShaderMaterial).fragmentShader.length < 3000;
/** One of each of what's in `root` (or of these), hidden or not, as far as its shader goes: there are hundreds of them, and a hundred kinds at the most. */
function oneOfEach(root: THREE.Object3D | THREE.Object3D[], shown = false): THREE.Object3D[] {
  const kinds = new Map<string, THREE.Object3D>(), all = (f: (o: THREE.Object3D) => void) => { if (Array.isArray(root)) root.forEach(f); else (shown ? root.traverseVisible : root.traverse).call(root, f); };
  all((o) => {
    const m = o as THREE.InstancedMesh & THREE.SkinnedMesh; if (!m.material || !m.geometry?.attributes.position) return;
    const kind = [o.type, m.isInstancedMesh && !m.count, ...[m.material].flat().map((q) => q.id), m.customDepthMaterial?.id, !!m.isInstancedMesh, !!m.instanceColor, m.castShadow, m.receiveShadow, ...Object.keys(m.geometry.attributes), m.geometry.morphAttributes.position?.length].join();
    if (!kinds.has(kind)) kinds.set(kind, o);
  });
  return [...kinds.values()];
}
/** What three.js keeps of a shader: what it takes in, which it asks for at first use. */
interface Program { program: WebGLProgram; getUniforms(): unknown; getAttributes(): unknown; isReady(): boolean }
// A light whose shadow is turned all the way down doesn't look it up.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(/receiveShadow \) \? (get\w+\( \w+\[ i \], (\w+)\.shadowMapSize)/g, 'receiveShadow && $2.shadowIntensity > 0.0 ) ? $1');
/** The most the eye goes up (radians) to look down over a rise behind you. */
const RISE = 0.36;
const RADIO_MS = 5200;
/** How long the lamps, or something new in camp, may be late while their shaders are being made, seconds: if night falls within half a minute of the start it takes a PC forty. What isn't there by then stops the picture. */
const OWED = 75;
/** And how long an animal may be (seconds): one that's heard and not there for longer would be stranger than a stop. */
const LATE = 20;
/** What has come into sight together: the kinds whose shaders are still to be asked for, and those asked for. */
interface Comer { kinds: THREE.Object3D[]; come: THREE.Mesh[]; late: Program[]; isReady(): boolean }
/** How much wider your eyes open in the dark while the headlamp isn't ready: without it a night in the woods was all but black, for up to a minute if it fell right after the start. */
const PEER = 3;
/** How white the country is to the eye, by the depth of its snow (0..1): a first thin fall that leaves grass and bare patches throws back nearly as much of the moon and a fire as deep snow does. */
export const whiteBy = (snow: number) => ease(0.03, 0.5, snow);
/** A layer nothing is on but for what's drawn by itself, once (`drawOnly`). */
const OWN = 9;
/** About how many stops raise() makes, for the bar. */
const STEPS = 190;
/** A press this short and still is a tap (as in the shared interface). */
const TAP_MS = 350, SLOP = 10;
const turnBy = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * So that your own back and pack aren't before the work: how far round to the side of you the eye goes for a job that's done at something (radians from straight behind you); how
 * far round you turn yourself, for one that's done wherever you are, and for a bite or a drink; how much nearer the eye leans in to watch, as a share of the way; and how far round
 * it may be before what you're at would stand between you.
 */
const SIDEWAYS = 1.25, TURNED = 1.85, ASIDE = 1.25, LEAN_IN = 0.42, BEYOND = 1.95;

/** How far from the middle of what grows its outside is, metres. */
const BULK: Partial<Record<string, number>> = { bush: 0.35, rocks: 0.35, deadfall: 0.2, cattail: 0.15, mushroom: 0.05 };
/** Jobs with your hands, a pot or a line in the lake. */
const DIPS = new Set(['drink-raw', 'fill', 'fish', 'roots', 'build-gillnet']);
/** Jobs done at the water, or at a hole in the ice; and those that leave something on the very tile you're on. */
const AT_WATER = new Set(['drink-raw', 'fill', 'fish', 'bwire', 'bcheck', 'roots', 'build-gillnet']), ON_TILE = new Set(['build-snare', 'build-rack', 'build-cache', 'build-cairn']);
/** A job as it's shown: the act (acts.ts), begun at `t0` and heard up to `last` (ms); the way to where it's done; and what's worked on, to turn to (metres). */
interface Task { id: string; tool?: string; pose: Pose; edge: number; icy: boolean; act: { doing: Showing; t0: number; last: number } | null; way: { it: Way; t0: number } | null; at: Aim | null; round: number; tree?: Spot; /** Which way you turn to it, if it's done wherever you are; which side the eye is to be on (1 left, -1 right), once that's settled; and whether your pack's off, by your right side. */ face: number | null; side: number; pack: boolean }

export default class World3D implements World {
  private g!: Game;
  private ui!: Ui;
  private renderer!: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.12, 1200);
  private tex!: Textures; land!: Land; plants!: Plants; sky!: Sky; camp!: Camp; animals!: Animals; tracks!: Tracks; private mess!: Mess; private far!: FarCountry; private grooves!: Grooves; private pressed!: Pressed; private contact!: Contact; private drifts!: Drifts; private glow = new Glow(); private shimmer = new Shimmer(); private brush = new Brush();
  private marks!: Marks; private wade!: Wade; private puffs!: Puffs; private sparks!: Puffs; private wild!: Puffs; private airs!: BeastAir; private smoke!: Smoke; private drips!: Drips; private clumps!: Clumps; private rubs!: Rubs; private shafts!: Shafts; private beam = new Beam(); private lampGlow: LampGlow | null = null;
  /** A flame that's never lit. three.js throws the flames' shader out with the last of them, so without this each new fire had it made again. */
  private pilot!: Flame;
  private you!: Person;
  private rides!: RideShow; private high!: RideShow;
  private room: Room | null = null; private walls: RoomMats | null = null;
  private fires: THREE.PointLight[] = [];
  private lamp = new THREE.SpotLight(0xdfe8ff, 0, 30, LAMP_WIDE, LAMP_SOFT, LAMP_DECAY);
  /** The shadows they throw, one light's at a time (#315). */
  private casts = new Casts();
  private expo!: Float32Array;
  /** Where the rules have you, and where you're drawn: a few steps off it, as long as you're at some work (approach.ts) or have only just left it. */
  private me = new THREE.Vector3(); private own = new THREE.Vector3();
  private yaw = 0; // your own facing (three.js turn about up)
  private now = 0;

  /** Where the camera looks from: `yaw` over the map (0 north, clockwise), `pitch` down, `dist` back. */
  readonly cam = { yaw: 0, pitch: 0.2, dist: 6, lookAt: 0, y: 0, fade: 1, fadeTo: 1, ride: 0, /* how far it's leant in to watch you at work, and down after you, 0..1 */ near: 0, low: 0 };

  /** The wind at your coat, metres a second (./drape.ts). */
  private air = { x: 0, y: 0, z: 0 };
  inside: Structure | null = null;
  walking = false;
  private busy = false;
  /** An animal in front of you, till you've shot or it's gone; the clock stands still for it. */
  stalk: Stalk | null = null;
  /** The job in hand; and the one before it, for as long as you're getting up from it. */
  private task: Task | null = null; private left: Task | null = null;
  /** Something small you do as time stands still: a bite, a drink or a bandage out of the pack. */
  private aside: Task | null = null;
  private get lying() { return (this.task ?? this.left)?.act?.doing.act.low === 'lie'; }
  private goal: Goal | null = null;
  private mark!: THREE.Mesh;
  private lastTile = -1; private minuteAcc = 0; private saveAcc = 0; private gain = 0; private heading = { x: 0, y: 0 };
  private mirror!: Mirror; private painted!: Shore; private frames = 0; private ready = false; private soon!: Ahead;
  private seasonKey = ''; private turning: Generator<void, void, void> | null = null; private minuteWas = 0;

  // ---------- Set-up ----------

  /** Nobody plays in it: it's here for its shaders, behind the title screen (warm.ts). */
  private early = false;
  get resting() { return !!this.rest; }
  /** Whether what you may come to later (a campfire, a hut, its room) is still being made ready. */
  get readying() { return this.soon.busy; }

  init(data: unknown) {
    const d = data as { game: Game; ui: Ui; early?: boolean };
    this.g = d.game; this.ui = d.ui; this.early = !!d.early;
  }

  create(renderer: THREE.WebGLRenderer) { for (const _ of this.raise(renderer)); }
  /** The run has its world. Till then whoever builds it (host.ts, warm.ts) leaves it alone, or lets it go. */
  up = false;
  /**
   * Sets up the world, stopping for breath: on a PC with a slow processor it's ten seconds all told, and a page that stands still that long looks as if it had hung. What's left for while
   * the graphics card makes its shaders (waits) is the finely cut ground further off.
   */
  *raise(renderer: THREE.WebGLRenderer): Generator<void, void, void> {
    const g = this.g, w = g.world; let n = 0; const on = () => {  this.waiting(Math.min(1, n++ / STEPS), PARTS.world); };
    this.renderer = renderer; on(); yield;
    if (photosReady()) for (const _ of painted()) { on(); yield; } this.tex = makeTextures(); on(); yield;
    this.expo = new Float32Array(w.w * w.h);
    for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) this.expo[g.idx(x, y)] = exposureOf((a, b) => g.tileAt(a, b), x, y);
    this.land = new Land(w, this.tex, true); for (const _ of this.land.rise()) { on(); yield; }
    on(); yield; this.plants = new Plants(g, this.land, this.tex); on(); yield;
    if (photosReady()) for (const _ of painted(SKY_AHEAD)) { on(); yield; } this.sky = new Sky(g); on(); yield; this.sky.clouds.ask(renderer); this.land.sea.ask(renderer); this.sky.floor = (x, z) => this.floor(x / S, z / S);
    this.mirror = new Mirror(this.land); this.painted = new Shore(); this.land.wu.uShore.value = this.painted.tex; this.land.wu.uAt.value = this.painted.aim;
    this.scene.fog = this.sky.fog; on(); yield;
    const run = this.ui.touring ? '' : `${g.s.seedText}|${g.s.slot}`; // whose trail, worn ground, mess and shelters these are on this device
    if (run) tidyUp(run);
    this.camp = new Camp(g, this.land, this.plants, this.tex, run); this.camp.yaw = () => this.yaw; this.camp.own = () => this.own; this.camp.spat = (k, far) => { if (!this.room) pop(k, fireFall(far)); }; this.drifts = new Drifts(g, this.land, this.camp, run); const finer = (x: number, y: number) => this.land.finer(x, y) || this.drifts.finer(x, y), cut = (x: number, y: number) => ((R, i, j) => (R.cuts.has(i, j) ? R.boggy(i, j) ? CUTS / 2 : CUTS : finer(x, y) ? 4 : 0))(this.land.relief, Math.floor(x * 2), Math.floor(y * 2)), banks = (x: number, y: number) => { const n = cut(x, y); return this.pressed?.banked(x, y) ? Math.max(6, n * 2) : n; };
    const snowy = (x: number, y: number) => this.floor(x, y) + this.plants.heaps.high(x, y); // (on a mound of snow they lie on that)
    this.marks = new Marks(this.tex, snowy, undefined, (x, y) => cut(x, y) > 0); this.marks.afloat = (x, y) => this.land.pooled(x, y) > 0.03;
    this.wade = new Wade(this.land, (x, y) => g.inBounds(Math.floor(x), Math.floor(y)) && g.tileAt(Math.floor(x), Math.floor(y)) === Tile.Creek, this.tex); this.land.group.add(this.wade.mesh);
    this.contact = new Contact((x, y) => this.floor(x, y), this.sky.fog, banks);
    this.puffs = new Puffs(200, this.tex.puff, this.sky.fog); this.wild = new Puffs(POOL, this.tex.puff, this.sky.fog); this.airs = new BeastAir(this.wild); this.sparks = new Puffs(300, null, this.sky.fog); this.smoke = new Smoke(this.tex.smoke, this.sky.fog); this.pilot = new Flame(0, this.tex.flame); this.pilot.mesh.visible = false;
    this.clumps = new Clumps((x, z) => this.floor(x / S, z / S), (x, y, z, big) => { this.powder(x, y, z, big); if (big > 0.4 && !this.room) clumpDown({ x: x / S, y: z / S }, big); });
    this.drips = new Drips((x, z) => this.floor(x / S, z / S), (x, y, z) => this.dripped(x, y, z));
    this.shafts = new Shafts(() => this.crowns(), (x, z) => this.floor(x / S, z / S));
    this.animals = new Animals(g, {
      floor: (x, y) => this.floor(x, y), bed: this.bed, eased: (x, y) => this.land.eased(x, y), tree: (x, y) => this.treeOn(x, y),
      heard: (kind, x, y, level) => sound.call((SIGHT_CALL as Record<string, Parameters<typeof sound.call>[0]>)[kind] ?? (kind as Parameters<typeof sound.call>[0]), { x, y }, level),
    });
    this.grooves = new Grooves(snowy); this.marks.group.add(this.grooves.mesh);
    this.tracks = new Tracks(g, this.marks, run, (x, y) => !!this.treeOn(x, y), this.grooves); this.rubs = new Rubs(g, this.camp.mats, (x, y) => this.floor(x, y));
    this.pressed = new Pressed(g, this.land, (x, y) => this.land.finer(x, y), this.drifts); this.land.group.add(this.pressed.group); for (const o of [this.marks, this.grooves]) { o.snow = this.pressed.layer(); this.pressed.ink(o.inks); }
    this.mess = new Mess(g, (x, y) => this.floor(x, y), run, (x, y) => { const i = Math.floor(x), j = Math.floor(y); return !g.inBounds(i, j) || [Tile.Water, Tile.Deep, Tile.Creek].includes(g.tileAt(i, j)) || (g.objIndex.get(g.idx(i, j)) ?? []).some((o) => g.amountOf(o) > 0) || this.camp.solids.some((c) => Math.hypot(c.x - x * S, c.z - y * S) < c.r + 0.3); }, () => this.camp.mats.scan);
    this.far = new FarCountry(g, this.land, this.plants, this.tracks, this.animals, this.camp, (x, y) => this.floor(x, y), () => this.crowns(), this.sky.fog, (x, y, off) => sound.call(off ? 'brush' : 'snap', { x, y }, off ? 0.8 : 0.4));
    this.far.worn.snow = this.pressed.layer(); this.pressed.ink(this.far.worn.inks); this.camp.wells.snow = this.pressed.layer(); this.pressed.ink(this.camp.wells.inks);
    const humps = this.plants.mounds, heap = humps.snow = this.pressed.layer(true); this.pressed.ink(humps.ink.inks); humps.onSend = () => this.pressed.stale(); this.plants.heaps.onNew = () => this.tracks.shifted(); this.pressed.humps = (me) => humps.press(me.x, me.z, (x, z, r) => this.pressed.marked(heap, x, z, r)); this.press();
    this.plants.worn = (i) => this.tracks.wornAt(i); this.plants.wornRev = () => this.tracks.wearRev; this.plants.banked = (x, y) => this.drifts.at(x, y); this.plants.onFell = (e, o, way) => this.crash(e, o, way);
    this.you = new Person('you', this.tex); this.you.body.wear.wade.value = this.wade.boots; rime(g, 9);
    this.you.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = !o.userData.small; o.receiveShadow = true; } });
    this.rides = new RideShow((x, y) => this.floor(x, y)); this.high = new RideShow((x, y) => this.floor(x, y)); this.rides.water = this.animals.water = this.camp.water = (x, z) => this.land.sea.heightAt(x, z);
    for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xff9f56, 0, 16, FIRE_DECAY); this.fires.push(l); this.scene.add(l); }
    this.lamp.castShadow = true; this.lamp.shadow = this.casts.shade as unknown as THREE.SpotLightShadow; this.sky.sun.shadow.autoUpdate = false;
    this.hand = new HandOver(renderer); this.soon = new Ahead(renderer, this.scene, this.lamps(), () => this.coming(), this.early ? Math.max(2, (navigator.hardwareConcurrency || 4) - 2) : 1);
    this.soon.known = () => !(this.owing = this.owing.filter((p) => !p.isReady())).length; this.soon.gave = (o) => { this.hand.add([(o as THREE.Mesh).material].flat().flatMap(shown)); };
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthTest: false, fog: false, toneMapped: false }));
    this.mark.visible = false; this.mark.renderOrder = 30;
    this.hunt = new HuntLook(g, this.camp.mats, (x, y) => this.floor(x, y)); this.scene.add(this.hunt.group);
    this.scene.add(this.land.group, this.drifts.mesh, this.plants.group, this.sky.group, this.camp.group, this.camp.beasts, this.mess.group, this.animals.group, this.far.group, this.marks.group, this.contact.group, this.you.root, this.rides.group, this.high.group, this.smoke.mesh, this.puffs.points, this.wild.points, this.sparks.points, this.drips.points, this.clumps.mesh, this.rubs.group, this.shafts.mesh, this.beam.mesh, this.pilot.mesh, this.lamp, this.lamp.target, this.casts.stands, this.mark);

    // You start looking the way you'd look: over the open water, if there's any near.
    let best = 0;
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; let n = 0; for (let d = 1; d < 16; d++) { const x = Math.floor(g.s.x + Math.sin(a) * d), y = Math.floor(g.s.y - Math.cos(a) * d); if (g.inBounds(x, y) && [Tile.Water, Tile.Deep].includes(g.tileAt(x, y))) n++; } if (n > best) { best = n; this.cam.yaw = a + 0.35; } }
    this.yaw = -this.cam.yaw;
    look3d.yaw = this.cam.yaw;

    on(); yield; for (const _ of this.land.turn(g.season)) { on(); yield; } on(); yield; for (const _ of this.land.cuts(g.s.x, g.s.y, renderer.extensions.has(OWN_TIME) ? 24 : Infinity)) { on(); yield; }

    this.introDue = !this.ui.touring && g.day === 1 && g.s.minute < START_MINUTE + 30 && !g.s.exit && g.s.log.some((e) => /floatplane drops you/.test(e.text));
    // A tree felled takes its shade with it straight away (#135: a sharpened axe fells one inside the hour).
    g.onObjects = () => { this.plants.touch(); this.marksKey = ''; this.setMarks(); };
    g.onStructures = () => { this.camp.refresh(true); };
    g.onDay = () => { this.seasonKey = ''; this.camp.refresh(true); };
    g.onLog = (e) => {
      if (e.tone === 'medic' && this.holdMedicWords(e)) return;
      this.ui.addLog(e); this.chewed(e.text);
      if (e.tone === 'radio' && !g.s.exit) this.radio.heard = this.now;
    };
    g.onExit = () => { this.leaveShelter(); this.ui.save(); this.startPickup(); };
    this.camp.refresh(true);
    this.setMarks();
    if (!this.early) this.bindInput(renderer.domElement);
    // A run that's already over shows where you ended, turning slowly.
    this.place();
    this.cam.y = this.me.y;
    // The game was closed on an animal: it didn't wait.
    if (g.s.quarry && !this.ui.touring) { g.loose(null); this.ui.save(); }
    this.up = true; (this.ui as unknown as { scene: World3D }).scene = this; // (the shared interface does without a world till it's there)
    this.note?.next();
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.near = 0.12; this.camera.fov = w < h ? 68 : 56; // a hunt sets its own, each frame
    const dpr = this.renderer.getPixelRatio();
    const px = h * dpr / (2 * Math.tan(this.camera.fov * Math.PI / 360));
    this.sky?.setSize(h, dpr, px);
    if (this.puffs) this.puffs.px.value = this.sparks.px.value = this.drips.u.px.value = px;
    this.room?.setPx(px);
    this.pxH = px; this.pxFov = this.camera.fov;
    BODY.simple = pace.level > 3; DETAIL.least = this.fast() || pace.level > 3 ? 2 : pace.level > 1 ? 1 : 0; U.shine.value = pace.level < 4 && !this.fast() ? 1 : 0; if (this.camp) this.camp.steam = this.fast() || pace.level > 3 ? 0.5 : 1;
    FUR.layers = this.fast() ? 0 : [6, 5, 4, 3, 2, 0, 0][pace.level] ?? 0;
    const q = pace.step, small = Math.min(w, h) < 560;
    this.lit = q.shadows > 0 && !this.fast(); this.shade();
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.autoUpdate = false; this.sunCasts(); this.casts.shade.size(this.lit ? finenessOf(q.shadows) : 0);
    this.fineTo = Math.min(q.reach, small ? 54 : 99, this.fast() ? 40 : 99) * S;
    if (this.plants) { this.plants.full = q.near; this.plants.fine = q.fine; this.plants.touch(); }
    if (this.pressed) this.press();
    this.mirror?.resize(w, h);
    // A device that has stepped down gives back the memory of what it no longer draws, or a phone would go on holding 80 MB and more for nothing.
    if (!this.deep()) { this.kept.rest(); this.rays?.rest(); }
    if (!this.lit && this.sky?.sun.shadow.map) { this.sky.sun.shadow.map.dispose(); this.sky.sun.shadow.map = null; }
    if (this.sky) { const s = Math.min(w, h) < 560 ? 1536 : 2048; if (this.sky.sun.shadow.mapSize.x !== s) { this.sky.sun.shadow.mapSize.set(s, s); this.sky.sun.shadow.map?.dispose(); this.sky.sun.shadow.map = null; } }
  }
  /** Snow's pushed down for real (pressed.ts) on what has the time for it. */
  private press() {
    if (!this.pressed.set(this.renderer, pace.level, this.fast())) return; const g = this.g, w = g.world.w;
    this.tracks.loose = this.pressed.on ? (x, y) => loose(g, x, y, (this.land.shade[Math.floor(y) * w + Math.floor(x)] ?? 0) / 255) : null; this.tracks.shifted(); this.far.relay(); this.camp.stood(undefined, true); this.plants.mounds.press(0, 0, () => false);
  }
  /** Metres off at which the ground starts to be drawn coarsely. */
  private fineTo = 0;
  /** Whether the sun throws shadows. Taking them out of the shaders would mean making every one again, half a second's stop in mid-game, so they're left in and skipped. */
  private lit = true;
  /** The picture kept with its depths, for the shade in creases and corners (frame.ts): on what has the time for it. */
  private kept = new Frame(); private deep() { return pace.level < 3 && !this.fast() && U.soft.value > 0.5; }
  /** The sun's shadows, softer the further what throws them, far ones too, and the clouds' (sunshade.ts). */
  private rays: SunShade | null = null;
  private sunlight(r: THREE.WebGLRenderer) {
    this.overhang();
    const k = SUN.k.value, { clouds, sun, air } = this.sky, on = this.deep() && this.lit && sun.intensity > 0.01, w = clouds.dapple, z = w > 0.01 ? 0.9 * (1 - ease(0.4, 0.9, air.grey)) : 0;
    // How the sun is where you stand, for what isn't lit spot by spot: the glint on the lake, and everything on a device short of time.
    this.overhead = (1 + 0.9 * w * z) * (1 - z * (1 - clouds.open)); this.land.wu.uSunCol.value.multiplyScalar(this.overhead * (1 - ease(0.75, 1, air.grey))); /* a sun that doesn't show lays no road of light on the water */ if (!on) { k.set(pace.level > 2 ? -1 : 0, 0, 0, 0); sun.intensity *= this.overhead; return; }
    this.rays ??= new SunShade(); this.rays.wide(r, this.me, this.sky.toSun, this.plants.woodsKey, () => this.plants.shades());
    k.set(this.rays.close(r, sun) ? 1 : 0, 1, z, w);
  }
  private overhead = 1;
  /** The sun in the air between the trees (frame.ts): a trace on a clear noon, more with the sun low, and most in mist or after rain. */
  private inAir(): Air {
    const s = this.sky, sh = s.sun.shadow, day = Math.min(1, s.sun.intensity / 3), a = this.lightIn, low = 1 - ease(6, 22, s.deg); a.k = SUN.k.value.x > 0 ? day * Math.min(1, this.overhead) * (0.35 + 0.45 * low + U.mist.value * 40 + U.damp.value * 0.6) : 0;
    a.low = 1 + U.mist.value * 60; a.map = sh.map?.depthTexture ?? null; a.way = sh.matrix; a.bias = sh.bias; a.wide = SUN.k.value.y > 0; a.tint.copy(U.air.value).lerp(U.glow.value, 0.75 * low); a.tint.x *= 1 + 0.05 * low; a.tint.y *= 1 - 0.06 * low; a.tint.z *= 1 - 0.24 * low; return a;
  }
  private lightIn: Air = { k: 0, tint: new THREE.Vector3(), low: 1, map: null, way: new THREE.Matrix4(), bias: 0, wide: false };
  private shade() { if (this.sky) this.sky.sun.shadow.intensity = this.lit ? 1 : 0; }
  /** Has the sun's shadows drawn anew with the next picture. Those of the fires and the lamp go by their own time (`night`). */
  private sunCasts() { if (this.sky) this.sky.sun.shadow.needsUpdate = this.lit; this.renderer.shadowMap.needsUpdate = this.lit; }
  /**
   * Has every shader in the world made, with the lamps lit and without, and draws one picture with each, with all that's
   * hidden shown: a graphics driver finishes a shader only at its first use, and the first dusk or snowfall would stop for it.
   * All are asked for before anything at all is drawn (`first`: what the picture wants drawn before it). A driver makes those it has been asked for
   * side by side, but whatever is drawn waits for its own: asked for as they came up, on Windows they were made one after another, for a minute and more.
   */
  private makeShaders(first: () => void) {
    if (this.asked) { first(); this.rest = this.others(); return; } // (what the picture wants is there: see below)
    const r = this.renderer, lamps = this.lamps(), was = lamps[0].visible, both = [!was, was], all = this.everything();
    for (const on of both) { this.light(on); r.compile(this.scene, this.camera); } this.shades = this.askShades();
    first(); for (const o of all.hidden) o.visible = true;
    for (const on of both) { this.light(on); this.sunCasts(); r.render(this.scene, this.camera); }
    for (const o of all.hidden) o.visible = false; this.shimmer.ready(r, this.camera);
    all.free(); this.letShadesGo(); this.acquaint();
  }
  private light(on: boolean) { for (const l of this.lamps()) l.visible = on; }
  /** What's hidden now, with what isn't there yet but may be wanted without warning put in beside it. */
  private everything(): { hidden: THREE.Object3D[]; bare: THREE.Object3D[]; own: THREE.Object3D[]; free(): void } {
    const hidden: THREE.Object3D[] = [], ride = craft('heli'); ride.root.position.copy(this.me); this.scene.add(ride.root); // its paint and glass too, for a visit later on
    const { seam } = this.camp.mats, speck = new Build().box(seam, [0, 0, 0], [0.02, 0.02, 0.02]).group(); this.scene.add(speck); seam.visible = true; // and the light through a cabin's walls, for the evening it has worn enough (#254)
    // What has no shape yet stays out of it: a shader made for it is one without normals, which nothing is ever drawn with (the ground's alone took Windows over three seconds).
    const bare: THREE.Object3D[] = []; this.scene.traverse((o) => { const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (g && !g.attributes.position) { if (o.visible) { o.visible = false; bare.push(o); } } else if (!o.visible && !(o as THREE.Light).isLight) hidden.push(o); });
    return { hidden, bare, own: [ride.root, speck], free: () => { ride.free(); dispose(speck); for (const o of bare) o.visible = true; } };
  }
  private shades: THREE.Material[] = []; private letShadesGo() { for (const m of this.shades.splice(0)) m.dispose(); }
  /** Has three.js read what each shader takes in, of those not in the picture too: asked at first sight of them it would wait for the graphics card. */
  private acquaint() { for (const p of this.renderer.info.programs as unknown as Program[]) { p.getUniforms(); p.getAttributes(); } }

  // ---- The same without standing still for it, where the browser makes shaders on the side (ahead.ts). What the first picture shows is asked for, and the page goes on (you can read
  // how it starts, and press things) till the graphics card has it all; then it's drawn without a stop. What's hidden yet and what the light of lamps needs comes after that, as you play.
  /** The first picture's are asked for, and may still be waited for. */
  private asked = false; private rehearsing = false;
  /** Called before each picture: whether to let it go by, as its shaders aren't ready. */
  waits(): boolean {
    const r = this.renderer; if (this.note && this.frames - this.came > 1) this.waiting(1); // (only now that it's been drawn twice: till then there's nothing behind it)
    if (this.ready) return false;
    if (!r.extensions.has(OWN_TIME)) { if (this.early || this.told > 1) return false; if (!this.told++) { this.waiting(0); this.note?.creep(); } this.came = this.frames; return true; } // (here they're all made at the first picture, and the page stands still for it: so that's said first, and given the time to be seen)
    if (!this.asked && !this.note && !this.early) { this.waiting(0); return true; } // (said before anything's asked for: the page may have no time for it then)
    if (!this.asked) { playedIn(r, false); this.asked = true; this.rest = null; this.rehearse(); return true; }
    const all = r.info.programs as unknown as Program[], done = all.reduce((n, p) => n + +p.isReady(), 0), on = done < all.length || !this.land.whole || this.pictures === null || this.hand.wants(this.pictures) || this.readUp(all, this.early ? 8 : 40); // (read only once they're all there: asked anything while it's still making some, Windows answered after eleven seconds)
    if (on) { const t = performance.now(), ms = this.early ? 8 : 24; for (const _ of this.land.cuts(this.g.s.x, this.g.s.y)) if (performance.now() - t > ms) break; if (performance.now() - t < ms) this.handOver(ms); }
    if (on) { this.waiting(all.reduce((n, p) => n + 0.9 * +p.isReady() + 0.09 * +this.met.has(p), 0) / all.length); this.came = this.frames; } return on;
  }
  private came = 0;
  private met = new WeakSet<Program>();
  /** Has three.js read what those take in that are ready, for no more than `ms`: all at once it's a stop of a second and more, in the title screen or as the first picture comes. Whether there's more of them. */
  private readUp(all: Iterable<Program>, ms: number): boolean {
    const t = performance.now(); for (const p of all) { if (this.met.has(p) || !p.isReady()) continue; if (performance.now() - t > ms) return true; this.met.add(p); p.getUniforms(); p.getAttributes(); } return false;
  }
  private pictures: THREE.Texture[] | null = null;
  /** Hands the graphics card the pictures of what's in sight (bark, cloth, ground) while its shaders are being made, for about `ms`: all together, unpacked one after another, they're a second's stop at the first draw. */
  private handOver(ms: number) {
    if (!this.pictures) {
      const all = new Set<THREE.Texture>(), { properties } = this.renderer as unknown as { properties: { get(m: THREE.Material): { uniforms?: Record<string, THREE.IUniform> } } };
      const add = (x: THREE.Texture | null | undefined) => { if (x?.isTexture && x.version > 0 && !x.isRenderTargetTexture && !(x as THREE.DepthTexture).isDepthTexture && x.image && (x.image as { complete?: boolean }).complete !== false) all.add(x); };
      // (what a shader takes in is known once it's asked for: what's been added to three.js' own materials too)
      this.scene.traverseVisible((o) => { for (const m of [(o as THREE.Mesh).material ?? []].flat()) { for (const v of Object.values(m)) add(v as THREE.Texture); for (const u of Object.values(properties.get(m).uniforms ?? {})) for (const v of [u?.value].flat()) add(v as THREE.Texture); } });
      this.pictures = [...all]; this.hand.add(this.pictures, true);
    }
    this.hand.step(performance.now(), this.early ? 2 : 4, ms);
  }
  private note: WaitBar | null = null; private told = 0;
  /** Says over the picture that isn't there yet how far its shaders are (0..1): under the page that tells how it starts, for whoever's done with that sooner. */
  private waiting(k: number, to = PARTS.shaders) {
    if (k >= 1 && to === PARTS.shaders || this.early) { this.note?.end(true); this.note = null; return; }
    if (!this.note) this.renderer.domElement.after((this.note = new WaitBar(true)).el);
    this.note.move(k, to);
  }
  /** Asks for the shaders of whatever `each` goes through, as part of `scene`. What has no shape yet is left out: three.js would take it for a thing without normals, and then draw all else of that stuff (the whole ground) so too. */
  private ask(each: (f: (o: THREE.Object3D) => void) => void, scene: THREE.Object3D = this.scene, eye: THREE.Camera = this.camera) { this.renderer.compile({ traverse: (f: (o: THREE.Object3D) => void) => { each((o) => { if ((o as THREE.Mesh).geometry?.attributes.position) f(o); }); }, traverseVisible() { /* its lights are the scene's own */ } } as unknown as THREE.Object3D, eye, scene as THREE.Scene); }
  /** Goes through a whole picture, with whatever would be drawn for it only asked for. What's drawn once and kept has then still to be drawn. */
  private rehearse() {
    const r = this.renderer, draw = r.render; this.rehearsing = this.sky.clouds.blind = true;
    try { r.render = (scene: THREE.Object3D, eye: THREE.Camera) => { this.ask((f) => { scene.traverseVisible(f); }, scene, eye); }; this.frame(0); if (this.deep()) { this.kept.ask(r); this.rays?.ask(r); } this.ask((f) => { this.scene.traverse((o) => { if (brief((o as THREE.Mesh).material)) f(o); }); }); } finally { r.render = draw; this.rehearsing = this.sky.clouds.blind = false; r.setRenderTarget(null); }
    this.redraw();
  }
  private rest: Generator<void, void, void> | null = null;
  /** What's still wanted once there's a picture: what's hidden, and then all of it again as the lamps light it (or as the day does, if a run opens by night), a few at a time so the game runs on meanwhile. All of it is drawn with once while you stand still, as a driver finishes a shader only then. */
  private *others(): Generator<void, void, void> {
    const r = this.renderer, was = this.lamps()[0].visible, all: THREE.Object3D[] = [], more = this.everything(), cores = navigator.hardwareConcurrency || 4, few = this.early ? cores + 2 : Math.max(2, Math.min(6, cores >> 1)); // (no more than it can be at: a run that starts has to wait for what's under way)
    all.push(...oneOfEach(this.scene)); this.hand.add(all.flatMap((o) => [(o as THREE.Mesh).material].flat().flatMap(shown))); more.free(); // (taken out again: what was listed of it is still there to ask for)
    // (asked for as they'd be by another light, they're asked for as they are once more: three.js draws a thing with the shader it was asked for last, and would wait for it)
    const as = (lit: boolean, f: () => void, what: THREE.Object3D[] = []) => { const now = this.lamps()[0].visible; this.light(lit); try { f(); } finally { this.light(now); if (lit !== now) this.ask((f) => { what.forEach(f); }); } };
    const made = () => r.info.programs as unknown as Program[], busy = () => made().reduce((n, p) => n + +!p.isReady(), 0);
    this.settled = this.trying = false; this.letShadesGo(); this.shimmer.ask(r, this.camera); this.glow.ask(r);
    let t = performance.now(), may = 4; const late = () => performance.now() - t > may, back = (had = t) => { t = performance.now(); may = clamp((t - had) / 10, 4, 40); }; // (what it may take of a picture's time: no more than is hardly noticed, and no less, or it'd take a slow device minutes)
    // (What's in sight as the lamps light it goes first: dusk, or a first fire, wants all of that at once, and what's hidden comes one thing at a time.)
    const now = oneOfEach(this.scene, true), seen = new Set(now), later = all.filter((o) => !seen.has(o));
    // (Then your first camp, a fire and a tarp over poles: who walks for a minute and a half and puts one up stood before poles without a cloth for eight seconds.)
    const c = this.camp.mats, camp = this.soon.first([...Object.values(c.fire ?? {}), c.tarp, c.plain, c.rock, c.thatch, c.bough]);
    for (const [lit, all] of [[!was, now], [!was, camp], [was, later], [!was, later]] as const) {
      for (let i = 0; i < all.length;) { if (busy() < few && !late()) { const some = all.slice(i, i += 4); as(lit, () => { this.ask((f) => { some.forEach(f); }); }, some); } else { yield; back(); } }
      for (const by of [lit, was]) as(by, () => { this.shades.push(...this.askShades(true)); }); yield;
    }
    while (busy()) { yield; back(); }
    while (this.readUp(made(), may)) { yield; back(); }
    // (Not as you walk, nor as the plane that brought you goes by; under the page that tells how a run starts nothing moves.)
    this.settled = true; for (let fly = this.intro?.t ?? 0; !this.early && (this.walking || this.stalk || this.room || fly > 0 && fly <= 8); fly = this.intro?.t ?? 0) yield; this.trying = true;
    // Now each is drawn with once, one to a picture: what a graphics card leaves for a shader's first use is a second's stop for all of them together.
    const whole = this.everything(), things: THREE.Object3D[] = [], lights: THREE.Object3D[] = []; for (const o of whole.bare) o.visible = true; for (const o of whole.own) o.visible = false;
    this.scene.traverse((o) => { if ((o as THREE.Light).isLight) lights.push(o); }); things.push(...oneOfEach(this.scene));
    for (const lit of [was, !was]) {
      for (const o of things) { while (this.stalk) yield; const some = [o]; as(lit, () => { this.drawOnly(some, lights); }, some); if (lit) this.casts.stale(); yield; }
      if (lit === was) this.shimmer.ready(r, this.camera);
    }
    whole.free(); this.trying = false;
    this.letShadesGo(); yield;
    if (this.untimed) { this.untimed = false; pace.again(this.timeFrame(400)); } // (it's awake by now)
  }
  /** Draws these and nothing else of the world, in sight or not and hidden or not, with the shadows they throw: on a layer of their own, by the world's `lights`. The next picture is drawn over it. */
  private drawOnly(some: THREE.Object3D[], lights: THREE.Object3D[]) {
    const back: (() => void)[] = [], C = this.camera, sees = C.layers.mask;
    for (const o of some) {
      const up: THREE.Object3D[] = []; let p: THREE.Object3D | null = o; for (; p && p !== this.scene; p = p.parent) up.push(p);
      if (!p || !(o as THREE.Mesh).geometry?.attributes.position) continue; // (it's gone meanwhile, or has no shape yet)
      const { mask } = o.layers, culled = o.frustumCulled; o.layers.enable(OWN); o.frustumCulled = false; back.push(() => { o.layers.mask = mask; o.frustumCulled = culled; });
      for (const q of up) if (!q.visible) { q.visible = true; back.push(() => { q.visible = false; }); }
    }
    if (!back.length) return;
    for (const l of lights) l.layers.enable(OWN); C.layers.set(OWN);
    try { this.sunCasts(); this.renderer.render(this.scene, C); } finally { C.layers.mask = sees; for (const l of lights) l.layers.disable(OWN); for (const f of back.reverse()) f(); this.sunCasts(); }
  }
  /** Whether all that `others` wants is there, and it only waits for you to stand still; and whether the device has still to be timed, as its card was taken at its word or may have been busy. */
  private settled = false; private trying = false; private untimed = false;
  settling() { return !!this.rest && (!this.settled || this.trying); }
  /** Whether the card is making shaders, which takes of its time for the picture. */
  making() { return (this.renderer.info.programs as unknown as Program[]).some((p) => !p.isReady()); }
  /** What throws a shadow has a short shader for that besides its own, which compile() leaves out: they're asked for here, as WebGLShadowMap will want them (no mist, onto a picture). Gives what to let go once they're in use. */
  private askShades(hidden = false, of?: THREE.Mesh[]): THREE.Material[] {
    const r = this.renderer, { scene } = this, mist = scene.fog, onto = r.getRenderTarget(), spare = new THREE.WebGLRenderTarget(1, 1), own: THREE.Material[] = [], cast: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [], all = new THREE.Scene();
    const take = (o: THREE.Object3D) => { const m = o as THREE.Mesh; if (m.isMesh && m.castShadow && m.geometry?.attributes.position) cast.push([m, m.material]); }; if (of) of.forEach(take); else (hidden ? scene.traverse : scene.traverseVisible).call(scene, take);
    try {
      for (const [m, mat] of cast) m.material = [mat].flat().map((q) => {
        const d = (m.customDepthMaterial as THREE.MeshDepthMaterial | undefined) ?? new THREE.MeshDepthMaterial(); if (!m.customDepthMaterial) own.push(d);
        d.side = q.shadowSide ?? (q.side === THREE.FrontSide ? THREE.BackSide : q.side === THREE.BackSide ? THREE.FrontSide : q.side); d.map = (q as THREE.MeshLambertMaterial).map ?? null; d.alphaTest = q.alphaToCoverage && !WHOLE.has(q) ? 0.5 : q.alphaTest; return d;
      });
      // (one of each kind: there are hundreds of them, and three.js takes its time over every one)
      const kinds = new Map(cast.map(([m]) => { const i = m as THREE.InstancedMesh; return [[i.isInstancedMesh, !!i.instanceColor, !!i.morphTexture, (m as THREE.SkinnedMesh).isSkinnedMesh, m.customDepthMaterial?.id, ...Object.keys(m.geometry.attributes), ...Object.keys(m.geometry.morphAttributes), ...[m.material].flat().map((d) => `${d.side}${(d as THREE.MeshDepthMaterial).map?.channel}${d.alphaTest > 0}`)].join(), m]; }));
      all.traverse = (f) => { for (const m of kinds.values()) f(m); }; scene.fog = null; r.setRenderTarget(spare); r.compile(all, this.camera, scene);
    } finally { for (const [m, mat] of cast) m.material = mat; scene.fog = mist; r.setRenderTarget(onto); spare.dispose(); }
    return own;
  }
  /** The graphics were lost and are back: the far trees' pictures are taken again, and the shaders made as at the start of a run. */
  restored() { this.ready = this.asked = false; this.told = 0; this.pictures = null; this.met = new WeakSet(); this.rest = null; this.soon.again(); this.redraw(); }
  /** Has what's drawn once and kept drawn anew. */
  private redraw() { this.pressed.again(); this.plants['baked'] = ''; this.sunCasts(); this.casts.stale(); this.room?.stale(); this.glow.again(); this.kept.again(); this.rays?.again(); this.sky.clouds.again(); this.land.sea.again(); }
  /** What isn't there when a run starts, for `soon`, the likeliest first: a fire, camp, its rooms (sooner if you have one) and the medics. There's more of it once the models have come. */
  private coming(): Coming[] {
    const c = this.camp.mats, { wall, pack, floor, bough, heap, view, glint, rain, wick, haze, yard } = this.walls ??= new RoomMats(this.tex, this.casts.shade), room = [wall, ...(this.walls.logs ? [this.walls.logs] : []), pack, floor, bough, heap, view, glint, rain, wick, haze, yard], camp = [...Object.values(c.fire ?? {}), ...this.you.stuffs.all, ...Object.values(c.laid ?? {}), ...Object.values(c.gear ?? {}), ...Object.values(c.ice ?? {}), ...(c.tool ? [c.tool] : []), ...(c.logs ? [c.logs] : []), ...c.all];
    return [...(this.g.s.structures.some((st) => hasInterior(st.type)) ? [...room, ...camp] : [...camp, ...room]), ...this.animals.coming(), ...this.hunt.coming(), this.dazzle.coming, ...this.far.coming(), ...rideStuffs(), ...(modelReady('medic') ? [medic] : [])];
  }
  private get dazzle() { return this.lampGlow ??= new LampGlow(this.you.lamp); }
  private pxH = 900; private pxFov = 56;
  private dead = false;
  private timers = new Set<number>();
  /** A timeout that's cancelled with the run (#131). */
  private later(ms: number, fn: () => void) {
    const t = window.setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms);
    this.timers.add(t);
  }
  /** The More menu's "Graphics: fast". */
  private fast() { return view.canBeSharp && view.dpr === 1; }

  destroy() {
    if (!this.up) { this.dead = true; this.waiting(1); for (const o of Object.values(this)) if (o !== this.g && o !== this.ui && o !== this.renderer && typeof (o as { dispose?: unknown } | null)?.dispose === 'function') (o as { dispose(): void }).dispose(); if (this.tex) freeTextures(this.tex); freeModels(); freeFur(); freeSkins(); freeRides(); return; } // (only half there)
    // #131: nothing scheduled for this run may land after it's gone (a job finishing, the end card, the medic's words).
    this.dead = true;
    for (const t of this.timers) window.clearTimeout(t);
    this.timers.clear(); this.waiting(1);
    this.unbind?.();
    this.simmering?.(); this.simmering = null; hushChimney();
    this.visitDrone?.stop(); this.decoy?.drone?.stop(); this.stalk?.dispose(); this.stalk = null; this.unhunt?.();
    for (const e of this.medicWords.splice(0)) this.ui.addLog(e);
    this.tracks.save(); this.canopy?.dispose(); if (CANOPY.map.value === this.canopy) { CANOPY.map.value = null; CANOPY.k.value.z = 0; } this.mess.dispose(); this.room?.dispose(); this.soon.dispose(); this.walls?.dispose(); this.rides.stop(); this.high.stop();
    this.wade.dispose(); this.land.dispose(); this.kept.dispose(); this.rays?.dispose(); this.plants.dispose(); this.drifts.dispose(); this.camp.dispose(); this.hunt.dispose(); this.animals.dispose(); this.far.dispose(); this.pressed.dispose(); this.grooves.dispose(); this.marks.dispose(); this.contact.dispose(); this.glow.dispose(); this.shimmer.dispose(); this.brush.dispose(); this.puffs.dispose(); this.wild.dispose(); this.sparks.dispose(); this.smoke.dispose(); this.drips.dispose(); this.clumps.dispose(); this.rubs.dispose(); this.shafts.dispose(); this.beam.dispose(); this.lampGlow?.dispose(); this.casts.dispose(); this.you.dispose(); this.sky.dispose(); this.mirror.dispose(); this.painted.dispose();
    for (const o of [this.mark, this.pilot.mesh]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    freeTextures(this.tex); freeModels(); freeFur(); freeSkins(); freeRides();
  }

  // ---------- The map underfoot ----------

  private floor(x: number, y: number) { return this.bare(x, y) + this.drifts.at(x, y); }
  /** Where feet and hooves come down: on the bottom, where water stands in a bog. */
  private bed = (x: number, y: number) => this.floor(x, y) - this.land.pooled(x, y);
  /** The same with none of what the wind has banked up (#277): how a shelter keeps you out goes by that. */
  private bare(x: number, y: number) { return this.land.floor(x, y, this.g.lakeFrozen()); }
  /** The wind in what grows (wind.ts): the tops of a wood feel nearly all of it, whatever gets down to you. */
  private windOn(dt: number, open: number) {
    const k = this.sky, { ctx, enabled } = sound as unknown as { ctx: AudioContext | null; enabled: boolean };
    blowOn(U.time.value, { wind: k.air.wind * (0.8 + 0.25 * open), low: U.wind.value, hold: Math.max(clamp(U.snow.value * 1.3 - 0.3) * (1 - U.shed.value), 0.8 * U.rime.value), leaves: 1 - ease(4, 10, this.g.season), push: 1 + k.storm * (0.35 * k.gust - 0.2),
      me: this.me, calm: !!this.ui.cues?.reducedMotion, heard: ctx && enabled && ctx.state === 'running' ? { gust, now: ctx.currentTime } : null });
    drift(dt, FULL * WIND.blow.value.y * 0.7);
  }
  private exposure(): number { return this.expo[this.g.idx(this.g.tx, this.g.ty)] ?? 0.5; }
  exposureHere(): number { return this.exposure(); }
  /** How deep each place lies under the wood (canopy.ts), when its trees have changed. */
  private overhang() {
    const key = this.plants.woodsKey; if (key === this.overhung) return; this.overhung = key; const { world } = this.g, w = world.w * S, h = world.h * S, { spots, hidden } = this.plants, leaves = { full: 0.45, thin: 0.3, bare: 0.15 }[leafOn(this.g.season)];
    const all = function* (g: Game) { for (const p of spots.values()) if (isTree(p.o.type) && p.o.type !== 'snag' && g.amountOf(p.o) > 0 && !hidden.has(p.o.id)) { const spruce = p.o.type === 'spruce'; yield { x: p.x, z: p.z, h: p.s * (spruce ? 8.6 : 7.6), r: p.s * (spruce ? 1.5 : 1.7), thick: spruce ? 0.85 : leaves }; } };
    CANOPY.map.value = this.canopy = canopyMap(w, h, all(this.g), (x, z) => this.land.relief.at(x / S, z / S), this.canopy); CANOPY.k.value.x = 1 / w; CANOPY.k.value.y = 1 / h;
  }
  private overhung = ''; private canopy: THREE.DataTexture | null = null;
  /** Every tree with a crown to cut the light. */
  private *crowns() { for (const p of this.plants.spots.values()) if (isTree(p.o.type) && p.o.type !== 'snag' && this.g.amountOf(p.o) > 0 && !this.plants.hidden.has(p.o.id)) yield { x: p.x, z: p.z, h: p.s * (p.o.type === 'spruce' ? 8.6 : 7), r: p.s * (p.o.type === 'spruce' ? 2 : 1.6) }; }
  private treeOn(x: number, y: number): { x: number; z: number; h: number; /** Where the wind has pushed its trunk to, so high up. */ leans(h: number): { x: number; z: number } } | null {
    const g = this.g;
    if (!g.inBounds(x, y)) return null;
    for (const o of g.objIndex.get(g.idx(x, y)) ?? []) if (isTree(o.type) && g.amountOf(o) > 0 && !this.plants.hidden.has(o.id)) { const sp = this.plants.spots.get(o.id)!; return { x: sp.x, z: sp.z, h: sp.s * (o.type === 'spruce' ? 8.6 : o.type === 'birch' ? 7.6 : 6), leans: (h) => leanAt(U.time.value, sp.x, sp.z, sp.s, h, { spruce: SPRUCE, birch: BIRCH, snag: SNAG }[o.type as 'spruce']) }; }
    return null;
  }
  private place() {
    const s = this.stalk?.place ?? this.g.s, G = this.gave, far = Math.hypot(s.x * S - this.me.x, s.y * S - this.me.z) > 3; this.me.set(s.x * S, this.floor(s.x, s.y) + this.land.eased(s.x, s.y), s.y * S);
    if (far || this.stalk || this.room || this.g.s.exit) { G.x = G.z = 0; this.coast.still(); } // (somewhere else all at once: the step you took for a job stays behind)
    this.own.copy(this.me); if (G.x || G.z) { this.own.x += G.x; this.own.z += G.z; this.own.y = this.floor(this.own.x / S, this.own.z / S) + this.land.eased(this.own.x / S, this.own.z / S); }
    this.own.y -= this.land.pooled(this.own.x / S, this.own.z / S);
  }

  /** Paths you've packed, slush under the snow, and ground worn bare round your camp. */
  private marksKey = '';
  private setMarks() {
    const g = this.g, key = `${g.day}|${Object.keys(g.s.trail ?? {}).length}|${Math.floor(g.s.minute / 60)}|${g.s.structures.length}|${this.tracks.wearRev}`;
    if (key === this.marksKey) return;
    this.marksKey = key;
    this.plants.shadeOf(this.land.shade);
    const snow = snowCover(g.season), slush = iceState(g.season) === 'solid' && snow >= OVERFLOW_SNOW;
    this.land.setMarks((put) => {
      for (const [k, n] of Object.entries(g.s.trail ?? {})) if (n >= TRAIL_PACKED) { const t = g.tileXY(Number(k)); put(t.x, t.y, 0, 0.7 + 0.1 * (n - TRAIL_PACKED)); }
      for (const k of this.far.trod()) { const t = g.tileXY(k); put(t.x, t.y, 0, 0.9); }
      if (slush) for (let y = 0; y < g.world.h; y++) for (let x = 0; x < g.world.w; x++) if (slushAt(g, x, y)) put(x, y, 1, 1);
      for (const st of g.s.structures) if (st.built && (st.type === 'campfire' || SHELTER_TYPES.includes(st.type))) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) put(st.x + x, st.y + y, 2, x || y ? 0.45 : 1);
      // #141: the routes you walk again and again, worn to bare earth (and packed snow) by your own feet.
      this.tracks.eachWorn((x, y, v) => put(x, y, 2, v * 0.8));
    });
  }

  // ---------- Looking and steering ----------

  private keys = new Set<string>();
  private touches = new Map<number, { x: number; y: number; x0: number; y0: number; t0: number; far: number; look: boolean }>();
  private pinch = 0;
  private unbind: (() => void) | null = null;
  private push = { x: 0, y: 0 };
  /**
   * The on-screen stick. The shared interface sets it as a direction over the map; it's kept as you
   * pushed it (right, down), so holding it while you look round with the other thumb steers you.
   */
  get stick() { return this.push; }
  set stick(v: { x: number; y: number }) {
    const c = Math.cos(look3d.yaw), s = Math.sin(look3d.yaw);
    this.push = this.pinch ? { x: 0, y: 0 } : { x: v.x * c + v.y * s, y: v.y * c - v.x * s };
  }

  private bindInput(cv: HTMLCanvasElement) {
    const ui = this.ui as unknown as { panel: string | null; closePanel(): void };
    const typing = (e: Event) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '');
    const down = (e: PointerEvent) => {
      if (this.skip) { this.skip(); e.stopPropagation(); return; }
      if (e.pointerType === 'mouse' && e.button > 2) return;
      // #132: behind an open menu the view stays put (the menu's own buttons get the press).
      if (ui.panel && ui.panel !== 'actions') return;
      const touch = e.pointerType !== 'mouse', look = !touch || e.clientX > window.innerWidth * 0.5;
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, far: 0, look });
      // Two fingers on the looking side are a pinch, and so are two still ones on the walking side. A walking
      // thumb and a looking thumb never are, whichever went down first (#129, #134).
      const list = [...this.touches.values()];
      if (list.length === 2 && (list.every((t) => t.look) || list.every((t) => !t.look && t.far < 14))) { this.pinch = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y); this.push = { x: 0, y: 0 }; }
      if (!look) return; // the left half is the shared interface's walking stick
      if (ui.panel === 'actions') ui.closePanel();
      cv.setPointerCapture?.(e.pointerId);
      e.stopPropagation(); e.preventDefault();
    };
    // #129: the walking thumb is held by the shared stick (#game-host takes its pointer), so its moves never
    // reach the canvas; they're followed on the window too, or it looks still and a look with the other
    // thumb reads as a pinch. Each move counts once, whichever way it arrives.
    const seen = new WeakSet<PointerEvent>();
    const move = (e: PointerEvent) => {
      if (seen.has(e)) return;
      seen.add(e);
      const t = this.touches.get(e.pointerId);
      if (!t) return;
      const dx = e.clientX - t.x, dy = e.clientY - t.y;
      t.x = e.clientX; t.y = e.clientY; t.far = Math.max(t.far, Math.hypot(t.x - t.x0, t.y - t.y0));
      const list = [...this.touches.values()];
      if (this.pinch && list.length >= 2) { const d = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y); this.zoom(this.pinch / Math.max(20, d)); this.pinch = Math.max(20, d); return; }
      if (t.look && (t.far >= SLOP || e.pointerType === 'mouse' && t.far > 4)) this.turn(dx * (e.pointerType === 'mouse' ? 0.0052 : 0.0068), dy * 0.0045);
      if (t.look) e.stopPropagation();
    };
    const up = (e: PointerEvent) => {
      const t = this.touches.get(e.pointerId);
      if (!t) return;
      this.touches.delete(e.pointerId);
      const pinched = this.pinch > 0;
      if (this.touches.size < 2) this.pinch = 0;
      if (!t.look) return;
      e.stopPropagation();
      if (e.type === 'pointerup' && !pinched && t.far < SLOP && e.timeStamp - t.t0 < TAP_MS && (e.pointerType !== 'mouse' || e.button === 0)) this.tapAt(e.clientX, e.clientY);
    };
    // The page itself never scrolls behind the game; with a menu open the view doesn't zoom either (#132).
    const wheel = (e: WheelEvent) => { e.preventDefault(); if (!this.ui.paused()) this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016)); };
    const menu = (e: Event) => e.preventDefault();
    const kd = (e: KeyboardEvent) => { if (this.skip) { this.skip(); return; } if (!typing(e) && !e.ctrlKey && !e.metaKey && !e.altKey) this.keys.add(e.key.toLowerCase()); };
    const ku = (e: KeyboardEvent) => { this.keys.delete(e.key.toLowerCase()); };
    const blur = () => { this.keys.clear(); this.touches.clear(); this.pinch = 0; };
    // (The canvas is kept for the next run, so what listens on it has to be let go as well: a run that's over would answer the next one's taps.)
    const off = new AbortController(), signal = off.signal;
    cv.addEventListener('pointerdown', down, { signal }); cv.addEventListener('pointermove', move, { signal }); cv.addEventListener('pointerup', up, { signal }); cv.addEventListener('pointercancel', up, { signal });
    cv.addEventListener('wheel', wheel, { passive: false, signal }); cv.addEventListener('contextmenu', menu, { signal });
    // A finger that slides off the canvas on to a button still has to come up.
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); window.addEventListener('pointermove', move);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur);
    this.unbind = () => { off.abort(); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur); };
  }
  private turn(dx: number, dy: number) {
    this.cam.lookAt = this.now;
    if (this.room) { this.room.turn(dx, dy); return; }
    this.cam.yaw += dx; this.cam.pitch = clamp(this.cam.pitch + dy, -0.35, 1.25);
  }
  private zoom(k: number) { if (this.room) this.room.zoom(k); else this.cam.dist = clamp(this.cam.dist * k, 2.4, 15); }

  /** Which way you're pushing, over the map, and how hard. */
  private moveInput(): { mx: number; my: number; throttle: number } {
    const k = this.keys, held = (...n: string[]) => n.some((x) => k.has(x));
    const f = (held('w', 'arrowup') ? 1 : 0) - (held('s', 'arrowdown') ? 1 : 0), r = (held('d') ? 1 : 0) - (held('a') ? 1 : 0);
    let mx = 0, my = 0, throttle = 1;
    if (f || r) { const c = Math.cos(look3d.yaw), s = Math.sin(look3d.yaw); mx = s * f + c * r; my = -c * f + s * r; }
    else if (this.push.x || this.push.y) { const c = Math.cos(look3d.yaw), s = Math.sin(look3d.yaw), p = this.push; mx = p.x * c - p.y * s; my = p.x * s + p.y * c; throttle = clamp(Math.hypot(mx, my), 0.35, 1); }
    if (mx || my) { this.cancelGoal(); return { mx, my, throttle }; }
    if (this.goal) { const s = this.g.s, d = steer({ x: s.x, y: s.y }, this.goal.path); if (d) { mx = d.x; my = d.y; } }
    return { mx, my, throttle };
  }

  /** Trunks, rocks, fires and walls: the way you're pushing bends round them. */
  private solidsNear(out: { x: number; z: number; r: number }[], at: { x: number; y: number; z: number } = this.own) {
    const g = this.g; out.length = 0;
    for (let y = g.ty - 1; y <= g.ty + 1; y++) for (let x = g.tx - 1; x <= g.tx + 1; x++) {
      if (!g.inBounds(x, y)) continue;
      for (const o of g.objIndex.get(g.idx(x, y)) ?? []) {
        if (this.plants.hidden.has(o.id) || (g.amountOf(o) <= 0 && !isTree(o.type))) continue;
        const r = isTree(o.type) ? 0.26 : o.type === 'rocks' ? 0.62 : 0;
        if (r) { const sp = this.plants.spots.get(o.id)!; out.push({ x: sp.x, z: sp.z, r: r * sp.s }); }
      }
    }
    for (const c of this.camp.solids) if (Math.hypot(c.x - at.x, c.z - at.z) < c.r + 2) out.push(c);
    // A shelter's walls, square at the corners: they're drawn whole now (./eye.ts), so there's no walking through them.
    for (const c of this.camp.hulls) { const w = wallBy(c, at.x, at.z, at.y - this.drifts.at(at.x / S, at.z / S) - c.y); if (Math.hypot(w.x - at.x, w.z - at.z) < w.r + 2) out.push(w); }
  }
  private near: { x: number; z: number; r: number }[] = [];
  private avoid(mx: number, my: number): { x: number; y: number } {
    this.solidsNear(this.near, this.me); // (as the rules have you, wherever you're drawn)
    let l = Math.hypot(mx, my) || 1, x = mx / l, y = my / l;
    for (let pass = 0; pass < 2; pass++) for (const c of this.near) {
      const dx = this.g.s.x * S - c.x, dz = this.g.s.y * S - c.z, d = Math.hypot(dx, dz) || 0.01, gap = d - c.r - 0.27;
      if (gap > 0.18) continue;
      const nx = dx / d, nz = dz / d, into = -(x * nx + y * nz);
      if (into > 0) {
        // Slide round it, on whichever side you're already leaning to.
        const side = x * -nz + y * nx >= 0 ? 1 : -1;
        x += nx * into; y += nz * into;
        if (Math.hypot(x, y) < 0.35) { x += -nz * side * 0.7; y += nx * side * 0.7; }
      }
      if (gap < 0) { x += nx * Math.min(1, -gap * 5); y += nz * Math.min(1, -gap * 5); }
    }
    l = Math.hypot(x, y);
    return l > 0.05 ? { x: x / l, y: y / l } : { x: 0, y: 0 };
  }

  // ---------- Tapping things ----------

  private ray = new THREE.Raycaster();
  private sightKey = ''; private sightFn: (x: number, y: number) => boolean = () => false;
  private canSee(x: number, y: number): boolean {
    const g = this.g, c = g.sightCond(), key = `${g.tx},${g.ty},${Math.floor(g.s.minute / 60)},${c.weather},${c.fires.length},${c.dark < 0.5}`;
    if (key !== this.sightKey) { this.sightKey = key; this.sightFn = tapSees(g, sightNow(g)); }
    return this.sightFn(x, y);
  }
  /** Where the ray meets the ground or ice: its distance and the point in tiles. */
  private groundHit(o: THREE.Vector3, d: THREE.Vector3): { t: number; at: Pt } | null {
    const w = this.g.world, over = (t: number) => { const x = (o.x + d.x * t) / S, y = (o.z + d.z * t) / S; if (x < 0 || y < 0 || x >= w.w || y >= w.h) return 1; return o.y + d.y * t - Math.max(this.floor(x, y), 0); };
    let a = 0;
    for (let t = 0.3; t < 130; t += 0.25 + t * 0.03) {
      if (over(t) <= 0) { let lo = a, hi = t; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (over(m) <= 0) hi = m; else lo = m; } return { t: hi, at: { x: (o.x + d.x * hi) / S, y: (o.z + d.z * hi) / S } }; }
      a = t;
    }
    return null;
  }
  /** How near a ray passes to an upright line: the gap between them and how far along the ray. */
  private static pass(o: THREE.Vector3, d: THREE.Vector3, x: number, y0: number, y1: number, z: number): { gap: number; t: number; y: number } {
    let best = { gap: 1e9, t: 0, y: y0 };
    const hh = d.x * d.x + d.z * d.z, tNear = hh > 1e-6 ? ((x - o.x) * d.x + (z - o.z) * d.z) / hh : 0;
    for (const t0 of [tNear, ...[y0, (y0 + y1) / 2, y1].map((y) => (x - o.x) * d.x + (y - o.y) * d.y + (z - o.z) * d.z)]) {
      const t = Math.max(0, t0), y = clamp(o.y + d.y * t, y0, y1), gap = Math.hypot(o.x + d.x * t - x, o.y + d.y * t - y, o.z + d.z * t - z);
      if (gap < best.gap) best = { gap, t, y };
    }
    return best;
  }
  private thingAt(cx: number, cy: number): Hit | null {
    const g = this.g, w = window.innerWidth, h = window.innerHeight;
    this.ray.setFromCamera(new THREE.Vector2(cx / w * 2 - 1, 1 - cy / h * 2), this.camera);
    const o = this.ray.ray.origin, d = this.ray.ray.direction, ground = this.groundHit(o, d), far = ground ? ground.t + 1.2 : 80;
    // A fingertip, in metres at one metre off.
    const finger = 20 * 2 * Math.tan(this.camera.fov * Math.PI / 360) / h;
    const me = World3D.pass(o, d, this.own.x, this.own.y, this.own.y + 1.75, this.own.z);
    if (me.gap < 0.3 + finger * me.t * 0.3) return { kind: 'me', id: 0, at: { x: g.s.x, y: g.s.y } };
    let best: { hit: Hit; score: number } | null = null, trunk = false, own: { hit: Hit; score: number } | null = null;
    const offer = (hit: Hit, p: { gap: number; t: number }, r: number, loose: number) => {
      if (p.t > far + r || p.t < 0.4) return;
      const slack = finger * p.t, off = p.gap - r;
      if (off > slack) return;
      // Nearest first; a near miss counts as further off, and so does a tap on a crown.
      const score = p.t + Math.max(0, off) / slack * 3 + loose;
      if (!best || score < best.score) { best = { hit, score }; trunk = off <= 0 && loose <= 0; }
      // Your own things under the finger, and not just near it.
      if (hit.kind === 'st' && off <= 0 && (!own || score < (own as { score: number }).score)) own = { hit, score };
    };
    const R = 24, eyeFront = 1.2;
    // Wood close to the eye, or between it and the player, is cut away on screen (kit.ts, `cut`): taps go through it too.
    const chest = new THREE.Vector3(this.own.x, this.own.y + 1.1, this.own.z).sub(o), chestAt = chest.clone().add(o), reach = chest.length(), at = new THREE.Vector3();
    // Foliage clears a wider way than wood (#138): a crown in that wider space is cut away for taps too.
    const cutAway = (t: number, wide = false) => {
      const c = cutMid(wide ? 'wide' : 'wood');
      if (t < c.eye) return true;
      const k = clamp(at.copy(d).multiplyScalar(t).dot(chest) / (reach * reach), 0, 1);
      return k < 0.985 && at.addScaledVector(chest, -k).length() < c.path;
    };
    for (let y = Math.max(0, g.ty - R); y <= Math.min(g.world.h - 1, g.ty + R); y++) for (let x = Math.max(0, g.tx - R); x <= Math.min(g.world.w - 1, g.tx + R); x++) {
      const list = g.objIndex.get(g.idx(x, y));
      if (!list) continue;
      for (const ob of list) {
        if (g.amountOf(ob) <= 0 || this.plants.hidden.has(ob.id) || (ob.type === 'mushroom' && g.day > 14)) continue;
        const sp = this.plants.spots.get(ob.id)!, tree = isTree(ob.type), tall = tree ? 7.5 * sp.s : ob.type === 'cattail' ? 1.6 : ob.type === 'bush' ? 0.85 : 0.45;
        const p = World3D.pass(o, d, sp.x, sp.y, sp.y + tall, sp.z);
        if (p.gap > 3 || p.t < eyeFront || (tree && (cutAway(p.t) || treeGone(sp.x, sp.z, o, chestAt))) || !this.canSee(x, y)) continue;
        const hit: Hit = { kind: 'obj', id: ob.id, at: { x: ob.x + 0.5, y: ob.y + 0.5 } };
        if (tree) { offer(hit, p, 0.22, 0); if (p.y > sp.y + 1.2 && (ob.type === 'snag' || !cutAway(p.t, true))) offer(hit, p, (ob.type === 'snag' ? 0.4 : 1.3) * (1 - (p.y - sp.y) / tall * 0.75), 2.5); }
        else {
          offer(hit, p, ob.type === 'rocks' ? 0.62 : ob.type === 'deadfall' ? 0.8 : ob.type === 'mushroom' ? 0.55 : 0.4, 0);
          const end = ob.type === 'deadfall' && fallenReady() && UPRIGHT[fallenAs(ob.id)]; // its roots in the air, or its stump
          if (end) offer(hit, World3D.pass(o, d, sp.x + Math.cos(sp.r) * end.x * sp.s, sp.y, sp.y + end.high * sp.s, sp.z - Math.sin(sp.r) * end.x * sp.s), end.r * sp.s, 0);
        }
      }
    }
    for (const t of this.camp.targets) if (t.kind === 'st' || this.canSee(Math.floor(t.at.x), Math.floor(t.at.y))) offer({ kind: t.kind, id: t.id, at: t.at }, World3D.pass(o, d, t.x, t.y0, t.y1, t.z), t.r, -0.4);
    // A tree in front takes the tap from the rack behind it only by its trunk: not by its boughs, nor by standing close to the finger.
    if (best) return (!trunk && own ? own : best as { hit: Hit }).hit;
    if (!ground) return null;
    const moss = this.mossAt(ground.at, finger * ground.t / S);
    return moss ?? { kind: 'spot', id: 0, at: ground.at };
  }
  private mossAt(p: Pt, finger: number): Hit | null {
    const g = this.g, w = g.world;
    if (mossShowing(groundLookFor(g.season).snow) < 0.3) return null;
    let best: { d: number; hit: Hit } | null = null;
    for (let y = Math.floor(p.y) - 1; y <= p.y + 1; y++) for (let x = Math.floor(p.x) - 1; x <= p.x + 1; x++) {
      if (!g.inBounds(x, y) || !this.canSee(x, y)) continue;
      const c = mossClump(w.tiles, w.w, w.h, w.seed, x, y, dampOf((a, b) => g.tileAt(a, b), x, y));
      if (!c) continue;
      const d = Math.hypot(p.x - c.x, p.y - c.y) / (c.r + finger);
      if (d <= 1 && (!best || d < best.d)) best = { d, hit: { kind: 'moss', id: g.idx(x, y), at: { x: c.x, y: c.y } } };
    }
    return best?.hit ?? null;
  }
  /** Whether that's the door of the cabin you're in (#245), the one thing you can tap in there. */
  private doorAt(cx: number, cy: number): boolean { return !!this.room?.doorAt(cx / window.innerWidth * 2 - 1, 1 - cy / window.innerHeight * 2, this.camera); }
  hoverAt(cx: number, cy: number): boolean {
    if (this.busy || this.g.s.exit || this.touches.size) return false;
    if (this.inside) return !this.ui.touring && this.doorAt(cx, cy);
    const t = this.thingAt(cx, cy);
    return !!t && t.kind !== 'spot';
  }
  tapAt(cx: number, cy: number) {
    if (!this.idle()) return;
    if (this.inside) { if (this.doorAt(cx, cy)) this.ui.doHere('door'); return; }
    const t = this.thingAt(cx, cy);
    this.cancelGoal();
    if (!t) return;
    if (t.kind === 'me') { this.ui.openFor(null); return; }
    this.head({ kind: t.kind, id: t.id, at: t.at }, true);
  }
  /** Nothing keeps you from doing something else just now: no job, no medics, no pause. */
  private idle(): boolean {
    const g = this.g;
    return !(this.busy || g.s.exit || this.ui.paused() || (g.atLimit() && !this.ui.touring) || this.medicHold());
  }
  /**
   * The round of your traps (owner, Dec 25): walk to a thing you know of, as a tap on it would, and tell
   * `then` how the walk ended instead of opening its menu. (`then` hears nothing unless you're off.)
   */
  goTo(kind: TapKind, id: number, at: Pt, then: (how: WalkEnd) => void): SetOff {
    if (this.inside || !this.idle()) return 'not now';
    this.cancelGoal();
    return this.head({ kind, id, at }, false, then) ? 'off' : 'no way';
  }
  /** Sets off for a thing or a spot (leadTo). True once you're on your way, or there already. `say`: tell the player why not. */
  private head(t: { kind: TapKind | 'spot'; id: number; at: Pt }, say: boolean, then?: (how: WalkEnd) => void): boolean {
    const g = this.g, toll = tapCost(g);
    // Round the trees and the camp, not through them.
    const dear = (x: number, y: number) => toll(x, y) + (this.treeOn(x, y) ? 1.6 : 0) + (this.camp.solids.some((c) => Math.hypot(c.x - (x + 0.5) * S, c.z - (y + 0.5) * S) < c.r + 0.7) || this.camp.hulls.some((c) => { const w = wallBy(c, (x + 0.5) * S, (y + 0.5) * S, this.bare(x + 0.5, y + 0.5) - c.y); return Math.hypot(w.x - (x + 0.5) * S, w.z - (y + 0.5) * S) < w.r + 0.7; }) ? 6 : 0);
    const to = leadTo(g, t, (x, y) => this.canSee(x, y), dear), word = typeof to === 'string' ? to : to?.word;
    if (say && word) this.ui.addLog({ minute: g.s.minute, text: word });
    if (!to || typeof to === 'string') return false;
    if (to.there) { if (then) then('there'); else this.openAt(to.kind, to.id); return true; }
    this.goal = { kind: to.kind, id: to.id, path: to.path, at: to.mark, last: { x: g.s.x, y: g.s.y }, still: 0, near: 1e9, slow: 0, then };
    this.mark.visible = true; this.mark.position.set(to.mark.x * S, this.floor(to.mark.x, to.mark.y) + 0.06, to.mark.y * S);
    return true;
  }
  private openAt(kind: TapKind | 'spot', id: number) { if (kind !== 'spot') this.ui.openFor({ kind, id }); }
  /** `how`: for whoever asked for the walk (goTo). You took the stick back, or the way was blocked. */
  cancelGoal(how: WalkEnd = 'dropped') {
    if (!this.goal) return;
    const then = this.goal.then;
    this.goal = null; this.mark.visible = false;
    then?.(how);
  }
  private followGoal(dt: number) {
    const g = this.g, q = this.goal!, { kind, id, then } = q;
    // (The water you tapped is reached at the bank the walk ends on, not at the first water you pass.)
    if (kind !== 'spot' && kind !== 'water' && inReach(g, kind, id)) {
      q.then = undefined; this.cancelGoal();
      if (then) then('there'); else this.openAt(kind, id);
      return;
    }
    const over = !q.path.length, held = this.medicHold();
    if (!over) {
      const moved = Math.hypot(g.s.x - q.last.x, g.s.y - q.last.y);
      q.last = { x: g.s.x, y: g.s.y };
      q.still = moved < 0.002 && !held ? q.still + dt : 0;
      // Going round and round without getting nearer the next step: it's blocked.
      const d = Math.hypot(q.path[0].x - g.s.x, q.path[0].y - g.s.y) + q.path.length * 2;
      if (d < q.near - 0.05) { q.near = d; q.slow = 0; } else if (!held) q.slow += dt;
      if (q.still <= 0.8 && q.slow <= 3.5) return;
    }
    this.cancelGoal('blocked');
    if (kind === 'water' && inReach(g, 'water', 0)) this.openAt('water', 0); // up against a trunk on the bank, say, with the water in reach all the same
    else if (over && kind !== 'spot' && !then) this.ui.openFor(null);
  }

  // ---------- Shelters ----------

  isBusy() { return this.busy; }
  enterable(): Structure | null { const st = this.g.shelterHere(); return st && hasInterior(st.type) ? st : null; }
  canEnter(id: number): boolean { return !this.inside && this.enterable()?.id === id; }
  enterShelter() {
    const st = this.enterable();
    if (!st || this.inside || this.g.s.exit) return;
    if (st.doorShut) door(false); // (you hear it fall to as it meets its frame)
    this.inside = st; this.push = { x: 0, y: 0 }; this.cancelGoal();
    this.room = new Room(this.g, st, this.camp.mats, this.tex, this.walls ??= new RoomMats(this.tex, this.casts.shade), this.camp.dirOf(st), () => this.camp.hearths.of(st.id)); this.room.setPx(this.pxH); this.room.heard = { spat: (k) => pop(k, 1.1), coughs: cough };
    this.room.scene.add(this.you.root);
    this.yaw = 0;
    this.ui.refresh();
  }
  leaveShelter() {
    if (!this.inside) return;
    const st = this.inside;
    this.inside = null; if (st.doorShut) door(true, 0.2); this.camp.fallsTo(st.id); // it falls to behind you
    this.scene.add(this.you.root); this.unseen(false); this.room?.dispose(); this.room = null;
    this.camera.fov = this.camera.aspect < 1 ? 68 : 56; this.camera.updateProjectionMatrix(); // as resize() has it; a room you stand in takes in more
    // Out you come, with the door behind you.
    const [dx, dy] = this.camp.dirOf(st); this.yaw = facing(-dx, -dy); this.cam.yaw = Math.atan2(-dx, dy);
    // The eye would be indoors there: it stands off to the nearest side with a clear view of you in the doorway.
    const at = [this.g.s.x * S, this.floor(this.g.s.x, this.g.s.y) + 1.5, this.g.s.y * S] as const;
    this.cam.yaw += openSide(about(this.camp.hulls, at, this.cam.dist), at, this.cam.yaw, this.cam.pitch, this.cam.dist); this.eye.fresh = true;
    this.ui.refresh();
  }
  toggleInside() { if (this.inside) this.leaveShelter(); else this.enterShelter(); }

  // ---------- Doing things ----------

  runAction(a: Action, after?: () => void) {
    if (this.busy || a.disabled || this.g.s.exit) return;
    this.busy = true; void loadActs(); this.plants.clearFelled();
    const g = this.g, deed = deedOf(a, g), lead = a.id === 'build-campfire' ? LAYING : 0, mine = a.st === undefined ? undefined : g.s.structures.find((o) => o.id === a.st), sp = a.obj === undefined ? undefined : this.plants.spots.get(a.obj);
    // A fire on your hearth is seen to from in there.
    const name = deed && !lead ? null : this.actOf(a, mine); if (!this.room && (deed || name && ACTS[name].fire) && mine?.type === 'campfire' && inHearth(g, mine) && this.enterable()) this.enterShelter();
    // And what can't be done in a debris hut has you out of it, and in again after.
    const back = this.room && this.inside && outOf(this.inside.type as Kind, a.id, name ? ACTS[name] : null, !!deed) ? this.inside : null; if (back) this.leaveShelter();
    const pt = a.target ? this.workSpot(a) : jobSpot(g, a.id, this.camp.frameAt, (n) => this.camp.pile(n as 'wood')) ?? (a.id === 'build-campfire' ? this.camp.layFire(this.yaw) : a.id === 'smoke' ? null : this.camp.fireAt(a.st)), tree = a.target && (a.id === 'fell' || a.id === 'snag') ? (g.objIndex.get(g.idx(a.target.x, a.target.y)) ?? []).find((o) => isTree(o.type) && g.amountOf(o) > 0) : undefined;
    // What it's shown as, and the few steps to where it's done.
    const act = name ? ACTS[name] : null, stem = sp && isTree(sp.o.type) ? this.plants.trunkAt(sp, act?.spot?.[1] ?? 1) : null, doing = act && begin(name!, act, lead || clamp(a.minutes * 22, 500, 3200), stem?.r);
    const T: Task = this.task = { id: a.id, tool: a.tool, pose: workFor(a.id, a.tool)?.pose ?? 'bend', edge: g.s.gear.edge, icy: false, act: null, way: null, at: stem ?? (pt ? { x: pt.x * S, z: pt.y * S, r: (pt as JobSpot).r ?? 0, sides: (pt as JobSpot).turn === undefined ? this.bellyOf(a.id) : [(pt as JobSpot).turn!], turns: name?.startsWith('pot-') ? this.byPot(mine!) : undefined } : this.room ? null : this.aimFor(a)), round: 0, tree: stem ? sp : undefined, face: null, side: 0, pack: !!doing && packOff(doing) };
    const wait = this.setOff(T, deed ? [0, 0, -AWAY[deed]] : act?.spot, act), t0 = performance.now() + wait, real = wait + (deed ? lead + LASTS[deed] : doing ? lastsFor(doing) : clamp(a.minutes * 22, 500, 3200));
    this.left = null; this.you.tidy(); if (doing) T.act = { doing, t0, last: -1 }; if (doing && !T.way && !T.at && !this.room) T.face = this.sideOn(T, TURNED);
    this.ui.showProgress(a.label, a.minutes, real);
    if (a.id === 'sleep') this.later(real - (this.room ? 600 : 1100), () => { this.cam.fadeTo = 0; });
    if (a.id === 'smoke') { const n = (k: string) => g.count(k); this.camp.smoking = { fish: n('fish_raw') + n('fish_cooked'), meat: n('meat_raw') + n('meat_cooked') }; this.camp.strung(0); }
    const off = steamOff(a.id); if (off) { if (this.room) this.room.steaming = true; else this.camp.steaming = off; }
    this.camp.smudging = a.id === 'cure'; this.doing = deed ? { it: new Doing(deed, g, LASTS[deed]), wait: wait + lead } : null;
    const hunt = handsOn(a.id) && beastsReady();
    if (hunt) this.later(real - 260, () => { this.cam.fadeTo = 0; }); // hours in the woods, and not here
    let lay: ReturnType<Tracks['drag']['before']>;
    const finish = () => {
      this.tracks.drag.after(a.id, lay); this.plants.touch(); this.camp.refresh();
      this.cam.fadeTo = 1; this.busy = false;
      this.ui.hideProgress(); this.ui.save(); if (back && !this.room && this.enterable()?.id === back.id) this.enterShelter(); this.ui.refresh(); this.room?.refresh();
      after?.();
    };
    // #279: what's in the pot or pan is heard for as long as you're at it.
    begun(a, g, real / 1000, doing ? 'own' : null, act ? saysOf(act) : []);
    // A door from outside goes with your hand, and is heard as it leaves its frame or meets it.
    if (doing && a.id === 'shoulder' && !this.room) this.later(wait + 0.5 * doing.into, () => this.camp.away('load')); // it's on its way up to your back
    const leaf = !!doing && a.id === 'door' && !this.room && !!mine; if (leaf) { const shut = !mine.doorShut, at = wait + doing.into + (shut ? 0.3 : 0.35) * act!.beat; this.later(at, () => this.camp.swing(mine.id, shut)); this.later(at + (shut ? 320 : 0), () => door(shut)); }
    const icy = begins(a.id, g); T.icy = !!icy.cut; if (icy.clunk) clunk(icy.clunk === 'pot' ? 3 : 2, icy.clunk === 'pot'); // #294
    const pot = onTheFire(a.id, (k) => g.has(k)), f = pot && g.s.structures.find((o) => o.id === a.st), holes = openHoles(g);
    this.simmering = pot && f ? simmer(pot, underFire(f.fuel, f.coals ?? 0, Math.hypot(f.x + 0.5 - g.s.x, f.y + 0.5 - g.s.y)), real / 1000) : null;
    this.later(real, () => {
      this.hits(); this.simmering?.(); this.simmering = null; this.left = this.task; this.task = null; this.doing = null; if (this.room) this.room.doing = { sweep: 0, snow: 0, ash: 0 }; this.camp.smoking = null; this.camp.steaming = false; if (a.id === 'shoulder') this.camp.away(null); if (this.room) this.room.steaming = false;
      const had = tree ? g.amountOf(tree) : 0, fish = g.count('fish_raw'); lay = this.tracks.drag.before(); this.camp.smudging = false;
      const heft = g.s.heft;
      if (hunt) { g.stalk(a); if (g.s.quarry && !g.s.exit) { this.ui.save(); this.meet(finish); return; } } else a.run();
      if (doing) doing.got = g.count('fish_raw') > fish;
      this.loadHeard(a.id, heft, !!act);
      if (a.id === 'door' && !this.room && !leaf) door(!!g.shelterHere()?.doorShut); // (from inside you hear it as it meets its frame, or leaves it)
      if (brokeThrough(a.id, g, holes)) slosh();
      if (tree && had > 0 && g.amountOf(tree) <= 0) treeDown({ x: tree.x + 0.5, y: tree.y + 0.5 }, this.plants.fell(tree, this.own.x, this.own.z, this.mindful()));
      finish();
    });
  }
  // #293, #294: a load going up or coming down, and what's frozen.
  private loadHeard(id: string, was: 'gear' | 'wood' | undefined, shown = false) { const e = ends(id, this.g, was); if (e?.up && !shown) takeUp(e.wood); if (e?.down) { if (!shown) letDown(e.wood); if (e.clunk) this.later(130, () => clunk(3)); } this.placed = !!this.g.s.at; }
  /** When your tooth last let you know of itself, and how full you were a moment ago. */
  private sore = -1e9; private fed = -1;
  private chewed(text: string) { const b = bites(text); if (b === 'gnaw') gnaw(); if (b === 'tooth') { gnaw(); tooth(); this.sore = performance.now() + 600; } }
  /** What you carry, how far it bends you as it's seen (it comes on and off over a moment), and your breath under it. The step, the prints and the figure all go by the same. */
  private bears: Bearing = { load: 0, pack: 0.3, logs: [] }; private laden = 0; private placed = true; private labour = new Labour();
  private carry(dt: number) {
    const g = this.g, v = g.s.survivor, had = this.bears; this.bears = bearing(g);
    // Come up to your own things with a load on you, you let it down among them.
    if (g.s.at && !this.placed && this.laden > 0.25 && !this.busy) { letDown(had.logs.length > 0); if (!had.logs.length && hard(g)) this.later(130, () => clunk(2)); } this.placed = !!g.s.at;
    this.laden += (this.bears.load - this.laden) * Math.min(1, dt * 2.6); if (Math.abs(this.bears.load - this.laden) < 0.003) this.laden = this.bears.load;
    this.labour.update(dt, this.laden, this.walking && !g.s.exit); rime(g, dt);
    // Eating on a cracked tooth.
    if (this.fed >= 0 && v.stomach > this.fed + 15 && (g.s.toothMin ?? 0) > 0 && this.now - this.sore > 2500) { this.sore = this.now; wince(); }
    this.fed = v.stomach;
  }
  /** A light being struck, or a chimney seen to (deeds.ts): in `wait` ms, once you're there and what's to burn is laid. Sparks light the snow for a moment (`flash`). */
  private doing: { it: Doing; wait: number } | null = null; private flash = 0; private readonly gave = { x: 0, z: 0 };
  private tend(ms: number) {
    const D = this.doing, R = this.room; if (!D || (D.wait -= ms) > 0) return;
    const at: Place = R ? { puffs: R.smoke, sparks: R.sparks, light: 0.12 + 0.7 * Math.min(1, R.bright < 0 ? 1 : R.bright) * (1 - 0.85 * R.dark), flash: (k) => { R.flash = Math.max(R.flash, k); }, douse: (k) => R.douse(k) } : { puffs: this.puffs, sparks: this.sparks, light: mix(1, 0.5, this.sky.dark), flash: (k) => { this.flash = Math.max(this.flash, k); }, douse() {} };
    D.it.update(ms, this.you.root, at); if (R) R.doing = D.it.mouth;
  }
  /** Sets you on your way to where a job is done, if it's done at something: how long till you can begin, ms. `spot`: where the work is to be from between your feet. */
  private setOff(T: Task, spot: readonly [number, number, number] | undefined, act: Act | null): number {
    const R = this.room, W = reach(spot ?? [0, 0, -1], act?.toward, T.at?.r); T.round = W.round;
    let to: { x: number; z: number; yaw: number } | null = null, by: Aim['by'] = null; const here = R ? { ...R.pos, yaw: this.yaw } : { x: this.own.x, z: this.own.z, yaw: this.yaw };
    if (R) { T.at = null; if (spot || act) to = R.placeFor(T.id, act, W); } else if (T.at && spot) {
      const g = this.g, A = T.at, near: Aim[] = []; this.solidsNear(near);
      const free = (x: number, z: number) => g.canWalk(Math.floor(x / S), Math.floor(z / S)) && Math.abs(this.floor(x / S, z / S) - this.own.y) < 0.75 && !near.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.2 && Math.hypot(c.x - A.x, c.z - A.z) > c.r + 0.15);
      if (Math.hypot(A.x - here.x, A.z - here.z) < 5) to = standFor(here, A, W, free);
      // (A trunk or a kill you're at yourself isn't in your own way.)
      if (to && !(by = A.by ?? null)) { const q = round(here, to, near.filter((c) => Math.hypot(c.x - A.x, c.z - A.z) > 0.15 || c.r < W.far - 0.1), free); if (q === 'shut') to = null; else by = q; }
    }
    if (!to) return !R && this.coast.rolling > 0.8 ? 400 : 0; // (time to come to a stand)
    const it = R ? R.wayTo(here, to) : new Way(here, to, by, this.coast.v); T.way = { it, t0: performance.now() }; return it.wait;
  }
  /** Something has come up. You aren't stopped dead by it, unless it's work for your hands where you are. */
  private pullUp(dt: number) { if (this.nearing) return; this.going.on = false; if (this.task?.way || this.g.s.exit || this.stalk || this.room || this.task && this.now >= (this.task.act?.t0 ?? Infinity)) { this.coast.still(); this.swing.still(); } else { this.aim(dt, false, null); this.glide(dt, 0, 0, false, 0, 0); } }
  /** Each frame: along that way, with a step for each stride of it; round to face the work; and the eye a little to one side, so that your own back isn't before it (unless you've just looked about, or asked for less motion). */
  private nearing = false;
  private approach(dt: number, still: boolean) {
    const T = this.task, W = T?.way, R = this.room, G = this.gave; this.nearing = false;
    if (T && W && !(this.now - W.t0 > W.it.ms + 60 && this.arrived)) {
      const p = W.it.at(this.now - W.t0); this.arrived = this.now - W.t0 >= W.it.ms;
      if (R) { R.pos.x = p.x; R.pos.z = p.z; } else { const o = this.sweep(T, W.it, this.now - W.t0, p); G.x = o.x - this.me.x; G.z = o.z - this.me.z; this.place(); }
      this.yaw += turnBy(this.yaw, p.yaw) * Math.min(1, dt * 11);
      if (W.it.walked && p.v > 0.35) {
        this.nearing = true; this.going.on = true; const t0 = this.now - W.t0, O = R ? R.at : this.me, o = R ? { x: O.x - p.x, z: O.z - p.z } : { x: 0, z: 0 };
        this.whither = () => SOON.map((t) => { const a = W.it.at(t0 + t * 1000), q = R ? a : { ...this.sweep(T, W.it, t0 + t * 1000, a), yaw: a.yaw }; return { x: q.x + o.x, z: q.z + o.z, yaw: q.yaw }; });
      } else this.going.on = false;
    } else {
      this.arrived = false;
      if (W) this.yaw += turnBy(this.yaw, W.it.to.yaw) * Math.min(1, dt * 12);
      else if (T?.at && !R) { const dx = T.at.x - this.own.x, dz = T.at.z - this.own.z; if (Math.hypot(dx, dz) > 0.25) this.yaw += turnBy(this.yaw, facing(dx, dz) - T.round) * Math.min(1, dt * 12); }
    }
    if (T && !this.nearing) this.going.on = false;
    const N = T ?? this.aside; if (N && N.face !== null && !W) this.yaw += turnBy(this.yaw, N.face) * Math.min(1, dt * 6.5);
    // The eye leans in a little to watch, and out again after.
    const low = N?.act?.doing.act.low, near = !still && !!N?.act && !this.nearing, C = this.cam, e = Math.min(1, dt * (near ? 2.4 : 1.3)); C.near += ((near ? 1 : 0) - C.near) * e; C.low += ((near && low ? low === 'stoop' ? 0.45 : 1 : 0) - C.low) * e;
    if (!T || !(W || T.at) || R || still || this.now - C.lookAt < 1400) return; // (a room's eye goes its own way: Room.watch)
    const c = C, yaw = W ? W.it.to.yaw : this.yaw, now = turnBy(-yaw, c.yaw);
    // To whichever side is nearer; but not to the side your pack stands on, if it needn't.
    if (!T.side) { const first = T.pack ? 1 : now > 0 ? 1 : -1, open = (s: number) => this.openTo(-yaw + s * SIDEWAYS); T.side = Math.abs(now) > SIDEWAYS && Math.abs(now) < BEYOND && now * first > 0 ? 9 : open(first) ? first : open(-first) ? -first : open(first * 0.6) ? first * 0.6 : open(first * -0.6) ? first * -0.6 : 9; }
    if (T.side < 9) { const off = turnBy(c.yaw, -yaw + T.side * (now * T.side > BEYOND - 0.35 ? BEYOND - 0.35 : SIDEWAYS)); if (Math.abs(off) < 2.4) c.yaw += off * Math.min(1, dt * 2.2); }
  }
  /** Where you are on that way with the speed you came with, but not into what you've come to. */
  private sweep(T: Task, it: Way, ms: number, p: { x: number; z: number }) {
    const o = it.swept(ms), q = { x: p.x + o.x, z: p.z + o.z }; if (!o.x && !o.z) return q;
    for (const c of T.at ? [...this.near, T.at] : this.near) { const dx = q.x - c.x, dz = q.z - c.z, d = Math.hypot(dx, dz) || 0.01, r = Math.min(c.r + 0.24, Math.hypot(p.x - c.x, p.z - c.z)); if (d < r) { q.x += dx / d * (r - d); q.z += dz / d * (r - d); } }
    return this.standable(q.x, q.z) ? q : { x: p.x, z: p.z };
  }
  /** Which way to turn for a job that's done wherever you are: side-on to the eye or a little more, so that your hands are seen and not your back, by as little as will do it; and with your pack off, so that you're between it and the eye and not behind it. */
  private sideOn(T: Task, by: number): number {
    const c = this.cam, now = turnBy(-this.yaw, c.yaw), side = T.pack ? 1 : now < 0 ? -1 : 1;
    return now * side >= by - 0.5 && now * side < 2.6 ? this.yaw : side * by - c.yaw;
  }
  /** What a job is shown as. */
  private actOf(a: { id: string; tool?: string; label?: string; item?: string }, st?: Structure) {
    const g = this.g; return actFor({ id: a.id, tool: a.tool, label: a.label, item: a.item, has: (k) => g.has(k) || g.count(k) > 0, inside: !!this.room, hole: g.iceHoleNear(), frozen: st?.type === 'gillnet' && g.netFrozen(st), load: lifting(g, a.id) });
  }
  /** The way you face at an outdoor fire to have its pot under your hands, where acts/hearth.ts looks for it. */
  private byPot(st: Structure) { const p = this.camp.potAt(st), f = this.camp.fireAt(st.id); return p && f ? [Math.atan2(p.x - f.x * S, p.z - f.y * S) - Math.atan2(0.66, -0.19)] : undefined; }
  /** A kill is worked on from its belly side. */
  private bellyOf(id: string) { const c = this.g.s.carcass; if (!c || id !== 'dress' && id !== 'skin') return undefined; const a = lieOf(c.x, c.y); return [Math.atan2(Math.cos(a), -Math.sin(a))]; }
  private arrived = false;
  /** What a hunt leaves about you (hunt3d.ts). */
  private hunt!: HuntLook;
  /** Takes the pot or pan off again (noises.ts). */
  private simmering: (() => void) | null = null;
  private unhunt: (() => void) | null = null;
  /** The preview page's practice hunts (range.ts): straight to the animal that's been put in front of you. */
  trial(after: () => void) { this.introDue = false; this.busy = true; this.meet(() => { this.stalk = null; this.cam.fadeTo = 1; after(); }); }
  /** An animal has shown: you see it through your own eyes, somewhere in the woods round about, and the shot is yours. */
  private meet(finish: () => void) {
    const g = this.g, hud = this.renderer.domElement.closest('.hud') as HTMLElement, keep = { yaw: this.cam.yaw, hidden: this.plants.hidden, clear: this.plants.clear };
    this.ui.hideProgress(); this.leaveShelter(); this.cancelGoal(); this.touches.clear(); this.keys.clear(); this.push = { x: 0, y: 0 };
    const place = findPlace(g, g.s.quarry!, this.plants.spots.values(), (x, y) => Math.max(0, this.floor(x, y)), Math.random);
    const over = (shot: Parameters<Game['loose']>[0]) => {
      if (!this.unhunt) return;
      this.unhunt(); this.unhunt = null;
      this.stalk?.dispose(); this.stalk = null;
      this.plants.hidden = keep.hidden; this.plants.clear = keep.clear; this.cam.yaw = keep.yaw; this.yaw = -keep.yaw; this.cam.fade = 0;
      this.resize(window.innerWidth, window.innerHeight); this.place(); this.cam.y = this.me.y;
      this.hunt.loosed(() => g.loose(shot)); // you hear it if the arrow broke (#290)
      finish();
    };
    // A shot that's away stands, even if you put the phone down before you see it land.
    const hide = () => { if (document.hidden && this.stalk?.shot) over(this.stalk.shot); };
    document.addEventListener('visibilitychange', hide); window.addEventListener('pagehide', hide);
    this.unhunt = () => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', hide); hud.classList.remove('stalking'); };
    this.stalk = new Stalk(g, g.s.quarry!, place, {
      floor: (x, y) => Math.max(0, this.floor(x, y)), puffs: this.puffs, wet: (x, y) => [Tile.Water, Tile.Deep, Tile.Creek].includes(g.tileAt(Math.floor(x), Math.floor(y))),
      trunks: () => { const out: { x: number; z: number; r: number; wide: number }[] = []; for (const p of this.plants.spots.values()) if ((isTree(p.o.type) && g.amountOf(p.o) > 0 || p.o.type === 'rocks') && !this.plants.hidden.has(p.o.id) && Math.hypot(p.x - place.x * S, p.z - place.y * S) < 46) out.push({ x: p.x, z: p.z, r: (p.o.type === 'rocks' ? 0.7 : 0.2) * p.s, wide: p.o.type === 'spruce' ? 1.9 * p.s : 0 }); return out; },
      logs: () => [...this.plants.spots.values()].filter((p) => p.o.type === 'deadfall' && g.amountOf(p.o) > 0 && !this.plants.hidden.has(p.o.id) && Math.hypot(p.x - place.x * S, p.z - place.y * S) < 46).flatMap((p) => this.plants.lying(p)),
      again: (shot) => (this.hunt.loosed(() => g.loose(shot)) === 'again' ? g.s.quarry ?? null : null),
      done: (shot) => { this.cam.fadeTo = 0; this.later(shot || this.cam.fade < 0.5 ? 420 : 700, () => over(shot)); },
    }, hud, !!this.ui.cues?.reducedMotion);
    hud.classList.add('stalking');
    this.plants.hidden = new Set([...keep.hidden, ...place.hidden]); this.plants.clear = [...keep.clear, ...place.short]; this.plants.touch();
    this.scene.add(this.stalk.group); this.cam.yaw = place.yaw; this.yaw = -place.yaw; this.cam.fade = 0; this.cam.fadeTo = 1;
  }
  /** Where the thing you're working on really stands (tiles), to turn to it. */
  private workSpot(a: Action): Pt {
    const sp = a.obj !== undefined ? this.plants.spots.get(a.obj) : undefined;
    return sp ? { x: sp.x / S, y: sp.z / S } : { x: a.target!.x + 0.5, y: a.target!.y + 0.5 };
  }
  /** And for one that isn't: at one of your own structures (the nearest of its wall, or the thing itself), at a hole in the ice or the water's edge, at the kill, or where something new is to stand. Metres. */
  private aimFor(a: Action): Aim | null {
    const g = this.g, O = this.own, mid = (t: { x: number; y: number }, r = 0): Aim => ({ x: (t.x + 0.5) * S, z: (t.y + 0.5) * S, r }), st = a.st === undefined ? undefined : g.s.structures.find((o) => o.id === a.st), id = a.id, begun = id.startsWith('build-') ? id.slice(6) as Structure['type'] : null;
    const sp = a.obj === undefined ? undefined : this.plants.spots.get(a.obj); if (sp) return { x: sp.x, z: sp.z, r: BULK[sp.o.type] ?? 0.1 };
    // A shelter: at its wall, wherever that job's done; one that's only poles yet, or is only to be begun, from in front of where it stands.
    // What there's one place to do it from: at the edge of a door, by the peg of a cord over the roof, before the pole of a rack, or your wet things on their line.
    const E = id === 'door' && st ? this.camp.doorAt(st.id) : id === 'lash' && st ? this.camp.lashAt(st.id) : id === 'smoke' ? this.camp.rackAt(g.s.x, g.s.y) : id === 'back' ? this.camp.hungAt() : null, D = id === 'shoulder' ? this.camp.heapAt(g.s.x, g.s.y) : null; if (D) return { ...D, r: 0 }; if (E) return { x: E.x, z: E.z, r: 0, turns: [E.turn], ...(id === 'door' ? { from: { x: O.x, z: O.z } } : {}) };
    if (st && SHELTER_TYPES.includes(st.type) || begun && SHELTER_TYPES.includes(begun)) {
      const to = st ?? { id: g.s.nextStructId, type: begun!, x: g.tx, y: g.ty } as Structure, h = this.camp.hulls.find((o) => o.id === to.id); if (h) return workAt(h, O.x, O.z, id === 'door' || id === 'curtain');
      const [dx, dz] = this.camp.dirOf(to), p = mid(to); return { x: p.x + dx * 0.9, z: p.z + dz * 0.9, r: 0, from: { x: p.x - dx, z: p.z - dz } };
    }
    // A snare stands across the hare's run, and is seen to from before it or behind.
    if (st?.type === 'snare' || id === 'build-snare') { const t = st ?? { x: g.tx, y: g.ty }, on = this.camp.runway?.(t.x, t.y), turn = on?.turn ?? (st ? this.camp.turnOf(st) : null); return { ...(on ? { x: on.x, z: on.z, r: 0 } : mid(t)), sides: turn === null ? undefined : [turn, turn + Math.PI] }; }
    if (st?.type === 'gillnet' && !g.lakeFrozen()) return this.edgeOf(st, 0.12);
    if (st) return mid(st, { rack: 0.42, cache: 0.5, cairn: 0.3 }[st.type as string] ?? 0);
    const hole = g.holesInReach().map((h) => g.tileXY(h)).sort((p, q) => Math.hypot(p.x + 0.5 - g.s.x, p.y + 0.5 - g.s.y) - Math.hypot(q.x + 0.5 - g.s.x, q.y + 0.5 - g.s.y))[0];
    if (id === 'icehole' || ON_TILE.has(id)) return mid({ x: g.tx, y: g.ty }, { 'build-rack': 0.42, 'build-cache': 0.5, 'build-cairn': 0.3 }[id] ?? 0);
    if (hole && (AT_WATER.has(id) || id === 'rechip' || id === 'build-tipup')) return mid(hole);
    if (id === 'shorehole' || id === 'icetest') { const l = g.lakeNear() ?? g.waterNear(); return l && this.edgeOf(l, 0.35); }
    if (AT_WATER.has(id)) { const w = g.waterNear(); return w && this.edgeOf(w, 0.12); }
    const place = a.place && this.camp.targets.find((t) => t.kind === 'place' && t.id === (a.place === 'kill' ? PLACE_KILL : PLACE_LODGE)); return place ? { x: place.x, z: place.z, r: a.place === 'kill' ? 0.55 : 1.6 } : null;
  }
  /** Where the water (or its ice) begins, going from you to that tile, and `on` metres past its edge. */
  private edgeOf(t: { x: number; y: number }, on: number): Aim {
    const O = this.own, dx = (t.x + 0.5) * S - O.x, dz = (t.y + 0.5) * S - O.z, l = Math.hypot(dx, dz) || 1, wet = (d: number) => { const x = (O.x + dx / l * d) / S, y = (O.z + dz / l * d) / S; return isWater(this.g.tileAt(Math.floor(x), Math.floor(y))) && this.land.relief.at(x, y) < (this.g.tileAt(Math.floor(x), Math.floor(y)) === Tile.Creek ? this.land.relief.creekAt(x, y) : 0) - 0.03; };
    let d = 0; while (d < l && !wet(d)) d += 0.05;
    d = Math.min(l, d + on); return { x: O.x + dx / l * d, z: O.z + dz / l * d, r: 0 };
  }
  /** What's heard of a job as it goes, moment by moment, and what flies off the work. */
  private hits() {
    this.asides(); const T = this.task ?? this.aside ?? this.left, A = T?.act; this.far.sledAway = A?.doing.name === 'sled-lash' && this.now >= A.t0; if (!T || !A) return; // (the sled you lash is the one before you)
    const ms = this.now - A.t0, { act } = A.doing, at = this.contactAt; if (T === this.left && (this.walking || ms > lastsFor(A.doing) + act.out)) { this.left = null; return; }
    for (const b of beatsIn(A.doing, A.last, ms)) {
      const [x, y, z] = act.spot ?? [0, 0.9, -0.4]; if (b.chip) this.you.fist(b.chip, at); else from(this.you.root, x, y, z, at);
      if (T.tree && b.what === 'strike') this.jolt(T.tree, b.k ?? 1);
      foley({ what: b.what, job: T.id, tool: T.tool, edge: T.edge, k: b.k ?? 1, say: b.say, icy: T.icy, last: b.last, at: Math.hypot(at.x - this.you.root.position.x, at.z - this.you.root.position.z) < 1.5 * S ? null : { x: at.x / S, y: at.z / S } }); // (at your own hands it's you, not a place: that would ring off the trees every time)
      if (act.flies && (b.chip || (b.k ?? 1) > 0.35 && (b.what === 'strike' || b.what === 'dig' || T.pose === 'saw' && b.what === 'push'))) chips(this.room?.smoke ?? this.puffs, act.flies, at, this.you.root.position.x, this.you.root.position.z, b.k ?? 1, this.room ? 0.6 : mix(1, 0.32, this.sky.dark));
    }
    A.last = Math.max(A.last, ms);
  }
  private contactAt = new THREE.Vector3();
  /** What you've just had out of the pack (the game's own log of it has them all), shown once, unless it was a job of its own. */
  private known = -1; private had: { id: string; item?: string } | null = null;
  private asides() {
    const log = this.g.s.inputs ?? [], N = this.aside; if (this.known < 0 || this.known > log.length) this.known = log.length;
    if (N && (this.walking || this.task || this.now - N.act!.t0 > lastsFor(N.act!.doing))) { this.left = this.walking ? null : N; this.aside = null; }
    for (; this.known < log.length; this.known++) {
      const [k, item] = log[this.known] as [string, unknown], id = k === 'f' ? 'eat' : k === 'd' ? 'drink' : k === 'm' ? 'treat' : ''; if (id && !this.task && this.left?.id !== id) this.had = { id, item: typeof item === 'string' ? item : undefined };
    }
    const had = this.had; if (!had || this.ui.paused() && innerWidth < 900) return; // on a phone the pack lies over the picture: it's shown as you close it
    this.had = null; if (this.task || this.walking || this.stalk || this.g.s.exit) return;
    const name = this.actOf(had); if (!name) return;
    this.left = null; this.aside = { id: had.id, pose: 'bend', edge: 0, icy: false, act: { doing: begin(name, ACTS[name], 1300), t0: this.now, last: -1 }, way: null, at: null, round: 0, face: null, side: 0, pack: false }; if (!this.room) this.aside.face = this.sideOn(this.aside, ASIDE);
    begun({ id: had.id, label: had.item ? `Eat ${RESOURCES[had.item]?.name.toLowerCase()}` : had.id }, this.g, lastsFor(this.aside.act!.doing) / 1000, 'own', saysOf(ACTS[name]));
  }
  /** A blow goes up through the tree: it shivers, and snow comes off its boughs, or a few leaves in the fall. */
  private jolt(sp: Spot, k: number) {
    const R = this.you.root.position, snow = U.snow.value, any = () => Math.random() - 0.5, day = this.g.season; this.plants.struck(sp, sp.x - R.x, sp.z - R.z, k);
    if (sp.o.type === 'spruce' && snow > 0.2) for (let i = 0; i < 3; i++) { const h = this.plants.dripFrom(sp, this.camera.position, Math.random(), true); if (!h) break; if (i) this.powder(h.x, h.y, h.z, 0.5 * k); else this.clumps.let(h); }
    if (sp.o.type === 'birch' && day > 2 && day < 10) for (let i = 0; i < 4; i++) { const l = 0.6 + 0.4 * Math.random(), c = mix(1, 0.3, this.sky.dark) * l; this.puffs.add(sp.x + any() * 2.2, sp.y + 3 + Math.random() * 1.6, sp.z + any() * 2.2, any() * 0.7, -0.35, any() * 0.7, 2.6 + Math.random(), 0.05, 0.05, 1, [0.72 * c, 0.5 * c, 0.1 * c], 0.28); }
  }

  /** What a tree mustn't come down on: your shelters, fires and racks, and you. */
  private mindful(): { x: number; z: number; r: number }[] {
    return [...this.camp.solids, ...this.camp.hulls.map((h) => { const mid = (h.foot[1] + h.foot[2]) / 2; return { x: h.x + h.dx * mid, z: h.z + h.dz * mid, r: Math.max(h.foot[0], (h.foot[2] - h.foot[1]) / 2) + 0.3 }; }), { x: this.own.x, z: this.own.z, r: 0.5 }];
  }
  /** A felled tree on its way down (./felled.ts): splinters as the hinge tears, snow off the trees it brushes past, and what flies up where it lands. */
  private crash(e: Fell, o: WorldObject, way: number) {
    const light = mix(1, 0.3, this.sky.dark), snow = U.snow.value, any = (k: number) => (Math.random() - 0.5) * k, c = Math.cos(way), s = Math.sin(way);
    if (e.what === 'tears') {
      chips(this.puffs, 'wood', e.at, e.at.x + c, e.at.z + s, 0.8, light); let by: Spot | null = null, least = 2.6;
      for (const sp of this.plants.standing) if (isTree(sp.o.type) && sp.o !== o && this.g.amountOf(sp.o) > 0) { const x = sp.x - e.at.x, z = sp.z - e.at.z, on = x * c + z * s, off = Math.abs(x * s - z * c); if (on > 1.5 && on < 9 && off < least) { least = off; by = sp; } }
      if (by) this.jolt(by, 0.9); return;
    }
    const k = clamp(e.hard / 9) * clamp(0.35 + e.reach * 0.6); if (k < 0.08) return;
    if (snow > 0.15) for (const side of [-1, 1]) this.powder(e.at.x - s * side * e.reach * 0.7, e.at.y + 0.1, e.at.z + c * side * e.reach * 0.7, (0.35 + 0.75 * k) * ease(0.15, 0.5, snow));
    else for (let i = 0; i < 3 + 6 * k; i++) { const l = light * (0.7 + 0.5 * Math.random()), a = Math.random() * 6.283, r = e.reach * (0.5 + 0.6 * Math.random()), v = 0.5 + 1.4 * k * Math.random(); this.puffs.add(e.at.x + Math.cos(a) * r, e.at.y + 0.06, e.at.z + Math.sin(a) * r, Math.cos(a) * v, 0.5 + 1.3 * k * Math.random(), Math.sin(a) * v, 0.6 + 0.6 * Math.random(), 0.035, 0.03, 0.9, [0.34 * l, 0.27 * l, 0.15 * l], 4 + any(2)); }
  }

  // ---------- Rides: the drop-off, check-in visits, bush planes and the pickup ----------

  private introDue = false; private intro: { f: Depart; t: number } | null = null;
  private pick: { plan: Pickup; t: number } | null = null;
  private skip: (() => void) | null = null;
  private visit: { plan: Pickup; t: number } | null = null;
  private visitFor = 0; private visitDrone: Drone | null = null; private knocked = false; private medicWords: LogEntry[] = [];
  private decoy: { d: Decoy; you: Pt; t: number; drone: Drone | null } | null = null; private decoyFor = 0;
  private radio = { heard: 0, until: 0 };
  private portrait() { return window.innerHeight > window.innerWidth * 1.15; }

  private ground(): Site {
    const g = this.g, built = (x: number, y: number) => g.s.structures.some((st) => st.x === x && st.y === y) || this.camp.solids.some((c) => Math.hypot(c.x - (x + 0.5) * S, c.z - (y + 0.5) * S) < c.r + 1), on = (x: number, y: number) => (g.objIndex.get(g.idx(x, y)) ?? []).filter((o) => g.amountOf(o) > 0);
    return { w: g.world.w, h: g.world.h, tile: (x, y) => g.tileAt(x, y), blocked: (x, y) => on(x, y).length > 0 || built(x, y), tall: (x, y) => on(x, y).some((o) => isTree(o.type)) || built(x, y) };
  }

  /** The same ride, where there's room for one of its real size (depart.ts). */
  private roomy(p: Pickup) { return roomFor(this.ground(), p, (x, y) => this.floor(x, y), iceState(this.g.season) === 'solid', this.portrait()); }
  private startPickup() {
    const g = this.g, e = g.s.exit;
    if (!e) return;
    const you = { x: g.s.x, y: g.s.y }, v = this.visit;
    // Pulled at a check-in: the ride that came for it takes you, from wherever the visit had got to.
    const plan = v ? { ...v.plan, you, meet: meetAt(you, v.plan.stop), tone: toneFor(e.kind, e.reason) } : this.roomy(planPickup(this.ground(), you, g.season, e.kind, e.reason));
    const t0 = !v ? 0 : v.t < HEAR ? 0 : v.t < LANDED_AT ? LEAD + (v.t - HEAR) : LEAD + ARRIVE + Math.min(WALK, v.t - LANDED_AT);
    this.visitDrone?.stop(); this.visitDrone = null; this.visit = null;
    for (const w of this.medicWords.splice(0)) this.ui.addLog(w);
    this.radio.until = 0; this.intro = null; this.cancelGoal();
    this.pick = { plan, t: t0 }; this.rides.start(plan.ride, false);
    let ended = false;
    const end = () => { if (ended) return; ended = true; this.skip = null; sound.stopEngine(); this.ui.showEnd(); };
    this.pickEnd = end; this.skip = end;
    if (TOTAL - t0 > 0.5) sound.engine(plan.ride, TOTAL - t0);
    // A hidden tab stops drawing frames: the card still comes.
    this.later((TOTAL - t0 + 1.5) * 1000, end);
    this.yaw = facing(plan.stop.x - g.s.x, plan.stop.y - g.s.y);
  }
  private pickEnd: (() => void) | null = null;

  /** Which side of you a ride is heard from, the way you look now. */
  private side(p: Pt) { return aim(p.x - this.g.s.x, p.y - this.g.s.y, look3d.yaw + look3d.room).pan; }
  private stepRides(dt: number, vdt: number) {
    const g = this.g, s = g.s, now = performance.now(), you = { x: s.x, y: s.y };
    if (this.decoy) {
      const d = this.decoy; d.t += dt;
      if (d.t >= DECOY_SECS) { d.drone?.stop(); this.decoy = null; this.high.stop(); }
      else { this.high.pose(decoyAt(d.d, d.you, d.t), dt, 0, 42); const m = decoySound(d.d, you, d.t), p = decoyAt(d.d, d.you, d.t); d.drone?.set(m.gain, this.side(p), m.bright); }
    }
    if (this.pick) {
      const p = this.pick; p.t += dt;
      this.rides.pose(rideAt(p.plan, p.t), dt); this.rides.people(medicsAt(p.plan, p.t), dt, now); this.wash(dt, p.plan.ride);
      if (p.t >= TOTAL) { this.pickEnd?.(); this.pickEnd = null; }
      return;
    }
    if (this.visit) {
      const v = this.visit; v.t += vdt;
      if (v.t > MEET_AT && s.checkinAt === this.visitFor && s.minute < s.checkinAt) v.t = MEET_AT; // they stay by you until the rules have had their say
      const pose = visitRideAt(v.plan, v.t);
      this.rides.pose(pose, dt); this.rides.people(visitMedicsAt(v.plan, v.t, you), vdt, now, { ...you, k: lookOver(v.t) }); if (pose) this.wash(vdt, v.plan.ride);
      if (v.t >= MEET_AT) for (const w of this.medicWords.splice(0)) this.ui.addLog(w);
      if (this.inside && v.t >= MEET_AT - 0.8 && !this.knocked) { this.knocked = true; sound.doorKnock(); }
      if (this.inside && this.knocked && v.t >= MEET_AT - 0.1 && !this.busy) this.leaveShelter();
      const m = visitSound(v.plan, v.t, you); this.visitDrone?.set(m.gain, this.side(pose ?? (v.t < HEAR ? v.plan.from : v.plan.stop)), m.bright);
      if (v.t >= VISIT_TOTAL) { this.visit = null; this.rides.stop(); }
      return;
    }
    if (this.visitDrone) { this.visitDrone.stop(); this.visitDrone = null; }
    if (this.intro) {
      // It waits on the water while you read what the game's about.
      const i = this.intro; if (!i.t && this.ui.paused()) { this.rides.pose(i.f.up ? null : { ...departAt(i.f, 0)!, alt: 0 }, dt); return; }
      if (!i.t) sound.engine('plane', 14, true);
      i.t += dt; const p = departAt(i.f, i.t);
      // Its height is over the lake, and hills don't toss it about.
      if (p) this.rides.pose({ ...p, alt: Math.max(p.alt - Math.max(0, this.floor(p.x, p.y)), Math.min(p.alt, 8)) / 26 }, dt, -p.bank, 26);
      if (!p || i.t > 8 && !this.rides.seen(this.camera)) { this.intro = null; this.rides.stop(); }
      return;
    }
    if (s.exit || this.ui.touring) return;
    if (this.introDue && !this.inside) { this.introDue = false; this.intro = { f: departure(this.ground(), you, { x: Math.sin(this.cam.yaw), y: -Math.cos(this.cam.yaw) }), t: 0 }; this.rides.start('plane', true); return; }
    const at = s.checkinAt ?? 0;
    if (at && at !== this.visitFor && !medicsGrounded(g) && at - s.minute <= MEET_AT * GAME_MIN_PER_SEC) { this.startVisit(at, 0); return; }
    // Now and then a bush plane drones over without landing.
    const d = decoyOn(s.seed, g.day);
    if (!d || this.decoy || this.decoyFor === d.minute || s.minute < d.minute) return;
    this.decoyFor = d.minute;
    if (s.minute > d.minute + 20 || (s.checkinAt && Math.abs(s.checkinAt - d.minute) < 90)) return;
    this.high.start('plane'); this.decoy = { d, you, t: 0, drone: sound.drone('plane', 'decoy') };
  }
  private startVisit(at: number, t0: number) {
    const g = this.g;
    this.visitFor = at; this.knocked = false; this.intro = null;
    const plan = this.roomy(planVisit(this.ground(), { x: g.s.x, y: g.s.y }, g.season, this.portrait()));
    this.visit = { plan, t: t0 }; this.rides.start(plan.ride, false);
    this.visitDrone?.stop(); this.visitDrone = sound.drone(plan.ride, 'visit');
  }
  /** Do the medic's words wait for the medic to reach you? */
  private holdMedicWords(e: LogEntry): boolean {
    if (this.g.s.exit || this.pick) return false;
    if (this.visit) { if (this.visit.t >= MEET_AT) return false; this.medicWords.push(e); return true; }
    if (this.visitFor === e.minute) return false;
    // You slept through the engine, or were busy: they've landed and are walking over.
    this.startVisit(e.minute, LANDED_AT); this.medicWords.push(e);
    this.later((MEET_AT - LANDED_AT + 30) * 1000, () => { for (const w of this.medicWords.splice(0)) this.ui.addLog(w); });
    return true;
  }
  private medicHold(): boolean { const v = this.visit; return !!v && !this.inside && v.t >= MEET_AT - 0.4 && v.t < BACK_AT; }
  /** What's in the open water presses on it, and draws its waves (wake.ts): a craft, or else an animal, or your hands as you fill the pot. */
  private wakeFor: object | null = null; private dips = 0; private dip = new THREE.Vector3();
  private stirWater(r: THREE.WebGLRenderer, dt: number) {
    const sea = this.land.sea, W = sea.wake; if (!sea.on) return;
    const R = this.rides, f = R.float, plan = this.pick?.plan ?? this.visit?.plan, own = plan ?? this.intro?.f ?? null;
    if (f && own) {
      const way = (p: { x: number; y: number }) => ({ x: p.x * S, z: p.y * S }), mid = plan ? way({ x: mix(plan.stop.x, plan.from.x, 0.35), y: mix(plan.stop.y, plan.from.y, 0.35) }) : { x: R.at.x, z: R.at.z };
      if (this.wakeFor !== own) { // it was on its way here before it came into sight, or it has lain here a while
        this.wakeFor = own; const at = (ago: number): RidePose | null => { if (this.pick) { const t = this.pick.t - ago; return rideAt(plan!, t); } if (this.visit) return visitRideAt(plan!, this.visit.t - ago); return null; }, q = at(0), p0 = plan && way(plan.from), p1 = plan && way(plan.stop), long = p0 && p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : 0;
        const fast = long * 2 / ARRIVE, began = this.pick ? this.pick.t - LEAD : this.visit ? this.visit.t - HEAR : 0;
        W.before(r, plan ? began > 0.5 ? 3.5 : 1.1 : 1.6, (ago) => {
          const h = f.way, c = Math.cos(h), s = Math.sin(h); if (!plan) return presses(f.kind, R.at.x - c * ago * 2.4, R.at.z - s * ago * 2.4, h, 2.4);
          const t = began - ago, H = Math.atan2(p1!.z - p0!.z, p1!.x - p0!.x); if (t < 0) return presses(f.kind, p0!.x + Math.cos(H) * fast * t, p0!.z + Math.sin(H) * fast * t, H, fast);
          const p = at(ago) ?? q; return p ? presses(f.kind, p.x * S, p.y * S, p.heading, fast * clamp(1 - t / ARRIVE)) : [];
        }, mid);
      }
      W.press(presses(f.kind, R.at.x, R.at.z, f.way, f.v), true, mid); return;
    }
    if (!own) this.wakeFor = null;
    const swim = [...this.animals.swimming()]; if (swim.length) { W.press(swim, false, { x: swim[0].x, z: swim[0].z }); return; }
    const T = this.task; if (!T || !DIPS.has(T.id) || this.stalk || this.room) return;
    const deep = (x: number, z: number) => this.g.tileAt(Math.floor(x / S), Math.floor(z / S)) !== Tile.Creek && this.land.relief.at(x / S, z / S) < -0.03, all: Press[] = [];
    // Each hand, as it comes down to the water (its fist is a hand's length over its fingertips, and the bank it reaches from is often a little high).
    for (const side of ['L', 'R'] as const) { const p = this.you.fist(side, this.dip), k = clamp((0.3 - p.y) / 0.12); if (k > 0 && deep(p.x, p.z)) all.push({ x: p.x, z: p.z, way: 0, long: 0.09, wide: 0.09, deep: 0.08 * k }); }
    // And a line twitches, now and then, where it goes in.
    const at = T.id === 'fish' ? T.at : null; if (at && deep(at.x, at.z)) { this.dips += dt; const k = Math.exp(-(((this.dips % 5 - 0.5) / 0.07) ** 2)); if (k > 0.02) all.push({ x: at.x, z: at.z, way: 0, long: 0.08, wide: 0.08, deep: 0.05 * k }); }
    if (all.length) W.press(all, false, { x: all[0].x, z: all[0].z });
  }
  /** Spray off the water, or snow blown up by the rotor. */
  private wash(dt: number, ride: Pickup['ride']) {
    const p = this.rides.at, low = p.y - this.floor(p.x / S, p.z / S);
    if (low > 9 || Math.random() > dt * 26 || (ride === 'heli' && U.snow.value < 0.2)) return;
    const a = Math.random() * 6.28, r = ride === 'heli' ? 2 + Math.random() * 3 : 1;
    this.puffs.add(p.x + Math.cos(a) * r, this.floor(p.x / S, p.z / S) + 0.2, p.z + Math.sin(a) * r, Math.cos(a) * 3, 0.6, Math.sin(a) * 3, 1.6, 0.5, 2.4, 0.28, [0.85, 0.89, 0.94]);
  }

  // ---------- Each frame ----------

  private look(v = this.g.s.survivor) { return bodyLook(v, this.g.s.frostbite); }
  /** What has just cheered you: your spirits a moment ago, and till when it shows. */
  private glad = { was: -1, till: 0 };
  private needs(): Needs {
    const m = this.g.s.survivor.morale, G = this.glad;
    if (G.was >= 0 && m - G.was > 2.4) G.till = this.now + 5000; // a meal, a catch, a clear morning
    G.was = m;
    return needsOf(stateOf(this.g), this.now < G.till || (this.open > 0.5 && !this.room) ? 1 : 0);
  }
  private thirst = { next: 0, at: -1e9, rasp: false };

  frame(ms: number) {
    if (!this.land.whole && !this.rehearsing) for (const _ of this.land.cuts()); // (nobody waited for it: without it there are square holes in the ground)
    const g = this.g, s = g.s, dt = Math.min(ms, 100) / 1000, real = Math.min(ms, 500) / 1000, paused = this.ui.paused();
    this.now = performance.now();
    U.time.value += real;
    if (this.room && (!this.enterable() || this.enterable()!.id !== this.inside!.id)) this.leaveShelter();
    this.hits(); if (this.busy) this.tend(dt * 1000);
    this.stepRides(real, paused ? 0 : dt);
    const free = !(s.exit || this.busy || paused);
    if (free) this.play(dt, ms); else { this.walking = false; this.gain = 0; this.pullUp(dt); }
    // #130: the compass needle turns with the view (busy or not), not with the HUD's slow redraw.
    this.bearings();
    (this.ui as Ui & { compass?: () => void }).compass?.();
    this.radioCall(free);
    this.figure(real);
    if (this.stalk) { if (this.cam.fade > 0.6) this.stalk.start(); this.stalk.update(dt); }
    this.draw(real);
  }

  /** The stick steers by the view. In a room you stand in that's the room's own floor, and the compass still has to know where its door faces. */
  private bearings() {
    look3d.yaw = this.room ? this.room.spin.yaw : this.cam.yaw; look3d.room = 0;
    if (this.room) { const [dx, dy] = this.camp.dirOf(this.inside!); look3d.room = Math.atan2(dx, -dy); } // yaw 0 in there looks at the back wall
    const h = this.room?.walled ? this.room.fireside(0) : null; ears(this.g.s.x, this.g.s.y, h && { x: h.x - this.room!.pos.x, z: h.z - this.room!.pos.z });
  }

  /** You're up and about: walking, and time going by. */
  private play(dt: number, ms: number) {
    const g = this.g, s = g.s, hold = this.medicHold();
    this.bearings();
    if (this.keys.has('arrowleft')) this.turn(-dt * 2.1, 0);
    if (this.keys.has('arrowright')) this.turn(dt * 2.1, 0);
    let { mx, my, throttle } = hold ? { mx: 0, my: 0, throttle: 0 } : this.moveInput();
    if (this.room) {
      const on = !!(mx || my), wx = mx, wy = my; ({ mx, my, throttle } = this.momentum(mx, my, throttle, dt, false));
      const go = mx || my, A = this.along; this.walking = !!go; this.coast.still(); if (!go) { A.still(); this.aim(dt, on, null); }
      if (go) {
        const p = this.room.pos, x = p.x, z = p.z, out = this.room.walk(mx, my, throttle, dt), went = Math.hypot(p.x - x, p.z - z) / Math.max(dt, 0.001); A.step(dt, mx, my, p.x - x, p.z - z);
        const slid = A.turned && !A.held, gx = slid && on ? A.x : wx, gz = slid && on ? A.z : wy, l = Math.hypot(gx, gz) || 1; this.aim(dt, on, slid ? facing(A.x, A.z) : facing(mx, my));
        this.going.on = this.headway(dt, on, A.held ? 0 : went); const v = on ? went / Math.max(0.3, this.gain) : 0;
        const R = this.you.root;
        this.whither = () => { const q = this.swing.ahead(SOON, this.yaw, this.toward); return SOON.map((t, i) => ({ x: R.position.x + gx / l * v * t, z: R.position.z + gz / l * v * t, yaw: q[i] })); };
        if (out) this.leaveShelter();
      } else this.going.on = false;
      this.pass(dt, ms, false);
      return;
    }
    if (hold && this.visit) this.yaw += turnBy(this.yaw, facing(this.visit.plan.stop.x - s.x, this.visit.plan.stop.y - s.y)) * Math.min(1, dt * 5);
    const frozen = g.atLimit() && !this.ui.touring, on = !frozen && !!(mx || my), wx = mx, wy = my, x0 = s.x, y0 = s.y;
    ({ mx, my, throttle } = this.momentum(mx, my, throttle, dt, frozen));
    if ((mx || my) && !frozen) { const v = this.avoid(mx, my); mx = v.x; my = v.y; }
    const moving = !frozen && (mx !== 0 || my !== 0);
    if (moving) {
      const x = x0, y = y0, was = this.lastTile;
      this.lastTile = walkFrame(g, mx, my, throttle, dt, this.lastTile);
      if (this.lastTile !== was && was >= 0) { this.tracks.stepOn(g.tx, g.ty); this.setMarks(); }
      // The view swings round behind you as you go, unless you've just looked about.
      const way = Math.atan2(s.x - x, -(s.y - y)), off = turnBy(this.cam.yaw, way);
      if (Math.hypot(s.x - x, s.y - y) > 1e-4 && this.now - this.cam.lookAt > 1400 && Math.abs(off) < 2.2) { const by = off * Math.min(1, dt * 0.75 * throttle); if (this.openTo(this.cam.yaw + by)) this.cam.yaw += by; }
    }
    // Along what you can't get through: facing the way you go, not sideways with your feet crossing.
    const A = this.along; if (moving) A.step(dt, mx, my, (s.x - x0) * S, (s.y - y0) * S); else A.still();
    const slid = A.turned && !A.held;
    this.walking = moving; this.aim(dt, on, moving ? slid ? facing(A.x, A.z) : facing(mx, my) : null); this.glide(dt, (s.x - x0) * S, (s.y - y0) * S, on, slid && on ? A.x : wx, slid && on ? A.z : wy);
    if (this.goal) this.followGoal(dt);
    this.pass(dt, ms, moving);
  }
  /** You take a moment to get going, a half step to stop, and come round a turn in a curve. Walking to a tapped spot only eases in. */
  private momentum(mx: number, my: number, throttle: number, dt: number, frozen: boolean): { mx: number; my: number; throttle: number } {
    const h = this.heading, l = Math.hypot(mx, my), own = !this.goal;
    if (frozen || this.medicHold()) { this.gain = 0; return { mx, my, throttle }; }
    if (l) {
      let x = mx / l, y = my / l;
      if (own && this.gain > 0) {
        if (x * h.x + y * h.y < -0.3) this.gain = Math.min(this.gain, 0.45); // about face
        else { const k = 1 - Math.exp(-dt * 13); x = mix(h.x, x, k); y = mix(h.y, y, k); const n = Math.hypot(x, y) || 1; x /= n; y /= n; }
      }
      h.x = x; h.y = y; this.gain = Math.min(1, Math.max(0.3, this.gain) + dt / 0.28); this.eased = own ? throttle : 0;
      return { mx: x, my: y, throttle: throttle * this.gain };
    }
    this.gain = this.eased ? Math.max(0, this.gain - dt / 0.17) : 0;
    return this.gain > 0.05 ? { mx: h.x, my: h.y, throttle: this.eased * this.gain } : { mx: 0, my: 0, throttle: 0 };
  }
  private eased = 0;
  private pass(dt: number, ms: number, moving: boolean) {
    const g = this.g;
    this.minuteAcc += dt * GAME_MIN_PER_SEC; g.s.realMsPlayed += ms;
    if (this.minuteAcc >= 1) { const n = Math.floor(this.minuteAcc); this.minuteAcc -= n; g.realTick(n, moving); this.camp.refresh(); }
    this.saveAcc += dt;
    if (this.saveAcc > 10) { this.saveAcc = 0; this.ui.save(); }
  }
  // ---- Where you're drawn as you go (coast.ts), and what your legs are told of it (walker.ts). Looks only: the rules have you where they have you.
  private readonly coast = new Coast(); private readonly along = new Along(); private readonly swing = new Swing(); private toward = 0; private stuck = 0;
  private whither: Going['ahead'] = () => []; private readonly going: Going = { on: false, ahead: () => this.whither() };
  /** You come round to face the way you go, and have done with turning as you come to a stand. */
  private aim(dt: number, on: boolean, want: number | null) {
    if (want !== null) this.toward = want; else if (!on && this.coast.rolling < 0.05 && Math.abs(turnBy(this.yaw, this.toward)) < 0.05 || !this.you.walker.on) { this.toward = this.yaw; this.swing.still(); return; }
    this.yaw = this.swing.to(dt, this.yaw, this.toward);
  }
  /** Whether you're getting anywhere: up against something, you stand there. */
  private headway(dt: number, on: boolean, v: number) { this.stuck = !on || v > 0.05 ? 0 : this.stuck + dt; return on && this.stuck < 0.15; }
  /** The rules have moved you (dx, dz) metres; you mean to go (wx, wy). */
  private glide(dt: number, dx: number, dz: number, on: boolean, wx: number, wy: number) {
    const s = this.g.s, G = this.gave, C = this.coast, X = s.x * S, Z = s.y * S, q = this.goal, left = on && q ? this.toGo(q) : undefined;
    if (!on && !dx && !dz && !C.rolling) { this.going.on = false; return; }
    this.solidsNear(this.near); const r = Math.hypot(dx, dz), ahead = !on || !r || this.standable(X + dx / r, Z + dz / r) && !this.near.some((c) => Math.hypot(X + dx / r * 0.6 - c.x, Z + dz / r * 0.6 - c.z) < c.r + 0.5); // (room to come to a stand in; and pushing at what won't let you by is standing, too)
    C.step(dt, dx, dz, on && (this.stuck < 0.15 || this.along.held), G, (at, was) => this.clear(X, Z, at, was, dt, on), left, ahead);
    const go = this.going.on = this.headway(dt, on, this.along.held ? 0 : Math.hypot(dx, dz) / Math.max(dt, 0.001)), l = Math.hypot(wx, wy) || 1, v = go ? Math.max(C.led, this.you.walker.on ? 0 : Math.hypot(dx, dz) / Math.max(dt, 0.001)) / Math.max(0.3, this.gain) : 0;
    this.whither = () => { const at = C.ahead(SOON, G, wx / l * v, wy / l * v, go, left), y = this.swing.ahead(SOON, this.yaw, on ? facing(wx, wy) : this.toward); return at.map((a, i) => ({ x: X + G.x + a.x, z: Z + G.z + a.z, yaw: y[i] })); };
  }
  /** How far it is to where a tapped walk ends, metres: to that spot, or to within a step of a thing. */
  private toGo(q: Goal) {
    const s = this.g.s; if (q.kind !== 'spot') return Math.max(0, Math.hypot(q.at.x - s.x, q.at.y - s.y) * S - 1);
    let l = 0, x = s.x, y = s.y; for (const p of q.path) { l += Math.hypot(p.x - x, p.y - y); x = p.x; y = p.y; } return l * S;
  }
  /** Drawn where you couldn't stand: out of a trunk or a wall sideways; and not far into the water, or over a drop. */
  private clear(X: number, Z: number, at: { x: number; z: number }, was: { x: number; z: number }, dt: number, on: boolean) {
    if (Math.abs(at.x) + Math.abs(at.z) < 0.02) return;
    const far = Math.hypot(at.x, at.z) > 1.25; let up = false;
    for (const c of this.near) {
      const dx = X + at.x - c.x, dz = Z + at.z - c.z, d = Math.hypot(dx, dz) || 0.01, full = Math.min(c.r + 0.24, Math.hypot(X - c.x, Z - c.z)), r = full * (1 - this.hung); // (but no further out than you are yourself)
      up ||= d < full + 0.02;
      if (d < r) { at.x += dx / d * (r - d); at.z += dz / d * (r - d); continue; }
      const in0 = X + was.x - c.x, in1 = Z + was.z - c.z, d0 = Math.hypot(in0, in1) || 0.01, over = (d0 - d) - dt * Math.sqrt(2 * 32 * Math.max(0, d0 - r)); // (you see it coming, and give way in good time)
      if (over > 0) { at.x += dx / d * over; at.z += dz / d * over; }
    }
    this.hung = clamp(this.hung + (up ? far ? dt : 0 : -dt) / 0.4); // (left behind on the far side of it, by a job you went round it for, say: through it you go, sooner than be lost)
    const fine = this.standable(X + at.x, Z + at.z); this.barred = clamp(this.barred + (fine ? -dt : dt) / 0.12); if (fine && !this.barred) return;
    if (!on && !fine && this.standable(X + was.x, Z + was.z)) { at.x = was.x; at.z = was.z; return; }
    const k = Math.max(0, 1 - dt * 8 * this.barred); at.x *= k; at.z *= k; // (over to where you are, before you've cut much of the corner)
  }
  private barred = 0; private hung = 0;
  /** Whether you could be there, and not over a drop from where the rules have you (metres). */
  private standable(x: number, z: number) {
    const s = this.g.s; return this.g.canWalk(Math.floor(x / S), Math.floor(z / S)) && Math.abs(this.floor(x / S, z / S) - this.floor(s.x, s.y)) < 0.6 + 0.7 * Math.hypot(x - s.x * S, z - s.y * S);
  }
  /** A foot has come down: it's heard, if you're going, and leaves its print. */
  private trod(F: Landing) {
    const g = this.g, left = F.foot === 0, limp = bodyMotion(g.s.survivor, g.s.frostbite).limp && left;
    if (F.v > 0.3 && !this.stalk) { quicken(running(F.v, this.laden)); if (this.room) stepIn(this.room.walled, limp, squelch(g.s.survivor.wetness)); else sound.walk(g, limp, this.far.drags); tread(this.laden, left); this.steps++; this.lastFoot = left ? -0.09 : 0.09; }
    if (this.room || this.stalk || g.s.exit) return;
    if (this.wade.step(F.x, F.z, F.v)) this.spatter(F); else if (!F.toes) this.print(F, left); // (toes alone: `tracks.kneel`)
  }
  private steps = 0; private lastFoot = 0;
  /** A few drops thrown up by a foot that comes down in water. */
  private spatter(F: Landing) {
    const c = mix(0.8, 0.2, this.sky.dark), u = F.x / S, w = F.z / S, y = this.bed(u, w) + this.wade.deep(u, w), any = () => Math.random() - 0.5, v = Math.min(2, F.v); if (v < 0.3) return;
    for (let i = 0; i < 3 + 3 * v; i++) this.puffs.add(F.x + any() * 0.16, y + 0.02, F.z + any() * 0.16, any() * 1.1, 0.5 + Math.random() * 0.7 * v, any() * 1.1, 0.3, 0.014, 0.022, 0.55, [c, c, c], 7);
  }
  private print(F: Landing, left: boolean) {
    const g = this.g, x = F.x / S, y = F.z / S, was = this.prints[F.foot], tx = Math.floor(x), ty = Math.floor(y);
    if (Math.hypot(x - was.x, y - was.y) < 0.05 || !g.inBounds(tx, ty)) return; // (in its own print)
    was.x = x; was.y = y;
    const t = g.tileAt(tx, ty), kind = printKind(snowCover(g.season), t, Tile.Sand, Tile.Bog, t !== Tile.Rock ? dampOf((a, b) => g.tileAt(a, b), tx, ty) : 0);
    if (!kind || isWater(t) && iceState(g.season) !== 'solid') return; // (new ice is bare)
    this.tracks.add(x, y, Math.atan2(-Math.cos(F.a), -Math.sin(F.a)), kind === 'soft', this.shod(), kind !== 'soft' && g.crust(), this.laden);
  }
  /** Where each foot left its last one (tiles). */
  private prints = [{ x: 0, y: 0 }, { x: 0, y: 0 }];

  private radioCall(free: boolean) {
    const r = this.radio;
    if (r.heard && this.now - r.heard > 8000) r.heard = 0;
    if (!free) { if (this.busy) r.until = 0; return; }
    if (this.walking) r.until = 0;
    else if (r.heard) { r.heard = 0; r.until = this.now + RADIO_MS; sound.radio(); }
  }

  /** The ground by you, from your own feet, for planting them on a slope. */
  private under = (dx: number, dz: number) => this.bed((this.own.x + dx) / S, (this.own.z + dz) / S) - this.own.y;
  /** And how high open water stands there. */
  private pool = (dx: number, dz: number) => { const x = (this.own.x + dx) / S, y = (this.own.z + dz) / S, t = this.g.tileAt(Math.floor(x), Math.floor(y)); return this.land.pooled(x, y) ? this.floor(x, y) - this.own.y : !isWater(t) || this.g.lakeFrozen() ? null : (t === Tile.Creek ? this.land.relief.creekAt(x, y) : 0) - this.own.y; };
  /** Whether you're on your snowshoes (#197): out of doors, with snow to walk on. */
  private shod() { return !this.room && shod(this.g) && snowCover(this.g.season) > 0.25; }
  /** How deep the snow is you're lifting your feet through, 0..1 (none on a packed trail, on snowshoes or on a crust). */
  private wading() { const g = this.g; return wade(snowCover(g.season), shod(g) || packed(g, g.tx, g.ty), g.crust()); }

  /**
   * How far you've turned from where you were going, to show your face: standing with nothing to do and something the matter, you come
   * round to three-quarters toward the camera, and turn back as soon as you're off. Only the figure turns, and not once the headlamp's lit.
   */
  private turnedBy = 0;
  private facingYou(dt: number, at: THREE.Vector3): number {
    const from = this.camera, show = this.you.tells && !this.walking && !this.you.walker.on && !this.task && !this.visit && !this.g.s.exit && !this.stalk && (this.room || this.sky.dark < 0.3);
    let want = 0;
    if (show) { const off = turnBy(this.yaw, Math.atan2(at.x - from.position.x, at.z - from.position.z)); want = Math.abs(off) > 0.65 ? off - Math.sign(off) * 0.65 : 0; }
    const step = turnBy(this.turnedBy, want) * Math.min(1, dt * (show ? 2.4 : 9)), most = dt * (show ? 1.9 : 12);
    return this.turnedBy += clamp(step, -most, most);
  }
  /** The room's told what's in your hands, so that it isn't lying about as well; and where you're at it, for the eye to go round to (indoors.ts). */
  private atWork(R: Room, still: boolean) {
    const T = this.task ?? this.aside, A = (T ?? (this.walking ? null : this.left))?.act, to = T?.way?.it.to;
    R.using(A?.doing.name ?? null, A ? this.now - A.t0 : 0); R.watch(T ? A?.doing.act ?? (this.doing ? KNEELING : null) : null, to?.x ?? R.pos.x, to?.z ?? R.pos.z, to?.yaw ?? this.yaw, still, T?.pack);
  }
  /** #207: somewhere near you that's dripping in a thaw: a shelter's roof if you're by one, or a spruce's low boughs, mostly in front of the camera. */
  private wet = (): Hang | null => {
    const lip = this.camp.lips.find((l) => Math.hypot(l.x - this.me.x, l.z - this.me.z) < 9);
    if (lip && Math.random() < 0.55) return lip.at[Math.floor(Math.random() * lip.at.length)];
    return this.bough(5, false);
  };
  /** The tip of a bough on a spruce near you, mostly in front of the camera, or null if none are: a low one, or (`any`) any with snow on it. `reach`: how many tiles off. */
  private bough(reach: number, any: boolean): Hang | null {
    const g = this.g, ahead = this.camera.getWorldDirection(new THREE.Vector3()), from = this.camera.position, front: Spot[] = [], rest: Spot[] = [];
    for (let y = g.ty - reach; y <= g.ty + reach; y++) for (let x = g.tx - reach; x <= g.tx + reach; x++) {
      if (!g.inBounds(x, y) || !this.treeOn(x, y)) continue;
      for (const o of g.objIndex.get(g.idx(x, y)) ?? []) {
        if (o.type !== 'spruce' || g.amountOf(o) <= 0) continue;
        const sp = this.plants.spots.get(o.id)!, dx = sp.x - from.x, dz = sp.z - from.z, d = Math.hypot(dx, dz);
        (d > 3 && dx * ahead.x + dz * ahead.z > d * 0.75 ? front : rest).push(sp);
      }
    }
    const of = front.length && (Math.random() < 0.7 || !rest.length) ? front : rest;
    return of.length ? this.plants.dripFrom(of[Math.floor(Math.random() * of.length)], from, Math.random(), any) : null;
  }
  private snowy = () => this.bough(6, true);
  /** Powder off a clump of snow that has let go of a bough, hit one or come down (#262), hanging a moment and drifting off. */
  private powder(x: number, y: number, z: number, big: number) {
    const c = mix(0.97, 0.52, this.sky.dark), any = (k: number) => (Math.random() - 0.5) * k;
    for (let i = 0; i < 2 + big * 6; i++) this.puffs.add(x + any(0.16), y + 0.04, z + any(0.16), any(1.1 * big), 0.1 + Math.random() * 0.55 * big, any(1.1 * big), 0.8 + Math.random() * 0.8, 0.09, 0.26 + 0.4 * big, 0.4 + 0.35 * big, [c * 0.97, c * 0.985, c], 0.4, i % 2 ? PUFF.wisp : PUFF.soft);
  }
  /** A drop has come down: a speck of spray, and a tick you hear if you're near. */
  private dripped(x: number, y: number, z: number) {
    const c = mix(0.95, 0.25, this.sky.dark);
    for (let i = 0; i < 3; i++) this.puffs.add(x, y + 0.03, z, (Math.random() - 0.5) * 0.7, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.7, 0.28, 0.02, 0.045, 0.6, [c, c, c], 5);
    dripOutside({ x: x / S, y: z / S });
  }
  private drying = new Drying(); private clothes = new Clothes();
  /** You: where you stand, how you hold yourself, your breath. */
  private breath = { in: 1, out: 0, puffs: 0 }; private mouth = new THREE.Vector3(); private ahead = new THREE.Vector3();
  /** How far down in deep snow you stand (metres). */
  private sunk = 0;
  /** Seconds you've stood with nothing in hand. */
  private stood = 0;
  private figure(dt: number) {
    const g = this.g, s = g.s, v = s.survivor, cf = this.ui.cues, still = cf?.reducedMotion;
    this.place(); this.carry(dt); this.stood = this.walking || this.task || this.aside ? 0 : this.stood + dt;
    const feel = cf ? conditionMix(cf.now) : null;
    let dip = 0;
    if (feel?.dry && !this.stalk) {
      if (this.now > this.thirst.next && !this.busy && !s.exit) { this.thirst = { next: this.now + (feel.dry[0] + Math.random() * (feel.dry[1] - feel.dry[0])) * 1000, at: this.now, rasp: feel.rasp }; sound.thirst(feel.rasp); }
      if (!still) dip = thirstDip(this.now - this.thirst.at, this.thirst.rasp, !this.walking && feel.rasp, this.now) * 0.03;
    } else this.thirst.next = Math.max(this.thirst.next, this.now + 15000);
    // In deep winter's snow you go down in it, as far as the rules have you wade.
    const D = this.doing; this.approach(dt, !!still);
    const W = this.task, go = this.walking || this.nearing, lit = !!D && D.wait <= 0, A = (W ?? this.aside)?.act, depth = this.room || this.lying || s.exit || D ? 0 : wadeDepth(g);
    const busy = !!D || !!W && !this.nearing, shoe = this.shod() && !D, under = this.room || this.lying || s.exit ? 0 : Math.min(busy ? 0.05 : 1, this.tracks.under(this.own.x / S, this.own.z / S, shoe)), down = Math.max(sunkBy(depth, busy), under, this.room || this.lying || s.exit ? 0 : holeDeep(g, this.own.x / S, this.own.z / S)); this.sunk += (down - this.sunk) * Math.min(1, dt * (go ? 6 : 9));
    if (under && !go && !this.you.walker.on && !depth && !this.stalk) this.tracks.stand(this.own.x / S, this.own.z / S, Math.atan2(-Math.cos(this.yaw), -Math.sin(this.yaw)), under, shoe);
    if (this.room) this.atWork(this.room, !!still);
    const st: PersonState = {
      stride: null, speed: 0, going: this.going, deep: (go || this.you.walker.on) && !this.room ? Math.max(this.wading(), highStep(depth)) : 0, shoes: this.shod() && !D && !s.dry, /* (nobody kneels in snowshoes, or straps them on over socks) */ ground: this.room ? this.room.under : this.under, water: this.room ? undefined : this.pool, air: this.room || this.inside ? null : blowsAt(U.time.value, this.own.x, this.own.z, this.air), roof: this.room?.stoops, look: this.look(), needs: this.needs(), calm: still, motion: still ? { ...bodyMotion(v, s.frostbite), shiver: 0, sway: 0 } : bodyMotion(v, s.frostbite), dip, radio: this.radio.until > this.now,
      work: D && lit ? { tool: TOOL[D.it.deed], strokes: D.it.strokes, thick: D.it.thick } : null, act: A && !lit && this.now >= A.t0 ? { doing: A.doing, ms: this.now - A.t0 } : null, sway: still || this.inside ? 0 : buffet(windHere(g.climate.weather, this.exposure()), this.now),
      // #142: frost gathers on the hood and shoulders in bitter air (°F), and melts off inside.
      rime: this.room ? 0 : clamp((8 - g.air) / 30), garb: this.clothes.of(g), tuck: s.tucked ? 1 : 0, open: undone(!!s.coatOpen, A && !lit && this.now >= A.t0 ? A.doing.name : '', this.now - (A?.t0 ?? 0)), bears: this.bears, laden: this.laden,
      // #294: every so often a hand goes to the cold lump against your ribs; and to your jaw, when the tooth has just told you.
      clutch: s.tucked && !still ? ease(1.2, 2, this.stood) * (1 - ease(6, 7, (this.stood - 1.2) % 13)) : 0, jaw: ease(0, 350, this.now - this.sore) * (1 - ease(2600, 3300, this.now - this.sore)),
    };
    const R = this.you.root;
    if (this.room) R.position.copy(this.room.at); else { R.position.copy(this.own); R.position.y -= this.sunk; }
    R.rotation.y = this.yaw + this.facingYou(dt, R.position);
    this.you.update(dt, this.now, st); this.wade.update(dt, this.room || this.stalk || s.exit || this.lying ? null : this.own, this.you.soles()); const had = this.steps; for (const F of this.you.landings()) this.trod(F); this.hunt.wear(this.you, dt, !!this.room);
    if (busy && !this.room && this.tracks.loose) for (const shin of this.you.kneeling()) this.tracks.kneel(shin.map((p) => ({ x: p.x, z: p.z, deep: this.floor(p.x / S, p.z / S) - p.y })));
    if (this.steps !== had) {
      const stir = depth || (under > 0.06 ? under * 1.4 : 0);
      if (stir && go && !this.stalk) { const C = this.sky.near.col.value, c = mix(0.95, 0.75, this.sky.dark), l = this.lastFoot; looseSnow(this.puffs, this.own.x + Math.cos(this.yaw) * l, this.own.y, this.own.z - Math.sin(this.yaw) * l, this.yaw, stir, [C.x * c, C.y * c, C.z * c]); }
    }
    // #260: wet clothes steam as a fire dries them, while you're there to be seen and at nothing else.
    if (this.walking || W || this.lying || this.stalk || (this.room && !this.room.showsYou)) this.drying.stop();
    else this.drying.update(dt, s.exit ? 0 : dryingSteam(g), this.you, this.room?.smoke ?? this.puffs, this.room ? steamTone(this.room.dark, 0) : steamTone(this.sky.dark, U.snow.value * 0.4), steamThin(pace.level, this.fast()), Math.atan2(this.camera.position.z - this.you.root.position.z, this.camera.position.x - this.you.root.position.x));
    const air = this.room ? this.room.air : g.air, tired = Math.max(this.laden > 0.3 && this.walking ? Math.min(1, this.laden) : 0, this.labour.k), slow = breathGap(air, W || tired > 0.35 ? 'work' : this.walking ? 'walk' : 'rest'), gap = slow === null ? null : slow * (1 - 0.35 * tired); // #293: puffing under a load
    const B = this.breath; B.in -= dt; B.out -= dt;
    if (gap !== null && B.in <= 0 && !this.room && !this.stalk) { B.in = gap * (0.85 + Math.random() * 0.3); B.out = Math.min(0.7, gap * 0.42); B.puffs = 1; }
    // It streams from your mouth for as long as you breathe out, the first of it fastest, so it opens like a cone and hangs there coming apart.
    if (B.out > 0) {
      const b = breathLook(air), M = this.you.mouth.getWorldPosition(this.mouth), A = this.you.mouth.getWorldDirection(this.ahead).negate(), c = this.airLit(M, this.lamp.visible && this.lamp.intensity > 0 ? 1 : 0);
      const any = () => (Math.random() - 0.5) * 0.18;
      for (B.puffs += dt * 18; B.puffs > 1; B.puffs--) { const v = 0.2 + 0.75 * B.out; this.puffs.add(M.x, M.y, M.z, A.x * v + any(), A.y * v * 0.6 * (1 - 0.8 * tired) + 0.07 + 0.1 * tired + any(), A.z * v + any(), b.life * (0.8 + Math.random() * 0.4) * (1 + 0.3 * tired), 0.06, (0.18 + b.size * 0.026) * (1 + 0.25 * tired), Math.min(1, b.alpha * (0.95 + 0.15 * tired)), c, 0, PUFF.wisp); }
    }
  }
  /** How light a white thing hanging in the air there is: as light as falling snow. `lamp`: how much of the headlamp falls on it. */
  private airLit(at: THREE.Vector3, lamp: number): [number, number, number] {
    const f = this.sky.near.fire.value, C = this.sky.near.col.value, c = mix(0.95, 0.75, this.sky.dark), l = 0.24 * this.sky.dark * lamp, glow = 0.7 * f.w / (1 + 0.3 * ((at.x - f.x) ** 2 + (at.z - f.z) ** 2));
    return [C.x * c + l + glow, C.y * c + l + glow * 0.66, C.z * c + l + glow * 0.4];
  }
  /** The animals out there to be seen, whose breath shows and whose feet throw up snow (beastair.ts). */
  private *beasts(): Iterable<Creature> { if (this.stalk) yield this.stalk.creature; else { yield* this.animals.creatures(); yield* this.far.creatures(); } }
  private inBeam = new THREE.Vector3();
  /** What the animals' feet leave in the snow, each as it comes down. */
  private trodden() { for (const m of this.beasts()) { m.sinks ??= (x, z) => this.tracks.beastIn(m.kind, x / S, z / S); if (this.pressed.on) for (let F = m.fell, i = 0; i < F.length; i += 3) this.tracks.trodBy(m.kind, F[i] / S, F[i + 2] / S, Math.atan2(-Math.cos(m.root.rotation.y), -Math.sin(m.root.rotation.y))); } }
  private beastAir(dt: number, C: THREE.PerspectiveCamera, wind: number) {
    const L = this.lamp, on = L.visible && L.intensity > 0, much = airMuch(pace.level, this.fast()), to = this.inBeam;
    this.airs.update(dt, this.beasts(), { temp: this.g.air, much, snow: (x, z) => looseAt(this.g, x / S, z / S), light: (at) => {
      let k = 0; if (on) { to.copy(L.target.position).sub(L.position).normalize(); const x = at.x - L.position.x, y = at.y - L.position.y, z = at.z - L.position.z, d = Math.hypot(x, y, z) || 1; k = ease(0.8, 0.95, (x * to.x + y * to.y + z * to.z) / d) / (1 + (d / 7) ** 2); }
      return this.airLit(at, k);
    } });
    this.wild.px.value = this.pxH * Math.tan(this.pxFov * Math.PI / 360) / Math.tan(C.fov * Math.PI / 360); this.wild.update(dt, wind * 3.4 + 0.15); // (on a hunt you narrow your eyes)
  }

  private draw(dt: number) {
    const g = this.g, s = g.s, r = this.renderer, cv = r.domElement, C = this.camera, H = window.innerHeight, W = window.innerWidth, cf = this.ui.cues;
    this.cam.fade += (this.cam.fadeTo - this.cam.fade) * Math.min(1, dt * 4.5);
    const op = this.cam.fade > 0.995 ? '' : String(Math.round(this.cam.fade * 100) / 100);
    if (cv.style.opacity !== op) cv.style.opacity = op;
    let sway = { x: 0, y: 0 };
    if (cf) { cf.tick(this.now, this.ui.paused()); cf.gradeHere = true; if (!cf.reducedMotion && !this.pick) sway = swayAt(this.now, cf.now.sway); }
    const ins = this.ui.touring || s.exit ? { top: 0, bottom: 0 } : this.ui.mapInsets();
    C.setViewOffset(W, H, sway.x, (ins.bottom - ins.top) * (this.room ? 0.35 : 0.3) + sway.y, W, H);
    if (this.room) {
      if (this.room.outlookDue(s.minute, this.now)) { CANOPY.k.value.z = mix(1, 0.6, this.sky.dark); this.lookOut(this.room, this.inside!); }
      CANOPY.k.value.z = 0; // a room has its own light
      this.room.update(dt); const swung = this.room.knock(); if (swung) door(swung === 'shut'); this.room.camera(C, W / H, dt); C.updateMatrixWorld(); this.unseen(!this.room.showsYou);
      U.eye.value.copy(C.position); U.zoom.value = 1; U.cut.value = 0; U.snow.value = 0; U.rime.value = 0; U.shed.value = 0; U.glaze.value = 0; U.thaw.value = 0; U.damp.value = 0; U.mist.value = 0; U.glowK.value = 0; // no snow, rain or mist indoors, nor a low sun in the haze
      const by = this.room.casting; this.frames++; this.casts.lead.rest(); if (this.casts.draw(by.how, by.at, null, this.lit ? by.k : 0, castNow(this.frames, pace.step.shadows, by.how), this.you.root, by.among, null, this.stirs)) r.shadowMap.needsUpdate = true;
      r.toneMappingExposure = indoors(2); if (this.deep()) this.kept.draw(r, this.room.scene, C, null, 0.6, null, 0.05); else r.render(this.room.scene, C); U.cut.value = 1;
      this.halo(this.room.burning ? 0.5 + this.room.dark * 0.5 : 0, 0, dt);
      return;
    }
    if (this.stalk) { this.stalk.camera(C, dt); this.you.root.visible = false; U.home.value = 0; } else this.lookFrom(dt); // through your own eyes on a hunt, whatever is at your nose gives way
    this.outdoors(dt, C, this.cam.yaw, !!this.stalk); if (this.ready && !this.rehearsing) this.greet();
    // The far shore in the water, while the lake is near enough to show it.
    const shore = this.land.relief.toLake[g.idx(g.tx, g.ty)], ice = this.land.wu.uIce.value > 1.5;
    const real = pace.step.mirror && !this.fast() && !ice ? 1 - ease(12, 18, shore) : 0, water = () => { if (real < 1 && !ice && shore < 40) this.painted.update(C.position, this.plants, this.sky, g.world, r.toneMappingExposure % 16);
    this.mirror.draw(r, this.scene, C, real, [this.sky.falling, this.marks.group, this.contact.group, this.smoke.mesh, this.puffs.points, this.wild.points, this.sparks.points, this.drips.points, this.shafts.mesh, this.beam.mesh, this.mark]); };
    let first = false; if (this.ready || this.rehearsing) water(); else { // everything's shaders now, not at first sight of it: with the lamps lit and without
      this.ready = true;
      this.makeShaders(water);
      first = true;
      if (pace.fresh && !this.early) {
        const strong = !!this.rest && STRONG.test(cardOf(r)); this.untimed = !!this.rest; pace.guess(strong ? 0 : this.timeFrame()); if (!strong) return; // the step may have changed: the next frame draws it
      }
    }
    if (this.rehearsing) { this.letShadesGo(); this.shades = this.askShades(); }
    else {
      if (this.rest && !first) { playedIn(r, !this.ui.paused()); if (this.rest.next().done) this.rest = null; }
      // (who sets off at once may walk for minutes before he stands still long enough for `rest` to be through: what camp needs is asked for meanwhile)
      if (!first && !this.stalk && (!this.rest || this.settled && !this.trying)) this.soon.step(dt, C, this.want.copy(this.me).setY(this.me.y - 30), !this.rest && !this.walking && (this.intro?.t ?? 9) > 8);
    }
    if (this.deep()) this.kept.draw(r, this.scene, C, U.sun.value, 1, this.inAir(), 0.07); else r.render(this.scene, C); this.soon.out(); this.halo(this.sky.dark, U.glowK.value, dt);
  }
  /**
   * The country seen from a cabin's door, for the room to show at its door and window (room.ts): when you come in, and then only as the light or
   * the weather changes, so being indoors costs next to nothing more than it did. It's drawn on the screen itself, under the room that's
   * about to be drawn there, and copied off it: a picture of another kind has every shader got ready again for it (a stop of seconds, the first time in).
   */
  private lookOut(room: Room, st: Structure) {
    const r = this.renderer, own = this.walls!, E = own.eye, [dx, dy] = this.camp.dirOf(st), l = Math.hypot(dx, dy), was = this.lookedOut, wu = this.land.wu;
    // From the doorstep, with the cabin behind; or from just inside a hut's open end, without the hut (den.ts).
    const hut = !room.walled, back = hut ? EYED[st.type].near + MOUTH.in : -0.25, ux = dx / l, uy = dy / l, view = hut ? MOUTH : OUTLOOK, gone = hut ? this.camp.without(st.id, this.g.s.structures.filter((f) => f.type === 'campfire' && this.g.coverFor(f)?.id === st.id).map((f) => f.id)) : null;
    E.position.set((st.x + 0.5) * S + ux * back, this.me.y + (hut ? MOUTH.high : 1.5), (st.y + 0.5) * S + uy * back); const down = hut ? Math.tan(MOUTH.tilt) : 0; E.lookAt(E.position.x - ux, E.position.y - down, E.position.z - uy); E.updateMatrixWorld();
    this.lookedOut = this.now; this.outdoors(was ? Math.max(0, Math.min(2, (this.now - was) / 1000)) : 0.05, E, Math.atan2(-dx, dy), true);
    // As many dots as the screen has room for: across it, or on an upright one as two halves, the left under the right.
    const dots = r.getDrawingBufferSize(this.dots), k = r.getPixelRatio(), shape = view.across / view.up;
    const fit = (n: number) => Math.floor(Math.min(view.w / n, dots.x, dots.y / n * shape / n)), n = fit(2) * 2 > fit(1) ? 2 : 1, w = fit(n), h = Math.floor(w * n / shape);
    if (w < 8 || h < 8) return;
    const hide = [this.sky.falling, this.beam.mesh, this.mark].filter((o) => o.visible), mirror = wu.uMirrorK.value, whole = r.getViewport(this.whole);
    for (const o of hide) o.visible = false; gone?.(false);
    wu.uMirrorK.value = 0; // the lake's mirror is laid out for the whole screen: the painted shore does here
    U.cut.value = 0; this.sunCasts();
    E.aspect = w * n / h; r.setScissorTest(true);
    for (let i = 0; i < n; i++) {
      // (A quarter of a dot over: three.js rounds these one way here and another way later.)
      const box = [0, (h * i + 0.25) / k, (w + 0.25) / k, (h + 0.25) / k] as const;
      E.setViewOffset(w * n, h, w * i, 0, w, h); r.setViewport(...box); r.setScissor(...box); r.render(this.scene, E);
    }
    E.clearViewOffset(); r.setScissorTest(false); r.setViewport(whole);
    r.copyFramebufferToTexture(own.sight(w, h, n));
    wu.uMirrorK.value = mirror; for (const o of hide) o.visible = true; gone?.(true);
    room.sky.copy(this.sky.hemi.color); room.bright = this.sky.hemi.intensity; room.weather = this.sky.air; const q = this.sky.toSun; room.sun = { deg: this.sky.deg, square: -(dx * q.x + dy * q.z) / (l * Math.hypot(q.x, q.z) || 1), grey: this.sky.air.grey };
  }
  private dots = new THREE.Vector2(); private whole = new THREE.Vector4();
  private lookedOut = 0;
  /** A frame's worth of everything out of doors, for a picture from `C`, which looks the way `yaw` over the map. `eyes`: there's nobody in front of the camera to keep in sight. */
  private outdoors(dt: number, C: THREE.PerspectiveCamera, yaw: number, eyes: boolean) {
    const g = this.g, s = g.s, r = this.renderer, open = this.exposure();
    this.animals.group.visible = !this.stalk;
    this.sky.update(dt, this.me, C, open); this.sky.cloudy(r, dt, this.me, SUN.mid.value = g.world.w * S / 2); this.windOn(dt, open);
    const dark = this.sky.dark, wind = U.wind.value;
    U.eye.value.copy(C.position); U.zoom.value = Math.min(1, Math.tan(C.fov * Math.PI / 360) / 0.53); if (eyes) U.me.value.copy(C.position).addScaledVector(C.getWorldDirection(this.want), 0.4); else U.me.value.set(this.own.x, this.own.y + 1.1 - 0.35 * this.cam.low, this.own.z);
    const at = (this.task ?? this.left)?.tree; U.work.value.set(at?.x ?? 0, at?.z ?? 0, at ? 1 : 0);
    this.land.nearIce();
    const season = `${g.day}|${Math.floor(g.hour)}|${Math.round(g.season)}`;
    if (season !== this.seasonKey) {
      this.seasonKey = season; const had = this.turning, { land } = this; this.turning = (function* () { if (had) yield* had; yield* land.turn(g.season, g.s.x, g.s.y); })(); this.setMarks();
      const ice = iceState(g.season); this.land.setIce(ice);
    }
    // (As the season turns the ground changes its colours a little with every picture. If the clock was put on by a quarter of a day at once, nobody has seen it as it was.)
    if (this.turning) { const t = performance.now(), leapt = !this.frames || Math.abs(g.s.minute - this.minuteWas) > 360; do if (this.turning.next().done) { this.turning = null; break; } while (leapt || performance.now() - t < 5); } this.minuteWas = g.s.minute;
    const wu = this.land.wu; wu.uSky.value.copy(this.sky.horizon); wu.uZen.value.copy(this.sky.zenith); wu.uSunDir.value.copy(this.sky.toSun); wu.uSunCol.value.copy(this.sky.sunCol); wu.uMoonK.value = this.sky.moonSheen; wu.uFine.value = pace.level < 2 ? 2 : pace.level < 3 ? 1 : pace.level < 5 ? 0.1 : 0; wu.uRain.value = this.sky.air.rain; wu.uSkim.value = ease(17, 22, g.season); wu.uBlow.value = pace.level < 3 ? this.sky.blow : 0; wu.uFresh.value = clamp(this.sky.air.snow * 2);
    this.stirWater(r, dt); this.land.surf(r, dt, C.position, this.sky.air.wind, pace.level, this.fast(), this.land.relief.toLake[g.idx(g.tx, g.ty)] < 40);
    if (this.drifts.watch()) this.tracks.shifted();
    this.plants.bake(r); this.plants.lost = this.sky.lost / S; this.sunlight(r);
    // What the camera takes in to each side, with room to turn before it's worked out again; and as much again round its feet as it stands high.
    const half = Math.atan(Math.tan(C.fov * Math.PI / 360) * C.aspect) + TURN + 0.05, wide = !!this.pick || this.cam.ride > 0.01 || half > 1.45, tan = wide ? 99 : Math.tan(half);
    const up = Math.max(0, C.position.y - this.me.y) / S, q = pace.step;
    this.plants.update(this.me.x / S, this.me.z / S, yaw, dt, { x: C.position.x / S, y: C.position.z / S, tan, pad: wide ? 99 : 1 + up * Math.min(tan, 2.5), shade: this.lit ? (q.shadows === 2 ? 15 : 11) : 0 });
    this.land.detail(C.position.x, C.position.y, C.position.z, Math.min(this.sky.fog.far, this.fineTo)); this.land.stones?.update(C.position, this.sky.fog.far); this.land.shore?.update(C.position, this.sky.fog.far);
    this.camp.animate(dt, dark, this.puffs, this.sparks);
    this.animals.update(dt, dark, this.busy);
    this.hunt.update(dt, dark, this.now, U.snow.value, `${g.day}|${this.drifts.rev}|${g.lakeFrozen()}`, this.puffs, this.stalk || this.ui.paused() ? null : this.task?.id ?? null, { col: steamTone(dark, U.snow.value * 0.4), thin: steamThin(pace.level, this.fast()) });
    if (this.far.lay()) { this.marksKey = ''; this.setMarks(); }
    this.far.update(dt, C, { x: this.own.x, y: this.own.y - this.sunk, z: this.own.z, yaw: this.yaw, hip: 0.98, walking: this.walking, away: !!this.stalk || !!this.room }, !!this.stalk || !!g.s.quarry); this.tracks.update(dt); this.rubs.update(); this.mess.update();
    this.contact.stand(`${this.plants.picked}|${this.camp.built}|${this.drifts.rev}|${this.camp.wells.rev}|${g.lakeFrozen()}`, () => this.still()); const on = [...this.moving()]; this.contact.move(on); this.brush.update(dt, this.me, this.stalk ? [this.stalk.ground()] : on);
    this.trodden(); this.beastAir(dt, C, wind); this.puffs.update(dt, wind * 3.4 + 0.15); this.sparks.update(dt, wind * 2.5); this.smoke.update(dt, wind * 3.4 + 0.15, this.camp.plumes, C.position, this.sky.smoke);
    this.drips.u.light.value = mix(1, 0.22, dark); this.drips.update(dt, s.exit || this.ui.paused() ? null : dripGap(g.air, snowCover(g.season)), this.wet);
    const day = g.day, hour = g.hour, shed = U.shed.value, going = shedNow(s.seed, day, hour + 1, g.sky) - shedNow(s.seed, day, hour, g.sky); // a day and a half to slide off: this is what an hour takes
    this.clumps.update(dt, s.exit || this.ui.paused() || this.fast() || pace.level > 3 ? null : clumpGap(U.snow.value, shed, U.wind.value, going * 24), this.snowy);
    this.shafts.update(pace.level <= 5 && !this.deep() ? shaftsShow(this.sky.deg, this.sky.clear, open, U.mist.value, U.damp.value) : 0, U.glow.value);
    this.lights(dt, dark); const near = this.sky.near;
    this.beam.update(dt, this.lamp, near.lampK.value, { snow: near.snow.value, rain: near.rain.value, storm: this.sky.storm, mist: U.mist.value }, C, (x, z) => this.floor(x / S, z / S), { level: pace.level, fast: this.fast(), still: !!this.ui.cues?.reducedMotion, own: !!this.stalk });
    this.shelterRing(dt);
    if (this.mark.visible) this.mark.scale.setScalar(1 + 0.08 * Math.sin(this.now / 160));
    // Night eyes: the darker it is, the longer the exposure, so a moonlit shore still reads.
    // And under close trees they open up a little more, slowly.
    // How far goes by how little of the sky reaches where you are and look (canopy.ts), and by how much of the light is the sky's: under cloud, all of it.
    const sees = [-4, 0, 9, 20].reduce((k, d) => k + overheadAt(this.me.x + Math.sin(this.cam.yaw) * d, this.me.z - Math.cos(this.cam.yaw) * d), 0) / 4; CANOPY.k.value.z = mix(1, 0.6, dark); CANOPY.k.value.w = mix(GIVEN, GIVEN_SNOW, whiteBy(U.snow.value));
    this.wide += (mix(1 / mix(1, sees, mix(0.5, 0.95, this.sky.air.grey)), mix(1.35, 1, ease(0.2, 0.75, open)), dark) - this.wide) * (this.frames ? Math.min(1, dt * 0.6) : 1);
    // And by a fire on snow they close a little, or the snow round it is one blank glare.
    const hearth = this.fires[0], far = Math.hypot(hearth.position.x - this.camera.position.x, hearth.position.z - this.camera.position.z), lit = Math.min(1, hearth.intensity / 5);
    const white = whiteBy(U.snow.value);
    this.glare += (lit * dark * white * ease(15, 6, far) - this.glare) * (this.frames ? Math.min(1, dt * 0.8) : 1);
    this.sky.shot = 2.75 * this.wide * (1 + PEER * this.peering) * (1 - mix(0.5, 0.68, this.sky.moonSheen) * this.glare) * (1 - mix(0.50 * U.snow.value, mix(0.24, 0.56, this.sky.moonSheen) * white, dark)) * (1 - 0.08 * U.snow.value * this.sky.air.grey * (1 - this.sky.storm) * (1 - dark)); r.toneMappingExposure = exposed(this.sky.shot, dark, lit * ease(32, 16, far)); // under cloud snow is lit alike all over: any brighter and its hollows are lost By a full moon on snow an eye closes too, or the night would be as pale as a grey day: a photograph of it has the snow at a little over half of white, and blue.
    this.pressed.draw(r, this.own, C.position, this.tracks.played, this.grooves.till, `${this.drifts.rev}|${this.land.finerRev}`);
    this.frames++;
    // Under a storm's sky the sun throws next to no shadow, so there it's worked out only now and then.
    if (this.lit && this.frames % (this.sky.sun.intensity < 0.3 ? (pace.step.shadows === 2 && WIND.blow.value.x > 0.5 ? 2 : 8) : /* (swaying trees would jump about in their own shade) */ pace.step.shadows === 2 ? 1 : 2) === 0) this.sunCasts();
  }
  /** How far your eyes have opened for the shade you're in: 1 out in the open. */
  private wide = 1; private glare = 0;
  /** The halo round what's bright (#174), and under it the air that wavers over the fires (#318), on a device with time to spare. */
  private halo(dark: number, warm: number, dt = 0) {
    if (!pace.step.glow || this.fast()) return;
    const C = this.camera, { fires, about: how } = this.room?.hot() ?? { fires: this.camp.fires, about: { wind: U.wind.value, hidden: this.walledOff, you: this.you.root.visible ? this.you.root.position : null } };
    this.shimmer.look(dt, this.ui.cues?.reducedMotion ? [] : fires, C, this.renderer.getDrawingBufferSize(this.dots), how); this.glow.draw(this.renderer, dark, warm, { it: this.shimmer, cam: C });
  }
  /** Whether one of your shelters stands between the eye and a place. */
  private walledOff = (p: THREE.Vector3) => { const e = this.camera.position, to = this.want.copy(p).sub(e), d = to.length(), at = [e.x, e.y, e.z] as const; to.divideScalar(d); return clearTo(about(this.camp.hulls, at, d), at, [to.x, to.y, to.z], d, false) < d - 0.3; };

  /** Everything with a pool of shade under it: what stands, and what moves. */
  private *still(): Iterable<Patch> { yield* this.camp.footing(); yield* this.plants.footing(); }
  private *moving(): Iterable<Patch> { if (this.you.root.visible && !this.lying && !this.room) yield* this.you.footing(); yield* this.animals.footing(); yield* this.far.footing(); yield* this.rides.footing(); }

  /** How long the whole picture takes to draw, in milliseconds, waiting each time till it's really done. */
  private timeFrame(most?: number): number {
    const r = this.renderer, gl = r.getContext(), px = new Uint8Array(4);
    return timeFrames(() => {
      const t = performance.now();
      this.sunCasts(); r.render(this.scene, this.camera); this.halo(this.sky.dark, U.glowK.value); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return performance.now() - t;
    }, most);
  }

  /** The camera: behind and above you, never under the ground; or out wide to take in the ride. */
  private pivot = new THREE.Vector3(); private want = new THREE.Vector3();
  /**
   * What the eye is doing about your shelters: how far it's lifted, how far back it stands, which way it's swinging round, and whether
   * it's held in; how long it has rested at that lift, and waited to draw back; and where you were a frame ago, for where you'll be soon.
   * `fresh`: it has only just come here, and goes straight to its place.
   */
  private eye = { lift: 0, rise: 0, arm: 6, side: 0, tight: false, fresh: true, rest: 0, wait: 0, x: 0, z: 0 };
  /** Whether the eye could go round to `yaw` without one of your shelters coming between it and you, or more of one than does now: it doesn't follow you round behind a wall. */
  private openTo(yaw: number): boolean {
    const c = this.cam, at = [this.pivot.x, this.pivot.y, this.pivot.z] as const, hulls = about(this.camp.hulls, at, c.dist);
    if (!hulls.length) return true;
    const to = standOff(hulls, at, yaw, c.pitch, c.dist);
    return to >= c.dist || to >= standOff(hulls, at, c.yaw, c.pitch, c.dist);
  }
  private readonly opening = new Opening(); private open = 0;
  private lookFrom(dt: number) {
    const c = this.cam, C = this.camera, k = Math.min(1, dt * 10);
    c.y += (this.own.y - c.y) * k;
    // Deep winter: out of camp at last, or somewhere you've never been, the eye stands back for a few seconds and lets the country in.
    if (!this.busy && !this.left) this.open = this.opening.step(this.g, this.now);
    let dist = Math.max(c.dist, Math.min(17, c.dist * (1 + (this.ui.cues?.reducedMotion ? 0 : OPEN_BACK * this.open)))), pitch = c.pitch, tx = this.own.x, ty = c.y + 1.5 - 0.12 * c.near - 0.38 * c.low, tz = this.own.z; dist = Math.max(Math.min(dist, 3.1), dist * (1 - LEAN_IN * c.near));
    c.ride += ((this.pick ? 1 : 0) - c.ride) * Math.min(1, dt * 1.5);
    if (this.pick) {
      const f = framing(this.pick.plan), e = c.ride, want = Math.max(11, Math.max(f.w / Math.min(1.4, C.aspect * 1.1), f.h) * S * 0.62);
      tx = mix(tx, f.x * S, e); tz = mix(tz, f.y * S, e); dist = mix(dist, want, e); pitch = mix(pitch, 0.42, e);
    } else if (this.g.s.exit) c.yaw += dt * 0.03;
    this.pivot.set(tx, ty, tz);
    // Your own shelters are never drawn see-through: the eye lifts to see you over the roof, or comes in close behind you (./eye.ts).
    // (Not while it's drawn back to watch you fetched out: then it's looking at more than you, and they give way as they did.)
    const e = this.eye, at = [tx, ty, tz] as const, exit = !!this.g.s.exit, riding = c.ride > 0.01, own = this.now - c.lookAt > 1400; let hulls = riding ? NONE : about(this.camp.hulls, at, dist);
    let best = clearView(hulls, at, c.yaw, pitch, dist), off = 0, lead = false;
    if (best.poor) off = openSide(hulls, at, c.yaw, pitch, dist, e.side) || (e.side ? openSide(hulls, at, c.yaw, pitch, dist) : 0);
    else if (hulls.length && own && !e.fresh && !exit) {
      // Walking, it looks to where you'll be in half a second as well: if a corner would have come between by then, it starts round now.
      const vx = (tx - e.x) / Math.max(dt, 0.001), vz = (tz - e.z) / Math.max(dt, 0.001), v = Math.hypot(vx, vz);
      if (v > 0.4 && v < 8) { const soon = [tx + vx * 0.5, ty, tz + vz * 0.5] as const; if (clearView(hulls, soon, c.yaw, pitch, dist).poor) { off = openSide(hulls, soon, c.yaw, pitch, dist, e.side) || (e.side ? openSide(hulls, soon, c.yaw, pitch, dist) : 0); lead = !!off; } }
    }
    e.x = tx; e.z = tz;
    // Nowhere to see you from at all (you're wedged in among them): then they give way after all, as trees do.
    const wedged = best.poor && best.dist < 0.9 && !off; U.home.value = wedged || riding ? 0 : 1;
    if (wedged) { hulls = NONE; best = clearView(hulls, at, c.yaw, pitch, dist); }
    // Left alone with a wall in the way, it swings round to the nearest side that's open (at once, if it has only just come here); at a run's end it keeps its slow turn, and hurries past.
    if (best.poor && exit) { e.side = 1; c.yaw += Math.min(1, dt * 1.7); best = clearView(hulls, at, c.yaw, pitch, dist); }
    else if (off && (e.fresh || own)) {
      // The quicker, the nearer it's been crowded in on you. Going round ahead of time, it gives up nothing of the view it has.
      const turn = dt * (1.7 + 3 * Math.max(0, 1 - best.dist / Math.min(dist, 3))), by = e.fresh ? off : Math.sign(off) * Math.min(Math.abs(off), turn);
      e.side = Math.sign(off);
      if (!lead || standOff(hulls, at, c.yaw + by, pitch, dist) >= best.dist - 0.05) { c.yaw += by; best = clearView(hulls, at, c.yaw, pitch, dist); }
    } else e.side = 0;
    // It rises as soon as it must; and it sinks gently, when the way has been clear a moment (or, with a roof's edge just in the
    // way and then just not, it would never be still).
    const need = best.pitch - pitch;
    if (e.fresh) e.lift = need;
    else if (need >= e.lift) { e.lift = Math.min(need, e.lift + dt * 6); e.rest = 0; }
    else if (need > 0 && need > e.lift - 0.02) e.rest = 0;
    else if ((e.rest += dt) > 0.4) { e.lift += (need - e.lift) * Math.min(1, dt * 3); if (e.lift - need < 0.002) e.lift = need; }
    pitch = Math.min(Math.max(pitch, TOP), pitch + e.lift);
    // With a rise behind you it looks down over that from a little higher, or it would be at your shoulder and you'd fill the screen (not while you look up at the sky, from low down).
    const back = (p: number, far: number) => { const c0 = Math.cos(p), x0 = -Math.sin(c.yaw) * c0, y0 = Math.sin(p), z0 = Math.cos(c.yaw) * c0; for (let i = 1; i <= 8; i++) { const q = far * i / 8; if (ty + y0 * q < Math.max(0, this.floor((tx + x0 * q) / S, (tz + z0 * q) / S)) + 0.35) return (i - 1) / 8; } return 1; };
    let rise = 0; if (!hulls.length && !riding && back(pitch, dist) < 0.8) { rise = back(pitch + RISE, dist) > back(pitch, dist) ? RISE : 0; for (let a = 0.06; a < RISE; a += 0.06) if (back(pitch + a, dist) >= 0.8) { rise = a; break; } rise *= ease(-0.05, 0.12, c.pitch); }
    e.rise = e.fresh ? rise : rise > e.rise ? Math.min(rise, e.rise + dt * 0.9) : Math.max(rise, e.rise - dt * 0.35); pitch = Math.min(Math.max(pitch, TOP), pitch + e.rise);
    const cp = Math.cos(pitch), dir = this.want.set(-Math.sin(c.yaw) * cp, Math.sin(pitch), Math.cos(c.yaw) * cp);
    // To see all of you it comes in quickly, and it goes out again gently: from a little way off, only when the way has been clear a
    // moment. And wherever that leaves it, it's never without room about it or a sight of your head: it comes in at once for those.
    const whole = standOff(hulls, at, c.yaw, pitch, dist, true);
    if (e.fresh || (!e.tight && whole >= dist)) { e.arm = whole; e.wait = 0; }
    else if (whole <= e.arm) { e.arm += (whole - e.arm) * Math.min(1, dt * 9); e.wait = 0; }
    else if ((e.wait += dt) > (e.arm < 2 ? 0 : 0.3)) e.arm = Math.min(whole, e.arm + (whole - e.arm) * Math.min(1, dt * 4) + dt * 0.4);
    e.arm = clearTo(hulls, at, [dir.x, dir.y, dir.z], e.arm); e.tight = e.arm < dist - 0.01; e.fresh = false;
    // Pull in where a rise would come between you and the camera.
    let d = e.arm;
    for (let i = 1; i <= 8; i++) { const q = e.arm * i / 8, x = (tx + dir.x * q) / S, y = (tz + dir.z * q) / S; if (ty + dir.y * q < Math.max(0, this.floor(x, y)) + 0.35) { d = Math.min(e.arm, Math.max(1.2, e.arm * (i - 1) / 8)); break; } }
    C.position.copy(this.pivot).addScaledVector(dir, d);
    const low = Math.max(0, this.floor(C.position.x / S, C.position.z / S)) + 0.35;
    if (C.position.y < low) C.position.y = low;
    C.lookAt(this.pivot); C.updateMatrixWorld();
    this.you.root.visible = d > 1.0;
  }

  private owed = 0; private due: Program[] | null = null; /** How far a light has come up that had to wait, 0..1. */ private kindled = 1; /** How wide your eyes stand open in the dark for want of a lamp that's still being made ready, 0..1. */ private peering = 0;
  /** Whether the lamps count in this picture, `want`ed or not: everything in sight has another shader with them than without, and stood still for all of those for ten seconds. So they come on (or go out) once those are made. */
  private switched(was: boolean, want: boolean, dt: number): boolean {
    if (want === was || !this.frames || this.rehearsing || !this.renderer.extensions.has(OWN_TIME)) { this.due = null; this.owed = 0; return want; }
    this.owed += dt; if (want) this.kindled = 0;
    const ready = () => this.due!.every((p) => p.isReady()); this.due ??= this.programs(this.scene, want);
    if (this.owed < OWED && !(ready() && (this.due = this.programs(this.scene, want), ready()))) return was; // (asked once more: more may have come into sight meanwhile)
    this.due = null; this.owed = 0; return want;
  }
  /** Asks for the shaders of all that shows in `root`, with the lamps on or off, and gives them. */
  private programs(root: THREE.Object3D, lit: boolean): Program[] {
    const was = this.lamps()[0].visible, all = new Set<Program>(), { properties } = this.renderer as unknown as { properties: { get(m: THREE.Material): { currentProgram?: Program } } }, kinds = oneOfEach(root, true), ask = () => this.ask((f) => { kinds.forEach(f); });
    this.light(lit); try { ask(); for (const o of kinds) for (const m of [(o as THREE.Mesh).material].flat()) { const p = properties.get(m).currentProgram; if (p) all.add(p); } } finally { this.light(was); if (lit !== was) ask(); }
    hurry(this.renderer, [...all].map((p) => p.program)); return [...all];
  }
  private knew = -1; private veils = new Veils(); /** What's new in camp has these still to come, by the other light than it was first seen in. */ private owing: Program[] = [];
  /** What's new in camp shows once its shader is made: a moment late, and not after a stop. */
  private unveil() {
    if (!this.renderer.extensions.has(OWN_TIME)) return;
    if (this.knew !== this.camp.built) {
      this.knew = this.camp.built; this.veils.clear(this.comers); // (each thing's own, looked at afresh)
      if (this.frames) for (const o of oneOfEach(this.camp.group, true)) { const now = this.lamps()[0].visible; this.owing.push(...this.programs(o, !now)); const of = this.programs(o, now); if (of.some((p) => !p.isReady())) this.camp.group.traverse((q) => { if ((q as THREE.Mesh).material === (o as THREE.Mesh).material) this.veils.put(q.layers, of, this.now + OWED * 1000); }); }
    }
    this.veils.lift(this.now);
  }
  private seen = new WeakSet<THREE.Object3D>(); private comers = new Set<THREE.Layers>(); private comes: Comer[] = []; private hand!: HandOver;
  /** So does all that comes along, animals, what's left of one, medics, whoever flies by: each is there once its shaders are made, by any light and for its shadow, and its pictures handed over. Of what's new in camp only the shadow's are asked for here. */
  private greet() {
    const r = this.renderer; if (!r.extensions.has(OWN_TIME)) return; if (!this.rest && this.shades.length) this.letShadesGo(); // (the shaders themselves are kept, host.ts)
    const come: THREE.Mesh[] = [], camp: THREE.Mesh[] = [], into = (all: THREE.Mesh[]) => (o: THREE.Object3D) => { if ((o as THREE.Mesh).isMesh && !this.seen.has(o)) { this.seen.add(o); all.push(o as THREE.Mesh); } };
    for (const box of [this.animals.group, this.far.group, this.camp.beasts, this.hunt.group, this.rides.group, this.high.group, this.mess.group]) box.traverse(into(come)); this.camp.group.traverse(into(camp));
    const made = r.info.programs as unknown as Program[], till = this.now + LATE * 1000, late = (had: Set<Program>, and: Program[] = []) => { const all = [...new Set([...made.filter((p) => !had.has(p)), ...and])].filter((p) => !p.isReady()); hurry(r, all.map((p) => p.program)); return all; };
    if (this.frames && camp.length) { const had = new Set(made); this.shades.push(...this.askShades(true, camp)); const all = late(had); if (all.length) for (const o of camp) this.veils.put(o.layers, all, till); }
    if (this.frames && come.length) {
      const kinds = oneOfEach(come), pictures = [...new Set(kinds.flatMap((k) => [(k as THREE.Mesh).material].flat().flatMap(shown)))].filter((t) => !this.hand.has(t)), it: Comer = { kinds, come, late: [], isReady: () => !it.kinds.length && it.late.every((p) => p.isReady()) && !this.hand.wants(pictures) };
      this.hand.add(pictures, true); this.comes.push(it); for (const o of come) { this.comers.add(o.layers); this.veils.put(o.layers, [it], till); }
    }
    // One kind's shaders to a picture, and the next kind's only once the last are nearly there. A dozen at once take every core the computer has: with all of a jay's the game stood still for half a second, four times over.
    // (Most of a body's kinds share theirs: those that bring none are gone through in the same picture.)
    const { properties } = r as unknown as { properties: { get(m: THREE.Material): { programs?: Map<string, Program> } } }, lit = this.lamps()[0].visible;
    for (const it = this.comes[0], end = performance.now() + 4; it && performance.now() < end && it.late.reduce((n, p) => n + +!p.isReady(), 0) < 2;) {
      const k = it.kinds.shift(), had = new Set(made); if (!k) { this.comes.shift(); break; }
      try { for (const on of [!lit, lit]) { this.light(on); this.ask((f) => { f(k); }); } } finally { this.light(lit); } if (!it.kinds.length) this.shades.push(...this.askShades(true, it.come));
      const more = late(had, [(k as THREE.Mesh).material].flat().flatMap((m) => [...properties.get(m).programs?.values() ?? []])); it.late.push(...more); if (more.length) break;
    }
    this.hand.step(this.now);
    this.veils.lift(this.now);
  }
  private lamps(): THREE.Light[] { return [...this.fires, this.lamp]; }
  /** Fires nearest you light the ground; your headlamp shows where you're facing after dark. */
  private lights(dt: number, dark: number) {
    const list = this.camp.glows().sort((a, b) => Math.hypot(a.x - this.me.x, a.z - this.me.z) - Math.hypot(b.x - this.me.x, b.z - this.me.z)), t = this.now;
    // The fire whose shadows are drawn goes first, for it's the first light that has them (shade.ts); it stays so a while after another's nearer.
    const on = ease(0.3, 0.55, dark) * ease(-2.5, -5.5, this.sky.deg) * (this.g.s.exit ? 0 : 1); // dusk and dawn are light enough to walk by
    const lead = this.casts.lead.step(dt, this.me, list, on > 0, !!this.stalk); if (lead > 0) list.unshift(...list.splice(lead, 1));
    // Sparks off a ferro rod, for the moment they fly.
    this.flash *= 0.8; if (this.flash > 0.03) list.splice(1, 0, { x: this.you.root.position.x - Math.sin(this.yaw) * 0.6, y: this.you.root.position.y + 0.1, z: this.you.root.position.z - Math.cos(this.yaw) * 0.6, color: 0xffe2b8, power: 4.5 * this.flash, reach: 3, flicker: 0 });
    const less = 1 - 0.45 * U.snow.value; // snow throws back four times what bare ground does: by all of a fire's light it's a blank
    this.fires.forEach((l, i) => {
      const f = list[i];
      if (!f || Math.hypot(f.x - this.me.x, f.z - this.me.z) > 60) { l.intensity = 0; return; }
      l.position.set(f.x, f.y + 0.25, f.z); l.color.set(f.color); l.distance = f.reach * 1.5;
      l.intensity = f.power * mix(0.02, 1, dark) * less * (1 + (Math.sin(t / 90) * 0.05 + Math.sin(t / 37) * 0.04 + Math.random() * 0.03) * (1 + 2.4 * f.flicker));
    });
    this.you.lamp.getWorldPosition(this.lamp.position);
    // Through your own eyes the beam starts past your hands, or it would blaze on them.
    if (this.stalk) this.lamp.position.copy(this.camera.position).addScaledVector(this.camera.getWorldDirection(this.want), 1);
    this.lamp.intensity = on * 26;
    this.lamp.target.position.set(this.lamp.position.x - Math.sin(this.yaw) * 6, this.lamp.position.y - 1.5, this.lamp.position.z - Math.cos(this.yaw) * 6);
    const near = this.sky.near, hot = this.fires[0];
    near.lampAt.value.copy(this.lamp.position); near.lampTo.value.copy(this.lamp.target.position).sub(this.lamp.position).normalize(); near.lampK.value = U.lamp.value = on; this.dazzle.update(on, this.camera.position);
    near.fire.value.set(hot.position.x, hot.position.y, hot.position.z, Math.min(1, hot.intensity / less / 30) * dark);
    const far = Math.hypot(hot.position.x - this.me.x, hot.position.z - this.me.z); U.bounce.value.copy(hot.color).multiplyScalar(Math.min(0.25, hot.intensity / less * dark * mix(0.11, 0.18, U.snow.value) / (far * far + 10)));
    U.bounce.value.r += 0.024 * dark; U.bounce.value.g += 0.029 * dark; U.bounce.value.b += 0.040 * dark; // and a little starlight, so you can always make yourself out
    // A light that's out still costs every pixel its sums: with none lit, leave them all out.
    const was = this.lamps()[0].visible, lit = this.switched(was, this.lamps().some((l) => l.intensity > 0), dt);
    if (lit && this.kindled < 1) { this.kindled = Math.min(1, this.kindled + dt * 2); for (const l of this.lamps()) l.intensity *= this.kindled; }
    this.peering = THREE.MathUtils.damp(this.peering, !lit && this.owed > 0 ? on : 0, 2.5, dt); if (!lit) near.lampK.value = 0; // (no beam in the air either, before it lights the ground)
    this.light(lit); this.unveil();
    this.night(dark, on);
  }
  /** The shadows of the light that leads after dark: the first fire's, or your headlamp's. None by day, when nobody would see them, nor in the picture of the country a room shows at its door. */
  private night(dark: number, on: number) {
    const C = this.casts, beam = C.lead.by === 'lamp', fire = this.fires[0];
    if (this.room || !this.lit) C.lead.rest();
    const k = C.lead.k * (beam ? (this.stalk ? 0.7 : 0.92) * on : fire.intensity > 0 && C.lead.by ? 0.86 * ease(0.15, 0.5, dark) : 0), at = beam ? this.lamp.position : fire.position;
    if (C.draw(beam ? HOW.beam : HOW.round, at, beam ? this.turned.setFromRotationMatrix(this.beamed.lookAt(this.lamp.position, this.lamp.target.position, this.lamp.up)) : null, k, castNow(this.frames + 1, pace.step.shadows, beam ? HOW.beam : HOW.round), this.you.root, this.amid, this.plants, beam ? 0 : this.stirs)) this.renderer.shadowMap.needsUpdate = true;
  }
  private turned = new THREE.Quaternion(); private beamed = new THREE.Matrix4();
  /** By when a flame's light wanders (casts.ts), in seconds; 0 if it's to stand still. */
  private get stirs() { return pace.step.shadows === 2 && !this.ui.cues?.reducedMotion ? this.now / 1000 : 0; }
  /** Through your own eyes in a room you aren't in the picture, but your shadow is. */
  private unseen(on: boolean) { if (on || this.hid) this.you.root.traverse((o) => { if (on) o.layers.disable(0); else o.layers.enable(0); }); this.hid = on; } private hid = false;
  /** What may stand in the way of a fire's light or the headlamp's, but for yourself and what grows. */
  private get amid() { return [this.camp.group, this.camp.beasts, this.animals.group, this.hunt.group, this.rides.group, this.high.group, this.mess.group, ...(this.stalk ? [this.stalk.group] : [])]; }

  /**
   * The ring round the shelter near you, as far out as its cover reaches (2.3 tiles, as the rules have it): ground you've trodden bare, or snow you've
   * packed, which the ground itself draws (`uRing` in land.ts). It was a thin bright line, which nothing in the woods is. It wears in as you come
   * up to a camp, and off one shelter before it's on the next.
   */
  private shelterRing(dt: number) {
    const R = this.land.ring, at = ringOf(this.g);
    if (at && R.w <= 0) R.set(at.x, at.z, at.r, 0);
    R.w = clamp(R.w + clamp((at && R.x === at.x && R.y === at.z ? at.show : 0) - R.w, -dt / 1.2, dt / 1.2));
  }
}
export { World3D as WorldScene };

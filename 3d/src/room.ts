/**
 * The inside of a debris hut, an A-frame or a cabin, laid out from what you really have: your bedding,
 * the fire, the woodpile, food hung to dry, tools, comforts. A cabin is a room you stand in: the camera is in
 * there with you at head height, and the country outside shows at the door, the window and the chinks. A debris
 * hut and an A-frame are too small to stand a camera in, so those you see as an open doll's house: walls between
 * you and the camera aren't drawn, and their poles are cut off short. Where things are done in here, and from where
 * you're seen doing them, is in indoors.ts. Looks only, as in the 2D game: the rules still have you standing by the shelter.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { greenLogs, timber } from '../../src/sim/wood';
import { darkness, dayOf, hourOf, snowCover } from '../../src/sim/climate';
import { shelterLook } from '../../src/game/struct-look';
import { coalStep, fireKey, fireLook, FIRE_SIZE, fireTier } from '../../src/game/fire-look';
import { frostLevel, roomAir, roomHeat, warmth, wetPatches } from '../../src/game/room-look';
import { Build, TIMBER, U, clamp, dispose, ease, mix, patch, rand, trs, type Grain } from './kit';
import { boughBed, campfire, type CampMats, cord, duffMat, placeScan, SNOW, stone, WEATHERED } from './camp';
import { heaped } from './raked';
import { Sap, burnOf, gutter as dance, woodKey } from './burning';
import { HearthMouth, blackened, crust, fallenSoot, tarStep, type Doing } from './chimney';
import { leaks, sifted, windIn } from './drafts';
import { bowAt, cards, cup, carvedMan, harmonica, journal, pan, rod, shovel, spear, spoon } from './things';
import { view } from '../../src/game/textures';
import { bowSaw, toolShape } from './figure';
import { type Act } from './acts';
import type { Stance } from './approach';
import { before, cooksIn, Eye, HELD, type Kind, type Place, placeIn, type Plan, PLANS, rise, type Screen, type Subject, turn, type View, viewOf, Walk } from './indoors';
import { fatLamp, LAMP, LAMP_AT, lampBurns, LampFlame, lampOwned, steady, wickAt, wickMat } from './fatlamp';
import { cabinFloor } from './floor';
import { aframeWithin, debrisWithin, type DenKit, floorWithin, MOUTH, outMat, outside, roofOver, SILL, widthAt } from './den';
import { Flame, PUFF, Puffs } from './fx';
import { hewn, seams, stuffed, type Seam } from './hewn';
import { picture, relief } from './models';
import { cutReady, frontReady, gear, gearReady, type Gear, held, heldReady, laidReady, tool, toolsReady } from './gear';
import { shorter, stacked } from './firewood';
import { NARROW } from './firebed';
import { hungClothes, hungFar, hungKey, hungNow, hungSteam, hungWisps } from './hung';
import { steamTone } from './drying';
import { DOORWAY, curtain, robe, swayOf } from './hides3d';
import { hearthStain, sootyHearth } from './soot';
import { Haze, shaftIn, staleMat } from './stale';
import { pace } from './pace';
import type { About, Hot } from './shimmer';
import { PotUse, sootOf, sootyPot } from './pot';
import { HOW, Shade } from './shade';
import type { Textures } from './paint';

type V = [number, number, number];
/** A cabin's door and window in its front wall: half the door's width; the window's middle and half its width and height. */
const DOOR = 0.5, PANE = { x: 1.4, y: 1.25, w: 0.31, h: 0.25 };
/** The turn of a cabin's door on its hinges: standing ajar outside, and shut across the doorway. */
const AJAR = 0.95 + Math.PI, SHUT = 2 * Math.PI;
/** How high your eyes are, and the furthest the camera stands behind you. */
const HEAD = 1.52, BACK = 3.2;
/** The least room over the floor for the eye to be there, and how far under the roof it keeps (metres). */
const LOW = { cabin: 0, aframe: 0.95, debris: 0.66 }, UNDER = { cabin: 0, aframe: 0.24, debris: 0.3 };
/** The fat lamp's light as a hut's boughs throw it back. */
const GOLD = new THREE.Color(0xffc98a);
/** The light of a ferro rod's sparks. */
const WINK = new THREE.Color(0xffe6c0);
/** How the country outside is looked at for a room (World3D.lookOut): straight out of the door, this wide (the tangent of half the angle, across and up), in no more dots across than `w`. */
export const OUTLOOK = { across: 4 / 3, up: 1, w: 1024 };
/** How you're down at a fire you're lighting, or a chimney you're seeing to (deeds.ts), for `Room.watch`. */
export const KNEELING = { low: 'knees' } as const;

/** What hangs on the line under the roof, left to right: fresh fish, then what smoke or salt keeps, fish as fish and meat as strips (#267), then joints of fresh meat. */
export function hung(inv: Record<string, number>): { color: string; size: V; what: Gear }[] {
  const few = (most: number, ...k: string[]) => Math.min(most, k.reduce((a, x) => a + Math.min(6, Math.ceil(inv[x] ?? 0)), 0)), some = (...k: string[]) => Math.ceil(k.reduce((a, x) => a + (inv[x] ?? 0), 0) / 900);
  const out: ReturnType<typeof hung> = []; let fish = some('fish_dried', 'fish_salted'), meat = some('meat_dried', 'meat_salted');
  for (let i = few(12, 'fish_raw', 'fish_cooked'); i > 0; i--) out.push({ color: '#9fb0b3', size: [0.045, 0.15, 0.02], what: 'fishraw' });
  for (let i = 0; i < 5 && fish + meat > 0; i++) { const f = fish > 0 && (i % 2 === 0 || meat <= 0); if (f) fish--; else meat--; out.push({ color: '#9a5b38', size: [0.045, 0.15, 0.015], what: f ? 'split1' : 'strip' }); }
  for (let i = few(4, 'meat_raw', 'meat_cooked', 'fat'); i > 0; i--) out.push({ color: '#7c241c', size: [0.06, 0.13, 0.03], what: 'joint' });
  return out.slice(0, 9);
}

/** A cabin's shelf over the bed: its middle, and the top of its board (metres). */
const SHELF: V = [2.06, 1.2, -0.86];
/** Where your odds and ends are and how they're turned, from the middle of the shelf (along it, and out from the wall), or on the ground about you from `comfort` (across, and toward the door). */
const ODDS = {
  shelf: { bowl: [-0.52, 0.01, 0], journal: [-0.3, 0.0, 1.5], kit: [-0.03, -0.02, 0.06], figure: [0.19, -0.03, -0.3], cup: [0.27, 0.05, 0.6], cards: [0.36, -0.03, 0.15], harmonica: [0.38, 0.08, 0.2], pieces: [0.47, -0.05, 0], spoon: [0.55, 0.08, 1.2] },
  floor: { bowl: [-0.3, -0.12, 0], journal: [0, 0, 0.4], kit: [0.1, -0.28, 0.2], figure: [0.35, -0.1, 0.5], cup: [0.42, 0.2, 0.8], cards: [-0.2, 0.14, 0.7], harmonica: [0.27, 0.12, -0.5], pieces: [-0.35, 0.32, 0], spoon: [0.05, 0.32, -0.15] },
} as const;

/** What a room's walls, roof and floor are made of, and its flames. One set lasts a run, so going in again, or putting on a log, has no shaders to make. */
export class RoomMats {
  readonly frost = { value: 0 }; readonly wet = { value: 0 };
  /** How a cabin lies, for where its frost gathers: half its width and depth, and where its hearth is over x and z. All 0 in a hut. */
  readonly lie = { value: new THREE.Vector4() };
  readonly wall: THREE.Material; readonly pack: THREE.Material; readonly bough: THREE.Material; readonly heap: THREE.Material; readonly floor: THREE.Material;
  private flames: Flame[] = []; private trunks: THREE.Material | null = null; private walling: (pics: THREE.MeshLambertMaterialParameters) => THREE.Material;
  /** A cabin's wall logs, once their picture has come: the walls' own shader with another picture (./hewn.ts). */
  get logs() { if (!this.trunks && frontReady()) this.trunks = this.walling({ map: picture('hewn'), ...relief('hewn_n') }); return this.trunks; }
  /**
   * The country outside as it was last looked at, and what shows it at the door and the window. It's laid on by the way you look and not by
   * where you stand, as far-off things are: so it stays put as you walk about, and any shape beyond the wall will do to carry it.
   * The picture is a copy of the screen, where World3D.lookOut draws the country first and the room over it: there every shader is ready
   * as it is. An upright screen hasn't the dots across for it, so there it comes in two halves, the left one under the right.
   */
  seen = RoomMats.picture(4, 4);
  readonly eye = new THREE.PerspectiveCamera(Math.atan(OUTLOOK.up) * 360 / Math.PI, OUTLOOK.across / OUTLOOK.up, 0.3, 1200);
  readonly view = new THREE.ShaderMaterial({
    uniforms: { seen: { value: this.seen }, wide: { value: new THREE.Vector2(OUTLOOK.across, OUTLOOK.up) }, halves: { value: 1 }, edge: { value: new THREE.Vector2(0.01, 0.01) }, gain: { value: 1 } }, toneMapped: false, fog: false,
    vertexShader: 'varying vec3 to; void main() { vec4 w = modelMatrix * vec4(position, 1.0); to = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }',
    // As it was drawn: it has its tones and the screen's colours already. `edge`: half a dot, so one half's rim never runs into the other's.
    fragmentShader: `uniform sampler2D seen; uniform vec2 wide, edge; uniform float halves, gain; varying vec3 to;
      void main() {
        vec2 at = clamp(vec2(-to.x, to.y) / max(to.z, 0.05 * length(to)) / wide * 0.5 + 0.5, 0.0, 1.0);
        float which = min(floor(at.x * halves), halves - 1.0);
        vec2 uv = clamp(vec2(at.x * halves - which, at.y), edge, 1.0 - edge);
        gl_FragColor = vec4(texture2D(seen, vec2(uv.x, (uv.y + which) / halves)).rgb * gain, 1.0);
      }`,
  });
  private static picture(w: number, h: number) { const t = new THREE.FramebufferTexture(w, h); t.format = THREE.RGBFormat; t.internalFormat = 'RGB8'; t.minFilter = t.magFilter = THREE.LinearFilter; return t; } // as the screen is kept: no see-through
  /** The picture to copy the screen into: `halves` of them (1 or 2), one above the other, each `w` by `h` dots. */
  sight(w: number, h: number, halves: number): THREE.FramebufferTexture {
    const u = this.view.uniforms;
    if (this.seen.image.width !== w || this.seen.image.height !== h * halves) { this.seen.dispose(); u.seen.value = this.seen = RoomMats.picture(w, h * halves); }
    u.halves.value = halves; u.edge.value.set(0.5 / w, 0.5 / h); u.wide.value.set(OUTLOOK.up * w * halves / h, OUTLOOK.up);
    return this.seen;
  }
  /** The same picture as it's laid on the ground before a hut's open end, and on all beyond that (den.ts). */
  readonly yard = outMat(this.view);
  /** Daylight between the logs, and rain past the door. */
  readonly glint = new THREE.MeshBasicMaterial({ color: 0, toneMapped: false, fog: false });
  readonly rain = new THREE.LineBasicMaterial({ color: 0, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false, fog: false });
  /** How hard the air blows on the flames in here, and which way over x and z. */
  readonly draft = { value: 0 }; readonly blow = new THREE.Vector2(-1, 0);
  /** The fat lamp's flame (#273), and stale air (#268). */
  readonly wick = wickMat(this.draft, this.blow); readonly haze = staleMat();
  /** `shade`: the shadows of whatever light leads (shade.ts), which are the world's too. */
  constructor(private tex: Textures, readonly shade = new Shade()) {
    /**
     * Hoarfrost: a thin bloom, thicker in patches and grainy close to, as it is on cold wood. (In wide blotches it looked like snow blown in.) In a cabin (#276) it settles
     * first where the cold gets in: low in the corners where the logs cross, along the foot of the walls and round the door and the window. From there it feathers out over
     * the logs, up under the roof later, and last of all near the hearth. `near`: how far a place is from where it starts, in metres; `front`: how far it has come.
     */
    const frame = (x: number, y: number, w: number, h: number) => `length(vec2(max(abs(vWP.x - ${x.toFixed(2)}) - ${w.toFixed(2)}, abs(vWP.y - ${y.toFixed(3)}) - ${h.toFixed(3)}), max(uLie.y - vWP.z, 0.0)))`;
    const rime = { uniforms: { uFrost: this.frost, uDamp: this.wet, uLie: this.lie }, pars: `uniform float uFrost, uDamp; uniform vec4 uLie;
      float hoar(vec2 q) {
        float a = vnoise(q * 3.0), b = vnoise(q * 13.0 + 7.0), c = vnoise(q * 47.0), bloom = 0.1 + 0.4 * smoothstep(0.4, 0.72, a * 0.5 + b * 0.3 + c * 0.2);
        if (uLie.x <= 0.0) return uFrost * bloom;
        vec2 in2 = max(uLie.xy - abs(vWP.xz), 0.0); float y = max(vWP.y, 0.0), f = uFrost;
        float near = min(min(length(in2) * 0.6 + 0.3 * y, length(vec2(min(in2.x, in2.y), y)) + 0.05), min(min(${frame(0, 0.875, DOOR, 0.875)}, ${frame(PANE.x, PANE.y, PANE.w, PANE.h)} * 1.5 + 0.1), 1.6));
        near += 1.1 * smoothstep(1.7, 0.5, distance(vWP.xz, uLie.zw)) + 0.5 * smoothstep(1.3, 2.7, y);
        float core = smoothstep(0.7, 0.0, near); near += (0.3 + min(near, 1.0)) * (0.42 * (0.5 - a) + 0.3 * (0.5 - b));
        // Its edge: at first only single feathers, over the grain and along it, that thicken till they close.
        vec2 r = abs(2.0 * vec2(vnoise(q * vec2(9.0, 45.0) + a * 4.0), vnoise(mat2(0.8, 0.6, -0.6, 0.8) * q * vec2(27.0, 38.0) + vec2(b, a) * 5.0)) - 1.0); float feather = 1.0 - r.x * 0.45 - r.y * 0.55; feather *= feather;
        float much = clamp((1.5 * f + 3.1 * f * f * f - near) / (0.4 + 0.5 * f), 0.0, 1.0), rim = 1.0 - 1.6 * much;
        return smoothstep(rim, rim + 0.6, feather * 0.6 + c * 0.4) * mix(0.45, 1.0, much) * smoothstep(0.0, 0.12, f) * (bloom + core * (0.06 + 0.5 * max(0.0, 0.32 - bloom)));
      }` };
    const frosted = 'if (uFrost > 0.0) { vec3 an = abs(normalize(vWN)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.82, 0.92), hoar(an.y > 0.75 ? vWP.xz : an.x > an.z ? vWP.zy : vWP.xy) * (uLie.x > 0.0 ? 1.0 : 0.4)); }'; // (in a hut of boughs it's on the needles more than on what's behind them, and white wood hid how it's built)
    /**
     * A cabin's floor (#275) wasn't sawn: the wood let go along its grain in long slivers, one layer standing over the next, and here and there the axe has left a nick. It goes by
     * the pole's own place in the grain, so none runs on from one pole to the next. In the walls' own shader: a cabin's logs all lie higher.
     */
    const torn = `if (uLie.x > 0.0 && vWP.y < 0.01 && vWN.y > 0.7) {
        vec2 m = vec2(vMapUv.x * 2.6, vMapUv.y * 2.4), at = vec2(m.x / 0.21, m.y / 0.37), id = floor(at); at -= id; float fine = smoothstep(5.0, 1.5, distance(vWP, uEye));
        float a = vnoise(vec2(m.x * 15.0, m.y * 0.9)), b = vnoise(vec2(m.x * 90.0, m.y * 4.0)), s = fract(a * 3.0 + b * 0.16 + m.y * 0.3), k = h21(id + 3.0);
        diffuseColor.rgb *= (0.7 + 0.55 * a) * mix(1.0, mix(0.45, 1.0, smoothstep(0.0, 0.2, s) * smoothstep(1.0, 0.95, s)) * (0.9 + 0.3 * smoothstep(0.5, 0.95, s)) * (0.85 + 0.3 * b), fine);
        if (k > 0.82) { vec2 q = (at - vec2(0.5, 0.2 + 0.6 * h21(id + 9.0))) * vec2(0.21, 0.37); float t = q.y + q.x * (k * 6.5 - 5.9), on = smoothstep(0.05, 0.025, abs(q.x) + 0.02 * b); diffuseColor.rgb *= (1.0 - 0.7 * on * smoothstep(0.008, 0.0, abs(t))) * (1.0 + 0.4 * on * smoothstep(0.004, 0.012, t) * smoothstep(0.045, 0.02, t)); }
      }`;
    const walling = (pics: THREE.MeshLambertMaterialParameters) => patch(new THREE.MeshLambertMaterial({ ...pics, vertexColors: true, side: THREE.FrontSide }), { ...rime, key: 'room-wall', color: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(1.03, 1.0, 0.95), 0.62); if (uLie.x > 0.0 && vWP.y > 0.05 && vWP.y < 2.3) { vec2 off = uLie.xy - abs(vWP.xz); float n = abs(normalize(vWN).y); diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(0.5, 0.95, n) * smoothstep(0.3, 0.12, min(off.x, off.y)); }' + torn + frosted }); // gone grey with smoke and age, and dark where one log lies on another
    this.wall = walling({ map: tex.timber, normalMap: tex.timberN }); this.walling = walling;
    this.pack = duffMat(tex, 'room-pack', { ...rime, snow: false, color: frosted }); this.pack.side = THREE.FrontSide;
    // The boughs' undersides, dried brown by the fire.
    this.bough = patch(new THREE.MeshLambertMaterial({ map: tex.thatch, normalMap: tex.thatchN, vertexColors: true, side: THREE.FrontSide }), { ...rime, key: 'room-bough', color: frosted });
    const H = heaped(tex.strewn, true); this.heap = duffMat(tex, 'room-heap', { ...H, uniforms: { ...rime.uniforms, ...H.uniforms }, pars: rime.pars + H.pars, snow: false, wet: 0, color: H.color + frosted }); this.heap.side = THREE.FrontSide;
    this.floor = duffMat(tex, 'room-floor', { ...rime, snow: false, color: 'diffuseColor.rgb *= 1.0 - 0.6 * uDamp * smoothstep(0.55, 0.75, vnoise(vWP.xz * 1.6 + 9.0)); if (uLie.x > 0.0) ' + frosted });
  }
  flame(i: number) { return this.flames[i] ??= new Flame(i + 1, this.tex.flame, this.draft, this.blow); }
  dispose() { this.wall.dispose(); this.trunks?.dispose(); this.pack.dispose(); this.bough.dispose(); this.heap.dispose(); this.floor.dispose(); this.view.dispose(); this.yard.dispose(); this.glint.dispose(); this.rain.dispose(); this.wick.dispose(); this.haze.dispose(); this.seen.dispose(); for (const f of this.flames) f.dispose(); }
}

export class Room {
  readonly scene = new THREE.Scene();
  readonly pos = { x: 0, z: 0 };
  /** There's a flame in here. */
  burning = false;
  private plan: Plan; private kind: Kind;
  private shell: THREE.Group;
  private stuff = new THREE.Group();
  private key = ''; private come = '';
  private flames: Flame[] = []; private film: THREE.Texture | null;
  readonly smoke: Puffs; readonly sparks: Puffs;
  private fireLight = new THREE.PointLight(0xffb478, 0, 9, 1.6);
  /** Your headlamp, or the fat lamp while that burns (`lamplight`). */
  private lamp = new THREE.PointLight(0xdfe8ff, 0, 5, 1.6);
  /** The fat lamp's flame (#273), how well it burns, 0..1, and for how long it has; and how far your headlamp has come on since it went out. */
  private wick: LampFlame; private lit = 0; private litT = 0; private brow = 1;
  /** Stale air (#268), in a cabin; and when the next of it goes out at the door. */
  private haze: Haze | null = null; private outT = 0;
  private day = new THREE.DirectionalLight(0xdfe9f5, 0);
  private hemi = new THREE.HemisphereLight(0xc6d4e6, 0x54432f, 0.5);
  /** Daylight in at the door of a room you stand in. */
  private door = new THREE.SpotLight(0xffffff, 0, 8, 0.66, 0.9, 1.1);
  private puffT = 0;
  /** Green wood on the fire in here (#291); and in a cabin what the chimney lets down, or coughs up (#298). What's being done to it (deeds.ts); a flash of sparks; and who's told what there is to hear. */
  private sap = new Sap(); private mouth: HearthMouth | null = null; doing: Doing = { sweep: 0, snow: 0, ash: 0 }; flash = 0;
  heard: { spat(k: number): void; coughs(): void } = { spat() {}, coughs() {} };
  /** How black the hearth is, 0..1: by its fires, or by the tar in its chimney. */
  private black() { return blackened(this.stain(), this.st); }
  /** You're in here with the camera (a cabin), not looking in from above. */
  readonly walled: boolean;
  /** Too low to stand up in. */
  readonly stoops: boolean;
  /** Whether the camera is far enough off to have you in the picture. */
  showsYou = true;
  private back = 0;
  /** The light outside as it was last seen (World3D.lookOut): the sky's colour and strength, and what's coming down. Till then, by the clock. */
  readonly sky = new THREE.Color(0.8, 0.87, 1); bright = -1; weather = { snow: 0, rain: 0, wind: 0 };
  /** And the sun: how high (degrees), how squarely it stands before the wall with the door and the window in it (1 straight out from it, below 0 behind the cabin), and how much cloud there is, 0..1. */
  sun = { deg: 0, square: 0, grey: 1 };
  /** The minute of the run and the moment the country outside was last looked at. */
  private lookedAt = { minute: -1e9, real: -1e9 };
  private flakes: Puffs | null = null; private streaks: THREE.LineSegments | null = null; private fallT = 0;
  /** Which way the wind outside blows, over x and z in here. */
  private blows: [number, number];
  /** The thin places in a cabin's walls: `n` points into the room, and `on` is how squarely the wind blows on that wall. */
  private slits: { x: number; y: number; z: number; nx: number; nz: number; len: number; on: number }[] = [];
  /** A cabin's door (#245), how far shut it is, 0..1, and how long you'll have held it open yet, in seconds. */
  private leaf: THREE.Object3D | null = null; private closed = 0; private held = 0.35; private met: 'shut' | 'open' | null = null;
  /** Snow that has sifted in at them (#246): what's drawn of it, how deep that is, and the last few minutes' worth by the clock. */
  private yard: THREE.Mesh | null = null; private dusk = new THREE.Color(0x07080a);
  private drift = new THREE.Group(); private deep = 0; private fell = { at: -1, k: 0 }; private airT = 0; private siftT = 0;
  /** Something's boiling or cooking (#160), and how sooty the pot is by now. */
  steaming = false; private hung: { x: number; y: number; z: number; turn: number } | null = null; private hungDue = 0; private boil = 0; private use = new PotUse();
  private soot() { return this.g.s.kit.includes('pot') ? sootOf(this.use.count(this.g.s)) : 0; }
  readonly spin: { yaw: number; pitch: number; dist: number };

  /** `into`: the way the shelter lies from its doorstep (Camp.dirOf). `stain`: how sooty its hearth is by now, 0..1 (Camp.hearths). */
  constructor(private g: Game, readonly st: Structure, private mats: CampMats, private tex: Textures, private own: RoomMats, into: readonly [number, number] = [0, -1], private stain: () => number = () => 0) {
    this.film = tex.flame; own.frost.value = frostLevel(roomHeat(g, st), g.air); // there as you come in
    this.kind = st.type as Kind; const P = this.plan = PLANS[this.kind];
    this.pos.z = P.d / 2 - 0.35;
    this.walled = this.kind === 'cabin'; this.stoops = this.kind === 'debris'; this.blows = this.walled ? windIn(into) : [-1, 0]; own.blow.set(...this.blows);
    if (this.walled) own.lie.value.set(P.w / 2, P.d / 2, P.fire[0], P.fire[2]); else own.lie.value.set(0, 0, 0, 0);
    this.spin = this.walled ? { yaw: 0, pitch: 0.1, dist: BACK } : { yaw: 0, pitch: 0.24, dist: 2.6 };
    this.scene.background = this.dusk;
    if (!this.walled) {
      const u = own.yard.uniforms; u.from.value.set(0, MOUTH.high, P.d / 2 - MOUTH.in); u.tilt.value.set(Math.cos(MOUTH.tilt), Math.sin(MOUTH.tilt)); u.sill.value = P.d / 2 + SILL[this.kind]; u.fire.value.set(P.fire[0], P.fire[2], 0);
      const o = new THREE.Mesh(outside(this.kind, P), own.yard); o.renderOrder = -1; o.frustumCulled = false; this.yard = o; this.scene.add(o);
    }
    this.shell = this.build(); this.scene.add(this.shell, this.stuff, this.drift);
    const fog = { near: 50, far: 60, color: new THREE.Color(0) };
    this.smoke = new Puffs(220, tex.puff, fog); this.sparks = new Puffs(170, null, fog); if (this.walled) this.mouth = new HearthMouth();
    this.fireLight.position.set(P.fire[0], 0.6, P.fire[2]);
    this.wick = new LampFlame(own.wick, wickAt(LAMP_AT[this.kind])); this.lit = lampBurns(g) ? 1 : 0; this.scene.add(this.wick.mesh); // burning already as you come in
    // three.js makes every shader again for another number of lights or shadows, or no haze: a second's stop on a slow laptop, the first time in. So a
    // room has just what the world has with its lamps lit (World3D), though in here that shadow and the last light do nothing, and that haze only in stale air (stale.ts).
    this.day.castShadow = true; this.day.shadow.intensity = 0; this.day.shadow.autoUpdate = false; this.door.castShadow = true; this.door.shadow = own.shade as unknown as THREE.SpotLightShadow; // (which are the hearth's: shade.ts)
    this.scene.fog = new THREE.Fog(0, 1e4, 2e4);
    this.day.position.set(1.5, 2.6, P.d); this.scene.add(this.fireLight, this.lamp, this.day, this.hemi, this.door, this.door.target, this.smoke.points, this.sparks.points);
    if (this.walled) {
      this.day.position.set(0.5, 1.1, P.d); this.door.position.set(0.05, 1.45, P.d / 2 + 0.75); this.door.target.position.set(0, 0.1, -0.2);
      this.haze = new Haze(own.haze, P.w, P.d, P.fire, st.stale); this.scene.add(this.haze.mesh);
    } else { this.day.position.set(0.4, 1.3, P.d); this.hemi.groundColor.set(0x8a7458); }
    {
      this.flakes = new Puffs(420, tex.puff, fog);
      const n = 140, at = new Float32Array(n * 6); this.streaks = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage)), own.rain);
      this.streaks.frustumCulled = false; this.streaks.visible = false; this.scene.add(this.flakes.points, this.streaks);
    }
    this.refresh();
  }
  /**
   * What the hearth's shadows are drawn by (casts.ts): where its light is, how dark they are, 0..1 (its light comes back off the walls, so nothing's black), and what stands about. A hearth's flames lean out from under
   * the mantel: from right behind its edge everything over it would lie in the dark, and the meat on its line with it.
   */
  get casting() { const p = this.fireLight.position; return { how: this.walled ? HOW.hearth : HOW.round, at: this.from.set(p.x, p.y, p.z + (this.walled ? 0.27 : 0)), k: 0.7 * ease(0.4, 4, this.fireLight.intensity), among: [this.shell, this.stuff] }; } private from = new THREE.Vector3();
  private fireOf(): Structure | null { const g = this.g; return g.s.structures.find((f) => f.type === 'campfire' && f.built && g.coverFor(f)?.id === this.st.id) ?? null; }

  /** Walls and roof with only their inward faces, the floor, and the poles. */
  private build(): THREE.Group {
    const b = new Build(), M = this.mats, { w, d, h } = this.plan, r = rand(this.st.id * 7 + 3);
    const W: Grain = { mat: this.own.wall, strip: TIMBER.wood, end: 1, ends: '#ffffff' }, K: Grain = { ...W, strip: TIMBER.bark, end: 0 }, tint = () => WEATHERED[Math.floor(r() * 5)];
    /** Packed duff over a four-cornered patch, lumpy by `lump` metres. */
    const face = (pts: V[], col: THREE.ColorRepresentation, lump = 0, mat = this.own.pack) => {
      const [a, q, c, e] = pts.map((p) => new THREE.Vector3(...p)), g = new THREE.PlaneGeometry(1, 1, 18, 10), p = g.attributes.position, t = new THREE.Vector3(), s = new THREE.Vector3(), n = new THREE.Vector3().subVectors(q, a).cross(new THREE.Vector3().subVectors(e, a)).normalize();
      for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.5, y = p.getY(i) + 0.5; t.lerpVectors(a, q, x); s.lerpVectors(e, c, x); t.lerp(s, y).addScaledVector(n, -lump * (0.5 + 0.5 * Math.sin(x * 19 + y * 7) * Math.cos(y * 13 + x * 5))); p.setXYZ(i, t.x, t.y, t.z); }
      g.computeVertexNormals();
      if (mat !== this.own.pack) { const uv = g.attributes.uv, wide = a.distanceTo(q), high = a.distanceTo(e); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * wide / 1.5, uv.getY(i) * high / 1.5); }
      b.add(mat, g, col);
    };
    if (this.kind === 'cabin') {
      const o = 0.12;
      for (let i = 0; i < 68; i++) r(); // the boards this floor used to have drew these: the walls and their thin places stay as they were
      cabinFloor(b, W, this.own.floor, this.st.id, this.plan);
      const T = this.own.logs, S: readonly Seam[] = [0, 1, 2, 3].map((k) => seams(this.st.id * 5 + k, (k < 2 ? d : w) / 2, 8, 0.25, k === 2 ? (j) => (j > 3 && j < 8 ? 0.35 : 1) : undefined));
      const course = (from: V, to: V) => { const t = 0.94 + r() * 0.12; b.log(W, from, to, 0.125 * t, tint(), 0.125 * (2 - t), 10); };
      const e = w / 2 + 0.1; // the end walls run on past the side walls' faces, so no corner lets the light in
      /** One log of a wall, `to` its room side: of wall `k` from `a` to `c` along it, between its own seam and the next. */
      const trunk = (k: number, j: number, at: (s: number) => [number, number], a: number, c: number, to: [number, number], deep = 0.125) => { const g = hewn({ from: at(a), to: at(c), low: (s) => S[k](j, s), high: (s) => S[k](j + 1, s), at: a, deep, seed: this.st.id * 97 + k * 31 + j * 7 + Math.round(a * 9), color: tint(), face: to, bow: k === 2 ? 0.004 : 0.01 }); b.add(T!, g.side); };
      /** And the moss in the seam over it. */
      const caulk = (k: number, j: number, at: (s: number) => [number, number], a: number, c: number, to: [number, number], out: number) => { if (j < 7) b.add(this.own.pack, stuffed(at(a), at(c), a, (s) => S[k](j + 1, s), to, out, 0.034, this.st.id * 53 + k * 29 + j * 11 + Math.round(a * 9))); };
      const rear = (s: number): [number, number] => [s, -d / 2 - o];
      for (let j = 0; j < 8; j++) if (T) { r(); trunk(3, j, rear, -e, e, [0, 1]); caulk(3, j, rear, -w / 2, w / 2, [0, 1], 0.045); } else course([-e, 0.125 + j * 0.25, -d / 2 - o], [e, 0.125 + j * 0.25, -d / 2 - o]);
      face([[-w / 2, 0, -d / 2 - o], [w / 2, 0, -d / 2 - o], [w / 2, h, -d / 2 - o], [-w / 2, h, -d / 2 - o]], '#4a4029');
      /** A flat piece just behind a wall's face, `out` metres past its line: the chinking, or daylight where it's gone. */
      const flat = (mat: THREE.Material, x: number, y: number, z: number, nx: number, nz: number, len: number, high: number, col: THREE.ColorRepresentation, out = 0.03) =>
        b.add(mat, new THREE.PlaneGeometry(len, high), col, new THREE.Matrix4().makeBasis(new THREE.Vector3(nz, 0, -nx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 0, nz)).setPosition(x - nx * out, y, z - nz * out));
      /** Daylight in a crack: widest somewhere along it and drawn out to nothing at its ends. */
      const sliver = (x: number, y: number, z: number, nx: number, nz: number, len: number, out: number) => {
        const g = new THREE.PlaneGeometry(len, 0.011), p = g.attributes.position; p.setXY(0, -len / 2, 0.002); p.setXY(1, len * 0.14, 0.0055); p.setXY(2, -len * 0.18, -0.0045); p.setXY(3, len / 2, -0.001);
        if (T) { const k = nx > 0 ? 0 : nx < 0 ? 1 : nz > 0 ? 3 : 2, s = k < 2 ? z : x, j = Math.round(y / 0.25), way = k < 2 ? -nx : nz, mid = S[k](j, s); for (let i = 0; i < 4; i++) p.setY(i, p.getY(i) * 0.6 + S[k](j, s + way * p.getX(i)) - mid); } // (along the seam, which runs as its logs do)
        b.add(this.own.glint, g, 0xffffff, new THREE.Matrix4().makeBasis(new THREE.Vector3(nz, 0, -nx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 0, nz)).setPosition(x - nx * out, y, z - nz * out));
      };
      /** One course of a wall whose inward side faces (nx, nz), `len` long about (x, z): a half-round log, only the side toward the room, and the chinking behind it. */
      const half = (x: number, j: number, z: number, nx: number, nz: number, len: number) => {
        if (T) {
          const k = nx > 0 ? 0 : nx < 0 ? 1 : 2, at = (s: number): [number, number] => (k < 2 ? [x - nx * 0.06, s] : [s, z - nz * 0.06]), mid = k < 2 ? z : x; r();
          trunk(k, j, at, mid - len / 2, mid + len / 2, [nx, nz]); caulk(k, j, at, mid - len / 2, mid + len / 2, [nx, nz], 0.035); flat(this.own.pack, x, 0.125 + j * 0.25, z, nx, nz, len, 0.25, '#4a4029'); return;
        }
        const X = new THREE.Vector3(nx, 0, nz), Y = new THREE.Vector3(-nz, 0, nx), Z = new THREE.Vector3().crossVectors(X, Y);
        const g = new THREE.CylinderGeometry(0.125, 0.125, len, 7, 1, true, 0, Math.PI), uv = g.attributes.uv, v = r(); for (let i = 0; i < uv.count; i++) uv.setY(i, v + uv.getY(i) * len * 0.63);
        b.add(W, g, tint(), new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(x - nx * 0.06, 0.125 + j * 0.25, z - nz * 0.06));
        flat(this.own.pack, x, 0.125 + j * 0.25, z, nx, nz, len, 0.25, '#4a4029');
      };
      const worn = shelterLook(this.st, 0).gaps, zf = d / 2, P = PANE;
      /** A seam between two logs where the moss has shrunk or dropped out: a thin line of daylight, and a way in for the wind. */
      const slit = (x: number, y: number, z: number, nx: number, nz: number, len: number, out = 0.024) => { if (T) { const k = nx > 0 ? 0 : nx < 0 ? 1 : nz > 0 ? 3 : 2; y = S[k](Math.round(y / 0.25), k < 2 ? z : x) + 0.012; out = k === 3 ? 0.03 : -0.012; } sliver(x, y, z, nx, nz, len, out); this.slits.push({ x, y, z, nx, nz, len, on: Math.max(0, this.blows[0] * nx + this.blows[1] * nz) }); };
      this.slits = [];
      for (let j = 0; j < 8; j++) {
        for (const s of [-1, 1]) half(s * w / 2, j, 0, -s, 0, d + 0.12);
        // The front wall: a doorway seven courses high, and a window in two of them.
        const runs: [number, number][] = j === 7 ? [[-e, e]] : j === 4 || j === 5 ? [[-e, -DOOR], [DOOR, P.x - P.w], [P.x + P.w, e]] : [[-e, -DOOR], [DOOR, e]];
        for (const [from, to] of runs) half((from + to) / 2, j, zf, 0, -1, to - from);
      }
      // A few of them in any cabin, more in one that wants seeing to.
      for (const s of [-1, 1]) for (let i = 0, n = worn ? 10 : 3; i < n; i++) { const len = 0.06 + r() * r() * (worn ? 0.5 : 0.3); slit(s * w / 2, (1 + Math.floor(r() * 7)) * 0.25, -d / 2 + 0.3 + r() * (d - 0.6), -s, 0, len); }
      for (let i = 0, n = worn ? 5 : 2; i < n; i++) { const left = r() < 0.6; slit(left ? -1.9 + r() * 1.2 : 1.85 + r() * 0.25, (1 + Math.floor(r() * 6)) * 0.25, zf, 0, -1, 0.06 + r() * 0.2); }
      // The back wall is of whole logs, so its seams lie deeper; clear of the hearth.
      const q = rand(this.st.id * 7 + 5); for (let i = 0, n = worn ? 6 : 1; i < n; i++) slit(-0.5 + q() * 2.4, (1 + Math.floor(q() * 7)) * 0.25, -d / 2, 0, 1, 0.08 + q() * 0.25, 0.07);
      // Door posts, and the door of split boards hung on the outside of them, high and wide enough to cover the doorway when it's shut.
      for (const x of [-DOOR, DOOR]) b.plank(W, [x, 0.92, zf + 0.06], [0.1, 1.88, 0.3], '#a58f70');
      const D = new Build();
      for (let i = 0; i < 6; i++) D.plank(W, [0.085 + i * 0.165, 0.99 + (r() - 0.5) * 0.03, 0], [0.16, 1.97 + r() * 0.03, 0.045], tint(), [0, 0, (r() - 0.5) * 0.005]);
      for (const y of [0.38, 1.45]) D.plank(W, [0.497, y, -0.04], [0.11, 0.92, 0.035], '#a58f70', [0, 0, 1.57]);
      D.log(K, [0.86, 0.84, -0.085], [0.86, 1.1, -0.085], 0.016, '#b8a67c', 0.014, 6).log(K, [0.86, 0.87, -0.02], [0.86, 0.87, -0.085], 0.012, '#b8a67c', 0.012, 5).log(K, [0.86, 1.07, -0.02], [0.86, 1.07, -0.085], 0.012, '#b8a67c', 0.012, 5); // a pull of bent wood
      D.tone((x, y) => (0.6 + 0.35 * clamp(Math.min(x, 0.99 - x) / 0.2)) * (0.62 + 0.38 * clamp(1.6 - y * 0.55)));
      this.leaf = D.group(); this.leaf.position.set(-DOOR - 0.02, 0, zf + 0.23); this.leaf.rotation.y = mix(AJAR, SHUT, ease(0, 1, this.closed));
      // The window: its frame set in the wall, and a cross of sticks.
      for (const s of [-1, 1]) b.plank(W, [P.x + s * (P.w + 0.01), P.y, zf + 0.06], [0.05, P.h * 2 + 0.1, 0.27], '#a58f70').plank(W, [P.x, P.y + s * (P.h + 0.01), zf + 0.06], [0.05, P.w * 2 + 0.12, s < 0 ? 0.36 : 0.27], '#b39c7a', [0, 0, 1.57]);
      b.plank(W, [P.x, P.y, zf + 0.1], [0.03, P.h * 2, 0.03], '#a58f70').plank(W, [P.x, P.y, zf + 0.1], [0.03, P.w * 2, 0.03], '#a58f70', [0, 0, 1.57]);
      // The roof from underneath: poles side by side from the ridge to the eaves, and the boughs laid over them showing between.
      const eave = h + 0.03, ridge = h + 1.0, over = this.tex.thatch ? this.own.bough : this.own.pack, brown = this.tex.thatch ? new THREE.Color(0.95, 0.66, 0.4) : '#4d3c26';
      for (const s of [-1, 1]) {
        for (let i = 0; i < 19; i++) { const z = -d / 2 - 0.08 + i * (d + 0.16) / 18; b.log(K, [s * (w / 2 + 0.1), eave - 0.02, z], [s * 0.03, ridge, z + (r() - 0.5) * 0.04], 0.06, i % 3 ? '#a08a72' : '#8d7861', 0.05, 7); }
        face(s < 0 ? [[-w / 2 - 0.12, eave + 0.04, d / 2 + 0.2], [-w / 2 - 0.12, eave + 0.04, -d / 2 - 0.2], [0, ridge + 0.1, -d / 2 - 0.2], [0, ridge + 0.1, d / 2 + 0.2]] : [[w / 2 + 0.12, eave + 0.04, -d / 2 - 0.2], [w / 2 + 0.12, eave + 0.04, d / 2 + 0.2], [0, ridge + 0.1, d / 2 + 0.2], [0, ridge + 0.1, -d / 2 - 0.2]], brown, 0.03, over);
      }
      b.log(K, [0, ridge - 0.09, d / 2 + 0.1], [0, ridge - 0.09, -d / 2 - 0.1], 0.075, '#a08a72', 0.07, 8);
      // The top log of each side wall, that the roof poles lie on.
      /** One that lies by itself, level, as round as it's high. */
      const lone = (from: [number, number], to: [number, number], y: number, face: [number, number]) => { const a = -Math.hypot(to[0] - from[0], to[1] - from[1]) / 2, q = (r() - 0.5) * 0.02, t = (r() - 0.5) * 0.02, g = hewn({ from, to, low: (s) => y - 0.126 + q - t * s / a, high: (s) => y + 0.126 + q + t * s / a, at: a, deep: 0.125, seed: this.st.id * 61 + Math.round(y * 40) + Math.round(from[0] * 7 + from[1] * 13), color: tint(), face }); b.add(T!, g.side); };
      for (const s of [-1, 1]) if (T) lone([s * (w / 2 + 0.1), -d / 2 - 0.12], [s * (w / 2 + 0.1), d / 2 + 0.12], h + 0.07, [-s, 0]); else course([s * (w / 2 + 0.1), h + 0.07, -d / 2 - 0.12], [s * (w / 2 + 0.1), h + 0.07, d / 2 + 0.12]);
      // The gables, back and front.
      for (const s of [-1, 1]) {
        for (let j = 0; j < 4; j++) { const t = 1 - (j + 0.4) / 4; if (T) lone([-w / 2 * t, s * (d / 2 + o)], [w / 2 * t, s * (d / 2 + o)], h + 0.125 + j * 0.25, [0, -s]); else course([-w / 2 * t, h + 0.125 + j * 0.25, s * (d / 2 + o)], [w / 2 * t, h + 0.125 + j * 0.25, s * (d / 2 + o)]); }
        face([[s * w / 2, h, s * (d / 2 + o)], [-s * w / 2, h, s * (d / 2 + o)], [-s * 0.02, h + 1.05, s * (d / 2 + o)], [s * 0.02, h + 1.05, s * (d / 2 + o)]], '#4a4029');
      }
      // The hearth: a stone bay and its chimney, laid in clay.
      const F = this.plan.fire;
      if (M.gear) b.add(M.gear.stone, sootyHearth(this.black(), tarStep(this.st) > 2), 0xffffff, trs([F[0], 0, F[2]]));
      else b.box(this.own.pack, [F[0], 1.05, F[2] - 0.62], [0.95, 2.1, 0.3], '#5f5243');
      if (!M.gear) for (let i = 0; i < 46; i++) { const y = (i % 12) * 0.17, k = Math.floor(i / 12), x = F[0] + [-0.55, 0.55, -0.25, 0.25][k], z = k > 1 ? F[2] - 0.52 : F[2] - 0.3; if (k < 2 && y > 1.0) continue; stone(b, M.rock, i, [x + (r() - 0.5) * 0.08, 0.08 + y, z], [0.46, 0.25, 0.44], new THREE.Color(['#6a665f', '#7c766d', '#5a564f', '#77695a'][Math.floor(r() * 4)]).multiplyScalar(1 - hearthStain(this.black(), x - F[0], y, z - F[2])), [0, r() * 6, 0]); }
    } else {
      const kit: DenKit = { floor: this.own.floor, bough: this.tex.thatch ? this.own.bough : this.own.pack, heap: this.own.heap, bark: K, wood: W, M, boughs: !!this.tex.thatch, cord: (q, at, r, steep) => cord(q, M, at, r, steep) };
      floorWithin(b, kit, this.kind, this.plan);
      if (this.kind === 'aframe') aframeWithin(b, kit, this.plan, this.st.id); else debrisWithin(b, kit, this.plan, this.st.id);
    }
    // The corners keep some dark, and the smoke has browned the top.
    const dim = (x: number, y: number, z: number) => { const e = Math.min(w / 2 - Math.abs(x) + (this.kind === 'cabin' ? 0.1 : y * 0.5), d / 2 - Math.abs(z) + 0.1); return (0.55 + 0.45 * clamp(e / 0.35)) * (0.62 + 0.38 * clamp(1.6 - y * 0.55)); };
    b.tone(dim); const g = b.group(); if (this.leaf) g.add(this.leaf); g.traverse((o) => { o.castShadow = this.walled && (((o as THREE.Mesh).material === this.own.wall || (o as THREE.Mesh).material === this.own.logs) || (o as THREE.Mesh).material === M.gear?.stone); }); // the rafters, the door and its posts, and the hearth: nothing's behind the rest
    if (this.walled) for (const far of [new THREE.PlaneGeometry(40, 10).rotateY(Math.PI).translate(0, 3, d / 2 + 1.8), new THREE.PlaneGeometry(40, 1.8).rotateX(-Math.PI / 2).translate(0, -0.08, d / 2 + 0.9)]) g.add(new THREE.Mesh(far, this.own.view));
    return g;
  }

  /** Lays the room out again when what's in it has changed. */
  refresh() {
    const g = this.g, s = g.s, inv = s.inv, f = this.fireOf(), has = (k: string) => s.kit.includes(k);
    const food = ['berries', 'mushrooms', 'roots', 'bannock', 'flour', 'trailmix', 'pemmican', 'bars'].map((k) => Math.min(3, Math.ceil(inv[k] ?? 0)));
    const come = `${!!this.mats.fire}${gearReady()}${toolsReady()}${laidReady()}${cutReady()}${heldReady()}${this.walled && `${shelterLook(this.st, 0).gaps}${this.black()},${tarStep(this.st)}`}`, green = Math.min(12, greenLogs(g)), birch = Math.min(green, Math.round(green * g.count('green_birch') / Math.max(1, greenLogs(g))));
    const key = [f ? fireKey(f.fuel, f.coals) + woodKey(f) : '-', Math.min(12, timber(g)), green, birch, Math.min(8, g.count('stick')), food.join(''), hung(inv).map((x) => x.what).join(), g.count('water') > 0, g.count('spear') > 0, g.count('snowshoes') > 0, g.count('robe') > 0, !!this.st.curtain, g.count('cordage') > 0, g.count('firstaid') > 0, lampOwned(g), (s.carved ?? []).join(), this.soot(), come, hungKey(f && hungNow(g))].join('|');
    if (key === this.key) return;
    if (this.come !== come && this.key) { dispose(this.shell); this.shell = this.build(); this.scene.add(this.shell); } // the shapes came, the chinking went or was seen to, or the hearth got sootier, while you were in here
    this.key = key; this.come = come;
    for (const x of this.flames) x.mesh.removeFromParent(); this.flames = [];
    for (const c of [...this.stuff.children]) dispose(c);
    const M = this.mats, P = this.plan, b = new Build(), r = rand(this.st.id + 11), [bx, , bz] = P.bed, G = M.gear?.cool;
    if (f) {
      const fb = new Build(); campfire(fb, M, f, true, undefined, NARROW - 0.451 + P.round); const o = fb.group(false); o.position.set(P.fire[0], 0.02, P.fire[2]); o.scale.setScalar(0.92); this.stuff.add(o);
      if (f.fuel > 0) for (let i = 0; i < (this.film ? 2 : 3); i++) { const x = this.own.flame(i); x.mesh.position.set(P.fire[0] + [0, 0.13, -0.12][i], this.film ? 0.02 : 0.1, P.fire[2] + [0, 0.07, 0.05][i]); this.stuff.add(x.mesh); this.flames.push(x); }
    }
    // #292: your wet things on sticks by the hearth, clear of where you see to it from.
    const wet = f && hungNow(g); this.hung = null;
    if (wet) { const [fx, , fz] = P.fire, a = this.kind === 'cabin' ? (wet.back ? 0.72 : 0.9) : 2.2, far = hungFar(wet) * 0.94, side = P.w / 2 - 0.45, at = { x: clamp(fx + Math.sin(a) * far, -side, side), y: 0.02, z: fz + Math.cos(a) * far, turn: a }, hb = new Build(); hungClothes(hb, M.cut, wet); const o = hb.group(); o.position.set(at.x, at.y, at.z); o.rotation.y = a; this.stuff.add(o); this.hung = at; }
    // Tar (#298): baked on in black runs under the stone over the hearth, and flakes of soot lying about on the floor round it.
    if (this.walled) {
      const step = tarStep(this.st), q = rand(this.st.id + 298), [X, , Z] = P.fire;
      for (const c of crust(step, q)) b.ball(M.cut, [X + c.at[0], c.at[1], Z + c.at[2]], c.size, '#070605', [0, 0, 0], 7, 0.12, c.at[0] * 99);
      for (const c of fallenSoot(step, q)) b.add(M.cut, new THREE.CircleGeometry(c.r, 5).rotateX(-Math.PI / 2), '#0b0a09', trs([X + c.x, 0.014, Z + c.z], [0, c.turn, 0], [1, 1, 0.7]));
    }
    // The bed: boughs, then whatever you brought to put on them.
    const L = 1.9, bed = new Build(), over = new Build(); // `over`: what's pulled over you, which is turned back as you lie down (`cover`)
    const lift = this.bedUp = has('pad') ? 0.155 : 0.11, topped = g.count('robe') > 0 ? -0.44 : has('blanket') ? -0.5 : 0; // `topped`: from how far up the bed something lies over it that hangs down its sides, with the boughs under that
    if (this.tex.thatch) boughBed(bed, M, 0.86, L + 0.12, this.st.id, 0.11, undefined, undefined, has('groundsheet') || has('pad') || has('bag') || topped ? 0.1 : 0, topped ? (x, z) => (z > topped ? lift - 0.034 - (lift - 0.034) * 0.95 * Math.max(ease(0.27, 0.4, Math.abs(x)), ease(0.9, 1, z)) : Infinity) : undefined);
    else for (let i = 0; i < 60; i++) { const c = 0.5 + r() * 0.35; bed.card(M.bough, [(r() - 0.5) * 0.75, 0.04 + r() * 0.05, (r() - 0.5) * L], 0.55, 0.55, new THREE.Color(c, c, c * 0.9), [1.35 + r() * 0.2, r() * 6, 0]); }
    if (has('groundsheet')) bed.box(M.cloth, [0, 0.11, 0], [0.98, 0.015, L + 0.05], '#3d5a49');
    if (G) {
      const R = M.gear!.beds; if (has('pad')) bed.add(R, gear('pad'), 0xffffff, trs([0, 0.115, 0]));
      if (has('bag')) over.add(R, gear('bag'), 0xffffff, trs([0, lift, 0]));
      if (has('blanket') && !(g.count('robe') > 0)) over.add(R, gear(has('bag') ? 'blanket' : 'blanketlow'), 0xffffff, trs([0, lift + 0.01, 0]));
    } else {
      if (has('pad')) bed.box(M.cloth, [0, 0.145, 0], [0.62, 0.06, L - 0.05], '#d8752a');
      if (has('bag')) over.ball(M.cloth, [0, 0.23, 0.08], [0.36, 0.12, 0.86], '#27496d', [0, 0, 0], 16).ball(M.cloth, [0, 0.24, -0.78], [0.25, 0.1, 0.2], '#3c6a96', [0, 0, 0], 12);
      if (has('blanket') && !(g.count('robe') > 0)) over.box(M.cloth, [0.02, has('bag') ? 0.33 : 0.17, 0.35], [0.86, 0.05, 1.05], '#8f2f2a').box(M.cloth, [0.02, has('bag') ? 0.337 : 0.177, 0.6], [0.87, 0.045, 0.1], '#e4d9c2');
    }
    if (g.count('robe') > 0) robe(over, M.skins, M.plain, L, lift, has('bag') || has('blanket')); // #296
    this.hang();
    const bo = bed.group(); bo.position.set(bx, 0, bz); bo.rotation.y = P.along; bo.add(this.cover = over.group()); this.stuff.add(bo);
    /** Something of its own, for it isn't here while it's in your hands (HELD). */
    const loose = (name: string, draw: (q: Build) => void) => { const q = new Build(); draw(q); const o = q.group(); o.name = name; this.stuff.add(o); };
    // Wood, stacked against the wall.
    const logs = Math.min(12, timber(g)), [wx, , wz] = P.wood;
    if (cutReady()) for (const p of stacked(logs, Math.min(green, logs), birch)) b.add(M.bark.mat, shorter(p, 0.36, 0.76), 0xffffff, trs([wx + 0.05, 0.015, wz - 0.06], [0, Math.PI / 2, 0]));
    else for (let i = 0; i < logs; i++) { const row = i < 5 ? 0 : i < 9 ? 1 : 2, k = i - [0, 5, 9][row], left = logs - 1 - i, kind = left < Math.min(green, logs) ? (left < birch ? M.birch : M.spruce) : null; b.log(kind ?? M.bark, [wx - 0.18, 0.09 + row * 0.16, wz - 0.34 + k * 0.18 + row * 0.09], [wx + 0.28, 0.09 + row * 0.16, wz - 0.34 + k * 0.18 + row * 0.09], 0.085, kind ? (kind === M.birch ? '#c9c2b6' : ['#5c4637', '#6a5140', '#513e32'][i % 3]) : '#a08b75', 0.08, 9); }
    // Sticks stood up against the wall: each its own length and thickness, a little crooked, lighter where the bark's off.
    for (let i = 0, n = Math.min(8, g.count('stick')), q = rand(this.st.id * 7 + 3), s = Math.sign(wx), hut = this.walled ? 1 : 0.8; i < n; i++) {
      const x = wx + s * (0.02 + 0.05 * q()), z = wz + 0.56 + 0.2 * q(), tall = (0.62 + 0.34 * q()) * hut, r0 = 0.011 + 0.007 * q(), lean = s * (0.12 + 0.07 * q()), fan = (q() - 0.5) * 0.3, kink = (q() - 0.5) * 0.05, mid: V = [x + lean * 0.5 + kink, tall * 0.52, z + fan * 0.5 - kink], c = ['#c9b8a2', '#a8988a', '#d8c6aa', '#968779'][i % 4];
      b.log(M.bark, [x, 0.01, z], mid, r0, c, r0 * 0.88, 7).log(M.bark, mid, [x + lean, tall, z + fan], r0 * 0.88, c, r0 * 0.6, 7); if (i % 2) b.log(M.bark, mid, [mid[0] - s * 0.03, mid[1] + 0.07, mid[2] + (fan > 0 ? 0.05 : -0.05)], r0 * 0.45, c, r0 * 0.25, 5);
    }
    // Food on a line under the roof: across the room, or in a debris hut, where there's no height for that, along the slope over the wood.
    const [fx, fy, fz] = P.food, items = hung(inv), low = this.kind === 'debris', far = this.kind === 'aframe' ? 0.72 : 1, sag = 0.05 * Math.min(1, items.length / 4) + 0.015, on = (t: number): V => { const y = fy - sag * 4 * t * (1 - t); return low ? [fx, y - 0.16 * t, fz - 0.9 * t] : [fx + (t * 1.5 - 0.75) * far, y, fz]; }; // (it hangs by what's on it)
    if (items.length) { for (let i = 0; i < 8; i++) b.log(M.plain, on(i / 8), on((i + 1) / 8), 0.0045, '#a48c5f', 0.0045, 4); items.forEach(({ color, size, what }, i, a) => { const at = on(0.087 + (i + 0.5) * 0.826 / a.length); if (G) { const cut = what === 'joint'; b.add(M.gear!.food, gear(cut ? `slice${(i % 3 + 1) as 1 | 2 | 3}` : what), 0xffffff, trs(at, [0, (low ? Math.PI / 2 : 0) + (cut ? (i % 2 ? Math.PI : 0) + 0.25 * Math.sin(i * 2.3) : what === 'fishraw' ? i * 1.3 : 0), 0])); } else b.ball(M.plain, [at[0], at[1] - 0.17, at[2]], size, color, [0, i, 0], 8); }); }
    // Tools lean by the wall.
    const [tx, , tz] = P.tools, lean = -Math.sign(tx) * 0.14; let k = 0;
    const slot = () => tz - 0.45 + k++ * 0.17;
    if (has('axe') || has('hatchet')) {
      const z = slot(), big = has('axe'), h = big ? 0.8 : 0.42; // head down, the handle against the wall
      loose(big ? 'axe' : 'hatchet', (q) => q.add(M.tool ?? M.cut, M.tool ? tool(big ? 'axe' : 'hatchet') : toolShape(big ? 'axe' : 'hatchet', big ? 1.22 : 1.45, [0, 0, 0]), 0xffffff, new THREE.Matrix4().makeTranslation(tx + lean * 0.55, h * 0.5, z).multiply(new THREE.Matrix4().makeRotationZ(-lean * 1.4)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2))));
    }
    if (has('saw')) { const at = new THREE.Matrix4().makeTranslation(tx + lean, 0.72, slot()).multiply(new THREE.Matrix4().makeRotationZ(-lean * 1.4)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)); loose('saw', (q) => { if (M.tool) q.add(M.tool, tool('saw'), 0xffffff, at); else bowSaw(q, M.cut, at); }); } // on its nose against the wall
    if (has('bow')) { const z = slot(); bowAt(b, M, [tx + lean, 0.01, z], [tx + lean * 0.05, 1.24, z], [Math.sign(lean) * 0.96, 0, 0.28]); }
    if (has('line')) { const z = slot(); if (M.tool && heldReady()) b.add(M.tool, held('rod'), 0xffffff, new THREE.Matrix4().makeTranslation(tx + lean * 0.9, 0.13, z).multiply(new THREE.Matrix4().makeRotationZ(-lean * 0.7)).multiply(new THREE.Matrix4().makeRotationY(-Math.sign(lean) * Math.PI / 2)).multiply(trs([0, 0, 0], [Math.PI / 2, 0, 0], [0.76, 0.76, 0.76]))); else rod(b, M, [tx + lean, 0, z], [tx, 1.5, z]); } // the butt on the floor, the reel to the room
    if (has('shovel')) { const z = slot(); shovel(b, M, [tx + lean, 0.02, z], [tx, 0.72, z], Math.sign(lean)); }
    if (g.count('spear') > 0) { const z = slot(); spear(b, M, [tx + lean, 0, z], [tx, 1.6, z]); }
    if (g.count('snowshoes') > 0) { const z = slot() + 0.06; for (const q of [0, 0.05]) if (G) b.add(G, gear('snowshoe'), 0xffffff, new THREE.Matrix4().makeTranslation(tx + lean + q, 0, z).multiply(new THREE.Matrix4().makeRotationZ(lean > 0 ? 0.16 : -0.16)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2))); else b.ball(M.cut, [tx + lean * 0.5 + q, 0.4, z], [0.012, 0.4, 0.13], '#a88452', [0, 0, lean > 0 ? 0.18 : -0.18], 12); }
    // Odds and ends within reach.
    const [cx, , cz] = P.comfort, [px, pz] = this.potAt, board = this.kind === 'cabin', odd = ODDS[board ? 'shelf' : 'floor'], by = (n: keyof typeof odd, y = 0.004): V => [cx + odd[n][0], y, cz + odd[n][1]];
    if (board) { // a board split from a log, on two pegs driven into the wall
      const [sx, sy, sz] = SHELF; b.at = trs([sx, sy, sz], [0, -Math.PI / 2, 0]).multiply(trs([-cx, 0, -cz]));
      b.plank(M.wood, [cx, -0.02, cz], [1.34, 0.036, 0.235], '#8f7f6a', [0, 0, 0.006]); for (const x of [-0.5, 0.47]) b.log(M.bark, [cx + x, -0.052, cz - 0.17], [cx + x + 0.008, -0.05, cz + 0.155], 0.019, '#8a745a', 0.016, 8);
    }
    if (has('journal')) loose('journal', (q) => { q.at = b.at; journal(q, M, by('journal'), odd.journal[2]); });
    if (has('harmonica')) loose('harmonica', (q) => { q.at = b.at; harmonica(q, M, by('harmonica'), odd.harmonica[2]); });
    if (has('cards')) loose('cards', (q) => { q.at = b.at; cards(q, M, by('cards'), odd.cards[2]); });
    if (g.count('firstaid') > 0 && M.indoors) placeScan(b, M.indoors, 'kit', by('kit', 0), odd.kit[2], 0.55);
    else if (g.count('firstaid') > 0) b.box(M.cut, by('kit', 0.06), [0.22, 0.1, 0.15], '#c1272d').box(M.cut, by('kit', 0.112), [0.09, 0.005, 0.025], '#fff').box(M.cut, by('kit', 0.112), [0.025, 0.005, 0.09], '#fff');
    const turned = b.at, [sx, , sz] = P.sacks; b.at = null;
    ['trailmix', 'pemmican', 'bars', 'flour', 'bannock'].filter((q) => (inv[q] ?? 0) > 0).forEach((_, i) => { const c = ['#b89a5e', '#7b4a2c', '#486a86', '#e2dccb', '#c89a5a'][i]; if (G) b.add(G, gear('sack', c), c, trs([sx, 0, sz + i * 0.2], [0, i * 2.1, 0])); else b.ball(M.cloth, [sx, 0.09, sz + i * 0.2], [0.08, 0.1, 0.075], c, [0, 0, 0], 9); });
    b.at = turned;
    if ((inv.berries ?? 0) + (inv.mushrooms ?? 0) + (inv.roots ?? 0) > 0) { const B = by('bowl'); if (M.indoors) placeScan(b, M.indoors, 'bowl', by('bowl', 0), 1, 0.85); else b.log(M.cut, by('bowl', 0), by('bowl', 0.07), 0.09, '#a5814f', 0.12, 12); for (let i = 0; i < 26; i++) { const d = 0.062 * Math.sqrt((i + 0.4) / 26), k = 0.0085 + r() * 0.004; b.ball(M.cut, [B[0] + Math.cos(i * 2.4) * d, 0.078 + 0.014 * (1 - d / 0.062) + r() * 0.004, B[2] + Math.sin(i * 2.4) * d], [k, k * 0.95, k], ['#7d1418', '#9c1b1d', '#5e1016', '#8a2a20'][i % 4], [0, 0, 0], 6); } }
    const carved = s.carved ?? [];
    if (carved.includes('figure')) carvedMan(b, M, by('figure', 0), odd.figure[2]);
    if (carved.includes('spoon')) spoon(b, M, by('spoon', 0.002), odd.spoon[2]);
    if (carved.includes('cup')) cup(b, M, by('cup', 0), odd.cup[2]);
    if (carved.includes('pieces')) for (let i = 0; i < 6; i++) b.log(M.cut, [by('pieces')[0] + (i % 3) * 0.05, 0, by('pieces')[2] + (i > 2 ? 0.06 : 0)], [by('pieces')[0] + (i % 3) * 0.05, 0.05, by('pieces')[2] + (i > 2 ? 0.06 : 0)], 0.013, i % 2 ? '#c9a77a' : '#5b3d25', 0.009, 7);
    b.at = null;
    // The pot by the stones, where your right hand finds it from where you kneel to the fire; and the pan.
    if (has('pot') && M.tool) b.add(M.tool, sootyPot(this.soot(), true), 0xffffff, trs([px, 0.01, pz], [0, 0.7 + P.round, 0]));
    else if (has('pot') && M.indoors) b.add(M.indoors, sootyPot(this.soot()), 0xffffff, trs([px, 0.02, pz], [0, 0.7 + P.round, 0]));
    else if (has('pot')) b.log(M.cut, [px, 0.02, pz], [px, 0.19, pz], 0.11, new THREE.Color(0x6b7278).lerp(new THREE.Color(0x1c1a19), this.soot() * 0.8), 0.115, 14).log(M.cut, [px, 0.185, pz], [px, 0.19, pz], 0.1, g.count('water') > 0 ? '#24404d' : '#1b1e21', 0.1, 14);
    if (has('pan')) loose('pan', (q) => pan(q, M, [P.pan[0], 0.012, P.pan[2]], -0.35));
    // The fat lamp, by the bed. Without one there's a speck of what it's made of under the floor, so that making it in here has no shader to wait for.
    if (lampOwned(g)) { const lb = new Build(); fatLamp(lb, { mat: this.own.wall, strip: TIMBER.bark, end: 1, ends: '#8a7860' }, M.cut, LAMP_AT[this.kind]); const o = lb.group(); o.name = 'lamp'; this.stuff.add(o); } else b.box(M.cut, [0, -0.5, 0], [0.01, 0.01, 0.01]);
    this.stuff.add(b.group()); this.inHand(true);
  }
  /** Where the pot stands, over the floor: before you and to the right of the fire as you kneel to it, whichever side of it that is. */
  private get potAt(): [number, number] { const { fire: [x, , z], round } = this.plan, c = Math.cos(round), s = Math.sin(round); return [x + 0.62 * c + 0.3 * s, z + 0.3 * c - 0.62 * s]; }

  /** Walks you round the room; true once you've gone out by the door. */
  walk(mx: number, mz: number, k: number, dt: number): boolean {
    const l = Math.hypot(mx, mz);
    if (!l) return false;
    if (this.shot) { this.spin.pitch = this.yours ? this.spin.pitch : this.level; this.led = false; this.drop(0.8); } // the eye comes along behind you again
    const P = this.plan, v = 1.35 * k * dt / l, low = this.kind === 'debris';
    let x = this.pos.x + mx * v, z = this.pos.z + mz * v;
    const door = Math.abs(x) < 0.5;
    if (z > P.d / 2 - 0.25 && door && !(this.kind === 'debris' && this.fireOf() && z > P.d / 2 + 0.05)) {
      if (this.st.doorShut) this.held = 0.5; // a shut door swings open before you, and stays so while you're in it
      if (this.closed > 0.35) z = Math.min(z, Math.max(this.pos.z, P.d / 2 - 0.25)); else if (z > P.d / 2 + 0.1) return true;
    } else z = Math.min(z, P.d / 2 - 0.25);
    if (low && z > P.d / 2 - 0.02) return true;
    z = Math.max(z, -P.d / 2 + (this.kind === 'debris' ? 0.9 : 0.3));
    const hw = P.w / 2 - (this.kind === 'cabin' ? 0.32 : this.kind === 'aframe' ? 0.95 : 0.7); x = clamp(x, -hw, hw);
    const [fx, , fz] = P.fire, d = Math.hypot(x - fx, z - fz);
    if (this.fireOf() && d < 0.62) { x = fx + (x - fx) / (d || 1) * 0.62; z = fz + (z - fz) / (d || 1) * 0.62; }
    if (lampOwned(this.g)) { const [lx, , lz] = LAMP_AT[this.kind].at, q = Math.hypot(x - lx, z - lz); if (q < 0.34) { x = clamp(lx + (x - lx) / (q || 1) * 0.34, -hw, hw); z = Math.max(lz + (z - lz) / (q || 1) * 0.34, -P.d / 2 + (this.kind === 'debris' ? 0.9 : 0.3)); } } // round the lamp, too
    this.pos.x = x; this.pos.z = z;
    return false;
  }
  /** #296: the hide curtain, hung inside the door by its pole. You push it aside, toward the hinges, as you go through. */
  private hide: THREE.Group | null = null; private aside = 0;
  private get hinged() { return this.walled ? DOOR : DOORWAY[this.kind].foot; }
  private hang() {
    if (this.hide) { dispose(this.hide); this.hide = null; }
    if (!this.st.curtain) return;
    const M = this.mats, b = new Build(), D = this.hinged; b.at = trs([D, 0, 0]);
    curtain(b, { bark: { mat: this.own.wall, strip: TIMBER.bark, end: 0, ends: '#8a7860' }, cord: M.plain, skins: M.skins, pole: '#a08a72' }, this.kind, this.st.id);
    this.hide = b.group(false); this.hide.position.set(-D, DOORWAY[this.kind].high, this.plan.d / 2 - { cabin: 0.13, aframe: 0.16, debris: 0.3 }[this.kind]); this.hide.rotation.order = 'YXZ'; this.scene.add(this.hide);
  }
  private drape(dt: number) {
    const h = this.hide; if (!h) { this.aside = 0; return; }
    const near = Math.abs(this.pos.x) < 0.75 ? ease(0.75, 0.3, this.plan.d / 2 - this.pos.z) : 0; this.aside += (near - this.aside) * Math.min(1, dt * 5);
    h.scale.set(1 - 0.7 * this.aside, 1, 1 + 2.2 * this.aside); h.rotation.set(swayOf(performance.now() / 1000, this.weather.wind, this.closed > 0.5), -0.25 * this.aside, 0);
  }
  /** How much of the doorway is stopped, 0..1: by the door, or by the hide in it. */
  private get barred() { return Math.max(ease(0, 1, this.closed), this.hide ? 0.92 * (1 - this.aside) : 0); }
  /** Where a hand is putting the door (true: shut), before the rules have it so, and how long that's believed, in seconds. */
  private put: boolean | null = null; private putFor = 0;
  /** A hand has hold of the door: it goes the way it's pushed or pulled from now on, and by the time the job is done the rules say the same. */
  swing(shut: boolean) { if (this.leaf) { this.put = shut; this.putFor = 1.6; } }
  /** Moves the door toward where it's been put: shut, but for when somebody is going through it. */
  private hinge(dt: number) {
    if (this.put !== null && ((this.putFor -= dt) < 0 || !!this.st.doorShut === this.put)) this.put = null;
    const was = this.closed, want = (this.put ?? this.st.doorShut) && !this.held ? 1 : 0; this.held = Math.max(0, this.held - dt); // (asked before this frame's time is off it: where a frame takes half a second, the door would never open)
    this.closed = clamp(was + clamp(want - was, -dt / 0.4, dt / 0.55)); if (this.closed === 1 && was < 1) this.met = 'shut'; else if (was === 1 && this.closed < 1) this.met = 'open';
    this.leaf!.rotation.y = mix(AJAR, SHUT, ease(0, 1, this.closed));
  }
  /** Whether the door has met its frame since this was last asked, or left it, for the sound of it. */
  knock(): 'shut' | 'open' | null { const k = this.met; this.met = null; return k; }
  /** Whether a place on the screen (-1..1, across and up) is the doorway, or the door in it. */
  doorAt(x: number, y: number, cam: THREE.Camera): boolean {
    if (!this.leaf) return false;
    const a = cam.position, d = new THREE.Vector3(x, y, 0.5).unproject(cam).sub(a), t = (this.plan.d / 2 - a.z) / d.z, across = a.x + d.x * t, up = a.y + d.y * t;
    return t > 0 && Math.abs(across) < DOOR + 0.05 && up > -0.05 && up < 1.85;
  }
  /** Fills in the air (°F) you breathe in here, for your breath. */
  air = 40;
  /** How dark it is outside, 0..1, by the clock: the sky itself isn't kept up while you're in here. */
  dark = 0; private hearth = new THREE.Vector3();
  /** Where you kneel to see to the fire in here, `away` metres off, and which way you face (yaw). */
  fireside(away: number): Place { const { fire: [x, , z], round } = this.plan; return before(x, z, round, away); }
  /** Where a job is done in here, for World3D to walk you to, or null if it's done where you are. `act`: how it's shown (null: a light struck, or a chimney seen to); `way`: how the work lies from between your feet (approach.ts), if not as the act has it. */
  placeFor(id: string, act: Act | null, way?: { far: number; round: number }): Place | null { const p = placeIn(this.kind, id, act, LAMP_AT[this.kind].at, this.hung, way, !!this.st.doorShut, this.g.s.heft === 'wood'); this.dip = p?.lift ?? 0; this.near = this.stoops && id === 'lamp'; return p; }
  /** And the way there, in place of a `Way` (approach.ts). */
  wayTo(from: Stance, to: Stance) { return new Walk(from, to); }

  // ---- Somebody at work in here

  /** What they're at, and for how long they have been, ms (less than 0: on the way to it). */
  private act = ''; private ms = 0;
  /**
   * Told each frame what's in your hands, by the name of its act, till you've put it away again; and how long it has been. What you hold isn't lying about as well, the door goes with your hand,
   * the lamp catches from it, and the bed's cover is turned back for you and drawn up.
   */
  using(act: string | null, ms = 0) {
    const now = act ?? '', was = now === this.act ? this.ms : -1e9; if (now !== this.act) this.thing = HELD.find(([, by]) => by.test(now))?.[0] ?? ''; this.act = now; this.ms = ms;
    // Shut, it's pulled to from where it stands, and that takes it a moment longer than your arm; open, it goes from under your hands.
    if (now === 'build-door-pull' && was < 110 && ms >= 110) this.swing(true); if (now === 'build-door-push' && was < 470 && ms >= 470) this.swing(false);
    this.inHand();
  }
  /** Leaves out of the room what's in your hands. Things come out from behind your hip a moment after you reach for them. */
  private inHand(laid = false) { const gone = this.ms > 170 ? this.thing : ''; if (gone === this.gone && !laid) return; this.gone = gone; for (const o of this.stuff.children) if (o.name) o.visible = o.name !== gone; }
  /** Which of them it is, by its name (HELD), or none; and which isn't lying there now. */
  private thing = ''; private gone = '';
  /** What's over you on the bed; how far it's turned back over the foot of it, 0..1; and how high the bed is under it, metres. */
  private cover: THREE.Group | null = null; private back2 = 0; private bedUp = 0.11;
  private covers(dt: number) {
    const C = this.cover, asleep = this.act.startsWith('sleep-'), to = asleep ? 1 : this.back2 > 0 && Math.hypot(this.pos.x - this.plan.bed[0], this.pos.z - this.plan.bed[2]) < 1.3 ? 1 : 0; if (!C) return;
    this.back2 = clamp(this.back2 + clamp(to - this.back2, -dt / 0.9, asleep && this.ms > -500 ? dt / 0.6 : 0)); const k = ease(0, 1, this.back2), long = mix(1, 0.34, k), high = mix(1, 1.15, k);
    C.scale.set(1, high, long); C.position.set(0, this.bedUp * (1 - high), 0.97 * (1 - long)); C.visible = !(asleep && this.ms > 1230 && this.ms < 3200);
  }
  /** How high what's underfoot is, metres: the floor, or the boughs of the bed, that give a little. */
  private high(x: number, z: number): number {
    const { bed: [bx, , bz], along } = this.plan, c = Math.cos(along), s = Math.sin(along), u = Math.abs((x - bx) * c - (z - bz) * s), v = Math.abs((x - bx) * s + (z - bz) * c);
    return (this.bedUp - 0.025) * ease(0.47, 0.38, u) * ease(1.04, 0.94, v);
  }
  /** Where you're drawn. On the way to a job you go round the fire, and not through it; and the job's place may have you a little lower. */
  private stand = new THREE.Vector3(); private dip = 0; private low = 0; private near = false; // (lighting a lamp in a debris hut, your head's in its roof: it's seen with your own eyes)
  get at(): THREE.Vector3 {
    const { fire: [fx, , fz] } = this.plan; let { x, z } = this.pos; const d = Math.hypot(x - fx, z - fz); if (d < 0.68 && this.fireOf()) { x = fx + (x - fx) / (d || 1) * 0.68; z = fz + (z - fz) / (d || 1) * 0.68; }
    return this.stand.set(x, 0.02 + this.high(x, z) + this.low, z);
  }
  /** The lie of what's about your feet, from there, for PersonState.ground. */
  readonly under = (dx: number, dz: number) => { const { x, y, z } = this.stand; return 0.02 + this.high(x + dx, z + dz) - y; };

  /** The fire in here and the draft on it, for the air that wavers over it (shimmer.ts, #318): a hearth's heat goes up the chimney. */
  hot(): { fires: Hot[]; about: About } {
    const f = this.fireOf(), [x, , z] = this.plan.fire; return { fires: f ? [{ st: f, at: this.hearth.set(x, 0.02, z), size: this.walled ? 0.8 : 0.92, flue: this.walled }] : [], about: { wind: this.walled ? this.own.draft.value : 0, blow: this.own.blow, you: this.showsYou ? this.at : null } };
  }
  /** Snow, or wet earth, has landed on the fire (#298). */
  douse(k: number) { const dark = this.dark, day = Math.min(1, this.bright < 0 ? 1 - dark : this.bright) * (1 - 0.85 * dark); this.mouth?.douse(this.plan.fire, this.smoke, k, day, this.burning || this.st.flue !== undefined ? 0.7 : 0.1); }

  update(dt: number) {
    const g = this.g, f = this.fireOf(), heat = roomHeat(g, this.st), warm = warmth(heat), dark = this.dark = darkness(dayOf(g.s.minute), hourOf(g.s.minute)), t = performance.now();
    this.refresh(); this.covers(dt); this.low += ((this.act === 'lamp-lit' && this.ms > 0 ? this.dip : 0) - this.low) * Math.min(1, dt * 7);
    this.air = roomAir(g.air, warm);
    const want = frostLevel(heat, g.air); this.own.frost.value += clamp(want - this.own.frost.value, -dt * 0.12, dt * 0.15); this.own.wet.value = this.kind === 'cabin' ? 0 : wetPatches(g.groundDamp(this.st)) / 3;
    const L = fireLook(f?.fuel ?? 0, f?.coals), burning = this.burning = !!f && f.fuel > 0, glow = burning ? L.a : f && coalStep(f.coals) ? 0.12 * L.a : 0;
    if (this.walled) { this.hinge(dt); this.drape(dt); this.drafts(dt, dark, glow); } else { this.drape(dt); this.own.draft.value = U.wind.value; }
    const gutter = this.walled ? this.own.draft.value : 0;
    const B = burning ? burnOf(f!) : null, flue = this.st.flue !== undefined, few = view.dpr === 1 && view.canBeSharp ? 0.55 : 1;
    if (B) {
      const k = FIRE_SIZE[fireTier(f!.fuel)] * 0.8 * (1 - 0.15 * gutter), W = this.film ? [0.82, 0.62] : [0.95, 0.65, 0.6], H = this.film ? [1.2, 0.85] : [1.25, 0.9, 0.75], on = this.film ? [1, 0.85] : [1, 0.9, 0.9];
      this.flames.forEach((x, i) => { const a = dance(B.dull, i + this.st.id, t / 1000); x.set(W[i] * k * B.wide, H[i] * k * B.tall * (0.55 + 0.45 * a) * (flue ? 1.3 : 1), on[i] * B.bright * (0.35 + 0.65 * a), B.dull); }); // (a chimney on fire drags them up it)
    }
    const fl = 1 + (Math.sin(t / 90) * 0.05 + Math.sin(t / 37) * 0.03 + Math.random() * 0.03) * (1 + 2 * L.flicker + 3 * gutter);
    this.fireLight.color.set(burning ? 0xffb478 : 0xff5a24); this.fireLight.intensity = (burning ? 17 * L.a * B!.bright ** 1.6 * (1 - 0.3 * B!.dull * (1 - dance(1, this.st.id, t / 1000))) : f && coalStep(f.coals) ? 2.2 * L.a : 0) * fl;
    // The chimney burning over it throws a hard uneasy light down on the stones; and sparks off a rod, a white wink.
    if (flue) { this.fireLight.color.set(0xff9a4e); this.fireLight.intensity += 13 * (0.72 + 0.28 * Math.sin(t / 61) * Math.sin(t / 143)) * (0.85 + 0.15 * Math.random()); }
    if (this.flash > 0.01) { const I = this.fireLight.intensity, add = 6 * this.flash; this.fireLight.color.lerp(WINK, add / (add + I + 0.01)); this.fireLight.intensity = I + add; this.flash *= Math.exp(-dt * 11); }
    const snow = snowCover(g.season);
    if (this.walled) this.daylight(dt, dark, glow);
    else this.through(dt, dark, glow);
    this.lamplight(dt, dark, burning); this.staleness(dt, dark, glow);
    if (L.smokeEvery && this.kind !== 'cabin') { this.puffT += dt * 1000 * (1 + 1.6 * (B?.dull ?? 0)); if (this.puffT > L.smokeEvery) { this.puffT = 0; const [x, , z] = this.plan.fire; this.smoke.add(x, 0.6, z, (Math.random() - 0.5) * 0.1, 0.5, (Math.random() - 0.5) * 0.1, 3, 0.2, 1.1 * (B?.plume ?? 1), Math.min(0.8, L.smokeA * 0.8 * (B ? B.smoke / 0.85 : 1)), [0.5, 0.48, 0.46], 0, PUFF.smoke); if (burning && Math.random() < 0.4) this.sparks.add(x, 0.4, z, (Math.random() - 0.5) * 0.5, 1.2, (Math.random() - 0.5) * 0.5, 0.8, 0.03, 0.01, 1, [1, 0.6, 0.2], 0.4); } }
    this.hungDue = this.hung ? hungWisps(this.smoke, this.hung, hungSteam(g) * 0.6, this.hungDue, dt, 0, steamTone(dark, 0)) : 0;
    // Wet wood spitting and steaming, and what the chimney lets down.
    const day = Math.min(1, this.bright < 0 ? 1 - dark : this.bright) * (1 - 0.85 * dark), k = 0.16 + 0.5 * day, F = this.plan.fire;
    if (B) this.sap.update(dt, f!, B, this.hearth.set(F[0], 0.02, F[2]), 0, this.walled ? 0.8 : 0.92, this.smoke, this.sparks, [k + 0.42 * glow, k + 0.29 * glow, k + 0.2 * glow], few, this.heard.spat);
    this.mouth?.update(dt, this.st, f, F, this.smoke, this.sparks, day, glow, few, this.doing, this.heard.coughs);
    const by = cooksIn(this.act); if (this.steaming && !(by && this.ms < 600)) { // off the pan or the stick in your hand, off the pot, or off the fire if that's all there is
      const pot = !by && this.g.s.kit.includes('pot'), [fx, , fz] = this.plan.fire, [px, pz] = this.potAt, r = this.plan.round, x = pot ? px : fx + Math.sin(r) * 0.16, z = pot ? pz : fz + Math.cos(r) * 0.16, high = pot ? 0.24 : 0.56;
      this.boil += dt * 11 * (view.dpr === 1 && view.canBeSharp ? 0.5 : 1);
      for (; this.boil > 1; this.boil--) this.smoke.add(x + (Math.random() - 0.5) * 0.1, high, z + (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.06 + this.blows[0] * gutter * 0.6, 0.4 + Math.random() * 0.2, (Math.random() - 0.5) * 0.06 + this.blows[1] * gutter * 0.6, 1.7, 0.08, 0.5, 0.6, [0.9, 0.9, 0.88], 0, PUFF.wisp);
    }
    this.smoke.update(dt, 0); this.sparks.update(dt, 0);
  }
  /** A hut is lit from its open end: daylight lies over the sill and on the floor inside it, and fades toward the back. What the boughs throw back of it is little, and green. `fire`: how bright that is, 0..1. */
  private through(dt: number, dark: number, fire: number) {
    const k = this.bright < 0 ? 1 - dark : this.bright, c = this.sky, lit = Math.min(k, 1.3), P = this.plan, shut = 0.7 * this.barred, low = this.kind === 'debris';
    this.door.color.copy(c); this.door.intensity = mix(17, 6.5, shut) * lit; this.door.angle = 1.05; this.door.position.set(0.1, low ? 1.1 : 1.75, P.d / 2 + (low ? 0.9 : 1.1)); this.door.target.position.set(0, low ? 0.1 : 0.25, -P.d / 2 + 0.4);
    this.day.color.copy(c); this.day.intensity = mix(0.3, 0.12, shut) * lit;
    const cool = mix(0.68, 0.27, shut) * lit, warm = 0.03 + 0.11 * fire + 0.05 * this.lit; this.hemi.intensity = cool + warm; this.hemi.color.setRGB(mix(1, c.r * 0.94, cool / (cool + warm)), mix(0.74, c.g, cool / (cool + warm)), mix(0.5, c.b * 0.88, cool / (cool + warm)));
    this.own.view.uniforms.gain.value = mix(1.1, 0.55, dark); this.own.yard.uniforms.fire.value.z = fire * (0.3 + 1.1 * dark) * (low ? 1.4 : 1);
    this.falling(dt, k, fire, shut, P.w * 0.6);
  }
  /**
   * The fat lamp (#273) and your headlamp are one light, for another would have every shader made again: while the fat lamp burns that's where it is, small, golden and all but
   * steady, fire or no fire, and you've no need of the other. It takes a moment to catch, and to go out; then your headlamp comes on again if it's dark.
   */
  private lamplight(dt: number, dark: number, burning: boolean) {
    const L = this.lamp, on = lampBurns(this.g) || this.act === 'lamp-lit' && this.ms > 1180, draft = this.own.draft.value; this.lit = clamp(this.lit + clamp((on ? 1 : 0) - this.lit, -dt / 0.9, dt / 0.62)); this.litT += dt; // (it takes from the twig as your hand leaves it)
    if (this.lit > 0) {
      this.brow = 0; L.color.set(LAMP.color); L.distance = LAMP.reach; L.decay = LAMP.decay; L.position.copy(this.wick.mesh.position); const { x, z } = L.position, far = Math.hypot(x, z); L.position.set(x * (1 - LAMP.out / far), L.position.y + LAMP.over, z * (1 - LAMP.out / far));
      L.intensity = LAMP.power * (burning ? 0.7 : 1) * ease(0, 1, this.lit) * steady(this.litT, draft); // (by a fire it shows for less)
      if (!this.walled) this.hemi.color.lerp(GOLD, 0.6 * this.lit * dark); // what the boughs throw back of it; a cabin's logs have theirs in `daylight`
    } else { const twig = this.act === 'lamp-lit' && this.ms > 500; this.brow = clamp(this.brow + clamp((twig ? 0.3 : 1) - this.brow, -dt / 0.9, dt / 0.5)); // (it's turned down as you hold the twig to the wick, so the room doesn't blink as the one gives way to the other)
      L.color.set(0xdfe8ff); L.distance = 5; L.decay = 1.6; L.intensity = dark > 0.3 && !burning ? dark * 5 * this.brow : 0; L.position.set(this.pos.x, 1.6, this.pos.z); }
    this.wick.set(this.lit, this.haze?.thick ?? 0);
  }
  /** Stale air (#268): how thick it hangs, by the rules, and what lights it; and with the door open what's going out at the top of the doorway, as warm air does. `fire`: how bright that is, 0..1. */
  private staleness(dt: number, dark: number, fire: number) {
    const H = this.haze; if (!H) return;
    const few = view.dpr === 1 && view.canBeSharp, open = 1 - this.barred, day = Math.min(1, this.bright < 0 ? 1 - dark : this.bright) * (1 - 0.85 * dark), any = Math.random, q = this.sun;
    H.update(dt, this.st.stale ?? 0, { sky: this.sky, day, open, fire, lamp: this.lit, fresh: pace.level > 4 ? 0 : shaftIn(q.deg, q.square, q.grey, day), low: ease(30, 8, q.deg) * (1 - ease(0.25, 0.8, q.grey)) * ease(-0.05, 0.5, q.square), dust: this.calm ? 0 : pace.level > 2 ? 1 : 2 }, this.door, this.wick.mesh.position, this.pos, few, this.scene.fog as THREE.Fog);
    if (open < 0.4 || H.thick < 0.03) { this.outT = 0; return; }
    const c = this.sky, k = 0.2 + 0.46 * day, tone: [number, number, number] = [mix(c.r, 0.8, 0.5) * k + 0.1 * fire, mix(c.g, 0.86, 0.5) * k + 0.055 * fire, mix(c.b, 1, 0.5) * k + 0.03 * fire];
    for (this.outT += dt * 15 * open * (few ? 0.5 : 1); this.outT > 1; this.outT--) this.smoke.add((any() - 0.5) * DOOR * 1.5, 1.5 + any() * 0.17, this.plan.d / 2 - 0.45 + any() * 0.3, (any() - 0.5) * 0.12, 0.02 + any() * 0.05, 0.55 + any() * 0.4, 1.5 + any() * 0.8, 0.22, 0.85 + any() * 0.35, 0.7 * Math.min(1, 0.25 + H.thick), tone, -0.12, PUFF.smoke);
  }
  /**
   * The weather that gets in where the chinking has worn out (#246), on the side the wind blows on: a draft that leans the flames, cold air that
   * steams a little as it comes in and sinks along the wall, and in a snowstorm fine snow, that lies there after. Nothing of it while the chinking is sound.
   */
  private drafts(dt: number, dark: number, fire: number) {
    const w = this.weather, leak = leaks(this.st.wear), hard = leak * w.wind, t = performance.now() / 1000, any = Math.random;
    this.own.draft.value = hard * (0.8 + 0.2 * Math.sin(t * 1.1 + 2 * Math.sin(t * 0.37)));
    const tick = Math.floor(this.g.s.minute / 10); if (leak && this.fell.at !== tick) this.fell = { at: tick, k: sifted(this.g) };
    const deep = Math.round(leak * this.fell.k * 8) / 8; if (deep !== this.deep) this.settle(deep);
    const ways = hard > 0.01 ? this.slits.filter((s) => s.on > 0.2) : []; if (!ways.length) return;
    const k = this.bright < 0 ? 1 - dark : this.bright, c = this.sky, few = view.dpr === 1 && view.canBeSharp ? 0.5 : 1, day = Math.min(0.8, 0.05 + k * 0.5), lit: [number, number, number] = [mix(c.r, 1, 0.5) * day + 0.34 * fire, mix(c.g, 1, 0.5) * day + 0.26 * fire, mix(c.b, 1, 0.5) * day + 0.19 * fire];
    /** Somewhere along one of the thin places, just inside it. */
    const at = () => { let s = ways[Math.floor(any() * ways.length)]; if (any() > s.on) s = ways[Math.floor(any() * ways.length)]; const u = (any() - 0.5) * s.len; return { s, x: s.x + s.nx * 0.05 + s.nz * u, z: s.z + s.nz * 0.05 - s.nx * u }; };
    const cold = 0.35 + 0.65 * ease(45, 10, this.g.air); // the colder it is, the more the air steams
    for (this.airT += dt * 9 * hard * few; this.airT > 1; this.airT--) { const { s, x, z } = at(), v = 0.25 + any() * 0.35 + hard * 0.3; this.smoke.add(x, s.y, z, s.nx * v, -0.06 - any() * 0.12, s.nz * v, 1.7 + any() * 0.9, 0.07, 0.55 + any() * 0.25, (0.16 + 0.14 * hard) * cold, lit, 0.05, PUFF.wisp); }
    for (this.siftT += dt * 110 * hard * Math.pow(w.snow, 0.7) * few; this.siftT > 1; this.siftT--) {
      const { s, x, z } = at(), v = 0.4 + any() * 0.9, fall = 1.6 + any() * 1.4, secs = Math.min(1.25, Math.sqrt(2 * s.y / fall)), size = 0.013 + any() * any() * 0.02;
      this.flakes!.add(x, s.y, z, s.nx * v + (any() - 0.5) * 0.25, -0.02, s.nz * v + (any() - 0.5) * 0.25, secs, size, size, 0.95, [lit[0] + 0.12, lit[1] + 0.12, lit[2] + 0.13], fall);
    }
  }
  /** Lays the snow that has sifted in, `deep` of 1: a low bank along the foot of each wall the wind blows on, deepest under the thin places, and a little on the logs below those. */
  private settle(deep: number) {
    this.deep = deep; for (const c of [...this.drift.children]) dispose(c);
    if (!deep) return;
    const b = new Build(), M = this.mats.snow, { w, d, fire } = this.plan, r = rand(this.st.id + 29), wave = r() * 6;
    // What's caught on the round of the log below a thin place: over its shoulder from the seam, further here than there, and run out toward the ends.
    for (const s of this.slits) if (s.on > 0.3) {
      const long = s.len * 1.2 + 0.07, back = s.nz > 0 ? -0.12 : -0.06, g = new THREE.PlaneGeometry(1, 1, Math.ceil(long * 60), 4), p = g.attributes.position, k = r() * 9;
      for (let i = 0; i < p.count; i++) {
        const t = p.getX(i), q = 0.5 - p.getY(i), much = deep * s.on * (1 - 4 * t * t) * (0.68 + 0.22 * Math.sin(t * long * 26 + k) + 0.1 * Math.sin(t * long * 71 + k * 2)), turn = 0.16 + q * (0.08 + 0.62 * much), up = 0.125 + (q < 1 ? 0.0015 + 0.009 * much * Math.sin(Math.PI * (0.35 + 0.65 * q)) : -0.002), out = back + up * Math.sin(turn);
        p.setXYZ(i, s.x + s.nx * out + s.nz * t * long, s.y - 0.125 + up * Math.cos(turn), s.z + s.nz * out - s.nx * t * long);
      }
      g.computeVertexNormals(); b.add(M, g, SNOW);
    }
    /** Along a wall from one end to the other, `n` pointing into the room. */
    const bank = (a: [number, number], e: [number, number], nx: number, nz: number) => {
      const on = Math.max(0, this.blows[0] * nx + this.blows[1] * nz), long = Math.hypot(e[0] - a[0], e[1] - a[1]); if (on < 0.3) return;
      const g = new THREE.PlaneGeometry(1, 1, Math.round(long * 20), 9), p = g.attributes.position, mine = this.slits.filter((s) => s.nx === nx && s.nz === nz).map((s) => ({ t: ((s.x - a[0]) * (e[0] - a[0]) + (s.z - a[1]) * (e[1] - a[1])) / long, len: s.len }));
      for (let i = 0; i < p.count; i++) {
        const t = (p.getX(i) + 0.5) * long, q = 0.5 - p.getY(i); let much = 0.05; for (const s of mine) much += (0.25 + s.len) * Math.exp(-Math.pow((t - s.t) / (0.16 + s.len * 0.6), 2));
        const amount = deep * on * Math.min(1, much) * ease(0, 0.25, Math.min(t, long - t)), wide = (0.05 + 0.43 * Math.sqrt(amount)) * (1 + 0.16 * Math.sin(t * 5.3 + wave) + 0.1 * Math.sin(t * 12.7 + wave * 2) + 0.05 * Math.sin(t * 31 + wave * 3)), out = -0.07 + wide * q, k = amount > 0.015 ? 1 - q : 0; // each row of it follows the edge
        p.setXYZ(i, a[0] + (e[0] - a[0]) * t / long + nx * out, k > 0.001 ? -0.008 + (0.012 + 0.09 * Math.sqrt(amount)) * k * (1.6 - 0.6 * k) * (1 + 0.12 * Math.sin(t * 21 + q * 17)) : -0.06, a[1] + (e[1] - a[1]) * t / long + nz * out);
      }
      if (nx * (e[1] - a[1]) - nz * (e[0] - a[0]) > 0) { const at = g.index!; for (let i = 0; i < at.count; i += 3) { const v = at.getX(i); at.setX(i, at.getX(i + 1)); at.setX(i + 1, v); } } // its top side up
      g.computeVertexNormals(); b.add(M, g, SNOW);
    };
    for (const s of [-1, 1]) bank([s * w / 2, -d / 2], [s * w / 2, d / 2], -s, 0);
    for (const s of [-1, 1]) bank([s * (DOOR + 0.08), d / 2], [s * w / 2, d / 2], 0, -1);
    bank([fire[0] + 0.72, -d / 2], [w / 2, -d / 2], 0, 1);
    const g = b.group(false); this.drift.add(...g.children);
  }
  /**
   * A room you stand in is lit from outside only by what comes in at the door, the window and the chinks: a pool of daylight on the floor inside
   * the door, a little thrown about from it, and next to nothing at night, when the fire is all there is. With the door shut it's the window's
   * small pool, and the fire counts for more. `fire`: how bright that is, 0..1.
   */
  private daylight(dt: number, dark: number, fire: number) {
    const k = this.bright < 0 ? 1 - dark : this.bright, c = this.sky, lit = Math.min(k, 1.3), P = this.plan, shut = this.barred;
    this.door.color.copy(c); this.door.intensity = mix(13, 6, shut) * lit; this.door.angle = mix(0.66, 0.42, shut);
    this.door.position.set(mix(0.05, PANE.x + 0.1, shut), mix(1.45, 1.75, shut), P.d / 2 + mix(0.75, 0.6, shut)); this.door.target.position.set(mix(0, PANE.x - 0.25, shut), mix(0.1, 0, shut), mix(-0.2, 0.7, shut));
    this.day.color.copy(c); this.day.intensity = mix(0.2, 0.09, shut) * lit;
    // What the walls throw back: the sky's cool light by day, the fire's warm light whenever it burns.
    const cool = mix(0.85, 0.38, shut) * lit, warm = 0.03 + 0.11 * fire + 0.055 * this.lit; this.hemi.intensity = cool + warm; this.hemi.color.setRGB(mix(1, c.r, cool / (cool + warm)), mix(0.72, c.g, cool / (cool + warm)), mix(0.5, c.b, cool / (cool + warm)));
    this.own.glint.color.copy(c).multiplyScalar(Math.min(0.8, k * 0.55)); this.own.rain.color.copy(c).multiplyScalar(Math.min(1, 0.25 + k * 0.5));
    this.own.view.uniforms.gain.value = mix(1.18, 0.55, dark); // from a lit room the night outside is darker than it is to eyes used to it
    this.falling(dt, k, fire, shut, 0);
  }
  /** Snow and rain past the door and the window; or, `wide` metres to either side, past a hut's open end. */
  private falling(dt: number, k: number, fire: number, shut: number, wide: number) {
    const P = this.plan, c = this.sky, w = this.weather, F = this.flakes!, z0 = P.d / 2 + 0.3, any = Math.random, pale = Math.min(0.86, 0.08 + k * 0.6); // a shade under the snow on the ground, or they'd not show against it
    for (this.fallT += dt * 150 * Math.pow(w.snow, 0.7); this.fallT > 1; this.fallT--) {
      // Only where they'll cross the doorway or the window, started upwind of it.
      const way = any() < 0.72; if (way && shut > 0.5) continue; // the door's shut
      const vx = w.wind * (this.blows[0] * (0.8 + any() * 2.4) + (any() - 0.5) * 0.8), vy = 0.9 + any() * 0.8 + w.wind * 0.6, secs = 2.3 / vy, size = 0.035 + any() * any() * 0.06;
      F.add((wide ? (any() * 2 - 1) * wide : way ? -0.85 + any() * 1.7 : PANE.x - 0.6 + any() * 1.2) - vx * secs * 0.45, 2.25, z0 + any() * 1.2, vx, -vy, (any() - 0.5) * 0.3, secs, size, size, 0.95, [c.r * pale + 0.1 * fire, c.g * pale + 0.07 * fire, c.b * pale + 0.04 * fire]);
    }
    F.update(dt, 0);
    const R = this.streaks!; R.visible = w.rain > 0.05;
    if (R.visible) {
      const at = R.geometry.attributes.position as THREE.BufferAttribute, n = at.count / 2, t = performance.now() / 1000, lean = -this.blows[0] * w.wind * 0.35;
      for (let i = 0; i < n; i++) { const a = i * 12.9898, x = wide ? (((a * 7.31) % 1) * 2 - 1) * wide : shut > 0.5 ? 0.6 + ((a * 7.31) % 1) * 1.6 : -1.2 + ((a * 7.31) % 1) * 3.4, z = z0 + ((a * 3.17) % 1) * 1.2, y = 2.7 - ((t * (8 + (i % 5)) + a) % 3.1), len = 0.22 + (i % 3) * 0.07; at.setXYZ(i * 2, x + lean * y, y, z); at.setXYZ(i * 2 + 1, x + lean * (y + len), y + len, z); }
      at.needsUpdate = true; R.geometry.setDrawRange(0, Math.round(n * clamp(w.rain)) * 2);
    }
  }
  /** Whether it's time to look at the country outside again: on coming in, as the light changes, and now and then for the weather. `minute`: of the run. */
  outlookDue(minute: number, now: number): boolean {
    const L = this.lookedAt;
    if (!(L.real < -1e8 || (Math.abs(minute - L.minute) >= 6 && now - L.real > 600) || now - L.real > 9000)) return false;
    L.minute = minute; L.real = now; return true;
  }
  /** Has the country outside looked at again at the next chance (the graphics were lost and are back). */
  stale() { this.lookedAt.real = -1e9; }
  /** You look about yourself: the view is yours from that moment, and stays so till you're at something else. */
  turn(dx: number, dy: number) {
    const s = this.spin, V = this.shot, E = this.eye; if (!this.led) { s.yaw = E.at[3]; s.pitch = E.at[4]; if (V) this.yours = true; if (V) this.drop(0.4); this.led = true; }
    s.yaw += dx; s.pitch = clamp(s.pitch + dy, -0.5, 0.75); if (this.shot) { this.shot[3] = s.yaw; this.shot[4] = s.pitch; }
  }
  zoom(k: number) {
    const s = this.spin, V = this.shot; if (V) { this.yours = true; this.drop(0.4); }
    s.dist = clamp(s.dist * k, 0.9, 3.6);
  }
  // Who's at work where, and the eye that goes round to see it (indoors.ts): what it was asked to look at, what it looks from (null: from behind you, or at the whole hut), and whether you've taken it over.
  private eye = new Eye(); private who: Subject = { x: 0, z: 0, yaw: 0, high: 0, low: undefined, pack: false, from: { x: 0, z: 0 } }; private shot: View | null = null;
  private busy = false; private up = false; private due = false; private yours = false; private led = true; private calm = false; private level = 0.1; private pose: View = [0, 0, 0, 0, 0, 0];
  /** Told each frame who's at work and where they'll be at it (null: nobody). The eye goes round to where that shows from; and stays there after, till you walk or look about. `calm`: less motion is wanted, and it's there at once. `pack`: whether that's off, and stood by them. */
  watch(act: Pick<Act, 'low'> | null, x = 0, z = 0, yaw = 0, calm = false, pack = act?.low === 'sit' || act?.low === 'lie' || act?.low === 'knees') {
    const W = this.who, was = this.busy, own = this.yours; this.busy = !!act; this.calm = calm; if (!was && act) this.yours = false;
    // Done, and getting up on your feet again.
    if (!act) { if (this.shot && !this.yours && !this.up) { this.up = true; this.shot = rise(this.shot, W); this.eye.leave(calm ? 0 : 1.6); } return; } if (this.yours) return;
    const same = Math.hypot(W.x - x, W.z - z) < 0.3 && Math.abs(turn(W.yaw, yaw)) < 0.5 && (W.low === 'lie') === (act.low === 'lie'); if (same && (this.shot && !this.up && !own || was)) return;
    W.x = x; W.z = z; W.yaw = yaw; W.high = 0.02 + this.high(x, z); W.low = act.low; W.pack = pack; W.from.x = this.pos.x; W.from.z = this.pos.z; this.due = true;
  }
  /** Back to seeing the room as you go about it. */
  private drop(secs: number) { this.shot = null; this.due = false; this.eye.leave(this.calm ? 0 : secs); }
  /** Where the camera may stand in a room you're in: clear of the walls and what leans on them, and of the hearth. */
  private clear(x: number, z: number): boolean {
    const P = this.plan, [fx, , fz] = P.fire;
    if (!this.walled) return z >= -P.d / 2 + 0.3 && z <= P.d / 2 + 0.06 && roofOver(this.kind, P, x, z) >= LOW[this.kind] && (!this.fireOf() || Math.hypot(x - fx, z - fz) > (this.kind === 'debris' ? 0.42 : 0.72));
    return Math.abs(x) <= P.w / 2 - 0.45 && z >= -P.d / 2 + 0.55 && z <= P.d / 2 - 0.32 && Math.hypot(x - fx, z - (fz - 0.3)) > 0.95;
  }
  /** The highest the eye can be there, under a hut's roof. */
  private lid(x: number, z: number): number { return this.walled ? 9 : roofOver(this.kind, this.plan, x, z) - UNDER[this.kind]; }
  camera(cam: THREE.PerspectiveCamera, aspect: number, dt = 0) {
    const s = this.spin, E = this.eye, to = this.pose;
    if (this.due) {
      this.due = this.up = false; if (!this.shot) this.level = s.pitch; const P = this.plan, L = LAMP_AT[this.kind].at, W = this.who, look: Screen[] = this.fireOf() ? [{ x: P.fire[0], z: P.fire[2], r: 0.34, k: 0.9 }] : []; if (this.hung) look.push({ x: this.hung.x, z: this.hung.z, r: 0.42, k: 1.5 });
      if (lampOwned(this.g)) look.push({ x: L[0], z: L[2], r: 0.14, k: 0.3 });
      this.shot = viewOf(W, s.yaw, (x, z) => this.clear(x, z), look, aspect < 1, (x, z) => this.lid(x, z)); if (this.near) { const x = L[0] + 0.3, z = L[2] + 0.72, y = this.lid(x, z); this.shot = [x, Math.min(0.6, y), z, Math.atan2(L[0] - x, z - L[2]), 0.5, 0]; } this.led = false; E.round(this.shot, W, (x, z) => this.clear(x, z)); E.leave(this.calm || !dt ? 0 : clamp(-this.ms / 1000, 1.1, 2.6), true); // (there as you are)
    }
    // Behind you and a little to one side, at the height of your eyes, as far back as the walls let it: with your back to a wall it's your own eyes.
    const P = this.plan, fx = Math.sin(s.yaw), fz = -Math.cos(s.yaw), cp = Math.cos(s.pitch), sp = Math.sin(s.pitch), fov = aspect < 1 ? 82 : 64;
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    const hut = !this.walled, rest = !hut ? 0.3 : this.pos.z > P.fire[2] ? P.d / 2 : -0.5;
    let z = clamp(this.pos.z, -P.d / 2 + (hut ? 0.35 : 0.55), P.d / 2 - (hut ? 0 : 0.32)), far = 0; const wide = hut ? widthAt(this.kind, P, z, LOW[this.kind] + 0.02) : P.w / 2 - 0.45; let x = clamp(this.pos.x, -wide, wide);
    for (let i = 0; i < 40 && !this.clear(x, z); i++) { x += ((hut ? 0 : 0.3) - x) * 0.08; z += (rest - z) * 0.08; } // out from beside the hearth, toward the middle of the floor
    for (let i = 1; i <= 24; i++) { const t = s.dist * i / 24; if (!this.clear(x - fx * t, z - fz * t)) break; far = t; }
    this.back = far < this.back || !dt ? far : this.back + (far - this.back) * Math.min(1, dt * 5);
    // To your right if there's room there, or it would look at the back of your head.
    const side = (hut ? 0.24 : 0.42) * clamp((this.back - 0.5) / 0.8); let px = x - fx * this.back, pz = z - fz * this.back;
    if (this.clear(px - fz * side, pz + fx * side)) { px -= fz * side; pz += fx * side; } else if (this.clear(px + fz * side, pz - fx * side)) { px += fz * side; pz -= fx * side; }
    to[0] = px; to[1] = Math.min(clamp(HEAD + 0.06 + sp * this.back * 0.5, 0.9, 1.9), this.lid(px, pz)); to[2] = pz; to[3] = s.yaw; to[4] = s.pitch; to[5] = 0;
    const [ex, ey, ez, yaw, down] = E.step(dt, this.shot ?? to, this.led), k = Math.cos(down); if (this.shot) { s.yaw = yaw; s.pitch = down; }
    // On its way it keeps out of the hearth, and out of the walls.
    const F = P.fire, off = hut ? 0 : 0.3, room = hut ? (this.kind === 'debris' ? 0.4 : 0.7) : 0.95, q = Math.hypot(ex - F[0], ez - F[2] + off), out = E.going && q < room && (!hut || this.fireOf()) ? room / (q || 1) : 1; cam.position.set(F[0] + (ex - F[0]) * out, ey, F[2] - off + (ez - F[2] + off) * out);
    if (E.going) { const c = cam.position, far = hut ? widthAt(this.kind, P, c.z, LOW[this.kind]) : P.w / 2 - 0.3; cam.position.set(clamp(c.x, -far, far), ey, Math.max(c.z, 0.3 - P.d / 2)); }
    if (hut) cam.position.y = Math.min(cam.position.y, this.lid(cam.position.x, cam.position.z));
    cam.lookAt(cam.position.x + Math.sin(yaw) * k, cam.position.y - Math.sin(down), cam.position.z - Math.cos(yaw) * k);
    this.showsYou = !(this.near && this.shot) && Math.hypot(cam.position.x - this.pos.x, cam.position.z - this.pos.z) > (this.shot ? 0.95 : 1.15) && (!hut || roofOver(this.kind, P, this.pos.x, this.pos.z) > (this.shot ? 1.3 : 1.55) || !!this.shot && !!this.who.low && this.ms > 500); // nearer than that you'd fill the picture; and going about in a debris hut you're bent double
  }
  setPx(px: number) { this.smoke.px.value = this.sparks.px.value = px; if (this.flakes) this.flakes.px.value = px; }
  dispose() {
    for (const f of this.flames) f.mesh.removeFromParent(); dispose(this.shell); dispose(this.stuff); dispose(this.drift); this.smoke.dispose(); this.sparks.dispose(); this.fireLight.dispose(); this.day.dispose(); this.door.dispose(); this.wick.dispose(); this.haze?.dispose();
    this.flakes?.dispose(); this.streaks?.geometry.dispose(); this.yard?.geometry.dispose();
  }
}

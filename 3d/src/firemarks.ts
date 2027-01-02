/**
 * What an outdoor campfire does to the ground round it: the dark ring it melts in the snow (#261), which new snow covers once it's out, and its bed of
 * ash, which the wind slowly scatters once it's cold (#264). Looks only. The rules keep a fire's wood and coals and nothing of when it went out,
 * so this device does, with your trail.
 */
import * as THREE from 'three';
import type { Game } from '../../src/sim/game';
import type { Structure } from '../../src/sim/state';
import { COAL_MIN } from '../../src/sim/balance';
import { fireTier } from '../../src/game/fire-look';
import { clamp, ease } from './kit';
import { shelf } from './shelf';
import { airNow } from './sky';

/** How far the ring has opened, how much new snow has covered it, and how much of the ash the wind has taken, all 0..1; and the fire as it was when last looked at. */
export interface Mark { open: number; fill: number; ash: number; at: number; fuel: number; coals: number }
interface Sky { snow: number; wind: number }

/** How far each size of fire opens it, and hot coals alone. */
const WIDE = [0.5, 0.7, 0.88, 1], COALS = 0.6;
/** Minutes: for a fire to open it most of the way, for the hardest snow to cover it, for it to close with none, and for a fire to melt that snow again. */
const OPENS = 70, COVERS = 330, CLOSES = 5 * 1440, CLEARS = 45;
/** How much of the ash goes in a minute: in still air, and with a gale on top of that. */
const STILL = 0.00018, GALE = 0.0016;

/** The ash lying out past the stones, 0..1: some of what has gone, till that has blown on too, and none under new snow. */
export const smearOf = (ash: number, fill: number) => ease(0, 0.3, ash) * ease(1.05, 0.55, ash) * (1 - ease(0, 0.6, fill));

/** The fires nearest you, for the shaders. `melt`: where (x, z), how far out the ring runs (metres) and how covered it is; `ash`: how much has gone, how much lies past the stones, how high the ground is, and 1 if there's a fire at all. `night`: how dark it is out. */
const MOST = 3, four = () => Array.from({ length: MOST }, () => new THREE.Vector4());
export const FIRES = { melt: { value: four() }, ash: { value: four() }, night: { value: 0 } };

const OUT = { fuel: 0, coals: 0 };
/** Five in the morning after this minute: till then the place of a fire you've put out shows (camp.ts). */
export const dawnAfter = (minute: number) => (Math.floor((minute - 300) / 1440) + 1) * 1440 + 300;

export class FireMarks {
  private all = new Map<number, Mark>();
  /** Those of fires you've put out since the morning (`dawnAfter`): the ring stays where it was, and the snow comes over it as over any other. Not kept on the device. */
  private out = new Map<number, Mark & { till: number }>();
  private savedAt = 0; private slots: number[] = [];
  /** `sky`: the weather at a minute of the run. */
  constructor(private g: Game, private run: string, private sky: (minute: number) => Sky = (m) => airNow(g, m)) {
    const now = g.s.minute, fires = this.fires();
    if (run) try { for (const [id, open, fill, ash, at, fuel, coals] of JSON.parse(shelf.getItem(`melt.${run}`) ?? '[]') as number[][]) if (at <= now && open >= 0 && fires.some((f) => f.id === id)) this.all.set(id, { open, fill, ash, at, fuel, coals }); } catch { /* storage blocked */ }
    // One this device hasn't seen before has been there a while: a cold one, two days.
    for (const f of fires) if (!this.all.has(f.id)) { const hot = f.fuel > 0 || !!f.coals; this.all.set(f.id, { open: f.fuel > 0 ? WIDE[fireTier(f.fuel)] : 0.8, fill: 0, ash: 0, at: hot ? now : Math.max(0, now - 2880), fuel: f.fuel, coals: f.coals ?? 0 }); }
    this.savedAt = now;
  }
  private fires() { return this.g.s.structures.filter((st) => st.type === 'campfire' && st.built); }
  of(id: number) { return this.all.get(id); }
  /** The same, of one that's been put out. */
  left(id: number): Mark | undefined { return this.out.get(id); }

  /** Looks in as the clock moves on. */
  watch() {
    const now = this.g.s.minute, fires = this.fires(); let due = now - this.savedAt >= 30;
    for (const f of fires) {
      const was = this.all.get(f.id);
      if (!was) { this.all.set(f.id, { open: 0, fill: 0, ash: 0, at: now, fuel: f.fuel, coals: f.coals ?? 0 }); due = true; continue; }
      if (was.fuel > 0 !== f.fuel > 0) due = true;
      this.pass(was, f, now);
    }
    if (this.all.size > fires.length) for (const id of this.all.keys()) if (!fires.some((f) => f.id === id)) { const m = this.all.get(id)!; this.out.set(id, { ...m, fuel: 0, coals: 0, at: now, till: dawnAfter(now) }); this.all.delete(id); due = true; }
    for (const [id, m] of this.out) if (now >= m.till || now < m.at) this.out.delete(id); else this.pass(m, OUT, now);
    if (due) this.save(); // a new one at once: after a reload, one with nothing written is taken to have been there all along
  }
  private pass(m: Mark, f: Pick<Structure, 'fuel' | 'coals'>, now: number) {
    const gone = Math.max(0, now - m.at), coals = f.coals ?? 0;
    // Burning still, it has burned all the while; gone out since, its coals tell when, or if they're cold too, it was when its wood was done.
    const burned = m.fuel <= 0 ? 0 : f.fuel > 0 ? gone : coals > 0 ? clamp(gone - (COAL_MIN - coals), 0, gone) : Math.min(gone, m.fuel);
    const hot = burned + (m.fuel > 0 ? Math.min(gone - burned, COAL_MIN) : coals > 0 && f.fuel <= 0 ? gone : Math.min(gone, m.coals)), wide = WIDE[fireTier(f.fuel > 0 ? f.fuel : m.fuel)];
    for (let t = 0; t < gone;) {
      const till = t < burned ? burned : t < hot ? hot : gone, n = Math.min(20, till - t), air = this.sky(m.at + t);
      if (t < hot) {
        const to = t < burned ? wide : COALS, k = 1 - Math.exp(-n / (t < burned ? OPENS : OPENS * 2));
        if (to > m.open) m.open += (to - m.open) * k; else if (t < burned) m.open = Math.max(to, m.open - air.snow * n / COVERS); // a fire let burn low can't keep a wide one clear
        m.fill = Math.max(0, m.fill - n / CLEARS);
      } else {
        m.ash = Math.min(1, m.ash + n * (STILL + GALE * air.wind ** 1.5) * (1 - m.fill)); // none from under the snow
        m.fill = Math.min(1, m.fill + n * air.snow / COVERS); m.open = Math.max(0, m.open - n / CLOSES);
      }
      t += n;
    }
    if (f.fuel > 0) { m.ash = 0; if (m.fill >= 1) m.open = m.fill = 0; } // stirred and dark again; and from a ring that has gone, a new one
    m.at = now; m.fuel = f.fuel; m.coals = coals;
  }
  save() {
    this.savedAt = this.g.s.minute;
    const r = (v: number) => Math.round(v * 1000) / 1000;
    if (this.run) try { shelf.setItem(`melt.${this.run}`, JSON.stringify([...this.all].map(([id, m]) => [id, r(m.open), r(m.fill), r(m.ash), m.at, r(m.fuel), m.coals]))); } catch { /* storage full or blocked */ }
  }

  /** Hands the shaders the fires nearest (x, z), in metres. What has changed while you slept or worked comes on over a moment. */
  draw(dt: number, fires: { st: Structure; at: THREE.Vector3 }[], x: number, z: number, dark = 0) {
    FIRES.night.value = dark;
    const far = (f: { at: THREE.Vector3 }) => Math.hypot(f.at.x - x, f.at.z - z), of = (id: number) => this.all.get(id) ?? this.out.get(id), near = fires.filter((f) => of(f.st.id) && far(f) < 45).sort((a, b) => far(a) - far(b));
    for (let i = 0; i < MOST; i++) {
      const M = FIRES.melt.value[i], A = FIRES.ash.value[i], f = near[i];
      if (!f) { A.w = 0; M.z = 0; this.slots[i] = -1; continue; }
      const m = of(f.st.id)!, k = this.slots[i] === f.st.id && A.w ? 1 - Math.exp(-dt * 1.6) : 1, to = (a: number, b: number) => a + (b - a) * k;
      this.slots[i] = f.st.id;
      M.set(f.at.x, f.at.z, to(M.z, 0.66 + 0.8 * m.open), to(M.w, m.fill)); A.set(to(A.x, m.ash), to(A.y, smearOf(m.ash, m.fill)), f.at.y, 1);
    }
  }
  dispose() { this.save(); for (const v of [...FIRES.melt.value, ...FIRES.ash.value]) v.set(0, 0, 0, 0); }
}

const PARS = `uniform vec4 uMelt[${MOST}], uAsh[${MOST}];`;
/** For the ground (land.ts). `meltAt`: how bare of snow it is by a fire (x), and which way and how steeply the snow slopes down to it (yz); `n`: how ragged, -1..1. `smearAt`: how much ash lies on it, downwind to the west. */
export const FIRE_GROUND = `${PARS} uniform float uFireNight;
  vec3 meltAt(vec2 p, float n) {
    vec3 o = vec3(0.0);
    for (int i = 0; i < ${MOST}; i++) {
      vec2 d = p - uMelt[i].xy; float r = length(d), R = uMelt[i].z; if (R <= 0.0 || r > R + 0.5) continue;
      float t = atan(d.y, d.x) + uMelt[i].x * 3.1; R *= 1.0 + 0.10 * sin(2.0 * t) + 0.07 * sin(3.0 * t + 1.7) + 0.045 * sin(5.0 * t + 0.6); // (it eats out further to one side than another)
      float in0 = 0.50 + (R - 0.66) * 0.35, most = R + 0.24, wide = most - in0; if (wide > 0.5) { most -= (wide - 0.5) * 0.5; wide = 0.5; } // (its edge is as steep round an old fire as round a new one)
      float k = clamp((most + n * 0.30 * smoothstep(0.6, 1.0, r) - r - 1.1 * max(0.0, r - R - 0.16)) / wide, 0.0, 1.0); // (past its rim it dies away soon, or single holes melted through further out, as if something had been spilt)
      float back = smoothstep(0.0, 1.0, uMelt[i].w * 1.7 - 0.35 - 0.45 * n + 0.45 * (r - 1.0)), s = k * k * (3.0 - 2.0 * k) * (1.0 - back);
      if (s > o.x) o = vec3(s, d / max(r, 0.01) * 6.0 * k * (1.0 - k) * (1.0 - back) / wide);
    }
    return o;
  }
  float smearAt(vec2 p, sampler2D grain) {
    float o = 0.0;
    for (int i = 0; i < ${MOST}; i++) {
      vec2 d = p - uMelt[i].xy; float a = uAsh[i].y; if (a < 0.01 || d.x > 0.4 || d.x < -4.0 || abs(d.y) > 1.7) continue;
      float u = -d.x, v = abs(d.y + 0.12 * sin(u * 1.9 + uMelt[i].x)) / (0.34 + 0.24 * u), streak = texture2D(grain, vec2(p.x * 0.09, p.y * 0.62 + p.x * 0.05)).r * 0.65 + texture2D(grain, vec2(p.x * 0.34, p.y * 1.7)).r * 0.35;
      o = max(o, a * smoothstep(0.35, 0.72, length(d)) * smoothstep(0.0, 0.5, u) * smoothstep(3.7, 0.7, u) * smoothstep(1.0, 0.2, v) * (0.45 + 0.55 * smoothstep(0.28, 0.48, streak)));
    }
    return o;
  }`;
/** For the stones and ash of a fire that's out (gear.ts): new snow lies on them only as it comes, and the ash pales and goes, upwind first, leaving scorched earth and charred ends. */
export const FIRE_COLD = {
  uniforms: { uMelt: FIRES.melt, uAsh: FIRES.ash }, pars: PARS,
  color: `{
    vec4 at = vec4(vWP.xz, 0.66, 1.0), q = vec4(1.0, 0.0, vWP.y, 0.0); float r = 1.5;
    for (int i = 0; i < ${MOST}; i++) { float d = distance(vWP.xz, uMelt[i].xy); if (uAsh[i].w > 0.5 && d < r) { r = d; at = uMelt[i]; q = uAsh[i]; } }
    mat2 turn = mat2(0.8, 0.6, -0.6, 0.8); float bend = vnoise(vWP.xz * 9.0), n = 0.5 * vnoise(turn * vWP.xz * 13.0 + bend * 1.8) + 0.32 * vnoise(vWP.zx * turn * 33.0 + bend * 2.6) + 0.18 * vnoise(turn * vWP.zx * 79.0), tall = vWP.y - q.z - 0.052 * (1.0 - 4.0 * r * r), bed = q.w * smoothstep(0.5, 0.42, r) * smoothstep(0.045, 0.02, tall);
    float left = smoothstep(-0.14, 0.18, n - 0.55 * (vWP.x - at.x) - q.x * 1.25 + 0.05);
    vec3 pale = mix(diffuseColor.rgb, vec3(0.36, 0.355, 0.345) * (0.75 + 0.5 * n), 0.55 * smoothstep(0.0, 0.3, q.x));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.040, 0.033, 0.028) * (0.6 + 0.8 * n), pale, left), bed * smoothstep(0.0, 0.05, q.x));
    if (uSnow > 0.25 || uRime > 0.0) {
      float up = smoothstep(0.5, 0.95, normalize(vWN).y + (vnoise(vWP.xz * 2.3 + vWP.y) - 0.5) * 0.5), lies = mix(1.0, smoothstep(0.1, 0.9, at.w * 1.3 + (n - 0.5) * 0.6), q.w);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97) * (1.0 - 0.12 * uThaw), up * smoothstep(0.25, 0.75, uSnow) * 0.81 * lies);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.95), uRime * 0.29 * lies);
    }
  }`,
};

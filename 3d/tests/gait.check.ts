/** How the animals go: a foot that's down stays where it was put, whatever the speed or the turn, and no joint jumps. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ALERT, UPRIGHT } from '../src/animals';
import { Creature, LEGS as HIPS, loadBeasts, seated, type Beast } from '../src/beasts';

const KINDS: Beast[] = ['moose', 'deer', 'bear', 'wolf', 'fox', 'hare', 'otter'], LEGS = ['HL', 'HR', 'FL', 'FR'];
type Inside = { bones: Record<string, THREE.Bone>; legs: { foot: { down: boolean; z: number }; p: [number, number][]; out0: number }[] };
/** Runs one along a course; gives back the furthest a planted toe slid (as a share of its leg), and the most any joint turned in a frame. */
function run(kind: Beast, secs: number, course: (t: number) => { v: number; turn?: number; down?: number }) {
  const m = new Creature(kind), me = m as unknown as Inside, dt = 1 / 240, at = LEGS.map(() => new THREE.Vector3()), put: (THREE.Vector3 | null)[] = [null, null, null, null], was = new Map<string, THREE.Quaternion>();
  let slid = 0, jump = 0, who = '', joint = '', yaw = 0, steps = 0; const leg = me.bones.FL0.getWorldPosition(new THREE.Vector3()).y || 1;
  for (let i = 0; i < secs / dt; i++) {
    const c = course(i * dt); yaw += (c.turn ?? 0) * dt; m.root.rotation.y = yaw; m.root.position.x -= Math.sin(yaw) * c.v * dt; m.root.position.z -= Math.cos(yaw) * c.v * dt; m.want.down = c.down ?? 0;
    m.update(dt, c.v * dt); m.root.updateMatrixWorld(true);
    LEGS.forEach((n, k) => {
      // The tip of the toe: the end of the last bone.
      const L = me.legs[k], b = me.bones[`${n}3`]; at[k].set(0, L.p[4][0] - L.p[3][0], L.p[4][1] - L.p[3][1]); b.localToWorld(at[k]);
      if (!L.foot.down) { put[k] = null; steps++; } else if (!put[k]) put[k] = at[k].clone(); else { const d = Math.hypot(at[k].x - put[k]!.x, at[k].z - put[k]!.z) / leg; if (d > slid) { slid = d; who = `${n} at ${(i * dt).toFixed(2)} s`; } }
    });
    for (const [n, b] of Object.entries(me.bones)) if (/^[HF]|pelvis|spine|chest|neck|head/.test(n)) { const q = was.get(n); if (q) { const a = q.angleTo(b.quaternion); if (a > jump) { jump = a; joint = `${n} at ${(i * dt).toFixed(2)} s`; } q.copy(b.quaternion); } else was.set(n, b.quaternion.clone()); }
  }
  m.dispose(); return { slid, jump, who, joint, steps };
}
/** The middle of each hoof or paw. */
const toes = (me: Inside) => LEGS.map((n, k) => { const L = me.legs[k]; return me.bones[`${n}3`].localToWorld(new THREE.Vector3(0, (L.p[4][0] - L.p[3][0]) / 2, (L.p[4][1] - L.p[3][1]) / 2)); });
describe('how the animals go', () => {
  // The same chances every time.
  let r = 7; beforeAll(async () => { await loadBeasts(); vi.spyOn(Math, 'random').mockImplementation(() => (r = (r * 16807) % 2147483647) / 2147483647); }); afterAll(() => { vi.restoreAllMocks(); });
  for (const kind of KINDS) it(`${kind}: planted feet stay put, going, turning, stopping and feeding`, () => {
    const top = { moose: 4.2, deer: 9, bear: 5.2, wolf: 5.8, fox: 7.4, hare: 6.8, otter: 2.4 }[kind as 'moose'], ease = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
    for (const [what, secs, course] of [
      ['walk', 5, () => ({ v: 0.9 })], ['top speed', 4, (t: number) => ({ v: top * ease(0, 1.5, t) })], ['turning on the move', 4, (t: number) => ({ v: 1.2, turn: Math.sin(t * 2) * 0.9 })],
      ['turning where it stands', 5, (t: number) => ({ v: 0, turn: t < 3 ? 0.6 : 0 })], ['stopping', 5, (t: number) => ({ v: 1.5 * (1 - ease(1, 2, t)) })], ['feeding', 5, (t: number) => ({ v: 0, down: t < 3 ? 1 : 0 })],
    ] as [string, number, (t: number) => { v: number; turn?: number; down?: number }][]) {
      const r = run(kind, secs, course), hare = kind === 'hare'; if (process.env.SAY) { process.stderr.write(`\n@@ ${kind} ${what}: ${r.slid.toFixed(3)} ${r.who} | ${r.jump.toFixed(2)} ${r.joint} | ${r.steps}`); continue; }
      // A hare's leap has its feet down for a twentieth of a second: a centimetre or two there is nothing.
      expect(r.slid, `${kind} ${what}: ${r.who}`).toBeLessThan(hare ? 0.18 : 0.09); expect(r.jump, `${kind} ${what}: ${r.joint} jumps`).toBeLessThan(hare ? 1.2 : 0.85);
    }
  });
  it('no leg goes through another: turning on the spot it steps round without crossing them, and a trotting hoof clears the one ahead', () => {
    for (const kind of KINDS) for (const rate of [0.4, -0.7, 1.4]) {
      const m = new Creature(kind), me = m as unknown as Inside; let gap = 9, when = 0;
      for (let i = 0; i < 360; i++) {
        m.root.rotation.y += rate / 60; m.update(1 / 60, 0); if (i % 2) continue; m.root.updateMatrixWorld(true); const t = toes(me).map((p) => m.root.worldToLocal(p));
        for (const k of [0, 2]) { const g = (t[k + 1].x - t[k].x) / (2 * Math.abs(me.legs[k].out0)); if (g < gap) { gap = g; when = i / 60; } }
      }
      expect(gap, `${kind} turning at ${rate}: its feet close on each other at ${when.toFixed(2)} s`).toBeGreaterThan(0.3); m.dispose();
    }
    for (const [kind, v, hoof] of [['moose', 4.2, 0.09], ['moose', 3, 0.09], ['moose', 1, 0.09], ['deer', 4.5, 0.045], ['deer', 3, 0.045], ['deer', 1.2, 0.045]] as const) {
      const m = new Creature(kind), me = m as unknown as Inside; let near = 9;
      for (let i = 0; i < 480; i++) { m.root.position.z -= v / 120; m.update(1 / 120, v / 120); if (i < 180) continue; m.root.updateMatrixWorld(true); const t = toes(me); for (const k of [0, 1]) near = Math.min(near, t[k].distanceTo(t[k + 2])); }
      expect(near, `${kind} at ${v} m/s: hind foot to fore foot`).toBeGreaterThan(hoof); m.dispose();
    }
  });
  it('a moose setting off, wherever it is in its stride: each hind hoof goes round the fore one beside it', () => {
    let least = 9, when = ''; for (let q = 0; q < 8; q++) {
      const m = new Creature('moose'), me = m as unknown as Inside & { phase: number }, dt = 1 / 60; me.phase = q / 8;
      for (let t = 0; t < 2.5; t += dt) {
        const d = 4.2 * Math.min(1, t) * dt; m.root.position.z -= d; m.update(dt, d); m.root.updateMatrixWorld(true);
        const at = toes(me); for (const k of [0, 1]) { const off = at[k].distanceTo(at[k + 2]); if (off < least) { least = off; when = `${LEGS[k]} from ${q}/8 at ${t.toFixed(2)} s`; } }
      }
      m.dispose();
    }
    expect(least, when).toBeGreaterThan(0.09);
  });
  it('a hare flat out: its hind legs stream out behind it between leaps, and no foot goes into the ground', () => {
    const m = new Creature('hare'), me = m as unknown as Inside, hip = new THREE.Vector3(), toe = new THREE.Vector3(); let far = 0, low = 1;
    for (let i = 0; i < 480; i++) {
      m.update(1 / 240, 7 / 240); m.root.updateMatrixWorld(true); if (i < 240) continue;
      for (const n of ['HL', 'HR']) { me.bones[`${n}0`].getWorldPosition(hip); me.bones[`${n}3`].getWorldPosition(toe); far = Math.max(far, toe.z - hip.z); low = Math.min(low, toe.y); }
    }
    m.dispose(); expect(far, 'furthest behind the hip').toBeGreaterThan(0.25); expect(low, 'lowest the ball of its foot goes').toBeGreaterThan(-0.015);
  });
  it.each([['jay', [0.05, UPRIGHT, ALERT]], ['raven', [-0.42, 0.12, 0.3]]] as const)('a %s, however far it sits back or leans, has its feet flat on the ground where they were', (kind, pitches) => {
    const m = new Creature(kind), body = (m as unknown as Inside).bones.body, [up, back] = HIPS[kind]!;
    for (const pitch of pitches) for (const nod of [-pitch, -0.9]) {
      m.want.nod = nod; for (let i = 0; i < 240; i++) { m.tuck(0, pitch); m.update(1 / 120, 0); }
      expect(m.look.legs!.value.x, `${pitch} ${nod}`).toBeCloseTo(pitch + body.rotation.x, 3);
      const [high, on] = seated(pitch, kind), q = new THREE.Vector3(0, up, back).applyAxisAngle(new THREE.Vector3(1, 0, 0), pitch); expect(q.y + high).toBeCloseTo(up, 5); expect(q.z - on).toBeCloseTo(back, 5);
    }
    m.dispose();
  });
});

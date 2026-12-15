import type { Game } from '../sim/game';
import { drawPhoto, PHOTO_W, PHOTO_H } from './photos';
import { dayOf } from '../sim/climate';
import { shownCode } from '../net/backend';

/** What the card says besides the run itself (online challenges). */
export interface CardExtras { challenge?: string; place?: number; of?: number; won?: boolean }

const W = 1080, H = 1350; // portrait, fits phone shares and social feeds

/** Draws a shareable end-of-run card (gameplay #9). */
export function drawEndCard(cv: HTMLCanvasElement, g: Game, x: CardExtras = {}) {
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  const s = g.s, v = s.survivor;
  const days = g.survivedMinutes() / 1440;
  // Night sky over a frozen lake and a treeline, in big pixels.
  const P = 12;
  const grad = c.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, '#070d1a'); grad.addColorStop(0.6, '#13284a'); grad.addColorStop(1, '#2a5080');
  c.fillStyle = grad; c.fillRect(0, 0, W, H);
  let r = s.seed >>> 0 || 1;
  const rnd = () => { r ^= r << 13; r >>>= 0; r ^= r >>> 17; r ^= r << 5; r >>>= 0; return r / 4294967296; };
  c.fillStyle = '#dfe8ff';
  for (let i = 0; i < 90; i++) c.fillRect(Math.floor(rnd() * W / P) * P, Math.floor(rnd() * H * 0.45 / P) * P, P / 2, P / 2);
  // Northern lights if you saw them.
  if (s.photos?.some((p) => p.kind === 'aurora')) {
    for (let px = 0; px < W; px += P) {
      const top = 120 + Math.round(50 * Math.sin(px / 90) + 30 * Math.sin(px / 37));
      for (let y = top; y < top + 180; y += P) { c.fillStyle = y - top < 40 ? '#7dffb0' : y - top < 110 ? '#2fd07a' : '#1a6a5a'; c.globalAlpha = 0.55; c.fillRect(px, y, P, P); }
    }
    c.globalAlpha = 1;
  }
  const lakeY = Math.round(H * 0.64 / P) * P;
  for (let px = 0; px < W; px += P) {
    const h = 6 + Math.floor(rnd() * 14);
    c.fillStyle = '#05090f';
    for (let i = 0; i < h; i++) c.fillRect(px - Math.floor(i / 4) % 2 * P, lakeY - (i + 1) * P, P * (1 + Math.floor((h - i) / 5)), P);
  }
  c.fillStyle = '#1a2a3e'; c.fillRect(0, lakeY, W, H - lakeY);
  c.fillStyle = '#26405a';
  for (let i = 0; i < 40; i++) c.fillRect(Math.floor(rnd() * W / P) * P, lakeY + Math.floor(rnd() * (H - lakeY) / P) * P, P * 4, P / 2);

  // Text.
  const font = (size: number, weight = 700) => `${weight} ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  c.textAlign = 'center';
  c.fillStyle = '#f2efe6';
  c.font = font(52, 800);
  c.fillText('H O L D   O U T', W / 2, 110);
  c.font = font(34, 500); c.fillStyle = '#c8d2dc';
  c.fillText(x.challenge ? x.challenge : `Forest ${shownCode(s)}`, W / 2, 162);

  c.fillStyle = '#ffd27a'; c.font = font(190, 800);
  c.fillText(days.toFixed(1), W / 2, 400);
  c.fillStyle = '#f2efe6'; c.font = font(46, 600);
  c.fillText('days in the wild', W / 2, 460);

  const exit = s.exit;
  const how = !exit ? 'Still out there' : exit.kind === 'won' ? 'Held out to the end' : exit.kind === 'medical' ? 'Medically pulled' : exit.kind === 'evac' ? 'Evacuated' : 'Tapped out';
  c.font = font(40, 700); c.fillStyle = exit?.kind === 'won' || x.won ? '#7dffb0' : '#ffb08a';
  c.fillText(x.won ? 'WINNER' + (x.of ? ` of ${x.of}` : '') : x.place ? `${ordinal(x.place)} of ${x.of}` + ` · ${how}` : how, W / 2, 530);
  if (exit) { c.font = font(28, 400); c.fillStyle = '#c8d2dc'; wrap(c, `Day ${dayOf(exit.minute)}: ${exit.reason.replace(/^Medical pull: /, '')}`, W / 2, 578, W - 160, 36, 2); }

  // Stats.
  const stats: [string, string][] = [
    ['Weight lost', `${(v.startWeight - v.weight).toFixed(1)} lb`],
    ['Fish caught', `${s.stats.fishCaught}${s.stats.biggestFishLb ? ` (best ${s.stats.biggestFishLb} lb ${s.stats.biggestFishName})` : ''}`],
    ['Animals caught', `${s.stats.gameCaught}`],
    ['Trees felled', `${s.stats.treesFelled}`],
    ['Shelter', best(g)],
  ];
  // #89: what you carved on the long evenings.
  const SHORT: Record<string, string> = { figure: 'a figure', spoon: 'a spoon', cup: 'a cup', pieces: 'game pieces' };
  const carved = (s.carved ?? []).map((k) => SHORT[k] ?? k);
  if (carved.length) stats.push(['Carved', carved.join(', ')]);
  c.fillStyle = 'rgba(6, 10, 18, 0.72)';
  c.beginPath(); c.roundRect(90, 640, W - 180, 290, 18); c.fill();
  c.textAlign = 'left';
  let y = stats.length > 5 ? 688 : 695;
  for (const [k, val] of stats) {
    c.font = font(30, 500); c.fillStyle = '#9fb0c0'; c.fillText(k, 120, y);
    c.font = font(32, 700); c.fillStyle = '#f2efe6'; c.fillText(val, 420, y);
    y += stats.length > 5 ? 46 : 54;
  }

  // Up to three photos, Polaroid style.
  const photos = (s.photos ?? []).slice(-3);
  if (photos.length) {
    const scale = 4, pw = PHOTO_W * scale, ph = PHOTO_H * scale, gap = 40;
    const total = photos.length * (pw + 24) + (photos.length - 1) * gap;
    let px = (W - total) / 2;
    const small = document.createElement('canvas'); small.width = PHOTO_W; small.height = PHOTO_H;
    const sc = small.getContext('2d')!;
    photos.forEach((p, i) => {
      const tilt = (i - (photos.length - 1) / 2) * 0.05;
      c.save();
      c.translate(px + (pw + 24) / 2, 1000 + ph / 2);
      c.rotate(tilt);
      c.fillStyle = '#f2efe6'; c.fillRect(-(pw + 24) / 2, -ph / 2 - 12, pw + 24, ph + 60);
      drawPhoto(sc, p, s.seed);
      c.imageSmoothingEnabled = false;
      c.drawImage(small, -pw / 2, -ph / 2, pw, ph);
      c.fillStyle = '#3a3a3a'; c.font = font(20, 500); c.textAlign = 'center';
      c.fillText(`Day ${p.day}`, 0, ph / 2 + 32);
      c.restore();
      px += pw + 24 + gap;
    });
  }
  c.textAlign = 'center'; c.font = font(24, 500); c.fillStyle = '#7f90a0';
  c.fillText(`${s.name} · drop point ${s.slot + 1}`, W / 2, H - 30);
}

function best(g: Game): string {
  const order = ['cabin', 'quinzhee', 'aframe', 'debris', 'leanto'] as const;
  const names: Record<string, string> = { cabin: 'Log cabin', quinzhee: 'Quinzhee', aframe: 'A-frame', debris: 'Debris hut', leanto: 'Tarp lean-to' };
  for (const t of order) if (g.s.structures.some((st) => st.type === t && st.built)) return names[t];
  return 'Under the stars';
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function wrap(c: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number, lines: number) {
  const words = text.split(' ');
  let line = '', n = 0;
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (c.measureText(t).width > max && line) {
      if (++n >= lines) { c.fillText(line + '…', x, y); return; }
      c.fillText(line, x, y); y += lh; line = w;
    } else line = t;
  }
  if (line) c.fillText(line, x, y);
}

/** Shares the card where the device can (phones), otherwise downloads it. */
export async function shareCard(cv: HTMLCanvasElement, name: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/png'));
  if (!blob) return 'cancelled';
  const file = new File([blob], `${name}.png`, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: 'Hold Out' }); return 'shared'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return 'downloaded';
}

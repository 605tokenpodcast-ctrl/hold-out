import type { Input } from './state';

/**
 * Packs the input log for saving on the device (review #6). Most of a long run's log is
 * walking: a step onto a neighbouring tile and the minutes ticked there. Written as JSON
 * each of those costs 20 to 40 characters; packed, a step is 5 and a tick 2 or 3, and
 * repeated actions (cut boughs, relight the fire, drink) shrink to about 6.
 *
 * One entry per line. A line that starts with '[' is the entry as plain JSON, used
 * whenever an entry doesn't fit a short form, so any log packs and unpacks exactly.
 * Short forms are relative to the tile you're on (the last step or tick):
 *   E<dir><pos>   step onto a neighbouring tile; dir 0-8 = (dx+1)*3 + (dy+1)
 *   T<min> W<min> standing / walking time on this tile, minutes in base 36
 *   P<n><pos>     the n-th (base 36) distinct action/build/sleep/eat/drink/kit seen so far, done here
 * <pos> is 3 characters: where you stood on the tile, in 1/256ths of a tile (x then y).
 */
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const VALUE: Record<string, number> = {};
for (let i = 0; i < DIGITS.length; i++) VALUE[DIGITS[i]] = i;

/** Kinds of input that end with the position they were done at. */
const PLACED = new Set(['a', 'b', 's', 'f', 'd', 'm']);

/** The format tag at the head of a packed log. */
const TAG = 'p1';

/** In-tile position as 1/256ths, or -1 if it isn't exactly that on this tile. */
function frac(v: number, tile: number): number {
  const f = Math.round((v - tile) * 256);
  return f >= 0 && f < 256 && tile + f / 256 === v ? f : -1;
}
function posCode(fx: number, fy: number): string {
  const n = fx * 256 + fy;
  return DIGITS[n >> 12] + DIGITS[(n >> 6) & 63] + DIGITS[n & 63];
}
function posDecode(s: string, at: number): [number, number] {
  const a = VALUE[s[at]], b = VALUE[s[at + 1]], c = VALUE[s[at + 2]];
  if (a === undefined || b === undefined || c === undefined || s.length !== at + 3) throw new Error('bad packed position');
  const n = (a << 12) | (b << 6) | c;
  return [n >> 8, n & 255];
}
const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
function count(s: string): number {
  if (!/^[0-9a-z]+$/.test(s)) throw new Error('bad packed number');
  return parseInt(s, 36);
}

/** What both sides remember while walking the log: the tile you're on, and the actions seen. */
class Track {
  x = NaN;
  y = NaN;
  heads: string[] = [];
  index = new Map<string, number>();
  /** Moves past an entry. head = the entry without its position, if it has one. */
  after(i: Input, head: string | null) {
    if (i[0] === 'e') { this.x = i[1]; this.y = i[2]; } else if (i[0] === 't') { this.x = i[3]; this.y = i[4]; }
    if (head !== null && !this.index.has(head)) { this.index.set(head, this.heads.length); this.heads.push(head); }
  }
}
const headOf = (i: Input): string | null => (PLACED.has(i[0]) && i.length >= 3 ? JSON.stringify(i.slice(0, -2)) : null);

function packOne(i: Input, t: Track, head: string | null): string {
  return short(i, t, head) ?? JSON.stringify(i);
}
function short(i: Input, t: Track, head: string | null): string | null {
  if (i[0] === 'e') {
    const [, x, y, px, py] = i;
    const dx = x - t.x, dy = y - t.y;
    if (!(Math.abs(dx) <= 1 && Math.abs(dy) <= 1) || !Number.isInteger(dx) || !Number.isInteger(dy) || !Number.isInteger(x) || !Number.isInteger(y)) return null;
    const fx = frac(px, x), fy = frac(py, y);
    return fx < 0 || fy < 0 ? null : 'E' + ((dx + 1) * 3 + dy + 1) + posCode(fx, fy);
  }
  if (i[0] === 't') {
    const [, min, w, x, y] = i;
    if (x !== t.x || y !== t.y || Number.isNaN(t.x) || !isCount(min) || (w !== 0 && w !== 1)) return null;
    return (w ? 'W' : 'T') + min.toString(36);
  }
  if (head !== null) {
    const n = t.index.get(head);
    const px = i[i.length - 2], py = i[i.length - 1];
    if (n === undefined || typeof px !== 'number' || typeof py !== 'number' || Number.isNaN(t.x)) return null;
    const fx = frac(px, t.x), fy = frac(py, t.y);
    return fx < 0 || fy < 0 ? null : 'P' + n.toString(36) + posCode(fx, fy);
  }
  return null;
}

function unpackOne(line: string, t: Track): Input {
  const k = line[0];
  if (k === '[') return JSON.parse(line) as Input;
  if (k === 'E') {
    const d = '012345678'.indexOf(line[1] ?? '?');
    if (d < 0 || Number.isNaN(t.x)) throw new Error('bad packed step');
    const x = t.x + Math.floor(d / 3) - 1, y = t.y + (d % 3) - 1;
    const [fx, fy] = posDecode(line, 2);
    return ['e', x, y, x + fx / 256, y + fy / 256];
  }
  if (k === 'T' || k === 'W') {
    if (Number.isNaN(t.x)) throw new Error('bad packed tick');
    return ['t', count(line.slice(1)), k === 'W' ? 1 : 0, t.x, t.y];
  }
  if (k === 'P') {
    const h = t.heads[count(line.slice(1, -3))];
    if (h === undefined || Number.isNaN(t.x)) throw new Error('bad packed action');
    const [fx, fy] = posDecode(line, line.length - 3);
    return [...(JSON.parse(h) as unknown[]), t.x + fx / 256, t.y + fy / 256] as Input;
  }
  throw new Error('bad packed entry');
}

export function packInputs(inputs: Input[]): string {
  return new LogPacker().pack(inputs);
}

/**
 * Packs the same growing log over and over (the game saves every few seconds) without
 * redoing the part it already packed. Only the newest entry can still change: standing
 * still folds more minutes into it.
 */
export class LogPacker {
  private log: Input[] | null = null;
  private t = new Track();
  private text = TAG;
  private done = 0;
  /** The newest entry packed so far, to notice a log that was changed under us. */
  private edge: Input | null = null;

  pack(inputs: Input[]): string {
    const stable = inputs.length - 1;
    if (inputs !== this.log || stable < this.done || (this.done > 0 && inputs[this.done - 1] !== this.edge)) {
      this.log = inputs; this.t = new Track(); this.text = TAG; this.done = 0;
    }
    for (; this.done < stable; this.done++) {
      const i = inputs[this.done], h = headOf(i);
      this.text += '\n' + packOne(i, this.t, h);
      this.t.after(i, h);
    }
    this.edge = this.done > 0 ? inputs[this.done - 1] : null;
    if (stable < 0) return this.text;
    const last = inputs[stable];
    return this.text + '\n' + packOne(last, this.t, headOf(last));
  }
}

/** The exact log packInputs was given. Throws if the text isn't a packed log. */
export function unpackInputs(text: string): Input[] {
  const lines = text.split('\n');
  if (lines[0] !== TAG) throw new Error('not a packed input log');
  const t = new Track();
  const out: Input[] = [];
  for (let n = 1; n < lines.length; n++) {
    const i = unpackOne(lines[n], t);
    out.push(i);
    t.after(i, headOf(i));
  }
  return out;
}

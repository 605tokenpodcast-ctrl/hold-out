import Phaser from 'phaser';
import { Game, GameState, LogEntry, Action, newGame, STOMACH_MAX, START_MINUTE, migrateSave, FOG_CHUNK } from '../sim/game';
import type { Structure } from '../sim/state';
import { KIT, kitSize, ISSUED, RESOURCES, KitCategory, SHELTER_TYPES, recipe, StructureType } from '../sim/data';
import { SHELTER_SHORT, indoorJob } from '../sim/camp';
import { dayOf, hourOf, phaseOf, iceState, snowCover, darkness } from '../sim/climate';
import { stampVersion } from '../sim/replay';
import { WEIGHT_PULL, WEIGHT_FLAG, VITC_WARN, LEAN_WARN } from '../sim/balance';
import { WorldScene } from '../game/WorldScene';
import { objectName, mayAct, TAP_MS, TAP_SLOP, PLACE_LODGE, type TapKind } from '../game/tap';
import { view, setSharp } from '../game/textures';
import { dragToWorld } from '../game/view';
import { loadSave, writeSave, clearSave, myChallenges, rememberChallenge } from './save';
import { introCards } from './intro';
import { getBackend } from '../net';
import { ChallengeInfo, PlayerRow, MAX_PLAYERS, type Backend, decideWinners, rank, practiceSeed, shownCode, lobbyClaim, pickSave, withMode, TWIST_INFO, type ChallengeMode, type Twist } from '../net/backend';
import { albumHtml, paintAlbum } from './photos';
import { sound } from './sound';
import { drawEndCard, shareCard, type CardExtras } from './endcard';
import { ChallengeSession, VERIFIED_EVENT, boardHtml, fmtLeft, fmtWhen, shareLink } from './online';
import { roughDuration, seasonLine, fireWords, nightWords, hungerWords, vitalsFlag } from './words';
import { flavourStart, flavourStep, type FlavourMemo } from '../game/flavour';
import { CueOverlay } from './cues';
import { STYLE_KITS } from './kits';
import { finishedRun } from './verify';
import { storyLines, tourState } from './story';

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
function el(html: string): HTMLElement {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}
function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
}
export function clock(minute: number): string {
  const h = hourOf(minute);
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  const ampm = hh < 12 ? 'AM' : 'PM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${ampm}`;
}
function fmtMinutes(m: number): string {
  if (m < 60) return `${m} min`;
  const h = m / 60;
  return `${h % 1 === 0 ? h : h.toFixed(1)} h`;
}
/**
 * #84: no bars, clock or °F during a run: you read your body, the cold and the time from the world.
 * `?vitals` (or localStorage holdout.vitals = '1') brings the numbers back for testing.
 */
const SHOW_VITALS = (() => { try { return vitalsFlag(location.search, localStorage.getItem('holdout.vitals')); } catch { return false; } })();
/** How long, in words (or exact, with the testing flag). */
const howLong = (m: number, morning = false) => (SHOW_VITALS ? fmtMinutes(m) : roughDuration(m, morning));
function plural(n: number, w: string): string { return `${n} ${w}${n === 1 ? '' : 's'}`; }
function recipeName(t: StructureType): string { return recipe(t).name.toLowerCase(); }
/** Picks that overlap: a note on what each one still adds, so a second slot is a choice, not a mistake. */
const OVERLAPS = [
  { ids: ['axe', 'saw'], note: 'With a saw and an axe, you pick for each tree: the quiet saw for more logs, or the axe when time is short. The axe also chops ice holes.' },
  { ids: ['saw', 'hatchet'], note: 'With a saw and a hatchet, you fell trees with the saw and use the hatchet for ice and deadfall.' },
  { ids: ['axe', 'hatchet'], note: 'You pick for each tree: the fast axe, or the quieter, safer hatchet. The hatchet adds carving and deadfall.' },
  { ids: ['ferro2', 'matches'], note: 'You already get a ferro rod. One extra fire starter is plenty.' },
  { ids: ['bag', 'blanket'], note: 'A bag and a blanket stack, but that is a lot of slots for sleep.' },
];
function gearLine(g: Game): string {
  const parts: string[] = [];
  if (g.has('matches')) parts.push(`${g.s.gear.matches} matches`);
  if (g.has('line')) parts.push(`${g.s.gear.hooks} hooks${g.s.gear.bonehooks ? `, ${g.s.gear.bonehooks} bone hooks` : ''}`);
  if (g.has('snare')) parts.push(`snare wire for ${g.s.gear.snarewire} more snares`);
  if (g.has('paracord') || g.has('rope')) parts.push(`${g.s.gear.cord} cordage left on the ${g.has('paracord') ? 'paracord' : 'rope'}`);
  if (g.has('axe') || g.has('saw') || g.has('hatchet')) parts.push(`blade ${g.s.gear.edge}% sharp`);
  if (g.has('tarp')) parts.push(`tarp ${g.s.gear.tarp}%${(g.s.gear.tarpMax ?? 100) < 100 ? ` (patched, max ${g.s.gear.tarpMax}%)` : ''}`);
  if (g.has('salt')) parts.push(`salt for ${g.s.gear.salt} more cures`);
  if (g.has('spray')) parts.push(g.s.gear.spray ? 'bear spray ready' : 'bear spray used');
  parts.push(g.s.coatOpen ? 'coat open' : 'coat done up'); // #77
  return parts.length ? `<p class="small">Supplies: ${parts.join(' · ')}</p>` : '';
}
/** Minimap colours (issue #13): each kind of thing has its own, and traps show whether they're ready. */
export const MARKERS: Record<string, string> = {
  fire: '#ffb02e', fireOut: '#8a5a2a', coals: '#d8662a', shelter: '#ff5a3a', rack: '#d9a066', cache: '#b48cff',
  snareReady: '#c8ff5a', snareWaiting: '#6f8f3a', snareLost: '#7a7a7a', netReady: '#5ae0ff', netWaiting: '#2f7f99', kill: '#ff2d55', tipupUp: '#ffe14a', tipupDown: '#9a8a4a',
};
type Shape = 'plus' | 'tent' | 'dot' | 'bar' | 'pole' | 'ring' | 'cross' | 'flag';
const SHAPES: Record<Shape, [number, number][]> = {
  plus: [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]],
  tent: [[0, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [1, 1]],
  dot: [[0, 0], [1, 0], [0, 1], [1, 1]],
  bar: [[-1, 0], [0, 0], [1, 0]],
  pole: [[0, -1], [0, 0], [0, 1]],
  ring: [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]],
  cross: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  flag: [[0, -1], [1, -1], [0, 0], [0, 1]],
};
function shapeOf(st: Structure): Shape {
  if (st.type === 'campfire') return 'plus';
  if (SHELTER_TYPES.includes(st.type)) return 'tent';
  if (st.type === 'snare') return 'dot';
  if (st.type === 'gillnet') return 'bar';
  if (st.type === 'tipup') return 'flag';
  return st.type === 'rack' ? 'pole' : 'ring';
}
function drawShape(ctx: CanvasRenderingContext2D, shape: Shape, x: number, y: number) {
  for (const [dx, dy] of SHAPES[shape]) ctx.fillRect(x + dx, y + dy, 1, 1);
}
/** The map key, shown when you tap the minimap. */
const MAP_KEY: [string, string, string][] = [
  ['✚', MARKERS.fire, 'Fire (dark orange: coals, brown: out)'], ['▲', MARKERS.shelter, 'Shelter'],
  ['■', MARKERS.snareReady, 'Snare (bright: ready to check, grey: wrecked)'], ['━', MARKERS.netReady, 'Net (bright: ready to check)'],
  ['⚑', MARKERS.tipupUp, 'Tip-up (bright: flag up, a fish is on)'], ['┃', MARKERS.rack, 'Smoking rack'], ['□', MARKERS.cache, 'Food cache'], ['✖', MARKERS.kill, 'A kill to haul out'], ['●', '#ffffff', 'You'],
];

function markerColor(st: Structure, minute: number): string {
  if (st.type === 'campfire') return st.fuel > 0 ? MARKERS.fire : (st.coals ?? 0) > 0 ? MARKERS.coals : MARKERS.fireOut;
  if (SHELTER_TYPES.includes(st.type)) return MARKERS.shelter;
  const ready = minute - st.lastCheck >= 720;
  if (st.type === 'snare') return st.result === 'lost' ? MARKERS.snareLost : ready ? MARKERS.snareReady : MARKERS.snareWaiting;
  if (st.type === 'gillnet') return ready ? MARKERS.netReady : MARKERS.netWaiting;
  if (st.type === 'tipup') return st.biteAt != null && minute >= st.biteAt ? MARKERS.tipupUp : MARKERS.tipupDown;
  return st.type === 'rack' ? MARKERS.rack : MARKERS.cache;
}
const WEATHER_ICON: Record<string, string> = { clear: '☀', overcast: '☁', rain: '🌧', wind: '💨', snow: '❄', blizzard: '🌨' };

/** #124: whose camp a tour is of, a line on how their run ended, and the challenge to go back to. */
export interface Tour { name: string; line: string; code: string }

type Panel = null | 'actions' | 'build' | 'pack' | 'journal' | 'help' | 'board' | 'sleep' | 'more' | 'intro';

/** True on phones and tablets (or once the player touches the screen). */
export function isTouch(): boolean { return document.body.classList.contains('touch'); }
function kbd(text: string): string { return `<span class="kbd-hint">${text}</span>`; }

/** Chrome's "install this app" prompt, held until the player taps Install on the title screen. */
let installPrompt: (Event & { prompt(): Promise<void> }) | null = null;
let onInstallable: (() => void) | null = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e as Event & { prompt(): Promise<void> }; onInstallable?.(); });
window.addEventListener('appinstalled', () => { installPrompt = null; onInstallable?.(); });

export class Ui {
  root: HTMLElement;
  game: Game | null = null;
  phaser: Phaser.Game | null = null;
  private resizeHooked = false;
  scene: WorldScene | null = null;
  /** #84: how you feel, drawn over the game. */
  cues: CueOverlay | null = null;
  private flavour: FlavourMemo | null = null;
  /** The sound engine, reachable from the page for the browser smoke test. */
  readonly sound = sound;
  panel: Panel = null;
  private hudTimer = 0;
  private menuActions: Action[] = [];
  /** Tap to act: the thing the actions menu is about (null = everything here). */
  private focus: { kind: TapKind; id: number } | null = null;
  /** Owner, Dec 16: the opening instructions are a few short cards you tap through. Which one is showing. */
  private introAt = 0;
  /** #114: what the last job did, shown at the top of the menu it reopens (the menu covers the log). */
  private result: LogEntry[] = [];
  private resultBuf: LogEntry[] | null = null;
  private carry: LogEntry[] = [];
  session: ChallengeSession | null = null;
  /** #124: walking round a finished player's camp (no saving, no session, the clock held). */
  touring: Tour | null = null;
  private limitMsg: string | null = null;
  private lobbyUnsub: (() => void) | null = null;
  private lastAction: { id: string; label: string } | null = null;
  private stopStick: () => void = () => {};
  private stopLobby() { this.lobbyUnsub?.(); this.lobbyUnsub = null; }

  constructor(root: HTMLElement) {
    this.root = root;
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('beforeunload', () => this.save());
    // A replay check finished: redraw whichever board is showing.
    window.addEventListener(VERIFIED_EVENT, () => {
      if (this.panel === 'board') this.openPanel('board');
      else if (document.getElementById('end-board')) this.session?.onChange?.();
    });
    // Phones rarely fire beforeunload, so save whenever the tab is hidden too.
    const flush = () => { this.save(); void this.session?.report(true); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    // Touch mode follows what the player is actually using, so touchscreen laptops aren't stuck in it.
    const touch = (on: boolean) => document.body.classList.toggle('touch', on);
    touch(!!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches);
    window.addEventListener('pointerdown', (e) => touch(e.pointerType === 'touch' || e.pointerType === 'pen'), { passive: true, capture: true });
    window.addEventListener('keydown', () => touch(false), { capture: true });
    // Never leave the player walking after switching apps.
    const stop = () => { if (this.scene) this.scene.stick = { x: 0, y: 0 }; document.getElementById('joy')?.classList.add('hidden'); };
    window.addEventListener('blur', stop);
    window.addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
    this.stopStick = stop;
  }

  // ---------- Title and kit ----------

  /**
   * Install like an app: Chrome and Edge offer an install prompt we can show from a button; on an
   * iPhone or iPad it's Share, then Add to Home Screen. Nothing shows once it's installed.
   */
  private offerInstall(t: HTMLElement) {
    const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone;
    if (installed) return;
    const btn = $('#install', t) as HTMLButtonElement;
    const show = () => { btn.hidden = !installPrompt; };
    show();
    onInstallable = show;
    btn.addEventListener('click', () => {
      const p = installPrompt;
      installPrompt = null; btn.hidden = true;
      void p?.prompt();
    });
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    ($('#ioshint', t) as HTMLElement).hidden = !ios;
  }

  showTitle() {
    this.stopLobby();
    const code = new URLSearchParams(location.search).get('c');
    if (code && getBackend()) { this.showLobby(code); return; }
    const save = loadSave();
    const online = getBackend();
    const mine = online ? myChallenges() : [];
    this.root.innerHTML = '';
    const t = el(`
      <div class="screen title">
        <div class="title-card">
          <h1>HOLD OUT</h1>
          <p class="tag">Alone in the northern forest. Winter is coming. How long can you last?</p>
          ${save && !save.exit ? `<button class="big" id="continue">Continue: day ${dayOf(save.minute)}</button>` : ''}
          <button class="big" id="new">New practice run</button>
          <button class="link" id="showjoin">Play a challenge code offline</button>
          <button class="link" id="install" hidden>Install Hold Out on this device</button>
          <p class="small" id="ioshint" hidden>To play full screen from your home screen: tap Share, then Add to Home Screen.</p>
          <div class="join" id="joinbox" hidden>
            <p>Everyone who uses the same code gets the same forest and the same weather, but there's no shared leaderboard. Pick different drop points.</p>
            <label>Challenge code <input id="code" maxlength="24" placeholder="e.g. lynx-lake"></label>
            <label>Drop point <select id="slot">${Array.from({ length: 12 }, (_, i) => `<option value="${i}">${i + 1}</option>`).join('')}</select></label>
            <button id="join">Start this challenge</button>
          </div>
          ${online ? `<div class="online">
            <h3>Play with friends</h3>
            <p class="small">A challenge runs for one real week. Everyone plays whenever they like, alone in their own spot. Whoever holds out longest wins.</p>
            <button class="big" id="create">Create a challenge</button>
            ${mine.length ? `<div class="mine"><p class="small">Your challenges</p>${mine.map((c) => `<a class="chip" href="${esc(shareLink(c.code))}">${esc(c.name)}</a>`).join('')}</div>` : ''}
            <p class="small">Got a link from a friend? Just open it.</p>
          </div>` : '<p class="small">Online challenges aren\'t switched on for this copy of the game.</p>'}
        </div>
      </div>`);
    this.root.appendChild(t);
    $('#continue', t)?.addEventListener('click', () => this.start(withMode(save!, undefined))); // practice is always standard (#117)
    $('#create', t)?.addEventListener('click', () => this.showCreate());
    $('#showjoin', t).addEventListener('click', () => { const j = $('#joinbox', t); j.hidden = !j.hidden; });
    this.offerInstall(t);
    // Starting over needs a second click when a run is in progress (no browser dialogs).
    const guard = (b: HTMLButtonElement, go: () => void) => b.addEventListener('click', () => {
      if (save && !save.exit && b.dataset.sure !== '1') {
        b.dataset.sure = '1';
        b.textContent = 'Click again: this ends your current run';
        return;
      }
      go();
    });
    guard($('#new', t) as HTMLButtonElement, () => this.showKit(randomCode(), Math.floor(Math.random() * 12)));
    guard($('#join', t) as HTMLButtonElement, () => {
      const code = ($('#code', t) as HTMLInputElement).value.trim().toLowerCase() || randomCode();
      this.showKit(code, Number(($('#slot', t) as HTMLSelectElement).value));
    });
  }

  showKit(code: string, slot: number, online?: { info: ChallengeInfo; me: PlayerRow }) {
    this.stopLobby();
    this.root.innerHTML = '';
    const chosen = new Set<string>();
    const cats = [...new Set(KIT.map((k) => k.category))] as KitCategory[];
    // #117 light-pack twist: 7 items, and the recommended kits are their 7-item versions.
    const light = online?.info.twist === 'light';
    const size = kitSize(online?.info.twist);
    const itemsOf = (k: (typeof STYLE_KITS)[number]) => (light ? k.light : k.items);
    const t = el(`
      <div class="screen kit">
        <div class="kit-card">
          <h2>Pack your ${size} items</h2>
          <p>You always get: ${ISSUED.join(', ')}. Choose ${size} more. Choose carefully: this is all you will have.${light ? ' <b>Light pack:</b> everyone in this challenge brings 7.' : ''}</p>
          <div class="kit-tools"><button id="kback">Back</button><button id="kclear">Clear</button></div>
          <div class="kit-styles"><span class="small">Recommended kits:</span>${STYLE_KITS.map((k, i) => `<button ${i === 0 ? 'id="kpreset" ' : ''}data-style="${k.id}">${esc(k.name)}</button>`).join('')}</div>
          <p id="kit-how" class="small" hidden></p>
          <div class="kit-grid">
            ${cats.map((c) => `<div class="kit-cat"><h3>${c}</h3>${KIT.filter((k) => k.category === c).map((k) => `
              <label class="kit-item" title="${esc(k.desc)}"><input type="checkbox" value="${k.id}"><span class="nm">${esc(k.name)}</span><span class="ds"><span class="pro">${esc(k.pro)}</span><span class="con">${esc(k.con)}</span></span></label>`).join('')}</div>`).join('')}
          </div>
          <div class="kit-foot">
            <div class="kit-sum"><span id="kit-count">0 / ${size}</span> <span id="kit-picked" class="small"></span><div id="kit-warn" class="warnc small"></div></div>
            <span class="small">${online ? `<b>${esc(online.info.name)}</b>` : `Practice code <b>${esc(code)}</b>`}, drop point ${slot + 1}</span>
            <button class="big" id="go" disabled>Fly in</button>
          </div>
        </div>
      </div>`);
    this.root.appendChild(t);
    const boxes = [...t.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
    const how = $('#kit-how', t);
    const styles = [...t.querySelectorAll<HTMLButtonElement>('.kit-styles button')];
    const sync = () => {
      // A style chip stays lit, with its how-to line, while the picks still match it.
      const match = STYLE_KITS.find((k) => itemsOf(k).length === chosen.size && itemsOf(k).every((id) => chosen.has(id)));
      for (const b of styles) b.classList.toggle('on', b.dataset.style === match?.id);
      how.hidden = !match;
      how.innerHTML = match ? `<b>${esc(match.name)}:</b> ${esc(match.how)}` : '';
      $('#kit-count', t).textContent = `${chosen.size} / ${size}`;
      $('#kit-picked', t).textContent = [...chosen].map((id) => KIT.find((k) => k.id === id)!.name).join(', ');
      const warns = match ? [] : OVERLAPS.filter((o) => o.ids.filter((id) => chosen.has(id)).length > 1).map((o) => o.note); // a style kit's line already says why
      $('#kit-warn', t).textContent = warns.join(' ');
      for (const b of boxes) b.checked = chosen.has(b.value);
      ($('#go', t) as HTMLButtonElement).disabled = chosen.size !== size;
      for (const b of boxes) b.disabled = !b.checked && chosen.size >= size;
    };
    for (const b of boxes) b.addEventListener('change', () => { if (b.checked) chosen.add(b.value); else chosen.delete(b.value); sync(); });
    $('#kback', t).addEventListener('click', () => (online ? this.showLobby(online.info.code) : this.showTitle()));
    for (const b of styles) b.addEventListener('click', () => {
      const k = STYLE_KITS.find((x) => x.id === b.dataset.style)!;
      chosen.clear(); for (const id of itemsOf(k)) chosen.add(id); sync();
    });
    $('#kclear', t).addEventListener('click', () => { chosen.clear(); sync(); });
    $('#go', t).addEventListener('click', () => {
      if (online) {
        const st = newGame(online.info.seedText, slot, [...chosen], online.me.name, online.info.mode, online.info.twist);
        st.challenge = online.info.code;
        this.start(st, online);
      } else {
        clearSave();
        this.start(newGame(practiceSeed(code), slot, [...chosen]));
      }
    });
  }

  // ---------- Online challenges ----------

  showCreate() {
    const b = getBackend()!;
    this.root.innerHTML = '';
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    const t = el(`
      <div class="screen title">
        <div class="title-card form">
          <h2>Create a challenge</h2>
          <label>Name <input id="cname" maxlength="40" value="The Hold Out Challenge"></label>
          <label>Starts <input id="cstart" type="datetime-local" value="${now.toISOString().slice(0, 16)}"></label>
          <label class="check"><input id="cblind" type="checkbox" checked> Blind standings: players can't see how the others are doing until their run ends</label>
          <fieldset class="cmode" id="cmode" hidden>
            <legend>What kind of challenge?</legend>
            <label class="check"><input type="radio" name="cmode" value="standard" checked> <span><b>Standard:</b> skill decides. Nothing can end your run unless you let it.</span></label>
            <label class="check"><input type="radio" name="cmode" value="wild"> <span><b>Wild:</b> bad luck can end a run. The same storms and animals hit everyone, and now and then something goes wrong that wasn't your fault.</span></label>
          </fieldset>
          <fieldset class="cmode" id="ctwist" hidden>
            <legend>Add a twist?</legend>
            <label class="check"><input type="radio" name="ctwist" value="" checked> <span><b>No twist</b></span></label>
            ${(Object.entries(TWIST_INFO) as [Twist, { name: string; what: string }][]).map(([id, w]) => `<label class="check"><input type="radio" name="ctwist" value="${id}"> <span><b>${esc(w.name)}:</b> ${esc(w.what)}</span></label>`).join('')}
          </fieldset>
          <p class="small">The challenge lasts one real week. When it ends, anyone still out there is evacuated, and whoever survived the most days wins (a tie goes to less weight lost). Play as much or as little as you like each day. Up to ${MAX_PLAYERS} players can join.</p>
          <p class="err" id="cerr"></p>
          <div class="row2"><button id="back">Back</button><button class="big" id="cgo">Create</button></div>
        </div>
      </div>`);
    this.root.appendChild(t);
    // #117: offer Wild once the server can store it (a missing database column hides it, so creating still works).
    void b.wildReady().then((ok) => { if (ok) ($('#cmode', t) as HTMLElement).hidden = false; });
    void b.twistReady().then((ok) => { if (ok) ($('#ctwist', t) as HTMLElement).hidden = false; });
    $('#back', t).addEventListener('click', () => this.showTitle());
    $('#cgo', t).addEventListener('click', async () => {
      const btn = $('#cgo', t) as HTMLButtonElement;
      btn.disabled = true;
      try {
        const name = ($('#cname', t) as HTMLInputElement).value.trim() || 'The Hold Out Challenge';
        const start = new Date(($('#cstart', t) as HTMLInputElement).value).getTime() || Date.now();
        const picked = t.querySelector<HTMLInputElement>('input[name=cmode]:checked');
        const mode: ChallengeMode = picked?.value === 'wild' && !($('#cmode', t) as HTMLElement).hidden ? 'wild' : 'standard';
        const tw = t.querySelector<HTMLInputElement>('input[name=ctwist]:checked')?.value;
        const twist = tw && tw in TWIST_INFO && !($('#ctwist', t) as HTMLElement).hidden ? tw as Twist : null;
        const info = await b.createChallenge(name, Math.max(start, Date.now() - 60000), ($('#cblind', t) as HTMLInputElement).checked, mode, twist);
        history.replaceState(null, '', shareLink(info.code));
        this.showLobby(info.code);
      } catch (e) {
        $('#cerr', t).textContent = (e as Error).message;
        btn.disabled = false;
      }
    });
  }

  async showLobby(code: string) {
    this.stopLobby();
    const b = getBackend()!;
    this.root.innerHTML = '<div class="screen title"><div class="title-card"><p>Loading the challenge...</p></div></div>';
    let info: ChallengeInfo | null, players: PlayerRow[], uid: string;
    try {
      [info, uid] = await Promise.all([b.getChallenge(code), b.userId()]);
      players = info ? await b.players(code) : [];
    } catch (e) {
      this.root.innerHTML = `<div class="screen title"><div class="title-card"><h2>Can't reach the server</h2><p>${esc((e as Error).message)}</p><button id="retry">Try again</button></div></div>`;
      $('#retry').addEventListener('click', () => this.showLobby(code));
      return;
    }
    if (!info) {
      this.root.innerHTML = `<div class="screen title"><div class="title-card"><h2>Challenge not found</h2><p>Check the link and try again.</p><button id="home">Title screen</button></div></div>`;
      $('#home').addEventListener('click', () => { history.replaceState(null, '', location.pathname + (location.search.includes('local') ? '?local=1' : '')); this.showTitle(); });
      return;
    }
    const ci = info;
    const [events, days] = await Promise.all([b.events(code, 12).catch(() => []), b.dayNotes(code).catch(() => [])]);
    const me = players.find((p) => p.userId === uid) ?? null;
    if (me) rememberChallenge(code, ci.name);
    const now = Date.now();
    const started = now >= ci.startsAt, closed = now >= ci.endsAt;
    // Anyone in the challenge can confirm a winner the rules have already decided.
    const winners = decideWinners(players, now, ci.startsAt, ci.endsAt);
    const settled = winners.length > 0 && winners.every((p) => p.status === 'won');
    const claim = lobbyClaim(players, me, now, ci);
    if (claim && !lobbyClaims.has(code)) {
      if (claim === 'tidy') lobbyClaims.add(code); // once per visit: it only tidies up
      void b.claimWin(code).then(() => { if (this.root.contains(t)) void this.showLobby(code); }).catch(() => {});
    }
    // #120/#124: once everyone is out, the week's story (and each camp to walk round).
    const over = players.length > 0 && players.every((p) => p.status !== 'in');
    const myRun = me ? (loadSave(code) ?? null) : null;
    const canPlay = !!me && (me.status !== 'in' || !closed || me.survivedMin > 0 || (myRun !== null && myRun.minute > START_MINUTE));
    const link = shareLink(code);
    this.root.innerHTML = '';
    const t = el(`
      <div class="screen title">
        <div class="title-card wide">
          <h1 class="small-title">HOLD OUT</h1>
          <div id="lboard">${boardHtml(ci, players, events, uid, b, days)}</div>
          <p class="small">${started ? 'Started' : 'Starts'} ${fmtWhen(ci.startsAt)} · ends ${fmtWhen(ci.endsAt)}</p>
          <div class="invite"><span class="small">Invite friends:</span> <input readonly id="link" value="${esc(link)}"> <button id="copy">Copy link</button></div>
          ${settled && !(me && me.status === 'in') ? '<p>This challenge is finished. Final standings are above.</p>'
            : me && !canPlay ? '<p>The challenge ended before you started your run.</p>'
            : !me && closed ? '<p>This challenge has ended.</p>'
            : me ? (started ? `<button class="big" id="play">${me.status === 'in' ? (loadSave(code) ? 'Continue your run' : 'Fly in') : 'See your result'}</button>`
                            : `<p>You're in as <b>${esc(me.name)}</b> at drop point ${me.slot + 1}. Come back when it starts in ${fmtLeft(ci.startsAt - now)}.</p>`)
            : players.length >= MAX_PLAYERS ? '<p>This challenge is full.</p>'
            : `<div class="join-row"><input id="pname" maxlength="20" placeholder="Your name"><button class="big" id="join">Join the challenge</button></div>`}
          <p class="err" id="lerr"></p>
          ${over ? `<div class="story" id="lstory"><h3>The week's story</h3>${rank(players).map((p, i) => `
            <div class="story-card" data-i="${i}">
              <h4>${i + 1}. ${esc(p.name)} <span class="small">${(p.survivedMin / 1440).toFixed(1)} days${p.status === 'won' ? ' · winner' : ''}</span></h4>
              <div class="story-text"><p class="small">Reading back through the run...</p></div>
              <div class="story-photos"></div>
              <button class="visit hidden">Visit ${esc(p.name)}'s camp</button>
            </div>`).join('')}</div>` : ''}
          <button id="home">Title screen</button>
        </div>
      </div>`);
    this.root.appendChild(t);
    if (over) this.fillStory(t, b, ci, rank(players));
    $('#copy', t).addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(link); $('#copy', t).textContent = 'Copied'; }
      catch { ($('#link', t) as HTMLInputElement).select(); }
    });
    $('#home', t).addEventListener('click', () => { history.replaceState(null, '', location.pathname + (location.search.includes('local') ? '?local=1' : '')); this.showTitle(); });
    $('#join', t)?.addEventListener('click', async () => {
      const name = ($('#pname', t) as HTMLInputElement).value.trim();
      if (!name) { $('#lerr', t).textContent = 'Type the name the others will see.'; return; }
      try { await b.join(code, name); rememberChallenge(code, ci.name); this.showLobby(code); }
      catch (e) { $('#lerr', t).textContent = (e as Error).message; }
    });
    $('#play', t)?.addEventListener('click', async () => {
      const m = me!;
      const local = loadSave(code);
      // The run may have gone on from another device since this one saved it (#26): ask the server.
      const run = await b.myRun(code).catch(() => null);
      if (!run && !local) { $('#lerr', t).textContent = 'Could not reach the server. Check your connection and try again.'; return; }
      let save: GameState | null;
      try { save = run ? pickSave(local, migrateSave(run.save), run.log, ci.mode, ci.twist) : withMode(local, ci.mode, ci.twist); }
      catch (e) { $('#lerr', t).textContent = (e as Error).message; return; } // can't catch up here (#27)
      if (save && save !== local) writeSave(save);
      if (save) this.start(save, { info: ci, me: m });
      else this.showKit(ci.seedText, m.slot, { info: ci, me: m });
    });
    // Keep the board fresh in place: one subscription, debounced refetches.
    let timer = 0;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        if (!this.root.contains(t)) return;
        try {
          const [ps, evs, ds] = await Promise.all([b.players(code), b.events(code, 12), b.dayNotes(code).catch(() => [])]);
          const board = t.querySelector('#lboard');
          if (board) board.innerHTML = boardHtml(ci, ps, evs, uid, b, ds);
        } catch { /* try again next time */ }
      }, 1200);
    };
    const sub = b.subscribe(code, refresh);
    window.addEventListener(VERIFIED_EVENT, refresh);
    this.lobbyUnsub = () => { window.clearTimeout(timer); sub(); window.removeEventListener(VERIFIED_EVENT, refresh); };
  }

  /**
   * #120 the week's-end story: each finished run is replayed (off the main thread, one at a time so a
   * phone stays smooth) for a few lines on how it went and its photos; #124 then its camp can be visited.
   */
  private async fillStory(t: HTMLElement, b: Backend, ci: ChallengeInfo, ranked: PlayerRow[]) {
    const cards = t.querySelectorAll<HTMLElement>('.story-card');
    for (let i = 0; i < ranked.length; i++) {
      const p = ranked[i], card = cards[i];
      if (!card) continue;
      const run = await finishedRun(b, ci, p).catch(() => undefined);
      if (!this.root.contains(t)) return; // left the lobby meanwhile
      const text = card.querySelector('.story-text')!;
      if (run === undefined) { text.innerHTML = '<p class="small">Couldn\'t reach the server for this run. Open the challenge again to try once more.</p>'; continue; }
      text.innerHTML = storyLines(p, run?.facts ?? null).map((l) => `<p>${esc(l)}</p>`).join('');
      if (!run) continue;
      const photos = run.state.photos ?? [];
      if (photos.length) {
        const ph = card.querySelector<HTMLElement>('.story-photos')!;
        ph.innerHTML = albumHtml(photos, 6);
        paintAlbum(ph, photos, run.state.seed);
      }
      const visit = card.querySelector<HTMLButtonElement>('.visit')!;
      visit.classList.remove('hidden');
      visit.addEventListener('click', () => {
        const probe = new Game(JSON.parse(JSON.stringify(run.state)) as GameState);
        const last = storyLines(p, null).at(-1) ?? '';
        this.start(tourState(run.state, (x, y) => probe.canWalk(x, y)), undefined, { name: p.name, line: last, code: ci.code });
      });
    }
  }

  // ---------- In game ----------

  start(state: GameState, online?: { info: ChallengeInfo; me: PlayerRow }, tour?: Tour) {
    // A run saved before an update goes on under the new rules: mark where in its log (#21).
    if (!tour) stampVersion(state);
    this.stopLobby();
    this.root.innerHTML = '';
    this.session?.close();
    this.session = null;
    this.touring = tour ?? null;
    this.game = new Game(state);
    // #124: a camp tour holds the clock where it is. Walking round is free; nothing else happens.
    if (tour) this.game.maxMinute = state.minute;
    this.lastAction = null;
    if (online) {
      this.session = new ChallengeSession(getBackend()!, online.info, online.me, this.game);
      this.session.onChange = () => { if (this.panel === 'board') this.openPanel('board'); };
    }
    const hud = el(`
      <div class="hud${tour ? ' touring' : ''}">
        <div id="game-host"></div>
        <canvas class="cond" id="cond" aria-hidden="true"></canvas>
        <div class="blink" id="blink" aria-hidden="true"></div>
        <div class="top-left">
          <div class="when"><b id="day"></b>${SHOW_VITALS ? ' <span id="time"></span>' : ''}</div>
          <div class="wx"><span id="wx"></span>${SHOW_VITALS ? ' <span id="temp"></span>' : ''}</div>
          ${SHOW_VITALS ? '<div class="feels" id="feels"></div>' : ''}
          <div class="camp" id="camp"></div>
          <div class="shelter" id="shelter"></div>
          <div class="phase" id="phase"></div>
        </div>
        ${SHOW_VITALS ? '<div class="vitals" id="vitals"></div>' : ''}
        <canvas class="minimap" id="minimap" width="${this.game.world.w}" height="${this.game.world.h}" title="Map: tap for the key (M to hide)"></canvas>
        <div class="minikey hidden" id="minikey">${MAP_KEY.map(([sym, col, txt]) => `<div><span style="color:${col}">${sym}</span> ${txt}</div>`).join('')}</div>
        <div class="log" id="log"></div>
        <div class="prompt" id="prompt"></div>
        <div class="limit hidden" id="limit"></div>
        ${tour ? `<div class="tourbar"><div><b>${esc(tour.name)}'s camp</b> <span class="small">${esc(tour.line)}</span></div><button id="tourback">Back to the challenge</button></div>
        <div class="keys">Walking round ${esc(tour.name)}'s camp as they left it · G go in/out · M map · N sound · drag or use the arrow keys to walk, or tap where to go</div>`
        : `<div class="keys">E act · G go in/out · Q repeat · B build · I pack · J journal · Z sleep · M map · N sound · H help${online ? ' · L leaderboard' : ''} · drag on the map to walk, or tap a thing to use it</div>`}
        <button class="sndbadge hidden" id="sndbadge" title="Sound is waiting: tap to start it" aria-label="Start sound">🔇</button>
        <div class="joy hidden" id="joy"><div class="joy-knob" id="joyk"></div></div>
        <div class="actbar${tour ? ' tour' : ''}" id="actbar">${tour ? `
          <button data-k="g" class="ab"><i>⛺</i><span>In/out</span></button>
          <button data-k="m" class="ab"><i>🗺</i><span>Map</span></button>
          <button data-k="n" class="ab"><i>🔈</i><span>Sound</span></button>` : `
          <button data-k="e" class="ab main"><i>✋</i><span>Act</span></button>
          <button data-k="q" class="ab" id="ab-q"><i>↻</i><span>Again</span></button>
          <button data-k="b" class="ab"><i>🔨</i><span>Build</span></button>
          <button data-k="i" class="ab"><i>🎒</i><span>Pack</span></button>
          <button data-k="z" class="ab"><i>🌙</i><span>Sleep</span></button>
          <button data-k="m" class="ab"><i>🗺</i><span>Map</span></button>
          <button data-k="more" class="ab"><i>☰</i><span>More</span></button>`}
        </div>
        <div class="progress hidden" id="progress"><div class="pl" id="pl"></div><div class="bar"><div id="pbar"></div></div></div>
        <div class="panel hidden" id="panel"></div>
      </div>`);
    this.root.appendChild(hud);
    this.cues = new CueOverlay($('#cond', hud) as HTMLCanvasElement, $('#blink', hud));
    this.flavour = null;
    hud.querySelectorAll<HTMLButtonElement>('.ab').forEach((b) => b.addEventListener('click', () => { this.press(b.dataset.k!); b.blur(); }));
    if (tour) $('#tourback', hud).addEventListener('click', () => this.endTour());
    $('#sndbadge', hud).addEventListener('click', (e) => { sound.unlock(); (e.currentTarget as HTMLElement).blur(); });
    $('.top-left', hud).addEventListener('click', () => $('.top-left', hud).classList.toggle('open'));
    $('#prompt', hud).addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k;
      if (k) this.press(k);
    });
    // Phones start with the map folded away to leave room to see.
    if (window.innerWidth < 700) $('#minimap', hud).classList.add('hidden');
    $('#minimap', hud).addEventListener('click', () => $('#minikey', hud).classList.toggle('hidden'));
    $('#minikey', hud).addEventListener('click', () => $('#minikey', hud).classList.add('hidden'));
    this.setupJoystick();
    for (const e of state.log.slice(-6)) this.addLog(e);
    this.phaser?.destroy(true);
    this.scene = null;
    // Drawn at the screen's real pixel density (up to 2x) and shown at CSS size, so the art is
    // sharp on phones. Smooth filtering: the art is painted, not pixel art.
    this.phaser = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game-host',
      pixelArt: false,
      antialias: true,
      roundPixels: false,
      audio: { noAudio: true }, // sound is our own WebAudio (src/ui/sound.ts)
      backgroundColor: '#1b2430',
      scale: { mode: Phaser.Scale.NONE, width: Math.round(window.innerWidth * view.dpr), height: Math.round(window.innerHeight * view.dpr), zoom: 1 / view.dpr },
      scene: [],
    });
    if (!this.resizeHooked) {
      this.resizeHooked = true;
      window.addEventListener('resize', () => this.fitCanvas());
    }
    this.phaser.scene.add('World', WorldScene, true, { game: this.game, ui: this });
    window.clearInterval(this.hudTimer);
    this.lastVitals = ''; // the HUD was just rebuilt
    // The HUD redraws when the game changes (at most once a frame). A slow timer covers the
    // real-time parts: the challenge clock, reports, and the countdown before the start.
    this.game.onChange = () => this.queueRefresh();
    this.hudTimer = window.setInterval(() => this.refresh(), 2000);
    this.refresh();
    if (!tour && state.minute === 8 * 60 && state.log.length <= 2) { this.introAt = 0; this.openPanel('intro'); }
    if (state.exit) this.showEnd();
  }

  /** Too slow at full sharpness: draw at 1x pixels from now on. */
  lowerResolution() {
    if (view.dpr > 1) this.setGraphics(false);
  }
  /** Sharp (the screen's full pixel density) or fast (1x) graphics. */
  private setGraphics(sharp: boolean) {
    setSharp(sharp);
    if (!this.phaser) return;
    this.phaser.scale.setZoom(1 / view.dpr);
    this.fitCanvas();
  }

  /** The canvas fills the window: dpr device pixels per CSS pixel, shown at CSS size. */
  private fitCanvas() {
    const p = this.phaser;
    if (!p) return;
    p.scale.resize(Math.round(window.innerWidth * view.dpr), Math.round(window.innerHeight * view.dpr));
    // Phaser leaves the CSS size alone when zoom is 1, so set it ourselves.
    p.canvas.style.width = `${window.innerWidth}px`;
    p.canvas.style.height = `${window.innerHeight}px`;
  }

  save() {
    if (this.game && !this.touring) writeSave(this.game.s);
  }

  /** Owner, Dec 16: in the room view of a shelter, only indoor jobs (no felling trees from inside the A-frame). */
  private indoorOnly(list: Action[]): Action[] {
    const home = this.scene?.inside, g = this.game;
    return home && g ? list.filter((a) => indoorJob(g, a, home)) : list;
  }

  /** #124: back from a camp tour to the challenge it belongs to. */
  endTour() {
    const code = this.touring?.code;
    sound.silence();
    window.clearInterval(this.hudTimer);
    this.phaser?.destroy(true);
    this.phaser = null; this.scene = null; this.game = null; this.touring = null;
    if (code) void this.showLobby(code); else this.showTitle();
  }

  paused(): boolean {
    return this.panel !== null && this.panel !== 'actions';
  }

  /**
   * Owner, Dec 17: "The bottom of the map is hard to see thru the menus." How much of the screen the
   * bottom bar, prompt and log cover (CSS px from the bottom; top: the day box's), so the camera can
   * keep you in the middle of the map you can see and let the map's last rows scroll clear of them.
   * Measured at most twice a second.
   */
  private insetsAt = -1e9;
  private insets = { top: 0, bottom: 0 };
  mapInsets(): { top: number; bottom: number } {
    const now = performance.now();
    if (now - this.insetsAt < 500) return this.insets;
    this.insetsAt = now;
    const H = window.innerHeight;
    let top = H;
    for (const sel of ['.actbar', '.prompt', '#log']) {
      const e = document.querySelector(sel) as HTMLElement | null;
      if (!e || e.offsetParent === null) continue;
      const r = e.getBoundingClientRect();
      if (r.height > 0 && r.width > 0 && r.top < top) top = r.top;
    }
    const day = (document.querySelector('.top-left') as HTMLElement | null)?.getBoundingClientRect();
    this.insets = { top: Math.min(H * 0.15, Math.max(0, day?.bottom ?? 0) * 0.5), bottom: Math.min(H * 0.32, Math.max(0, H - top)) };
    return this.insets;
  }

  private logQuiet = 0;
  addLog(e: LogEntry) {
    if (this.game) sound.onLog(e.text, this.game);
    this.resultBuf?.push(e);
    const log = document.getElementById('log');
    if (!log) return;
    // Owner, Dec 17: the log fades back a few seconds after its last line, so the map shows through.
    log.classList.remove('quiet');
    window.clearTimeout(this.logQuiet);
    this.logQuiet = window.setTimeout(() => log.classList.add('quiet'), 7000);
    const row = el(`<div class="entry ${e.tone ?? ''}"><span class="t">D${dayOf(e.minute)}${SHOW_VITALS ? ' ' + clock(e.minute) : ''}</span> ${esc(e.text)}</div>`);
    log.appendChild(row);
    while (log.children.length > 7) log.firstElementChild!.remove();
  }

  private refreshQueued = false;
  queueRefresh() {
    if (this.refreshQueued) return;
    this.refreshQueued = true;
    requestAnimationFrame(() => { this.refreshQueued = false; this.refresh(); });
  }

  refresh() {
    const g = this.game;
    if (!g || !document.getElementById('day')) return;
    const s = g.s;
    const c = g.climate;
    if (this.session) {
      this.limitMsg = this.session.applyLimits();
      const lim = $('#limit');
      lim.textContent = this.limitMsg ?? '';
      lim.classList.toggle('hidden', !this.limitMsg || !!s.exit);
      if (!s.exit) void this.session.report();
    }
    $('#day').textContent = `Day ${g.day}`;
    // A clear night shows the moon, not the sun (#24).
    $('#wx').textContent = `${c.weather === 'clear' && darkness(g.day, g.hour) > 0.5 ? '🌙' : WEATHER_ICON[c.weather]} ${c.weather}`;
    const camp = g.s.structures.filter((x) => x.built && (x.type === 'campfire' || SHELTER_TYPES.includes(x.type)));
    if (camp.length) {
      const c0 = camp.reduce((a, b) => (Math.hypot(a.x + 0.5 - s.x, a.y + 0.5 - s.y) < Math.hypot(b.x + 0.5 - s.x, b.y + 0.5 - s.y) ? a : b));
      const d = Math.hypot(c0.x + 0.5 - s.x, c0.y + 0.5 - s.y);
      const ang = Math.atan2(c0.y + 0.5 - s.y, c0.x + 0.5 - s.x);
      const dirs = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];
      const dir = dirs[(Math.round(ang / (Math.PI / 4)) + 8) % 8];
      $('#camp').textContent = d < 2.5 ? 'At camp' : `Camp: ${Math.round(d * 10)} m ${dir}`;
    } else $('#camp').textContent = '';
    // In your shelter or not, at a glance (owner, Dec 13): a filled badge inside, an outline just outside.
    const inside = g.shelterHere();
    const nearShelter = inside ?? s.structures.find((x) => x.built && SHELTER_TYPES.includes(x.type) && Math.hypot(x.x + 0.5 - s.x, x.y + 0.5 - s.y) < 5) ?? null;
    const sb = $('#shelter');
    sb.className = 'shelter' + (inside ? ' in' : nearShelter ? ' out' : '');
    const nb = (t: string) => SHELTER_SHORT[t].replace('-', '\u2011'); // a non-breaking hyphen keeps "A-frame" on one line
    const whose = this.touring ? `${this.touring.name}'s` : 'your'; // #124: on a tour it's their camp
    sb.textContent = inside ? `⛺ In ${whose} ${nb(inside.type)}${SHOW_VITALS ? ` · +${g.shelterWarmth(inside)}°` : ''}${g.fireInside(inside) ? ' · 🔥 fire inside' : ''}`
      : nearShelter ? `⛺ Outside ${whose} ${nb(nearShelter.type)}` : '';
    if (nearShelter) $('#camp').textContent = '';
    $('#phase').textContent = seasonLine(phaseOf(g.season), iceState(g.season), 22 - g.season);
    // #84: a line now and then about how you feel, when something gets worse. Words only, never the sim log.
    if (!s.exit && !this.touring) {
      const fl = this.flavour ??= flavourStart(g);
      const line = flavourStep(g, fl);
      if (line) this.addLog({ minute: s.minute, text: line, tone: 'warn' });
    }
    if (SHOW_VITALS) this.drawVitals(g);
    this.cues?.update(g, !!s.exit || !!this.touring);
    sound.update(g, !s.exit, { inside: !!this.scene?.inside, open: this.scene?.exposureHere(), moving: !!this.scene?.walking, working: !!this.scene?.isBusy(), cues: this.cues?.now });
    document.getElementById('sndbadge')?.classList.toggle('hidden', !sound.waiting); // #83
    this.drawMinimap();
    // Prompt.
    if (!this.scene?.isBusy() && !s.exit) {
      const tour = !!this.touring; // #124: a visitor only looks round
      const acts = tour ? [] : this.indoorOnly(g.actionsHere()).filter((a) => a.id !== 'sleep');
      // The E hint never suggests packing up: pulling the net or scattering the fire is in the menu, not the nudge.
      const first = acts.find((a) => !a.disabled && a.id !== 'netup' && a.id !== 'snareup' && a.id !== 'putout');
      const rep = tour ? null : this.repeatable();
      const night = !tour && (g.hour >= 20 || g.hour < 5);
      const parts: string[] = [];
      const sc = this.scene;
      if (sc?.inside) parts.push(`<span data-k="g"><b>G</b> go outside</span>`);
      else if (sc?.enterable()) parts.push(`<span data-k="g"><b>G</b> go inside</span>`);
      if (first) parts.push(`<span data-k="e"><b>E</b> ${esc(first.label)}${acts.length > 1 ? ` <span class="more">+${acts.length - 1} more</span>` : ''}</span>`);
      if (rep) parts.push(`<span data-k="q"><b>Q</b> again: ${esc(rep.label)}</span>`);
      if (night) parts.push(`<span data-k="z"><b>Z</b> sleep</span>`);
      const q = document.getElementById('ab-q') as HTMLButtonElement | null;
      if (q) { q.disabled = !rep; q.title = rep ? `Again: ${rep.label}` : 'Nothing to repeat here'; }
      const html = parts.join('');
      if (html !== this.promptHtml) { this.promptHtml = html; $('#prompt').innerHTML = html; }
    }
  }

  /** The old bars and status line: only with the testing flag (#84). */
  private drawVitals(g: Game) {
    const s = g.s, v = s.survivor;
    const lost = v.startWeight - v.weight;
    $('#time').textContent = clock(s.minute);
    const feels = g.feelsLike();
    $('#temp').textContent = `${Math.round(g.air)} °F · feels ${feels.temp >= 75 ? 'warm' : Math.round(feels.temp) + ' °F'}`;
    $('#temp').title = feels.parts.join(', ');
    $('#feels').textContent = `Feels: air ${Math.round(g.air)}${feels.parts.length ? ', ' + feels.parts.join(', ') : ''}`;
    const bars: [string, number, string, boolean][] = [
      ['Body heat', (v.core - 86) / (98.6 - 86), `${v.core.toFixed(1)} °F`, v.core < 95],
      ['Energy', v.stomach / STOMACH_MAX, `${Math.round(v.stomach).toLocaleString()} cal`, v.stomach <= 0],
      ['Weight', 1 - lost / (v.startWeight * WEIGHT_PULL), `${v.weight.toFixed(1)} lb (−${lost.toFixed(1)})`, lost / v.startWeight > WEIGHT_FLAG],
      ['Water', v.hydration / 100, `${Math.round(v.hydration)}%`, v.hydration < 20],
      ['Morale', v.morale / 100, `${Math.round(v.morale)}%`, v.morale < 20],
      ['Rest', 1 - v.fatigue / 100, `${Math.round(100 - v.fatigue)}%`, v.fatigue > 85],
    ];
    // #39: vitamin C only shows once it's worth watching.
    const vc = v.vitC ?? 100;
    if (vc < 60) bars.push(['Vitamin C', vc / 100, `${Math.round(vc)}%`, vc < VITC_WARN]);
    const status: string[] = [];
    if (v.wetness > 30) status.push('Wet');
    if (v.illnessMin > 0) status.push('Sick');
    if (v.cut >= 0) status.push(v.cut > 1440 ? 'Infected cut' : 'Cut');
    if (v.sprainMin > 0) status.push('Sprained ankle');
    if ((s.burnMin ?? 0) > 0) status.push('Burned hand');
    if (s.frostbite > 0) status.push('Frostbite');
    if (v.core < 95) status.push('Hypothermic');
    // #40: a run of lean days shows before it bites.
    const lean = s.leanDays ?? 0;
    if (lean >= 4) status.push(lean >= LEAN_WARN ? 'Diet too lean: eat fat' : 'Diet getting lean');
    const slow = g.hungerSlow();
    if (slow > 1.01) status.push(`Weak (work ×${slow.toFixed(2)})`);
    if (g.inDark()) status.push('Dark: work is slower');
    const vitals = bars.map(([n, f, txt, bad]) => `
      <div class="vital ${bad ? 'bad' : ''}"><div class="vn">${n}<span>${txt}</span></div><div class="vb"><div style="width:${Math.max(0, Math.min(1, f)) * 100}%"></div></div></div>`).join('')
      + (status.length ? `<div class="status">${status.join(' · ')}</div>` : '');
    // Only touch the DOM when something changed (this runs four times a second, mostly on phones).
    if (vitals !== this.lastVitals) { this.lastVitals = vitals; $('#vitals').innerHTML = vitals; }
  }

  private promptHtml = '';
  private miniLook = '';
  private miniBase: ImageData | null = null;
  private drawMinimap() {
    const cv = document.getElementById('minimap') as HTMLCanvasElement | null;
    const g = this.game;
    if (!cv || !g || cv.classList.contains('hidden')) return;
    const ctx = cv.getContext('2d')!;
    const ice = iceState(g.season), snow = snowCover(g.season) > 0.5;
    const season = g.season < 4 ? 0 : g.season < 12 ? 1 : 2; // meadows: green, gold, then straw (#73)
    const look = `${g.s.seed}-${ice}-${snow}-${season}`;
    if (look !== this.miniLook || !this.miniBase) {
      this.miniLook = look;
      const img = ctx.createImageData(g.world.w, g.world.h);
      const col: Record<number, [number, number, number]> = {
        0: [30, 58, 82], 1: [52, 92, 118], 2: [170, 150, 112], 3: season === 0 ? [120, 134, 70] : season === 1 ? [150, 132, 74] : [158, 146, 106], 4: [52, 78, 46], 5: [120, 118, 112], 6: [92, 88, 56], 7: [70, 120, 140],
      };
      for (let i = 0; i < g.world.w * g.world.h; i++) {
        const t = g.world.tiles[i];
        let c = col[t];
        // #62: thin ice is dark over deep water, milky in the shallows.
        if ((t === 0 || t === 1) && ice !== 'open') c = ice === 'thin' ? (t === 0 ? [44, 62, 76] : [178, 192, 200]) : [196, 214, 226];
        else if (snow && t >= 2 && t !== 7) c = t === 4 ? [150, 168, 160] : [220, 226, 232];
        img.data.set([c[0], c[1], c[2], 255], i * 4);
      }
      this.miniBase = img;
    }
    ctx.putImageData(this.miniBase, 0, 0);
    // Fog over places you haven't been.
    ctx.fillStyle = '#10151a';
    for (let cy = 0; cy < g.world.h; cy += FOG_CHUNK) for (let cx = 0; cx < g.world.w; cx += FOG_CHUNK) if (!g.isExplored(cx, cy)) ctx.fillRect(cx, cy, FOG_CHUNK, FOG_CHUNK);
    // Each kind of marker has its own shape as well as its colour, so it reads without colour vision.
    for (const st of g.s.structures) {
      ctx.fillStyle = markerColor(st, g.s.minute);
      drawShape(ctx, shapeOf(st), st.x, st.y);
    }
    // A kill still lying in the woods.
    const cc = g.s.carcass;
    if (cc) { ctx.fillStyle = MARKERS.kill; drawShape(ctx, 'cross', cc.x, cc.y); }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.floor(g.s.x) - 1, Math.floor(g.s.y) - 1, 3, 3);
    ctx.fillStyle = '#e0302a';
    ctx.fillRect(Math.floor(g.s.x), Math.floor(g.s.y), 1, 1);
  }

  showProgress(label: string, minutes: number, realMs: number) {
    this.closePanel();
    const p = $('#progress');
    p.classList.remove('hidden');
    $('#pl').textContent = `${label} · ${howLong(minutes)}`;
    const bar = $('#pbar');
    bar.style.transition = 'none';
    bar.style.width = '0%';
    void bar.offsetWidth;
    bar.style.transition = `width ${realMs}ms linear`;
    bar.style.width = '100%';
  }
  hideProgress() {
    $('#progress')?.classList.add('hidden');
  }

  // ---------- Panels ----------

  private onKey(e: KeyboardEvent) {
    if (!this.game || !document.getElementById('panel')) return;
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (k === 'tab') e.preventDefault();
    this.press(k);
  }

  /** One entry point for keys and on-screen buttons. */
  press(k: string) {
    if (!this.game || !document.getElementById('panel')) return;
    if (k === 'escape') return this.closePanel();
    if (this.panel === 'intro') {
      if (k === 'arrowright' || k === 'enter' || k === ' ' || k === 'e') this.introStep(1);
      else if (k === 'arrowleft' || k === 'backspace') this.introStep(-1);
      return;
    }
    if (this.game.s.exit || this.scene?.isBusy()) return;
    if (this.touring && !['g', 'm', 'n', 'v'].includes(k)) return; // #124: no work, no menus on someone else's camp
    if (k === 'more') { if (this.panel === 'more') this.closePanel(); else this.openPanel('more'); return; }
    if (k === 'g') { this.scene?.toggleInside(); this.refresh(); return; }
    if (k === 'v' && view.canBeSharp) { this.setGraphics(view.dpr <= 1); if (this.panel === 'more') this.openPanel('more'); return; }
    if (this.panel === 'sleep') {
      const n = Number(k);
      if (n >= 1 && n <= 9) { const a = this.menuActions[n - 1]; if (a && !a.disabled) this.run(a); return; }
    }
    if (this.panel === 'actions' || this.panel === 'build') {
      const n = Number(k);
      if (n >= 1 && n <= 9) { const a = this.menuActions[n - 1]; if (a && !a.disabled) this.run(a, this.panel); return; }
    }
    if (k === 'n') { const on = sound.toggle(); this.addLog({ minute: this.game.s.minute, text: `Sound ${on ? 'on' : 'off'}.` }); if (this.panel === 'more') this.openPanel('more'); return; }
    if (k === 'm') { document.getElementById('minimap')?.classList.toggle('hidden'); document.getElementById('minikey')?.classList.add('hidden'); if (this.panel === 'more') this.closePanel(); return; }
    const map: Record<string, Panel> = { e: 'actions', b: 'build', i: 'pack', tab: 'pack', j: 'journal', h: 'help', ...(this.session ? { l: 'board' as Panel } : {}) };
    if (k === 'q' && !this.panel) { const a = this.repeatable(); if (a) this.run(a); return; }
    if (k === 'z') { if (this.panel === 'sleep') this.closePanel(); else this.openPanel('sleep'); return; }
    if (map[k] !== undefined) {
      this.focus = null; // the Act button: everything you can do here
      this.scene?.cancelGoal();
      if (this.panel === map[k]) this.closePanel(); else this.openPanel(map[k]);
    }
  }

  private run(a: Action, reopen: Panel = null) {
    const focus = this.focus; // the menu comes back on the same thing after the job
    this.closePanel();
    if (a.id !== 'sleep') this.lastAction = { id: a.id, label: a.label };
    this.resultBuf = [];
    this.scene?.runAction(a, () => {
      const said = this.resultBuf ?? [];
      this.resultBuf = null;
      if (reopen && this.game && !this.game.s.exit && this.panel === null) { this.focus = focus; this.carry = said.slice(-3); this.openPanel(reopen); }
    });
  }

  /** The last chore, if it can be done again right here. */
  private repeatable(): Action | null {
    const g = this.game;
    if (!g || !this.lastAction) return null;
    // Never repeat building: Q shouldn't drop a new snare or shelter on whatever tile you're standing on.
    if (this.lastAction.id.startsWith('build-')) return null;
    const acts = this.indoorOnly([...g.actionsHere(), ...g.craftOptions()]);
    return acts.find((a) => a.label === this.lastAction!.label && !a.disabled)
      ?? acts.find((a) => a.id === this.lastAction!.id && !a.disabled) ?? null;
  }

  closePanel() {
    this.panel = null;
    this.focus = null;
    this.result = [];
    $('#panel')?.classList.add('hidden');
  }

  /** Tap to act: the actions menu for one thing (or everything here, for null). */
  openFor(f: { kind: TapKind; id: number } | null) {
    if (this.touring) return;
    this.focus = f;
    this.openPanel('actions');
  }

  private focusName(): string {
    const g = this.game!, f = this.focus!;
    if (f.kind === 'moss') return 'Moss';
    if (f.kind === 'place') return f.id === PLACE_LODGE ? 'Beaver lodge' : 'Wolf kill';
    if (f.kind === 'obj') { const o = g.world.objects.find((x) => x.id === f.id); return o ? objectName(o.type) : 'What do you do?'; }
    const st = g.s.structures.find((x) => x.id === f.id);
    return st ? recipe(st.type).name : 'What do you do?';
  }

  openPanel(p: Panel) {
    const g = this.game!;
    if (p !== 'actions') this.focus = null;
    if (p !== this.panel) this.result = this.carry; // a job's result comes back with its menu, and only then
    this.carry = [];
    this.stopStick();
    const panel = $('#panel');
    // A different panel starts at the top (it used to open at the last one's scroll); a refresh of
    // the same panel after a job keeps your place. Set below, once the panel is showing.
    const fresh = this.panel !== p;
    this.panel = p;
    panel.classList.remove('hidden');
    panel.className = `panel panel-${p}`;
    if (p === 'actions' || p === 'build') {
      // #47: "Study this spot" heads the Build menu, where you're deciding where to camp.
      const crafts = p === 'build' ? g.craftOptions() : [];
      let list = this.indoorOnly(p === 'actions' ? g.actionsHere() : [...crafts.filter((a) => a.id === 'study'), ...g.buildOptions(), ...crafts.filter((a) => a.id !== 'study')]);
      // A tapped thing's own actions; once it's used up (or out of reach), everything here again.
      const f = p === 'actions' ? this.focus : null;
      const mine = f ? mayAct(g, f.kind, f.id, list) : [];
      // Your shelter: going in and sleeping are on its menu too (they aren't jobs, so they sit apart).
      const home = f?.kind === 'st' ? g.s.structures.find((x) => x.id === f.id && x.built && SHELTER_TYPES.includes(x.type)) : undefined;
      const homeHere = !!home && g.structuresNear().some((x) => x.id === home.id);
      if (f && (mine.length || homeHere)) list = mine; else this.focus = null;
      const homeHtml = homeHere && this.focus ? `${this.scene?.canEnter(home!.id) ? '<button class="mi" data-ui="in"><span class="k"></span><span class="l">Go inside</span><span class="m"></span></button>' : ''}<button class="mi" data-ui="sleep"><span class="k"></span><span class="l">Sleep or nap here</span><span class="m"></span></button>` : '';
      this.menuActions = list;
      const title = p === 'actions' ? (this.focus ? esc(this.focusName()) : 'What do you do?') : 'Build and craft here';
      const pace = g.craftPace();
      const where = pace < 1 ? '<p class="small good">In your shelter: crafting goes 20% quicker.</p>' : pace > 1 ? '<p class="small warnc">Wet, cold hands: crafting is slower out here. It\'s quicker in your shelter.</p>' : '';
      const indoors = this.scene?.inside ? '<p class="small">You\'re inside: outdoor jobs wait until you go out (G).</p>' : '';
      const extra = (p === 'build' ? `<p class="small">You have: ${this.materials()}</p>${where}` : '') + indoors;
      const said = this.result.length ? `<div class="result" aria-live="polite">${this.result.map((e) => `<div class="entry ${e.tone ?? ''}">${esc(e.text)}</div>`).join('')}</div>` : '';
      panel.innerHTML = `<h3>${title}</h3>${said}${extra}<div class="menu">${homeHtml}${list.map((a, i) => `
        <button class="mi" data-i="${i}" ${a.disabled ? 'disabled' : ''}>
          <span class="k">${i < 9 ? i + 1 : ''}</span><span class="l">${esc(a.label)}</span>
          <span class="m">${a.disabled ? esc(a.disabled) : howLong(a.minutes)}</span>
        </button>`).join('')}${this.focus ? '<button class="mi all-here" data-all="1"><span class="k"></span><span class="l">Everything you can do here</span><span class="m"></span></button>' : ''}</div>${p === 'build' ? this.recipeHelp() : ''}<p class="small">The menu stays open after each job. Use Again${kbd(' (Q)')} later to repeat the last one.</p>`;
      panel.querySelectorAll<HTMLButtonElement>('.mi[data-i]').forEach((b) => b.addEventListener('click', () => this.run(list[Number(b.dataset.i)], p)));
      panel.querySelector<HTMLButtonElement>('[data-all]')?.addEventListener('click', () => this.openFor(null));
      panel.querySelector<HTMLButtonElement>('[data-ui="in"]')?.addEventListener('click', () => { this.closePanel(); this.scene?.enterShelter(); });
      panel.querySelector<HTMLButtonElement>('[data-ui="sleep"]')?.addEventListener('click', () => this.openPanel('sleep'));
    } else if (p === 'sleep') {
      const shelter = g.shelterHere();
      const fire = g.fireNear(3.2);
      const night = g.hour >= 17 || g.hour < 6;
      // Daytime is for naps only: a full sleep would be a free skip to tomorrow.
      const opts = [...(night ? [g.sleepAction()] : []), g.sleepAction(60), g.sleepAction(180)];
      this.menuActions = opts;
      const longest = Math.max(...opts.map((o) => o.minutes));
      const need = g.burnEstimate(longest);
      const stomach = Math.round(g.s.survivor.stomach);
      const warm = Math.round(g.feelsLike(true).temp);
      // #84: the fire, the cold and your stomach in words; how it really went shows in the morning.
      const say = (w: { text: string; warn: boolean }) => (w.warn ? `<span class="warnc">${esc(w.text)}</span>` : esc(w.text));
      const facts = SHOW_VITALS ? [
        fire ? `Fire has about ${Math.round(fire.fuel / 60 * 10) / 10} h of fuel left` : '<span class="warnc">No fire burning.</span>',
        `Sleeping, it will feel ${warm >= 75 ? 'warm' : `like about ${warm} °F`}${warm < 45 ? ' <span class="warnc">(cold: you may wake up shivering)</span>' : ''}`,
        need > stomach ? `<span class="warnc">You'll burn about ${need.toLocaleString()} calories but only have ${stomach.toLocaleString()} in your stomach.</span>` : `Energy is fine for the night (${stomach.toLocaleString()} cal).`,
      ] : [say(fireWords(fire ? fire.fuel : null)), say(nightWords(warm, !!shelter, night)), say(hungerWords(need, stomach, night))];
      panel.innerHTML = `<h3>Sleep</h3>
        <ul class="sleep-facts">
          <li>${shelter ? `In your <b>${esc(recipeName(shelter.type))}</b>` : '<span class="warnc">No shelter nearby.</span> Stand right next to one to sleep in it.'}</li>
          ${facts.map((f) => `<li>${f}</li>`).join('')}
        </ul>
        <div class="menu">${opts.map((a, i) => `<button class="mi" data-i="${i}"><span class="k">${i + 1}</span><span class="l">${esc(a.label)}</span><span class="m">${howLong(a.minutes, a.label.startsWith('Sleep until morning'))}</span></button>`).join('')}</div>
        <p class="small">Close this to stay awake.</p>`;
      panel.querySelectorAll<HTMLButtonElement>('.mi').forEach((b) => b.addEventListener('click', () => this.run(opts[Number(b.dataset.i)])));
    } else if (p === 'pack') {
      this.renderPack();
    } else if (p === 'board' && this.session) {
      const ss = this.session;
      const players = ss.players.map((x) => (x.userId === ss.me.userId ? ss.myRow() : x));
      panel.innerHTML = `<h3>Leaderboard</h3>${boardHtml(ss.info, players, ss.events, ss.me.userId, ss.backend, ss.days)}
        <p class="small">Invite link: <code>${esc(shareLink(ss.info.code))}</code></p>`;
    } else if (p === 'journal') {
      const s = g.s;
      const days = [...s.journal].reverse();
      panel.innerHTML = `<h3>Journal</h3>
        <p>Day ${g.day}. Caught ${s.stats.fishCaught} fish${s.stats.biggestFishLb ? ` (biggest: ${s.stats.biggestFishLb} lb ${s.stats.biggestFishName})` : ''}, felled ${plural(s.stats.treesFelled, 'tree')}, ate ${s.stats.kcalEaten.toLocaleString()} calories.</p>
        <div class="journal">${days.length ? days.map((d) => `<p><b>Day ${d.day}.</b> ${esc(d.text)}</p>`).join('') : '<p>Nothing written yet. Entries appear at the end of each day.</p>'}</div>
        <h4>Photos (${s.photos?.length ?? 0}, ${s.film ?? 0} shots left)</h4>
        ${albumHtml(s.photos ?? [], 24) || '<p class="small">Keep your eyes open. When something worth a photo shows up, it appears in your actions for a little while.</p>'}
        <p class="small">${s.challenge ? 'Challenge' : 'Practice'} code <b>${esc(shownCode(s))}</b> · drop point ${s.slot + 1}</p>`;
      paintAlbum(panel, s.photos ?? [], s.seed);
    } else if (p === 'more') {
      const items: [string, string][] = [['j', '📓 Journal'], ['h', '❔ How to play'], ...(this.session ? [['l', '🏆 Leaderboard'] as [string, string]] : []), ['n', sound.enabled ? '🔊 Sound: on' : '🔇 Sound: off'],
        ...(view.canBeSharp ? [['v', view.dpr > 1 ? '✨ Graphics: sharp' : '⚡ Graphics: fast (smoother on slow phones)'] as [string, string]] : [])];
      // #83: three volumes, kept on this device.
      const vols = sound.enabled ? `<div class="vols">${([['master', 'Volume'], ['amb', 'Weather and birds'], ['fx', 'Effects']] as const)
        .map(([k, l]) => `<label class="vol"><span>${l}</span><input type="range" min="0" max="100" step="5" value="${Math.round(sound.prefs[k] * 100)}" data-vol="${k}" aria-label="${l}"></label>`).join('')}</div>` : '';
      panel.innerHTML = `<h3>More</h3><div class="menu">${items.map(([k, l]) => `<button class="mi more-i" data-k="${k}"><span class="k">${kbd(k.toUpperCase())}</span><span class="l">${l}</span><span></span></button>`).join('')}</div>${vols}`;
      panel.querySelectorAll<HTMLInputElement>('[data-vol]').forEach((i) => {
        i.addEventListener('input', () => sound.setLevel(i.dataset.vol as 'master' | 'amb' | 'fx', Number(i.value) / 100));
        i.addEventListener('keydown', (e) => e.stopPropagation()); // arrow keys move the slider, not you
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-k]').forEach((b) => b.addEventListener('click', () => (b.dataset.k === 'n' || b.dataset.k === 'v' ? this.press(b.dataset.k) : this.openPanel(b.dataset.k === 'j' ? 'journal' : b.dataset.k === 'h' ? 'help' : 'board'))));
    } else if (p === 'intro') {
      const cards = introCards(isTouch()), i = Math.max(0, Math.min(cards.length - 1, this.introAt)), c = cards[i], last = i === cards.length - 1;
      panel.innerHTML = `<div class="intro" id="intro-card">
          <div class="intro-icon" aria-hidden="true">${c.icon}</div>
          <h3>${c.title}</h3>
          ${c.lines.map((l) => `<p>${l}</p>`).join('')}
          <div class="intro-dots" aria-label="Card ${i + 1} of ${cards.length}">${cards.map((_, j) => `<span class="${j === i ? 'on' : ''}"></span>`).join('')}</div>
        </div>
        <div class="intro-row">
          ${i > 0 ? '<button id="intro-back">Back</button>' : `<button id="ok" class="ghost">Skip</button>`}
          <button class="big" id="${last ? 'ok' : 'intro-next'}">${last ? 'Let\'s go' : 'Next'}</button>
        </div>`;
      panel.querySelector('#ok')?.addEventListener('click', () => this.closePanel());
      panel.querySelector('#intro-next')?.addEventListener('click', () => this.introStep(1));
      panel.querySelector('#intro-back')?.addEventListener('click', () => this.introStep(-1));
      // A tap anywhere on the card moves on too.
      $('#intro-card', panel).addEventListener('click', () => this.introStep(1));
    } else if (p === 'help') {
      const t = isTouch();
      panel.innerHTML = `<h3>How to hold out</h3>
        <ul>
          ${t ? '<li><b>Drag</b> anywhere on the map to walk (like a joystick). Time passes as you move, and actions take game time.</li><li><b>Tap</b> a tree, bush, rock or anything you built to walk over and see what you can do with it. Tap yourself for everything you can do where you stand, or tap open ground to walk there.</li>'
              : '<li><b>WASD</b> or arrow keys to walk (or click and drag on the map). Time passes as you move, and actions take game time.</li><li><b>Click</b> a tree, bush, rock or anything you built to walk over and see what you can do with it. Click yourself for everything you can do here, or open ground to walk there.</li>'}
          <li><b>${t ? 'Act' : 'E'}</b> to work with what's around you: chop trees, gather deadfall, fish, pick berries, tend the fire.</li>
          <li><b>${t ? 'Build' : 'B'}</b> to build a fire, shelter, rack, cache, snares, or to craft gear.</li>
          <li><b>${t ? 'Pack' : 'I'}</b> to eat, drink and treat injuries. <b>${t ? 'Sleep' : 'Z'}</b> to sleep. The journal and leaderboard are under <b>${t ? 'More' : 'J and L'}</b>.</li>
          <li>There's no quitting. Medics check in every few days, without warning, and pull you if your body heat, weight, water, health or morale fall too far, and a rescue team comes if something nearly kills you.</li>
          <li>Standing at your debris hut, A-frame or cabin, <b>${t ? 'tap "go inside"' : 'G'}</b> to step in and look round: your bed, the fire, the woodpile and your catch. Everything works the same in there.</li>
          <li><b>${t ? 'Again' : 'Q'}</b> repeats your last job, <b>${t ? 'Map' : 'M'}</b> shows the map (tap it for the key). Morale matters: low morale slows work and ruins sleep, and days at rock bottom get you pulled.</li>
          <li>You carry a camera with 36 shots. When wildlife or the northern lights show up, a photo appears in your actions for a little while. New sights lift your spirits.</li>
          <li>Once the lake freezes, chop a hole and set tip-ups: baited lines with a flag that pops up when a fish bites. Pull them soon or the fish may get away.</li>
          <li>Winter has its own dangers. Open your coat for hard work, or you'll sweat and then chill. On bright days, glare off the snow can blind you for a day or two: carve slit goggles. Ice picks round your neck can get you out if the ice gives way. Walk round the dark, sunken patches on the lake ice. Deep fresh snow is slow going, but a path you walk often packs down.</li>
          <li>Live off the country. Render fat into tallow at the fire: it keeps, and no bear smells it. Pound jerky and tallow into pemmican, or burn tallow in a stone lamp for light in your shelter. Days of the same food get hard to face, so mix it up. There is a beaver lodge out in the shallows a walk from your drop point: snare wire on its run, or a bow at dawn or dusk. Early on, a birch-bark call may bring a bull moose at dawn or dusk. Late in the season, circling ravens mean a kill, and the wolves may still be on it.</li>
          <li>Once the snow is deep you can heap up a quinzhee. Let the heap settle for a few hours, then hollow it out (a shovel makes it quicker). It stays near freezing inside on your body heat alone, however cold the night. A fire can't go inside, and you need an air hole, or you'll wake with a pounding head. Snow drifts the hole shut.</li>
          <li>With a knife, hatchet or multi-tool and a stick, whittle by the fire of an evening. It keeps the long dark at bay. The first thing you carve, a little figure, keeps you company after that.</li>
          <li>Sound is on by default: ${t ? '<b>More</b> turns it off' : '<b>N</b> turns it on or off'}, and <b>More</b> has the volumes. Headphones help: sounds come from where they are.</li>
        </ul>
        <p>There are no meters out here: you read yourself. Frost creeping in at the edges of your sight, shivering and chattering teeth, a world gone grey, swaying on your feet, heavy eyelids, a pounding heart: each one means something. Your snow squeaks louder the colder it gets, and the light and the birds tell the time.</p>
        <p>First day: gather deadfall and birch bark, light a campfire by the water, then start a shelter before dark. Every day is colder than the last. A few weeks in, the lake starts to freeze.</p>
        <button id="ok">Let's go</button>`;
      $('#ok', panel).addEventListener('click', () => this.closePanel());
    }
    this.addCloser(panel);
    if (fresh) panel.scrollTop = 0;
  }

  /** Next or previous intro card; past the last one, into the game. */
  private introStep(d: number) {
    const n = introCards(isTouch()).length;
    if (this.introAt + d >= n) { this.closePanel(); return; }
    this.introAt = Math.max(0, this.introAt + d);
    this.openPanel('intro');
  }

  /** Every panel gets a close button, since phones have no Esc key. */
  private addCloser(panel: HTMLElement) {
    if (panel.querySelector(':scope > .px')) return;
    const x = el(`<button class="px" aria-label="Close">✕</button>`);
    x.addEventListener('click', () => this.closePanel());
    panel.prepend(x);
  }

  /** Drag anywhere on the game view to walk, like a floating joystick. */
  private setupJoystick() {
    const host = $('#game-host');
    const joy = $('#joy'), knob = $('#joyk');
    const R = 46;
    let id: number | null = null, ox = 0, oy = 0, t0 = 0, far = 0;
    const set = (x: number, y: number) => {
      let dx = x - ox, dy = y - oy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      // #86: the ground is seen at an angle, so a drag up the screen points further over the ground.
      const w = dragToWorld(dx, dy), m = Math.min(1, d / R);
      if (this.scene) this.scene.stick = d < 8 ? { x: 0, y: 0 } : { x: w.x * m, y: w.y * m };
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      joy.classList.add('hidden');
      if (this.scene) this.scene.stick = { x: 0, y: 0 };
      // A quick press that hardly moved is a tap: act on what's under it (lostpointercapture isn't one).
      if (e.type === 'pointerup' && far < TAP_SLOP && performance.now() - t0 < TAP_MS) this.scene?.tapAt(e.clientX, e.clientY);
    };
    host.addEventListener('pointerdown', (e) => {
      if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (this.panel && this.panel !== 'actions') return;
      if (this.panel === 'actions') this.closePanel();
      id = e.pointerId; ox = e.clientX; oy = e.clientY; t0 = performance.now(); far = 0;
      host.setPointerCapture?.(e.pointerId);
      joy.style.left = `${ox}px`; joy.style.top = `${oy}px`;
      set(ox, oy); // the stick shows once you drag (a tap shouldn't flash it)
      e.preventDefault();
    });
    let hoverAt = 0;
    host.addEventListener('pointermove', (e) => {
      if (e.pointerId === id) {
        far = Math.max(far, Math.hypot(e.clientX - ox, e.clientY - oy));
        if (far >= TAP_SLOP) joy.classList.remove('hidden');
        set(e.clientX, e.clientY);
        return;
      }
      // PC: a hand over things you can click (checked a few times a second).
      if (e.pointerType !== 'mouse' || id !== null || performance.now() - hoverAt < 120) return;
      hoverAt = performance.now();
      host.style.cursor = !this.panel && this.scene?.hoverAt(e.clientX, e.clientY) ? 'pointer' : '';
    });
    host.addEventListener('pointerup', end);
    host.addEventListener('pointercancel', end);
    host.addEventListener('lostpointercapture', end);
  }

  private materials(): string {
    const g = this.game!;
    const mats = ['log', 'stick', 'bark', 'bough', 'moss', 'stone', 'cordage'];
    return mats.map((m) => `${RESOURCES[m].name} ${g.count(m)}`).join(' · ');
  }
  private recipeHelp(): string {
    return `<details class="recipes"><summary>Recipes</summary>${RECIPE_HELP}</details>`;
  }

  private lastVitals = '';
  /** Raw food the player tapped while a fire is close: ask before eating it raw. */
  private rawConfirm: string | null = null;

  renderPack() {
    const g = this.game!;
    const panel = $('#panel');
    const inv = g.s.inv;
    const foods = Object.entries(RESOURCES).filter(([k, d]) => d.food && (inv[k] ?? 0) > 0);
    const mats = Object.entries(RESOURCES).filter(([k, d]) => !d.food && (inv[k] ?? 0) > 0 && k !== 'water' && k !== 'firstaid');
    panel.innerHTML = `<h3>Your pack</h3>
      <div class="pack-cols">
        <div><h4>Food</h4>${foods.length ? foods.map(([k, d]) => `<div class="row"><span>${d.name}</span><span>${Math.floor(inv[k]).toLocaleString()} cal</span><button data-eat="${k}">Eat</button></div>${this.rawConfirm === k ? `<div class="confirm"><p class="warnc">${esc(g.rawEatWarning(k) ?? '')}</p><button data-raw-yes="${k}">Eat it raw anyway</button> <button data-raw-no>Cook it first</button></div>` : ''}`).join('') : '<p class="small">No food.</p>'}
          <h4>Water and care</h4>
          <div class="row"><span>Clean water</span><span>${g.count('water')} L</span><button id="drink" ${g.count('water') < 1 ? 'disabled' : ''}>Drink</button></div>
          <div class="row"><span>First-aid kit</span><span>${g.count('firstaid')} uses</span><button id="treat" ${g.canTreat() ? '' : 'disabled'}>Treat</button></div>
        </div>
        <div><h4>Materials</h4>${mats.length ? mats.map(([k, d]) => `<div class="row"><span>${d.name}</span><span>${g.count(k)}</span></div>`).join('') : '<p class="small">Nothing yet.</p>'}
          <h4>Kit</h4><p class="small">${g.s.kit.map((k) => KIT.find((x) => x.id === k)?.name).join(', ')}</p>
          ${gearLine(g)}
        </div>
      </div><p class="small">Time is paused while your pack is open.</p>`;
    panel.querySelectorAll<HTMLButtonElement>('[data-eat]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.eat!;
      if (g.rawEatWarning(k) && this.rawConfirm !== k) { this.rawConfirm = k; this.renderPack(); return; }
      this.rawConfirm = null; g.eat(k); this.save(); this.renderPack();
    }));
    panel.querySelectorAll<HTMLButtonElement>('[data-raw-yes]').forEach((b) => b.addEventListener('click', () => { this.rawConfirm = null; g.eat(b.dataset.rawYes!); this.save(); this.renderPack(); }));
    panel.querySelectorAll<HTMLButtonElement>('[data-raw-no]').forEach((b) => b.addEventListener('click', () => { this.rawConfirm = null; this.closePanel(); this.openPanel('actions'); }));
    $('#drink', panel)?.addEventListener('click', () => { g.drink(); this.save(); this.renderPack(); });
    $('#treat', panel)?.addEventListener('click', () => { g.treat(); this.save(); this.renderPack(); });
    this.addCloser(panel);
  }

  showEnd() {
    const g = this.game!;
    const s = g.s;
    if (!s.exit) return;
    this.closePanel();
    document.querySelector('.end')?.remove();
    const days = g.survivedMinutes() / 1440;
    this.session?.onExit();
    const title = s.exit.kind === 'won' ? 'You held out!' : s.exit.kind === 'tapout' ? 'You tapped out' : s.exit.kind === 'medical' ? 'Medical pull' : 'Emergency evacuation';
    const ss = this.session;
    const end = el(`
      <div class="screen end">
        <div class="title-card">
          <h2>${title}</h2>
          <p class="big-num">${days.toFixed(1)} days</p>
          <p>${esc(s.exit.reason)}</p>
          <ul class="stats">
            <li>Left on day ${dayOf(s.exit.minute)} at ${clock(s.exit.minute)}</li>
            <li>Weight lost: ${(s.survivor.startWeight - s.survivor.weight).toFixed(1)} lb</li>
            <li>Fish caught: ${s.stats.fishCaught}${s.stats.biggestFishLb ? ` (biggest ${s.stats.biggestFishLb} lb ${s.stats.biggestFishName})` : ''}</li>
            <li>Calories gathered: ${s.stats.kcalGathered.toLocaleString()} · eaten: ${s.stats.kcalEaten.toLocaleString()}</li>
            <li>Trees felled: ${s.stats.treesFelled} · animals caught: ${s.stats.gameCaught}</li>
          </ul>
          ${s.photos?.length ? `<h3>Your photos</h3>${albumHtml(s.photos, 8)}` : ''}
          <div class="card-row"><canvas id="endcard" class="endcard"></canvas><div><button class="big" id="share">Share your card</button><p class="small" id="sharemsg">An image of your run to send to friends.</p></div></div>
          ${ss ? `<div id="end-board">${boardHtml(ss.info, ss.players.map((x) => (x.userId === ss.me.userId ? ss.myRow() : x)), ss.events.slice(0, 8), ss.me.userId, ss.backend, ss.days)}</div>`
            : `<p class="small">Practice code <b>${esc(shownCode(s))}</b>, drop point ${s.slot + 1}. Share it so friends can try the same forest.</p>`}
          <button class="big" id="again">${ss ? 'Back to the challenge' : 'Back to the title screen'}</button>
        </div>
      </div>`);
    this.root.appendChild(end);
    paintAlbum(end, s.photos ?? [], s.seed);
    const card = $('#endcard', end) as HTMLCanvasElement;
    const extras = (): CardExtras => {
      if (!ss) return {};
      const all = rank(ss.players.map((x) => (x.userId === ss.me.userId ? ss.myRow() : x)));
      const place = all.findIndex((x) => x.userId === ss.me.userId) + 1;
      return { challenge: ss.info.name, place: place || undefined, of: all.length, won: s.exit?.kind === 'won' || all[place - 1]?.status === 'won' };
    };
    drawEndCard(card, g, extras());
    $('#share', end).addEventListener('click', async () => {
      drawEndCard(card, g, extras());
      const r = await shareCard(card, `hold-out-${s.name.replace(/\W+/g, '-').toLowerCase()}-${(g.survivedMinutes() / 1440).toFixed(1)}-days`);
      $('#sharemsg', end).textContent = r === 'downloaded' ? 'Saved the image to your downloads.' : r === 'shared' ? 'Shared.' : 'An image of your run to send to friends.';
    });
    if (ss) ss.onChange = () => { const b = document.getElementById('end-board'); if (b) b.innerHTML = boardHtml(ss.info, ss.players.map((x) => (x.userId === ss.me.userId ? ss.myRow() : x)), ss.events.slice(0, 8), ss.me.userId, ss.backend, ss.days); };
    sound.update(g, false);
    $('#again', end).addEventListener('click', () => {
      sound.silence();
      window.clearInterval(this.hudTimer);
      const code = ss?.info.code;
      ss?.close();
      this.session = null;
      if (code) { this.phaser?.destroy(true); this.phaser = null; this.game = null; this.showLobby(code); return; }
      this.phaser?.destroy(true);
      this.phaser = null;
      this.game = null;
      this.showTitle();
    });
  }
}

const RECIPE_HELP = `<ul class="small">
  <li>Campfire: 5 sticks, 1 birch bark</li>
  <li>Tarp lean-to: 6 sticks + tarp</li>
  <li>Debris hut: 20 sticks, 15 boughs, 10 moss</li>
  <li>A-frame: 12 logs, 25 boughs, 15 moss (a long day's work)</li>
  <li>Log cabin: 40 logs, 30 moss, 12 stones + axe or saw (days of work)</li>
  <li>Smoking rack: 10 sticks, 2 cordage. Cache: 8 logs, 3 cordage</li>
</ul>`;

const WORDS_A = ['lynx', 'loon', 'pike', 'birch', 'spruce', 'otter', 'raven', 'moose', 'wolf', 'cedar', 'frost', 'ember'];
const WORDS_B = ['lake', 'ridge', 'bay', 'creek', 'point', 'hollow', 'narrows', 'island', 'falls', 'cove'];
/** Challenges this page already asked the server to tidy up after the deadline. */
const lobbyClaims = new Set<string>();

function randomCode(): string {
  return `${WORDS_A[Math.floor(Math.random() * WORDS_A.length)]}-${WORDS_B[Math.floor(Math.random() * WORDS_B.length)]}-${Math.floor(Math.random() * 90 + 10)}`;
}

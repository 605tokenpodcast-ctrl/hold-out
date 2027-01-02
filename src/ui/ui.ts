import Phaser from 'phaser';
import { Game, GameState, LogEntry, Action, Structure, newGame, STOMACH_MAX, START_MINUTE, migrateSave } from '../sim/game';
import { KIT, kitSize, ISSUED, RECIPES, RESOURCES, KitCategory, SHELTER_TYPES, HEARTHS, recipe, StructureType } from '../sim/data';
import { SHELTER_SHORT, indoorJob } from '../sim/camp';
import { dayOf, hourOf, phaseOf, iceState, darkness, winterNow } from '../sim/climate';
import { stampVersion } from '../sim/replay';
import { WEIGHT_PULL, WEIGHT_FLAG, VITC_WARN, LEAN_WARN, ROD_THIN, WEAR_LINES } from '../sim/balance';
import { GARMENTS } from '../sim/wear';
import { quiverWords } from '../sim/arrows';
import { timber } from '../sim/wood';
import { WorldScene } from '../game/WorldScene';
import { objectName, mayAct, TAP_MS, TAP_SLOP, PLACE_LODGE, type TapKind, idleNote, inReach } from '../game/tap';
import { view, setSharp } from '../game/textures';
import { dragToWorld } from '../game/view';
import { loadSave, writeSave, clearSave, myChallenges, rememberChallenge, holdRun } from './save';
import { introCards } from './intro';
import { getBackend } from '../net';
import { ChallengeInfo, PlayerRow, MAX_PLAYERS, type Backend, serverClock, decideWinners, rank, practiceSeed, shownCode, lobbyClaim, pickSave, withMode, TWIST_INFO, type ChallengeMode, type Twist } from '../net/backend';
import { albumHtml, paintAlbum } from './photos';
import { sound } from './sound';
import { drawEndCard, shareCard, type CardExtras } from './endcard';
import { ChallengeSession, VERIFIED_EVENT, boardHtml, fmtLeft, fmtWhen, shareLink } from './online';
import { roughDuration, seasonLine, jobWords, fireWords, fireSays, nightWords, hungerWords, vitalsFlag } from './words';
import { menuRows, suggest, holdKeys, digitOf, layout, feedNext, feedStops, eatJob, drinkJob, roundStops, roundJob, roundSees, roundHalts, roundTells, asksFirst, isTrap, type Row, type MenuOptions, type Layout } from './menu';
import { flavourStart, flavourStep, type FlavourMemo } from '../game/flavour';
import { CueOverlay, type Frost } from './cues';
import { STYLE_KITS } from './kits';
import { finishedRun, newerGame } from './verify';
import { storyLines, tourState } from './story';

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
/** Puts a fresh board in place, with the day notes that were open still open. */
function redraw(box: Element, html: string) {
  const who = (d: Element) => d.querySelector('b')?.textContent;
  const open = [...box.querySelectorAll('details[open]')].map(who);
  box.innerHTML = html;
  for (const d of box.querySelectorAll('details')) if (open.includes(who(d))) d.open = true;
}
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
  const rod = (g.s.gear.rod ?? 0) + (g.s.gear.rod2 ?? 0); // #297
  parts.push(rod <= 0 ? 'ferro rod used up' : rod <= ROD_THIN ? 'ferro rod worn thin' : 'ferro rod');
  if (g.has('bow')) parts.push(quiverWords(g)); // #290
  if (g.has('line')) parts.push(`${g.s.gear.hooks} hooks${g.s.gear.bonehooks ? `, ${g.s.gear.bonehooks} bone hooks` : ''}`);
  if (g.has('snare')) parts.push(`snare wire for ${g.s.gear.snarewire} more snares`);
  if (g.s.gear.cordsnares) parts.push(`${g.s.gear.cordsnares} ${g.s.gear.cordsnares === 1 ? 'snare' : 'snares'} of twisted cord`);
  if (g.has('paracord') || g.has('rope')) parts.push(`${g.s.gear.cord} cordage left on the ${g.has('paracord') ? 'paracord' : 'rope'}`);
  if (g.has('axe') || g.has('saw') || g.has('hatchet')) parts.push(`blade ${g.s.gear.edge}% sharp`);
  if (g.has('tarp')) parts.push(`tarp ${g.s.gear.tarp}%${(g.s.gear.tarpMax ?? 100) < 100 ? ` (patched, max ${g.s.gear.tarpMax}%)` : ''}`);
  if (g.has('salt')) parts.push(`salt for ${g.s.gear.salt} more cures`);
  if (g.has('spray')) parts.push(g.s.gear.spray ? 'bear spray ready' : 'bear spray used');
  parts.push(g.s.coatOpen ? 'coat open' : 'coat done up'); // #77
  for (const k of GARMENTS) { const w = g.s.gear[k] ?? 100, i = WEAR_LINES.filter((n) => w <= n).length; if (i) parts.push(`${k === 'mitts' ? 'mittens' : k} ${['worn', 'worn through', 'in rags'][i - 1]}`); } // #292
  return parts.length ? `<p class="small">Supplies: ${parts.join(' · ')}</p>` : '';
}
/** #293: what you left at camp, or stacked somewhere in the woods. */
function leftLying(g: Game): string {
  const home = g.haulAnchor();
  return (g.s.heaps ?? []).map((h) => {
    const things = Object.entries(RESOURCES).filter(([k]) => (h.inv[k] ?? 0) >= 1).map(([k, d]) => `${d.food ? '' : `${Math.floor(h.inv[k])} `}${d.name.toLowerCase()}`); // (how much food is still there, you'll see when you get back)
    if (!things.length) return '';
    return `<h4>${home && Math.hypot(h.x - home.x, h.y - home.y) <= 10 ? 'Left at camp' : 'Left in the woods'}</h4><p class="small">${things.join(' · ')}</p>`;
  }).join('');
}
const WEATHER_ICON: Record<string, string> = { clear: '☀', overcast: '☁', rain: '🌧', wind: '💨', snow: '❄', blizzard: '🌨' };

/** #124: whose camp a tour is of, a line on how their run ended, and the challenge to go back to. */
export interface Tour { name: string; line: string; code: string }

type Panel = null | 'actions' | 'build' | 'pack' | 'journal' | 'help' | 'board' | 'sleep' | 'more' | 'intro';
/** A row of a menu (by its key) and how far down the menu it sat (px), with the menu's scroll as a fallback. */
interface Place { key: string; top: number; scroll: number }

/** True on phones and tablets (or once the player touches the screen). */
export function isTouch(): boolean { return document.body.classList.contains('touch'); }
function kbd(text: string): string { return `<span class="kbd-hint">${text}</span>`; }

/** Chrome's "install this app" prompt, held until the player taps Install on the title screen. */
let installPrompt: (Event & { prompt(): Promise<void> }) | null = null;
let onInstallable: (() => void) | null = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e as Event & { prompt(): Promise<void> }; onInstallable?.(); });
window.addEventListener('appinstalled', () => { installPrompt = null; onInstallable?.(); });

/** How long a menu has to have been up before a press on it counts (ms): less than anyone takes to read it. */
const MENU_SETTLE = 300;

export class Ui {
  root: HTMLElement;
  game: Game | null = null;
  phaser: Phaser.Game | null = null;
  private resizeHooked = false;
  scene: WorldScene | null = null;
  /** #84: how you feel, drawn over the game. */
  cues: CueOverlay | null = null;
  /** What frost at the edges of the screen is drawn with, if not the crystals in cues.ts. */
  protected readonly pane: Frost | null = null;
  private flavour: FlavourMemo | null = null;
  /** The sound engine, reachable from the page for the browser smoke test. */
  readonly sound = sound;
  panel: Panel = null;
  private hudTimer = 0;
  private menuActions: Action[] = [];
  /** The Act and Build lists as they are on screen (owner, Dec 25): rows top to bottom, the fold last. */
  private menuRows: Row[] = [];
  /** The numbers the rows of the menu that's up hold, and which menu that is: kept over the jobs done from it. */
  private held = new Map<string, number>();
  private heldFor = '';
  /** The next menu to open is the one that was up, coming back after a job or a question. */
  private again = false;
  /** The row (by key) whose question is showing: "Put this fire out?" */
  private asking: string | null = null;
  private cantOpen = false;
  /** Where the row you tapped sat, so the menu comes back with it under your finger. */
  private place: Place | null = null;
  /** The round of your traps, while you walk it: the stops still to come, and what was said on the way. */
  private round: { left: number[]; said: LogEntry[]; again: boolean } | null = null;
  /** Tap to act: the thing the actions menu is about (null = everything here). */
  private focus: { kind: TapKind; id: number } | null = null;
  /** The shelter you were in when the panel was opened (none: you were outside). A menu's jobs are for there. */
  private openedIn: number | undefined;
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
  /** Another tab has opened this run since, so this one is out of date: it saves and sends nothing more. */
  private elsewhere = false;
  private lobbyUnsub: (() => void) | null = null;
  private lastAction: { id: string; label: string } | null = null;
  private stopStick: () => void = () => {};
  /** Counts the screens shown: a lobby still waiting on the server knows by it that you've moved on. */
  private visit = 0;
  private stopLobby() { this.visit++; this.lobbyUnsub?.(); this.lobbyUnsub = null; }

  constructor(root: HTMLElement) {
    this.root = root;
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.guardMenus();
    window.addEventListener('beforeunload', () => this.save());
    // A replay check finished: redraw whichever board is showing.
    window.addEventListener(VERIFIED_EVENT, () => {
      if (this.panel === 'board') this.openPanel('board');
      else if (document.getElementById('end-board')) this.session?.onChange?.();
    });
    // Phones rarely fire beforeunload, so save whenever the tab is hidden too.
    const flush = () => { this.save(); void this.session?.report(true, true); };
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
    $('#continue', t)?.addEventListener('click', () => this.start(withMode(loadSave() ?? save!, undefined))); // practice is always standard (#117); read again: another tab may have played on
    $('#create', t)?.addEventListener('click', () => this.showCreate());
    $('#showjoin', t).addEventListener('click', () => { const j = $('#joinbox', t); j.hidden = !j.hidden; });
    this.offerInstall(t);
    // Starting over needs a second click when a run is in progress (no browser dialogs).
    const guard = (b: HTMLButtonElement, go: () => void) => b.addEventListener('click', () => {
      const now = loadSave();
      if (now && !now.exit && b.dataset.sure !== '1') {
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
          <fieldset class="cmode" id="cmode">
            <legend>What kind of challenge?</legend>
            <label class="check"><input type="radio" name="cmode" value="standard" checked> <span><b>Standard:</b> skill decides. Nothing can end your run unless you let it.</span></label>
            <label class="check"><input type="radio" name="cmode" value="wild"> <span><b>Wild:</b> bad luck can end a run. The same storms and animals hit everyone, and now and then something goes wrong that wasn't your fault.</span></label>
          </fieldset>
          <fieldset class="cmode" id="ctwist">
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
    $('#back', t).addEventListener('click', () => this.showTitle());
    $('#cgo', t).addEventListener('click', async () => {
      const btn = $('#cgo', t) as HTMLButtonElement;
      btn.disabled = true;
      try {
        const name = ($('#cname', t) as HTMLInputElement).value.trim() || 'The Hold Out Challenge';
        const start = new Date(($('#cstart', t) as HTMLInputElement).value).getTime() || Date.now();
        const picked = (field: string) => t.querySelector<HTMLInputElement>(`input[name=${field}]:checked`)?.value;
        const mode: ChallengeMode = picked('cmode') === 'wild' ? 'wild' : 'standard', tw = picked('ctwist');
        const twist = tw && tw in TWIST_INFO ? tw as Twist : null;
        const info = await b.createChallenge(name, Math.max(start, Date.now() - 60000), ($('#cblind', t) as HTMLInputElement).checked, mode, twist);
        history.replaceState(null, '', shareLink(info.code));
        this.showLobby(info.code);
      } catch (e) {
        $('#cerr', t).textContent = (e as Error).message;
        btn.disabled = false;
      }
    });
  }

  /** The title screen, with the challenge out of the address. */
  private goHome() {
    history.replaceState(null, '', location.pathname + (location.search.includes('local') ? '?local=1' : ''));
    this.showTitle();
  }

  async showLobby(code: string) {
    this.stopLobby();
    const visit = this.visit;
    const b = getBackend()!;
    const typed = $<HTMLInputElement>('#pname')?.value; // the lobby can redraw itself while a name is being typed
    this.root.innerHTML = '<div class="screen title"><div class="title-card"><p>Loading the challenge...</p></div></div>';
    let info: ChallengeInfo | null, players: PlayerRow[], uid: string;
    try {
      [info, uid] = await Promise.all([b.getChallenge(code), b.userId()]);
      players = info ? await b.players(code) : [];
      if (visit !== this.visit) return;
    } catch (e) {
      if (visit !== this.visit) return;
      this.root.innerHTML = `<div class="screen title"><div class="title-card"><h2>Can't reach the server</h2><p>${esc((e as Error).message)}</p><button id="retry">Try again</button> <button id="home">Title screen</button></div></div>`;
      $('#retry').addEventListener('click', () => this.showLobby(code));
      $('#home').addEventListener('click', () => this.goHome()); // a practice run needs no server
      return;
    }
    if (!info) {
      this.root.innerHTML = `<div class="screen title"><div class="title-card"><h2>Challenge not found</h2><p>Check the link and try again.</p><button id="home">Title screen</button></div></div>`;
      $('#home').addEventListener('click', () => this.goHome());
      return;
    }
    const ci = info;
    const me = players.find((p) => p.userId === uid) ?? null;
    /** Everyone's day notes, for those whose own run is over: nobody else is shown them. */
    const notes = async () => (me && me.status !== 'in' ? b.dayNotes(code).catch(() => []) : []);
    const [events, days] = await Promise.all([b.events(code, 12).catch(() => []), notes()]);
    if (visit !== this.visit) return;
    if (me) rememberChallenge(code, ci.name);
    const now = serverClock.now();
    const started = now >= ci.startsAt, closed = now >= ci.endsAt;
    // Anyone in the challenge can confirm a winner the rules have already decided.
    const winners = decideWinners(players, now, ci.startsAt, ci.endsAt);
    const settled = winners.length > 0 && winners.every((p) => p.status === 'won');
    const claim = lobbyClaim(players, me, now, ci);
    if (claim && !lobbyClaims.has(code)) {
      if (claim === 'tidy') lobbyClaims.add(code); // once per visit: it only tidies up
      void b.claimWin(code).then(() => update()).catch(() => {});
    }
    /** Play was pressed: nothing redraws the lobby under it. */
    let leaving = false;
    // #120/#124: once everyone is out, the week's story (and each camp to walk round).
    const over = players.length > 0 && players.every((p) => p.status !== 'in');
    /** What this page says besides the board: when it changes (it starts, it ends, someone wins), the page is drawn again. */
    const stage = (ps: PlayerRow[]) => {
      const t0 = serverClock.now(), w = decideWinners(ps, t0, ci.startsAt, ci.endsAt);
      return JSON.stringify([t0 >= ci.startsAt, t0 >= ci.endsAt, w.length > 0 && w.every((p) => p.status === 'won'), ps.every((p) => p.status !== 'in'), ps.find((p) => p.userId === uid)?.status, ps.length >= MAX_PLAYERS]);
    };
    const drawn = stage(players);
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
          <div class="invite"><span class="small">${settled || closed ? 'Link to this page:' : 'Invite friends:'}</span> <input readonly id="link" value="${esc(link)}"> <button id="copy">Copy link</button></div>
          ${settled && !(me && me.status === 'in') ? '<p>This challenge is finished. Final standings are above.</p>'
            : me && !canPlay ? '<p>The challenge ended before you started your run.</p>'
            : !me && closed ? '<p>This challenge has ended.</p>'
            : me ? (started ? `<button class="big" id="play">${me.status === 'in' ? (myRun || me.survivedMin > 0 ? 'Continue your run' : 'Fly in') : 'See your result'}</button>`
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
    if (typed && $('#pname', t)) $<HTMLInputElement>('#pname', t).value = typed;
    if (over) this.fillStory(t, b, ci, rank(players));
    $('#copy', t).addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(link); $('#copy', t).textContent = 'Copied'; }
      catch { ($('#link', t) as HTMLInputElement).select(); }
    });
    $('#home', t).addEventListener('click', () => this.goHome());
    $('#join', t)?.addEventListener('click', async () => {
      const name = ($('#pname', t) as HTMLInputElement).value.trim();
      if (!name) { $('#lerr', t).textContent = 'Type the name the others will see.'; return; }
      try { await b.join(code, name); rememberChallenge(code, ci.name); if (visit === this.visit) this.showLobby(code); }
      catch (e) { $('#lerr', t).textContent = (e as Error).message; }
    });
    $('#play', t)?.addEventListener('click', async (e) => {
      const m = me!, btn = e.currentTarget as HTMLButtonElement;
      const stay = (why: string) => { leaving = false; btn.disabled = false; $('#lerr', t).textContent = why; };
      leaving = true; btn.disabled = true;
      // This page may have been open since before an update, and a run is checked by the rules of its day (#21): get the newest game first.
      if (m.status === 'in' && await newerGame()) {
        if (visit !== this.visit) return;
        $('#lerr', t).textContent = 'The game has been updated. Loading the new version...';
        location.assign(link);
        return;
      }
      const local = loadSave(code);
      // The run may have gone on from another device since this one saved it (#26): ask the server.
      const run = await b.myRun(code).catch(() => null);
      if (visit !== this.visit) return; // back to the title meanwhile
      if (!run && !local) { stay('Could not reach the server. Check your connection and try again.'); return; }
      let save: GameState | null;
      try { save = run ? pickSave(local, migrateSave(run.save), run.log, ci.mode, ci.twist) : withMode(local, ci.mode, ci.twist); }
      catch (err) { stay((err as Error).message); return; } // can't catch up here (#27)
      if (save && save !== local) writeSave(save);
      if (save) this.start(save, { info: ci, me: m });
      else this.showKit(ci.seedText, m.slot, { info: ci, me: m });
    });
    // Keep the board fresh in place: one subscription, debounced refetches.
    let timer = 0;
    const update = async () => {
      try {
        const [ps, evs, ds] = await Promise.all([b.players(code), b.events(code, 12), notes()]);
        if (visit !== this.visit || leaving) return;
        if (stage(ps) !== drawn) { void this.showLobby(code); return; }
        redraw($('#lboard', t), boardHtml(ci, ps, evs, uid, b, ds));
      } catch { /* try again next time */ }
    };
    const refresh = () => { window.clearTimeout(timer); timer = window.setTimeout(update, 1200); };
    const sub = b.subscribe(code, refresh);
    window.addEventListener(VERIFIED_EVENT, refresh);
    // On the dot when it starts or ends (a timer can't be set further than 24 days ahead).
    const next = started ? ci.endsAt : ci.startsAt;
    const bell = closed ? 0 : window.setTimeout(refresh, Math.min(next - now, 2 ** 31 - 1));
    this.lobbyUnsub = () => { window.clearTimeout(timer); window.clearTimeout(bell); sub(); window.removeEventListener(VERIFIED_EVENT, refresh); };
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
    this.elsewhere = false;
    // #124: a camp tour holds the clock where it is. Walking round is free; nothing else happens.
    if (tour) this.game.maxMinute = state.minute;
    else holdRun(state.challenge, () => { this.elsewhere = true; if (this.session) this.session.refused = true; this.refresh(); });
    this.lastAction = null;
    if (online) {
      this.session = new ChallengeSession(getBackend()!, online.info, online.me, this.game);
      this.session.onChange = () => { if (this.panel === 'board') this.openPanel('board'); };
    }
    const hud = el(`
      <div class="hud${tour ? ' touring' : ''}">
        <div id="game-host"></div>
        <div class="walls" id="walls" aria-hidden="true"></div>
        <canvas class="cond" id="cond" aria-hidden="true"></canvas>
        <div class="blink" id="blink" aria-hidden="true"></div>
        <div class="top-left">
          <div class="when"><b id="day"></b>${SHOW_VITALS ? ' <span id="time"></span>' : ''}</div>
          <div class="wx"><span id="wx"></span>${SHOW_VITALS ? ' <span id="temp"></span>' : ''}</div>
          ${SHOW_VITALS ? '<div class="feels" id="feels"></div>' : ''}
          <div class="shelter" id="shelter"></div>
          <div class="phase" id="phase"></div>
        </div>
        ${SHOW_VITALS ? '<div class="vitals" id="vitals"></div>' : ''}
        <div class="compass${this.compassOut ? '' : ' hidden'}" id="compass" role="img" aria-label="Pocket compass: the red needle points north"><div class="dial" id="dial"><b class="cn">N</b><b class="ce">E</b><b class="cs">S</b><b class="cw">W</b><i class="needle"></i></div><i class="lubber"></i></div>
        <div class="log" id="log"></div>
        <div class="prompt" id="prompt"></div>
        <div class="limit hidden" id="limit"></div>
        ${tour ? `<div class="tourbar"><div><b>${esc(tour.name)}'s camp</b> <span class="small">${esc(tour.line)}</span></div><button id="tourback">Back to the challenge</button></div>
        <div class="keys">Walking round ${esc(tour.name)}'s camp as they left it · G go in/out · C compass · N sound · drag or use the arrow keys to walk, or tap where to go</div>`
        : `<div class="keys">E act · G go in/out · Q repeat · B build · I pack · J journal · Z sleep · C compass · N sound · H help${online ? ' · L leaderboard' : ''} · drag on the map to walk, or tap a thing to use it</div>`}
        <button class="sndbadge hidden" id="sndbadge" title="Sound is waiting: tap to start it" aria-label="Start sound">🔇</button>
        <div class="joy hidden" id="joy"><div class="joy-knob" id="joyk"></div></div>
        <div class="actbar${tour ? ' tour' : ''}" id="actbar">${tour ? `
          <button data-k="g" class="ab"><i>⛺</i><span>In/out</span></button>
          <button data-k="c" class="ab" id="ab-c"><i>🧭</i><span>Compass</span></button>
          <button data-k="n" class="ab"><i>🔈</i><span>Sound</span></button>` : `
          <button data-k="e" class="ab main"><i>✋</i><span>Act</span></button>
          <button data-k="q" class="ab" id="ab-q"><i>↻</i><span>Again</span></button>
          <button data-k="b" class="ab"><i>🔨</i><span>Build</span></button>
          <button data-k="i" class="ab"><i>🎒</i><span>Pack</span></button>
          <button data-k="z" class="ab"><i>🌙</i><span>Sleep</span></button>
          <button data-k="c" class="ab" id="ab-c"><i>🧭</i><span>Compass</span></button>
          <button data-k="more" class="ab"><i>☰</i><span>More</span></button>`}
        </div>
        <div class="progress hidden" id="progress"><div class="pl" id="pl"></div><div class="bar"><div id="pbar"></div></div></div>
        <div class="panel hidden" id="panel"></div>
      </div>`);
    this.root.appendChild(hud);
    this.cues = new CueOverlay($('#cond', hud) as HTMLCanvasElement, $('#blink', hud), $('#walls', hud), this.pane);
    this.flavour = null;
    hud.querySelectorAll<HTMLButtonElement>('.ab').forEach((b) => b.addEventListener('click', () => { if (b.dataset.k !== 'q' || !this.treeAgain()) this.press(b.dataset.k!); b.blur(); }));
    if (tour) $('#tourback', hud).addEventListener('click', () => this.endTour());
    $('#sndbadge', hud).addEventListener('click', (e) => { sound.unlock(); (e.currentTarget as HTMLElement).blur(); });
    $('.top-left', hud).addEventListener('click', () => $('.top-left', hud).classList.toggle('open'));
    $('#prompt', hud).addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k;
      if (k) this.press(k);
    });
    $('#compass', hud).addEventListener('click', () => this.press('c'));
    this.needle = 0; this.needleKey = '';
    this.pointCompass(this.northOnScreen());
    this.setupJoystick();
    for (const e of state.log.slice(-6)) this.addLog(e, true);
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
    this.lastVitals = this.promptHtml = ''; // the HUD was just rebuilt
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
    if (this.game && !this.touring && !this.elsewhere) writeSave(this.game.s);
  }

  /** Whether a shelter you can step into is seen from outside till you do, as in the 3D game: you're at it then, not in it. */
  protected readonly fromOutside: boolean = false;
  /** #245: whether a cabin's door can be seen to open and shut here. Not in this game, so its job isn't on the menu; the 3D game shows it. */
  protected readonly doors: boolean = false;
  /** Owner, Dec 16: in the room view of a shelter, only indoor jobs (no felling trees from inside the A-frame). */
  private indoorOnly(list: Action[]): Action[] {
    const home = this.scene?.inside, g = this.game;
    return list.filter((a) => (this.doors || a.id !== 'door') && (!home || !g || indoorJob(g, a, home)));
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
  /** `old`: a line from before, shown again as a run is opened. It isn't heard again. */
  addLog(e: LogEntry, old = false) {
    if (this.game && !old) sound.onLog(e.text, this.game);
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
    // #244: you've gone in or out since the menu was made, by G, on foot or with the medics. Its jobs aren't the ones you can do here.
    if ((this.panel === 'actions' || this.panel === 'build' || this.panel === 'sleep') && this.scene?.inside?.id !== this.openedIn) this.closePanel();
    const s = g.s;
    const c = g.climate;
    if (this.elsewhere) g.maxMinute = s.minute;
    if (this.session || this.elsewhere) {
      this.limitMsg = this.elsewhere ? 'This run is open in another tab, and this copy is out of date. Go on there, or reload this page to pick it up here.' : this.session!.applyLimits();
      const lim = $('#limit');
      lim.textContent = this.limitMsg ?? '';
      lim.classList.toggle('hidden', !this.limitMsg || !!s.exit);
      if (!s.exit) void this.session?.report();
    }
    $('#day').textContent = `Day ${g.day}`;
    // A clear night shows the moon, not the sun (#24).
    $('#wx').textContent = `${c.weather === 'clear' && darkness(g.day, g.hour) > 0.5 ? '🌙' : WEATHER_ICON[c.weather]} ${c.weather}`;
    // In your shelter or not, at a glance (owner, Dec 13): a filled badge inside, an outline just outside.
    const inside = g.shelterHere();
    const nearShelter = inside ?? s.structures.find((x) => x.built && SHELTER_TYPES.includes(x.type) && Math.hypot(x.x + 0.5 - s.x, x.y + 0.5 - s.y) < 5) ?? null;
    const sb = $('#shelter');
    sb.className = 'shelter' + (inside ? ' in' : nearShelter ? ' out' : '');
    const nb = (t: string) => SHELTER_SHORT[t].replace('-', '\u2011'); // a non-breaking hyphen keeps "A-frame" on one line
    // (on a narrow phone it breaks before the fire, not in the middle of it)
    const whose = this.touring ? `${this.touring.name}'s` : 'your'; // #124: on a tour it's their camp
    const beside = this.fromOutside && !this.scene?.inside && (inside?.type === 'quinzhee' || !!this.scene?.enterable()); // standing at its door (or at a snow shelter's hole, which you're never seen to crawl into): it keeps the weather off you, but what you see is the outside of it
    sb.textContent = inside ? `⛺ ${beside ? 'At' : 'In'} ${whose} ${nb(inside.type)}${beside && !this.touring ? ', sheltered' : ''}${SHOW_VITALS ? ` · +${g.shelterWarmth(inside)}°` : ''}${g.fireInside(inside) ? `\u00a0· 🔥\u00a0fire\u00a0${HEARTHS.includes(inside.type) ? 'inside' : 'in\u00a0front'}` : ''}`
      : nearShelter ? `⛺ Outside ${whose} ${nb(nearShelter.type)}` : '';
    $('#phase').textContent = seasonLine(phaseOf(g.season), iceState(g.season), 22 - g.season, winterNow(s.seed, g.day, g.sky));
    // #84: a line now and then about how you feel, when something gets worse. Words only, never the sim log.
    if (!s.exit && !this.touring) {
      const fl = this.flavour ??= flavourStart(g);
      const line = flavourStep(g, fl);
      if (line) { const e: LogEntry = { minute: s.minute, text: line, tone: 'warn' }; this.feelings.add(e); this.addLog(e); }
    }
    if (SHOW_VITALS) this.drawVitals(g);
    this.cues?.update(g, !!s.exit || !!this.touring, !!this.scene?.inside);
    sound.update(g, !s.exit, { inside: !!this.scene?.inside, open: this.scene?.exposureHere(), moving: !!this.scene?.walking, working: !!this.scene?.isBusy(), cues: this.cues?.now });
    document.getElementById('sndbadge')?.classList.toggle('hidden', !sound.waiting); // #83
    // Prompt.
    if (!this.scene?.isBusy() && !s.exit) {
      const tour = !!this.touring; // #124: a visitor only looks round
      const acts = tour ? [] : this.indoorOnly(g.actionsHere()).filter((a) => a.id !== 'sleep');
      // The E hint names the pressing job when there is one (a flag up, a fire about to die), else the first you
      // could do. Never packing up, never a drink of unboiled water (owner, Dec 25), nor the cabin's door (#245): those are in the menu.
      const rows = menuRows(g, acts, tour ? {} : { food: 'all', round: !this.scene?.inside });
      const first = suggest(rows);
      const others = rows.filter((r) => !r.disabled).length - (first ? 1 : 0);
      const rep = tour ? null : this.repeatable();
      const night = !tour && (g.hour >= 20 || g.hour < 5);
      const parts: string[] = [];
      const sc = this.scene;
      if (sc?.inside) parts.push(`<span data-k="g"><b>G</b> go outside</span>`);
      else if (sc?.enterable()) parts.push(`<span data-k="g"><b>G</b> go inside</span>`);
      if (first) parts.push(`<span data-k="e"><b>E</b> ${esc(first.label)}${others > 0 ? ` <span class="more">+${others} more</span>` : ''}</span>`);
      else if (others > 0) parts.push(`<span data-k="e"><b>E</b> What you can do here <span class="more">(${others})</span></span>`);
      if (rep) parts.push(`<span data-k="q"><b>Q</b> again: ${esc(jobWords(rep.label))}</span>`);
      if (night) parts.push(`<span data-k="z"><b>Z</b> sleep</span>`);
      const q = document.getElementById('ab-q') as HTMLButtonElement | null;
      if (q) { q.disabled = !rep; q.title = rep ? `Again: ${jobWords(rep.label)}` : 'Nothing to repeat here'; }
      this.prompt(parts.join(''));
    } else if (s.exit) this.prompt(''); // they're coming for you: nothing left to press
  }
  private prompt(html: string) { if (html !== this.promptHtml) { this.promptHtml = html; $('#prompt').innerHTML = html; } }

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
  /**
   * #146: the issued pocket compass. Direction only: a dial with N, E, S and W and a red needle,
   * never a number, a position or a mark for camp. Stowed at the start; C or the Compass button
   * takes it out and puts it away. The 2D map is always north-up, so its N sits at the top; the
   * 3D game turns it with the view (Ui3D).
   */
  protected compassOut = false;
  private needle = 0;
  private needleKey = '';
  /** Where north is on screen, clockwise from straight up (radians). */
  protected northOnScreen(): number { return 0; }
  /** Turn the card so N and the red needle point north, the short way round. */
  protected pointCompass(north: number) {
    const dial = document.getElementById('dial');
    if (!dial || !this.compassOut) return;
    let d = north - this.needle;
    d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
    this.needle += d;
    const key = this.needle.toFixed(3);
    if (key === this.needleKey) return;
    this.needleKey = key;
    dial.style.transform = `rotate(${key}rad)`;
  }
  private toggleCompass() {
    this.compassOut = !this.compassOut;
    const c = document.getElementById('compass');
    if (!c) return;
    c.classList.toggle('hidden', !this.compassOut);
    document.getElementById('ab-c')?.classList.toggle('on', this.compassOut);
    if (this.compassOut) {
      // Taken out of the pocket, the needle swings and settles.
      c.classList.remove('swing'); void c.offsetWidth; c.classList.add('swing');
      this.needleKey = '';
      this.pointCompass(this.northOnScreen());
    }
  }

  showProgress(label: string, minutes: number, realMs: number) {
    this.closePanel();
    const p = $('#progress');
    p.classList.remove('hidden');
    $('#pl').textContent = `${jobWords(label)} · ${howLong(minutes)}`;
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

  /**
   * A menu row counts only when the press began on the menu, a moment after it came up. On a phone the tap that
   * opens a menu also sends a click to whatever is under the finger once it's there, so one tap on a tree both
   * opened its menu and felled it; and a menu that opens as you arrive could catch a tap meant for the forest.
   * And it counts only for the button the press began on (owner, Dec 25): a finger's click is aimed afresh when
   * the finger lifts, so when the rows move under it in between (a touchscreen laptop's first touch after the
   * mouse makes them all taller) the click fell on a neighbour and did its job. Now that tap does nothing.
   * Keyboard and scripted clicks (detail 0) have no press and always count.
   */
  private shownAt = -1e9;
  private pressAt = -1e9;
  private pressOn: HTMLElement | null = null;
  private guardMenus() {
    const inMenu = (e: Event) => !!(e.target as Element | null)?.closest?.('#panel');
    const button = (e: Event) => (e.target as Element | null)?.closest?.<HTMLElement>('button, summary') ?? null;
    // (A menu drawn again between the press and the click has new buttons: a row is the same row by its key.)
    const same = (a: HTMLElement | null, b: HTMLElement | null) => a === b || (!!a?.dataset.key && a.dataset.key === b?.dataset.key);
    window.addEventListener('pointerdown', (e) => { this.pressAt = inMenu(e) ? e.timeStamp : -1e9; this.pressOn = button(e); }, { capture: true, passive: true });
    window.addEventListener('click', (e) => {
      if (e.detail === 0 || !inMenu(e) || (this.pressAt >= this.shownAt + MENU_SETTLE && same(this.pressOn, button(e)))) return;
      e.stopPropagation(); e.preventDefault();
    }, { capture: true });
  }

  private onKey(e: KeyboardEvent) {
    if (!this.game || !document.getElementById('panel')) return;
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return; // the browser's own shortcuts: Ctrl+C copies, Ctrl+1 goes to a tab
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
    if (this.touring && !['g', 'c', 'n', 'v'].includes(k)) return; // #124: no work, no menus on someone else's camp
    if (k === 'more') { if (this.panel === 'more') this.closePanel(); else this.openPanel('more'); return; }
    if (k === 'g') { this.scene?.toggleInside(); this.refresh(); return; }
    if (k === 'v' && view.canBeSharp) { this.setGraphics(view.dpr <= 1); if (this.panel === 'more') this.openPanel('more'); return; }
    if (this.panel === 'sleep') {
      const n = Number(k);
      if (n >= 1 && n <= 9) { const a = this.menuActions[n - 1]; if (a && !a.disabled) this.run(a); return; }
    }
    if (this.panel === 'actions' || this.panel === 'build') {
      // A question under a row ("Put this fire out?"): Y answers yes, N leaves it.
      const asked = this.asking === null ? undefined : this.menuRows.find((r) => r.key === this.asking);
      if (asked && k === 'y') { this.pick(asked, this.panel, true); return; }
      if (asked && k === 'n') { this.pick(asked, this.panel); return; }
      const n = Number(k);
      if (n >= 1 && n <= 9) { const r = this.menuRows.find((x) => digitOf(this.held, x) === n); if (r) this.pick(r, this.panel); return; }
    }
    if (k === 'n') { const on = sound.toggle(); this.addLog({ minute: this.game.s.minute, text: `Sound ${on ? 'on' : 'off'}.` }); if (this.panel === 'more') this.openPanel('more'); return; }
    if (k === 'c') { this.toggleCompass(); if (this.panel === 'more') this.closePanel(); return; }
    const map: Record<string, Panel> = { e: 'actions', b: 'build', i: 'pack', tab: 'pack', j: 'journal', h: 'help', ...(this.session ? { l: 'board' as Panel } : {}) };
    if (k === 'q' && !this.panel) { const a = this.repeatable(); if (a) this.run(a); return; }
    if (k === 'z') { this.scene?.cancelGoal(); if (this.panel === 'sleep') this.closePanel(); else this.openPanel('sleep'); return; }
    if (map[k] !== undefined) {
      this.focus = null; // the Act button: everything you can do here
      this.scene?.cancelGoal();
      if (this.panel === map[k]) this.closePanel(); else this.openPanel(map[k]);
    }
  }

  /** `place`: where the row sat, to bring the menu back with it there. `repeat` off: not a job Again (Q) can do. */
  private run(a: Action, reopen: Panel = null, place: Place | null = null, repeat = true) {
    const focus = this.focus; // the menu comes back on the same thing after the job
    this.scene?.cancelGoal(); // (Again and the Sleep card can be pressed on the way somewhere: that walk, and the round, are over)
    const door = a.id === 'door'; // #245: you watch it swing, with no menu over it; and Again is still for the last chore
    this.closePanel();
    if (a.id !== 'sleep' && repeat && !door) this.lastAction = { id: a.id, label: a.label };
    this.resultBuf = [];
    this.scene?.runAction(a, () => {
      const said = this.resultBuf ?? [];
      this.resultBuf = null;
      if (reopen && !door && this.game && !this.game.s.exit && this.panel === null) this.comeBack(reopen, focus, said.slice(-3), place);
    });
  }

  /** Does a job on something you tapped in the room itself (#245: the cabin's door), if it can be done just now. */
  doHere(id: string) {
    const g = this.game;
    if (!g || g.s.exit || this.touring || this.panel || this.scene?.isBusy()) return;
    const a = this.indoorOnly(g.actionsHere()).find((x) => x.id === id && !x.disabled);
    if (a) this.run(a);
  }

  /** The menu a job was picked from, back up with what the job said, your place in it and its numbers as they were. */
  private comeBack(p: Panel, focus: { kind: TapKind; id: number } | null, said: LogEntry[], place: Place | null) {
    this.focus = focus; this.carry = said; this.place = place; this.again = true;
    this.openPanel(p);
  }

  /** A row of the open menu that you can see (one in a closed fold you can't). */
  private rowOf(key: string): HTMLElement | undefined {
    return [...$('#panel').querySelectorAll<HTMLElement>('.mi[data-key]')].find((b) => b.dataset.key === key && b.offsetParent !== null);
  }
  /** Where a row sits in the open menu, measured from the menu's top edge. */
  private placeOf(key: string): Place | null {
    const panel = $('#panel'), row = this.rowOf(key);
    return row ? { key, top: row.getBoundingClientRect().top - panel.getBoundingClientRect().top, scroll: panel.scrollTop } : null;
  }

  /**
   * A tap (or a number key) on a row of the Act or Build list. A row that undoes work asks first, under the
   * row, and only its "Yes" goes on (`yes`); a second tap on the row itself takes the question away again.
   */
  private pick(r: Row, p: Panel, yes = false) {
    const g = this.game;
    if (!g || r.disabled || g.s.exit || this.scene?.isBusy()) return;
    if (r.ask && !yes) {
      this.asking = this.asking === r.key ? null : r.key; this.again = true;
      this.openPanel(p);
      if (!this.asking) this.rowOf(r.key)?.focus({ preventScroll: true }); // answered: back to the row it was about
      return;
    }
    this.asking = null;
    const place = this.placeOf(r.key);
    if (r.action) { this.run(r.action, p, place); return; }
    if (r.ui?.kind === 'eat') this.run(eatJob(g, r.ui.res), p, place, false);
    else if (r.ui?.kind === 'drink') this.run(drinkJob(g), p, place, false);
    else if (r.ui?.kind === 'feed') this.feed(r.ui.st, p, place);
    else if (r.ui?.kind === 'round') this.startRound();
  }

  /**
   * "Build the fire up": the game's own "Add a log", one after another, until the fire will take no more or
   * the logs are gone. Every log costs what a tap on "Add a log" costs. It stops at once if a log burns you.
   */
  private feed(st: number, p: Panel, place: Place | null) {
    const g = this.game!, focus = this.focus;
    const said: LogEntry[] = [];
    let n = 0;
    this.closePanel();
    const done = () => {
      if (g.s.exit || this.panel !== null) return;
      const fire = g.s.structures.find((x) => x.id === st);
      const how = fire ? fireSays(fire, this.indoorOnly(g.actionsHere())) : null;
      const line: LogEntry = { minute: g.s.minute, text: `You put ${n === 1 ? 'a log' : `${n} logs`} on.${how ? ' ' + how.text : ''}` };
      if (n > 0) this.addLog(line);
      this.comeBack(p, focus, n > 0 ? [...said.slice(-2), line] : said.slice(-3), place);
    };
    const next = () => {
      const a = g.s.exit ? null : feedNext(this.indoorOnly(g.actionsHere()), st);
      if (!a || !this.scene) { done(); return; }
      this.lastAction = { id: a.id, label: a.label };
      this.resultBuf = [];
      this.scene.runAction(a, () => {
        const lines = this.resultBuf ?? [];
        this.resultBuf = null;
        said.push(...lines); n++;
        if (feedStops(lines)) done(); else next();
      });
    };
    next();
  }

  /** Lines about how you feel (#84), which the screen writes of its own: they are no news from a trap. */
  private feelings = new WeakSet<LogEntry>();

  /**
   * The round (owner, Dec 25): walk to each snare, net and tip-up that is due a look, nearest first, and do
   * its own check there. It stops the moment a check has news (a catch, a loss, a warning), and whenever you
   * take the walk back into your own hands. A trap with nothing to check, or no way to it, is told and passed.
   */
  private startRound() {
    const g = this.game!;
    this.closePanel();
    this.round = { left: roundStops(g).map((st) => st.id), said: [], again: false };
    this.roundOn();
  }
  private roundOn() {
    const g = this.game, r = this.round;
    if (!g || !r || !this.scene) { this.round = null; return; }
    while (r.left.length) {
      const id = r.left[0], st = g.s.structures.find((x) => x.id === id);
      const how = !st ? 'no way' : this.scene.goTo('st', id, { x: st.x + 0.5, y: st.y + 0.5 }, (end) => {
        if (this.round !== r) return;
        if (end === 'there') this.roundAt(id);
        else if (end === 'dropped') this.round = null; // you took the walk back into your own hands
        else if (!r.again) { r.again = true; this.roundOn(); } // something stood in the way: once more, from where you are now
        else { this.noWay(st); this.roundOn(); }
      });
      if (how === 'off') return;
      if (how === 'not now') break; // the medics have hold of you, say: nothing is out of reach, but the round is over
      this.noWay(st);
    }
    this.roundEnd(null);
  }
  /** On with the round, past the trap you were bound for: there's no way to it from here (or it's gone). */
  private noWay(st: Structure | undefined) {
    this.round!.left.shift(); this.round!.again = false;
    if (st) this.roundSay({ minute: this.game!.s.minute, text: `You can't get to the ${recipeName(st.type)} from here.`, tone: 'warn' });
  }
  /** The screen's own word on the round, in the log and in what the menu tells at the end. */
  private roundSay(line: LogEntry) { this.addLog(line); this.round!.said.push(line); }
  private roundAt(id: number) {
    const g = this.game!, r = this.round!;
    r.left.shift(); r.again = false;
    const job = roundJob(this.indoorOnly(g.actionsHere()), id);
    if (!job || !this.scene) {
      const st = g.s.structures.find((x) => x.id === id), seen = st && roundSees(g, st);
      if (seen) this.roundSay(seen);
      if (r.left.length) this.roundOn(); else this.roundEnd(id);
      return;
    }
    this.resultBuf = [];
    this.scene.runAction(job, () => {
      const lines = this.resultBuf ?? [];
      this.resultBuf = null;
      r.said.push(...lines);
      if (this.round !== r) return;
      if (roundHalts(lines.filter((e) => !this.feelings.has(e))) || g.s.exit || !r.left.length) this.roundEnd(id); else this.roundOn();
    });
  }
  /** The round is over, or has stopped: the menu of the trap you're at (or of where you stand), with what was found. */
  private roundEnd(at: number | null) {
    const g = this.game, r = this.round;
    this.round = null;
    if (!g || !r || g.s.exit || this.panel !== null) return;
    const all = !r.left.length && !roundStops(g).length;
    this.carry = [...roundTells(r.said), ...(all ? [{ minute: g.s.minute, text: 'That\'s your round done.' }] : [])];
    this.focus = at !== null && inReach(g, 'st', at) ? { kind: 'st', id: at } : null;
    this.openPanel('actions');
  }

  /** The Again button sits by the walking thumb, so for a tree it opens that tree's menu instead of felling it. True if it did. */
  private treeAgain(): boolean {
    if (this.panel || !this.game || this.game.s.exit || this.scene?.isBusy()) return false;
    const a = this.repeatable();
    if (!a || a.obj === undefined || !(a.id === 'fell' || a.id === 'snag')) return false;
    this.scene?.cancelGoal();
    this.openFor({ kind: 'obj', id: a.obj });
    return true;
  }

  /** The last chore, if it can be done again right here. */
  private repeatable(): Action | null {
    const g = this.game;
    if (!g || !this.lastAction) return null;
    // Never repeat building: Q shouldn't drop a new snare or shelter on whatever tile you're standing on.
    if (this.lastAction.id.startsWith('build-')) return null;
    // Nor a job that undoes work: those ask first, and the question is in the menu.
    if (asksFirst(this.lastAction)) return null;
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
    if (f.kind === 'water') return g.iceHoleNear() || g.skinnedHoleNear() !== null ? 'Ice hole' : g.lakeNear() ? 'Lake' : 'Creek';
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
    if (fresh || p === 'actions') this.shownAt = performance.now();
    this.panel = p;
    this.openedIn = this.scene?.inside?.id;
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
      // Nothing to do on it just now: say so, rather than list the jobs of whatever stands beside it.
      const idle = !!f && !mine.length && !homeHere && inReach(g, f.kind, f.id);
      if (f && (mine.length || homeHere || idle)) list = mine; else this.focus = null;
      const homeHtml = homeHere && this.focus ? `${this.scene?.canEnter(home!.id) ? '<button class="mi" data-ui="in"><span class="k"></span><span class="l">Go inside</span><span class="m"></span></button>' : ''}<button class="mi" data-ui="sleep"><span class="k"></span><span class="l">Sleep or nap here</span><span class="m"></span></button>` : '';
      this.menuActions = list;
      // Owner, Dec 25: the Act list in groups by what you're standing at, the pressing job first, what can't be
      // done folded away at the bottom, and a few rows of the menu's own that save taps (menu.ts). A tapped
      // thing's own short menu folds nothing: its greyed rows stay in sight, with why. Build is one plain list.
      const at = this.focus?.kind === 'st' ? g.s.structures.find((x) => x.id === this.focus!.id) : undefined;
      const fire = list.map((a) => g.s.structures.find((x) => x.id === a.st && x.type === 'campfire')).find((x) => x);
      const out = !this.scene?.inside;
      const opts: MenuOptions = p !== 'actions' ? {}
        : !this.focus ? { food: 'all', round: out }
          : this.focus.kind === 'water' ? { food: 'drink' }
            : at && isTrap(at.type) ? { round: out }
              : fire ? { food: 'all', round: out && 'due' } : {}; // (the day starts at the fire: once a trap is due, the round is offered there too, below the meal)
      // The same menu coming back after a job or a question keeps its numbers, its open fold and its rows' places.
      const scope = `${p}|${this.focus ? this.focus.kind + this.focus.id : ''}`;
      if (!this.again || scope !== this.heldFor) { this.held.clear(); this.heldFor = scope; this.asking = null; this.cantOpen = false; }
      this.again = false;
      let shown: Layout;
      if (p === 'actions') {
        const rows = menuRows(g, list, opts);
        holdKeys(rows, this.held);
        shown = layout(rows, this.held, !this.focus);
      } else {
        const n = new Map<string, number>();
        const rows = list.map((a): Row => { const k = (n.get(a.id) ?? 0) + 1; n.set(a.id, k); return { key: k > 1 ? `${a.id}#${k}` : a.id, group: 'camp', label: a.label, minutes: a.minutes, disabled: a.disabled, action: a }; });
        this.held.clear();
        rows.forEach((r, i) => this.held.set(r.key, i + 1)); // Build's numbers go by the row, as they always have
        shown = { groups: [{ id: 'camp', title: '', rows }], cant: [] };
      }
      const all = this.menuRows = [...shown.groups.flatMap((gr) => gr.rows), ...shown.cant];
      const nth = new Map(all.map((r, i) => [r, i]));
      const rowHtml = (r: Row) => `
        <button class="mi${r.ui ? ' own' : ''}" data-i="${nth.get(r)}" data-key="${esc(r.key)}" ${r.disabled ? 'disabled' : ''}>
          <span class="k">${digitOf(this.held, r) ?? ''}</span><span class="l">${esc(r.label)}</span>
          <span class="m">${r.disabled ? esc(r.disabled) : r.note ? esc(r.note) : howLong(r.minutes)}</span>
        </button>${r.ask && this.asking === r.key ? `<div class="confirm ask" role="group" aria-label="${esc(r.label)}"><p class="warnc" id="asked">${esc(r.ask.text)}</p><button data-yes="${nth.get(r)}">${esc(r.ask.yes)}${kbd(' (Y)')}</button> <button data-no="${nth.get(r)}" aria-describedby="asked">${esc(r.ask.no)}${kbd(' (N)')}</button></div>` : ''}`;
      // The fire's own menu says how the fire is doing, in the Sleep card's words.
      const says = p === 'actions' && fire ? fireSays(fire, list) : null;
      const saysHtml = says ? `<p class="says${says.warn ? ' warnc' : ''}">${esc(says.text)}</p>` : '';
      const heads = p === 'actions' && (shown.groups.length > 1 || shown.cant.length > 0);
      const groupsHtml = shown.groups.map((gr) => `${heads || (p === 'actions' && (gr.id === 'now' || gr.id === 'packup')) ? `<h4 class="gh gh-${gr.id}">${gr.title}</h4>` : ''}${gr.id === 'fire' ? saysHtml : ''}${gr.rows.map(rowHtml).join('')}`).join('');
      const cantHtml = shown.cant.length ? `<details class="cant"${this.cantOpen ? ' open' : ''}><summary>Can't be done now (${shown.cant.length})</summary><div class="menu">${shown.cant.map(rowHtml).join('')}</div></details>` : '';
      const title = p === 'actions' ? (this.focus ? esc(this.focusName()) : 'What do you do?') : 'Build and craft here';
      const pace = g.craftPace();
      const where = pace < 1 ? '<p class="small good">In your shelter: crafting goes 20% quicker.</p>' : pace > 1 ? '<p class="small warnc">Wet, cold hands: crafting is slower out here. It\'s quicker in your shelter.</p>' : '';
      const indoors = this.scene?.inside ? '<p class="small">You\'re inside: outdoor jobs wait until you go out (G).</p>' : '';
      const extra = (p === 'build' ? `<p class="small">You have: ${this.materials()}</p>${where}` : '') + indoors + (idle ? `<p class="small">${esc(idleNote(g, f!.kind, f!.id))}</p>` : '');
      const said = this.result.length ? `<div class="result" aria-live="polite">${this.result.map((e) => `<div class="entry ${e.tone ?? ''}">${esc(e.text)}</div>`).join('')}</div>` : '';
      panel.innerHTML = `<h3>${title}</h3>${said}${extra}${shown.groups.some((gr) => gr.id === 'fire') ? '' : saysHtml}<div class="menu">${homeHtml}${groupsHtml}${this.focus ? '<button class="mi all-here" data-all="1"><span class="k"></span><span class="l">Everything you can do here</span><span class="m"></span></button>' : ''}</div>${cantHtml}${p === 'build' ? this.recipeHelp() : ''}<p class="small">The menu stays open after each job. Use Again${kbd(' (Q)')} later to repeat the last one.</p>`;
      panel.querySelectorAll<HTMLButtonElement>('.mi[data-i]').forEach((b) => b.addEventListener('click', () => this.pick(all[Number(b.dataset.i)], p)));
      panel.querySelector<HTMLButtonElement>('[data-yes]')?.addEventListener('click', (e) => this.pick(all[Number((e.currentTarget as HTMLElement).dataset.yes)], p, true));
      panel.querySelector<HTMLButtonElement>('[data-no]')?.addEventListener('click', (e) => this.pick(all[Number((e.currentTarget as HTMLElement).dataset.no)], p));
      panel.querySelector<HTMLDetailsElement>('details.cant')?.addEventListener('toggle', (e) => { this.cantOpen = (e.currentTarget as HTMLDetailsElement).open; });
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
        <div class="menu">${opts.map((a, i) => `<button class="mi" data-i="${i}"><span class="k">${i + 1}</span><span class="l">${esc(a.label)}</span><span class="m">${a.label.startsWith('Sleep until morning') ? 'the whole night' : howLong(a.minutes)}</span></button>`).join('')}</div>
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
        <p>Day ${g.day}. Caught ${s.stats.fishCaught} fish${s.stats.biggestFishLb ? ` (biggest: ${s.stats.biggestFishLb} lb ${s.stats.biggestFishName})` : ''}, felled ${plural(s.stats.treesFelled, 'tree')}, ate ${Math.round(s.stats.kcalEaten).toLocaleString()} calories.</p>
        <div class="journal">${days.length ? days.map((d) => `<p><b>Day ${d.day}.</b> ${esc(d.text.replace(/\bphotographed a (?=[aeiou])/g, 'photographed an '))}</p>`).join('') : '<p>Nothing written yet. Entries appear at the end of each day.</p>'}</div>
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
          ${t ? '<li><b>Drag</b> anywhere on the map to walk (like a joystick). Time is always passing, and each job takes a while.</li><li><b>Tap</b> a tree, bush, rock or anything you built to walk over and see what you can do with it. Tap yourself for everything you can do where you stand, or tap open ground to walk there.</li>'
              : '<li><b>WASD</b> or arrow keys to walk (or click and drag on the map). Time is always passing, and each job takes a while.</li><li><b>Click</b> a tree, bush, rock or anything you built to walk over and see what you can do with it. Click yourself for everything you can do here, or open ground to walk there.</li>'}
          <li><b>${t ? 'Act' : 'E'}</b> to work with what's around you: chop trees, gather deadfall, fish, pick berries, tend the fire.</li>
          <li><b>${t ? 'Build' : 'B'}</b> to build a fire, a shelter, a rack, a cache, snares or a cairn, or to craft gear.</li>
          <li><b>${t ? 'Pack' : 'I'}</b> to eat, drink and treat injuries. <b>${t ? 'Sleep' : 'Z'}</b> to sleep. The journal and leaderboard are under <b>${t ? 'More' : 'J and L'}</b>.</li>
          <li>There's no quitting. Medics check in every few days, without warning, and pull you if your body heat, weight, water, health or morale fall too far, and a rescue team comes if something nearly kills you.</li>
          <li>Standing at your debris hut, A-frame or cabin, <b>${t ? 'tap "go inside"' : 'G'}</b> to step in and look round: your bed, the fire, the woodpile and your catch. You can cook, craft, eat and sleep in there; outdoor jobs wait until you step out.</li>
          <li><b>${t ? 'Again' : 'Q'}</b> repeats your last job, <b>${t ? 'Compass' : 'C'}</b> takes out your pocket compass: it only tells you which way is north.</li>
          <li>There's no map, so learn the land. With a knife, hatchet, axe or saw you can blaze a tree. In the open, stack a cairn of stones. A burning fire sends smoke up over the treetops. Wood, boughs, moss, stones and meat take longer to bring in the further you are from camp.</li>
          <li>Morale matters: low morale slows work and ruins sleep, and too long at rock bottom gets you pulled.</li>
          <li>You carry a camera with 36 shots. When wildlife or the northern lights show up, a photo appears in your actions for a little while. New sights lift your spirits.</li>
          <li>Once the lake freezes, chop a hole and set tip-ups: baited lines with a flag that pops up when a fish bites. Pull them soon or the fish may get away.</li>
          <li>Winter has its own dangers. Open your coat for hard work, or you'll sweat and then chill. On bright days, glare off the snow can blind you for a day or two: carve slit goggles. New ice breaks: on the lake that can end your run, and on a creek it soaks you to the knees. Test it from the bank first. Ice picks round your neck can get you out if the lake ice gives way. Walk round the dark, sunken patches on the lake ice. Deep fresh snow is slow going, but a path you walk often packs down.</li>
          <li>Live off the country. Render fat into tallow at the fire: it keeps, and no bear smells it. Pound jerky and tallow into pemmican, or burn tallow in a stone lamp for light in your shelter. Days of the same food get hard to face, so mix it up. There is a beaver lodge out in the shallows a walk from your drop point: snare wire on its run, or a bow at dawn or dusk. If you brought a bow, a birch-bark call may bring in a bull moose at dawn or dusk early on. Late in the season, circling ravens mean a kill, and the wolves may still be on it.</li>
          <li>Once the snow is deep you can heap up a quinzhee. Let the heap settle for a few hours, then hollow it out (a shovel makes it quicker). It stays near freezing inside on your body heat alone, however cold the night. A fire can't go inside, and you need an air hole, or you'll wake with a pounding head. Snow drifts the hole shut.</li>
          <li>With a knife, hatchet or multi-tool and a stick, whittle by the fire of an evening. It keeps the long dark at bay. The first thing you carve, a little figure, keeps you company after that.</li>
          <li>Sound is on by default: ${t ? '<b>More</b> turns it off' : '<b>N</b> turns it on or off'}, and <b>More</b> has the volumes. Headphones help: sounds come from where they are.</li>
        </ul>
        <p>There are no meters out here: you read yourself. Frost creeping in at the edges of your sight, shivering and chattering teeth, a world gone grey, swaying on your feet, heavy eyelids, a pounding heart, walls closing in from both sides: each one means something. Your snow squeaks louder the colder it gets, and the light and the birds tell the time.</p>
        <p>First day: gather deadfall and birch bark, light a campfire by the water, then start a shelter before dark. Every day is colder than the last. A few weeks in, the lake starts to freeze.</p>
        <button id="ok">Let's go</button>`;
      $('#ok', panel).addEventListener('click', () => this.closePanel());
    }
    this.addCloser(panel);
    // A menu that comes back after a job puts the row you tapped back where it was (it used to jump to the top).
    const place = p === 'actions' || p === 'build' ? this.place : null;
    this.place = null;
    const row = place ? this.rowOf(place.key) : undefined;
    if (place && row) panel.scrollTop += row.getBoundingClientRect().top - panel.getBoundingClientRect().top - place.top;
    else if (place) panel.scrollTop = place.scroll;
    else if (fresh) panel.scrollTop = 0;
    // A question comes up under its row, which may be the last one in sight: bring it up into view, with the
    // focus on its "no", so the Tab key and a screen reader start there (and read the question out).
    const ask = panel.querySelector<HTMLElement>('.confirm.ask');
    if (ask) {
      panel.scrollTop += Math.max(0, ask.getBoundingClientRect().bottom + 8 - panel.getBoundingClientRect().top - panel.clientHeight);
      ask.querySelector<HTMLElement>('[data-no]')!.focus({ preventScroll: true });
    }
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
      // Timed by when the finger moved (the event's own clock), not when a slow phone got round to it.
      if (e.type === 'pointerup' && far < TAP_SLOP && e.timeStamp - t0 < TAP_MS) this.scene?.tapAt(e.clientX, e.clientY);
    };
    host.addEventListener('pointerdown', (e) => {
      if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (this.panel && this.panel !== 'actions') return;
      if (this.panel === 'actions') this.closePanel();
      id = e.pointerId; ox = e.clientX; oy = e.clientY; t0 = e.timeStamp; far = 0;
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
    const mats = ['stick', 'bark', 'bough', 'moss', 'stone', 'cordage'];
    return [`Logs ${timber(g)}`, ...mats.map((m) => `${RESOURCES[m].name} ${g.count(m)}`)].join(' · ');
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
    const foods = Object.entries(RESOURCES).filter(([k, d]) => d.food && (inv[k] ?? 0) >= 1);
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
          ${gearLine(g)}${leftLying(g)}
        </div>
      </div><p class="small">Time is paused while you look through your pack. Eating takes a little while.</p>`;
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
    const title = s.exit.kind === 'won' ? 'You held out!' : s.exit.kind === 'medical' ? 'Medical pull' : 'Emergency evacuation';
    const ss = this.session;
    const end = el(`
      <div class="screen end">
        <div class="title-card">
          <h2>${title}</h2>
          <p class="big-num">${days.toFixed(1)} days</p>
          <p class="won-note hidden" id="end-won"><b>You won the challenge.</b></p>
          <p>${esc(s.exit.reason)}</p>
          <ul class="stats">
            <li>Left on day ${dayOf(s.exit.minute)} at ${clock(s.exit.minute)}</li>
            <li>Weight lost: ${(s.survivor.startWeight - s.survivor.weight).toFixed(1)} lb</li>
            <li>Fish caught: ${s.stats.fishCaught}${s.stats.biggestFishLb ? ` (biggest ${s.stats.biggestFishLb} lb ${s.stats.biggestFishName})` : ''}</li>
            <li>Calories gathered: ${s.stats.kcalGathered.toLocaleString()} · eaten: ${Math.round(s.stats.kcalEaten).toLocaleString()}</li>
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
    // Drawn again when the standings say something new: who won, or your place (not known yet when a result is opened again).
    let drawn = '';
    const paintCard = () => { const x = extras(), k = JSON.stringify(x); if (k !== drawn) { drawn = k; drawEndCard(card, g, x); $('#end-won', end).classList.toggle('hidden', !x.won || s.exit?.kind === 'won'); } };
    paintCard();
    $('#share', end).addEventListener('click', async () => {
      paintCard();
      const r = await shareCard(card, `hold-out-${s.name.replace(/\W+/g, '-').toLowerCase()}-${(g.survivedMinutes() / 1440).toFixed(1)}-days`);
      $('#sharemsg', end).textContent = r === 'downloaded' ? 'Saved the image to your downloads.' : r === 'shared' ? 'Shared.' : 'An image of your run to send to friends.';
    });
    if (ss) ss.onChange = () => { const b = document.getElementById('end-board'); if (b) redraw(b, boardHtml(ss.info, ss.players.map((x) => (x.userId === ss.me.userId ? ss.myRow() : x)), ss.events.slice(0, 8), ss.me.userId, ss.backend, ss.days)); paintCard(); };
    sound.update(g, false);
    $('#again', end).addEventListener('click', () => {
      sound.silence();
      window.clearInterval(this.hudTimer);
      const code = ss?.info.code;
      ss?.close();
      this.session = null;
      this.phaser?.destroy(true);
      this.phaser = null; this.scene = null; this.game = null;
      if (code) void this.showLobby(code); else this.showTitle();
    });
  }
}

/** What each build needs besides its materials (every structure has a line, so a new one can't be left out). */
const RECIPE_NEEDS: Record<StructureType, string> = {
  campfire: '', leanto: 'your tarp', debris: '', aframe: 'a long day of work', quinzhee: 'deep snow',
  cabin: 'an axe or saw, days of work', rack: 'a fire beside it to smoke food', cache: '', snare: 'a length of snare wire, in cover',
  tipup: 'a hook, at an ice hole', cairn: 'open ground', gillnet: 'your net, at open water',
};
const RECIPE_HELP = `<ul class="small">${RECIPES.map((r) => `<li>${r.name}: ${[
  ...Object.entries(r.cost).map(([k, n]) => `${n} ${n === 1 ? RESOURCES[k].name.toLowerCase().replace(/s$/, '') : RESOURCES[k].name.toLowerCase()}`),
  RECIPE_NEEDS[r.type],
].filter(Boolean).join(', ')}</li>`).join('')}</ul>`;

const WORDS_A = ['lynx', 'loon', 'pike', 'birch', 'spruce', 'otter', 'raven', 'moose', 'wolf', 'cedar', 'frost', 'ember'];
const WORDS_B = ['lake', 'ridge', 'bay', 'creek', 'point', 'hollow', 'narrows', 'island', 'falls', 'cove'];
/** Challenges this page already asked the server to tidy up after the deadline. */
const lobbyClaims = new Set<string>();

function randomCode(): string {
  return `${WORDS_A[Math.floor(Math.random() * WORDS_A.length)]}-${WORDS_B[Math.floor(Math.random() * WORDS_B.length)]}-${Math.floor(Math.random() * 90 + 10)}`;
}

import Phaser from 'phaser';
import { Game, GameState, LogEntry, Action, newGame, STOMACH_MAX } from '../sim/game';
import { KIT, KIT_SIZE, ISSUED, RESOURCES, KitCategory } from '../sim/data';
import { dayOf, hourOf, phaseOf, iceState } from '../sim/climate';
import { WorldScene } from '../game/WorldScene';
import { loadSave, writeSave, clearSave, myChallenges, rememberChallenge } from './save';
import { getBackend } from '../net';
import { ChallengeInfo, PlayerRow, MAX_PLAYERS } from '../net/backend';
import { ChallengeSession, boardHtml, fmtLeft, fmtWhen, shareLink } from './online';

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
const WEATHER_ICON: Record<string, string> = { clear: '☀', overcast: '☁', rain: '🌧', wind: '💨', snow: '❄', blizzard: '🌨' };

type Panel = null | 'actions' | 'build' | 'pack' | 'journal' | 'radio' | 'help' | 'board';

export class Ui {
  root: HTMLElement;
  game: Game | null = null;
  phaser: Phaser.Game | null = null;
  scene: WorldScene | null = null;
  panel: Panel = null;
  private hudTimer = 0;
  private menuActions: Action[] = [];
  session: ChallengeSession | null = null;
  private limitMsg: string | null = null;
  private lobbyUnsub: (() => void) | null = null;
  private stopLobby() { this.lobbyUnsub?.(); this.lobbyUnsub = null; }

  constructor(root: HTMLElement) {
    this.root = root;
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('beforeunload', () => this.save());
  }

  // ---------- Title and kit ----------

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
          <details class="join">
            <summary>Play a friend's challenge code</summary>
            <p>Everyone who uses the same code gets the same forest and the same weather. Pick different drop points.</p>
            <label>Challenge code <input id="code" maxlength="24" placeholder="e.g. lynx-lake"></label>
            <label>Drop point <select id="slot">${Array.from({ length: 12 }, (_, i) => `<option value="${i}">${i + 1}</option>`).join('')}</select></label>
            <button id="join">Start this challenge</button>
          </details>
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
    $('#continue', t)?.addEventListener('click', () => this.start(save!));
    $('#create', t)?.addEventListener('click', () => this.showCreate());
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
    const t = el(`
      <div class="screen kit">
        <div class="kit-card">
          <h2>Pack your 10 items</h2>
          <p>You always get: ${ISSUED.join(', ')}. Choose ${KIT_SIZE} more. Choose carefully: this is all you will have.</p>
          <div class="kit-grid">
            ${cats.map((c) => `<div class="kit-cat"><h3>${c}</h3>${KIT.filter((k) => k.category === c).map((k) => `
              <label class="kit-item" title="${esc(k.desc)}"><input type="checkbox" value="${k.id}"><span class="nm">${esc(k.name)}</span><span class="ds">${esc(k.desc)}</span></label>`).join('')}</div>`).join('')}
          </div>
          <div class="kit-foot">
            <span id="kit-count">0 / ${KIT_SIZE}</span>
            <span class="small">${online ? `<b>${esc(online.info.name)}</b>` : `Challenge code <b>${esc(code)}</b>`}, drop point ${slot + 1}</span>
            <button class="big" id="go" disabled>Fly in</button>
          </div>
        </div>
      </div>`);
    this.root.appendChild(t);
    const boxes = [...t.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
    const sync = () => {
      $('#kit-count', t).textContent = `${chosen.size} / ${KIT_SIZE}`;
      ($('#go', t) as HTMLButtonElement).disabled = chosen.size !== KIT_SIZE;
      for (const b of boxes) b.disabled = !b.checked && chosen.size >= KIT_SIZE;
    };
    for (const b of boxes) b.addEventListener('change', () => { if (b.checked) chosen.add(b.value); else chosen.delete(b.value); sync(); });
    $('#go', t).addEventListener('click', () => {
      if (online) {
        const st = newGame(online.info.seedText, slot, [...chosen], online.me.name);
        st.challenge = online.info.code;
        this.start(st, online);
      } else {
        clearSave();
        this.start(newGame(code, slot, [...chosen]));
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
          <label>Length <select id="cdays"><option value="7" selected>1 week</option><option value="3">3 days</option><option value="14">2 weeks</option></select></label>
          <label>Pace limit <select id="cpace">
            <option value="6" selected>6 game days per real day</option><option value="4">4 game days per real day</option>
            <option value="10">10 game days per real day</option><option value="0">No limit</option></select></label>
          <p class="small">The pace limit stops anyone racing ahead on day one. Up to ${MAX_PLAYERS} players can join.</p>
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
        const info = await b.createChallenge(name, Math.max(start, Date.now() - 60000), Number(($('#cdays', t) as HTMLSelectElement).value), Number(($('#cpace', t) as HTMLSelectElement).value));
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
    const events = await b.events(code, 12).catch(() => []);
    const me = players.find((p) => p.userId === uid) ?? null;
    if (me) rememberChallenge(code, ci.name);
    const now = Date.now();
    const started = now >= ci.startsAt, over = now >= ci.endsAt;
    const link = shareLink(code);
    this.root.innerHTML = '';
    const t = el(`
      <div class="screen title">
        <div class="title-card wide">
          <h1 class="small-title">HOLD OUT</h1>
          ${boardHtml(ci, players, events, uid)}
          <p class="small">${started ? 'Started' : 'Starts'} ${fmtWhen(ci.startsAt)} · ends ${fmtWhen(ci.endsAt)}</p>
          <div class="invite"><span class="small">Invite friends:</span> <input readonly id="link" value="${esc(link)}"> <button id="copy">Copy link</button></div>
          ${over ? '<p>This challenge is over. Final standings are above.</p>'
            : me ? (started ? `<button class="big" id="play">${me.status === 'in' ? (loadSave(code) ? 'Continue your run' : 'Fly in') : 'See your result'}</button>`
                            : `<p>You're in as <b>${esc(me.name)}</b> at drop point ${me.slot + 1}. Come back when it starts in ${fmtLeft(ci.startsAt - now)}.</p>`)
            : players.length >= MAX_PLAYERS ? '<p>This challenge is full.</p>'
            : `<div class="join-row"><input id="pname" maxlength="20" placeholder="Your name"><button class="big" id="join">Join the challenge</button></div>`}
          <p class="err" id="lerr"></p>
          <button id="home">Title screen</button>
        </div>
      </div>`);
    this.root.appendChild(t);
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
      let save = loadSave(code);
      if (!save) save = await b.mySave(code).catch(() => null);
      if (save) this.start(save, { info: ci, me: m });
      else this.showKit(ci.seedText, m.slot, { info: ci, me: m });
    });
    // Keep the lobby fresh.
    this.lobbyUnsub = b.subscribe(code, () => { if (this.root.contains(t) && !this.root.querySelector('input:focus')) this.showLobby(code); });
  }

  // ---------- In game ----------

  start(state: GameState, online?: { info: ChallengeInfo; me: PlayerRow }) {
    this.stopLobby();
    this.root.innerHTML = '';
    this.session?.close();
    this.session = null;
    this.game = new Game(state);
    if (online) {
      this.session = new ChallengeSession(getBackend()!, online.info, online.me, this.game);
      this.session.onChange = () => { if (this.panel === 'board') this.openPanel('board'); };
    }
    const hud = el(`
      <div class="hud">
        <div id="game-host"></div>
        <div class="top-left">
          <div class="when"><b id="day"></b> <span id="time"></span></div>
          <div class="wx"><span id="wx"></span> <span id="temp"></span></div>
          <div class="phase" id="phase"></div>
        </div>
        <div class="vitals" id="vitals"></div>
        <div class="log" id="log"></div>
        <div class="prompt" id="prompt"></div>
        <div class="limit hidden" id="limit"></div>
        <div class="keys">E act · B build · I pack · J journal · Z sleep · R radio · H help${online ? ' · L leaderboard' : ''}</div>
        <div class="progress hidden" id="progress"><div class="pl" id="pl"></div><div class="bar"><div id="pbar"></div></div></div>
        <div class="panel hidden" id="panel"></div>
      </div>`);
    this.root.appendChild(hud);
    for (const e of state.log.slice(-6)) this.addLog(e);
    this.phaser?.destroy(true);
    this.scene = null;
    this.phaser = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game-host',
      pixelArt: true,
      roundPixels: true,
      backgroundColor: '#1b2430',
      scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
      scene: [],
    });
    this.phaser.scene.add('World', WorldScene, true, { game: this.game, ui: this });
    window.clearInterval(this.hudTimer);
    this.hudTimer = window.setInterval(() => this.refresh(), 250);
    this.refresh();
    if (state.minute === 8 * 60 && state.log.length <= 2) this.openPanel('help');
    if (state.exit) this.showEnd();
  }

  save() {
    if (this.game) writeSave(this.game.s);
  }

  paused(): boolean {
    return this.panel !== null && this.panel !== 'actions';
  }

  addLog(e: LogEntry) {
    const log = document.getElementById('log');
    if (!log) return;
    const row = el(`<div class="entry ${e.tone ?? ''}"><span class="t">D${dayOf(e.minute)} ${clock(e.minute)}</span> ${esc(e.text)}</div>`);
    log.appendChild(row);
    while (log.children.length > 7) log.firstElementChild!.remove();
  }

  refresh() {
    const g = this.game;
    if (!g || !document.getElementById('vitals')) return;
    const s = g.s, v = s.survivor;
    const c = g.climate;
    if (this.session) {
      this.limitMsg = this.session.applyLimits();
      const lim = $('#limit');
      lim.textContent = this.limitMsg ?? '';
      lim.classList.toggle('hidden', !this.limitMsg || !!s.exit);
      if (!s.exit) void this.session.report();
    }
    $('#day').textContent = `Day ${g.day}`;
    $('#time').textContent = clock(s.minute);
    $('#wx').textContent = `${WEATHER_ICON[c.weather]} ${c.weather}`;
    const feels = g.feelsLike();
    $('#temp').textContent = `${Math.round(g.air)} °F · feels ${Math.round(feels.temp)} °F`;
    $('#temp').title = feels.parts.join(', ');
    const ice = iceState(g.day);
    $('#phase').textContent = `${phaseOf(g.day)}${ice === 'thin' ? ' · thin ice!' : ice === 'solid' ? ' · lake frozen' : ''}`;
    const lost = v.startWeight - v.weight;
    const bars: [string, number, string, boolean][] = [
      ['Body heat', (v.core - 86) / (98.6 - 86), `${v.core.toFixed(1)} °F`, v.core < 95],
      ['Energy', v.stomach / STOMACH_MAX, `${Math.round(v.stomach).toLocaleString()} cal`, v.stomach <= 0],
      ['Weight', 1 - lost / (v.startWeight * 0.25), `${v.weight.toFixed(1)} lb (−${lost.toFixed(1)})`, lost / v.startWeight > 0.18],
      ['Water', v.hydration / 100, `${Math.round(v.hydration)}%`, v.hydration < 20],
      ['Morale', v.morale / 100, `${Math.round(v.morale)}%`, v.morale < 20],
      ['Rest', 1 - v.fatigue / 100, `${Math.round(100 - v.fatigue)}%`, v.fatigue > 85],
    ];
    const status: string[] = [];
    if (v.wetness > 30) status.push('Wet');
    if (v.illnessMin > 0) status.push('Sick');
    if (v.cut >= 0) status.push(v.cut > 1440 ? 'Infected cut' : 'Cut');
    if (v.sprainMin > 0) status.push('Sprained ankle');
    if (v.core < 95) status.push('Hypothermic');
    $('#vitals').innerHTML = bars.map(([n, f, txt, bad]) => `
      <div class="vital ${bad ? 'bad' : ''}"><div class="vn">${n}<span>${txt}</span></div><div class="vb"><div style="width:${Math.max(0, Math.min(1, f)) * 100}%"></div></div></div>`).join('')
      + (status.length ? `<div class="status">${status.join(' · ')}</div>` : '');
    // Prompt.
    if (!this.scene?.isBusy() && !s.exit) {
      const acts = g.actionsHere().filter((a) => a.id !== 'sleep');
      const first = acts.find((a) => !a.disabled);
      $('#prompt').innerHTML = first ? `<b>E</b> ${esc(first.label)}${acts.length > 1 ? ` <span class="more">+${acts.length - 1} more</span>` : ''}` : '';
    }
    if (this.panel === 'pack') this.renderPack();
  }

  showProgress(label: string, minutes: number, realMs: number) {
    this.closePanel();
    const p = $('#progress');
    p.classList.remove('hidden');
    $('#pl').textContent = `${label} · ${fmtMinutes(minutes)}`;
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
    if (k === 'escape') return this.closePanel();
    if (this.game.s.exit || this.scene?.isBusy()) return;
    if (this.panel === 'actions' || this.panel === 'build') {
      const n = Number(k);
      if (n >= 1 && n <= 9) { const a = this.menuActions[n - 1]; if (a && !a.disabled) this.run(a); return; }
    }
    const map: Record<string, Panel> = { e: 'actions', b: 'build', i: 'pack', tab: 'pack', j: 'journal', r: 'radio', h: 'help', ...(this.session ? { l: 'board' as Panel } : {}) };
    if (k === 'z') { this.run(this.game.sleepAction()); return; }
    if (map[k] !== undefined) {
      e.preventDefault();
      if (this.panel === map[k]) this.closePanel(); else this.openPanel(map[k]);
    }
  }

  private run(a: Action) {
    this.closePanel();
    this.scene?.runAction(a);
  }

  closePanel() {
    this.panel = null;
    $('#panel')?.classList.add('hidden');
  }

  openPanel(p: Panel) {
    const g = this.game!;
    this.panel = p;
    const panel = $('#panel');
    panel.classList.remove('hidden');
    panel.className = `panel panel-${p}`;
    if (p === 'actions' || p === 'build') {
      const list = p === 'actions' ? g.actionsHere() : [...g.buildOptions(), ...g.craftOptions()];
      this.menuActions = list;
      const title = p === 'actions' ? 'What do you do?' : 'Build and craft here';
      const extra = p === 'build' ? `<p class="small">You have: ${this.materials()}</p>` : '';
      panel.innerHTML = `<h3>${title}</h3>${extra}<div class="menu">${list.map((a, i) => `
        <button class="mi" data-i="${i}" ${a.disabled ? 'disabled' : ''}>
          <span class="k">${i < 9 ? i + 1 : ''}</span><span class="l">${esc(a.label)}</span>
          <span class="m">${a.disabled ? esc(a.disabled) : fmtMinutes(a.minutes)}</span>
        </button>`).join('')}</div>${p === 'build' ? this.recipeHelp() : ''}<p class="small">Esc to close</p>`;
      panel.querySelectorAll<HTMLButtonElement>('.mi').forEach((b) => b.addEventListener('click', () => this.run(list[Number(b.dataset.i)])));
    } else if (p === 'pack') {
      this.renderPack();
    } else if (p === 'board' && this.session) {
      const ss = this.session;
      const players = ss.players.map((x) => (x.userId === ss.me.userId ? ss.myRow() : x));
      panel.innerHTML = `<h3>Leaderboard</h3>${boardHtml(ss.info, players, ss.events, ss.me.userId)}
        <p class="small">Invite link: <code>${esc(shareLink(ss.info.code))}</code> · Esc to close</p>`;
    } else if (p === 'journal') {
      const s = g.s;
      const days = [...s.journal].reverse();
      panel.innerHTML = `<h3>Journal</h3>
        <p>Day ${g.day}. Survived ${(g.survivedMinutes() / 1440).toFixed(1)} days so far. Caught ${s.stats.fishCaught} fish${s.stats.biggestFishLb ? ` (biggest: ${s.stats.biggestFishLb} lb ${s.stats.biggestFishName})` : ''}, felled ${s.stats.treesFelled} trees, ate ${s.stats.kcalEaten.toLocaleString()} calories.</p>
        <div class="journal">${days.length ? days.map((d) => `<p><b>Day ${d.day}.</b> ${esc(d.text)}</p>`).join('') : '<p>Nothing written yet. Entries appear at the end of each day.</p>'}</div>
        <p class="small">Challenge code <b>${esc(s.seedText)}</b> · drop point ${s.slot + 1}</p>`;
    } else if (p === 'radio') {
      panel.innerHTML = `<h3>Satellite radio</h3><p>Pressing the button ends your run. A boat comes to take you home, and your result is the time you lasted.</p>
        <button class="danger" id="tap">Tap out and go home</button> <button id="stay">Stay out here</button>`;
      $('#tap', panel).addEventListener('click', () => { g.tapOut(); this.closePanel(); });
      $('#stay', panel).addEventListener('click', () => this.closePanel());
    } else if (p === 'help') {
      panel.innerHTML = `<h3>How to hold out</h3>
        <ul>
          <li><b>WASD</b> to walk. Time passes as you move, and actions take game time.</li>
          <li><b>E</b> to act on what's around you: chop trees, gather deadfall, fish, pick berries, tend the fire.</li>
          <li><b>B</b> to build a fire, shelter, rack, cache, snares, or to craft gear.</li>
          <li><b>I</b> for your pack: eat, drink and treat injuries. <b>Z</b> to sleep. <b>J</b> for your journal.</li>
          <li><b>R</b> to radio out. A medic pulls you if your body heat, weight or water fall too far, and a rescue team comes if something nearly kills you.</li>
        </ul>
        <p>First day: gather deadfall and birch bark, light a campfire by the water, then start a shelter before dark. Every day is colder than the last. Around day 22 the lake starts to freeze.</p>
        <button id="ok">Let's go</button>`;
      $('#ok', panel).addEventListener('click', () => this.closePanel());
    }
  }

  private materials(): string {
    const g = this.game!;
    const mats = ['log', 'stick', 'bark', 'bough', 'moss', 'stone', 'cordage'];
    return mats.map((m) => `${RESOURCES[m].name} ${g.count(m)}`).join(' · ');
  }
  private recipeHelp(): string {
    return `<details class="recipes"><summary>Recipes</summary>${RECIPE_HELP}</details>`;
  }

  renderPack() {
    const g = this.game!;
    const panel = $('#panel');
    const inv = g.s.inv;
    const foods = Object.entries(RESOURCES).filter(([k, d]) => d.food && (inv[k] ?? 0) > 0);
    const mats = Object.entries(RESOURCES).filter(([k, d]) => !d.food && (inv[k] ?? 0) > 0 && k !== 'water' && k !== 'firstaid');
    const v = g.s.survivor;
    panel.innerHTML = `<h3>Your pack</h3>
      <div class="pack-cols">
        <div><h4>Food</h4>${foods.length ? foods.map(([k, d]) => `<div class="row"><span>${d.name}</span><span>${Math.floor(inv[k]).toLocaleString()} cal</span><button data-eat="${k}">Eat</button></div>`).join('') : '<p class="small">No food.</p>'}
          <h4>Water and care</h4>
          <div class="row"><span>Clean water</span><span>${g.count('water')} L</span><button id="drink" ${g.count('water') < 1 ? 'disabled' : ''}>Drink</button></div>
          <div class="row"><span>First-aid kit</span><span>${g.count('firstaid')} uses</span><button id="treat" ${g.count('firstaid') < 1 || (v.cut < 0 && v.illnessMin <= 0) ? 'disabled' : ''}>Treat</button></div>
        </div>
        <div><h4>Materials</h4>${mats.length ? mats.map(([k, d]) => `<div class="row"><span>${d.name}</span><span>${g.count(k)}</span></div>`).join('') : '<p class="small">Nothing yet.</p>'}
          <h4>Kit</h4><p class="small">${g.s.kit.map((k) => KIT.find((x) => x.id === k)?.name).join(', ')}</p>
        </div>
      </div><p class="small">Time is paused while your pack is open. Esc to close.</p>`;
    panel.querySelectorAll<HTMLButtonElement>('[data-eat]').forEach((b) => b.addEventListener('click', () => { g.eat(b.dataset.eat!); this.save(); this.renderPack(); }));
    $('#drink', panel)?.addEventListener('click', () => { g.drink(); this.save(); this.renderPack(); });
    $('#treat', panel)?.addEventListener('click', () => { g.treat(); this.save(); this.renderPack(); });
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
            <li>Trees felled: ${s.stats.treesFelled} · game caught: ${s.stats.gameCaught}</li>
          </ul>
          ${ss ? `<div id="end-board">${boardHtml(ss.info, ss.players.map((x) => (x.userId === ss.me.userId ? ss.myRow() : x)), ss.events.slice(0, 8), ss.me.userId)}</div>`
            : `<p class="small">Challenge code <b>${esc(s.seedText)}</b>, drop point ${s.slot + 1}. Share it so friends can try the same forest.</p>`}
          <button class="big" id="again">${ss ? 'Back to the challenge' : 'Back to the title screen'}</button>
        </div>
      </div>`);
    this.root.appendChild(end);
    if (ss) ss.onChange = () => { const b = document.getElementById('end-board'); if (b) b.innerHTML = boardHtml(ss.info, ss.players.map((x) => (x.userId === ss.me.userId ? ss.myRow() : x)), ss.events.slice(0, 8), ss.me.userId); };
    $('#again', end).addEventListener('click', () => {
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
  <li>A-frame: 12 logs, 25 boughs, 15 moss (8 h of work)</li>
  <li>Log cabin: 40 logs, 30 moss, 12 stones + axe or saw (40 h of work)</li>
  <li>Smoking rack: 10 sticks, 2 cordage. Cache: 8 logs, 3 cordage</li>
</ul>`;

const WORDS_A = ['lynx', 'loon', 'pike', 'birch', 'spruce', 'otter', 'raven', 'moose', 'wolf', 'cedar', 'frost', 'ember'];
const WORDS_B = ['lake', 'ridge', 'bay', 'creek', 'point', 'hollow', 'narrows', 'island', 'falls', 'cove'];
function randomCode(): string {
  return `${WORDS_A[Math.floor(Math.random() * WORDS_A.length)]}-${WORDS_B[Math.floor(Math.random() * WORDS_B.length)]}-${Math.floor(Math.random() * 90 + 10)}`;
}

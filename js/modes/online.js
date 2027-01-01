/* modes/online.js - host a table for friends, or join one with a code.
 * The lobby and the menu form live here; the connection is js/net.js and the
 * table itself is modes/traditional.js. */
window.MJ = window.MJ || {};
MJ.modes = MJ.modes || {};
(function () {
  const { h, say, dialog } = MJ.ui, U = MJ.ui, N = MJ.net;
  const online = /^https?:$/.test(location.protocol);
  const IS = { host: 'Host', on: 'Connected', lost: 'Connection lost', bot: 'Computer is playing', open: 'Open seat' };

  async function copy(text, what) {
    try { await navigator.clipboard.writeText(text); say(what + ' copied.', true); return true; } catch (e) { return false; }
  }
  /** A button that says so when it has copied something. */
  function copyButton(label, text, what) {
    const b = h('button', { type: 'button', onclick: async () => { const ok = await copy(text(), what); b.textContent = ok ? 'Copied' : 'Copy it by hand'; setTimeout(() => { b.textContent = label; }, 2500); } }, label); return b;
  }

  /** Shared by the host and guests: keeps one lobby window up to date. */
  class Table {
    constructor() { this.stage = MJ.app.stage; this.game = null; MJ.app.setHandHeight(0); MJ.app.display(); U.tools([{ label: 'Players', desc: 'Players and table code', on: () => this.lobby() }]); this.win = null; }
    lobby() { if (this.win) return; const box = h('div'); this.box = box; this.fill(); this.win = dialog({ title: 'Your table', id: 'lobby', body: box, onclose: () => { this.win = null; } }); }
    /** Redraw the window without losing the person's place in it. */
    fill() {
      const a = document.activeElement, key = this.box.contains(a) ? a.dataset.k : null; this.box.replaceChildren(...this.content().filter(Boolean));
      if (key) { const t = this.box.querySelector(`[data-k="${key}"]`) || this.box.querySelector('button'); if (t) t.focus(); }
    }
    update() { if (this.dead) return; if (this.win) this.fill(); if (!this.game) this.bar(); }
    list(roster, me, extra) {
      return [h('h3', {}, 'Players'), h('ul.people', {}, roster.map(r => h('li', {}, h('b', {}, r.name ? r.name + (r.seat === me ? ' (you)' : '') : 'Empty seat'), h('span', {}, r.is === 'open' && r.name ? 'Computer is playing' : IS[r.is]), extra ? extra(r) : null)))];
    }
    stop() { this.dead = true; if (this.game) this.game.stop(); if (this.win) this.win.close(); window.removeEventListener('beforeunload', this.warn); }
    refresh() { if (this.game) this.game.refresh(); } relayout() { if (this.game) this.game.relayout(); }
    tap(x) { if (this.game) this.game.tap(x); } label(x) { return this.game ? this.game.label(x) : ''; } key(k) { return this.game ? this.game.key(k) : false; }
  }

  class HostTable extends Table {
    constructor(cfg) {
      super(); this.cfg = cfg; this.t = cfg.table;
      const k = this.host = new N.Host({ name: N.cleanName(cfg.name) || 'Host', seats: +this.t.players, level: this.t.level });
      k.onchange = () => { if (k.state === 'open' && !this.told) { this.told = true; say(`Your table is open. The code is ${k.code.split('').join(' ')}.`, true); } this.update(); };
      k.onnotice = t => { say(t); if (this.game) this.game.log.push(t); this.toast(t); };
      this.warn = e => { if (k.seats.some(s => s.conn)) { e.preventDefault(); e.returnValue = ''; } }; window.addEventListener('beforeunload', this.warn);
      this.bar(); this.lobby();
    }
    toast(t) { U.toast(t); }
    get joined() { return this.host.seats.filter(s => s.i && s.token).length; }
    bar() {
      const k = this.host;
      if (k.state === 'opening') return U.actions('Opening your table');
      if (k.state === 'failed') return U.actions(k.error, [{ label: 'Try again', main: true, on: () => MJ.app.start('online', this.cfg) }, { label: 'Menu', on: () => MJ.app.menu() }]);
      U.actions(`Table ${N.showCode(k.code)}. ${this.joined} joined.`, [{ label: 'Start game', main: true, on: () => this.begin() }, { label: 'Show code', on: () => this.lobby() }]);
    }
    link() { return `${location.origin}${location.pathname}?join=${this.host.code}`; }
    content() {
      const k = this.host, R = MJ.rules[this.t.rules], nobody = !this.joined;
      if (k.state === 'opening') return [h('p.big', {}, 'Opening your table'), h('p', {}, 'This usually takes a few seconds.')];
      if (k.state === 'failed') return [h('p.big', {}, 'The table could not be opened'), h('p', {}, k.error), h('div.btns', {}, h('button', { type: 'button', 'data-k': 'retry', onclick: () => MJ.app.start('online', this.cfg) }, 'Try again'))];
      const act = r => {
        if (!this.game || !k.seats[r.seat].token || !r.seat) return null; const s = k.seats[r.seat];
        return s.bot ? (s.online ? h('button', { type: 'button', 'data-k': 'b' + r.seat, onclick: () => k.setBot(r.seat, false) }, `Let ${s.name} play`) : null) : h('button', { type: 'button', 'data-k': 'b' + r.seat, onclick: () => k.setBot(r.seat, true) }, `Let the computer play for ${s.name}`);
      };
      return [
        h('p', {}, 'Table code'), h('p.code', { 'aria-label': k.code.split('').join(' ') }, N.showCode(k.code)),
        h('div.btns', {}, copyButton('Copy code', () => N.showCode(k.code), 'Code'), online ? copyButton('Copy join link', () => this.link(), 'Link') : null,
          online && navigator.share ? h('button', { type: 'button', 'data-k': 'share', onclick: () => navigator.share({ title: 'Mahjong', text: `Join my mahjong table. Code ${N.showCode(k.code)}`, url: this.link() }).catch(() => {}) }, 'Share') : null),
        h('p.note', {}, online ? 'Friends can open the link, or open this page, choose Online, and enter the code.' : 'Friends need to open the game from its web page, choose Online, and enter the code.'),
        ...this.list(k.roster(), 0, act), h('p.note', {}, `${R.name}. Computer players fill empty seats, and friends can still join after you start. Keep this page open: the game runs here.`),
        this.game ? null : h('div.btns', {}, h('button.main', { type: 'button', 'data-k': 'go', onclick: () => this.begin() }, nobody ? 'Start with computer players' : 'Start game')),
      ];
    }
    begin() {
      if (this.game) this.game.stop(); MJ.app.starting = true; setTimeout(() => { MJ.app.starting = false; }, 200); if (this.win) this.win.close(); if (document.activeElement) document.activeElement.blur(); U.clearOverlay(); MJ.app.boardPts();
      this.game = new MJ.Traditional(this.t, { host: this.host, players: () => this.lobby() });
    }
    again() { this.begin(); }
    stop() { super.stop(); this.host.close(); }
  }

  class JoinedTable extends Table {
    constructor(cfg) {
      super(); this.cfg = cfg; this.code = N.cleanCode(cfg.code);
      const seat = U.store.get('seat', {}), g = this.guest = new N.Guest({ code: this.code, name: N.cleanName(cfg.name), token: seat.code === this.code ? seat.token : null });
      g.onchange = () => {
        if (this.dead) return; const was = this.was; this.was = g.state;
        if (g.state === 'in' && was !== 'in') { U.store.set('seat', { code: this.code, token: g.token }); say(was === 'lost' ? 'You are connected again.' : `You joined table ${N.showCode(this.code)}.`, true); if (was === 'lost') U.toast('You are connected again.'); }
        if (g.state === 'lost' && was !== 'lost') { say('Connection lost. Trying to reconnect.', true); if (this.game) this.game.settle(); U.actions('Connection lost. Trying to reconnect.'); }
        if (g.state === 'ended') { if (was === 'in' || was === 'lost') U.store.set('seat', {}); if (this.game) { this.game.settle(); } say(g.error, true); this.bar(); if (this.win) this.fill(); return; }
        this.update();
      };
      g.onmessage = m => { MJ.app.boardPts(); if (this.win) this.win.close(); this.game = new MJ.GuestTable(g, () => this.lobby()); g.onmessage(m); };
      this.bar();
    }
    bar() {
      const g = this.guest;
      if (g.state === 'joining') return U.actions(`Joining table ${N.showCode(this.code)}`, [{ label: 'Cancel', on: () => this.leave() }]);
      if (g.state === 'ended') return U.actions(g.error, [{ label: 'Try again', main: true, on: () => MJ.app.start('online', this.cfg) }, { label: 'Menu', on: () => MJ.app.menu() }]);
      if (g.state === 'lost') return U.actions('Connection lost. Trying to reconnect.');
      const others = g.roster.filter(r => r.is === 'on' || r.is === 'host').length - 1;
      U.actions(`You're in. ${others} other ${others === 1 ? 'person' : 'people'} here. Waiting for the host to start.`, [{ label: 'Players', on: () => this.lobby() }]);
    }
    leave() { MJ.app.mode = null; U.store.set('seat', {}); this.stop(); U.clearOverlay(); MJ.ui.$('seats').replaceChildren(); U.tools([]); MJ.app.setHandHeight(0); MJ.app.boardPts(); MJ.app.layout(); MJ.app.display(); MJ.app.idle(); say('You left the table.'); }
    content() { const g = this.guest; return [h('p', {}, 'Table code'), h('p.code', { 'aria-label': this.code.split('').join(' ') }, N.showCode(this.code)), g.state === 'ended' ? h('p', {}, g.error) : null, ...this.list(g.roster, g.seat), h('div.btns', {}, h('button', { type: 'button', 'data-k': 'leave', onclick: () => this.leave() }, 'Leave table'))]; }
    again() {}
    stop() { super.stop(); this.guest.leave(); }
  }

  MJ.modes.online = {
    name: 'Online', blurb: 'Host a traditional table, or join a friend\'s with a code.',
    defaults: { role: 'host', name: '', code: '' },
    startLabel: cfg => (cfg.role === 'join' ? 'Join table' : 'Open table'),
    /** Returns {id, text} for the first thing that needs fixing. */
    check: cfg => (!N.cleanName(cfg.name) ? { id: 'name', text: 'Enter your name so others know who you are.' } : cfg.role === 'join' && !N.cleanCode(cfg.code) ? { id: 'code', text: 'Enter the six-character code from the host, like 7KQ-4MD.' } : null),
    form(cfg, changed) {
      const t = cfg.table = { ...JSON.parse(JSON.stringify(MJ.modes.traditional.defaults)), ...(cfg.table || {}) }; if (!MJ.rules[t.rules]) t.rules = 'hongkong';
      const dyn = h('div'), draw = () => dyn.replaceChildren(
        h('fieldset', {}, h('legend', {}, 'Your details'),
          U.field({ type: 'text', id: 'name', label: 'Your name', max: 16, auto: 'nickname', help: 'Everyone at the table sees this.' }, cfg.name, v => { cfg.name = v; changed(); }),
          cfg.role === 'join' ? U.field({ type: 'text', id: 'code', label: 'Table code', max: 200, caps: 'characters', help: 'Six letters and numbers from the host. The dash is optional.' }, cfg.code, v => { cfg.code = v; changed(); }) : null),
        cfg.role === 'host' ? MJ.modes.traditional.form(t, changed, true) : '');
      const box = h('div', {}, U.radios('What would you like to do?', 'role', [['host', 'Host a table', 'Choose the rules and get a code to share.'], ['join', 'Join a table', 'Enter a code from the host.']], cfg.role, v => { cfg.role = v; draw(); changed(); }, 'cards modes'), dyn);
      draw(); return box;
    },
    start: cfg => (cfg.role === 'join' ? new JoinedTable(cfg) : new HostTable(cfg)),
  };
})();

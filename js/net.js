/* net.js - online tables with no game server. One player hosts in their own
 * browser; friends join with a code. No drawing in here.
 *
 * The host's browser runs the only copy of the engine. Each guest is sent just
 * what their seat may see, and sends back decisions, which are checked here
 * before the engine gets them. PeerJS introduces the browsers to each other,
 * then they talk directly (WebRTC). See docs/ONLINE.md.
 */
window.MJ = window.MJ || {};
(function () {
  const VERSION = 1, ROOM = 'cfo-mahjong-v1-';
  const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0 O 1 I L, which are easy to mix up
  const PING = 4000, SILENT = 16000;
  const cfg = { grace: 20000, peer: {} }; // tests and self-hosters can change cfg.peer

  const randoms = n => crypto.getRandomValues(new Uint32Array(n));
  const makeCode = () => [...randoms(6)].map(x => LETTERS[x % LETTERS.length]).join('');
  const makeToken = () => [...randoms(4)].map(x => x.toString(36)).join('');
  /** Accepts "7kq-4md", "7KQ 4MD" or a whole join link. Returns '' if it can't be a code. */
  const cleanCode = s => {
    const m = /[?&]join=([^&#]+)/.exec(String(s || '')), c = (m ? m[1] : String(s || '')).toUpperCase().replace(/[^A-Z0-9]/g, '');
    return c.length === 6 && [...c].every(x => LETTERS.includes(x)) ? c : '';
  };
  const showCode = c => c.slice(0, 3) + '-' + c.slice(3);
  const cleanName = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);

  /** Keep only what this seat may know about an event. */
  function trim(type, data, seat, engine) {
    const d = { ...data };
    if (type === 'draw' && d.seat !== seat) delete d.id;
    if (type === 'pass') d.received = { [seat]: d.received[seat] };
    if (type === 'handEnd') d.result = { ...d.result, view: engine.viewFor(seat, true) };
    return d;
  }
  /** Is this answer one the engine will accept? Guests are never trusted. Returns a clean copy or null. */
  function legal(what, o, view, a) {
    if (!a || typeof a !== 'object') return null;
    const at = (list, i) => Number.isInteger(i) && i >= 0 && i < list.length;
    if (what === 'charleston') {
      const hand = view.players[view.me].hand, ids = a.ids;
      return Array.isArray(ids) && ids.length === 3 && new Set(ids).size === 3 && ids.every(i => hand.includes(i) && MJ.kindOf[i] !== MJ.JOKER) ? { ids: ids.slice() } : null;
    }
    if (a.type === 'win') return o.win ? { type: 'win' } : null;
    if (what === 'claim') {
      if (a.type === 'pass') return { type: 'pass' };
      return at(o.melds, a.index) ? { type: o.melds[a.index].type, index: a.index } : null;
    }
    if (a.type === 'kong') return at(o.kongs, a.index) ? { type: 'kong', index: a.index } : null;
    if (a.type === 'swap') return at(o.swaps, a.index) ? { type: 'swap', index: a.index } : null;
    if (a.type === 'discard' && o.discards.includes(a.id)) return { type: 'discard', id: a.id, riichi: !!a.riichi && o.riichi.includes(a.id) };
    return null;
  }

  const WHY = {
    'browser-incompatible': 'This browser can\'t make direct connections. Try a current version of Chrome, Edge, Firefox or Safari.',
    'peer-unavailable': 'No open table has that code. Check the code, and make sure the host still has the game open.',
    network: 'Can\'t reach the connection service. Check your internet connection and try again.',
    slow: 'Couldn\'t connect to the host. Some school and work networks block direct connections. Try another network or a phone hotspot.',
    full: 'That table is full.', version: 'You and the host have different versions of the game. Reload the page on both devices.',
    closed: 'The host closed the table.',
  };
  const why = t => WHY[t] || WHY.network;

  // ---- host --------------------------------------------------------------------
  class Host {
    /** seats: how many players; level: strength of the computer players in empty seats. */
    constructor({ name, seats, level }) {
      this.code = ''; this.state = 'opening'; this.error = ''; this.level = level; this.onchange = () => {}; this.onnotice = () => {}; this.n = 0;
      this.seats = Array.from({ length: seats }, (_, i) => ({ i, name: i ? '' : name, token: null, conn: null, online: !i, bot: false, ask: null, timer: 0 }));
      this.engine = null; this.lastEnd = null; this.open(0);
      this.beat = setInterval(() => this.pulse(), PING);
    }
    open(tries) {
      const code = makeCode(), p = this.peer = new Peer(ROOM + code, cfg.peer);
      p.on('open', () => { this.code = code; this.state = 'open'; this.error = ''; this.onchange(); });
      p.on('connection', c => this.incoming(c));
      p.on('disconnected', () => { if (this.state !== 'closed' && !p.destroyed) setTimeout(() => { if (!p.destroyed && p.disconnected) p.reconnect(); }, 3000); }); // keeps the code joinable; current games are unaffected
      p.on('error', e => {
        if (e.type === 'unavailable-id' && tries < 5) { p.destroy(); return this.open(tries + 1); }
        if (this.code) return; // already open: the service may come back by itself
        this.state = 'failed'; this.error = why(e.type); p.destroy(); this.onchange();
      });
    }
    incoming(c) {
      let seat = null; const no = t => { try { c.send({ t: 'no', why: t }); } catch (e) { /* gone */ } setTimeout(() => c.close(), 500); };
      const limit = setTimeout(() => { if (!seat) c.close(); }, 15000);
      c.on('data', m => {
        if (!m || typeof m !== 'object') return;
        if (seat) { if (seat.conn === c) { seat.seen = Date.now(); this.receive(seat, m); } return; }
        if (m.t !== 'hello') return;
        clearTimeout(limit);
        if (m.v !== VERSION) return no('version');
        const back = typeof m.token === 'string' && m.token && this.seats.find(s => s.token === m.token);
        seat = back || this.seats.find(s => s.i && !s.token);
        if (!seat) return no('full');
        clearTimeout(seat.timer); if (seat.conn && seat.conn !== c) seat.conn.close();
        const taken = this.seats.filter(s => s !== seat).map(s => s.name.toLowerCase());
        let name = cleanName(m.name) || 'Player ' + (seat.i + 1); const base = name; for (let k = 2; taken.includes(name.toLowerCase()); k++) name = `${base.slice(0, 13)} ${k}`;
        Object.assign(seat, { token: seat.token || makeToken(), conn: c, online: true, bot: false, name, seen: Date.now() });
        this.send(seat, { t: 'seat', seat: seat.i, token: seat.token, code: this.code });
        this.onnotice(back ? `${name} is back.` : `${name} joined.`); this.changed();
        if (this.engine) { this.sync(seat); if (seat.ask) this.pass(seat); }
      });
      c.on('close', () => { if (seat && seat.conn === c) this.drop(seat); }); c.on('error', () => c.close());
    }
    receive(s, m) {
      if (m.t === 'bye') { s.left = true; s.conn.close(); return; }
      if (m.t !== 'answer' || !s.ask || m.id !== s.ask.id) return;
      const a = legal(s.ask.what, s.ask.o, s.ask.view, m.value);
      if (a) this.settle(s, a); else this.pass(s);
    }
    send(s, m) { if (s.conn && s.conn.open) { try { s.conn.send(JSON.parse(JSON.stringify(m))); } catch (e) { /* closing */ } } }
    pulse() {
      for (const s of this.seats) if (s.conn) { if (Date.now() - s.seen > SILENT) { const c = s.conn; this.drop(s); c.close(); } else this.send(s, { t: 'ping' }); }
    }
    drop(s) {
      s.conn = null; s.online = false;
      if (this.state === 'closed') return;
      if (!this.engine) { this.onnotice(`${s.name} left.`); Object.assign(s, { token: null, name: '', left: false }); return this.changed(); }
      if (s.left) { s.left = false; this.onnotice(`${s.name} left. The computer is playing for them.`); s.bot = true; this.changed(); return this.cover(s); }
      this.onnotice(`${s.name} lost their connection. The computer will step in soon if they don't return.`); this.changed();
      s.timer = setTimeout(() => { if (s.online || this.state === 'closed') return; s.bot = true; this.onnotice(`The computer is playing for ${s.name}.`); this.changed(); this.cover(s); }, cfg.grace);
    }
    /** Hand a seat to the computer, or give it back. */
    setBot(i, on) { const s = this.seats[i]; s.bot = on; this.onnotice(on ? `The computer is playing for ${s.name}.` : `${s.name} is playing again.`); this.changed(); if (on) this.cover(s); }
    human(s) { return s.token && !s.bot; }

    // The engine asks; a guest or the computer answers.
    agent(i) {
      const s = this.seats[i], ask = what => (view, o) => new Promise(res => { s.ask = { id: ++this.n, what, o, view, res }; if (this.human(s)) this.pass(s); else this.cover(s); });
      return { turn: ask('turn'), claim: ask('claim'), charleston: ask('charleston') };
    }
    pass(s) { const { id, what, o, view } = s.ask; this.send(s, { t: 'ask', id, what, options: o, view }); }
    async cover(s) { const k = s.ask; if (!k) return; const a = await MJ.makeAI(this.level)[k.what](k.view, k.o); if (s.ask === k) { this.send(s, { t: 'took', id: k.id }); this.settle(s, a); } }
    settle(s, a) { const k = s.ask; s.ask = null; k.res(a); }

    names(spare) { let k = 0; return this.seats.map(s => s.name || spare[k++]); }
    begin(engine, spare) { this.engine = engine; this.spare = spare; this.lastEnd = null; this.seats.forEach(s => { s.ask = null; }); this.changed(); }
    roster() { return this.seats.map(s => ({ seat: s.i, name: s.name || (this.spare ? this.names(this.spare)[s.i] : ''), is: !s.i ? 'host' : !s.token ? 'open' : s.bot ? 'bot' : s.online ? 'on' : 'lost' })); }
    changed() { if (this.engine) this.engine.names = this.names(this.spare); const r = this.roster(); this.seats.forEach(s => this.send(s, { t: 'table', roster: r, started: !!this.engine })); this.onchange(); }
    broadcast(type, data) {
      this.lastEnd = type === 'handEnd' ? data : null;
      for (const s of this.seats) if (s.conn) this.send(s, { t: 'event', type, data: trim(type, data, s.i, this.engine), view: this.engine.viewFor(s.i) });
    }
    /** Bring someone who just (re)joined up to date. */
    sync(s) { if (!this.engine.p) return; this.send(s, { t: 'event', type: 'sync', data: {}, view: this.engine.viewFor(s.i) }); if (this.lastEnd) this.send(s, { t: 'event', type: 'handEnd', data: trim('handEnd', this.lastEnd, s.i, this.engine), view: this.engine.viewFor(s.i) }); }
    close() { if (this.state === 'closed') return; this.state = 'closed'; clearInterval(this.beat); this.seats.forEach(s => { clearTimeout(s.timer); this.send(s, { t: 'no', why: 'closed' }); }); setTimeout(() => this.peer.destroy(), 400); }
  }

  // ---- guest -------------------------------------------------------------------
  class Guest {
    constructor({ code, name, token }) { Object.assign(this, { code, name, token: token || null, state: 'joining', seat: null, roster: [], started: false, tries: 0, onchange: () => {}, onmessage: () => {} }); this.connect(); this.beat = setInterval(() => this.pulse(), PING); }
    connect() {
      if (this.state === 'ended') return; if (this.peer) this.peer.destroy();
      const p = this.peer = new Peer(cfg.peer); let c = null, done = false;
      const retry = t => { if (done || p !== this.peer || this.state === 'ended') return; done = true; clearTimeout(limit); this.lost(t); };
      const limit = setTimeout(() => retry('slow'), 15000);
      p.on('open', () => {
        c = p.connect(ROOM + this.code, { reliable: true, serialization: 'json' });
        c.on('open', () => c.send({ t: 'hello', v: VERSION, name: this.name, token: this.token }));
        c.on('data', m => { if (p !== this.peer || !m || typeof m !== 'object') return; this.seen = Date.now(); if (m.t === 'seat') { clearTimeout(limit); this.conn = c; } this.receive(m); });
        c.on('close', () => retry('slow')); c.on('error', () => retry('slow'));
      });
      p.on('error', e => retry(e.type));
    }
    lost(type) {
      this.conn = null;
      if (this.seat == null) { this.error = why(type); return this.end(); } // never got in
      if (++this.tries > 30) { this.error = 'The connection to the host was lost.'; return this.end(); }
      this.state = 'lost'; this.onchange(); setTimeout(() => this.connect(), 3000);
    }
    receive(m) {
      if (m.t === 'ping') return;
      if (m.t === 'no') { this.error = why(m.why); return this.end(); }
      if (m.t === 'seat') { Object.assign(this, { seat: m.seat, token: m.token, state: 'in', tries: 0 }); this.onchange(); return; }
      if (m.t === 'table') { this.roster = m.roster; this.started = m.started; this.onchange(); return; }
      this.onmessage(m);
    }
    answer(id, value) { if (this.conn && this.conn.open) this.conn.send(JSON.parse(JSON.stringify({ t: 'answer', id, value }))); }
    pulse() { if (!this.conn) return; if (Date.now() - this.seen > SILENT) { const c = this.conn; this.conn = null; c.close(); this.lost('slow'); } else if (this.conn.open) this.conn.send({ t: 'ping' }); }
    end() { this.state = 'ended'; clearInterval(this.beat); if (this.peer) this.peer.destroy(); this.onchange(); }
    leave() { if (this.state === 'ended') return; if (this.conn && this.conn.open) this.conn.send({ t: 'bye' }); this.state = 'ended'; clearInterval(this.beat); setTimeout(() => this.peer.destroy(), 300); }
  }
  MJ.net = { cfg, Host, Guest, legal, trim, makeCode, cleanCode, showCode, cleanName, LETTERS };
})();

/* modes/traditional.js - shows the rules engine on the 3D table and lets a
 * person play one seat. It draws only from viewFor(me), so the same code can
 * later show an online game (docs/ONLINE.md). */
window.MJ = window.MJ || {};
MJ.modes = MJ.modes || {};
(function () {
  const { h, say, dialog, tileRow } = MJ.ui, U = MJ.ui, kind = id => MJ.kindOf[id];
  const NAMES = ['Mei', 'Hank', 'Rosa'], DIRS = { 1: 'right', 2: 'across', 3: 'left' };
  const icon = (id, w = 26) => MJ.faces.icon(kind(id), w);
  const cap = s => s[0].toUpperCase() + s.slice(1);

  // ---- where every tile sits ------------------------------------------------
  const STEP = MJ.TILE.W + .03, ROW = MJ.TILE.H + .04, D = MJ.TILE.D, H = MJ.TILE.H, EDGE = 8.55;
  const place = MJ.seatPlace;
  const side = (rel, n) => (n === 4 ? rel : n === 3 ? [0, 1, 3][rel] : rel * 2);

  /** Slots for discards in front of a seat, nearest the middle first. */
  function discardSlot(i, n, total) {
    if (n === 1) return [(i % 15 - 7) * STEP, -4.9 + Math.floor(i / 15) * ROW];
    if (n === 2) return [(i % 11 - 5) * STEP, 1 + Math.floor(i / 11) * ROW];
    const per = 6, main = per * 4, v0 = per * STEP / 2 + .55;
    if (i < main) return [(i % per - (per - 1) / 2) * STEP, v0 + Math.floor(i / per) * ROW];
    let k = i - main; // rows farther out have spare room at both ends
    for (let r = 3; r > 0; r--) {
      const room = Math.floor(((v0 + r * ROW - .5) - per * STEP / 2) / STEP);
      if (k < room * 2) { const c = Math.floor(k / 2); return [(k % 2 ? -1 : 1) * (per / 2 + .5 + c) * STEP, v0 + r * ROW]; }
      k -= room * 2;
    }
    return [(k % per - (per - 1) / 2) * STEP, v0 + 1.5 * ROW, D];
  }
  function tableTargets(v, me, opts = {}) {
    const t = [], n = v.n, W = v.wall, stacks = Math.ceil(W.size / 2), per = Math.ceil(stacks / 4);
    const q0 = v.dice ? (v.dice[0] + v.dice[1] + 3) % 4 : 0, showWall = opts.fullWall ? { front: 0, back: 0 } : W;
    const live = i => i >= showWall.front && i < W.size - showWall.back;
    const dora = new Map(); v.dora.forEach((id, i) => dora.set(W.size - 5 - 2 * i, id));
    for (let i = 0; i < W.size; i++) {
      if (!live(i)) continue;
      const s = i >> 1, q = (q0 + 4 - Math.floor(s / per) % 4) % 4, u = ((s % per) - (per - 1) / 2) * STEP, top = i % 2 === 0 && live(i + 1), up = dora.has(i);
      t.push({ key: up ? 't' + dora.get(i) : 'w' + i, zone: 'wall', face: up ? kind(dora.get(i)) : MJ.BLANK, ...place(q, u, D / 2 + (top || up && live(i + 1) ? D + .005 : 0), 6.95, up ? 'up' : 'down') });
    }
    if (opts.fullWall) return t;
    v.players.forEach(p => {
      const rel = (p.seat - me + n) % n, q = side(rel, n), mine = rel === 0, z = 'hand' + p.seat, near = place(q, 0, 1.2, EDGE + 1.6, 'stand');
      const shown = p.hand && !mine, open = opts.reveal && shown;
      p.discards.forEach((d, i) => { if (d.taken) return; const [u, w, y] = discardSlot(i, n); t.push({ key: 't' + d.id, zone: 'disc' + p.seat, prefer: z, face: kind(d.id), tint: opts.last === d.id ? [.86, .54, .06, .66] : null, enter: mine ? near : null, ...place(q, u, D / 2 + (y || 0), w, d.riichi ? 'upSide' : 'up') }); });
      // edge row: flowers, standing tiles, melds
      const gap = .3, count = mine ? 0 : p.count, meldW = p.melds.reduce((a, m) => a + m.tiles.length * STEP + gap, 0), fl = p.flowers.length * STEP + (p.flowers.length ? gap : 0);
      const width = fl + count * STEP + meldW, sq = Math.min(1, 18 / width), T = STEP * sq; let u = -width * sq / 2 + T / 2;
      for (const id of p.flowers) { t.push({ key: 't' + id, zone: 'set' + p.seat, prefer: z, enter: mine ? near : null, face: kind(id), ...place(q, u, D / 2, EDGE, 'up') }); u += T; }
      if (p.flowers.length) u += gap * sq;
      if (!mine) for (let i = 0; i < p.count; i++) {
        const id = p.hand ? p.hand[i] : null, x = u + (p.drawn != null && i === p.count - 1 ? .12 : 0);
        t.push({ key: p.hand ? 't' + id : `h${p.seat}:${i}`, zone: z, prefer: p.hand ? z : 'wall', face: p.hand ? kind(id) : MJ.BLANK, ...(open ? place(q, x, D / 2, EDGE - .1, 'up') : place(q, x, H / 2 + .04, EDGE, 'stand')) }); u += T;
      }
      if (!mine && p.count) u += gap * sq;
      for (const m of p.melds) {
        m.tiles.forEach((id, i) => { const hid = !m.open && m.type === 'kong' && (i === 0 || i === 3); t.push({ key: 't' + id, zone: 'set' + p.seat, prefer: z, enter: mine ? near : null, face: kind(id), ...place(q, u, D / 2, EDGE, hid ? 'down' : 'up') }); u += T; }); u += gap * sq;
      }
    });
    return t;
  }

  // ---- the mode ---------------------------------------------------------------
  class Traditional {
    /** link: nothing for one device, {host} when friends join online, {guest} at someone else's table. */
    constructor(cfg, link = {}) {
      this.cfg = cfg; this.me = 0; this.stage = MJ.app.stage; this.log = []; this.sel = null; this.hint = null; this.pending = null; this.riichiMode = false; this.pass3 = []; this.line = Promise.resolve(); this.link = link;
      this.stage.home = { az: 0, el: MJ.app.portrait ? 74 : 52 }; this.stage.view = { ...this.stage.home, zoom: 1, px: 0, py: 0 };
      if (link.guest) { this.me = link.guest.seat; this.names = []; return; } // the host's events fill in the rest
      const n = +cfg.players, people = link.host ? 1 : Math.min(n, +cfg.people || 1); this.shared = people > 1;
      this.setRules(cfg.rules);
      const opt = { ...MJ.defaultOptions(this.rules), ...(cfg.opt[cfg.rules] || {}) }, agents = [];
      for (let i = 0; i < n; i++) {
        if (i < people) agents.push(Object.fromEntries(['turn', 'claim', 'charleston'].map(w => [w, (view, o) => this.person(i, w, view, o)])));
        else agents.push(link.host ? link.host.agent(i) : link.bot ? link.bot(i) : MJ.makeAI(cfg.level));
      }
      this.names = link.host ? link.host.names(NAMES) : this.shared ? personNames(cfg, people).concat(NAMES).slice(0, n) : ['You', ...NAMES.slice(0, n - 1)];
      this.e = new MJ.Engine({ rules: this.rules, opt, n, agents, names: this.names, length: n === 1 ? 'hand' : cfg.length, deck: link.deck, emit: (t, d) => { if (link.host) link.host.broadcast(t, d); return this.event(t, d, this.e.viewFor(this.me)); } });
      this.e.dealer = link.dealer == null ? Math.floor(Math.random() * n) : link.dealer;
      if (link.host) link.host.begin(this.e, NAMES);
      this.e.playMatch().catch(x => { if (x !== MJ.CANCEL) { console.error(x); U.actions('Something went wrong with this hand. Start a new game from the menu.'); } });
    }
    setRules(id) { this.rules = MJ.rules[id]; this.tools(); MJ.app.handH = -1; MJ.app.setHandHeight(this.stage.handLayout(this.rules.handSize + 1, true).height); }
    stop() { this.dead = true; if (this.e) this.e.cancel(); this.stage.rollDice(null); this.stage.trays.forEach(t => { t.visible = false; }); this.stage.showHand([]); }
    tools() {
      const l = [{ label: 'Hint', desc: 'Hint: suggest a move', key: 'H', on: () => this.giveHint() }];
      if (this.rules.american) l.push({ label: 'Card', desc: 'Hand card', on: () => this.cardDialog() });
      else l.push({ label: 'Hands', desc: 'Hands and scoring', key: 'R', on: () => MJ.reference.open(this.rules.id) });
      l.push({ label: 'Table', desc: 'List every tile on the table', key: 'T', on: () => this.tableDialog() }, { label: 'View', desc: 'Change the view', key: 'V', on: U.viewDialog });
      if (this.link.players) l.push({ label: 'Players', desc: 'Players and table code', on: this.link.players });
      U.tools(l);
    }
    /** "You" only makes sense when one person is looking at this screen. */
    isYou(s) { return s === this.me && !this.shared; }
    who(s) { return this.isYou(s) ? 'You' : this.names[s]; }
    whose(s) { return this.isYou(s) ? 'your' : this.names[s] + '\'s'; }
    tag(s) { return this.isYou(s) && this.names[s] !== 'You' ? `${this.names[s]} (you)` : this.names[s]; }
    verb(s, you, they) { return this.isYou(s) ? `You ${you}` : `${this.names[s]} ${they}`; }
    wait(k = 1) { const t = U.pause() * k; return new Promise(r => setTimeout(r, t)); }
    note(text) { this.log.push(text); if (this.log.length > 60) this.log.shift(); say(text); }

    // ---- events from the engine ----
    async event(type, d, v) {
      if (this.dead) return;
      this.view = v; this.names = v.players.map(p => p.name); const nm = id => MJ.name(id); let k = 1;
      if (type === 'deal') {
        this.log = []; this.sel = this.hint = null; this.reveal = null; this.last = null; this.hidden = this.shared; this.got = {}; U.closeAll(); MJ.sound.shuffle();
        this.stage.showHand([]); this.seats(); this.status();
        this.trays();
        this.stage.showTable(tableTargets(v, this.me, { fullWall: true }), null, true);
        this.stage.rollDice(v.dice, v.n > 2 ? [0, 0] : [-7.9, -4.6], true);
        this.note(`New hand. ${this.verb(v.dealer, 'deal', 'deals')}. ${this.shared ? v.players.map(p => `${p.name} is ${MJ.names[p.wind]}`).join(', ') : `You are ${MJ.names[v.players[this.me].wind]}`}.`);
        U.actions('Dealing the tiles'); await this.wait(1.6);
      }
      if (type === 'discard') { this.last = d.id; MJ.sound.tile(); this.note(`${this.verb(d.seat, 'discard', 'discards')} ${nm(d.id)}${d.riichi ? ' and declares riichi' : ''}.`); }
      if (type === 'draw') { if (d.seat !== this.me) k = .55; else { MJ.sound.tile(); this.last = null; k = .3; } }
      if (type === 'flower') { MJ.sound.tile(); this.note(`${this.verb(d.seat, 'set', 'sets')} aside ${nm(d.id)}.`); k = .6; }
      if (type === 'claim') { this.last = null; MJ.sound.claim(); const m = v.players[d.seat].melds.at(-1); this.note(`${this.verb(d.seat, 'claim', 'claims')} ${nm(d.id)} for a ${d.meld}: ${m.tiles.map(nm).join(', ')}.`); k = 1.3; }
      if (type === 'kong') { MJ.sound.claim(); this.note(`${this.verb(d.seat, 'declare', 'declares')} a kong of ${MJ.names[d.k]}.`); }
      if (type === 'riichi') k = .1;
      if (type === 'swap') { MJ.sound.tile(); this.note(`${this.verb(d.seat, 'trade', 'trades')} ${nm(d.id)} for a joker from ${this.isYou(d.owner) ? 'you' : this.names[d.owner]}.`); }
      if (type === 'pass') { MJ.sound.shuffle(); if (this.shared) { this.got = d.received; this.hidden = true; this.note(`Tiles passed ${d.dir}.`); } else { this.note(`Tiles passed ${d.dir}. You received ${d.received[this.me].map(nm).join(', ')}.`); this.fresh = d.received[this.me]; } }
      if (type === 'handEnd') return this.handEnd(d.result);
      if (type === 'sync') { this.reveal = null; this.last = v.last ? v.last.id : null; this.trays(); this.stage.rollDice(v.dice, v.n > 2 ? [0, 0] : [-7.9, -4.6], false); }
      if (type === 'start') { this.fresh = null; this.got = {}; }
      this.draw();
      if (!this.pending && type !== 'deal') this.waiting();
      await this.wait(k);
    }
    trays() { const v = this.view; this.stage.trays.forEach((t, i) => { t.visible = v.players.some(p => p.seat !== this.me && side((p.seat - this.me + v.n) % v.n, v.n) === i + 1); }); }
    waiting() {
      const v = this.view, p = v.players[this.me]; let msg = v.turn === this.me || this.hidden ? '' : `${this.names[v.turn]} is thinking`;
      if (this.hidden) return U.actions(msg);
      const w = this.waitsNow(p); if (w && w.length) { U.actions([h('span', {}, `${this.shared ? this.names[this.me] + ' is' : 'You are'} ready. Waiting for:`), ...w.slice(0, 7).map(k => MJ.faces.icon(k, 24, MJ.names[k]))]); return; }
      U.actions(msg);
    }
    waitsNow(p) {
      if (this.rules.american || p.hand.length + 3 * p.melds.length !== this.rules.handSize) return null;
      const c = MJ.counts(p.hand), o = this.view.opt;
      return MJ.shanten(c, p.melds.length, this.rules, o) === 0 ? MJ.waits(c, p.melds.length, this.rules, o) : null;
    }

    // ---- drawing ----
    refresh() { if (this.view) this.draw(true); }
    relayout() { const el = MJ.app.portrait ? 74 : 52; if (this.stage.view.el === this.stage.home.el) this.stage.view.el = el; this.stage.home.el = el; if (this.view) this.draw(true); }
    draw(quiet) {
      const v = this.view, me = v.players[this.me], P = this.pending, S = this.stage; this.seats(); this.status();
      let ids = me.hand.slice(); const drawn = me.drawn != null && ids.includes(me.drawn) && (this.reveal || v.turn === this.me) ? me.drawn : null;
      if (drawn != null) ids = ids.filter(i => i !== drawn).concat(drawn);
      const allowed = P && P.what === 'turn' ? (this.riichiMode ? P.o.riichi : P.o.discards) : null;
      const tiles = ids.map(id => {
        const picked = P && P.what === 'charleston' ? this.pass3.includes(id) : this.sel === id;
        const tint = picked ? [.92, .58, .06, .7] : this.hint === id ? [.2, .52, .88, .62] : allowed && !allowed.includes(id) ? [.3, .28, .26, .55] : this.fresh && this.fresh.includes(id) ? [.3, .75, .4, .5] : null;
        return { key: 't' + id, face: kind(id), raised: picked || this.hint === id, gap: id === drawn && ids.length > 1, tint };
      });
      if (this.hidden) S.showHand([]); else MJ.app.setHandHeight(S.showHand(tiles, !quiet));
      S.showTable(tableTargets(v, this.me, { last: this.last, reveal: this.reveal }), place(0, 0, 1.2, EDGE + 1.6, 'stand'), quiet);
      U.overlay('hand', this.shared ? `${this.names[this.me]}'s tiles` : 'Your tiles', this.reveal || this.hidden ? [] : ids.map(id => {
        const can = P && (P.what === 'charleston' || (allowed && allowed.includes(id)));
        return { key: 't' + id, label: MJ.name(id) + (id === drawn ? ', just drawn' : '') + (this.hint === id ? ', suggested' : '') + (P && !can ? ', cannot discard now' : ''), pressed: P && P.what !== 'claim' ? (P.what === 'charleston' ? this.pass3.includes(id) : this.sel === id) : null, rect: () => S.handRects.get('t' + id), on: () => this.pickTile(id) };
      }));
    }
    seats() {
      const v = this.view, W = ['E', 'S', 'W', 'N'], pos = { 0: '', 1: 'right', 2: 'across', 3: 'left' };
      MJ.ui.$('seats').replaceChildren(...v.players.map(p => {
        const q = side((p.seat - this.me + v.n) % v.n, v.n), turn = v.turn === p.seat && !this.reveal;
        return h('li' + (turn ? '.turn' : ''), { 'aria-current': turn ? 'true' : null }, h('span.wind', { role: 'img', 'aria-label': MJ.WINDS[p.wind - 27] + (p.seat === v.dealer ? ', dealer' : '') }, W[p.wind - 27]),
          h('span.who', {}, this.who(p.seat) + (p.riichi ? ' (riichi)' : ''), q ? h('span.sr', {}, `, ${pos[q]}`) : null), h('span.pts', {}, v.n === 1 ? `${p.turns} turns` : p.score.toLocaleString(), v.n > 1 && p.seat === v.dealer ? h('span.wide', {}, ' dealer') : null));
      }));
    }
    status() {
      const v = this.view, R = ['East', 'South', 'West', 'North'][v.round % 4], bits = [];
      bits.push(v.n === 1 ? this.rules.name : `${R} round${v.repeat ? `, repeat ${v.repeat}` : ''}`, `${v.wall.left} left`);
      const el = MJ.ui.$('status'); el.replaceChildren(bits.join(' · '));
      if (v.dora.length) el.append(h('br'), 'Dora: ' + v.dora.map(id => MJ.names[this.rules.doraOf(kind(id), v.opt.shortWall && v.n < 4)]).join(', '));
    }

    // ---- the person's decisions ----
    /** Questions are answered one at a time, so several people can share the screen. */
    person(seat, what, view, o) { const job = this.line.then(() => this.decide(seat, what, view, o)); this.line = job.catch(() => {}); return job; }
    decide(seat, what, view, o) {
      if (what === 'claim' && !U.settings.askChow && !this.link.lesson && !o.win && o.melds.every(m => m.type === 'chow')) return { type: 'pass' };
      // Don't hand the device over for a claim that someone has already beaten.
      const rank = t => ({ win: 3, pass: 0, chow: 1 }[t] ?? 2), C = this.claimed;
      if (what === 'claim' && C && C.id === o.id && C.hand === view.handNo && C.rank > (o.win ? 3 : Math.max(...o.melds.map(m => rank(m.type))))) return { type: 'pass' };
      return new Promise(res => {
        const go = () => {
          this.view = view; this.me = seat; this.hidden = false; if (this.shared) { this.trays(); this.fresh = (this.got || {})[seat] || null; }
          this.pending = { what, o, view, res: a => { this.settle(); if (what === 'claim') this.claimed = { id: o.id, hand: view.handNo, rank: rank(a.type) }; if (this.shared && what === 'charleston') { this.hidden = true; this.draw(true); } res(a); } };
          this.sel = this.hint = null; this.draw(); this.prompt(true);
        };
        if (!this.shared || (seat === this.me && !this.hidden)) return go();
        this.handOver(seat, go);
      });
    }
    settle() { const w = this.pending && this.pending.what; this.pending = null; this.sel = this.hint = this.hintText = null; this.riichiMode = false; this.pass3 = []; if (w !== 'charleston') this.fresh = null; U.actions(''); }
    /** Cover the tiles until the right person says they have the device. */
    handOver(seat, go) {
      const name = this.names[seat], t = `Pass the device to ${name}.`; this.hidden = true; this.draw(true);
      U.actions(t, [{ label: `I'm ${name}. Show my tiles`, main: true, on: go }], MJ.app.keyboard); say(t + ' Tiles are hidden.', true);
    }
    prompt(isNew) {
      const P = this.pending; if (!P) return; const o = P.o, v = P.view, me = v.players[this.me], done = P.res;
      if (P.what === 'charleston') {
        const left = 3 - this.pass3.length, t = `Pass ${o.step} of ${o.of}. Choose 3 tiles to pass ${o.dir}.`;
        U.actions(left ? `${t} ${left} to go.` : `Ready to pass ${o.dir}.`, left ? [] : [{ label: `Pass ${o.dir}`, main: true, on: () => done({ ids: this.pass3.slice() }) }]);
        if (isNew) { say(t + ' Jokers stay with you.', true); this.focusHand(); }
        return;
      }
      if (P.what === 'claim') {
        const from = this.names[o.from], list = [], text = o.robbing ? `${from} adds ${MJ.name(o.id)} to a kong` : `${from} discarded ${MJ.name(o.id)}`;
        if (o.win) list.push({ label: 'Win', main: true, on: () => done({ type: 'win' }) });
        const chows = o.melds.filter(m => m.type === 'chow').length;
        o.melds.forEach((m, index) => {
          const all = MJ.sortIds(m.tiles.concat(o.id));
          list.push({ label: cap(m.type), icon: m.type === 'chow' ? h('span', { style: 'display:inline-flex;gap:2px' }, all.map(i => icon(i, 20))) : null, desc: `${cap(m.type)} with ${m.tiles.map(MJ.name).join(' and ')}`, main: !o.win && !chows && index === 0, on: () => done({ type: m.type, index }) });
        });
        list.push({ label: 'Pass', on: () => done({ type: 'pass' }) });
        U.actions([icon(o.id, 34), h('span', {}, text + '.')], list, isNew && MJ.app.keyboard);
        if (isNew) say(`${text}. You can ${[o.win && 'win', ...new Set(o.melds.map(m => m.type))].filter(Boolean).join(', ')}, or pass.`, true);
        return;
      }
      // your turn
      const list = [];
      if (o.win) list.push({ label: 'Win', main: true, on: () => done({ type: 'win' }) });
      if (o.riichi.length) list.push({ label: this.riichiMode ? 'Riichi: pick the discard' : 'Riichi', pressed: this.riichiMode, on: () => { this.riichiMode = !this.riichiMode; this.sel = null; this.draw(true); this.prompt(); say(this.riichiMode ? 'Riichi. Choose the tile to discard.' : 'Riichi off.'); } });
      o.kongs.forEach((k, index) => list.push({ label: 'Kong', icon: MJ.faces.icon(k.k, 20), desc: 'Kong of ' + MJ.names[k.k], on: () => done({ type: 'kong', index }) }));
      o.swaps.forEach((s, index) => list.push({ label: 'Trade for joker', icon: icon(s.give, 20), desc: `Trade ${MJ.name(s.give)} for a joker from ${s.seat === this.me ? 'your own' : this.whose(s.seat)} group`, on: () => done({ type: 'swap', index }) }));
      if (this.sel != null) list.push({ label: `Discard ${MJ.name(this.sel)}`, main: !o.win, on: () => this.discard(this.sel) });
      const drew = me.drawn != null && me.drawn >= 0 ? me.drawn : null;
      const text = o.win ? 'You have a winning hand!' : this.riichiMode ? 'Choose a tile to discard with riichi.' : drew != null ? `You drew ${MJ.name(drew)}. Choose a discard.` : 'Choose a tile to discard.';
      const text2 = o.blocked && !o.win ? `Your hand is complete, but it can't win yet. ${o.blocked}.` : text;
      if (!this.hintText) U.actions(text2, list); else U.actions(this.hintText, list);
      if (isNew) { say(text2 + (o.kongs.length ? ' You can declare a kong.' : '') + (o.riichi.length ? ' You can declare riichi.' : ''), true); if (o.win && MJ.app.keyboard) MJ.ui.$('buttons').firstElementChild.focus(); else this.focusHand(drew); }
    }
    focusHand(id) {
      if (!MJ.app.keyboard || document.querySelector('dialog[open]')) return;
      const a = document.activeElement; if (a && a !== document.body && !a.closest('#overlay, #actions')) return;
      U.focusTile(id != null ? 'just drawn' : '');
    }
    pickTile(id) {
      const P = this.pending; if (!P || P.what === 'claim') return;
      if (P.what === 'charleston') {
        if (kind(id) === MJ.JOKER) { MJ.sound.no(); say('Jokers cannot be passed.'); return; }
        const i = this.pass3.indexOf(id); if (i >= 0) this.pass3.splice(i, 1); else if (this.pass3.length < 3) this.pass3.push(id); else { MJ.sound.no(); say('Three tiles are already chosen.'); return; }
        this.draw(true); this.prompt(); return;
      }
      const ok = this.riichiMode ? P.o.riichi : P.o.discards;
      if (!ok.includes(id)) { MJ.sound.no(); say('That tile cannot be discarded now.'); return; }
      if (this.sel === id || U.settings.oneTap) return this.discard(id);
      this.hintText = null; this.sel = id; this.draw(true); this.prompt(); say(`${MJ.name(id)} picked up. Press again to discard.`);
    }
    discard(id) { const P = this.pending; if (P) { this.hintText = null; P.res({ type: 'discard', id, riichi: this.riichiMode }); } }
    tap(hit) { if (hit && hit.hand) this.pickTile(+hit.key.slice(1)); else if (this.sel != null && this.pending) { this.sel = null; this.draw(true); this.prompt(); } }
    label(hit) { return hit && hit.key && hit.key[0] === 't' ? MJ.name(+hit.key.slice(1)) : ''; }
    key(k) { if (k === 'h') this.giveHint(); else if (k === 't') this.tableDialog(); else if (k === 'r') MJ.reference.open(this.rules.id); else return false; return true; }

    giveHint() {
      const P = this.pending;
      if (!P) { say('Hints are available on your turn.'); return; }
      if (P.what === 'charleston') { MJ.makeAI('hard').charleston(P.view).then(a => { this.pass3 = a.ids; this.draw(true); this.prompt(); say('Suggested tiles to pass: ' + a.ids.map(MJ.name).join(', ')); }); return; }
      if (P.what === 'claim') { MJ.makeAI('hard').claim(P.view, P.o).then(a => { const t = a.type === 'pass' ? 'Passing looks best here.' : a.type === 'win' ? 'Take the win!' : `Claiming the ${a.type} looks good.`; MJ.ui.$('prompt').replaceChildren(icon(P.o.id, 34), h('span', {}, t)); say(t); }); return; }
      const s = MJ.suggest(P.view, P.o); this.hint = s.id == null ? null : s.id; this.hintText = s.text; this.draw(true); this.prompt(); say(s.text); if (MJ.app.keyboard && s.id != null) U.focusTile(', suggested');
    }

    // ---- windows ----
    tableDialog() {
      const v = this.view; if (!v) return;
      dialog({
        title: 'Tiles on the table', id: 'table', body: [
          h('p', {}, `${v.wall.left} tiles left in the wall.`),
          ...v.players.flatMap(p => [
            h('h3', {}, `${this.tag(p.seat)}, ${MJ.WINDS[p.wind - 27]}${p.seat === v.dealer ? ', dealer' : ''}${p.riichi ? ', riichi' : ''}`),
            p.melds.length ? [h('p.note', {}, 'Sets shown'), tileRow(p.melds.flatMap((m, i) => (i ? ['gap'] : []).concat(m.tiles)), `${p.name} sets`)] : null,
            p.flowers.length ? [h('p.note', {}, 'Flowers'), tileRow(p.flowers, `${p.name} flowers`)] : null,
            h('p.note', {}, p.discards.some(d => !d.taken) ? 'Discards, oldest first' : 'No discards yet'), tileRow(p.discards.filter(d => !d.taken).map(d => d.id), `${p.name} discards`),
          ]).flat(),
          h('h3', {}, 'Recent plays, newest first'), h('ul', {}, this.log.slice(-12).reverse().map(t => h('li', {}, t))),
        ],
      });
    }
    cardDialog() {
      const v = this.view, C = MJ.card; if (!v) return; const me = v.players[this.me];
      const near = this.hidden ? [] : C.closest(me.hand, me.melds, 5);
      const kindsOf = groups => groups.flatMap(([k, n], i) => (i ? ['gap'] : []).concat(Array(n).fill(k)));
      const pic = (groups, name) => h('ul.row-tiles', { 'aria-label': name }, kindsOf(groups).map(k => (k === 'gap' ? h('li.gap', { 'aria-hidden': 'true' }) : h('li', {}, MJ.faces.icon(k, 25, k === C.FL ? 'Any flower' : MJ.names[k])))));
      const sample = i => C.ALL.find(t => t.hand === i).groups, sections = [...new Set(C.CARD.map(c => c.s))];
      dialog({
        title: 'Hand card', id: 'card', body: [
          near.length ? [h('h3', {}, 'Closest to your tiles'), ...near.map(n => { const c = C.CARD[n.t.hand]; return h('div', {}, h('p', {}, h('b', {}, c.n), ` · ${c.v} points · ${n.d === 0 ? 'complete' : `${n.d} tile${n.d === 1 ? '' : 's'} away`}${c.c ? ' · concealed' : ''}`), pic(n.t.groups, c.n)); })] : null,
          h('h3', {}, 'All hands'), h('p.note', {}, 'Each picture is one example. Where a hand has runs or matching numbers, any numbers and suits in the same pattern count. Flowers and seasons are interchangeable. Jokers can fill groups of 3 or more.'),
          ...sections.flatMap(s => [h('h3', {}, s), ...C.CARD.map((c, i) => (c.s === s ? h('div', {}, h('p', {}, h('b', {}, c.n), ` · ${c.v} points${c.c ? ' · concealed' : ''}`), pic(sample(i), c.n)) : null))]),
        ].flat(),
        foot: [h('button', { type: 'button', onclick: () => MJ.reference.open('american') }, 'Rules and payments')],
      });
    }

    // ---- end of a hand ----
    /** Turn the tiles over and describe the result. */
    showResult(r) {
      this.reveal = true; this.hidden = false; this.view = r.view; this.view.me = this.me; this.last = r.id; this.settle(); this.draw(); this.stage.dirty = true;
      const v = r.view, w = r.winner, unit = this.rules.unit, solo = v.n === 1;
      let title, body = [];
      if (r.draw) {
        title = solo ? 'Out of tiles' : 'Draw'; MJ.sound.no();
        body.push(h('p.big', {}, solo ? 'The wall ran out before your hand came together.' : 'The wall is empty and nobody won.'));
        if (r.ready.length && !solo) body.push(h('p', {}, `Ready to win: ${r.ready.map(s => this.who(s)).join(', ')}.`));
      } else {
        const p = v.players[w]; title = this.isYou(w) ? 'You win!' : `${this.names[w]} wins`; MJ.sound.win();
        body.push(h('p.big', {}, solo ? `You finished in ${r.turns} draws.` : r.self ? `${this.verb(w, 'drew', 'drew')} the winning tile.` : `${this.verb(w, 'won', 'won')} on ${this.whose(r.from)} ${MJ.name(r.id)}.`));
        const ids = p.hand.slice(0, -1).concat('gap', r.id, ...p.melds.flatMap(m => ['gap', ...m.tiles]), ...(p.flowers.length && !this.rules.american ? ['gap', ...p.flowers] : []));
        body.push(tileRow(ids, 'Winning hand', 34));
        const s = r.score, sum = `${s.total} ${unit}${s.fu && !s.yakuman ? `, ${s.fu} fu` : ''}${s.label ? `, ${s.label}` : ''}`;
        body.push(h('h3', {}, 'Scoring'), h('table', {}, h('thead.sr', {}, h('tr', {}, h('th', { scope: 'col' }, 'Pattern'), h('th', { scope: 'col' }, unit))), h('tbody', {}, s.items.map(i => h('tr', {}, h('td', {}, i.n), h('td.n', {}, String(i.v)))), h('tr.sum', {}, h('th', { scope: 'row' }, s.raw > s.total ? 'Total (table limit)' : 'Total'), h('td.n', {}, sum)))));
      }
      if (!solo) {
        const order = v.players.map(p => p.seat).sort((a, b) => v.players[b].score - v.players[a].score);
        body.push(h('h3', {}, r.final ? 'Final scores' : 'Scores'), h('div.scroll', {}, h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Player'), h('th.n', { scope: 'col' }, 'This hand'), h('th.n', { scope: 'col' }, 'Total'))), h('tbody', {}, order.map(s => h('tr', {}, h('th', { scope: 'row' }, this.tag(s)), h('td.n', {}, (r.deltas[s] > 0 ? '+' : r.deltas[s] < 0 ? '\u2212' : '') + Math.abs(Math.round(r.deltas[s])).toLocaleString()), h('td.n', {}, Math.round(v.players[s].score).toLocaleString())))))));
      }
      say(`${title}. ${body[0].textContent}`, true); return { title, body };
    }
    handEnd(r) {
      const { title, body } = this.showResult(r);
      if (this.link.guest) { // the host deals the next hand
        const t = r.final ? 'The host can start another game.' : 'Waiting for the host to deal the next hand.', open = () => dialog({ title, body: [...body, h('p.note', {}, t)], foot: [h('button.main', { type: 'button', onclick: e => e.target.closest('dialog').close() }, 'Look at the table')], id: 'result' });
        U.actions(`${title}. ${t}`, [{ label: 'Show scoring', on: open }]); setTimeout(() => { if (!this.dead && this.reveal) open(); }, U.settings.motion ? 900 : 300); return Promise.resolve();
      }
      return new Promise(res => {
        let d; const next = () => { if (d.open) d.close(); if (r.final) { res(); MJ.app.again(); } else res(); };
        const label = r.final ? 'Play again' : 'Next hand', foot = () => [h('button.main', { type: 'button', onclick: next }, label), r.final ? h('button', { type: 'button', onclick: () => { d.close(); MJ.app.menu(); } }, 'Menu') : h('button', { type: 'button', onclick: () => d.close() }, 'Look at the table')];
        const open = () => { d = dialog({ title, body, foot: foot(), id: 'result' }); };
        U.actions(title, [{ label, main: true, on: next }, { label: 'Show scoring', on: open }]);
        setTimeout(() => { if (!this.dead) open(); }, U.settings.motion ? 900 : 300);
      });
    }
  }

  // ---- a seat at someone else's table ---------------------------------------
  class GuestTable extends Traditional {
    constructor(guest, players) { super({}, { guest, players }); this.q = Promise.resolve(); guest.onmessage = m => { this.q = this.q.then(() => this.receive(m)).catch(x => console.error(x)); }; }
    wait() { return Promise.resolve(); } // the host sets the pace
    async receive(m) {
      if (this.dead) return;
      if (m.view && (!this.rules || this.rules.id !== m.view.rules)) this.setRules(m.view.rules);
      if (m.t === 'event') { if (m.type === 'deal' || m.type === 'sync' || m.type === 'handEnd') this.pending = null; await this.event(m.type, m.data, m.view); }
      if (m.t === 'ask') { this.askId = m.id; if (this.pending) this.settle(); this.reveal = null; this.line = Promise.resolve(); this.person(this.me, m.what, m.view, m.options).then(a => this.link.guest.answer(m.id, a)); }
      if (m.t === 'took' && this.askId === m.id && this.pending) { this.settle(); this.draw(true); say('The computer played for you.'); }
    }
  }

  /** What to call each person sharing the device. */
  const personNames = (cfg, n) => Array.from({ length: n }, (_, i) => MJ.net.cleanName((cfg.who || [])[i]) || 'Player ' + (i + 1));
  /** "How many people are here" plus a name box for each. Shared with the matching game. */
  function peopleFields(cfg, changed, redraw) {
    const n = +cfg.players, p = cfg.people = Math.min(n, +cfg.people || 1); if (n < 2) return [];
    cfg.who = cfg.who || [];
    return [U.radios('People sharing this device', 'people', Array.from({ length: n }, (_, i) => [i + 1, i ? `${i + 1} people` : 'Just me']), p, v => { cfg.people = v; redraw(); changed(); }),
      p > 1 ? h('fieldset', {}, h('legend', {}, 'Names'), h('p.note', {}, 'Take turns on one screen. Computer players fill any other seats.'), personNames(cfg, p).map((d, i) => U.field({ type: 'text', label: `Player ${i + 1}`, max: 16, auto: 'off', hint: d }, cfg.who[i] || '', v => { cfg.who[i] = v; changed(); }))) : null].filter(Boolean);
  }

  MJ.modes.traditional = {
    name: 'Traditional', blurb: 'Draw, discard and build a winning hand. Play solo, against the computer, or share the device with friends.',
    defaults: { rules: 'hongkong', players: 4, people: 1, who: [], level: 'medium', length: 'round', opt: {} },
    /** The setup form. cfg is saved between visits. */
    form(cfg, changed, online) {
      if (online && +cfg.players < 2) cfg.players = 4;
      const box = h('div'), draw = () => {
        const R = MJ.rules[cfg.rules], o = cfg.opt[cfg.rules] = { ...MJ.defaultOptions(R), ...cfg.opt[cfg.rules] };
        const opts = R.options.filter(x => x.id !== 'shortWall' || +cfg.players < 4);
        dyn.replaceChildren(
          ...(online ? [] : peopleFields(cfg, changed, draw)),
          ...(+cfg.players > 1 && (online || cfg.people < cfg.players) ? [U.radios(online ? 'Computer players, for empty seats' : 'Computer players', 'level', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], cfg.level, v => { cfg.level = v; changed(); })] : []),
          ...(+cfg.players > 1 ? [U.radios('Game length', 'length', [['hand', 'One hand'], ['round', 'One round'], ['full', 'Full game']], cfg.length, v => { cfg.length = v; changed(); })] : []),
          opts.length ? h('details', {}, h('summary', {}, `House rules for ${R.name}`), h('div', {}, opts.map(x => U.field(x, o[x.id], v => { o[x.id] = v; changed(); })))) : '');
      };
      const dyn = h('div');
      box.append(U.radios('Rules', 'rules', Object.values(MJ.rules).map(r => [r.id, r.name, r.blurb]), cfg.rules, v => { cfg.rules = v; draw(); changed(); }, 'cards'),
        U.radios('Players', 'players', [[1, 'Solo'], [2, '2 players'], [3, '3 players'], [4, '4 players']].slice(online ? 1 : 0), cfg.players, v => { cfg.players = v; draw(); changed(); }), dyn);
      draw(); return box;
    },
    start: cfg => new Traditional(cfg),
  };
  Object.assign(MJ, { tableTargets, Traditional, GuestTable, personNames, peopleFields });
})();

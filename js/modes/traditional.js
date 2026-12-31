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
    constructor(cfg) {
      this.cfg = cfg; this.me = 0; this.stage = MJ.app.stage; this.rules = MJ.rules[cfg.rules]; this.log = []; this.sel = null; this.hint = null; this.pending = null; this.riichiMode = false; this.pass3 = [];
      const n = +cfg.players, opt = { ...MJ.defaultOptions(this.rules), ...(cfg.opt[cfg.rules] || {}) };
      const human = {};
      for (const what of ['turn', 'claim', 'charleston']) human[what] = (view, o) => this.person(what, view, o);
      const agents = [human]; for (let i = 1; i < n; i++) agents.push(MJ.makeAI(cfg.level));
      this.names = ['You', ...NAMES.slice(0, n - 1)];
      this.e = new MJ.Engine({ rules: this.rules, opt, n, agents, names: this.names, length: n === 1 ? 'hand' : cfg.length, emit: (t, d) => this.event(t, d) });
      this.e.dealer = Math.floor(Math.random() * n);
      this.stage.home = { az: 0, el: MJ.app.portrait ? 74 : 52 }; this.stage.view = { ...this.stage.home, zoom: 1, px: 0, py: 0 };
      this.tools();
      this.e.playMatch().catch(x => { if (x !== MJ.CANCEL) { console.error(x); U.actions('Something went wrong with this hand. Start a new game from the menu.'); } });
    }
    stop() { this.dead = true; this.e.cancel(); this.stage.rollDice(null); this.stage.trays.forEach(t => { t.visible = false; }); this.stage.showHand([]); }
    tools() {
      const l = [{ label: 'Hint', desc: 'Hint: suggest a move', key: 'H', on: () => this.giveHint() }];
      if (this.rules.american) l.push({ label: 'Card', desc: 'Hand card', on: () => this.cardDialog() });
      l.push({ label: 'Table', desc: 'List every tile on the table', key: 'T', on: () => this.tableDialog() }, { label: 'View', desc: 'Change the view', key: 'V', on: U.viewDialog });
      U.tools(l);
    }
    who(s) { return this.names[s]; }
    verb(s, you, they) { return s === this.me ? `You ${you}` : `${this.names[s]} ${they}`; }
    wait(k = 1) { const t = U.pause() * k; return new Promise(r => setTimeout(r, t)); }
    note(text) { this.log.push(text); if (this.log.length > 60) this.log.shift(); say(text); }

    // ---- events from the engine ----
    async event(type, d) {
      if (this.dead) return;
      const v = this.view = this.e.viewFor(this.me), nm = id => MJ.name(id); let k = 1;
      if (type === 'deal') {
        this.log = []; this.sel = this.hint = null; this.reveal = null; this.last = null; U.closeAll(); MJ.sound.shuffle();
        this.stage.showHand([]); this.seats(); this.status();
        this.stage.trays.forEach((t, i) => { t.visible = v.players.some(p => p.seat !== this.me && side((p.seat - this.me + v.n) % v.n, v.n) === i + 1); });
        this.stage.showTable(tableTargets(v, this.me, { fullWall: true }), null, true);
        this.stage.rollDice(v.dice, v.n > 2 ? [0, 0] : [-7.9, -4.6], true);
        this.note(`New hand. ${this.verb(v.dealer, 'deal', 'deals')}. You are ${MJ.names[v.players[this.me].wind]}.`);
        U.actions('Dealing the tiles'); await this.wait(1.6);
      }
      if (type === 'discard') { this.last = d.id; MJ.sound.tile(); this.note(`${this.verb(d.seat, 'discard', 'discards')} ${nm(d.id)}${d.riichi ? ' and declares riichi' : ''}.`); }
      if (type === 'draw') { if (d.seat !== this.me) k = .55; else { MJ.sound.tile(); this.last = null; k = .3; } }
      if (type === 'flower') { MJ.sound.tile(); this.note(`${this.verb(d.seat, 'set', 'sets')} aside ${nm(d.id)}.`); k = .6; }
      if (type === 'claim') { this.last = null; MJ.sound.claim(); const m = v.players[d.seat].melds.at(-1); this.note(`${this.verb(d.seat, 'claim', 'claims')} ${nm(d.id)} for a ${d.meld}: ${m.tiles.map(nm).join(', ')}.`); k = 1.3; }
      if (type === 'kong') { MJ.sound.claim(); this.note(`${this.verb(d.seat, 'declare', 'declares')} a kong of ${MJ.names[d.k]}.`); }
      if (type === 'riichi') k = .1;
      if (type === 'swap') { MJ.sound.tile(); this.note(`${this.verb(d.seat, 'trade', 'trades')} ${nm(d.id)} for a joker from ${d.owner === this.me ? 'you' : this.names[d.owner]}.`); }
      if (type === 'pass') { MJ.sound.shuffle(); this.note(`Tiles passed ${d.dir}. You received ${d.received[this.me].map(nm).join(', ')}.`); this.fresh = d.received[this.me]; }
      if (type === 'handEnd') return this.handEnd(d.result);
      if (type === 'start') this.fresh = null;
      this.draw();
      if (!this.pending && type !== 'deal') this.waiting();
      await this.wait(k);
    }
    waiting() {
      const v = this.view, p = v.players[this.me]; let msg = v.turn === this.me ? '' : `${this.names[v.turn]} is thinking`;
      const w = this.waitsNow(p); if (w && w.length) { U.actions([h('span', {}, 'You are ready. Waiting for:'), ...w.slice(0, 7).map(k => MJ.faces.icon(k, 24, MJ.names[k]))]); return; }
      U.actions(msg);
    }
    waitsNow(p) {
      if (this.rules.american || p.hand.length + 3 * p.melds.length !== this.rules.handSize) return null;
      const c = MJ.counts(p.hand), o = this.e.opt;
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
      const hh = S.showHand(tiles, !quiet); MJ.app.setHandHeight(hh);
      S.showTable(tableTargets(v, this.me, { last: this.last, reveal: this.reveal }), place(0, 0, 1.2, EDGE + 1.6, 'stand'), quiet);
      U.overlay('hand', 'Your tiles', this.reveal ? [] : ids.map(id => {
        const can = P && (P.what === 'charleston' || (allowed && allowed.includes(id)));
        return { key: 't' + id, label: MJ.name(id) + (id === drawn ? ', just drawn' : '') + (P && !can ? ', cannot discard now' : ''), pressed: P && P.what !== 'claim' ? (P.what === 'charleston' ? this.pass3.includes(id) : this.sel === id) : null, rect: () => S.handRects.get('t' + id), on: () => this.pickTile(id) };
      }));
    }
    seats() {
      const v = this.view, W = ['E', 'S', 'W', 'N'], pos = { 0: '', 1: 'right', 2: 'across', 3: 'left' };
      MJ.ui.$('seats').replaceChildren(...v.players.map(p => {
        const q = side((p.seat - this.me + v.n) % v.n, v.n), turn = v.turn === p.seat && !this.reveal;
        return h('li' + (turn ? '.turn' : ''), { 'aria-current': turn ? 'true' : null }, h('span.wind', { role: 'img', 'aria-label': MJ.WINDS[p.wind - 27] + (p.seat === v.dealer ? ', dealer' : '') }, W[p.wind - 27]),
          h('span.who', {}, p.name + (p.riichi ? ' (riichi)' : ''), q ? h('span.sr', {}, `, ${pos[q]}`) : null), h('span.pts', {}, v.n === 1 ? `${p.turns} turns` : p.score.toLocaleString(), v.n > 1 && p.seat === v.dealer ? h('span.wide', {}, ' dealer') : null));
      }));
    }
    status() {
      const v = this.view, R = ['East', 'South', 'West', 'North'][v.round % 4], bits = [];
      bits.push(v.n === 1 ? this.rules.name : `${R} round${v.repeat ? `, repeat ${v.repeat}` : ''}`, `${v.wall.left} left`);
      const el = MJ.ui.$('status'); el.replaceChildren(bits.join(' · '));
      if (v.dora.length) el.append(h('br'), 'Dora: ' + v.dora.map(id => MJ.names[this.rules.doraOf(kind(id), v.opt.shortWall && v.n < 4)]).join(', '));
    }

    // ---- the person's decisions ----
    person(what, view, o) {
      this.view = view;
      if (what === 'claim' && !U.settings.askChow && !o.win && o.melds.every(m => m.type === 'chow')) return Promise.resolve({ type: 'pass' });
      return new Promise(res => {
        this.pending = { what, o, view, res: a => { this.pending = null; this.sel = this.hint = null; this.riichiMode = false; this.pass3 = []; if (what !== 'charleston') this.fresh = null; U.actions(''); res(a); } };
        this.sel = this.hint = null; this.draw(); this.prompt(true);
      });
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
      o.swaps.forEach((s, index) => list.push({ label: 'Trade for joker', icon: icon(s.give, 20), desc: `Trade ${MJ.name(s.give)} for a joker from ${s.seat === this.me ? 'your own' : this.names[s.seat] + '\'s'} group`, on: () => done({ type: 'swap', index }) }));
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
      const b = [...document.querySelectorAll('#overlay button')]; const t = id != null ? b.find(x => x.textContent.includes('just drawn')) : b[0]; if (t) t.focus();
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
    key(k) { if (k === 'h') this.giveHint(); else if (k === 't') this.tableDialog(); else return false; return true; }

    giveHint() {
      const P = this.pending;
      if (!P) { say('Hints are available on your turn.'); return; }
      if (P.what === 'charleston') { MJ.makeAI('hard').charleston(P.view).then(a => { this.pass3 = a.ids; this.draw(true); this.prompt(); say('Suggested tiles to pass: ' + a.ids.map(MJ.name).join(', ')); }); return; }
      if (P.what === 'claim') { MJ.makeAI('hard').claim(P.view, P.o).then(a => { const t = a.type === 'pass' ? 'Passing looks best here.' : a.type === 'win' ? 'Take the win!' : `Claiming the ${a.type} looks good.`; MJ.ui.$('prompt').replaceChildren(icon(P.o.id, 34), h('span', {}, t)); say(t); }); return; }
      const s = MJ.suggest(P.view, P.o); this.hint = s.id == null ? null : s.id; this.hintText = s.text; this.draw(true); this.prompt(); say(s.text);
    }

    // ---- windows ----
    tableDialog() {
      const v = this.view; if (!v) return;
      dialog({
        title: 'Tiles on the table', id: 'table', body: [
          h('p', {}, `${v.wall.left} tiles left in the wall.`),
          ...v.players.flatMap(p => [
            h('h3', {}, `${p.name}, ${MJ.WINDS[p.wind - 27]}${p.seat === v.dealer ? ', dealer' : ''}${p.riichi ? ', riichi' : ''}`),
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
      const near = C.closest(me.hand, me.melds, 5);
      const kindsOf = groups => groups.flatMap(([k, n], i) => (i ? ['gap'] : []).concat(Array(n).fill(k)));
      const pic = (groups, name) => h('ul.row-tiles', { 'aria-label': name }, kindsOf(groups).map(k => (k === 'gap' ? h('li.gap', { 'aria-hidden': 'true' }) : h('li', {}, MJ.faces.icon(k, 25, k === C.FL ? 'Any flower' : MJ.names[k])))));
      const sample = i => C.ALL.find(t => t.hand === i).groups, sections = [...new Set(C.CARD.map(c => c.s))];
      dialog({
        title: 'Hand card', id: 'card', body: [
          near.length ? [h('h3', {}, 'Closest to your tiles'), ...near.map(n => { const c = C.CARD[n.t.hand]; return h('div', {}, h('p', {}, h('b', {}, c.n), ` · ${c.v} points · ${n.d === 0 ? 'complete' : `${n.d} tile${n.d === 1 ? '' : 's'} away`}${c.c ? ' · concealed' : ''}`), pic(n.t.groups, c.n)); })] : null,
          h('h3', {}, 'All hands'), h('p.note', {}, 'Each picture is one example. Where a hand has runs or matching numbers, any numbers and suits in the same pattern count. Flowers and seasons are interchangeable. Jokers can fill groups of 3 or more.'),
          ...sections.flatMap(s => [h('h3', {}, s), ...C.CARD.map((c, i) => (c.s === s ? h('div', {}, h('p', {}, h('b', {}, c.n), ` · ${c.v} points${c.c ? ' · concealed' : ''}`), pic(sample(i), c.n)) : null))]),
        ].flat(),
      });
    }

    // ---- end of a hand ----
    handEnd(r) {
      this.reveal = true; this.view = r.view; this.view.me = this.me; this.last = r.id; this.pending = null; this.draw(); this.stage.dirty = true;
      const v = r.view, w = r.winner, unit = this.rules.unit, solo = v.n === 1;
      let title, body = [];
      if (r.draw) {
        title = solo ? 'Out of tiles' : 'Draw'; MJ.sound.no();
        body.push(h('p.big', {}, solo ? 'The wall ran out before your hand came together.' : 'The wall is empty and nobody won.'));
        if (r.ready.length && !solo) body.push(h('p', {}, `Ready to win: ${r.ready.map(s => this.names[s]).join(', ')}.`));
      } else {
        const p = v.players[w]; title = w === this.me ? 'You win!' : `${this.names[w]} wins`; MJ.sound.win();
        body.push(h('p.big', {}, solo ? `You finished in ${r.turns} draws.` : r.self ? `${this.verb(w, 'drew', 'drew')} the winning tile.` : `${this.verb(w, 'won', 'won')} on ${r.from === this.me ? 'your' : this.names[r.from] + '\'s'} ${MJ.name(r.id)}.`));
        const ids = p.hand.slice(0, -1).concat('gap', r.id, ...p.melds.flatMap(m => ['gap', ...m.tiles]), ...(p.flowers.length && !this.rules.american ? ['gap', ...p.flowers] : []));
        body.push(tileRow(ids, 'Winning hand', 34));
        const s = r.score, sum = `${s.total} ${unit}${s.fu && !s.yakuman ? `, ${s.fu} fu` : ''}${s.label ? `, ${s.label}` : ''}`;
        body.push(h('h3', {}, 'Scoring'), h('table', {}, h('thead.sr', {}, h('tr', {}, h('th', { scope: 'col' }, 'Pattern'), h('th', { scope: 'col' }, unit))), h('tbody', {}, s.items.map(i => h('tr', {}, h('td', {}, i.n), h('td.n', {}, String(i.v)))), h('tr.sum', {}, h('th', { scope: 'row' }, s.raw > s.total ? 'Total (table limit)' : 'Total'), h('td.n', {}, sum)))));
      }
      if (!solo) {
        const order = v.players.map(p => p.seat).sort((a, b) => this.e.scores[b] - this.e.scores[a]);
        body.push(h('h3', {}, r.final ? 'Final scores' : 'Scores'), h('div.scroll', {}, h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Player'), h('th.n', { scope: 'col' }, 'This hand'), h('th.n', { scope: 'col' }, 'Total'))), h('tbody', {}, order.map(s => h('tr', {}, h('th', { scope: 'row' }, this.names[s]), h('td.n', {}, (r.deltas[s] > 0 ? '+' : r.deltas[s] < 0 ? '\u2212' : '') + Math.abs(Math.round(r.deltas[s])).toLocaleString()), h('td.n', {}, Math.round(this.e.scores[s]).toLocaleString())))))));
      }
      say(`${title}. ${body[0].textContent}`, true);
      return new Promise(res => {
        let d; const next = () => { if (d.open) d.close(); if (r.final) { res(); MJ.app.again(); } else res(); };
        const label = r.final ? 'Play again' : 'Next hand', foot = () => [h('button.main', { type: 'button', onclick: next }, label), r.final ? h('button', { type: 'button', onclick: () => { d.close(); MJ.app.menu(); } }, 'Menu') : h('button', { type: 'button', onclick: () => d.close() }, 'Look at the table')];
        const open = () => { d = dialog({ title, body, foot: foot(), id: 'result' }); };
        U.actions(title, [{ label, main: true, on: next }, { label: 'Show scoring', on: open }]);
        setTimeout(() => { if (!this.dead) open(); }, U.settings.motion ? 900 : 300);
      });
    }
  }

  MJ.modes.traditional = {
    name: 'Traditional', blurb: 'Draw, discard and build a winning hand. Play solo or against 1 to 3 computer players.',
    defaults: { rules: 'hongkong', players: 4, level: 'medium', length: 'round', opt: {} },
    /** The setup form. cfg is saved between visits. */
    form(cfg, changed) {
      const box = h('div'), draw = () => {
        const R = MJ.rules[cfg.rules], o = cfg.opt[cfg.rules] = { ...MJ.defaultOptions(R), ...cfg.opt[cfg.rules] };
        const opts = R.options.filter(x => x.id !== 'shortWall' || +cfg.players < 4);
        dyn.replaceChildren(
          ...(+cfg.players > 1 ? [U.radios('Computer players', 'level', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], cfg.level, v => { cfg.level = v; changed(); }),
            U.radios('Game length', 'length', [['hand', 'One hand'], ['round', 'One round'], ['full', 'Full game']], cfg.length, v => { cfg.length = v; changed(); })] : []),
          opts.length ? h('details', {}, h('summary', {}, `House rules for ${R.name}`), h('div', {}, opts.map(x => U.field(x, o[x.id], v => { o[x.id] = v; changed(); })))) : '');
      };
      const dyn = h('div');
      box.append(U.radios('Rules', 'rules', Object.values(MJ.rules).map(r => [r.id, r.name, r.blurb]), cfg.rules, v => { cfg.rules = v; draw(); changed(); }, 'cards'),
        U.radios('Players', 'players', [[1, 'Solo'], [2, '2 players'], [3, '3 players'], [4, '4 players']], cfg.players, v => { cfg.players = v; draw(); changed(); }), dyn);
      draw(); return box;
    },
    start: cfg => new Traditional(cfg),
  };
  MJ.tableTargets = tableTargets;
})();

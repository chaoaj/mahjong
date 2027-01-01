/* engine.js - plays the game. No drawing and no page code in here, so it can
 * run in a browser, in a test, or on a server.
 *
 * SEATS AND AGENTS
 * Every seat is run by an "agent": an object with async methods
 *     turn(view, options)       -> {type:'discard', id, riichi?} | {type:'win'} |
 *                                  {type:'kong', index} | {type:'swap', index}
 *     claim(view, options)      -> {type:'pass'|'win'|'pung'|'kong'|'quint'|'chow', index?}
 *     charleston(view, options) -> {ids:[3 tile ids]}
 * The computer players (ai.js) and the person at the screen are both agents.
 * An online player can be one too: see docs/ONLINE.md. Views and answers are
 * plain JSON, and viewFor(seat) hides every tile that seat may not see.
 */
window.MJ = window.MJ || {};
(function () {
  const CANCEL = Symbol('cancelled');
  const kind = id => MJ.kindOf[id];

  class Engine {
    constructor({ rules, opt, n, agents, names, rng = Math.random, length = 'round', emit = async () => {}, deck = null }) {
      Object.assign(this, { rules, opt, n, agents, rng, length, deck, onEvent: emit }); // deck: lessons use it to stack the wall
      this.names = names || agents.map((_, i) => 'Player ' + (i + 1));
      this.scores = new Array(n).fill(rules.startScore);
      this.dealer = 0; this.round = 0; this.repeat = 0; this.sticks = 0; this.handNo = 0;
      this.over = false; this.cancelled = false;
    }
    cancel() { this.cancelled = true; if (this._stop) this._stop(CANCEL); }
    guard(p) {
      // Lets cancel() break out of a wait on a person who has left the table.
      if (this.cancelled) return Promise.reject(CANCEL);
      return new Promise((res, rej) => { this._stop = rej; Promise.resolve(p).then(v => (this.cancelled ? rej(CANCEL) : res(v)), rej); });
    }
    emit(type, data = {}) { return this.guard(this.onEvent(type, data)); }
    ask(seat, what, options) { return this.guard(this.agents[seat][what](this.viewFor(seat), options)); }

    // ---- wall -------------------------------------------------------------
    get left() { return this.wall.length - this.front - this.back - this.rules.reserve(this.opt); }
    draw(p, fromBack) {
      const id = fromBack ? this.wall[this.wall.length - 1 - this.back++] : this.wall[this.front++];
      p.hand.push(id); p.drawn = id; return id;
    }
    seatWind(s) { return 27 + ((s - this.dealer + this.n) % this.n); }
    get roundWind() { return 27 + (this.round % 4); }

    // ---- what one seat can see -------------------------------------------
    viewFor(seat, reveal = false) {
      return {
        me: seat, n: this.n, rules: this.rules.id, opt: this.opt, dealer: this.dealer, round: this.round, roundWind: this.roundWind,
        repeat: this.repeat, sticks: this.sticks, handNo: this.handNo, turn: this.turn, dice: this.dice,
        wall: { size: this.wall.length, front: this.front, back: this.back, left: Math.max(0, this.left) },
        dora: this.doraIds.slice(0, this.doraShown), last: this.last,
        players: this.p.map((p, s) => ({
          seat: s, name: this.names[s], wind: this.seatWind(s), score: this.scores[s], count: p.hand.length,
          hand: s === seat || reveal ? p.hand.slice() : null, drawn: s === seat || reveal ? p.drawn : p.drawn == null ? null : -1,
          melds: p.melds.map(m => ({ type: m.type, k: m.k, open: m.open, tiles: m.tiles.slice(), from: m.from })),
          discards: p.discards.map(d => ({ ...d })), flowers: p.flowers.slice(), riichi: p.riichi, turns: p.turns,
        })),
      };
    }

    // ---- scoring context --------------------------------------------------
    context(seat, winId, x = {}) {
      const p = this.p[seat], handIds = x.self ? p.hand.slice() : p.hand.concat(winId);
      const { rules, opt } = this;
      const indicators = this.doraIds.slice(0, this.doraShown).map(kind), under = this.uraIds.slice(0, this.doraShown).map(kind);
      const short = this.wallShort;
      return {
        n: this.n, winner: seat, from: x.from, self: !!x.self, dealer: this.dealer, repeat: this.repeat, opt,
        handIds, concealed: MJ.counts(handIds), melds: p.melds, win: kind(winId), flowers: p.flowers.map(kind),
        seatWind: this.seatWind(seat), roundWind: this.roundWind, robbing: x.robbing, replacement: x.replacement,
        lastTile: this.left <= 0 && !x.replacement, heavenly: !!x.self && p.turns === 0 && !this.interrupted && !rules.american,
        riichi: p.riichi, doubleRiichi: p.doubleRiichi, ippatsu: p.ippatsu,
        doraKinds: opt.dora ? indicators : [], uraKinds: opt.dora ? under : [],
        dora: rules.doraOf && ((ind, all, c) => { const d = rules.doraOf(ind, short); return all[d] + (c.melds.some(m => m.type === 'kong' && m.k === d) ? 1 : 0); }),
      };
    }
    canWin(seat, id, x) {
      const p = this.p[seat], ids = x.self ? p.hand : p.hand.concat(id);
      if (!this.rules.american) {
        if (kind(id) >= 34) return null;
        if (MJ.shanten(MJ.counts(ids), p.melds.length, this.rules, this.opt) !== -1) return null;
      } else if (kind(id) === MJ.JOKER && !x.self) return null;
      const r = this.rules.score(this.context(seat, id, x));
      if (!r.ok) return this.rules.american ? null : { ok: false, reason: r.reason };
      if (!x.self && this.rules.riichi && this.opt.furiten && this.isFuriten(seat)) return { ok: false, reason: 'Furiten: a tile you wait for is in your discards' };
      return r;
    }
    isFuriten(seat) {
      const p = this.p[seat];
      if (p.missed) return true;
      const w = MJ.waits(MJ.counts(p.hand), p.melds.length, this.rules, this.opt);
      return w.some(k => p.discardKinds.includes(k));
    }

    // ---- match ------------------------------------------------------------
    async playMatch() {
      const limit = this.length === 'hand' ? 0 : this.length === 'full' ? this.n : 1;
      const first = this.dealer; // a round ends when the deal comes back here
      do {
        const r = await this.playHand();
        r.final = false;
        const stays = this.n > 1 && this.rules.dealerStays(r, this.dealer);
        const next = { dealer: this.dealer, round: this.round, repeat: this.repeat };
        if (stays) next.repeat++;
        else { next.dealer = (this.dealer + 1) % this.n; next.repeat = r.draw && this.rules.riichi ? this.repeat + 1 : 0; if (next.dealer === first) next.round++; }
        const bust = this.rules.startScore > 0 && this.scores.some(s => s < 0);
        if (limit === 0 || bust || (this.n > 1 && next.round >= limit) || (this.n === 1)) r.final = true;
        if (r.final) this.over = true;
        await this.emit('handEnd', { result: r });
        Object.assign(this, next);
      } while (!this.over);
    }

    // ---- one hand ---------------------------------------------------------
    setup() {
      const ids = MJ.tileset(this.rules, this.opt, this.n);
      this.wall = this.deck ? this.deck(ids) : MJ.shuffle(ids, this.rng);
      this.wallShort = this.opt.shortWall && this.n < 4;
      this.front = this.back = 0; this.handNo++;
      this.dice = [1 + Math.floor(this.rng() * 6), 1 + Math.floor(this.rng() * 6)];
      this.p = Array.from({ length: this.n }, () => ({ hand: [], melds: [], discards: [], discardKinds: [], flowers: [], drawn: null, riichi: false, doubleRiichi: false, ippatsu: false, missed: false, turns: 0 }));
      this.turn = this.dealer; this.last = null; this.interrupted = false;
      const L = this.wall.length, useDora = this.rules.riichi && this.opt.dora;
      this.doraIds = useDora ? [0, 1, 2, 3, 4].map(i => this.wall[L - 5 - 2 * i]) : [];
      this.uraIds = useDora ? [0, 1, 2, 3, 4].map(i => this.wall[L - 6 - 2 * i]) : [];
      this.doraShown = useDora ? 1 : 0;
      for (let i = 0; i < this.rules.handSize; i++) for (let s = 0; s < this.n; s++) this.draw(this.p[(this.dealer + s) % this.n]);
      this.p.forEach(p => { p.drawn = null; p.hand = MJ.sortIds(p.hand); });
    }
    /** Move flowers out of the hand and draw replacements. */
    async flowers(seat) {
      if (this.rules.american) return false;
      const p = this.p[seat]; let any = false;
      for (;;) {
        const f = p.hand.find(id => MJ.isFlower(kind(id)));
        if (f == null) return any;
        if (this.left <= 0) return any;
        any = true;
        const wasDrawn = p.drawn != null;
        p.hand.splice(p.hand.indexOf(f), 1); p.flowers.push(f);
        this.draw(p, true); if (!wasDrawn) p.drawn = null;
        await this.emit('flower', { seat, id: f });
      }
    }

    async playHand() {
      this.setup();
      await this.emit('deal');
      for (let i = 0; i < this.n; i++) await this.flowers((this.dealer + i) % this.n);
      this.p.forEach(p => { p.hand = MJ.sortIds(p.hand); });
      if (this.rules.american) await this.charleston();
      await this.emit('start');

      let needDraw = true, replacement = false;
      for (;;) {
        const seat = this.turn, p = this.p[seat];
        // --- draw
        if (needDraw) {
          if (this.left <= 0) return this.finishDraw();
          this.last = null;
          this.draw(p, replacement);
          await this.emit('draw', { seat, id: p.drawn, replacement });
          if (await this.flowers(seat)) replacement = true;
          if (MJ.isFlower(kind(p.drawn)) && !this.rules.american) return this.finishDraw();
          if (!p.riichi) p.missed = false;
        }
        // --- act
        const act = await this.takeTurn(seat, needDraw, replacement);
        if (act.type === 'win') return this.finishWin(seat, p.drawn == null ? p.hand[0] : p.drawn, { self: true, replacement });
        if (act.type === 'kong') {
          const robber = await this.makeKong(seat, act.kong);
          if (robber) return this.finishWin(robber.seat, robber.id, { from: seat, robbing: true });
          needDraw = true; replacement = true; continue;
        }
        // --- discard
        const id = act.id, i = p.hand.indexOf(id);
        p.hand.splice(i, 1); p.hand = MJ.sortIds(p.hand); p.drawn = null; p.turns++;
        p.ippatsu = false;
        if (act.riichi) { p.riichi = true; p.doubleRiichi = p.turns === 1 && !this.interrupted; p.ippatsu = true; }
        p.discards.push({ id, riichi: !!act.riichi, taken: false }); p.discardKinds.push(kind(id));
        this.last = { seat, id };
        await this.emit('discard', { seat, id, riichi: !!act.riichi });
        // --- claims
        const c = await this.claims(seat, id);
        if (c && c.type === 'win') { p.discards[p.discards.length - 1].won = true; return this.finishWin(c.seat, id, { from: seat }); }
        if (act.riichi) { this.scores[seat] -= 1000; this.sticks++; await this.emit('riichi', { seat }); }
        if (c) {
          this.applyClaim(c, seat, id);
          await this.emit('claim', { seat: c.seat, from: seat, id, meld: c.type });
          this.turn = c.seat;
          needDraw = c.type === 'kong' && !this.rules.american; replacement = needDraw;
          continue;
        }
        this.turn = (seat + 1) % this.n; needDraw = true; replacement = false;
      }
    }

    // ---- a turn -----------------------------------------------------------
    turnOptions(seat, drew, replacement) {
      const p = this.p[seat], o = { win: null, blocked: '', kongs: [], riichi: [], swaps: [], discards: p.hand.slice() };
      if (this.rules.american && !drew) { // a joker trade can finish the hand
        const w = this.canWin(seat, p.hand[0], { self: true }); if (w && w.ok) o.win = { total: w.total };
      }
      if (drew) {
        const w = this.canWin(seat, p.drawn, { self: true, replacement });
        if (w && w.ok) o.win = { total: w.total }; else if (w) o.blocked = w.reason;
        if (!this.rules.american && this.left > 0 && !p.riichi) {
          const c = MJ.counts(p.hand);
          for (let k = 0; k < 34; k++) if (c[k] === 4) o.kongs.push({ k, added: false });
          for (const m of p.melds) if (m.type === 'pung' && c[m.k]) o.kongs.push({ k: m.k, added: true });
        }
        if (this.rules.riichi && !p.riichi && p.melds.every(m => !m.open) && this.left >= this.n && this.scores[seat] >= 1000) {
          const seen = {};
          for (const id of p.hand) {
            const k = kind(id);
            if (seen[k] === undefined) {
              const c = MJ.counts(p.hand); c[k]--;
              seen[k] = MJ.shanten(c, p.melds.length, this.rules, this.opt) === 0;
            }
            if (seen[k]) o.riichi.push(id);
          }
        }
        if (p.riichi) o.discards = [p.drawn];
      }
      if (this.rules.american) {
        for (let s = 0; s < this.n; s++) this.p[s].melds.forEach((m, mi) => {
          const j = m.tiles.find(id => kind(id) === MJ.JOKER);
          if (j == null) return;
          const mine = p.hand.find(id => MJ.card.norm(kind(id)) === m.k);
          if (mine != null) o.swaps.push({ seat: s, meld: mi, give: mine, joker: j });
        });
      }
      return o;
    }
    async takeTurn(seat, drew, replacement) {
      const p = this.p[seat];
      for (;;) {
        const o = this.turnOptions(seat, drew, replacement);
        if (p.riichi && !o.win) return { type: 'discard', id: p.drawn };
        const a = await this.ask(seat, 'turn', o);
        if (a.type === 'win' && o.win) return a;
        if (a.type === 'kong' && o.kongs[a.index]) return { type: 'kong', kong: o.kongs[a.index] };
        if (a.type === 'swap' && o.swaps[a.index]) {
          const w = o.swaps[a.index], m = this.p[w.seat].melds[w.meld];
          p.hand[p.hand.indexOf(w.give)] = w.joker; m.tiles[m.tiles.indexOf(w.joker)] = w.give;
          if (p.drawn === w.give) p.drawn = w.joker;
          await this.emit('swap', { seat, owner: w.seat, id: w.give });
          if (!drew) p.drawn = null;
          continue;
        }
        if (a.type === 'discard' && o.discards.includes(a.id)) return { type: 'discard', id: a.id, riichi: !!a.riichi && o.riichi.includes(a.id) };
        throw new Error('Illegal play from seat ' + seat + ': ' + JSON.stringify(a));
      }
    }
    async makeKong(seat, { k, added }) {
      const p = this.p[seat];
      const ids = p.hand.filter(id => kind(id) === k);
      if (added) {
        const m = p.melds.find(x => x.type === 'pung' && x.k === k);
        for (let i = 1; i < this.n; i++) {
          const s = (seat + i) % this.n, w = this.canWin(s, ids[0], { from: seat, robbing: true });
          if (w && w.ok) {
            await this.emit('kong', { seat, k, added });
            const a = await this.ask(s, 'claim', { from: seat, id: ids[0], win: { total: w.total }, melds: [], robbing: true });
            if (a.type === 'win') { p.hand.splice(p.hand.indexOf(ids[0]), 1); return { seat: s, id: ids[0] }; }
            this.p[s].missed = true;
          }
        }
        m.type = 'kong'; m.tiles.push(ids[0]);
      } else p.melds.push({ type: 'kong', k, open: false, tiles: ids, from: seat });
      p.hand = MJ.sortIds(p.hand.filter(id => kind(id) !== k)); p.drawn = null;
      this.interrupted = true; this.p.forEach(x => { x.ippatsu = false; });
      if (this.doraIds.length) this.doraShown = Math.min(5, this.doraShown + 1);
      await this.emit('kong', { seat, k, added });
      return null;
    }

    // ---- claiming a discard -----------------------------------------------
    claimOptions(seat, from, id) {
      const p = this.p[seat], k = kind(id), o = { from, id, win: null, blocked: '', melds: [] };
      const w = this.canWin(seat, id, { from });
      if (w && w.ok) o.win = { total: w.total }; else if (w) o.blocked = w.reason;
      if (this.rules.american) {
        if (k !== MJ.JOKER) {
          const nk = MJ.card.norm(k), same = p.hand.filter(x => MJ.card.norm(kind(x)) === nk), jk = p.hand.filter(x => kind(x) === MJ.JOKER);
          [['pung', 3], ['kong', 4], ['quint', 5]].forEach(([type, size]) => {
            const use = same.slice(0, size - 1), more = size - 1 - use.length;
            if (more <= jk.length && p.hand.length > size - 1) o.melds.push({ type, tiles: use.concat(jk.slice(0, more)) });
          });
        }
        return o;
      }
      if (p.riichi || this.left <= 0) return o;
      const same = p.hand.filter(x => kind(x) === k);
      if (same.length >= 2) o.melds.push({ type: 'pung', tiles: same.slice(0, 2) });
      if (same.length === 3) o.melds.push({ type: 'kong', tiles: same });
      if (k < 27 && seat === (from + 1) % this.n && this.rules.allowChow(this.opt, this.n)) {
        const r = k % 9, has = q => p.hand.find(x => kind(x) === q);
        for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]]) {
          if (r + a < 0 || r + b > 8) continue;
          const x = has(k + a), y = has(k + b);
          if (x != null && y != null) o.melds.push({ type: 'chow', tiles: [x, y] });
        }
      }
      return o;
    }
    async claims(from, id) {
      const jobs = [];
      for (let i = 1; i < this.n; i++) {
        const s = (from + i) % this.n, o = this.claimOptions(s, from, id);
        if (o.win || o.melds.length || o.blocked) jobs.push({ s, i, o });
      }
      // Seats with nothing to claim are never asked.
      const askable = jobs.filter(j => j.o.win || j.o.melds.length);
      const all = await this.guard(Promise.all(askable.map(j => this.agents[j.s].claim(this.viewFor(j.s), j.o))));
      let best = null;
      askable.forEach((j, x) => {
        const a = all[x];
        if (j.o.win && a.type !== 'win') this.p[j.s].missed = true;
        let rank = 0, c = null;
        if (a.type === 'win' && j.o.win) { rank = 300 - j.i; c = { type: 'win', seat: j.s }; }
        else if (a.type !== 'pass' && j.o.melds[a.index]) { const m = j.o.melds[a.index]; rank = (m.type === 'chow' ? 100 : 200) - j.i; c = { type: m.type, seat: j.s, tiles: m.tiles }; }
        if (c && (!best || rank > best.rank)) best = { rank, c };
      });
      jobs.forEach(j => { if (j.o.blocked && this.rules.riichi) this.p[j.s].missed = true; });
      return best && best.c;
    }
    applyClaim(c, from, id) {
      const p = this.p[c.seat], d = this.p[from].discards;
      d[d.length - 1].taken = true;
      for (const t of c.tiles) p.hand.splice(p.hand.indexOf(t), 1);
      const tiles = c.tiles.concat(id);
      const k = c.type === 'chow' ? Math.min(...tiles.map(kind)) : this.rules.american ? MJ.card.norm(kind(id)) : kind(id);
      p.melds.push({ type: c.type, k, open: true, tiles: c.type === 'chow' ? MJ.sortIds(tiles) : tiles, from });
      p.drawn = null; this.interrupted = true; this.p.forEach(x => { x.ippatsu = false; });
      if (c.type === 'kong' && this.doraIds.length) this.doraShown = Math.min(5, this.doraShown + 1);
      if (!p.riichi) p.missed = false;
    }

    // ---- Charleston (American-style) --------------------------------------
    async charleston() {
      const rounds = +this.opt.charleston; if (!rounds || this.n < 2) return;
      const one = this.n === 4 ? [[1, 'right'], [2, 'across'], [3, 'left']] : this.n === 3 ? [[1, 'right'], [2, 'left']] : [[1, 'across']];
      const passes = rounds === 2 ? one.concat(one.slice().reverse()) : one;
      for (let i = 0; i < passes.length; i++) {
        const [step, dir] = passes[i];
        const picks = await this.guard(Promise.all(this.p.map((p, s) => this.agents[s].charleston(this.viewFor(s), { dir, step: i + 1, of: passes.length }))));
        picks.forEach((a, s) => {
          const ok = a.ids && new Set(a.ids).size === 3 && a.ids.every(id => this.p[s].hand.includes(id) && kind(id) !== MJ.JOKER);
          if (!ok) throw new Error('Illegal Charleston pass from seat ' + s);
        });
        picks.forEach((a, s) => { this.p[s].hand = this.p[s].hand.filter(id => !a.ids.includes(id)); });
        const got = {};
        picks.forEach((a, s) => { const to = (s + step) % this.n; got[to] = a.ids; this.p[to].hand = MJ.sortIds(this.p[to].hand.concat(a.ids)); });
        await this.emit('pass', { dir, received: got });
      }
    }

    // ---- endings ----------------------------------------------------------
    finishWin(seat, id, x) {
      const ctx = this.context(seat, id, x), score = this.rules.score(ctx), deltas = this.rules.pay(ctx, score);
      const p = this.p[seat]; if (!x.self) p.hand.push(id);
      p.drawn = id; p.hand = MJ.sortIds(p.hand.filter(t => t !== id)).concat(id);
      deltas.forEach((d, s) => { this.scores[s] += d; });
      if (this.sticks) { deltas[seat] += this.sticks * 1000; this.scores[seat] += this.sticks * 1000; this.sticks = 0; }
      return { winner: seat, from: x.self ? null : x.from, self: !!x.self, id, score, deltas, draw: false, ready: [], view: this.viewFor(seat, true), turns: p.turns + (x.self ? 1 : 0) };
    }
    finishDraw() {
      const ready = this.rules.american ? [] : this.p.map((p, s) => s).filter(s => {
        const p = this.p[s];
        const size = this.rules.handSize - 3 * p.melds.length;
        return p.hand.length === size && MJ.shanten(MJ.counts(p.hand), p.melds.length, this.rules, this.opt) === 0;
      });
      const deltas = this.rules.drawPay(this.n, ready) || new Array(this.n).fill(0);
      deltas.forEach((d, s) => { this.scores[s] += d; });
      return { draw: true, winner: null, ready, deltas, view: this.viewFor(0, true), turns: this.p[0].turns };
    }
  }
  Object.assign(MJ, { Engine, CANCEL });
})();

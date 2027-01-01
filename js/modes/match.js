/* modes/match.js - the tile matching game, alone or against computer players. */
window.MJ = window.MJ || {};
MJ.modes = MJ.modes || {};
(function () {
  const { h, say, dialog } = MJ.ui, U = MJ.ui, T = MJ.TILE, BOTS = ['Mei', 'Hank', 'Rosa'];
  const flat = MJ.seatPlace(0, 0, 0, 0, 'up').quat;
  const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  /** Small picture of a layout for the menu. */
  function preview(L) {
    const xs = L.slots.map(s => s[0]), ys = L.slots.map(s => s[1]), w = Math.max(...xs) + 2, ht = Math.max(...ys) + 2, NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `-1 -4 ${w * 7 + 6} ${ht * 10 + 8}`); svg.setAttribute('aria-hidden', 'true');
    for (const [x, y, z] of L.slots) { const r = document.createElementNS(NS, 'rect'); for (const [k, v] of Object.entries({ x: x * 7 - z * 1.5, y: y * 10 - z * 2.5, width: 13, height: 19, rx: 2, fill: ['#bfe0cf', '#d9ecdf', '#edf6f0', '#fbf3d9', '#f0c24b'][z], stroke: '#0f4636', 'stroke-width': 1.2 })) r.setAttribute(k, v); svg.append(r); }
    return svg;
  }

  class Match {
    constructor(cfg) {
      this.cfg = cfg; this.stage = MJ.app.stage; this.n = +cfg.players; this.turn = 0; this.people = Math.min(this.n, +cfg.people || 1); this.shared = this.people > 1;
      this.names = this.shared ? MJ.personNames(cfg, this.people).concat(BOTS).slice(0, this.n) : ['You', ...BOTS];
      this.scores = new Array(this.n).fill(0); this.sel = null; this.hintPair = null; this.hints = 0; this.shuffles = 0; this.secs = 0;
      this.layout = MJ.layouts[cfg.layout] || MJ.layouts[MJ.app.portrait ? 'tower' : 'turtle'];
      this.m = new MJ.Matching({ layout: this.layout, flowers: cfg.flowers });
      this.stage.home = { az: 0, el: 66 }; this.stage.view = { ...this.stage.home, zoom: 1, px: 0, py: 0 };
      this.stage.trays.forEach(t => { t.visible = false; }); this.stage.rollDice(null); this.stage.showHand([]); MJ.app.setHandHeight(0);
      MJ.sound.shuffle(); this.tools(); this.draw();
      this.tick = setInterval(() => { if (!document.hidden && !this.over && !document.querySelector('dialog[open]')) { this.secs++; this.status(); } }, 1000);
      say(`${this.layout.name}, ${this.m.left} tiles. ${this.n > 1 ? 'Take turns removing pairs. ' : ''}Choose two free tiles that match.`, true); this.prompt(); if (MJ.app.keyboard) U.focusTile();
    }
    /** Is it the turn of someone at this screen? */
    get mine() { return this.turn < this.people; }
    stop() { this.dead = true; clearInterval(this.tick); U.clearOverlay(); }
    tools() {
      const l = [{ label: 'Hint', desc: 'Hint: show a matching pair', key: 'H', on: () => this.hint() }];
      if (this.n === 1) l.push({ label: 'Undo', key: 'U', on: () => this.undo() });
      l.push({ label: 'Shuffle', desc: 'Shuffle the tiles that are left', on: () => this.shuffle() }, { label: 'View', desc: 'Change the view', key: 'V', on: U.viewDialog });
      U.tools(l);
    }
    pos(t) { const c = this.center; return new THREE.Vector3((t.x - c[0]) * (T.W + .012) / 2, T.D / 2 + t.z * (T.D + .004), (t.y - c[1]) * (T.H + .012) / 2); }
    refresh() { this.draw(true); }
    relayout() { this.draw(true); }
    draw(quiet) {
      const m = this.m, all = m.t, box = f => [Math.min(...all.map(f)), Math.max(...all.map(f)) + 2], bx = box(t => t.x), by = box(t => t.y), S = this.stage;
      this.center = [(bx[0] + bx[1]) / 2 - 1, (by[0] + by[1]) / 2 - 1];
      const targets = all.map((t, i) => ({ t, i })).filter(o => !o.t.gone).map(({ t, i }) => {
        const free = m.isFree(i), picked = this.sel === i, hinted = this.hintPair && this.hintPair.includes(i), pos = this.pos(t); if (picked) pos.y += .3; else if (hinted) pos.y += .16;
        return { key: 's' + i, zone: 'match', face: MJ.kindOf[t.id], pos, quat: flat, enter: { pos: pos.clone().setY(pos.y + 6), quat: flat }, delay: quiet || this.dealt ? 0 : t.z * 160 + (t.x + t.y) * 9, tint: picked ? [.86, .5, .04, .72] : hinted ? [.16, .46, .8, .66] : U.settings.shade && !free ? [.46, .45, .47, .5] : null };
      });
      this.dealt = true;
      S.showTable(targets, { pos: new THREE.Vector3(0, 5, 14), quat: flat }, quiet && !this.removing);
      const hw = (bx[1] - bx[0]) * (T.W + .012) / 4 + .25, hd = (by[1] - by[0]) * (T.H + .012) / 4 + .3;
      S.fitPts = [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].map(([x, z]) => new THREE.Vector3(x, .2, z)).concat(new THREE.Vector3(0, 2, -hd * .6)); MJ.app.layout();
      this.overlay(); this.status(); this.seats();
    }
    overlay() {
      const m = this.m, near = i => { const t = m.t[i]; return t.z ? `layer ${t.z + 1}` : 'bottom layer'; };
      const list = m.free().sort((a, b) => m.t[a].y - m.t[b].y || m.t[a].x - m.t[b].x);
      U.overlay('match', 'Free tiles', list.map(i => ({ key: 's' + i, label: `${MJ.name(m.t[i].id)}, ${near(i)}${this.hintPair && this.hintPair.includes(i) ? ', hint' : ''}`, pressed: this.sel === i, rect: () => this.stage.screenRect('s' + i), on: () => this.choose(i) })));
    }
    status() { const e = MJ.ui.$('status'); e.textContent = `${this.layout.name} · ${this.m.left} left · ${clock(this.secs)}`; }
    seats() {
      MJ.ui.$('seats').replaceChildren(...(this.n < 2 ? [] : this.scores.map((s, i) => h('li' + (i === this.turn && !this.over ? '.turn' : ''), { 'aria-current': i === this.turn ? 'true' : null }, h('span.wind', { 'aria-hidden': 'true' }, String(i + 1)), h('span.who', {}, this.names[i]), h('span.pts', {}, `${s} points`)))));
    }
    prompt(text) {
      if (this.over) return;
      const p = this.m.pairs().length;
      if (!this.mine) return U.actions(text || `${this.names[this.turn]} is choosing a pair`);
      if (!p) return this.stuck();
      if (this.sel != null) return U.actions([MJ.faces.icon(this.m.kind(this.sel), 26), h('span', {}, `Find another ${MJ.name(this.m.t[this.sel].id)}`)], [{ label: 'Put it back', on: () => this.choose(this.sel) }]);
      U.actions(text || (this.n > 1 ? `${this.shared ? this.names[this.turn] + '\'s' : 'Your'} turn. ${p} ${p === 1 ? 'pair' : 'pairs'} open.` : `${p} ${p === 1 ? 'pair' : 'pairs'} open`));
    }
    stuck() {
      const list = [{ label: 'Shuffle', main: true, on: () => this.shuffle() }]; if (this.n === 1 && this.m.history.length) list.push({ label: 'Undo', on: () => this.undo() });
      U.actions('No matching pairs are open.', list, MJ.app.keyboard); say('No matching pairs are open. Shuffle the remaining tiles or undo.', true);
    }
    choose(i) {
      if (this.over || !this.mine) return; const m = this.m;
      if (!m.isFree(i)) { MJ.sound.no(); say(`${MJ.name(m.t[i].id)} is blocked.`); U.actions(`${MJ.name(m.t[i].id)} is blocked. Free tiles have an open left or right side and nothing on top.`); return; }
      if (this.sel === i) { this.sel = null; MJ.sound.tile(); say('Put back.'); this.draw(true); return this.prompt(); }
      if (this.sel != null && m.matches(this.sel, i)) return this.take(this.sel, i, this.turn);
      if (this.sel != null) MJ.sound.no(); else MJ.sound.tile();
      const was = this.sel; this.sel = i; say((was != null ? 'Not a match. ' : '') + `${MJ.name(m.t[i].id)} picked.`); this.draw(true); this.prompt();
    }
    take(a, b, who) {
      const m = this.m, pts = m.points(a, b), name = MJ.name(m.t[a].id); this.sel = this.hintPair = null;
      if (this.n > 1) this.scores[who] += pts;
      m.remove(a, b); MJ.sound.match(); this.draw(); say(`${this.n > 1 ? `${this.names[who]} matched` : 'Matched'} ${name}${this.n > 1 ? ` for ${pts}` : ''}. ${m.left} left.`);
      if (!m.left) return this.finish();
      if (this.n > 1) { this.turn = (this.turn + 1) % this.n; this.seats(); this.next(`${this.names[who]} took ${name} for ${pts} ${pts === 1 ? 'point' : 'points'}`); } else this.prompt();
    }
    next(text) {
      if (this.mine) setTimeout(() => { if (!this.dead && !this.over) say(`${this.shared ? this.names[this.turn] + '\'s' : 'Your'} turn.`); }, 60);
      if (!this.m.pairs().length) { this.m.reshuffle(); this.shuffles++; MJ.sound.shuffle(); this.draw(); text = 'No pairs were open, so the tiles were shuffled'; say(text); }
      this.prompt(this.mine ? `${text}. ${this.shared ? this.names[this.turn] + '\'s' : 'Your'} turn.` : `${text}. ${this.names[this.turn]} is next.`);
      if (!this.mine) setTimeout(() => {
        if (this.dead || this.over) return; const p = this.m.aiMove(this.cfg.level); if (!p) return this.next('');
        this.hintPair = p; this.draw(true); setTimeout(() => { if (!this.dead) this.take(p[0], p[1], this.turn); }, MJ.ui.pause() * 1.1);
      }, MJ.ui.pause() * 1.6);
    }
    hint() {
      if (this.over || !this.mine) return; const p = this.m.pairs(); if (!p.length) return this.stuck();
      this.hints++; this.sel = null; this.hintPair = p[this.hints % p.length]; this.draw(true); const t = `Try the two ${MJ.name(this.m.t[this.hintPair[0]].id)} tiles`;
      U.actions(t); say(t + '. They are marked as hints.'); if (MJ.app.keyboard) U.focusTile(', hint');
    }
    undo() { if (this.over || this.n > 1) return; const p = this.m.undo(); if (!p) return say('Nothing to undo.'); this.sel = this.hintPair = null; MJ.sound.tile(); this.draw(); this.prompt(); say('Pair put back.'); }
    shuffle() { if (this.over || !this.mine) return; this.m.reshuffle(); this.shuffles++; this.sel = this.hintPair = null; MJ.sound.shuffle(); this.draw(); this.prompt(); say('Tiles shuffled.'); }
    tap(hit) { if (hit && hit.key && hit.key[0] === 's') this.choose(+hit.key.slice(1)); }
    label(hit) { return hit && hit.key && hit.key[0] === 's' ? MJ.name(this.m.t[+hit.key.slice(1)].id) : ''; }
    key(k) { if (k === 'h') this.hint(); else if (k === 'u') this.undo(); else return false; return true; }
    finish() {
      this.over = true; clearInterval(this.tick); MJ.sound.win(); this.seats(); let title, body;
      if (this.n > 1) {
        const top = Math.max(...this.scores), w = this.scores.map((s, i) => [s, i]).filter(x => x[0] === top).map(x => x[1]);
        title = w.length > 1 ? 'A tie!' : w[0] === 0 && !this.shared ? 'You win!' : `${this.names[w[0]]} wins`;
        body = [h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Player'), h('th.n', { scope: 'col' }, 'Points'))), h('tbody', {}, this.scores.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0]).map(([s, i]) => h('tr', {}, h('th', { scope: 'row' }, this.names[i]), h('td.n', {}, String(s))))))];
      } else {
        const best = U.store.get('best', {}), k = this.layout.id, old = best[k], rec = !this.hints && !this.shuffles && (!old || this.secs < old); if (rec) { best[k] = this.secs; U.store.set('best', best); }
        title = 'Board cleared!'; body = [h('p.big', {}, `${this.layout.name} in ${clock(this.secs)}`), h('p', {}, `${this.hints} hints, ${this.shuffles} shuffles.`), h('p', {}, rec ? 'That is your best time on this device.' : old ? `Your best time without help is ${clock(old)}.` : 'Finish without hints or shuffles to set a best time.')];
      }
      say(title, true);
      const open = () => { const d = dialog({ title, narrow: true, id: 'result', body, foot: [h('button.main', { type: 'button', onclick: () => { d.close(); MJ.app.again(); } }, 'Play again'), h('button', { type: 'button', onclick: () => { d.close(); MJ.app.menu(); } }, 'Menu')] }); };
      U.actions(title, [{ label: 'Play again', main: true, on: () => MJ.app.again() }, { label: 'Menu', on: () => MJ.app.menu() }]); setTimeout(() => { if (!this.dead) open(); }, 700);
    }
  }

  MJ.modes.match = {
    name: 'Matching', blurb: 'Clear the stack two matching tiles at a time. Play solo, or take turns for points with friends or the computer.',
    defaults: { layout: 'auto', players: 1, people: 1, who: [], level: 'medium', flowers: 'any' },
    form(cfg, changed) {
      const dyn = h('div'), draw = () => dyn.replaceChildren(...MJ.peopleFields(cfg, changed, draw), ...(+cfg.players > 1 && cfg.people < cfg.players ? [U.radios('Computer players', 'mlevel', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], cfg.level, v => { cfg.level = v; changed(); })] : []));
      if (!MJ.layouts[cfg.layout]) cfg.layout = MJ.app.portrait ? 'tower' : 'turtle';
      const box = h('div', {}, U.radios('Layout', 'layout', Object.values(MJ.layouts).map(L => [L.id, L.name, L.note, preview(L)]), cfg.layout, v => { cfg.layout = v; changed(); }, 'cards'),
        U.radios('Players', 'mplayers', [[1, 'Solo'], [2, '2 players'], [3, '3 players'], [4, '4 players']], cfg.players, v => { cfg.players = v; draw(); changed(); }), dyn,
        U.radios('Flowers and seasons', 'flowers', [['any', 'Any flower matches any flower', 'Seasons match seasons'], ['exact', 'Exact matches only', 'Uses the eight jokers instead']], cfg.flowers, v => { cfg.flowers = v; changed(); }, 'cards'));
      draw(); return box;
    },
    start: cfg => new Match(cfg),
  };
})();

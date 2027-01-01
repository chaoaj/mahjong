/* modes/learn.js - the Learn mode: shows the lessons in js/lessons.js.
 * The coach panel does the talking. Guided hands reuse the real table. */
window.MJ = window.MJ || {};
MJ.modes = MJ.modes || {};
(function () {
  const { h, say, $ } = MJ.ui, U = MJ.ui, { LESSONS, K, stack } = MJ.lessons, kind = id => MJ.kindOf[id];
  const done = () => U.store.get('lessons', []), finish = id => { const d = done(); if (!d.includes(id)) U.store.set('lessons', d.concat(id)); };

  // ---- the coach panel ---------------------------------------------------------
  const coach = {
    /** next/back: functions, or nothing when the page waits for a move. */
    show({ t, p, step, next, back, label = 'Next', more = [] }) {
      const box = $('coach'), had = box.contains(document.activeElement) || (MJ.app.keyboard && (document.activeElement === document.body || $('play').contains(document.activeElement)));
      document.body.classList.add('coaching'); box.hidden = false; $('coachTitle').textContent = t; $('coachText').textContent = p; $('coachText').parentElement.scrollTop = 0; $('coachStep').textContent = step || ''; this.note('');
      const btn = (x, fn, text) => { x.hidden = !fn; x.onclick = fn || null; if (text) x.textContent = text; };
      btn($('coachBack'), back); btn($('coachNext'), next, label);
      $('coachMore').replaceChildren(...more.map(m => h('button', { type: 'button', onclick: m.on }, m.label)));
      const body = $('coachBody'); requestAnimationFrame(() => { if (body.scrollHeight > body.clientHeight + 1) { body.tabIndex = 0; body.setAttribute('role', 'region'); body.setAttribute('aria-labelledby', 'coachTitle'); } else ['tabindex', 'role', 'aria-labelledby'].forEach(a => body.removeAttribute(a)); }); // long text scrolls by keyboard
      say(`${t}. ${p}`, true); if (had && next && !document.querySelector('dialog[open]')) $('coachNext').focus();
    },
    /** When the coach stops talking, move keyboard players to what they can act on. */
    handOver(what) { const a = document.activeElement; if (!MJ.app.keyboard || document.querySelector('dialog[open]') || !(a === document.body || $('coach').contains(a))) return; if (what === 'claim') $('buttons').querySelector('button').focus(); else U.focusTile('just drawn'); },
    note(text) { $('coachNote').textContent = text; if (text) say(text, true); },
    hide() { $('coach').hidden = true; for (const x of [$('coachBack'), $('coachNext')]) { x.hidden = true; x.onclick = null; } document.body.classList.remove('coaching'); },
  };
  /** Page through a list, then resolve. */
  const pages = (list, count) => new Promise(res => {
    const go = i => coach.show({ t: list[i][0], p: list[i][1], step: count(i), back: i ? () => go(i - 1) : null, next: i < list.length - 1 ? () => go(i + 1) : res });
    go(0);
  });

  // ---- lessons made of pages -----------------------------------------------------
  class Steps {
    constructor(L, end) { this.L = L; this.end = end; this.stage = MJ.app.stage; MJ.app.display(); MJ.ui.$('seats').replaceChildren(); this.stage.home = { az: 0, el: 62 }; this.stage.resetView(); this.tools(); $('status').textContent = L.name; this.go(0); }
    tools() { U.tools([{ label: 'Hands', desc: 'Hands and scoring', key: 'R', on: () => MJ.reference.open('hongkong') }, { label: 'Lessons', desc: 'Lessons: choose another', on: () => MJ.app.menu() }]); }
    stop() { this.stage.showHand([]); }
    /** Page data to real tile IDs, remembering where the groups start. */
    tiles(s) {
      const used = {}, out = []; let gap = false, list = s.kinds;
      if (s.ref) { const e = MJ.reference.DATA.hongkong.parts.flatMap(p => p.list || []).find(x => x.n === s.ref); list = MJ.reference.parse(e.h).flatMap((g, i) => (i ? ['gap'] : []).concat(g.k)); }
      if (s.hand) list = s.hand.split(' ').flatMap((g, i) => (g === 'gap' ? ['gap'] : (i && !s.task && !s.hand.includes('gap') ? ['gap'] : []).concat(K(g))));
      for (const k of list || []) { if (k === 'gap') { gap = true; continue; } const ids = MJ.kindOf.map((q, i) => (q === k ? i : -1)).filter(i => i >= 0); used[k] = (used[k] || 0) + 1; out.push({ id: ids[used[k] - 1], gap }); gap = false; }
      return out;
    }
    go(i) {
      this.i = i; this.s = this.L.steps[i]; this.list = this.tiles(this.s); this.got = []; this.hintId = null; this.ok = !this.s.task; U.actions(''); this.draw(true); this.page(this.s.p);
      if (this.s.task) { if (this.s.task.ask) this.choices(); else if (MJ.app.keyboard) U.focusTile(); }
    }
    page(p) {
      const n = this.L.steps.length, i = this.i, last = i === n - 1;
      coach.show({ t: this.s.t, p, step: `Step ${i + 1} of ${n}`, back: i ? () => this.go(i - 1) : null, next: this.ok ? () => (last ? this.end() : this.go(i + 1)) : null, label: last ? 'Finish lesson' : 'Next' });
    }
    choices() {
      const T = this.s.task;
      U.actions('', T.ask.map((label, k) => ({ label, on: () => { if (k !== T.right) { MJ.sound.no(); coach.note(T.no); return; } this.solved(); } })), MJ.app.keyboard);
    }
    solved() { this.ok = true; MJ.sound.match(); U.actions(''); this.page(this.s.yes); this.draw(); }
    draw(fresh) {
      const pick = this.s.task && this.s.task.pick, S = this.stage;
      const tiles = this.list.map(({ id, gap }) => ({ key: 't' + id, face: kind(id), gap, raised: this.got.includes(id) || this.hintId === id, tint: this.got.includes(id) ? [.92, .58, .06, .7] : this.hintId === id ? [.2, .52, .88, .62] : null }));
      MJ.app.setHandHeight(S.showHand(tiles, fresh));
      U.overlay('hand', pick && !this.ok ? 'Choose from these tiles' : 'Example tiles', this.list.map(({ id }) => ({ key: 't' + id, label: MJ.name(id), pressed: pick && !this.ok ? this.got.includes(id) : null, rect: () => S.handRects.get('t' + id), on: () => this.choose(id) })));
    }
    choose(id) {
      const T = this.s.task; if (!T || !T.pick || this.ok) { say(MJ.name(id)); return; }
      const want = K(T.pick); if (this.got.includes(id)) { this.got = this.got.filter(x => x !== id); this.draw(); return; }
      if (!want.includes(kind(id))) { MJ.sound.no(); this.miss = (this.miss || 0) + 1; coach.note(`${MJ.name(id)}? ${T.no}`); return; }
      this.got.push(id); MJ.sound.tile(); coach.note('');
      if (this.got.length === want.length) this.solved(); else { this.draw(); say(`${MJ.name(id)}. ${want.length - this.got.length} to go.`); }
    }
    refresh() { this.draw(); } relayout() { this.draw(); }
    tap(x) { if (x && x.hand) this.choose(+x.key.slice(1)); }
    label(x) { return x && x.key && x.key[0] === 't' ? MJ.name(+x.key.slice(1)) : ''; }
    key(k) {
      if (k === 'r') MJ.reference.open('hongkong');
      else if (k === 'h' && this.s.task && !this.ok) { const T = this.s.task; if (T.pick) { const o = this.list.find(t => K(T.pick).includes(kind(t.id)) && !this.got.includes(t.id)); this.hintId = o.id; this.draw(); coach.note(`Try ${MJ.name(o.id)}.`); } else coach.note(`Try "${T.ask[T.right]}".`); }
      else return false; return true;
    }
  }

  // ---- a guided hand on the real table ----------------------------------------------
  class Guided extends MJ.Traditional {
    /** All lesson state travels in link, because the hand starts inside super(). */
    constructor(L, end) {
      const D = L.hand, R = MJ.rules[D.rules], beats = L.beats.slice(), total = beats.reduce((a, b) => a + (b.say ? b.say.length : 1), 0);
      const bot = s => ({ turn: async v => ({ type: 'discard', id: v.players[s].drawn }), claim: async () => ({ type: 'pass' }), charleston: async (v, o) => MJ.scriptPass(D, s, v, o) });
      super({ rules: D.rules, players: 4, level: 'easy', length: 'hand', opt: { [D.rules]: { ...MJ.defaultOptions(R), ...D.opt } } }, { lesson: { beats, total, at: 0, end, carry: '' }, bot, dealer: 0, deck: ids => stack(ids, D, 4, R.handSize, Math.random) });
    }
    count(i) { const L = this.link.lesson; return `Step ${L.at + i + 1} of ${L.total}`; }
    async tell(say1) { const L = this.link.lesson, list = say1.map(x => x.slice()); if (L.carry) { list[0][1] = `${L.carry} ${list[0][1]}`; L.carry = ''; } U.actions(''); await pages(list, i => this.count(i)); L.at += list.length; }
    async event(type, d, v) {
      if (type === 'handEnd') return this.handEnd(d.result);
      await super.event(type, d, v); if (this.dead) return;
      const b = this.link.lesson.beats[0]; if (b && b.on === type && (b.seat == null || b.seat === d.seat)) { this.link.lesson.beats.shift(); await this.tell(b.say); }
    }
    decide(seat, what, view, o) {
      const out = super.decide(seat, what, view, o), P = this.pending, L = this.link.lesson; if (!P) return out;
      const b = this.beat = L.beats.shift(), res = P.res; this.misses = 0;
      P.res = a => { if (!this.fits(a)) return this.nudge(); L.carry = b.yes || ''; L.at++; this.beat = null; coach.note(''); coach.show({ t: 'Watch the table', p: 'The other players take their turns.', step: this.count(-1) }); res(a); };
      const p = L.carry ? `${L.carry} ${b.p}` : b.p; L.carry = '';
      coach.show({ t: b.t, p, step: this.count(0) }); this.prompt(); coach.handOver(what); return out;
    }
    right(id) { return this.beat && this.beat.junk && K(this.beat.junk).includes(kind(id)); }
    fits(a) {
      const b = this.beat, o = this.pending.o; if (!b) return true;
      if (b.ask === 'charleston') return a.ids.every(i => this.right(i));
      if (b.ask === 'turn') return a.type === 'discard' && this.right(a.id) && !!a.riichi === !!b.riichi;
      return a.type === b.type && (!b.uses || K(b.uses).every(k => o.melds[a.index].tiles.map(kind).includes(k)));
    }
    nudge() { MJ.sound.no(); coach.note(this.beat.no); if (++this.misses > 1) this.point(); }
    /** Light up a tile that works. */
    point() { const P = this.pending; if (!P || !this.beat.junk) return; const id = P.view.players[this.me].hand.find(i => this.right(i) && !this.pass3.includes(i)); this.hint = id; this.draw(true); if (MJ.app.keyboard) U.focusTile(', suggested'); }
    pickTile(id) {
      const b = this.beat; if (!this.pending || !b || b.ask === 'claim') return;
      if (b.ask === 'turn' && b.riichi && !this.riichiMode) return this.nudge();
      if (!this.right(id)) return this.nudge(); coach.note(''); super.pickTile(id);
    }
    giveHint() { if (!this.beat) return say('Hints are available when it is your move.'); if (this.beat.junk) this.point(); coach.note(this.beat.no); }
    async handEnd(r) {
      const { title, body } = this.showResult(r), L = this.link.lesson, b = L.beats.shift();
      U.actions(title, [{ label: 'Show scoring', on: () => U.dialog({ title, body, id: 'result' }) }]); await this.wait(1.5); if (this.dead) return;
      await this.tell(b.say); if (!this.dead) L.end();
    }
  }

  // ---- free play with advice ------------------------------------------------------------
  class Coached extends MJ.Traditional {
    constructor(L, end) { super({ rules: 'hongkong', players: 4, level: 'easy', length: 'hand', opt: { hongkong: { ...MJ.defaultOptions(MJ.rules.hongkong), min: 1 } } }, { lesson: { end, id: L.id } }); coach.show({ t: 'Play a real hand', p: 'Nothing is arranged this time. I\'ll give advice whenever you have a decision, and you are free to ignore it. You need 1 fan to win.' }); }
    decide(seat, what, view, o) {
      const out = super.decide(seat, what, view, o), P = this.pending; if (!P) return out;
      const res = P.res; P.res = a => { coach.show({ t: 'Watch the table', p: 'Look at what each player throws away. Tiles nobody wants are safe to discard later.' }); res(a); }; this.prompt();
      if (what === 'turn') { const s = MJ.suggest(view, o), t = o.win ? 'You have a winning hand. Press Win.' : s.text; coach.show({ t: o.win ? 'You can win' : 'Your turn', p: o.blocked && !o.win ? `Your hand is complete, but it can't win yet: ${o.blocked}. ${t}` : t }); }
      else MJ.makeAI('hard').claim(view, o).then(a => { if (this.pending !== P) return; const names = { chow: 'chow', pung: 'pung', kong: 'kong' };
        coach.show({ t: 'You can claim this tile', p: a.type === 'win' ? 'It completes your hand. Press Win.' : a.type === 'pass' ? 'I would pass. Claiming it wouldn\'t bring you closer to a hand that scores, or it would show your plans too early.' : `I would claim the ${names[a.type]}. It brings you closer to a hand that scores.` }); });
      coach.handOver(what);
      return out;
    }
    handEnd(r) { finish(this.link.lesson.id); coach.show({ t: 'Hand over', p: r.draw ? 'The wall ran out. That is common, so don\'t be discouraged.' : 'Read through the scoring to see what each pattern was worth.' }); return super.handEnd(r); }
  }

  // ---- the mode -----------------------------------------------------------------------------
  class Learn {
    constructor(cfg) { this.L = LESSONS.find(l => l.id === cfg.lesson) || LESSONS[0]; MJ.app.setHandHeight(0); MJ.app.stage.rollDice(null); this.game = new (this.L.steps ? Steps : this.L.coach ? Coached : Guided)(this.L, () => this.end()); }
    end() {
      finish(this.L.id); MJ.sound.win(); const i = LESSONS.indexOf(this.L), nx = LESSONS[i + 1]; U.actions('');
      coach.show({ t: 'Lesson complete', p: nx ? `Next up: ${nx.name}. ${nx.note}` : 'You have finished every lesson.', step: `${done().length} of ${LESSONS.length} lessons done`, next: () => MJ.app.start('learn', { lesson: (nx || LESSONS[0]).id }), label: nx ? 'Next lesson' : 'Start again', more: [{ label: 'All lessons', on: () => MJ.app.menu() }] });
    }
    stop() { coach.hide(); this.game.stop(); U.clearOverlay(); }
    refresh() { this.game.refresh(); } relayout() { this.game.relayout(); } tap(x) { this.game.tap(x); } label(x) { return this.game.label(x); } key(k) { return this.game.key(k); }
  }
  MJ.modes.learn = {
    name: 'Learn', blurb: 'New to mahjong? Short lessons, then guided hands on the real table.',
    defaults: { lesson: '' }, startLabel: () => 'Start lesson',
    form(cfg, changed) {
      const d = done(); if (!LESSONS.some(l => l.id === cfg.lesson) || d.includes(cfg.lesson)) cfg.lesson = (LESSONS.find(l => !d.includes(l.id)) || LESSONS[0]).id;
      return h('div', {}, h('p.note', {}, `${d.length} of ${LESSONS.length} lessons done. Take them in order or pick any one.`), U.radios('Lessons', 'lesson', LESSONS.map((l, i) => [l.id, `${i + 1}. ${l.name}${d.includes(l.id) ? ' (done)' : ''}`, l.note]), cfg.lesson, v => { cfg.lesson = v; changed(); }, 'cards'));
    },
    start: cfg => new Learn(cfg),
  };
})();

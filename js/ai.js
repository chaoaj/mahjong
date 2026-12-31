/* ai.js - computer players.
 *
 * They only ever see viewFor(seat), the same redacted view a person gets, so
 * they cannot peek at hidden tiles.
 *   easy   - builds sets, claims eagerly, often picks a loose tile at random
 *   medium - counts useful tiles still unseen and follows one plan
 *   hard   - also weighs hand value and plays safe against dangerous hands
 */
window.MJ = window.MJ || {};
(function () {
  const kind = id => MJ.kindOf[id];

  /** How many of each kind this seat can already see. */
  function visible(v) {
    const seen = new Array(43).fill(0);
    const add = id => { seen[kind(id)]++; };
    v.players[v.me].hand.forEach(add);
    v.players.forEach(p => { p.discards.forEach(d => { if (!d.taken) add(d.id); }); p.melds.forEach(m => m.tiles.forEach(add)); });
    (v.dora || []).forEach(add);
    return seen;
  }

  /** The hand shapes worth aiming for, each with a shanten function and a rough value. */
  function plans(v, rules, level) {
    const me = v.players[v.me], melds = me.melds, need = rules.sets - melds.length, opt = v.opt;
    const c = MJ.counts(me.hand), closed = melds.every(m => !m.open), min = rules.minimum(opt), list = [];
    const valued = k => k >= 31 || k === me.wind || k === v.roundWind;
    const yaku = melds.filter(m => m.type !== 'chow' && valued(m.k)).length;
    let pairVal = 0; for (let k = 27; k < 34; k++) if (valued(k) && c[k] >= 2) pairVal++;
    const riichi = rules.id === 'riichi';
    const masked = (a, ok) => a.map((x, k) => (ok(k) ? x : 0));
    const add = (name, value, fn, keep) => list.push({ name, value, fn, keep: keep || (() => true) });

    // Plain hand
    let plain = yaku + (closed ? 1 : 0) + (pairVal && !yaku ? .6 : 0);
    if (melds.every(m => m.type === 'chow') && !riichi) plain += .8;
    if (!riichi && opt.flowers) plain += me.flowers.length ? .3 : 1;
    if (rules.id === 'taiwan' || rules.id === 'simple') plain = 5;
    add('plain', plain, a => MJ.shantenSets(a, need));
    if (melds.length === 0 && rules.sets === 4) {
      if (rules.allowSevenPairs(opt)) add('pairs', riichi ? 2 : 4, MJ.shantenSevenPairs);
      if (rules.allowOrphans(opt)) add('orphans', 13, MJ.shantenOrphans, k => MJ.isYaochu(k));
    }
    // One suit
    for (let s = 0; s < 3; s++) {
      if (melds.some(m => m.k < 27 && MJ.suitOf(m.k) !== s)) continue;
      const ok = k => k >= 27 || MJ.suitOf(k) === s;
      add('flush' + s, riichi ? (closed ? 3 : 2) : 3 + yaku, a => MJ.shantenSets(masked(a, ok), need), ok);
    }
    if (melds.every(m => m.type !== 'chow')) add('pungs', riichi ? 2 : 3 + yaku, a => MJ.shantenPungs(a, need));
    if (riichi && melds.every(m => (m.type === 'chow' ? m.k % 9 > 0 && m.k % 9 < 6 : !MJ.isYaochu(m.k)))) {
      const ok = k => !MJ.isYaochu(k);
      add('simples', 1.2, a => MJ.shantenSets(masked(a, ok), need), ok);
    }
    const slow = level === 'hard' ? .22 : level === 'medium' ? .12 : 0;
    for (const p of list) {
      p.sh = p.fn(c);
      p.score = p.sh - slow * Math.min(6, p.value) + (p.value < min ? 4 : 0);
    }
    list.sort((a, b) => a.score - b.score);
    return list;
  }

  function danger(v, k, seen) {
    // 0 = safe ... 1 = risky, against the most threatening opponent
    let worst = 0;
    v.players.forEach(p => {
      if (p.seat === v.me) return;
      const threat = p.riichi ? 1 : p.melds.filter(m => m.open).length >= 3 ? .7 : p.discards.length > 12 ? .35 : 0;
      if (!threat) return;
      let d;
      if (p.discards.some(x => kind(x.id) === k)) d = 0;
      else if (k >= 27) d = [.5, .4, .15, .02][Math.min(3, seen[k])] ;
      else {
        const r = k % 9, out = q => p.discards.some(x => kind(x.id) === q);
        d = r === 0 || r === 8 ? .45 : .8;
        if ((r >= 3 && out(k - 3)) && (r > 5 || out(k + 3))) d *= .5; else if (r < 3 && out(k + 3)) d *= .5;
      }
      worst = Math.max(worst, d * threat);
    });
    return worst;
  }

  /** Rate every discard. Returns [{id, k, sh, useful, risk, plan}] best first. */
  function rateDiscards(v, ids, level) {
    const rules = MJ.rules[v.rules], me = v.players[v.me], c = MJ.counts(me.hand), seen = visible(v);
    const list = plans(v, rules, level), plan = list[0], out = [], done = {};
    const alt = level === 'hard' && list[1] && list[1].score - plan.score < .6 ? list[1] : null;
    for (const id of ids) {
      const k = kind(id); if (done[k]) continue; done[k] = 1;
      if (k >= 34) { out.push({ id, k, sh: -9, useful: 99, risk: 0, plan }); continue; }
      c[k]--;
      out.push({ id, k, sh: plan.fn(c), alt: alt ? alt.fn(c) : 0, useful: 0, risk: level === 'hard' ? danger(v, k, seen) : 0, plan });
      c[k]++;
    }
    const best = Math.min(...out.map(o => o.sh));
    for (const o of out) {
      if (o.sh > best) continue;
      c[o.k]--;
      let u = 0;
      for (let q = 0; q < 34; q++) {
        const live = 4 - seen[q];
        if (live <= 0 || c[q] >= 4) continue;
        if (q < 27 ? !(c[q] || (q % 9 > 0 && c[q - 1]) || (q % 9 < 8 && c[q + 1]) || (q % 9 > 1 && c[q - 2]) || (q % 9 < 7 && c[q + 2])) && plan.name !== 'orphans' : !c[q] && plan.name !== 'orphans') continue;
        c[q]++; if (plan.fn(c) < o.sh) u += live; c[q]--;
      }
      c[o.k]++;
      o.useful = u;
      // Small nudges: shed lone honors first, keep dora and valued pairs.
      if (o.k >= 27 && c[o.k] === 1) o.useful += .8 - (o.k >= 31 || o.k === me.wind || o.k === v.roundWind ? .4 : 0);
      if (MJ.isTerminal(o.k)) o.useful += .2;
      if (v.dora && rules.doraOf) for (const d of v.dora) if (rules.doraOf(kind(d), v.opt.shortWall && v.n < 4) === o.k) o.useful -= 4;
    }
    const fold = level === 'hard' && best >= 2 && out.some(o => o.risk > .3);
    out.sort((a, b) => (fold ? a.risk - b.risk : 0) || a.sh - b.sh || a.alt - b.alt || (b.useful - 12 * b.risk) - (a.useful - 12 * a.risk));
    return out;
  }

  // ---- American-style ----------------------------------------------------
  function americanWeights(v, level, handIds) {
    const me = v.players[v.me], K = MJ.card, ids = handIds || me.hand, { c, j } = K.tally(ids), melds = me.melds;
    const gone = new Array(35).fill(0);
    v.players.forEach(p => { p.discards.forEach(d => { if (!d.taken) { const k = kind(d.id); if (k !== MJ.JOKER) gone[K.norm(k)]++; } }); p.melds.forEach(m => m.tiles.forEach(t => { const k = kind(t); if (k !== MJ.JOKER) gone[K.norm(k)]++; })); });
    const keep = new Array(35).fill(0); let best = 99, bestT = null;
    const cand = [];
    for (const t of K.ALL) {
      let d = K.distance(t, c, j, melds); if (d >= 99) continue;
      if (level !== 'easy' && K.impossible(t, c, j, melds, gone)) continue;
      if (level === 'hard') for (const [k, n] of t.groups) { // thin supply makes a hand slower
        const lack = n - Math.min(n, c[k]); const live = (k === K.FL ? 8 : 4) - gone[k] - c[k];
        if (lack > 0 && live < lack && n < 3) d += 2; else if (lack > 0 && n < 3) d += .35 * lack;
      }
      if (t.concealed && level !== 'easy') d += level === 'hard' ? 1.2 : .7;
      cand.push([t, d]); if (d < best) { best = d; bestT = t; }
    }
    const base = level === 'easy' ? 3 : 6;
    for (const [t, d] of cand) {
      if (d > best + 2.5) continue;
      const w = base ** -(d - best);
      for (const [k, n] of t.groups) if (c[k]) keep[k] += w * (n < 3 && c[k] <= n ? 1.3 : 1);
    }
    return { keep, best, bestT, c, j };
  }
  function americanDiscards(v, level) {
    const me = v.players[v.me], w = americanWeights(v, level), K = MJ.card;
    const spare = {}; // tiles beyond what the best hand uses are free to go
    if (w.bestT) for (const [k, n] of w.bestT.groups) spare[k] = (spare[k] || 0) + n;
    // Hard players also avoid feeding hands that opponents have half shown.
    const feed = new Array(35).fill(0);
    if (level === 'hard') v.players.forEach(p => {
      if (p.seat === v.me || p.melds.length < 2) return;
      const none = new Array(35).fill(0), open = K.ALL.filter(t => K.distance(t, none, 0, p.melds) < 99);
      for (const t of open) for (const [k, n] of t.groups) if (!p.melds.some(m => K.norm(m.k) === k)) feed[k] += (n >= 3 ? 1 : .4) * (p.melds.length - 1) / open.length;
    });
    return me.hand.map(id => {
      const k = kind(id); if (k === MJ.JOKER) return { id, k, v: 1e6 };
      const nk = K.norm(k); let val = w.keep[nk];
      if (w.bestT && w.c[nk] > (spare[nk] || 0)) val *= .5;
      return { id, k, v: val + .5 * feed[nk] };
    }).sort((a, b) => a.v - b.v);
  }

  /** Build a computer player. */
  MJ.makeAI = function (level = 'medium', rng = Math.random) {
    const rnd = p => rng() < p;
    const american = v => MJ.rules[v.rules].american;
    return {
      ai: true, level,
      async turn(v, o) {
        if (o.win) return { type: 'win' };
        if (american(v)) {
          if (o.swaps.length) return { type: 'swap', index: 0 };
          const r = americanDiscards(v, level);
          const slip = { easy: .3, medium: .1, hard: 0 }[level];
          const pick = rnd(slip) ? Math.min(r.length - 1, 1 + Math.floor(rng() * 2)) : 0;
          return { type: 'discard', id: r[r[pick].k === MJ.JOKER ? 0 : pick].id };
        }
        const me = v.players[v.me], rules = MJ.rules[v.rules];
        if (o.kongs.length) {
          for (let i = 0; i < o.kongs.length; i++) {
            const { k, added } = o.kongs[i], c = MJ.counts(me.hand);
            const plan = plans(v, rules, level)[0];
            if (plan.name === 'pairs') break;
            const before = plan.sh;
            c[k] = 0;
            const after = MJ.shantenSets(c, rules.sets - me.melds.length - (added ? 0 : 1));
            if (after <= before || (level === 'easy' && rnd(.5))) return { type: 'kong', index: i };
          }
        }
        const r = rateDiscards(v, o.discards, level);
        let pick = r[0];
        if (level === 'easy' && rnd(.3)) pick = r[Math.floor(rng() * Math.min(4, r.length))];
        if (o.riichi.length) {
          const ready = r.filter(x => o.riichi.some(id => kind(id) === x.k)).sort((a, b) => a.sh - b.sh || b.useful - a.useful);
          if (ready.length && (level !== 'easy' || rnd(.7))) {
            const best = ready[0];
            if (level !== 'hard' || best.useful > 0 || v.wall.left > 20) return { type: 'discard', id: best.id, riichi: true };
          }
        }
        return { type: 'discard', id: pick.id };
      },

      async claim(v, o) {
        if (o.win) return { type: 'win' };
        const me = v.players[v.me], rules = MJ.rules[v.rules], k = kind(o.id);
        if (american(v)) {
          const now = americanWeights(v, level).best; let best = null;
          o.melds.forEach((m, i) => {
            const left = me.hand.filter(id => !m.tiles.includes(id)), K = MJ.card, t = K.tally(left);
            const melds = me.melds.concat({ k: K.norm(k), tiles: m.tiles.concat(o.id) }); let d = 99;
            for (const h of K.ALL) d = Math.min(d, K.distance(h, t.c, t.j, melds));
            const jokers = m.tiles.filter(id => kind(id) === MJ.JOKER).length;
            if (d < now && d <= (level === 'easy' ? 6 : 5) - (me.melds.length ? 0 : jokers) && (!best || d < best.d)) best = { i, d, type: m.type };
          });
          return best ? { type: best.type, index: best.i } : { type: 'pass' };
        }
        const list = plans(v, rules, level), plan = list[0], min = rules.minimum(v.opt), c0 = MJ.counts(me.hand);
        const closed = me.melds.every(m => !m.open), valued = q => q >= 31 || q === me.wind || q === v.roundWind;
        let best = null;
        o.melds.forEach((m, i) => {
          const c = c0.slice(); m.tiles.forEach(id => { c[kind(id)]--; });
          const kk = m.type === 'chow' ? Math.min(k, ...m.tiles.map(kind)) : k;
          const nv = JSON.parse(JSON.stringify(v)), np = nv.players[v.me];
          np.hand = me.hand.filter(id => !m.tiles.includes(id));
          np.melds.push({ type: m.type, k: kk, open: true, tiles: m.tiles.concat(o.id) });
          const after = plans(nv, rules, level)[0];
          // after a claim we still discard, so compare against the best discard-ready shape
          const gain = plan.sh - after.sh;
          let ok = after.value >= min && (gain > 0 || (m.type === 'kong' && gain >= 0 && level !== 'hard'));
          if (rules.id === 'riichi' && closed && ok) ok = (m.type !== 'chow' && valued(k)) || (after.value >= 2) || (after.name === 'simples' && plan.sh >= 2 && level !== 'easy') || (level === 'easy' && after.value >= 1);
          if (rules.id === 'riichi' && plan.sh <= 1 && closed && !(m.type !== 'chow' && valued(k))) ok = false;
          if (level === 'hard' && ok && gain > 0 && after.score >= plan.score - .1) ok = false;
          if (level === 'medium' && ok && m.type === 'chow' && plan.sh > 3 && closed && rules.id === 'hongkong') ok = after.sh < plan.sh && after.value >= Math.max(1, min);
          if (level === 'easy' && rnd(.25)) ok = false;
          const s = gain + after.value * .1 + (m.type === 'pung' ? .1 : 0);
          if (ok && (!best || s > best.s)) best = { i, s, type: m.type };
        });
        return best ? { type: best.type, index: best.i } : { type: 'pass' };
      },

      async charleston(v) {
        return { ids: americanDiscards(v, level).filter(x => x.k !== MJ.JOKER).slice(0, 3).map(x => x.id) };
      },
    };
  };

  /** A suggestion for the person at the table, worked out from their own view. */
  MJ.suggest = function (v, o) {
    if (o.win) return { text: 'You can win now.' };
    if (MJ.rules[v.rules].american) {
      const r = americanDiscards(v, 'hard')[0], me = v.players[v.me], near = MJ.card.closest(me.hand.filter(x => x !== r.id), me.melds, 1)[0];
      return { id: r.id, text: `Try discarding ${MJ.name(r.id)}.` + (near ? ` Your closest hand is "${MJ.card.CARD[near.t.hand].n}", ${near.d} tile${near.d === 1 ? '' : 's'} away.` : '') };
    }
    const r = rateDiscards(v, o.discards, 'hard')[0];
    const why = { plain: 'sets and a pair', pairs: 'seven pairs', orphans: 'thirteen orphans', pungs: 'all pungs', simples: 'all simples', flush0: 'a Characters hand', flush1: 'a Dots hand', flush2: 'a Bamboo hand' }[r.plan.name];
    const away = r.sh <= 0 ? 'That leaves you ready to win' : `That leaves you ${r.sh} tile${r.sh === 1 ? '' : 's'} from ready`;
    return { id: r.id, text: `Try discarding ${MJ.name(r.id)}. ${away}, aiming for ${why}.` };
  };
  MJ.aiInternals = { plans, rateDiscards, visible };
})();

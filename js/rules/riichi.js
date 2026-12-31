/* rules/riichi.js - Japanese riichi mahjong, scored in han and fu.
 * House rules used here: open all-simples counts, one winner per discard
 * (nearest in turn order), no red fives, no abortive draws. */
(function () {
  const Y = (n, v) => ({ n, v });
  const WIND = ['East', 'South', 'West', 'North'];

  function yakuFor(ctx, d, part, f) {
    // part: index of the concealed set finished by the winning tile, or -1 for the pair
    const closed = ctx.melds.every(m => !m.open), its = [], yakuman = [];
    const sets = d.sets.map((s, i) => ({ type: s.type, k: s.k, open: false, ron: !ctx.self && i === part }))
      .concat(ctx.melds.map(m => ({ type: m.type, k: m.k, open: m.open })));
    const chows = sets.filter(s => s.type === 'chow'), pungs = sets.filter(s => s.type !== 'chow'), has = k => pungs.some(p => p.k === k);
    const valued = k => k >= 31 || k === ctx.seatWind || k === ctx.roundWind;
    let wait = 'open';
    if (part < 0) wait = 'pair';
    else {
      const s = d.sets[part];
      if (s.type === 'pung') wait = 'shanpon';
      else if (ctx.win === s.k + 1) wait = 'closed';
      else if ((ctx.win === s.k + 2 && s.k % 9 === 0) || (ctx.win === s.k && s.k % 9 === 6)) wait = 'edge';
    }
    const pinfu = closed && chows.length === 4 && !valued(d.pair) && wait === 'open';
    const hidden = pungs.filter(p => !p.open && !p.ron).length;

    // --- yakuman
    if (hidden === 4) yakuman.push('Four concealed pungs');
    const dr = [31, 32, 33].filter(has).length, wi = [27, 28, 29, 30].filter(has).length;
    if (dr === 3) yakuman.push('Great dragons');
    if (wi === 4) yakuman.push('Great winds');
    else if (wi === 3 && d.pair >= 27 && d.pair < 31) yakuman.push('Small winds');
    if (!f.suits) yakuman.push('All honors');
    if (f.suits && !f.simples && !f.honors) yakuman.push('All terminals');
    if (f.all.every((c, k) => !c || [19, 20, 21, 23, 25, 32].includes(k))) yakuman.push('All green');
    if (pungs.filter(p => p.type === 'kong').length === 4) yakuman.push('Four kongs');
    if (closed && !ctx.melds.length && f.suits === 1 && !f.honors) {
      const a = ctx.concealed.slice(ctx.concealed.findIndex(x => x) - (ctx.concealed.findIndex(x => x) % 9)).slice(0, 9);
      if (a[0] >= 3 && a[8] >= 3 && a.slice(1, 8).every(x => x)) yakuman.push('Nine gates');
    }

    // --- ordinary yaku
    if (pinfu) its.push(Y('Pinfu (all chows, open wait)', 1));
    if (!f.terminals && !f.honors) its.push(Y('All simples', 1));
    for (const k of [31, 32, 33]) if (has(k)) its.push(Y(MJ.names[k], 1));
    if (has(ctx.seatWind)) its.push(Y(`Seat wind (${WIND[ctx.seatWind - 27]})`, 1));
    if (has(ctx.roundWind)) its.push(Y(`Round wind (${WIND[ctx.roundWind - 27]})`, 1));
    if (closed) {
      const tally = {}; chows.forEach(c => tally[c.k] = (tally[c.k] || 0) + 1);
      const doubles = Object.values(tally).reduce((a, b) => a + (b >> 1), 0);
      if (doubles === 1) its.push(Y('Identical chows', 1));
      if (doubles === 2) its.push(Y('Two identical chow pairs', 3));
    }
    for (let r = 0; r < 7; r++) if ([0, 9, 18].every(b => chows.some(c => c.k === b + r))) { its.push(Y('Three-suit chow', closed ? 2 : 1)); break; }
    for (let r = 0; r < 9; r++) if ([0, 9, 18].every(b => has(b + r))) its.push(Y('Three-suit pung', 2));
    for (const b of [0, 9, 18]) if ([0, 3, 6].every(r => chows.some(c => c.k === b + r))) its.push(Y('Full straight', closed ? 2 : 1));
    const outside = s => (s.type === 'chow' ? s.k % 9 === 0 || s.k % 9 === 6 : MJ.isYaochu(s.k));
    if (!f.simples && f.honors && f.suits) its.push(Y('Terminals and honors', 2));
    else if (chows.length && sets.every(outside) && MJ.isYaochu(d.pair)) {
      its.push(f.honors ? Y('Outside hand', closed ? 2 : 1) : Y('Pure outside hand', closed ? 3 : 2));
    }
    if (pungs.length === 4) its.push(Y('All pungs', 2));
    if (hidden === 3) its.push(Y('Three concealed pungs', 2));
    if (pungs.filter(p => p.type === 'kong').length === 3) its.push(Y('Three kongs', 2));
    if (dr === 2 && d.pair >= 31) its.push(Y('Small dragons', 2));
    if (f.suits === 1) its.push(f.honors ? Y('One suit with honors', closed ? 3 : 2) : Y('Pure one suit', closed ? 6 : 5));

    // --- fu
    let fu = 20;
    if (pinfu && ctx.self) fu = 20;
    else {
      if (closed && !ctx.self) fu += 10;
      if (ctx.self) fu += 2;
      if (wait === 'closed' || wait === 'edge' || wait === 'pair') fu += 2;
      if (d.pair >= 31) fu += 2;
      if (d.pair === ctx.seatWind) fu += 2;
      if (d.pair === ctx.roundWind) fu += 2;
      for (const p of pungs) {
        let v = MJ.isYaochu(p.k) ? 4 : 2;
        if (!p.open && !p.ron) v *= 2;
        if (p.type === 'kong') v *= 4;
        fu += v;
      }
      if (fu === 20) fu = 30; // open hand with no fu
      fu = Math.ceil(fu / 10) * 10;
    }
    return { its, yakuman, fu };
  }

  /** Base points before the dealer / non-dealer split. */
  function basePoints(han, fu, yakuman) {
    if (yakuman) return [8000 * yakuman, yakuman > 1 ? `${yakuman}x Yakuman` : 'Yakuman'];
    if (han >= 13) return [8000, 'Counted yakuman'];
    if (han >= 11) return [6000, 'Sanbaiman'];
    if (han >= 8) return [4000, 'Baiman'];
    if (han >= 6) return [3000, 'Haneman'];
    const b = fu * 2 ** (2 + han);
    if (han >= 5 || b >= 2000) return [2000, 'Mangan'];
    return [b, ''];
  }
  const up = x => Math.ceil(x / 100) * 100;

  MJ.addRules({
    id: 'riichi',
    name: 'Japanese riichi',
    blurb: 'Declare riichi, chase dora, and never win on a tile you threw away.',
    startScore: 25000,
    unit: 'han',
    riichi: true,
    options: [
      { id: 'dora', label: 'Dora bonus tiles', type: 'check', def: true },
      { id: 'furiten', label: 'Furiten (no winning on your own discards)', type: 'check', def: true },
      MJ.shortWallOption,
    ],
    learn: [
      'Four sets and a pair wins, but only with at least one yaku (a scoring pattern).',
      'The easiest yaku is riichi: with a closed hand one tile from winning, press Riichi and bet 1,000 points. Your hand then locks.',
      'Other common yaku: all simples (no 1s, 9s or honors), a pung of dragons, your seat wind or the round wind.',
      'Each dora is worth 1 han. The dora is the tile after the one turned up in the wall.',
      'Furiten: if any tile you wait for is in your own discards, you can only win by self-draw.',
    ],
    allowSevenPairs: () => true,
    allowOrphans: () => true,
    allowChow: (o, n) => n !== 3,
    reserve: () => 14,
    minimum: () => 1,
    dealerStays: (r, dealer) => (r.draw ? r.ready.includes(dealer) : r.winner === dealer),
    drawPay(n, ready) {
      const t = ready.length; if (!t || t === n || n === 1) return null;
      const pot = (n - 1) * 1000;
      return Array.from({ length: n }, (_, s) => (ready.includes(s) ? pot / t : -pot / (n - t)));
    },
    /** The dora named by an indicator tile. */
    doraOf(k, short) {
      if (k < 27) {
        if (short && k < 9) return k === 0 ? 8 : 0;
        return k - (k % 9) + ((k % 9) + 1) % 9;
      }
      return k < 31 ? 27 + ((k - 26) % 4) : 31 + ((k - 30) % 3);
    },
    score(ctx) {
      const f = MJ.analyse(ctx), closed = ctx.melds.every(m => !m.open), extra = [], need = 4 - ctx.melds.length;
      if (ctx.doubleRiichi) extra.push(Y('Double riichi', 2)); else if (ctx.riichi) extra.push(Y('Riichi', 1));
      if (ctx.ippatsu) extra.push(Y('One-shot (ippatsu)', 1));
      if (closed && ctx.self) extra.push(Y('Concealed self-draw', 1));
      if (ctx.lastTile) extra.push(Y(ctx.self ? 'Last tile from the wall' : 'Last discard', 1));
      if (ctx.replacement) extra.push(Y('Win on a replacement tile', 1));
      if (ctx.robbing) extra.push(Y('Robbing a kong', 1));
      const cands = [];
      if (!ctx.melds.length && MJ.shantenOrphans(ctx.concealed) === -1) cands.push({ its: [], yakuman: ['Thirteen orphans'], fu: 30 });
      if (!ctx.melds.length && MJ.shantenSevenPairs(ctx.concealed) === -1) {
        const its = [Y('Seven pairs', 2)], ym = [];
        if (!f.terminals && !f.honors) its.push(Y('All simples', 1));
        if (!f.suits) ym.push('All honors');
        else if (!f.simples) its.push(Y('Terminals and honors', 2));
        if (f.suits === 1) its.push(f.honors ? Y('One suit with honors', 3) : Y('Pure one suit', 6));
        cands.push({ its, yakuman: ym, fu: 25 });
      }
      for (const d of MJ.decompose(ctx.concealed, need)) {
        if (d.pair === ctx.win) cands.push(yakuFor(ctx, d, -1, f));
        d.sets.forEach((s, i) => {
          if (s.type === 'chow' ? ctx.win < 27 && ctx.win >= s.k && ctx.win <= s.k + 2 : s.k === ctx.win) cands.push(yakuFor(ctx, d, i, f));
        });
      }
      if (!cands.length) return { ok: false, total: 0, items: [], reason: 'Not a complete hand' };
      let best = null;
      for (const c of cands) {
        if (ctx.heavenly) c.yakuman = c.yakuman.concat('Won on the first turn');
        c.han = c.its.concat(extra).reduce((a, b) => a + b.v, 0);
        c.ym = c.yakuman.length;
        c.base = basePoints(c.han, c.fu, c.ym)[0];
        if (!best || c.base > best.base || (c.base === best.base && c.han > best.han)) best = c;
      }
      if (best.ym) return { ok: true, yakuman: best.ym, total: 13 * best.ym, fu: best.fu, items: best.yakuman.map(n => Y(n, 13)), base: best.base, label: 'Yakuman' };
      const items = best.its.concat(extra);
      if (!items.length) return { ok: false, total: 0, items: [], reason: 'Complete, but it has no yaku' };
      let han = best.han;
      const add = (list, n) => { const v = (list || []).reduce((a, k) => a + ctx.dora(k, f.all, ctx), 0); if (v) { items.push(Y(n, v)); han += v; } };
      if (ctx.dora) { add(ctx.doraKinds, 'Dora'); if (ctx.riichi || ctx.doubleRiichi) add(ctx.uraKinds, 'Hidden dora'); }
      const [base, label] = basePoints(han, best.fu, 0);
      return { ok: true, total: han, fu: best.fu, items, base, label };
    },
    pay(ctx, res) {
      const d = new Array(ctx.n).fill(0), isD = ctx.winner === ctx.dealer;
      const move = (s, v) => { d[s] -= v; d[ctx.winner] += v; };
      if (ctx.self && ctx.n !== 2) {
        for (let s = 0; s < ctx.n; s++) if (s !== ctx.winner) move(s, up(res.base * (isD || s === ctx.dealer ? 2 : 1)) + 100 * ctx.repeat);
      } else {
        const s = ctx.self ? (ctx.winner + 1) % ctx.n : ctx.from;
        if (ctx.n > 1) move(s, up(res.base * (isD ? 6 : 4)) + 300 * ctx.repeat);
      }
      return d;
    },
  });
  MJ.riichiInternals = { basePoints };
})();

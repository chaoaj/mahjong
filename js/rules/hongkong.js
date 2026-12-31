/* rules/hongkong.js - Hong Kong (Cantonese) old style, scored in fan. */
(function () {
  const BASE = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384];
  MJ.addRules({
    id: 'hongkong',
    name: 'Hong Kong',
    blurb: 'The classic home game. Score fan for patterns like all pungs or one suit.',
    startScore: 500,
    options: [
      { id: 'min', label: 'Smallest hand that can win', type: 'select', def: 1, choices: [[0, '0 fan (any hand)'], [1, '1 fan'], [3, '3 fan (common in Hong Kong)']] },
      { id: 'limit', label: 'Scoring limit', type: 'select', def: 10, choices: [[8, '8 fan'], [10, '10 fan'], [13, '13 fan']] },
      { id: 'flowers', label: 'Play with flowers and seasons', type: 'check', def: true },
      { id: 'pairs', label: 'Seven pairs wins (4 fan)', type: 'check', def: true },
      { id: 'share', label: 'Everyone pays when a discard wins', type: 'check', def: false, help: 'Off: only the discarder pays.' },
      MJ.shortWallOption,
    ],
    learn: [
      'Four sets and a pair wins if it scores enough fan.',
      '1 fan: self-draw, concealed hand, all chows, dragon pung, your seat wind, the round wind, no flowers, or your own flower.',
      '3 fan: all pungs, or one suit plus honors.',
      '7 fan: pure one suit. 8 fan: three dragon pungs. 13 fan: thirteen orphans.',
      'Each extra fan roughly doubles the payment.',
      'Flowers are set aside when drawn and replaced from the back of the wall.',
    ],
    usesFlowers: o => o.flowers,
    allowSevenPairs: o => o.pairs,
    allowOrphans: () => true,
    minimum: o => +o.min,
    score(ctx) {
      const o = ctx.opt, f = MJ.analyse(ctx), closed = ctx.melds.every(m => !m.open);
      const bonus = [];
      if (ctx.self) bonus.push(['Self-draw', 1]);
      if (closed && !ctx.self) bonus.push(['Concealed hand', 1]);
      if (ctx.robbing) bonus.push(['Robbing a kong', 1]);
      if (ctx.lastTile) bonus.push(['Last tile', 1]);
      if (ctx.replacement) bonus.push(['Win on a replacement tile', 1]);
      if (o.flowers) {
        const seat = ctx.seatWind - 27;
        if (!ctx.flowers.length) bonus.push(['No flowers', 1]);
        if (ctx.flowers.includes(34 + seat)) bonus.push(['Own flower', 1]);
        if (ctx.flowers.includes(38 + seat)) bonus.push(['Own season', 1]);
        if ([34, 35, 36, 37].every(k => ctx.flowers.includes(k))) bonus.push(['All four flowers', 2]);
        if ([38, 39, 40, 41].every(k => ctx.flowers.includes(k))) bonus.push(['All four seasons', 2]);
      }
      const shapes = [];
      const need = 4 - ctx.melds.length;
      if (!ctx.melds.length && MJ.shantenOrphans(ctx.concealed) === -1) shapes.push([['Thirteen orphans', 13]]);
      const flush = it => {
        if (!f.suits) it.push(['All honors', 10]);
        else if (f.suits === 1) it.push(f.honors ? ['One suit with honors', 3] : ['Pure one suit', 7]);
      };
      if (!ctx.melds.length && o.pairs && MJ.shantenSevenPairs(ctx.concealed) === -1) { const it = [['Seven pairs', 4]]; flush(it); shapes.push(it); }
      for (const d of MJ.decompose(ctx.concealed, need)) {
        const it = [], sets = d.sets.concat(ctx.melds), pungs = sets.filter(s => s.type !== 'chow'), has = k => pungs.some(p => p.k === k);
        const dr = [31, 32, 33].filter(has).length, wi = [27, 28, 29, 30].filter(has).length;
        if (!pungs.length) it.push(['All chows', 1]);
        if (pungs.length === 4) {
          if (sets.every(s => s.type === 'kong')) it.push(['Four kongs', 13]);
          else if (closed && ctx.self) it.push(['Four concealed pungs', 8]);
          else it.push(['All pungs', 3]);
        }
        flush(it);
        if (f.suits === 1 && !f.honors && closed && nine(ctx.concealed)) it.push(['Nine gates', 10]);
        if (f.suits && !f.simples && !f.honors) it.push(['All terminals', 10]);
        else if (f.suits && !f.simples) it.push(['Terminals and honors', 1]);
        if (dr === 3) it.push(['Great dragons', 8]);
        else if (dr === 2 && d.pair >= 31) it.push(['Small dragons', 5]);
        else for (const k of [31, 32, 33]) if (has(k)) it.push([MJ.names[k] + ' pung', 1]);
        if (wi === 4) it.push(['Great winds', 13]);
        else if (wi === 3 && d.pair >= 27 && d.pair < 31) it.push(['Small winds', 6]);
        else {
          if (has(ctx.seatWind)) it.push(['Seat wind pung', 1]);
          if (has(ctx.roundWind)) it.push(['Round wind pung', 1]);
        }
        shapes.push(it);
      }
      if (!shapes.length) return { ok: false, total: 0, items: [], reason: 'Not a complete hand' };
      const sum = l => l.reduce((a, b) => a + b[1], 0);
      const best = shapes.sort((a, b) => sum(b) - sum(a))[0].concat(bonus);
      if (ctx.heavenly) best.push(['Won on the first turn', 13]);
      const raw = sum(best), total = Math.min(raw, +o.limit), items = best.map(([n, v]) => ({ n, v }));
      if (!items.length) items.push({ n: 'Chicken hand', v: 0 });
      return { ok: raw >= +o.min, raw, total, items, reason: raw < +o.min ? `Only ${raw} fan; this table needs ${o.min}` : '' };
    },
    unit: 'fan',
    pay(ctx, res) {
      const v = BASE[Math.min(13, res.total)];
      return MJ.payOut(ctx, v, ctx.opt.share ? { discarderMul: 2, othersMul: 1, selfMul: 2 } : { discarderMul: 2, selfMul: 1 });
    },
  });
  function nine(c) {
    for (let s = 0; s < 3; s++) {
      const a = c.slice(s * 9, s * 9 + 9);
      if (a.reduce((x, y) => x + y, 0) === 14 && a[0] >= 3 && a[8] >= 3 && a.slice(1, 8).every(x => x >= 1)) return true;
    }
    return false;
  }
})();

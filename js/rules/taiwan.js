/* rules/taiwan.js - Taiwanese 16-tile mahjong, scored in tai. */
MJ.addRules({
  id: 'taiwan',
  name: 'Taiwanese 16-tile',
  blurb: 'Bigger hands: five sets and a pair. Low minimum, lots of small bonuses.',
  sets: 5,
  handSize: 16,
  startScore: 200,
  unit: 'tai',
  options: [
    { id: 'flowers', label: 'Play with flowers and seasons', type: 'check', def: true },
    { id: 'base', label: 'Base payment', type: 'select', def: 3, choices: [[1, '1 + tai'], [3, '3 + tai'], [5, '5 + tai']] },
    { id: 'dealer', label: 'Dealer bonus', type: 'check', def: true, help: 'Adds 1 tai when the dealer wins or pays, plus 2 for each repeat.' },
    MJ.shortWallOption,
  ],
  learn: [
    'Hold 16 tiles. Win with five sets and a pair (17 tiles).',
    'Any complete hand can win. Tai are bonuses added to a base payment.',
    '1 tai: self-draw, concealed hand, dragon pung, seat or round wind, own flower, single wait.',
    '4 tai: all pungs, or one suit plus honors. 8 tai: pure one suit.',
    'Only the discarder pays. On a self-draw, everyone pays.',
  ],
  usesFlowers: o => o.flowers,
  reserve: () => 16,
  score(ctx) {
    const o = ctx.opt, f = MJ.analyse(ctx), closed = ctx.melds.every(m => !m.open), seat = ctx.seatWind - 27;
    const bonus = [];
    if (closed && ctx.self) bonus.push(['Concealed self-draw', 3]);
    else if (closed) bonus.push(['Concealed hand', 1]);
    else if (ctx.self) bonus.push(['Self-draw', 1]);
    if (ctx.robbing) bonus.push(['Robbing a kong', 1]);
    if (ctx.lastTile) bonus.push(['Last tile', 1]);
    if (ctx.replacement) bonus.push(['Win on a replacement tile', 1]);
    if (o.flowers) {
      if (ctx.flowers.includes(34 + seat)) bonus.push(['Own flower', 1]);
      if (ctx.flowers.includes(38 + seat)) bonus.push(['Own season', 1]);
      if ([34, 35, 36, 37].every(k => ctx.flowers.includes(k))) bonus.push(['All four flowers', 2]);
      if ([38, 39, 40, 41].every(k => ctx.flowers.includes(k))) bonus.push(['All four seasons', 2]);
    }
    if (ctx.heavenly) bonus.push(['Won on the first turn', 16]);
    const c = ctx.concealed.slice(); c[ctx.win]--;
    let nWaits = 0;
    for (let k = 0; k < 34; k++) if (c[k] < 4) { c[k]++; if (MJ.shantenSets(c, 5 - ctx.melds.length) === -1) nWaits++; c[k]--; }
    if (nWaits === 1) bonus.push(['Single wait', 1]);
    if (!ctx.self && ctx.melds.length === 5 && ctx.melds.every(m => m.open)) bonus.push(['Everything claimed', 2]);
    let best = null; const sum = l => l.reduce((a, b) => a + b[1], 0);
    for (const d of MJ.decompose(ctx.concealed, 5 - ctx.melds.length)) {
      const it = [], sets = d.sets.concat(ctx.melds), pungs = sets.filter(s => s.type !== 'chow'), has = k => pungs.some(p => p.k === k);
      if (!pungs.length && !f.honors && !ctx.flowers.length && nWaits > 1 && !ctx.self) it.push(['All chows', 2]);
      if (pungs.length === 5) it.push(['All pungs', 4]);
      if (!f.suits) it.push(['All honors', 16]);
      else if (f.suits === 1) it.push(f.honors ? ['One suit with honors', 4] : ['Pure one suit', 8]);
      const inChow = d.sets.some(s => s.type === 'chow' && ctx.win >= s.k && ctx.win <= s.k + 2 && ctx.win < 27) || d.pair === ctx.win;
      const hidden = d.sets.filter(s => s.type === 'pung' && (ctx.self || s.k !== ctx.win || inChow)).length + ctx.melds.filter(m => !m.open).length;
      if (hidden === 3) it.push(['Three concealed pungs', 2]);
      if (hidden === 4) it.push(['Four concealed pungs', 5]);
      if (hidden === 5) it.push(['Five concealed pungs', 8]);
      const dr = [31, 32, 33].filter(has).length, wi = [27, 28, 29, 30].filter(has).length;
      if (dr === 3) it.push(['Great dragons', 8]);
      else if (dr === 2 && d.pair >= 31) it.push(['Small dragons', 4]);
      else for (const k of [31, 32, 33]) if (has(k)) it.push([MJ.names[k] + ' pung', 1]);
      if (wi === 4) it.push(['Great winds', 16]);
      else if (wi === 3 && d.pair >= 27 && d.pair < 31) it.push(['Small winds', 8]);
      else {
        if (has(ctx.seatWind)) it.push(['Seat wind pung', 1]);
        if (has(ctx.roundWind)) it.push(['Round wind pung', 1]);
      }
      if (!best || sum(it) > sum(best)) best = it;
    }
    if (!best) return { ok: false, total: 0, items: [], reason: 'Not a complete hand' };
    const items = best.concat(bonus).map(([n, v]) => ({ n, v }));
    if (!items.length) items.push({ n: 'Plain hand', v: 0 });
    return { ok: true, total: items.reduce((a, b) => a + b.v, 0), items };
  },
  pay(ctx, res) {
    const d = new Array(ctx.n).fill(0);
    for (let s = 0; s < ctx.n; s++) {
      if (s === ctx.winner || (!ctx.self && s !== ctx.from)) continue;
      let v = +ctx.opt.base + res.total;
      if (ctx.opt.dealer && (s === ctx.dealer || ctx.winner === ctx.dealer)) v += 1 + 2 * ctx.repeat;
      d[s] -= v; d[ctx.winner] += v;
    }
    return d;
  },
});

/* rules/common.js - registry and helpers shared by every rule set.
 *
 * TO ADD A RULE SET: copy rules/simple.js, change the values, call
 * MJ.addRules({...}), and add a <script> tag in index.html. The menus,
 * the table, and the computer players pick it up from the registry.
 */
window.MJ = window.MJ || {};
(function () {
  MJ.rules = {};
  const defaults = {
    players: [1, 2, 3, 4],
    sets: 4,               // sets needed besides the pair
    handSize: 13,
    startScore: 0,
    unit: 'points',
    options: [],
    learn: [],
    usesFlowers: () => false,
    allowChow: () => true,
    allowSevenPairs: () => false,
    allowOrphans: () => false,
    reserve: () => 0,      // tiles at the end of the wall that are never drawn
    minimum: () => 0,
    dealerStays: (r, dealer) => r.draw || r.winner === dealer,
    drawPay: () => null,
  };
  MJ.addRules = r => { MJ.rules[r.id] = Object.assign({}, defaults, r); };

  /** Starting option values for a rule set. */
  MJ.defaultOptions = r => Object.fromEntries(r.options.map(o => [o.id, o.def]));

  /** The tiles used at this table. Two and three players may drop a suit. */
  MJ.tileset = (rules, opt, n) => {
    const out = [];
    for (let id = 0; id < 152; id++) {
      const k = MJ.kindOf[id];
      if (k === MJ.JOKER && !rules.jokers) continue;
      if (MJ.isFlower(k) && !rules.usesFlowers(opt)) continue;
      if (opt.shortWall && n < 4 && !rules.american) {
        if (rules.id === 'riichi') { if (k >= 1 && k <= 7) continue; }   // keep 1 and 9 of Characters
        else if (k < 9) continue;
      }
      out.push(id);
    }
    return out;
  };

  /** Facts about a complete hand that most scoring lists need. */
  MJ.analyse = ctx => {
    const all = ctx.concealed.slice();
    for (const m of ctx.melds) {
      if (m.type === 'chow') { all[m.k]++; all[m.k + 1]++; all[m.k + 2]++; } else all[m.k] += 3;
    }
    const suits = new Set(); let honors = false, simples = false, terminals = false;
    for (let k = 0; k < 34; k++) if (all[k]) {
      if (k < 27) { suits.add(MJ.suitOf(k)); if (MJ.isTerminal(k)) terminals = true; else simples = true; } else honors = true;
    }
    return { all, suits: suits.size, honors, simples, terminals };
  };

  /** Standard payout: the discarder pays, or everyone pays on a self-draw. */
  MJ.payOut = (ctx, value, { discarderMul = 1, othersMul = 0, selfMul = 1, dealerMul = 1 } = {}) => {
    const d = new Array(ctx.n).fill(0);
    for (let s = 0; s < ctx.n; s++) {
      if (s === ctx.winner) continue;
      let v = value * (ctx.self ? selfMul : s === ctx.from ? discarderMul : othersMul);
      if (dealerMul !== 1 && (ctx.winner === ctx.dealer || s === ctx.dealer)) v *= dealerMul;
      d[s] -= v; d[ctx.winner] += v;
    }
    return d;
  };

  MJ.shortWallOption = {
    id: 'shortWall', label: 'Shorter wall for 2 or 3 players', type: 'check', def: true,
    help: 'Leaves out the Characters suit so hands come together at a normal pace.',
  };
})();

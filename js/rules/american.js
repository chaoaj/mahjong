/* rules/american.js - American-style play with 8 jokers and a hand card.
 *
 * The yearly National Mah Jongg League card is copyrighted, so this file ships
 * an ORIGINAL practice card. Edit CARD to add your own hands.
 *
 * Each hand is a list of groups that adds up to 14 tiles:
 *   digits 1-9 + suit letter   '222a' = three 2s in suit a (a, b, c = different suits)
 *   x y z w v  + suit letter   consecutive numbers: x, x+1, x+2, x+3, x+4
 *   D + suit letter            the dragon that goes with that suit
 *                              (Characters = Red, Bamboo = Green, Dots = White)
 *   E S W N, F                 winds, any flower or season
 */
(function () {
  const CARD = [
    { s: 'Runs', n: 'Four in a row', g: 'xxxa yyyya zzza wwwwa', v: 25 },
    { s: 'Runs', n: 'Three-suit staircase', g: 'FF xxxxa yyyyb zzzzc', v: 25 },
    { s: 'Runs', n: 'Split run', g: 'FFF xxxa yyya zzzb wwb', v: 30 },
    { s: 'Runs', n: 'Bookends', g: 'FF xxxxa yya zza wwwwa', v: 30 },
    { s: 'Runs', n: 'Long run', g: 'xxxa yyya zzza wwwa vva', v: 30, c: true },
    { s: 'Runs', n: 'Echo', g: 'FF xxxa yyya xxxb yyyb', v: 30, c: true },
    { s: 'Evens and odds', n: 'Evens', g: 'FF 222a 44a 666a 8888a', v: 25 },
    { s: 'Evens and odds', n: 'Two-suit evens', g: '2222a 4444b 666a 888b', v: 30 },
    { s: 'Evens and odds', n: 'Odds', g: 'FF 111a 33a 555a 7777a', v: 25 },
    { s: 'Evens and odds', n: 'High odds', g: '333a 555a 777b 99999b', v: 40 },
    { s: 'Evens and odds', n: 'Ends and dragons', g: 'FF 1111a DDa 9999b DDb', v: 30 },
    { s: 'Winds and dragons', n: 'All around', g: 'FF EEE SSS WWW NNN', v: 25 },
    { s: 'Winds and dragons', n: 'Three dragons', g: 'FF DDDDa DDDDb DDDDc', v: 30 },
    { s: 'Winds and dragons', n: 'East meets west', g: 'EEE WWW DDDDa DDDDb', v: 30 },
    { s: 'Winds and dragons', n: 'North and south', g: 'NNNN SSSS xxxa DDDa', v: 30 },
    { s: 'Winds and dragons', n: 'Compass', g: 'N E W S xxxa xxxb DDDDc', v: 35 },
    { s: 'Same number', n: 'Triplets of kongs', g: 'FF xxxxa xxxxb xxxxc', v: 25 },
    { s: 'Same number', n: 'Number and dragons', g: 'xxxa xxxb DDDDa DDDDb', v: 30 },
    { s: 'Same number', n: 'Flower bed', g: 'FFFF xxxxa xxb xxxxc', v: 30 },
    { s: 'Quints (five alike)', n: 'Twin quints', g: 'xxxxxa yyyya xxxxxb', v: 45 },
    { s: 'Quints (five alike)', n: 'Dragon garden', g: 'FFFFF xxxxa DDDDDa', v: 45 },
    { s: 'Pairs', n: 'Double run of pairs', g: 'FF xxa yya zza xxb yyb zzb', v: 50, c: true },
    { s: 'Pairs', n: 'Winds and dragons in pairs', g: 'EE SS WW NN DDa DDb DDc', v: 50, c: true },
    { s: 'Pairs', n: 'Odd pairs', g: 'FF 11a 33a 55a 77a 99a DDa', v: 50, c: true },
  ];
  const FL = 34; // every flower and season counts as one kind here
  const norm = k => (k >= 34 && k < 42 ? FL : k);
  const DRAGON = [31, 33, 32]; // Characters-Red, Dots-White, Bamboo-Green
  const HON = { E: 27, S: 28, W: 29, N: 30, F: FL };
  const RUN = 'xyzwv';

  function expand(h, hi) {
    const toks = h.g.split(' ').map(t => {
      const last = t[t.length - 1], suited = 'abc'.includes(last);
      const body = suited ? t.slice(0, -1) : t;
      return { ch: body[0], count: body.length, suit: suited ? last : null };
    });
    const letters = [...new Set(toks.map(t => t.suit).filter(Boolean))];
    const span = Math.max(-1, ...toks.map(t => RUN.indexOf(t.ch)));
    const xs = span < 0 ? [1] : Array.from({ length: 9 - span }, (_, i) => i + 1);
    const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    const seen = new Set(), out = [];
    for (const x of xs) for (const p of perms) {
      const suit = l => p['abc'.indexOf(l)];
      const groups = toks.map(t => {
        if (!t.suit) return [HON[t.ch], t.count];
        if (t.ch === 'D') return [DRAGON[suit(t.suit)], t.count];
        const r = RUN.includes(t.ch) ? x + RUN.indexOf(t.ch) : +t.ch;
        return [suit(t.suit) * 9 + r - 1, t.count];
      });
      const key = groups.map(g => g.join(':')).sort().join(' ');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ hand: hi, groups, concealed: !!h.c, value: h.v });
    }
    return out;
  }
  const ALL = CARD.flatMap(expand);
  CARD.forEach(h => {
    const n = h.g.split(' ').reduce((a, t) => a + t.length - ('abc'.includes(t[t.length - 1]) ? 1 : 0), 0);
    if (n !== 14) throw new Error('Hand card line is not 14 tiles: ' + h.n);
  });

  function tally(ids) {
    const c = new Array(35).fill(0); let j = 0;
    for (const id of ids) { const k = MJ.kindOf[id]; if (k === MJ.JOKER) j++; else c[norm(k)]++; }
    return { c, j };
  }
  /** Tiles still needed for one exact hand, or 99 when the exposed melds rule it out. */
  function distance(t, c, j, melds) {
    if (melds.length && t.concealed) return 99;
    let used = 0, hard = 0, soft = 0;
    if (melds.length) {
      for (const m of melds) {
        const i = t.groups.findIndex((g, gi) => !(used >> gi & 1) && g[0] === norm(m.k) && g[1] === m.tiles.length);
        if (i < 0) return 99;
        used |= 1 << i;
      }
    }
    for (let i = 0; i < t.groups.length; i++) {
      if (used >> i & 1) continue;
      const g = t.groups[i], lack = g[1] - Math.min(g[1], c[g[0]]);
      if (g[1] >= 3) soft += lack; else hard += lack;
    }
    return hard + Math.max(0, soft - j);
  }
  /** Closest hands on the card: [{t, d}] sorted by distance then value. */
  function closest(ids, melds, limit = 6, dead = null) {
    const { c, j } = tally(ids), best = new Map();
    for (const t of ALL) {
      const d = distance(t, c, j, melds);
      if (d >= 99) continue;
      if (dead && impossible(t, c, j, melds, dead)) continue;
      const b = best.get(t.hand);
      if (!b || d < b.d) best.set(t.hand, { t, d });
    }
    return [...best.values()].sort((a, b) => a.d - b.d || b.t.value - a.t.value).slice(0, limit);
  }
  /** True when pairs or singles this hand needs are already out of play. */
  function impossible(t, c, j, melds, dead) {
    return t.groups.some(([k, n]) => n < 3 && c[k] < n && (k === FL ? 8 : 4) - dead[k] < n && !melds.some(m => norm(m.k) === k));
  }

  MJ.addRules({
    id: 'american',
    name: 'American-style with jokers',
    blurb: 'Uses all 152 tiles. Pass tiles in the Charleston, then match a hand on the card.',
    american: true,
    jokers: true,
    options: [
      { id: 'charleston', label: 'Charleston (pass 3 tiles before play)', type: 'select', def: 1, choices: [[0, 'Skip it'], [1, 'One round of passes'], [2, 'Two rounds of passes']] },
      { id: 'double', label: 'Double pay for winning without jokers', type: 'check', def: true },
    ],
    learn: [
      'Win by matching one 14-tile hand on the hand card. Open the card at any time.',
      'Jokers stand in for any tile in a group of 3 or more, never in a pair or single.',
      'Claim a discard only to finish a group of 3, 4 or 5. There are no chows.',
      'Hands marked Concealed must be built without claiming, except for the winning tile.',
      'On your turn you may trade a real tile for a joker showing in any player\'s group.',
      'The discarder pays double. On a self-draw, everyone pays double.',
      'This card is original to this game. It is not the National Mah Jongg League card.',
    ],
    usesFlowers: () => true,
    allowChow: () => false,
    score(ctx) {
      const { c, j } = tally(ctx.handIds);
      let best = null;
      for (const t of ALL) if (distance(t, c, j, ctx.melds) === 0 && (!best || t.value > best.value)) best = t;
      if (!best) return { ok: false, total: 0, items: [], reason: 'Does not match a hand on the card' };
      const h = CARD[best.hand], items = [{ n: `${h.s}: ${h.n}`, v: best.value }];
      const jokers = j + ctx.melds.reduce((a, m) => a + m.tiles.filter(id => MJ.kindOf[id] === MJ.JOKER).length, 0);
      let total = best.value;
      if (ctx.opt.double && !jokers && h.s !== 'Pairs') { items.push({ n: 'No jokers (double)', v: best.value }); total *= 2; }
      return { ok: true, total, items };
    },
    unit: 'points',
    pay: (ctx, res) => MJ.payOut(ctx, res.total, { discarderMul: 2, othersMul: 1, selfMul: 2 }),
    dealerStays: () => false,
  });
  MJ.card = { CARD, ALL, FL, norm, tally, distance, closest, impossible };
})();

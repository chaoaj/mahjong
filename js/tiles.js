/* tiles.js - what the 152 tiles in the box are.
 *
 * A tile KIND is a number:
 *   0-8   Characters 1-9     9-17  Dots 1-9     18-26 Bamboo 1-9
 *   27-30 East South West North                 31-33 Red, Green, White Dragon
 *   34-37 Flowers 1-4        38-41 Seasons 1-4  42    Joker
 *
 * A tile ID (0-151) is one physical tile. MJ.kindOf[id] gives its kind.
 */
window.MJ = window.MJ || {};
(function () {
  const NUM = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const SUITS = ['Characters', 'Dots', 'Bamboo'];
  const names = [], shorts = [], corner = [];
  SUITS.forEach((s, si) => {
    for (let n = 1; n <= 9; n++) {
      names.push(`${n} of ${s}`);
      shorts.push(n + 'CDB'[si]);
      corner.push(String(n));
    }
  });
  ['East', 'South', 'West', 'North'].forEach(w => { names.push(w + ' Wind'); shorts.push(w[0]); corner.push(w[0]); });
  ['Red', 'Green', 'White'].forEach(d => { names.push(d + ' Dragon'); shorts.push(d[0] + 'D'); });
  corner.push('R', 'G', 'Wh');
  ['Plum', 'Orchid', 'Chrysanthemum', 'Bamboo plant'].forEach((f, i) => { names.push(`Flower ${i + 1}, ${f}`); shorts.push('F' + (i + 1)); corner.push(''); });
  ['Spring', 'Summer', 'Autumn', 'Winter'].forEach((f, i) => { names.push(`Season ${i + 1}, ${f}`); shorts.push('S' + (i + 1)); corner.push(''); });
  names.push('Joker'); shorts.push('Jk'); corner.push('');

  const E = 27, S = 28, W = 29, N = 30, RED = 31, GREEN = 32, WHITE = 33, JOKER = 42, BLANK = 43;

  const kindOf = [];
  for (let k = 0; k < 34; k++) for (let c = 0; c < 4; c++) kindOf.push(k);
  for (let k = 34; k < 42; k++) kindOf.push(k);
  for (let c = 0; c < 8; c++) kindOf.push(JOKER);

  const suitOf = k => (k < 27 ? Math.floor(k / 9) : -1);
  const rankOf = k => (k < 27 ? (k % 9) + 1 : 0);
  const isHonor = k => k >= 27 && k < 34;
  const isFlower = k => k >= 34 && k < 42;
  const isTerminal = k => k < 27 && (k % 9 === 0 || k % 9 === 8);
  const isYaochu = k => isHonor(k) || isTerminal(k);

  /** Fisher-Yates shuffle, in place. rng is any function returning 0..1. */
  function shuffle(a, rng = Math.random) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  /** Small seedable random generator, used by the tests. */
  function seeded(seed) {
    let t = seed >>> 0;
    return () => {
      t = (t + 0x6D2B79F5) >>> 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** Count tiles by kind (jokers and flowers excluded). */
  function counts(ids) {
    const c = new Array(34).fill(0);
    for (const id of ids) if (kindOf[id] < 34) c[kindOf[id]]++;
    return c;
  }
  const sortIds = ids => ids.slice().sort((a, b) => kindOf[a] - kindOf[b] || a - b);

  Object.assign(MJ, {
    names, shorts, corner, kindOf, SUITS, E, S, W, N, RED, GREEN, WHITE, JOKER, BLANK,
    suitOf, rankOf, isHonor, isFlower, isTerminal, isYaochu, shuffle, seeded, counts, sortIds,
    WINDS: ['East', 'South', 'West', 'North'],
    name: id => names[kindOf[id]],
  });
})();

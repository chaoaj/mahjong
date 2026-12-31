/* hand.js - hand mathematics shared by the rules and the computer players.
 *
 * "Shanten" is how many useful tiles a hand is away from being ready:
 *   -1 = complete, 0 = ready (one tile away), 1 = one away from ready, ...
 */
window.MJ = window.MJ || {};
(function () {
  // ---- Per-suit tables ---------------------------------------------------
  // For nine counts, find the best [melds, partials] split with and without a
  // pair set aside. Results are cached because the same suit shapes recur.
  const caches = [new Map(), new Map()]; // number suits, honors
  function suitTable(c, off, len, honors) {
    const cache = caches[honors ? 1 : 0]; let key = 0;
    for (let i = 0; i < len; i++) key = key * 5 + c[off + i];
    let hit = cache.get(key);
    if (hit) return hit;
    const a = c.slice(off, off + len);
    // best[p][m] = most partial sets possible with m melds, p pairs used as the head
    const best = [new Array(6).fill(-1), new Array(6).fill(-1)];
    const rec = (i, m, t, p) => {
      while (i < len && a[i] === 0) i++;
      if (i >= len) { if (m < 6 && best[p][m] < t) best[p][m] = t; return; }
      if (a[i] >= 3) { a[i] -= 3; rec(i, m + 1, t, p); a[i] += 3; }
      if (!honors) {
        if (i + 2 < len && a[i + 1] && a[i + 2]) { a[i]--; a[i + 1]--; a[i + 2]--; rec(i, m + 1, t, p); a[i]++; a[i + 1]++; a[i + 2]++; }
        if (i + 1 < len && a[i + 1]) { a[i]--; a[i + 1]--; rec(i, m, t + 1, p); a[i]++; a[i + 1]++; }
        if (i + 2 < len && a[i + 2]) { a[i]--; a[i + 2]--; rec(i, m, t + 1, p); a[i]++; a[i + 2]++; }
      }
      if (a[i] >= 2) {
        a[i] -= 2;
        if (!p) rec(i, m, t, 1);
        rec(i, m, t + 1, p);
        a[i] += 2;
      }
      const keep = a[i]; a[i] = 0; rec(i + 1, m, t, p); a[i] = keep; // leave the rest unused
    };
    rec(0, 0, 0, 0);
    if (cache.size > 200000) cache.clear();
    cache.set(key, best);
    return best;
  }

  /** Shanten for "sets + pair" hands. need = sets still required from these tiles. */
  function shantenSets(c, need) {
    let acc = [[0], [-1]]; // acc[p][m] = partials
    acc = [new Array(6).fill(-1), new Array(6).fill(-1)]; acc[0][0] = 0;
    const parts = [suitTable(c, 0, 9, false), suitTable(c, 9, 9, false), suitTable(c, 18, 9, false), suitTable(c, 27, 7, true)];
    for (const s of parts) {
      const nx = [new Array(6).fill(-1), new Array(6).fill(-1)];
      for (let p = 0; p < 2; p++) for (let m = 0; m < 6; m++) {
        if (acc[p][m] < 0) continue;
        for (let q = 0; q + p < 2; q++) for (let n = 0; n + m < 6; n++) {
          if (s[q][n] < 0) continue;
          const v = acc[p][m] + s[q][n];
          if (v > nx[p + q][m + n]) nx[p + q][m + n] = v;
        }
      }
      acc = nx;
    }
    let best = 99;
    for (let p = 0; p < 2; p++) for (let m = 0; m <= Math.min(need, 5); m++) {
      if (acc[p][m] < 0) continue;
      const t = Math.min(acc[p][m], need - m);
      const v = 2 * (need - m) - t - p;
      if (v < best) best = v;
    }
    return best;
  }
  /** All-triplets hands: only pungs and pairs count. */
  function shantenPungs(c, need) {
    let m = 0, t = 0;
    for (let k = 0; k < 34; k++) { if (c[k] >= 3) m++; else if (c[k] === 2) t++; }
    m = Math.min(m, need);
    const p = t > 0 ? 1 : 0;
    const part = Math.min(t - p, need - m);
    return 2 * (need - m) - part - p;
  }
  function shantenSevenPairs(c) {
    let p = 0, kinds = 0;
    for (let k = 0; k < 34; k++) { if (c[k]) kinds++; if (c[k] >= 2) p++; }
    return 6 - p + Math.max(0, 7 - kinds);
  }
  const ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
  function shantenOrphans(c) {
    let kinds = 0, pair = 0;
    for (const k of ORPHANS) { if (c[k]) kinds++; if (c[k] >= 2) pair = 1; }
    return 13 - kinds - pair;
  }

  /** Every way to split a complete concealed part into sets and a pair.
   *  Returns [{pair, sets:[{type:'chow'|'pung', k}]}]. */
  function decompose(c, need) {
    const out = [], a = c.slice();
    const rec = (i, sets) => {
      while (i < 34 && a[i] === 0) i++;
      if (i >= 34) { if (sets.length === need) out.push(sets.slice()); return; }
      if (a[i] >= 3) { a[i] -= 3; sets.push({ type: 'pung', k: i }); rec(i, sets); sets.pop(); a[i] += 3; }
      if (i < 27 && i % 9 < 7 && a[i + 1] && a[i + 2]) {
        a[i]--; a[i + 1]--; a[i + 2]--; sets.push({ type: 'chow', k: i }); rec(i, sets); sets.pop(); a[i]++; a[i + 1]++; a[i + 2]++;
      }
    };
    const res = [];
    for (let k = 0; k < 34; k++) if (a[k] >= 2) {
      a[k] -= 2; out.length = 0; rec(0, []); a[k] += 2;
      for (const s of out) res.push({ pair: k, sets: s });
    }
    return res;
  }

  /** Combined shanten under a rule set. handIds excludes exposed melds. */
  function shanten(c, meldCount, rules, opt) {
    let v = shantenSets(c, rules.sets - meldCount);
    if (meldCount === 0 && rules.sets === 4) {
      if (rules.allowSevenPairs(opt)) v = Math.min(v, shantenSevenPairs(c));
      if (rules.allowOrphans(opt)) v = Math.min(v, shantenOrphans(c));
    }
    return v;
  }
  /** Kinds that complete a ready hand. */
  function waits(c, meldCount, rules, opt) {
    const r = [];
    for (let k = 0; k < 34; k++) {
      if (c[k] >= 4) continue;
      c[k]++;
      if (shanten(c, meldCount, rules, opt) === -1) r.push(k);
      c[k]--;
    }
    return r;
  }

  Object.assign(MJ, { shantenSets, shantenPungs, shantenSevenPairs, shantenOrphans, ORPHANS, decompose, shanten, waits });
})();

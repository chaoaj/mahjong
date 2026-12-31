// Run with: node tests/run.mjs
import MJ from './load.mjs';
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else { fail++; console.log('FAIL', name, extra); } };

// "123m 456p 789s 11z" -> kinds. m Characters, p Dots, s Bamboo, z 1-4 winds, 5 Red 6 Green 7 White
const K = str => str.split(' ').filter(Boolean).flatMap(g => { const s = g.at(-1); return [...g.slice(0, -1)].map(d => ({ m: 0, p: 9, s: 18, z: 27 }[s] + +d - 1)); });
const cnt = ks => { const c = new Array(34).fill(0); ks.forEach(k => c[k]++); return c; };
const ctx = (hand, win, x = {}) => ({ n: 4, winner: 1, from: x.self ? null : 0, self: false, dealer: 0, repeat: 0, concealed: cnt(K(hand)), melds: [], win: K(win)[0], flowers: [], seatWind: 28, roundWind: 27, doraKinds: [], uraKinds: [], ...x });
const M = (type, s, open = true) => ({ type, k: Math.min(...K(s)), open, tiles: [] });

// ---- shanten against a brute-force check --------------------------------
{
  const rng = MJ.seeded(5), memo = new Map();
  const complete = c => MJ.decompose(c, 4).length > 0;
  let bad = 0;
  for (let t = 0; t < 4000; t++) {
    // build a complete hand, then remove one tile: must be ready (0); remove and swap one: at most 1
    const c = new Array(34).fill(0); let sets = 0;
    while (sets < 4) { const k = Math.floor(rng() * 34); if (rng() < .5 && k < 27 && k % 9 < 7 && c[k] < 4 && c[k + 1] < 4 && c[k + 2] < 4) { c[k]++; c[k + 1]++; c[k + 2]++; sets++; } else if (c[k] <= 1) { c[k] += 3; sets++; } }
    let k; do k = Math.floor(rng() * 34); while (c[k] > 2); c[k] += 2;
    if (MJ.shantenSets(c, 4) !== -1 || !complete(c)) bad++;
    do k = Math.floor(rng() * 34); while (!c[k]); c[k]--;
    if (MJ.shantenSets(c, 4) !== 0) bad++;
    // random 14 tiles: shanten -1 exactly when decomposable; and one draw+discard lowers it by at most 1
    const ids = MJ.shuffle([...Array(136).keys()], rng).slice(0, 14), r = MJ.counts(ids), s0 = MJ.shantenSets(r, 4);
    if ((s0 === -1) !== complete(r)) bad++;
    if (t < 400) { let m = 99; for (let a = 0; a < 34; a++) if (r[a]) { r[a]--; for (let b = 0; b < 34; b++) if (r[b] < 4) { r[b]++; m = Math.min(m, MJ.shantenSets(r, 4)); r[b]--; } r[a]++; } if (s0 > 0 && m !== s0 - 1) bad++; }
  }
  ok('shanten matches brute force', bad === 0, bad);
}

// ---- riichi scoring (standard published values) ---------------------------
{
  const R = MJ.rules.riichi, S = (h, w, x) => { const c = ctx(h, w, { opt: { dora: true }, ...x }); const r = R.score(c); r.pay = r.ok ? R.pay(c, r) : null; return r; };
  let r = S('234m 345p 456s 678s 55p', '8s', { riichi: true });
  ok('riichi pinfu tanyao ron 3 han 30 fu = 3900', r.total === 3 && r.fu === 30 && r.pay[1] === 3900, JSON.stringify(r));
  r = S('234m 345p 456s 678s 55p', '8s', { self: true });
  ok('pinfu tsumo tanyao is 20 fu, 700/1300', r.total === 3 && r.fu === 20 && r.pay.join() === '-1300,2700,-700,-700', JSON.stringify(r));
  r = S('123m 456p 789s 11z', '1z', { melds: [M('pung', '555z')] });
  ok('open red dragon 1 han 30 fu = 1000', r.total === 1 && r.fu === 30 && r.pay[1] === 1000, JSON.stringify(r));
  r = S('123m 456p 789s 234s 99m', '8s');
  ok('no yaku is refused', !r.ok, JSON.stringify(r));
  r = S('1122334455667m 7m', '7m'); ok('chinitsu ryanpeikou pinfu, 11+ han sanbaiman', r.label === 'Sanbaiman' || r.total >= 10, JSON.stringify(r));
  r = S('1133m 5577p 2299s 33z', '3z'); ok('seven pairs 2 han 25 fu = 1600', r.total === 2 && r.fu === 25 && r.pay[1] === 1600, JSON.stringify(r));
  r = S('19m 19p 19s 12345677z', '7z'); ok('thirteen orphans yakuman 32000', r.pay && r.pay[1] === 32000, JSON.stringify(r));
  r = S('222m 444p 666s 888s 33p', '3p', { self: true }); ok('four concealed pungs', r.yakuman === 1, JSON.stringify(r));
  r = S('222m 444p 666s 888s 33p', '8s'); ok('ron on pung wait drops to three concealed + all pungs + simples = 5 han mangan', !r.yakuman && r.total === 5 && r.pay[1] === 8000, JSON.stringify(r));
  r = S('123m 123p 123s 789s 11p', '3s'); ok('sanshoku + pure outside + closed', r.items.some(i => i.n === 'Three-suit chow' && i.v === 2) && r.items.some(i => i.n === 'Pure outside hand' && i.v === 3), JSON.stringify(r));
  r = S('234m 345p 456s 678s 55p', '8s', { riichi: true, winner: 0, from: 1, seatWind: 27 }); ok('dealer 3 han 30 fu ron = 5800', r.pay[0] === 5800, JSON.stringify(r));
  ok('dora wraps', R.doraOf(8) === 0 && R.doraOf(30) === 27 && R.doraOf(33) === 31 && R.doraOf(13) === 14);
  r = S('111222333z 555z 66z', '6z'); ok('all honors + small winds etc', r.yakuman >= 1, JSON.stringify(r));
  r = S('1112345678999s', '9s', {}); r = S('11123456789995s'.replace('s', '') + 's', '5s'); ok('nine gates', r.items.some(i => i.n === 'Nine gates'), JSON.stringify(r));
  r = S('234p 55s', '5s', { melds: [M('kong', '9999m', false), M('kong', '1111z', true), M('chow', '234s')] });
  ok('kong fu: 20+10? open hand 32+16+2 = 70', r.fu === 70, JSON.stringify(r));
}
// ---- Hong Kong ------------------------------------------------------------
{
  const H = MJ.rules.hongkong, o = { ...MJ.defaultOptions(H), flowers: false, min: 0 }, S = (h, w, x) => H.score(ctx(h, w, { opt: o, ...x }));
  ok('chicken hand 0', S('123m 456p 99s', '9s', { melds: [M('pung', '222s'), M('chow', '678s')] }).total === 0);
  ok('all chows concealed 2', S('123m 456p 789s 234s 99m', '1m').total === 2);
  ok('pure suit 7 + concealed', S('123456789m 11122m', '2m').total === 8, JSON.stringify(S('123456789m 11122m', '2m')));
  ok('great dragons', S('55m 123m', '1m', { melds: [M('pung', '555z'), M('pung', '666z'), M('pung', '777z')] }).items.some(i => i.n === 'Great dragons'));
  ok('min fan refuses', !H.score(ctx('123m 456p 99s', '9s', { opt: { ...o, min: 3 }, melds: [M('pung', '222s'), M('chow', '678s')] })).ok);
  ok('limit applies', S('19m 19p 19s 12345677z', '7z').total === 10);
}
// ---- Taiwanese ------------------------------------------------------------
{
  const T = MJ.rules.taiwan, o = { ...MJ.defaultOptions(T), flowers: false }, r = T.score(ctx('123m 456m 789p 111s 555z 22z', '2z', { opt: o }));
  ok('17-tile hand scores dragon, concealed, single wait', r.ok && r.total === 3, JSON.stringify(r));
}
// ---- American-style -------------------------------------------------------
{
  const A = MJ.rules.american, id = (k, c = 0) => (k < 34 ? k * 4 + c : k < 42 ? 136 + k - 34 : 144 + c);
  const hand = [id(34), id(39), ...[0, 1].map(c => id(27, c)), id(42, 0), ...[0, 1, 2].flatMap(c => [id(28, c), id(29, c), id(30, c)])];
  const r = A.score({ handIds: hand, melds: [], opt: { double: true } });
  ok('All around with a joker = 25', r.ok && r.total === 25, JSON.stringify(r));
  const bad = hand.slice(); bad[1] = id(42, 1); ok('joker may not fill a pair', !A.score({ handIds: bad, melds: [], opt: {} }).ok);
  ok('every card line expands', new Set(MJ.card.ALL.map(t => t.hand)).size === MJ.card.CARD.length);
}
// ---- full matches: tiles conserved, points balance, views leak nothing ----
{
  for (const rules of Object.values(MJ.rules)) for (const n of rules.players) {
    let hands = 0;
    for (let g = 0; g < 6; g++) {
      const rng = MJ.seeded(g * 31 + n);
      const e = new MJ.Engine({
        rules, opt: MJ.defaultOptions(rules), n, rng, length: 'round', agents: Array.from({ length: n }, (_, i) => MJ.makeAI(['easy', 'medium', 'hard'][(i + g) % 3], rng)),
        emit: async t => {
          const all = e.p.flatMap(p => [...p.hand, ...p.melds.flatMap(m => m.tiles), ...p.flowers, ...p.discards.filter(d => !d.taken && !d.won).map(d => d.id)]).concat(e.wall.slice(e.front, e.wall.length - e.back));
          if (new Set(all).size !== e.wall.length || all.length !== e.wall.length) throw new Error(`${rules.id} ${n}p lost or doubled a tile at ${t}: ${all.length}`);
          const total = e.scores.reduce((a, b) => a + b, 0) + e.sticks * 1000;
          if (Math.abs(total - n * rules.startScore) > .01) throw new Error(`${rules.id} ${n}p points do not balance: ${total}`);
          if (t !== 'handEnd') for (let s = 0; s < n; s++) {
            const v = JSON.parse(JSON.stringify(e.viewFor(s))), text = JSON.stringify(v);
            if (v.players.some(p => p.seat !== s && p.hand)) throw new Error('hidden hand leaked');
            if (/wall":\[/.test(text)) throw new Error('wall leaked');
            if (v.players.some(p => p.seat !== s && p.drawn > 0)) throw new Error('drawn tile leaked');
          } else hands++;
        },
      });
      e.dealer = g % n; const start = hands;
      try { await e.playMatch(); if (n > 1 && rules.startScore === 0 && hands - start < n) throw new Error('round ended early'); } catch (x) { ok(`${rules.id} ${n}p match`, false, x.stack); }
    }
    ok(`${rules.id} ${n}p`, hands > 0);
  }
}
// ---- matching layouts -----------------------------------------------------
if (MJ.layouts) {
  for (const L of Object.values(MJ.layouts)) {
    ok(`${L.id} tile count is even and at most 144`, L.slots.length % 4 === 0 && L.slots.length <= 144, L.slots.length);
    const keys = new Set(L.slots.map(s => s.join())); ok(`${L.id} no duplicate slots`, keys.size === L.slots.length);
    ok(`${L.id} upper tiles are supported`, L.slots.every(([x, y, z]) => z === 0 || L.slots.some(([a, b, c]) => c === z - 1 && Math.abs(a - x) < 2 && Math.abs(b - y) < 2)));
    for (let g = 0; g < 10; g++) {
      const m = new MJ.Matching({ layout: L, rng: MJ.seeded(g) });
      ok(`${L.id} deal can be solved`, m.solution.length === L.slots.length / 2 && m.solution.every(([a, b]) => { const r = m.isFree(a) && m.isFree(b) && m.matches(a, b); m.remove(a, b); return r; }) && m.left === 0);
      const q = new MJ.Matching({ layout: L, rng: MJ.seeded(g + 50) }); for (let i = 0; i < 8; i++) { const p = q.pairs()[0]; if (p) q.remove(...p); }
      const before = q.left; q.reshuffle(); ok(`${L.id} reshuffle keeps tiles and has a move`, q.left === before && q.pairs().length > 0);
    }
  }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

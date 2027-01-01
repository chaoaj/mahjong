/* reference.js - the quick reference sheet: hand types and scoring.
 * The data is plain text so it is easy to edit. tests/run.mjs plays every
 * example through the real scoring code, so the sheet and the game always agree.
 *
 * Example hands: digits + suit. m Characters, p Dots, s Bamboo,
 * z honors (1-4 East South West North, 5 Red, 6 Green, 7 White).
 * A star marks a set that was claimed from a discard: '*555z'.
 * w = winning tile, x = anything else the score depends on.
 */
window.MJ = window.MJ || {};
(function () {
  const BASE = { m: 0, p: 9, s: 18, z: 27 };
  /** '*555z 123m' -> [{open:true, k:[31,31,31]}, {open:false, k:[0,1,2]}] */
  const parse = t => t.split(' ').filter(Boolean).map(g => { const open = g[0] === '*', b = open ? g.slice(1) : g, s = BASE[b.at(-1)]; return { open, k: [...b.slice(0, -1)].map(d => s + +d - 1) }; });

  const WINDS13 = '19m 19p 19s 1234567z 1m';
  const S = {
    simple: {
      intro: 'Any four sets and a pair wins. There are no points to add up.',
      parts: [{ t: 'Winning hands', list: [
        { n: 'Four sets and a pair', v: '1', h: '123m *555p 678s *222z 99p', w: '8s', how: 'Any mix of chows, pungs and kongs, plus one pair.', match: 'Complete hand' },
        { n: 'Seven pairs', v: '1', h: '11m 44m 22p 66p 33s 88s 55z', w: '5z', how: 'Seven different pairs, if the table allows it.', match: 'Complete hand' },
      ] }],
      pay: ['Win on a discard: the discarder pays you 1 point.', 'Win by drawing the tile yourself: every player pays you 1 point.'],
    },
    hongkong: {
      intro: 'Count the fan for every pattern in your hand. You need the table\'s minimum to win, usually 1 or 3. Values differ from table to table; these are the ones this game uses.',
      parts: [
        { t: 'Small bonuses, 1 fan each', list: [
          { n: 'All chows', v: 1, h: '123m 456p 789s 234s 99m', w: '4s', how: 'Four runs and any pair.' },
          { n: 'Dragon pung', v: 1, h: '*555z 123m 456p 789s 22m', w: '9s', how: 'Three Red, Green or White Dragons. 1 fan for each set.', match: 'Red Dragon pung' },
          { n: 'Seat wind pung', v: 1, h: '*222z 123m 456p 789s 55m', w: '9s', how: 'Three of your own wind. Shown for South.' },
          { n: 'Round wind pung', v: 1, h: '*111z 123m 456p 789s 55m', w: '9s', how: 'Three of the round\'s wind. Shown for the East round.' },
          { n: 'Terminals and honors', v: 1, h: '*111m *999p *111s *333z 99s', w: '9s', how: 'Only 1s, 9s, winds and dragons. Also scores as all pungs.' },
        ] },
        { t: 'Bonuses without a picture, 1 fan each', text: [
          ['Self-draw', 'You drew the winning tile yourself.', { self: true }], ['Concealed hand', 'You claimed nothing before winning on a discard.', { closed: true }],
          ['No flowers', 'You drew no flowers or seasons.', {}], ['Own flower', 'The flower with your seat\'s number: East 1, South 2, West 3, North 4.', { flowers: [35] }], ['Own season', 'The season with your seat\'s number.', { flowers: [39] }],
          ['Win on a replacement tile', 'You won on the tile drawn after a kong or flower.', { self: true, replacement: true }], ['Robbing a kong', 'You won on a tile another player added to a pung.', { robbing: true }], ['Last tile', 'You won on the last tile in the wall, or the discard after it.', { lastTile: true }],
        ] },
        { t: 'Bigger hands', list: [
          { n: 'All pungs', v: 3, h: '*222m *555p *888s 333p 77m', w: '7m', how: 'Four sets of three or four alike, and a pair.' },
          { n: 'One suit with honors', v: 3, h: '*123p 456p *777p 111z 22z', w: '6p', how: 'One suit, plus any winds and dragons.' },
          { n: 'Seven pairs', v: 4, h: '11m 44m 22p 66p 33s 88s 55z', w: '5z', how: 'Seven different pairs, no claims.' },
          { n: 'Small dragons', v: 5, h: '*555z *666z 77z 123m 456p', w: '6p', how: 'Two dragon pungs and a pair of the third. Includes the dragon pungs.' },
          { n: 'Small winds', v: 6, h: '*111z *222z 333z 44z 678p', w: '8p', how: 'Three wind pungs and a pair of the fourth. Includes the wind pungs.' },
          { n: 'Pure one suit', v: 7, h: '123s 345s *666s 789s 22s', w: '2s', how: 'One suit and nothing else.' },
          { n: 'Great dragons', v: 8, h: '*555z *666z *777z 234s 88m', w: '8m', how: 'Pungs of all three dragons.' },
          { n: 'Four concealed pungs', v: 8, h: '222m 555p 888s 333p 77m', w: '7m', x: { self: true }, how: 'All pungs, no claims, and you draw the last tile yourself.' },
        ] },
        { t: 'Limit hands', list: [
          { n: 'All honors', v: 10, h: '*111z *333z *555z *666z 77z', w: '7z', how: 'Only winds and dragons.' },
          { n: 'All terminals', v: 10, h: '*111m *999m *111p *999s 11s', w: '1s', how: 'Only 1s and 9s.' },
          { n: 'Nine gates', v: 10, h: '111m 2345678m 999m 5m', w: '5m', how: '1112345678999 in one suit, plus any tile of that suit. No claims.' },
          { n: 'Great winds', v: 13, h: '*111z *222z *333z *444z 55p', w: '5p', how: 'Pungs of all four winds.' },
          { n: 'Thirteen orphans', v: 13, h: WINDS13, w: '1m', how: 'One of every 1, 9, wind and dragon, plus a match for any of them.' },
          { n: 'Four kongs', v: 13, h: '*1111m *5555p *8888s *2222z 77z', w: '7z', how: 'Four kongs and a pair.' },
        ] },
        { t: 'Rare extras', text: [['All four flowers', '2 fan for the full set of flowers.', { flowers: [34, 35, 36, 37] }, 2], ['All four seasons', '2 fan for the full set of seasons.', { flowers: [38, 39, 40, 41] }, 2], ['Won on the first turn', '13 fan.', { heavenly: true, self: true }, 13]] },
      ],
      pay: ['Win on a discard: only the discarder pays, at the discard price.', 'Win by drawing it yourself: every other player pays the self-draw price.', 'The table limit, 10 fan unless you change it, caps the total.'],
      table: () => ({ head: ['Fan', 'Discard price', 'Self-draw price, from each player'], rows: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(f => { const p = (self) => -MJ.rules.hongkong.pay({ n: 4, winner: 1, from: 0, self, dealer: 0, opt: {} }, { total: f })[0]; return [f, p(false), p(true)]; }) }),
    },
    taiwan: {
      intro: 'You hold 16 tiles and win with five sets and a pair. Any complete hand wins. Tai are added to a base payment of 3.',
      parts: [
        { t: 'Bonuses without a picture', text: [
          ['Self-draw', '1 tai. You drew the winning tile after claiming something earlier.', { self: true, open: true }, 1], ['Concealed hand', '1 tai. No claims, won on a discard.', { closed: true }, 1], ['Concealed self-draw', '3 tai. No claims, and you drew the winner.', { self: true, closed: true }, 3],
          ['Single wait', '1 tai. Only one kind of tile could finish the hand.', { single: true }, 1], ['Own flower', '1 tai for the flower with your seat\'s number.', { flowers: [35] }, 1], ['Own season', '1 tai for the season with your seat\'s number.', { flowers: [39] }, 1],
          ['Win on a replacement tile', '1 tai.', { self: true, replacement: true }, 1], ['Robbing a kong', '1 tai.', { robbing: true }, 1], ['Last tile', '1 tai.', { lastTile: true }, 1], ['All four flowers', '2 tai.', { flowers: [34, 35, 36, 37] }, 2], ['All four seasons', '2 tai.', { flowers: [38, 39, 40, 41] }, 2],
        ] },
        { t: 'Hand patterns', list: [
          { n: 'Dragon pung', v: 1, h: '*555z 123m 456p 789s 234s 22m', w: '4s', how: 'Three of one dragon. 1 tai for each set.', match: 'Red Dragon pung' },
          { n: 'Seat wind pung', v: 1, h: '*222z 123m 456p 789s 234s 55m', w: '4s', how: 'Three of your own wind. Shown for South.' },
          { n: 'Round wind pung', v: 1, h: '*111z 123m 456p 789s 234s 55m', w: '4s', how: 'Three of the round\'s wind. Shown for East.' },
          { n: 'All chows', v: 2, h: '123m 456m 789p 234s 678s 99p', w: '8s', how: 'Five runs, no honors or flowers, won on a discard with more than one winning tile.' },
          { n: 'Three concealed pungs', v: 2, h: '222m 555p 888s *123p *456s 99m', w: '9m', how: 'Three pungs made without claiming. Four score 5 tai, five score 8.' },
          { n: 'All pungs', v: 4, h: '*222m *444m *555p *888s 333s 77p', w: '7p', how: 'Five sets of three or four alike.' },
          { n: 'One suit with honors', v: 4, h: '*123p 345p *777p 888p 333z 99p', w: '9p', how: 'One suit, plus winds and dragons.' },
          { n: 'Small dragons', v: 4, h: '*555z *666z 77z 123m 456p 789s', w: '9s', how: 'Two dragon pungs and a pair of the third.' },
          { n: 'Pure one suit', v: 8, h: '123s 345s *666s 789s *999s 22s', w: '2s', how: 'One suit and nothing else.' },
          { n: 'Great dragons', v: 8, h: '*555z *666z *777z 234s 567m 88p', w: '8p', how: 'Pungs of all three dragons.' },
          { n: 'Small winds', v: 8, h: '*111z *222z 333z 44z 678p 123m', w: '3m', how: 'Three wind pungs and a pair of the fourth.' },
          { n: 'Great winds', v: 16, h: '*111z *222z *333z *444z 123s 55p', w: '5p', how: 'Pungs of all four winds.' },
          { n: 'All honors', v: 16, h: '*111z *333z *444z *555z *666z 77z', w: '7z', how: 'Only winds and dragons.' },
        ] },
      ],
      pay: ['Win on a discard: the discarder pays 3 plus your tai.', 'Win by drawing it yourself: every player pays 3 plus your tai.', 'When the dealer wins or pays, add 1 tai, plus 2 for each hand the dealer has repeated.'],
    },
    riichi: {
      intro: 'You need at least one yaku, a scoring pattern, to win. Add up the han. Some yaku are worth less, or nothing, once you have claimed a tile.',
      parts: [
        { t: '1 han', list: [
          { n: 'All simples', v: 1, h: '*234m 567p 345s *666s 88m', w: '5s', how: 'No 1s, 9s, winds or dragons.' },
          { n: 'Dragon pung', v: 1, h: '*555z 123m 456p 789s 22m', w: '9s', how: 'Three of one dragon.', match: 'Red Dragon' },
          { n: 'Seat or round wind', v: 1, h: '*222z 123m 456p 789s 55m', w: '9s', how: 'Three of your wind, or of the round\'s wind. Shown for South.', match: 'Seat wind (South)' },
          { n: 'Pinfu', v: 1, h: '234m 567p 345s 678s 99m', w: '8s', how: 'Four runs, a plain pair, and a two-sided wait. No claims.', match: 'Pinfu (all chows, open wait)' },
          { n: 'Identical chows', v: 1, h: '234m 234m 567p 789s 99p', w: '7p', how: 'The same run twice in one suit. No claims.' },
        ] },
        { t: '1 han, without a picture', text: [
          ['Riichi', 'Declare when one tile from winning with no claims. Bet 1,000.', { riichi: true }], ['One-shot (ippatsu)', 'Win within one turn of declaring riichi.', { riichi: true, ippatsu: true }], ['Concealed self-draw', 'No claims, and you drew the winner.', { self: true, closed: true }],
          ['Last tile from the wall', 'Or win on the last discard.', { self: true, lastTile: true }], ['Win on a replacement tile', 'The tile drawn after a kong.', { self: true, replacement: true }], ['Robbing a kong', 'Win on a tile another player adds to a pung.', { robbing: true }],
          ['Double riichi', '2 han. Riichi on your very first discard.', { doubleRiichi: true }, 2],
        ] },
        { t: '2 han', list: [
          { n: 'Seven pairs', v: 2, h: '11m 44m 22p 66p 33s 88s 55z', w: '5z', how: 'Seven different pairs. No claims.' },
          { n: 'All pungs', v: 2, h: '*222m *555p *888s 333p 77m', w: '7m', how: 'Four sets of three or four alike.' },
          { n: 'Three-suit chow', v: 2, open: 1, h: '234m 234p 234s 678s 99m', w: '8s', how: 'The same run in all three suits.' },
          { n: 'Full straight', v: 2, open: 1, h: '123p 456p 789p 234s 88m', w: '4s', how: '1 to 9 in one suit, as three runs.' },
          { n: 'Outside hand', v: 2, open: 1, h: '123m 789p 999s 111z 99p', w: '3m', how: 'A 1, 9 or honor in every set and the pair.' },
          { n: 'Three-suit pung', v: 2, h: '*555m *555p 555s 123m 88p', w: '8p', how: 'The same number as a pung in all three suits.' },
          { n: 'Three concealed pungs', v: 2, h: '222m 555p 888s *234s 99m', w: '9m', how: 'Three pungs made without claiming.' },
          { n: 'Terminals and honors', v: 2, h: '*111m *999p *111s *333z 99s', w: '9s', how: 'Only 1s, 9s, winds and dragons.' },
          { n: 'Small dragons', v: 2, h: '*555z *666z 77z 123m 456p', w: '6p', how: 'Two dragon pungs and a pair of the third. The pungs score too.' },
          { n: 'Three kongs', v: 2, h: '*1111m *5555p *8888s 234m 77z', w: '4m', how: 'Any three kongs.' },
        ] },
        { t: '3 han and up', list: [
          { n: 'One suit with honors', v: 3, open: 2, h: '123p 456p 777p 333z 99p', w: '9p', how: 'One suit, plus winds and dragons.' },
          { n: 'Pure outside hand', v: 3, open: 2, h: '123m 789p 999s 123s 11p', w: '3m', how: 'A 1 or 9 in every set and the pair, with no honors.' },
          { n: 'Two identical chow pairs', v: 3, h: '234m 234m 678p 678p 99s', w: '4m', how: 'Two sets of identical runs. No claims.' },
          { n: 'Pure one suit', v: 6, open: 5, h: '123s 345s 666s 789s 22s', w: '2s', how: 'One suit and nothing else.' },
        ] },
        { t: 'Yakuman, the top hands', list: [
          { n: 'Thirteen orphans', v: 13, h: WINDS13, w: '1m', how: 'One of every 1, 9, wind and dragon, plus a match.' },
          { n: 'Four concealed pungs', v: 13, h: '222m 555p 888s 333p 77m', w: '7m', x: { self: true }, how: 'Four pungs without claiming.' },
          { n: 'Great dragons', v: 13, h: '*555z *666z *777z 234s 88m', w: '8m', how: 'Pungs of all three dragons.' },
          { n: 'Small winds', v: 13, h: '*111z *222z 333z 44z 678p', w: '8p', how: 'Three wind pungs and a pair of the fourth.' },
          { n: 'Great winds', v: 13, h: '*111z *222z *333z *444z 55p', w: '5p', how: 'Pungs of all four winds.' },
          { n: 'All honors', v: 13, h: '*111z *333z *555z *666z 77z', w: '7z', how: 'Only winds and dragons.' },
          { n: 'All terminals', v: 13, h: '*111m *999m *111p *999s 11s', w: '1s', how: 'Only 1s and 9s.' },
          { n: 'All green', v: 13, h: '*234s *666s *888s 666z 33s', w: '3s', how: 'Only 2, 3, 4, 6, 8 of Bamboo and Green Dragons.' },
          { n: 'Nine gates', v: 13, h: '111m 2345678m 999m 5m', w: '5m', how: '1112345678999 in one suit, plus one more of it. No claims.' },
          { n: 'Four kongs', v: 13, h: '*1111m *5555p *8888s *2222z 77z', w: '7z', how: 'Four kongs and a pair.' },
        ] },
        { t: 'Added after you have a yaku', text: [['Dora', '1 han for each dora tile. The dora is the tile after the one turned up in the wall. Dora alone can\'t win.', null], ['Hidden dora', 'The tile under it also counts if you declared riichi.', null]] },
      ],
      pay: ['Win on a discard: the discarder pays the whole amount.', 'Win by drawing it yourself: the others split it. The dealer pays a double share, or everyone does when the dealer wins.', 'Fu are small points for pungs, pairs and waits. Most hands come to 30 or 40. Seven pairs is always 25.', 'If nobody wins, players who are one tile away split 3,000 points from those who are not.'],
      table: () => {
        const P = (han, fu, y, dealer) => MJ.rules.riichi.pay({ n: 4, winner: 1, from: 0, self: false, dealer: dealer ? 1 : 3, repeat: 0 }, { base: MJ.riichiInternals.basePoints(han, fu, y)[0] })[1].toLocaleString();
        const row = (label, han, fu, y) => [label, P(han, fu, y, false), P(han, fu, y, true)];
        return { head: ['Hand', 'Winner', 'Winner is dealer'], rows: [row('1 han, 30 fu', 1, 30, 0), row('2 han, 30 fu', 2, 30, 0), row('3 han, 30 fu', 3, 30, 0), row('4 han, 30 fu', 4, 30, 0), row('1 han, 40 fu', 1, 40, 0), row('2 han, 40 fu', 2, 40, 0), row('3 han, 40 fu', 3, 40, 0), row('Mangan: 5 han', 5, 30, 0), row('Haneman: 6 or 7 han', 6, 30, 0), row('Baiman: 8 to 10 han', 8, 30, 0), row('Sanbaiman: 11 or 12 han', 11, 30, 0), row('Yakuman', 13, 30, 1)] };
      },
    },
    american: {
      intro: 'Your 14 tiles must match one line of the hand card exactly. This card is original to the game. It is not the National Mah Jongg League card.',
      card: true,
      parts: [{ t: 'Rules to remember', text: [['Jokers', 'Stand in for any tile in a group of 3 or more. Never in a pair or a single.', null], ['Trading for a joker', 'On your turn, swap a matching real tile for a joker showing in anyone\'s group.', null], ['Claiming', 'Only to complete a group of 3, 4 or 5, or to win. There are no claims for runs.', null], ['Concealed hands', 'Claim nothing until the winning tile.', null], ['Any numbers, any suits', 'Each picture is one example of its pattern. Flowers and seasons all count as the same tile.', null]] }],
      pay: ['Win on a discard: the discarder pays double the hand\'s value. The others pay it once.', 'Win by drawing it yourself: everyone pays double.', 'Win without jokers: the value doubles, except for hands made of pairs.'],
    },
  };

  /** Builds what the scoring code needs to check an example. */
  function context(rule, h, w, x = {}) {
    const g = parse(h), R = MJ.rules[rule], concealed = new Array(34).fill(0), melds = [];
    for (const s of g) if (s.open) melds.push({ type: s.k.length === 4 ? 'kong' : s.k[0] === s.k[1] ? 'pung' : 'chow', k: Math.min(...s.k), open: true, tiles: [] }); else s.k.forEach(k => concealed[k]++);
    return { n: 4, winner: 1, from: x.self ? null : 0, self: false, dealer: 0, repeat: 0, concealed, melds, win: parse(w)[0].k[0], flowers: [], seatWind: 28, roundWind: 27, doraKinds: [], uraKinds: [], opt: { ...MJ.defaultOptions(R), min: 0, limit: 99 }, ...x };
  }

  const say = g => { const n = k => (k < 27 ? k % 9 + 1 : 0), s = k => ['Characters', 'Dots', 'Bamboo'][Math.floor(k / 9)], a = g.k, W = { 2: 'pair of', 3: 'three', 4: 'four', 5: 'five' };
    if (a.length > 1 && a.every(k => k === a[0])) return `${W[a.length]} ${a[0] === 34 ? 'flowers' : MJ.names[a[0]]}`;
    return a.every(k => k < 27 && s(k) === s(a[0])) ? `${a.map(n).join(' ')} of ${s(a[0])}` : a.map(k => MJ.names[k]).join(', '); };
  /** A row of tiles read out as one short phrase. Claimed sets are marked below with a line and in the words. */
  function row(groups, size = 27) {
    const { h } = MJ.ui;
    return h('div.ref-tiles', { role: 'img', 'aria-label': groups.map(g => say(g) + (g.open ? ' (claimed)' : '')).join('; ') }, groups.map(g => h('span' + (g.open ? '.claimed' : ''), {}, g.k.map(k => MJ.faces.icon(k, size)))));
  }
  /** The whole sheet for one rule set, as page elements. H is the heading level to start at. */
  function sheet(id, H = 3) {
    const { h } = MJ.ui, D = S[id], R = MJ.rules[id], u = R.unit === 'points' ? 'point' : R.unit, out = [h('p', {}, D.intro)];
    const amount = (v, open) => `${v} ${u}${v > 1 && u === 'point' ? 's' : ''}${open ? `, ${open} if claimed` : ''}`;
    for (const p of D.parts) {
      const box = [h('h' + H, {}, p.t)];
      if (p.list) box.push(h('ul.ref', {}, p.list.map(e => h('li', {}, h('div.ref-top', {}, h('b', {}, e.n), h('span.ref-v', {}, id === 'riichi' && e.v === 13 ? 'Yakuman' : amount(+e.v, e.open))), row(parse(e.h)), h('p', {}, e.how)))));
      if (p.text) box.push(h('ul.ref-text', {}, p.text.map(([n, t]) => h('li', {}, h('b', {}, n + '. '), t))));
      out.push(h('section', {}, box));
    }
    if (D.card) for (const s of [...new Set(MJ.card.CARD.map(c => c.s))]) out.push(h('section', {}, h('h' + H, {}, s), h('ul.ref', {}, MJ.card.CARD.map((c, i) => (c.s !== s ? null : h('li', {}, h('div.ref-top', {}, h('b', {}, c.n), h('span.ref-v', {}, `${amount(c.v)}${c.c ? ', concealed' : ''}`)), row(MJ.card.ALL.find(t => t.hand === i).groups.map(([k, n]) => ({ k: Array(n).fill(k) })))))))));
    const T = D.table && D.table();
    out.push(h('section', {}, h('h' + H, {}, 'Who pays'), h('ul', {}, D.pay.map(t => h('li', {}, t))), T ? h('div.scroll', { tabindex: '0', role: 'region', 'aria-label': 'Payment table' }, h('table.ref-table', {}, h('caption.sr', {}, `${R.name} payments`), h('thead', {}, h('tr', {}, T.head.map((t, i) => h('th' + (i ? '.n' : ''), { scope: 'col' }, t)))), h('tbody', {}, T.rows.map(r => h('tr', {}, h('th', { scope: 'row' }, String(r[0])), r.slice(1).map(c => h('td.n', {}, String(c)))))))) : null));
    return out;
  }
  function open(id) {
    const { h, dialog } = MJ.ui, box = h('div'), fill = v => { id = v; box.replaceChildren(h('p.note', {}, 'A green line under a set means it was claimed from a discard.'), ...sheet(v)); link.href = 'reference.html?rules=' + v; };
    const link = h('a.btn', { href: '#', target: '_blank', rel: 'noopener' }, 'Printable sheet (opens a new tab)');
    const pick = MJ.ui.field({ type: 'select', label: 'Rules', choices: Object.values(MJ.rules).map(r => [r.id, r.name]) }, id, fill); fill(id);
    return dialog({ title: 'Hands and scoring', id: 'reference', body: [pick, box], foot: [link] });
  }
  MJ.reference = { DATA: S, parse, context, row, sheet, open };
})();

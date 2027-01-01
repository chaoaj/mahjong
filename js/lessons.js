/* lessons.js - what the Learn mode teaches. Words and tiles only, no drawing.
 *
 * Two kinds of lesson:
 *   steps  - pages with tiles to look at and small tasks to try
 *   hand   - a real hand on the real engine, with a wall stacked so the same
 *            tiles always come up. The beats say what to explain and when.
 * tests/run.mjs plays every lesson to the end, so a typo here fails a test.
 */
window.MJ = window.MJ || {};
(function () {
  const K = t => MJ.reference.parse(t).flatMap(g => g.k), one = t => K(t)[0];
  const W = one('3z'), RED = one('5z');

  /** Put chosen tiles in chosen places and shuffle the rest around them. */
  function stack(ids, d, n, handSize, rng) {
    const left = MJ.shuffle(ids.slice(), rng), wall = new Array(ids.length).fill(null);
    const take = k => { const i = left.findIndex(id => MJ.kindOf[id] === k); if (i < 0) throw new Error('Lesson needs another ' + MJ.names[k]); return left.splice(i, 1)[0]; };
    const put = (at, k) => { wall[at] = take(k); };
    for (const [s, h] of Object.entries(d.hands)) K(h).concat(d.extra && d.extra[s] || []).forEach((k, i) => put(i * n + +s, k));
    d.front.split(' ').forEach((t, i) => put(handSize * n + i, one(t)));
    (d.back || '').split(' ').filter(Boolean).forEach((t, i) => put(ids.length - 1 - i, one(t)));
    if (d.dora) { put(ids.length - 5, one(d.dora)); put(ids.length - 6, one(d.ura)); }
    // Flowers go in the middle of the wall, where this hand never reaches.
    const low = MJ.rules[d.rules].american ? [] : left.filter(id => MJ.isFlower(MJ.kindOf[id])), rest = left.filter(id => !low.includes(id)), mid = handSize * n + d.front.split(' ').length + 8;
    for (let i = mid; low.length; i++) if (wall[i] == null) wall[i] = low.pop();
    for (let i = 0; i < wall.length; i++) if (wall[i] == null) wall[i] = rest.pop();
    return wall;
  }

  /** What a scripted player passes in the Charleston: the listed tiles, or any they can. */
  MJ.scriptPass = (D, seat, v, o) => {
    const hand = v.players[seat].hand, want = D.passes && D.passes[seat] && D.passes[seat][o.step - 1], out = [];
    for (const k of want ? K(want) : []) { const id = hand.find(i => MJ.kindOf[i] === k && !out.includes(i)); if (id != null) out.push(id); }
    const keep = D.passes && D.passes[seat] ? D.passes[seat].slice(o.step).filter(Boolean).flatMap(K) : []; // tiles promised to a later pass
    for (const id of hand) if (out.length < 3 && !out.includes(id) && MJ.kindOf[id] !== MJ.JOKER && !keep.includes(MJ.kindOf[id])) out.push(id);
    return { ids: out };
  };

  const LESSONS = [
    {
      id: 'tiles', name: 'Meet the tiles', note: 'The suits, winds, dragons, flowers and jokers.',
      steps: [
        { t: 'What is in the box', p: 'Your set has 152 tiles. Most belong to three suits numbered 1 to 9. There are also winds, dragons, flowers and jokers. There are four copies of each suit tile, wind and dragon.', set: true },
        { t: 'Characters', p: 'The top symbol is the number. The red symbol below means "ten thousand". The small number in the corner is there to help you.', hand: '123456789m' },
        { t: 'Dots', p: 'Count the circles. 1 of Dots is a single large wheel.', hand: '123456789p' },
        { t: 'Bamboo', p: 'Count the sticks. 1 of Bamboo is the odd one out: it is drawn as a bird.', hand: '123456789s' },
        { t: 'Find the bird', p: 'Pick 1 of Bamboo.', hand: '1m 1p 3s 1s 9p', task: { pick: '1s', no: 'Not that one. Look for the bird.' }, yes: 'That\'s it. The bird trips up most new players.' },
        { t: 'Winds', p: 'East, South, West and North. They have no numbers, so they can\'t make runs.', hand: '1234z' },
        { t: 'Dragons', p: 'Red, Green and White. The White Dragon is the empty frame. Winds and dragons together are called honors.', hand: '567z' },
        { t: 'Find the honors', p: 'Pick the three honor tiles.', hand: '9m 2z 4p 6z 1s 7z', task: { pick: '2z 6z 7z', no: 'That one has a number, so it belongs to a suit. Honors are winds and dragons.' }, yes: 'Right. South, Green and White.' },
        { t: 'Flowers and seasons', p: 'There is one of each, numbered 1 to 4. They never go in your hand. In games that use them, you set them aside for a small bonus and draw again.', kinds: [34, 35, 36, 37, 'gap', 38, 39, 40, 41] },
        { t: 'Jokers', p: 'The eight jokers are only used in American-style games, where they stand in for other tiles.', kinds: [42, 42, 42] },
      ],
    },
    {
      id: 'sets', name: 'Build a winning hand', note: 'Chows, pungs, kongs, pairs and being ready.',
      steps: [
        { t: 'The goal', p: 'A winning hand is four sets and a pair: 14 tiles. Here is one. Each group of three is a set, and the last two are the pair.', hand: '234m gap 567p gap 888s gap 555z gap 99p' },
        { t: 'Chow: a run of three', p: 'Three numbers in a row, all in the same suit.', hand: '345p' },
        { t: 'Your turn: make a chow', p: 'Pick three tiles that make a run.', hand: '2m 4p 5p 6p 6s 9m 1z', task: { pick: '4p 5p 6p', no: 'That tile isn\'t part of a run here. Look for three numbers in a row in one suit.' }, yes: '4, 5 and 6 of Dots. The suit has to match all the way through.' },
        { t: 'Pung: three alike', p: 'Three identical tiles. Honors can make pungs, even though they can\'t make chows.', hand: '777s gap 444z' },
        { t: 'Your turn: make a pung', p: 'Pick three tiles that make a pung.', hand: '3s 3p 8m 8m 8m 3m 2z', task: { pick: '8m 8m 8m', no: 'The number matches, but not the suit. A pung needs three identical tiles.' }, yes: 'Three 8s of Characters. Same number and same suit.' },
        { t: 'Kong: four alike', p: 'All four copies of a tile. It counts as one set. Because it uses an extra tile, you draw a replacement from the back of the wall.', hand: '5555p' },
        { t: 'The pair', p: 'Two identical tiles. Every ordinary hand has exactly one pair, sometimes called the eyes.', hand: '22z' },
        { t: 'One tile away', p: 'This hand has three sets and a pair. It needs one more set. Which tile finishes it?', hand: '123m gap 678s gap 666z gap 99p gap 45s', task: { ask: ['1 of Bamboo', '3 of Bamboo', '5 of Characters'], right: 1, no: 'Look at the 4 and 5 of Bamboo. What makes them a run?' }, yes: '3 or 6 of Bamboo both work. When one tile finishes your hand, you are ready.' },
        { t: 'Better and worse waits', p: '4 and 5 can be finished by 3 or 6: up to eight tiles. 4 and 6 need exactly a 5: four tiles at most. Keeping neighbors gives you more ways to win.', hand: '45s gap 46s' },
        { t: 'Two hands that break the rule', p: 'Seven pairs is a winning hand in several versions.', hand: '11m 44m 22p 66p 33s 88s 55z' },
        { t: 'Thirteen orphans', p: 'One of every 1, 9, wind and dragon, plus a match for any one of them. It is rare and worth a lot.', hand: '19m 19p 19s 1234567z 1m' },
      ],
    },
    {
      id: 'first', name: 'Play your first hand', note: 'A guided Hong Kong hand, phase by phase: deal, draw, discard, claim, win, score.',
      hand: { rules: 'hongkong', opt: { min: 1 }, hands: { 0: '12p 56p 88p 55z 11z 9m 2s' }, extra: { 0: [34] }, back: '3z', front: '3p 7m 5z 3s 9s 4p 5s 1m 4z 6s 3z 1z' },
      beats: [
        { on: 'deal', say: [['Phase 1: The deal', 'The tiles are stacked into a wall and dice decide where to start. Everyone gets 13 tiles. You are East, the dealer, so you go first.'], ['Your goal', 'Make four sets and a pair before anyone else. You already have pairs of 8 of Dots, Red Dragon and East, and some Dots that nearly connect.']] },
        { on: 'flower', say: [['Phase 2: Flowers', 'You were dealt a flower. It is set aside for a bonus, and you draw a replacement from the back of the wall. That turned out to be West Wind.']] },
        { on: 'draw', seat: 0, say: [['Phase 3: Draw', 'Each turn starts with a draw. You drew 3 of Dots. With your 1 and 2, that makes a run: your first set.']] },
        { ask: 'turn', junk: '3z 9m 2s', t: 'Phase 4: Discard', p: 'Now you hold 14, so one must go. Look for a tile with no neighbors and no twin. Pick it up, then press it again to discard.', no: 'That tile already has a partner. Look for one that stands alone: 9 of Characters, 2 of Bamboo or West Wind.', yes: 'Good. Lonely tiles go first.' },
        { on: 'discard', seat: 1, say: [['Other players\' turns', 'Play moves to your right. Each player draws one and discards one. Watch the discards, because you can sometimes take them.']] },
        { ask: 'claim', type: 'pung', t: 'Phase 5: Claim a pung', p: 'Hank discarded a Red Dragon and you hold two. You can claim a pung from any player. Choose Pung.', no: 'Passing would waste it. A pung of dragons is a set and a bonus.' },
        { ask: 'turn', junk: '3z 9m 2s', t: 'After a claim', p: 'Claimed sets lie face up for everyone to see. Claiming takes the place of drawing, so go straight to a discard. Choose another lonely tile.', no: 'Keep that one. It has a partner.', yes: 'Notice that a claim can skip players. Play carries on from you.' },
        { ask: 'claim', type: 'chow', uses: '5p 6p', t: 'Phase 5: Claim a chow', p: 'You can claim a chow only from the player on your left, and Rosa just discarded 4 of Dots. You could use it three ways. Your 1, 2, 3 is already complete, so choose the chow with 5 and 6.', no: 'That would break up your finished 1, 2, 3. Use the 5 and 6 instead.' },
        { ask: 'turn', junk: '3z 9m 2s', t: 'Last lonely tile', p: 'Three sets are done. Discard the last tile that doesn\'t fit.', no: 'Keep that one. It is part of a pair.' },
        { on: 'discard', seat: 0, say: [['You are ready', 'You have three sets and two pairs. If either pair becomes a pung, the other pair completes the hand. So you win on 8 of Dots or East Wind.']] },
        { on: 'draw', seat: 0, say: [['Keep your shape', 'You drew 6 of Bamboo. It doesn\'t help.']] },
        { ask: 'turn', junk: '6s', t: 'Keep your shape', p: 'Once you are ready, throw back anything that isn\'t a winning tile. Discard 6 of Bamboo.', no: 'Breaking up your hand now would undo it. Discard 6 of Bamboo.' },
        { ask: 'claim', type: 'win', t: 'Phase 6: Win', p: 'Hank discarded East Wind. That finishes your pung, and 8 of Dots is your pair. A win beats every other claim. Choose Win.', no: 'You could claim a pung, but this tile wins the game. Choose Win.' },
        { end: true, say: [['Phase 7: Score', 'Count the fan. All your tiles are Dots or honors: 3 fan. Red Dragon pung: 1. East is your seat wind and also the round wind: 1 each. Your own flower: 1. That makes 7 fan.'], ['Who pays', 'At 7 fan, Hank pays 96 points because he discarded the winning tile. Drawing it yourself would have added 1 fan, and all three players would have paid 64 each.'], ['That is a whole hand', 'Deal, flowers, draw, discard, claim, win, score. The dealer deals again after winning. Otherwise the deal moves to the right.']] },
      ],
      result: { total: 7, from: 2, paid: 96 },
    },
    {
      id: 'hands', name: 'Hand types', note: 'The patterns worth aiming for, then name a few yourself.',
      steps: [
        { t: 'Why patterns matter', p: 'Any four sets and a pair is complete. Patterns are what score. These are Hong Kong values. Press Hands at the top at any time to look one up.', hand: '123m 456p 789s 234s 99m' },
        { t: 'All chows: 1 fan', p: 'Four runs and a pair. Quick to build and easy to claim for, but cheap.', ref: 'All chows' },
        { t: 'Dragon pung: 1 fan', p: 'Three of any dragon. Your own wind and the round\'s wind work the same way. A pair of these is worth keeping early on.', ref: 'Dragon pung' },
        { t: 'All pungs: 3 fan', p: 'Four sets of three or four alike. Aim for it when you start with several pairs.', ref: 'All pungs' },
        { t: 'One suit with honors: 3 fan', p: 'A single suit, plus any winds and dragons. Aim for it when eight or nine of your tiles share a suit.', ref: 'One suit with honors' },
        { t: 'Seven pairs: 4 fan', p: 'Seven different pairs. You can\'t claim anything, so it is slow.', ref: 'Seven pairs' },
        { t: 'Pure one suit: 7 fan', p: 'One suit and no honors. Other players will notice if you only ever discard the other two suits.', ref: 'Pure one suit' },
        { t: 'Great dragons: 8 fan', p: 'Pungs of all three dragons. If someone has shown two, be careful with the third.', ref: 'Great dragons' },
        { t: 'Name this hand', p: 'What is the main pattern?', hand: '222p gap 777p gap 999s gap 444m gap 66z', task: { ask: ['All chows', 'All pungs', 'Pure one suit'], right: 1, no: 'Look at the sets. Are they runs, or three alike?' }, yes: 'All pungs, 3 fan. Every set is three alike.' },
        { t: 'Name this hand', p: 'What is the main pattern?', hand: '234s gap 456s gap 999s gap 222z gap 77z', task: { ask: ['One suit with honors', 'Pure one suit', 'Small dragons'], right: 0, no: 'Check whether any winds or dragons are mixed in.' }, yes: 'Bamboo plus South and White: one suit with honors, 3 fan.' },
        { t: 'Name this hand', p: 'What is the main pattern?', hand: '555z gap 666z gap 123m gap 456p gap 77z', task: { ask: ['Great dragons', 'All pungs', 'Small dragons'], right: 2, no: 'Two dragon pungs and a dragon pair. Is that the big one or the small one?' }, yes: 'Small dragons, 5 fan. With a third White Dragon it would be great dragons.' },
        { t: 'Plan from the start', p: 'This is an opening hand. Which plan fits best?', hand: '1p 3p 4p 6p 7p 7p 9p 2z 2z 6z 4m 8m 5s', task: { ask: ['One suit with honors, in Dots', 'All pungs', 'Seven pairs'], right: 0, no: 'Count the suits. One of them has seven tiles.' }, yes: 'Seven Dots, a pair of South and a dragon. Discard the Characters and Bamboo first.' },
      ],
    },
    {
      id: 'scoring', name: 'Scoring', note: 'Adding up fan, minimums, and who pays.',
      steps: [
        { t: 'Add up the patterns', p: 'In Hong Kong rules, each pattern is worth fan. Add every pattern in the hand, plus bonuses for how you won.', hand: '555z gap 123p gap 456p gap 789p gap 99p' },
        { t: 'Count this one', p: 'The Red Dragons were claimed, and you won on a discard. There are no flowers in this game. How many fan?', hand: '555z gap 123p gap 456p gap 789p gap 99p', task: { ask: ['1 fan', '4 fan', '8 fan'], right: 1, no: 'Two patterns score here: the dragon pung, and every tile being Dots or honors.' }, yes: 'One suit with honors is 3, and the Red Dragon pung is 1. That makes 4.', check: { h: '*555z 123p 456p 789p 99p', w: '9p', total: 4 } },
        { t: 'Bonuses for how you win', p: 'Add 1 fan each for drawing the winning tile yourself, winning with nothing claimed, having no flowers, or having the flower with your seat\'s number.' },
        { t: 'Count this one', p: 'Nothing was claimed, and you won on a discard. No flowers in this game. How many fan?', hand: '123m gap 456p gap 789s gap 234s gap 99m', task: { ask: ['0 fan', '1 fan', '2 fan'], right: 2, no: 'The sets are all runs. And remember the bonus for claiming nothing.' }, yes: 'All chows is 1, and a concealed hand is 1. That makes 2.', check: { h: '123m 456p 789s 234s 99m', w: '4s', total: 2 } },
        { t: 'The minimum', p: 'Most tables set a minimum, often 3 fan. A complete hand below it can\'t win, so plan your patterns early. This game starts at 1, and you can change it under House rules.' },
        { t: 'Fan to points', p: 'Each fan up to 4 doubles the payment, then it grows more slowly. At 1 fan the discarder pays 4. At 3 fan, 16. At 7 fan, 96. The limit is 10 fan unless you change it.' },
        { t: 'Who pays?', p: 'You draw the winning tile yourself in a four-player game. Who pays?', task: { ask: ['Only the dealer', 'All three other players', 'The player on your left'], right: 1, no: 'Nobody discarded the tile, so no one person is responsible.' }, yes: 'Everyone pays, each at half the discard price. Overall you earn half as much again.' },
        { t: 'Play safe', p: 'If you discard the winning tile, you pay alone. When someone has three sets showing, discard tiles they have already thrown away, or ones everyone can see.' },
        { t: 'Other versions count differently', p: 'Taiwanese counts tai on top of a base payment. Riichi counts han and fu. American-style prints the value on the hand card. Press Hands at the top to compare them.' },
      ],
    },
    {
      id: 'riichi', name: 'Riichi: a guided hand', note: 'Japanese rules: yaku, dora, declaring riichi and furiten.',
      hand: { rules: 'riichi', opt: {}, hands: { 0: '234m 56p 678s 34s 88p 9m' }, front: '1z 4z 1m 2z 7p 1m 3z 9s 4z 1p 5s', dora: '7p', ura: '1z' },
      beats: [
        { on: 'deal', say: [['You need a yaku', 'In riichi, a complete hand can\'t win unless it has a yaku, a scoring pattern. This lesson uses the easiest one: riichi itself.'], ['Dora', 'One tile in the wall is turned face up. The next tile in order is the dora, worth 1 han each. 7 of Dots is showing, so the dora is 8 of Dots. You hold two.']] },
        { ask: 'turn', junk: '1z 9m', t: 'Discard', p: 'You are two tiles from a win. Keep your hand closed: claiming a tile would rule out riichi. Discard East Wind or 9 of Characters.', no: 'That tile is part of a set or a pair. Discard East Wind or 9 of Characters.' },
        { on: 'draw', seat: 0, say: [['One tile away', 'You drew 7 of Dots, which completes 5, 6, 7. Once your last loose tile goes, you need only 2 or 5 of Bamboo.']] },
        { ask: 'turn', junk: '1z 9m', riichi: true, t: 'Declare riichi', p: 'You are one tile from winning and have claimed nothing, so you can declare. It costs a 1,000 point bet and locks your hand. Press Riichi, then discard the loose tile.', no: 'First press the Riichi button, then discard the tile that doesn\'t fit.' },
        { on: 'riichi', say: [['Your hand is locked', 'From now on you discard whatever you draw unless it wins. Everyone can see that you are ready.'], ['Furiten', 'You can\'t win on a discard if you have thrown away any tile you are waiting for. You are waiting for 2 and 5 of Bamboo and have discarded neither, so you are safe.']] },
        { ask: 'claim', type: 'win', t: 'Win', p: 'Hank discarded 5 of Bamboo. Choose Win. In Japan, players call "ron" for this.', no: 'This tile finishes your hand. Choose Win.' },
        { end: true, say: [['Count the han', 'Riichi is 1. Pinfu, all runs with a two-sided wait, is 1. All simples, with no 1s, 9s or honors, is 1. Two dora add 2. That makes 5 han.'], ['Mangan', '5 han is the first limit, called mangan. As dealer you collect 12,000, and your 1,000 bet comes back.'], ['What to remember', 'Stay closed when you can, know your yaku before you claim, and check your own discards before you wait on a tile.']] },
      ],
      result: { total: 5, from: 2, paid: 12000 },
    },
    {
      id: 'american', name: 'American-style: a guided hand', note: 'The Charleston, jokers and the hand card.',
      hand: { rules: 'american', opt: { charleston: 1 }, hands: { 0: '22p 4p 66p 8p 1m 9s 3z 5m', 1: '4p 2p 8p', 2: '7m 2z 9m', 3: '8p 3s 4z' }, extra: { 0: [34, 38, 42] }, passes: { 1: [0, 0, '4p 2p 8p'], 2: [0, '7m 2z 9m', 0], 3: ['8p 3s 4z', 0, 0] }, front: '1s 3m 8p' },
      beats: [
        { on: 'deal', say: [['A different goal', 'American-style players match a hand printed on a card. Press Card at the top to see it. All 152 tiles are in play, including 8 jokers.'], ['Pick a target', 'You have 2s, 4, 6s and 8 of Dots, a flower, a season and a joker. That points to the hand called Evens: two flowers, three 2s, two 4s, three 6s and four 8s in one suit.']] },
        { ask: 'charleston', junk: '1m 9s 3z 5m', t: 'The Charleston', p: 'Before play, everyone passes three tiles they don\'t want. The first pass goes right. Pick three tiles that aren\'t even Dots, flowers or jokers.', no: 'That one belongs to your target hand. Pass the Characters, the 9 of Bamboo or West Wind.' },
        { ask: 'charleston', junk: '1m 9s 3z 5m 3s 4z', t: 'Second pass: across', p: 'You received another 8 of Dots. New tiles are tinted green. Pass three more that don\'t fit.', no: 'Keep the even Dots, flowers and the joker.' },
        { ask: 'charleston', junk: '7m 2z 9m', t: 'Third pass: left', p: 'None of those helped. Pass all three along.', no: 'Keep the even Dots, flowers and the joker.' },
        { on: 'start', say: [['Jokers', 'You now have 2, 4 and 8 of Dots from the last pass. Your joker can stand in for any tile in a group of three or more. Here it covers the third 6. It can never fill a pair or a single.'], ['Claiming', 'You may claim a discard only to finish a group of 3, 4 or 5, or to win. There are no runs to claim.']] },
        { ask: 'turn', junk: '1s', t: 'Draw and discard', p: 'You drew 1 of Bamboo. It isn\'t in your target, so discard it.', no: 'Your target needs that. Discard 1 of Bamboo.' },
        { ask: 'claim', type: 'win', t: 'Win', p: 'Hank discarded 8 of Dots, the last tile you need. Choose Win.', no: 'You could claim a group, but this tile completes the whole hand. Choose Win.' },
        { end: true, say: [['The card sets the score', 'Evens is worth 25. Hank discarded the tile, so he pays double: 50. The others pay 25 each. Without a joker, it would all have doubled.'], ['Joker trades', 'If someone shows a group with a joker in it and you hold the real tile, you can swap them on your turn.'], ['About the card', 'This game\'s card is original. Clubs use the National Mah Jongg League card, which changes every year.']] },
      ],
      result: { total: 25, from: 2, paid: 50 },
    },
    { id: 'coach', name: 'Practice with a coach', note: 'A real Hong Kong hand against easy players, with advice at every decision.', coach: true },
  ];

  MJ.lessons = { LESSONS, K, stack };
})();

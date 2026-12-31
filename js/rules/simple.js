/* rules/simple.js - the gentlest way in: any four sets and a pair wins. */
MJ.addRules({
  id: 'simple',
  name: 'Beginner',
  blurb: 'Any four sets and a pair wins. No scoring to learn.',
  options: [
    { id: 'chow', label: 'Allow runs from discards (chow)', type: 'check', def: true },
    { id: 'pairs', label: 'Seven pairs also wins', type: 'check', def: true },
    MJ.shortWallOption,
  ],
  learn: [
    'Collect four sets and one pair (14 tiles).',
    'A set is three in a row in one suit (chow), three alike (pung), or four alike (kong).',
    'Each turn: draw one tile, then discard one.',
    'You may claim a discard to finish a set. Only the next player may claim it for a chow.',
    'The winner takes 1 point from the player who discarded, or 1 from everyone on a self-draw.',
  ],
  allowChow: o => o.chow,
  allowSevenPairs: o => o.pairs,
  score: () => ({ ok: true, total: 1, items: [{ n: 'Complete hand', v: 1 }] }),
  pay: ctx => MJ.payOut(ctx, 1),
});

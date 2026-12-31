/* layouts.js - tile stacks for the matching game.
 *
 * Every layer is drawn as text. Each character is HALF a tile wide and each
 * line is HALF a tile tall, so tiles can sit between the tiles below them.
 * A tile is marked by its top-left corner. rows() builds straight rows.
 *
 * TO ADD A LAYOUT: call MJ.addLayout({ id, name, note, slots }) where slots is
 * a list of [x, y, layer] in half-tile units. Use a multiple of 4 tiles, up to
 * 144. The menu lists it automatically, and every deal is checked for a solution.
 */
window.MJ = window.MJ || {};
(function () {
  MJ.layouts = {};
  MJ.addLayout = L => { MJ.layouts[L.id] = L; };
  /** One layer: list of [firstX, y, howMany] rows. */
  const layer = (z, rows) => rows.flatMap(([x, y, n]) => Array.from({ length: n }, (_, i) => [x + i * 2, y, z]));
  const block = (z, x, y, w, h) => layer(z, Array.from({ length: h }, (_, i) => [x, y + i * 2, w]));

  MJ.addLayout({
    id: 'turtle', name: 'Turtle', note: 'The classic. 144 tiles, five layers.', wide: true,
    slots: [
      ...layer(0, [[2, 0, 12], [6, 2, 8], [4, 4, 10], [2, 6, 12], [2, 8, 12], [4, 10, 10], [6, 12, 8], [2, 14, 12]]),
      [0, 7, 0], [26, 7, 0], [28, 7, 0],
      ...block(1, 8, 2, 6, 6), ...block(2, 10, 4, 4, 4), ...block(3, 12, 6, 2, 2), [13, 7, 4],
    ],
  });
  MJ.addLayout({
    id: 'tower', name: 'Pagoda', note: '144 tiles in a tall stack. Fits a phone held upright.',
    slots: [
      ...block(0, 0, 0, 7, 9),
      ...block(1, 1, 1, 6, 8),
      ...block(2, 3, 3, 4, 6),
      ...block(3, 5, 6, 2, 3),
      ...block(4, 6, 8, 1, 1), ...block(4, 6, 10, 1, 1), [6, 6, 4],
    ],
  });
  MJ.addLayout({
    id: 'case', name: 'Carrying case', note: '120 tiles shaped like the box, handle and all.', wide: true,
    slots: [
      ...block(0, 0, 4, 12, 6), ...layer(0, [[8, 0, 4], [8, 2, 1], [14, 2, 1]]),
      ...block(1, 3, 6, 9, 4), ...block(2, 9, 8, 3, 2),
    ],
  });
  MJ.addLayout({
    id: 'coin', name: 'Coin', note: '80 tiles in a ring, like the circle on the board.',
    slots: [
      ...layer(0, [[6, 0, 4], [3, 2, 7], [1, 4, 3], [11, 4, 3], [0, 6, 3], [12, 6, 3], [0, 8, 3], [12, 8, 3], [0, 10, 3], [12, 10, 3], [1, 12, 3], [11, 12, 3], [3, 14, 7], [6, 16, 4]]),
      ...layer(1, [[7, 1, 3], [2, 4, 2], [12, 4, 2], [1, 7, 2], [13, 7, 2], [1, 9, 2], [13, 9, 2], [2, 12, 2], [12, 12, 2], [7, 15, 3]]),
      [8, 1, 2], [2, 8, 2], [14, 8, 2], [8, 15, 2],
      [8, 8, 0], [8, 8, 1],
    ],
  });
  MJ.addLayout({
    id: 'steps', name: 'Garden steps', note: '72 tiles. A shorter game.',
    slots: [...block(0, 0, 0, 6, 6), ...block(1, 0, 2, 6, 4), ...block(2, 2, 4, 4, 2), ...block(3, 4, 4, 2, 2)],
  });
  MJ.addLayout({
    id: 'pocket', name: 'Pocket game', note: '40 tiles. A good first game, or for a few spare minutes.',
    slots: [...block(0, 0, 0, 5, 5), ...block(1, 2, 2, 3, 3), ...layer(2, [[3, 3, 2], [3, 5, 2]]), [4, 4, 3], [4, 4, 4]],
  });
  for (const L of Object.values(MJ.layouts)) { // drop a tile or two if a drawing is not a multiple of 4
    if (L.slots.length % 4) throw new Error(L.id + ' has ' + L.slots.length + ' tiles');
  }
})();

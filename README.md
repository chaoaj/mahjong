# Mahjong

A 3D mahjong table for the browser, built with Three.js and modeled on a real 152-tile set from Five Below. By Chaos for Order.

[Production URL](https://chaoaj.github.io/mahjong/)

The tile faces come from a photo of the set. The board, pine case, brass hardware, clear racks and dice are modeled from the product photos.

## Play

Open `index.html`. There is nothing to install or build. Everything except online tables works offline. It also runs from GitHub Pages as is.

**Learn**

Eight lessons: the tiles, building a hand, a guided first hand, hand types, scoring, a guided riichi hand, a guided American-style hand, and a practice hand with a coach.

**Traditional** (solo, or 2 to 4 players)

| Rules | Notes |
| --- | --- |
| Beginner | Any four sets and a pair wins |
| Hong Kong | Fan scoring, minimum of 0, 1 or 3 fan, optional flowers |
| Taiwanese 16-tile | Five sets and a pair |
| Japanese riichi | Riichi, dora, furiten, han and fu |
| American-style | All 8 jokers, Charleston, and an original practice hand card |

**Matching** (solo, or 2 to 4 players taking turns for points)

Six layouts from 40 to 144 tiles. Every deal can be solved.

**With other people**

- **One device:** choose how many people are sharing it. Tiles are covered while you pass it along.
- **Online:** one person hosts a traditional table and shares a six-character code or link. See `docs/ONLINE.md`.

Computer players fill the other seats. They come in Easy, Medium and Hard. They see only what a person in their seat would see.

**Quick reference**

Press **Hands** during a game for hand types and scoring. Open `reference.html` for a printable sheet for each rule set.

## Accessibility

Built to meet WCAG 2.1 AA and Section 508.

- Tab moves tile by tile, and arrow keys jump between tiles. Enter or Space picks a tile. Every tile has a text name for screen readers.
- Skip buttons appear on focus, so keyboard players can jump to or past the tiles.
- Plays are announced, and the **Table** window lists every visible tile as text and pictures.
- Helper numbers and letters appear on the tiles. Turn them off in Settings to match the printed set.
- No time limits. Animation, sound and single-key shortcuts can be turned off. Animation starts off if the device asks for reduced motion.
- Dragging and pinching have button equivalents in the **View** window.
- Every window closes with its Close button, Escape, or a click outside it.

## Files

| File | What it does |
| --- | --- |
| `js/tiles.js` | The 152 tiles |
| `js/hand.js` | Hand math: how far from ready, winning splits |
| `js/rules/*.js` | One file per rule set |
| `js/engine.js` | Turn order, claims, scoring flow. No drawing code |
| `js/ai.js` | Computer players and hints |
| `js/lessons.js` | The words, tiles and stacked walls for the lessons |
| `js/reference.js`, `reference.html` | Hand types and scoring, on screen and printable |
| `js/net.js` | Online tables: codes, messages, checking guests' answers |
| `js/layouts.js`, `js/matching.js` | Matching game stacks and rules |
| `js/stage.js` | The 3D scene |
| `js/ui.js`, `js/main.js` | Dialogs, settings, keyboard layer, startup |
| `js/modes/*.js` | Traditional, Matching, Online and Learn |
| `js/assets.js`, `js/lib/` | Tile art, Three.js r188 and PeerJS 1.5.5 (both MIT license) |

## Add to it

- **A rule set:** copy `js/rules/simple.js`, change the values, and add a script tag to `index.html`.
- **A matching layout:** call `MJ.addLayout()` in `js/layouts.js`.
- **A lesson:** add to `LESSONS` in `js/lessons.js`. Use `steps` for pages with small tasks, or `hand` and `beats` for a guided hand.
- **American hands:** edit `CARD` in `js/rules/american.js`. The National Mah Jongg League card is copyrighted, so it is not included.
- **A game mode:** add an object to `MJ.modes` with `name`, `blurb`, `defaults`, `form()` and `start()`. The menu lists it automatically.

## Test

```
node tests/run.mjs
```

Checks hand math against brute force, scoring against published values, full computer matches under every rule set, that online guests are never sent hidden tiles, that every example on the reference sheet scores what it says, that every guided lesson plays to the end, and that every matching layout can be solved.

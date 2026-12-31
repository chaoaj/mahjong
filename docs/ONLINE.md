# Online play: the plan

Not built yet. The engine is ready for it: people in different places can join a table with a session code, and computer players fill empty seats.

## Why it fits

`js/engine.js` never touches the page. It asks each seat for a decision through an **agent**, and it doesn't care whether that agent is a person here, a computer player, or someone on another device.

```js
const agent = {
  async turn(view, options)       { /* {type:'discard', id} | {type:'win'} | {type:'kong', index} ... */ },
  async claim(view, options)      { /* {type:'pass'} | {type:'pung', index} ... */ },
  async charleston(view, options) { /* {ids:[a, b, c]} */ },
};
```

- `view` and every answer are plain JSON, so they can be sent as messages.
- `engine.viewFor(seat)` leaves out other hands and the wall. A test fails if a hidden tile ever leaks.
- The engine checks every answer against the legal options, so a modified client can't make an illegal play.
- `js/modes/traditional.js` draws only from the view, and seats are placed relative to `this.me`.

## Session flow

1. The host picks rules and presses **Host a table**. They get a six-character code, such as `7KQ-4MD`. Leave out 0, O, 1, I and L.
2. Others enter the code and a display name. No accounts.
3. The host starts. Empty seats become computer players.
4. The engine runs in **one place only**. Everyone else sends decisions and receives views.

## Messages

| Direction | Message |
| --- | --- |
| Player to host | `{t:'join', code, name}` |
| Host to player | `{t:'seat', seat, token}` |
| Host to player | `{t:'event', type, data, view}` after each engine event |
| Host to player | `{t:'ask', id, what, options, view}` |
| Player to host | `{t:'answer', id, value}` |

Send each player only `viewFor(theirSeat)`. Some event data also needs trimming before it is sent: `draw` carries the drawn tile's `id`, and `pass` carries everyone's Charleston tiles in `received`.

## Where the engine runs

| Option | Good | Watch out for |
| --- | --- | --- |
| Host's browser, WebRTC (PeerJS) | No server to pay for, works from GitHub Pages | The host could inspect hidden tiles; the game ends if the host leaves |
| Small WebSocket server (Node, or a Cloudflare Durable Object) | Fair, and players can reconnect | Needs hosting |

The engine runs in Node unchanged. `tests/load.mjs` shows how to load it.

## Still to build

- A lobby mode in `MJ.modes`, with host and join forms
- `RemoteAgent` (host side), and a client that turns `ask` messages into prompts
- Reconnecting with the saved `token`, and a computer player that takes over a dropped seat
- A turn timer the host can turn off or extend, to keep meeting WCAG 2.2.1
- Shared matching games: send `{a, b}` pairs and run `Matching` on the host

# Online tables

One player hosts. Friends join with a six-character code such as `7KQ-4MD`, or a join link. There is no game server and there are no accounts.

## How it works

The engine runs in **one place: the host's browser**. Every seat is an agent that answers the engine's questions, so a friend, a computer player and the host all look the same to it.

1. The host opens a table. `js/net.js` makes a code and registers it with PeerJS, a free public service that introduces browsers to each other.
2. A guest enters the code. The two browsers then talk directly over WebRTC, or through a PeerJS relay when a direct path is blocked.
3. After each play, the host sends each guest what their own seat can see.
4. When a guest has a decision to make, the host sends the choices and waits for an answer.

| Direction | Message |
| --- | --- |
| Guest to host | `{t:'hello', v, name, token}` |
| Host to guest | `{t:'seat', seat, token, code}` or `{t:'no', why}` |
| Host to guest | `{t:'table', roster, started}` |
| Host to guest | `{t:'event', type, data, view}` |
| Host to guest | `{t:'ask', id, what, options, view}` |
| Guest to host | `{t:'answer', id, value}` |
| Host to guest | `{t:'took', id}` when the computer answered instead |
| Both | `{t:'ping'}`, and `{t:'bye'}` from a guest who leaves |

If you change a message, raise `VERSION` in `js/net.js` so old and new pages don't mix.

## What to expect

- **Empty seats** are played by the computer. Friends can take one over at any point in the game.
- **Dropped connections:** the guest's page keeps trying to rejoin the same seat. After 20 seconds the computer plays for them until they return.
- **Slow players:** there is no turn timer, which keeps the game within WCAG 2.2.1. The host can hand a seat to the computer from the **Players** window.
- **The host must keep the page open.** If the host leaves, reloads, or locks their phone, the game stops. A computer makes the best host.

## Limits to know about

- **The host could cheat.** All tiles are in the host's browser, so someone with developer tools could look. Guests can't: they are never sent hidden tiles, and their answers are checked before they count.
- **Some school and work networks block WebRTC.** Players see a message suggesting another network.
- **Players' browsers learn each other's IP addresses,** as with any direct connection.
- **The public PeerJS service has no uptime promise.** To run your own, install the `peer` package on any Node host and point the game at it before a table opens:

```js
MJ.net.cfg.peer = { host: 'peer.example.edu', port: 443, path: '/', secure: true };
```

## Ideas for later

- Online matching games
- Spectators
- A small Node server running the same engine, so nobody has to host and nobody can peek. `tests/load.mjs` shows how to load the engine in Node

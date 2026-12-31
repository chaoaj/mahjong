/* matching.js - rules for the matching game (no drawing in here).
 *
 * A tile is FREE when nothing is on top of it and its left or right side is
 * open. Remove tiles two at a time by matching free tiles.
 * Deals are built backwards from a finished game, so each one can be solved.
 */
window.MJ = window.MJ || {};
(function () {
  class Matching {
    constructor({ layout, rng = Math.random, flowers = 'any' }) {
      this.layout = layout; this.rng = rng; this.flowers = flowers;
      this.t = layout.slots.map(([x, y, z]) => ({ x, y, z, gone: false, id: -1 }));
      this.history = []; this.solution = [];
      this.link();
      this.fill(this.pool(this.t.length));
    }
    get left() { return this.t.reduce((a, t) => a + (t.gone ? 0 : 1), 0); }
    kind(i) { return MJ.kindOf[this.t[i].id]; }

    /** Work out which tiles cover or sit beside each other. */
    link() {
      const near = (a, b) => Math.abs(a - b) < 2;
      this.t.forEach(t => { t.over = []; t.lefts = []; t.rights = []; });
      this.t.forEach((a, i) => { if (!a.gone) this.t.forEach((b, j) => {
        if (i === j || b.gone) return;
        if (b.z === a.z + 1 && near(a.x, b.x) && near(a.y, b.y)) a.over.push(j);
        if (b.z === a.z && near(a.y, b.y)) { if (b.x === a.x - 2) a.lefts.push(j); if (b.x === a.x + 2) a.rights.push(j); }
      }); });
    }
    isFree(i, gone = j => this.t[j].gone) {
      const t = this.t[i];
      if (gone(i)) return false;
      const clear = l => l.every(gone);
      return clear(t.over) && (clear(t.lefts) || clear(t.rights));
    }
    matches(a, b) {
      if (a === b) return false;
      const p = this.kind(a), q = this.kind(b);
      if (p === q) return true;
      if (this.flowers !== 'any') return false;
      return (p >= 34 && p < 38 && q >= 34 && q < 38) || (p >= 38 && p < 42 && q >= 38 && q < 42);
    }
    free() { return this.t.map((_, i) => i).filter(i => this.isFree(i)); }
    pairs() {
      const f = this.free(), out = [];
      for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) if (this.matches(f[i], f[j])) out.push([f[i], f[j]]);
      return out;
    }

    /** Pairs of tile IDs to deal, taken from the real box of tiles. */
    pool(n) {
      const groups = [];
      for (let k = 0; k < 34; k++) groups.push([k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 3]);
      if (this.flowers === 'any') groups.push([136, 137, 138, 139], [140, 141, 142, 143]);
      else groups.push([144, 145, 146, 147], [148, 149, 150, 151]); // exact match: 8 jokers stand in for the one-of-a-kind flowers
      MJ.shuffle(groups, this.rng);
      return groups.slice(0, n / 4).flatMap(g => { const s = MJ.shuffle(g.slice(), this.rng); return [[s[0], s[1]], [s[2], s[3]]]; });
    }
    /** Place pairs by playing the empty layout backwards. */
    fill(pairs) {
      const live = this.t.map((_, i) => i).filter(i => !this.t[i].gone);
      for (let tries = 0; tries < 400; tries++) {
        const out = new Set(), order = [], gone = j => this.t[j].gone || out.has(j);
        while (out.size < live.length) {
          const f = live.filter(i => !out.has(i) && this.isFree(i, gone));
          if (f.length < 2) break;
          // Prefer tall and wide spots a little, which avoids most dead ends.
          const pick = () => { let b = -1, bs = -1; for (let q = 0; q < 2; q++) { const i = Math.floor(this.rng() * f.length), s = this.t[f[i]].z + this.rng() * 2.5; if (s > bs) { bs = s; b = i; } } return f.splice(b, 1)[0]; };
          const a = pick(), b = pick();
          out.add(a); out.add(b); order.push([a, b]);
        }
        if (out.size < live.length) continue;
        const p = MJ.shuffle(pairs.slice(), this.rng);
        order.forEach(([a, b], i) => { this.t[a].id = p[i][0]; this.t[b].id = p[i][1]; });
        this.solution = order;
        return true;
      }
      return false;
    }
    remove(a, b) {
      this.t[a].gone = this.t[b].gone = true;
      this.history.push([a, b]);
    }
    undo() {
      const p = this.history.pop(); if (!p) return null;
      p.forEach(i => { this.t[i].gone = false; });
      return p;
    }
    /** Mix the remaining tiles in place. If their shape can't be solved, spread them out flat. */
    reshuffle() {
      const live = this.t.map((_, i) => i).filter(i => !this.t[i].gone), byKey = {};
      for (const i of live) { const k = this.kind(i), key = this.flowers === 'any' && k >= 34 && k < 42 ? (k < 38 ? 'f' : 's') : k; (byKey[key] = byKey[key] || []).push(this.t[i].id); }
      const pairs = Object.values(byKey).flatMap(l => { const o = []; for (let i = 0; i < l.length; i += 2) o.push([l[i], l[i + 1]]); return o; });
      this.history = [];
      this.link();
      if (this.fill(pairs)) return;
      const per = Math.max(4, Math.ceil(Math.sqrt(live.length * 1.2)));
      live.forEach((i, n) => { Object.assign(this.t[i], { x: (n % per) * 3, y: Math.floor(n / per) * 3, z: 0 }); });
      this.link(); this.fill(pairs);
    }
    /** Points for the versus game: rarer tiles and higher layers are worth more. */
    points(a, b) {
      const k = this.kind(a), base = k >= 34 ? 5 : k >= 31 ? 4 : k >= 27 ? 3 : MJ.isTerminal(k) ? 2 : 1;
      return base + this.t[a].z + this.t[b].z;
    }
    /** Computer move for the versus game. */
    aiMove(level) {
      const p = this.pairs(); if (!p.length) return null;
      if (level === 'easy') return p[Math.floor(this.rng() * p.length)];
      let best = null, bs = -99;
      for (const [a, b] of p) {
        let s = this.points(a, b) + this.rng() * .5;
        if (level === 'hard') { // look ahead one reply
          this.t[a].gone = this.t[b].gone = true;
          s -= Math.max(0, ...this.pairs().map(q => this.points(...q)));
          this.t[a].gone = this.t[b].gone = false;
        }
        if (s > bs) { bs = s; best = [a, b]; }
      }
      return best;
    }
  }
  MJ.Matching = Matching;
})();

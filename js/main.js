/* main.js - starts the page, sizes everything, and opens the menu. */
window.MJ = window.MJ || {};
(function () {
  const { $, h, dialog, store, settings } = MJ.ui, U = MJ.ui;
  const app = MJ.app = {
    stage: null, mode: null, modeId: null, keyboard: false, handH: 0,
    get portrait() { return innerHeight > innerWidth; },

    /** Give the table whatever room the bars and hand leave free. */
    layout() {
      const p = $('play'), w = p.clientWidth, ht = p.clientHeight, s = this.stage; if (!w || !ht) return;
      const short = innerHeight <= 520 && innerWidth > innerHeight, bar = short ? 4 : this.portrait ? 104 : 62; // short screens put prompts beside the board
      document.body.classList.toggle('short', short); $('actions').style.bottom = this.handH + 8 + 'px';
      s.rect = { x: 6, y: 12, w: (short ? w * .64 : w) - 12, h: Math.max(80, ht - this.handH - bar - 16) };
      if (s.w !== w || s.h !== ht) s.resize(w, ht); else s.fit();
    },
    setHandHeight(px) { if (px !== this.handH) { this.handH = px; if (this.boardFit) this.layout(); } else if (this.needFit) this.layout(); this.needFit = false; },
    boardPts() { this.stage.fitPts = [[-MJ.HALF, -MJ.HALF], [MJ.HALF, -MJ.HALF], [-MJ.HALF, MJ.HALF], [MJ.HALF, MJ.HALF]].map(([x, z]) => new THREE.Vector3(x, 0, z)).concat([-5, 5].map(x => new THREE.Vector3(x, 1, -8.6))); this.boardFit = this.needFit = true; },

    start(id, cfg) {
      this.starting = true; setTimeout(() => { this.starting = false; }, 200); // let focus go to the tiles, not back to the menu button
      if (this.mode) this.mode.stop();
      U.clearOverlay(); U.closeAll(); this.modeId = id; this.cfg = cfg; $('seats').replaceChildren(); if (document.activeElement) document.activeElement.blur();
      this.boardPts(); this.mode = null; this.mode = MJ.modes[id].start(cfg);
    },
    again() { if (this.mode && this.mode.again) this.mode.again(); else this.start(this.modeId, this.cfg); },

    /** join: a table code from an invitation link. */
    menu(join) {
      const saved = store.get('setup', {}); if (join) { saved.mode = 'online'; saved.online = { ...saved.online, role: 'join', code: join }; }
      let id = MJ.modes[saved.mode] ? saved.mode : 'traditional';
      const cfgs = {}; for (const [k, m] of Object.entries(MJ.modes)) cfgs[k] = { ...JSON.parse(JSON.stringify(m.defaults)), ...(saved[k] || {}) };
      if (cfgs.traditional && !MJ.rules[cfgs.traditional.rules]) cfgs.traditional.rules = 'hongkong';
      const err = h('p.error', { role: 'alert' }), go = h('button.main', { type: 'button', onclick: () => {
        save(); const bad = MJ.modes[id].check && MJ.modes[id].check(cfgs[id]); form.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
        if (bad) { err.textContent = bad.text; const f = form.querySelector(`[data-field="${bad.id}"]`); if (f) { f.setAttribute('aria-invalid', 'true'); f.focus(); } return; }
        this.start(id, cfgs[id]);
      } });
      const save = () => { store.set('setup', { mode: id, ...cfgs }); err.textContent = ''; go.textContent = MJ.modes[id].startLabel ? MJ.modes[id].startLabel(cfgs[id]) : 'Start game'; }, form = h('div');
      const draw = () => form.replaceChildren(MJ.modes[id].form(cfgs[id], save));
      draw(); save();
      const d = dialog({
        title: 'Mahjong', id: 'menu', onclose: () => { if (!this.mode) this.idle(); },
        body: [U.radios('Game', 'mode', Object.entries(MJ.modes).map(([k, m]) => [k, m.name, m.blurb]), id, v => { id = v; draw(); save(); }, 'cards modes'), form],
        foot: [err, go, h('button', { type: 'button', onclick: () => U.helpDialog(id === 'traditional' ? cfgs.traditional.rules : null) }, 'How to play'), h('button', { type: 'button', onclick: () => MJ.reference.open(cfgs.traditional.rules) }, 'Hands and scoring'), h('button', { type: 'button', onclick: U.settingsDialog }, 'Settings')],
      });
      return d;
    },
    idle() { U.actions('', [{ label: 'New game', main: true, on: () => this.menu() }]); },

    /** Before a game starts: the full set laid out on the board, as in the box photo. */
    display() {
      const t = [], W = MJ.TILE.W + .015, H = MJ.TILE.H + .015, D = MJ.TILE.D, put = (id, x, z) => t.push({ key: 't' + id, zone: 'wall', face: MJ.kindOf[id], ...MJ.seatPlace(0, x, D / 2, z, 'up') });
      for (let k = 0; k < 9; k++) for (let c = 0; c < 4; c++) { put(k * 4 + c, -6.6 + k * W, -5.4 + c * H); put((18 + k) * 4 + c, .5 + k * W, -5.4 + c * H); put((9 + k) * 4 + c, .5 + k * W, -.9 + c * H); }
      for (let k = 0; k < 7; k++) for (let c = 0; c < 4; c++) put((27 + k) * 4 + c, -6.6 + k * W, -.9 + c * H);
      for (let c = 0; c < 4; c++) { put(140 + c - 0, -6.6 + 7 * W, -.9 + c * H); put(136 + c, -6.6 + 8 * W, -.9 + c * H); }
      for (let j = 0; j < 8; j++) put(144 + j, -2.4 + j * W, 4.3);
      this.stage.showTable(t, null, true); this.stage.rollDice([4, 3], [5.2, 4.3], false);
    },
  };

  // ---- input on the 3D view --------------------------------------------------
  function pointer(el) {
    const pts = new Map(); let moved = 0, start = 0, pinch = null; const tip = $('tip');
    const at = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('pointerdown', e => { app.keyboard = false; el.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); moved = pts.size > 1 ? 99 : 0; start = performance.now(); tip.hidden = true; pinch = null; });
    el.addEventListener('pointermove', e => {
      const p = at(e), old = pts.get(e.pointerId), s = app.stage;
      if (!old) { // hovering with a mouse
        if (e.pointerType !== 'mouse' || !app.mode) return; const hit = s.pick(...p), t = app.mode.label ? app.mode.label(hit) : ''; tip.hidden = !t; el.style.cursor = t ? 'pointer' : 'grab';
        if (t) { tip.textContent = t; tip.style.left = Math.min(p[0] + 14, s.w - tip.offsetWidth - 6) + 'px'; tip.style.top = Math.max(4, p[1] - 38) + 'px'; } return;
      }
      const dx = p[0] - old[0], dy = p[1] - old[1]; moved += Math.hypot(dx, dy); pts.set(e.pointerId, p);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (pinch) { zoomAt(c, d / pinch.d); s.setView({ px: s.view.px + c[0] - pinch.c[0], py: s.view.py + c[1] - pinch.c[1] }); } pinch = { d, c };
      } else if (moved > 8) { if (s.view.zoom > 1.02 && !e.shiftKey) s.setView({ px: s.view.px + dx, py: s.view.py + dy }); else s.setView({ az: s.view.az - dx * .25, el: s.view.el + dy * .2 }); }
    });
    const up = e => { const p = pts.get(e.pointerId); pts.delete(e.pointerId); pinch = null; if (e.type === 'pointerup' && p && moved <= 8 && performance.now() - start < 900 && app.mode) app.mode.tap(app.stage.pick(...p)); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', () => { tip.hidden = true; });
    el.addEventListener('wheel', e => { e.preventDefault(); zoomAt(at(e), Math.exp(-e.deltaY * .0016)); }, { passive: false });
    function zoomAt(c, f) { const s = app.stage, v = s.view, z = Math.min(4, Math.max(1, v.zoom * f)), k = z / v.zoom, cx = c[0] - (s.rect.x + s.rect.w / 2), cy = c[1] - (s.rect.y + s.rect.h / 2); s.setView(z === 1 ? { zoom: 1, px: 0, py: 0 } : { zoom: z, px: cx - (cx - v.px) * k, py: cy - (cy - v.py) * k }); }
  }
  addEventListener('keydown', e => {
    if (['Tab', 'Enter', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) app.keyboard = true;
    if (e.key === 'Escape') $('tip').hidden = true;
    if (!settings.keys || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase(), s = app.stage; if (!s) return;
    if (k === 'v') { e.preventDefault(); U.viewDialog(); } else if (k === '+' || k === '=') s.setView({ zoom: s.view.zoom * 1.2 }); else if (k === '-') s.setView({ zoom: s.view.zoom / 1.2 });
    else if (app.mode && app.mode.key && app.mode.key(k)) e.preventDefault();
  });

  $('overlay').addEventListener('scroll', e => { e.target.scrollTop = e.target.scrollLeft = 0; }); // focus must never shift the buttons off their tiles
  $('toTiles').addEventListener('click', () => { if (document.querySelector('#overlay [role=group] button')) U.focusTile(); else ($('buttons').querySelector('button') || $('btnMenu')).focus(); });

  // ---- go --------------------------------------------------------------------
  $('btnMenu').addEventListener('click', () => app.menu());
  MJ.faces.setLabels(settings.labels);
  MJ.faces.ready.then(() => {
    try { app.stage = new MJ.Stage($('view')); } catch (e) { console.error(e); U.dialog({ title: '3D graphics are unavailable', narrow: true, body: h('p', {}, 'This game needs WebGL. Turn on hardware acceleration in your browser settings, or try another browser.') }); return; }
    app.stage.onView = U.place; U.applySettings(); app.boardPts(); app.stage.view.el = 62; app.stage.home = { az: 0, el: 62 }; app.layout(); app.display(); pointer($('view'));
    let last = ''; new ResizeObserver(() => { const k = $('play').clientWidth + 'x' + $('play').clientHeight; if (k === last) return; last = k; app.layout(); if (app.mode && app.mode.relayout) app.mode.relayout(); }).observe($('play'));
    $('status').textContent = 'Chaos for Order';
    const join = MJ.net.cleanCode(location.search); if (join) history.replaceState(null, '', location.pathname); // so a reload doesn't rejoin by itself
    app.menu(join);
  }).catch(e => { console.error(e); $('status').textContent = 'The tile art could not be loaded.'; });
})();

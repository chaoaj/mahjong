/* ui.js - page controls shared by every mode: dialogs, prompts, settings,
 * announcements, and the invisible buttons that make 3D tiles work with a
 * keyboard or screen reader. */
window.MJ = window.MJ || {};
(function () {
  const $ = id => document.getElementById(id);
  /** Tiny element builder: h('button.main', {onclick}, 'Text', child) */
  function h(tag, attrs, ...kids) {
    const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div');
    if (cls.length) e.className = cls.join(' ');
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && typeof v !== 'string' && k !== 'maxlength') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(9)) if (c != null && c !== false) e.append(c);
    return e;
  }

  // ---- saved settings -------------------------------------------------------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('mahjong.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mahjong.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const settings = Object.assign({ labels: true, sound: true, motion: !calm, pace: 'normal', oneTap: false, keys: true, shade: true, askChow: true }, store.get('settings', {}));
  const saveSettings = () => { store.set('settings', settings); applySettings(); };
  function applySettings() {
    MJ.sound.set(settings.sound);
    if (!MJ.app || !MJ.app.stage) return;
    MJ.app.stage.speed = settings.motion ? { slow: 520, normal: 360, fast: 200 }[settings.pace] : 0;
    if (MJ.faces.labels !== settings.labels) { MJ.faces.setLabels(settings.labels); MJ.app.stage.refreshFaces(); }
    if (MJ.app.mode && MJ.app.mode.refresh) MJ.app.mode.refresh();
  }
  const pause = () => ({ slow: 1100, normal: 560, fast: 180 }[settings.pace]);

  // ---- announcements ----------------------------------------------------------
  let queue = [], timer = 0;
  /** Spoken by screen readers. Nearby messages are joined so none are cut off. */
  function say(text, urgent) {
    if (!text) return;
    if (urgent) { $('alert').textContent = ''; setTimeout(() => { $('alert').textContent = text; }, 30); return; }
    queue.push(text); clearTimeout(timer);
    timer = setTimeout(() => { $('live').textContent = queue.join(' '); queue = []; }, 250);
  }

  // ---- dialogs: every one closes by button, Escape, or a click outside -----------
  function dialog({ title, body, foot, narrow, onclose, id }) {
    const tid = 'dlg' + Math.random().toString(36).slice(2, 7);
    const head = h('h2', { id: tid, tabindex: '-1' }, title);
    const d = h('dialog' + (narrow ? '.narrow' : ''), { 'aria-labelledby': tid, 'data-id': id || '' },
      h('div.d-head', {}, head, h('button.d-close', { type: 'button', onclick: () => d.close(), 'aria-label': 'Close ' + title }, 'Close')),
      h('div.d-body', {}, body), foot && foot.length ? h('div.d-foot', {}, foot) : null);
    const back = document.activeElement; let downOut = false;
    const outside = e => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
    d.addEventListener('pointerdown', e => { downOut = outside(e); });
    d.addEventListener('click', e => { if (downOut && outside(e)) d.close(); });
    d.addEventListener('close', () => { d.remove(); if (!MJ.app.starting && back && back.isConnected && back !== document.body) back.focus(); if (onclose) onclose(d.returnValue); });
    const db = d.querySelector('.d-body'); // long text-only windows must scroll by keyboard
    if (!db.querySelector('button, input, select, summary')) Object.entries({ tabindex: '0', role: 'region', 'aria-labelledby': tid }).forEach(([k, v]) => db.setAttribute(k, v));
    $('dialogs').append(d); d.showModal(); head.focus(); d.querySelector('.d-body').scrollTop = 0;
    return d;
  }
  const closeAll = () => document.querySelectorAll('dialog[open]').forEach(d => d.close());

  // ---- form pieces ---------------------------------------------------------------
  let uid = 0;
  /** Radio group drawn as cards. choices: [value, label, note?, picture?] */
  function radios(legend, name, choices, value, onchange, cls = 'seg') {
    const n = name + (++uid);
    return h('fieldset', {}, h('legend', {}, legend), h('div.' + cls.split(' ').join('.'), {}, choices.map(([v, label, note, pic]) =>
      h('label.pick', {}, h('input', { type: 'radio', name: n, value: String(v), checked: String(v) === String(value), onchange: () => onchange(v) }), pic, h('b', {}, label), note ? h('span', {}, note) : null))));
  }
  function field(o, value, onchange) {
    const id = 'f' + (++uid), hid = o.help ? id + 'h' : null; let input;
    if (o.type === 'text') input = h('input', { type: 'text', id, value: value || '', maxlength: String(o.max || 40), autocomplete: o.auto || 'off', autocapitalize: o.caps || 'words', spellcheck: 'false', placeholder: o.hint || null, 'data-field': o.id || null, 'aria-describedby': hid, oninput: e => onchange(e.target.value) });
    else if (o.type === 'check') input = h('input', { type: 'checkbox', id, checked: !!value, 'aria-describedby': hid, onchange: e => onchange(e.target.checked) });
    else input = h('select', { id, 'aria-describedby': hid, onchange: e => { const c = o.choices.find(c => String(c[0]) === e.target.value); onchange(c[0]); } }, o.choices.map(([v, l]) => h('option', { value: String(v), selected: String(v) === String(value) }, l)));
    return h('div.field', {}, h('label', { for: id }, o.label), input, o.help ? h('small', { id: hid }, o.help) : null);
  }
  /** A labelled row of tile pictures. */
  function tileRow(ids, label, w = 32) {
    return h('ul.row-tiles', { 'aria-label': label }, ids.map(id => (id === 'gap' ? h('li.gap', { 'aria-hidden': 'true' }) : h('li', {}, MJ.faces.icon(MJ.kindOf[id], w, MJ.name(id))))));
  }

  // ---- the action bar ---------------------------------------------------------------
  /** prompt: text or [icon, text]; actions: [{label, main, on, icon, pressed, desc}] */
  function actions(prompt, list = [], focus) {
    const p = $('prompt'); p.replaceChildren(...[prompt].flat().filter(Boolean));
    const had = $('buttons').contains(document.activeElement);
    $('buttons').replaceChildren(...list.map(a => h('button' + (a.main ? '.main' : ''), { type: 'button', onclick: a.on, 'aria-pressed': a.pressed == null ? null : String(a.pressed), 'aria-label': a.desc || null }, a.icon, a.label)));
    if ((focus || had) && list.length && !document.querySelector('dialog[open]')) $('buttons').firstElementChild.focus();
  }
  /** A short notice near the top of the table. Callers announce it with say(). */
  let toastTimer = 0;
  function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 7000); }
  function tools(list) {
    $('tools').replaceChildren(...list.map(a => h('button', { type: 'button', onclick: a.on, 'aria-label': a.desc || null, 'aria-keyshortcuts': a.key || null }, a.label)));
  }

  // ---- keyboard and screen reader layer over the 3D tiles --------------------------------
  const layer = { groups: {}, list: new Map() };
  /** list: [{key, label, rect:()=>{x,y,w,h}, pressed, on}]. Tab steps through every tile in order; arrow keys jump to the nearest one. */
  function overlay(group, label, list) {
    let g = layer.groups[group];
    if (!g) { g = layer.groups[group] = { el: h('div', { role: 'group' }), items: new Map(), skip: h('button.skip', { type: 'button', onclick: () => { const t = document.querySelector('#buttons button') || document.querySelector('#tools button') || $('btnMenu'); t.focus(); } }, 'Skip past the tiles') }; $('overlay').append(g.skip, g.el); g.el.addEventListener('keydown', e => arrows(g, e)); }
    g.el.setAttribute('aria-label', label); g.el.hidden = !list.length; g.skip.hidden = list.length < 8;
    const keep = new Set(list.map(l => l.key)), focused = document.activeElement, lostFocus = [...g.items.values()].some(x => x.el === focused && !keep.has(x.key));
    const old = lostFocus && focused.getBoundingClientRect();
    for (const [k, x] of g.items) if (!keep.has(k)) { x.el.remove(); g.items.delete(k); }
    list.forEach((l, i) => {
      let x = g.items.get(l.key);
      if (!x) { x = { key: l.key, el: h('button', { type: 'button' }) }; x.el.addEventListener('click', () => x.on && x.on()); x.el.addEventListener('focus', () => { if (group !== 'hand') reveal(x); }); g.items.set(l.key, x); }
      Object.assign(x, l); x.el.textContent = l.label; x.el.setAttribute('aria-label', l.label);
      if (l.pressed == null) x.el.removeAttribute('aria-pressed'); else x.el.setAttribute('aria-pressed', String(l.pressed));
      if (g.el.children[i] !== x.el) { const f = document.activeElement === x.el; g.el.insertBefore(x.el, g.el.children[i] || null); if (f) x.el.focus(); }
    });
    place(); if (lostFocus && list.length) nearest(g, old).el.focus();
    return g;
  }
  /** When zoomed in, slide the table so the focused tile is on screen. */
  function reveal(x) {
    const s = MJ.app.stage, r = x.rect && x.rect(); if (!r || s.view.zoom <= 1) return;
    const R = s.rect, m = 8, over = (a, len, b, size) => (a < b + m ? b + m - a : a + len > b + size - m ? b + size - m - a - len : 0), dx = over(r.x, r.w, R.x, R.w), dy = over(r.y, r.h, R.y, R.h);
    if (dx || dy) s.setView({ px: s.view.px + dx, py: s.view.py + dy });
  }
  /** Put the keyboard on a tile whose label contains this text, or on the first tile. */
  function focusTile(text) { const b = [...document.querySelectorAll('#overlay [role=group] button')], t = (text && b.find(x => x.textContent.includes(text))) || b[0]; if (t) t.focus(); }
  const mid = r => [r.left + r.width / 2, r.top + r.height / 2];
  function nearest(g, r) { const [x, y] = mid(r); let b = null, bd = 1e9; for (const i of g.items.values()) { const [a, c] = mid(i.el.getBoundingClientRect()), d = Math.hypot(a - x, c - y); if (d < bd) { bd = d; b = i; } } return b; }
  function arrows(g, e) {
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; const all = [...g.items.values()];
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); all[e.key === 'Home' ? 0 : all.length - 1].el.focus(); return; }
    if (!dir) return; e.preventDefault(); e.stopPropagation();
    const cur = document.activeElement, [x, y] = mid(cur.getBoundingClientRect()); let b = null, bd = 1e9;
    for (const i of all) if (i.el !== cur) { const [a, c] = mid(i.el.getBoundingClientRect()), along = (a - x) * dir[0] + (c - y) * dir[1], off = Math.abs((a - x) * dir[1]) + Math.abs((c - y) * dir[0]); if (along < 3) continue; const d = along + off * 2.2; if (d < bd) { bd = d; b = i; } }
    if (b) b.el.focus();
  }
  function place() {
    for (const g of Object.values(layer.groups)) for (const x of g.items.values()) {
      const r = x.rect && x.rect(); if (!r) continue;
      Object.assign(x.el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    }
  }
  const clearOverlay = () => { for (const g of Object.values(layer.groups)) { g.el.remove(); g.skip.remove(); } layer.groups = {}; };

  // ---- common dialogs ---------------------------------------------------------------------
  const SETTINGS = [
    { id: 'labels', type: 'check', label: 'Helper numbers and letters on tiles', help: 'Adds 1 to 9 on suit tiles, E S W N on winds, and R G Wh on dragons. Turn off to match the printed set exactly.' },
    { id: 'pace', type: 'select', label: 'Computer player pace', choices: [['slow', 'Relaxed'], ['normal', 'Normal'], ['fast', 'Fast']] },
    { id: 'oneTap', type: 'check', label: 'Discard with one tap', help: 'Off: the first tap picks a tile up, the second discards it.' },
    { id: 'askChow', type: 'check', label: 'Offer me chows (runs)', help: 'Turn off to be asked only about pungs, kongs and wins.' },
    { id: 'shade', type: 'check', label: 'Shade blocked tiles in the matching game' },
    { id: 'motion', type: 'check', label: 'Animate tiles', help: 'Starts off if your device asks for reduced motion.' },
    { id: 'sound', type: 'check', label: 'Sound' },
    { id: 'keys', type: 'check', label: 'Single-key shortcuts', help: 'H hint, R hands and scoring, V view, T table list, U undo, plus and minus to zoom.' },
  ];
  function settingsDialog() {
    dialog({ title: 'Settings', id: 'settings', body: SETTINGS.map(s => field(s, settings[s.id], v => { settings[s.id] = v; saveSettings(); })) });
  }
  function viewDialog() {
    const s = MJ.app.stage, b = (label, fn) => h('button', { type: 'button', onclick: fn }, label);
    dialog({
      title: 'View', id: 'view', narrow: true, body: [h('div.views', {},
        b('From my seat', () => s.resetView()), b('From above', () => s.setView({ az: 0, el: 89, zoom: 1, px: 0, py: 0 })),
        b('Zoom in', () => s.setView({ zoom: s.view.zoom * 1.3 })), b('Zoom out', () => s.setView({ zoom: s.view.zoom / 1.3 })),
        b('Turn left', () => s.setView({ az: s.view.az - 12 })), b('Turn right', () => s.setView({ az: s.view.az + 12 })),
        b('Tilt up', () => s.setView({ el: s.view.el + 9 })), b('Tilt down', () => s.setView({ el: s.view.el - 9 })),
        b('Move left', () => s.setView({ px: s.view.px + 60 })), b('Move right', () => s.setView({ px: s.view.px - 60 })),
        b('Move up', () => s.setView({ py: s.view.py + 60 })), b('Move down', () => s.setView({ py: s.view.py - 60 }))),
      h('p.note', {}, 'You can also drag the table to turn it, and pinch or scroll to zoom.')],
    });
  }
  function helpDialog(first) {
    const pic = (k, name) => h('li', {}, MJ.faces.icon(k, 46), name);
    const rules = Object.values(MJ.rules);
    dialog({
      title: 'How to play', id: 'help', body: [
        h('p', {}, 'Brand new? Choose Learn in the menu for short lessons and guided hands.'), h('h3', {}, 'Traditional mahjong'), h('p', {}, 'Build a winning hand by drawing and discarding, one tile at a time. Claim another player\'s discard when it completes a set.'),
        h('h3', {}, 'Matching'), h('p', {}, 'Clear the board two tiles at a time. Pick two tiles that match. A tile can be picked when nothing is on top of it and its left or right side is open.'),
        h('h3', {}, 'Playing with other people'), h('p', {}, 'On one device: choose how many people are sharing it. Tiles stay hidden while you pass it along. On separate devices: choose Online. One person hosts and shares the table code. The game runs on the host\'s device, so that page has to stay open.'),
        h('h3', {}, 'Rules for each version'),
        rules.map(r => h('details', { open: r.id === first }, h('summary', {}, r.name), h('div', {}, h('ul', {}, r.learn.map(t => h('li', {}, t)))))),
        h('h3', {}, 'The tiles'),
        h('p.note', {}, 'There are four of each suit tile, wind and dragon, one of each flower and season, and eight jokers: 152 in all.'),
        ...[['Characters', 0, 9], ['Dots', 9, 18], ['Bamboo', 18, 27], ['Winds and dragons', 27, 34], ['Flowers and seasons', 34, 42], ['Jokers (American-style only)', 42, 43]].map(([t, a, b]) => [h('h3', {}, t), h('ul.glyphs', {}, Array.from({ length: b - a }, (_, i) => pic(a + i, MJ.names[a + i])))]).flat(),
        h('h3', {}, 'Keyboard'),
        h('ul', {}, ['Tab moves to the next tile, then on to the buttons. Shift and Tab goes back.', 'Arrow keys also move between tiles. Home and End go to the first and last.', 'Enter or Space picks up a tile. Press again to discard it, or pick its match in the matching game.', 'The Skip past the tiles button appears when you Tab to it, just before the first tile.', 'H hint, R hands and scoring, V view, T table list, U undo. Plus and minus zoom.', 'Escape closes any window.'].map(t => h('li', {}, t))),
      ],
    });
  }

  MJ.ui = { $, h, store, settings, saveSettings, applySettings, pause, say, dialog, closeAll, radios, field, tileRow, toast, actions, tools, overlay, focusTile, place, clearOverlay, settingsDialog, viewDialog, helpDialog, calm };
})();

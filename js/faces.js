/* faces.js - turns the photographed tile art into textures and small pictures. */
window.MJ = window.MJ || {};
(function () {
  const A = MJ.ATLAS, W = A.cols * A.cw, H = A.rows * A.ch;
  const plain = new Image(), INK = '#1e202c';
  let sheet = null, labels = true;

  /** Resolves once the art is decoded. */
  const ready = new Promise((res, rej) => { plain.onload = () => { compose(); res(); }; plain.onerror = rej; plain.src = A.src; });

  /** Draw the full sheet, with or without helper numbers. */
  function compose() {
    sheet = sheet || Object.assign(document.createElement('canvas'), { width: W, height: H });
    const g = sheet.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    for (let k = 0; k <= MJ.JOKER; k++) {
      const x = (k % A.cols) * A.cw, y = Math.floor(k / A.cols) * A.ch;
      if (labels && MJ.corner[k]) {
        // Make room at the top left so the number never covers the art.
        const s = .8, w = A.cw * s, h = A.ch * s;
        g.drawImage(plain, x, y, A.cw, A.ch, x + (A.cw - w) / 2 + 10, y + A.ch - h - 2, w, h);
        g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'top';
        g.font = '800 74px "Arial", "Helvetica Neue", sans-serif';
        g.fillText(MJ.corner[k], x + 20, y + 17);
      } else g.drawImage(plain, x, y, A.cw, A.ch, x, y, A.cw, A.ch);
    }
  }
  function setLabels(on) { labels = !!on; if (plain.complete) compose(); }

  /** A flat picture of one tile, for menus and lists. Decorative by default. */
  function icon(k, w = 34, alt = '') {
    const c = document.createElement('canvas'), r = Math.min(3, window.devicePixelRatio || 1) , h = Math.round(w * 1.42);
    c.width = w * r; c.height = h * r; c.style.width = w + 'px'; c.style.height = h + 'px'; c.className = 'tile-icon';
    if (alt) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', alt); } else c.setAttribute('aria-hidden', 'true');
    const g = c.getContext('2d'); g.scale(r, r); g.imageSmoothingQuality = 'high';
    if (k === MJ.BLANK) { g.fillStyle = '#4f9e39'; g.fillRect(0, 0, w, h); return c; }
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    const m = w * .05;
    g.drawImage(sheet, (k % A.cols) * A.cw, Math.floor(k / A.cols) * A.ch, A.cw, A.ch, m, m, w - 2 * m, h - 2 * m);
    return c;
  }
  MJ.faces = { ready, setLabels, icon, sheet: () => sheet, plain, get labels() { return labels; } };
})();

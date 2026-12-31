/* sound.js - short tile sounds made with Web Audio, so there are no files to load. */
window.MJ = window.MJ || {};
(function () {
  let ctx = null, on = true;
  function clack(vol = .35, pitch = 1, delay = 0) {
    if (!on) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime + delay, n = Math.floor(ctx.sampleRate * .05), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * .12));
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = b; f.type = 'bandpass'; f.frequency.value = 2300 * pitch; f.Q.value = 3; g.gain.value = vol;
      s.connect(f).connect(g).connect(ctx.destination); s.start(t);
    } catch (e) { /* sound is optional */ }
  }
  function tone(f, t0, len, vol) {
    if (!on || !ctx) return;
    const t = ctx.currentTime + t0, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + .05);
  }
  MJ.sound = {
    set(v) { on = v; },
    tile: () => clack(.35, .9 + Math.random() * .2),
    claim: () => { clack(.45, .8); clack(.4, 1, .07); clack(.4, 1.1, .13); },
    shuffle: () => { for (let i = 0; i < 14; i++) clack(.12 + Math.random() * .2, .7 + Math.random() * .7, Math.random() * .55); },
    match: () => { clack(.4, 1.1); clack(.35, 1.4, .06); },
    win: () => { clack(.4); [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .11, .5, .12)); },
    no: () => clack(.25, .45),
  };
})();

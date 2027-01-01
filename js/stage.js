/* stage.js - everything drawn in 3D: the board from the box, the tiles, the
 * clear racks and the dice. It knows nothing about the rules. A mode hands it a
 * list of targets ("this tile goes here, facing this way") and it animates them.
 *
 * Units are inches, taken from the real set: tiles are 0.67 x 0.95 x 0.45.
 */
window.MJ = window.MJ || {};
(function () {
  const TW = .67, TH = .95, TD = .45, HALF = 9.4;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  // ---- poses: how a tile rests, before turning toward a seat ---------------
  const POSE = {
    up: Q(-Math.PI / 2, 0, 0),
    upSide: Q(-Math.PI / 2, 0, 0).multiply(Q(0, 0, Math.PI / 2)),
    down: Q(Math.PI / 2, 0, 0),
    stand: Q(-.12, 0, 0),
  };
  const TURN = [0, 1, 2, 3].map(i => Q(0, i * Math.PI / 2, 0));
  /** Place a tile in a seat's own frame: u = that player's right, v = toward them. */
  function seatPlace(q, u, y, v, pose) {
    return { pos: V(u, y, v).applyQuaternion(TURN[q]), quat: TURN[q].clone().multiply(POSE[pose]) };
  }

  // ---- tile material: white body, green back, photographed face -------------
  function tileMaterial(tex, matte) {
    // The large hand tiles are matte so no reflection washes out the ink.
    const m = new THREE.MeshStandardMaterial(matte ? { roughness: 1, metalness: 0, envMapIntensity: 0 } : { roughness: .5, metalness: 0, envMapIntensity: .3 });
    m.onBeforeCompile = s => {
      s.uniforms.uAtlas = { value: tex };
      s.uniforms.uGreen = { value: new THREE.Color('#55a83c') };
      s.uniforms.uWhite = { value: new THREE.Color('#f7f6f3') };
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute float aFace; attribute vec4 aTint;
        varying vec3 vLoc; varying vec3 vLN; varying float vFace; varying vec4 vTint;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLoc = position; vLN = normal; vFace = aFace; vTint = aTint;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uAtlas; uniform vec3 uGreen; uniform vec3 uWhite;
        varying vec3 vLoc; varying vec3 vLN; varying float vFace; varying vec4 vTint;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        float split = ${(-TD / 2 + TD * .27).toFixed(4)};
        float aa = max(fwidth(vLoc.z), .0005);
        vec3 body = mix(uGreen, uWhite, smoothstep(split - aa, split + aa, vLoc.z));
        vec2 f = clamp(vec2(vLoc.x / ${(TW * .93).toFixed(4)} + .5, .5 - vLoc.y / ${(TH * .95).toFixed(4)}), .004, .996);
        float cell = floor(vFace + .5);
        vec2 at = (vec2(mod(cell, ${MJ.ATLAS.cols}.), floor(cell / ${MJ.ATLAS.cols}.)) + f) / vec2(${MJ.ATLAS.cols}., ${MJ.ATLAS.rows}.);
        vec3 ink = pow(texture2D(uAtlas, at).rgb, vec3(1.7)); // keeps thin lines dark when small
        body *= mix(vec3(1.), ink, step(.7, vLN.z));
        diffuseColor.rgb = mix(body, vTint.rgb * mix(1., .75 + .25 * ink.g, step(.7, vLN.z)) * mix(vec3(1.), ink, step(.7, vLN.z)), vTint.a);`);
    };
    return m;
  }

  /** A pool of tiles drawn in one call, each with its own place, face and tint. */
  class TileField {
    constructor(count, geo, mat, shadows) {
      const g = geo.clone();
      this.face = new THREE.InstancedBufferAttribute(new Float32Array(count).fill(MJ.BLANK), 1);
      this.tint = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
      g.setAttribute('aFace', this.face); g.setAttribute('aTint', this.tint);
      this.mesh = new THREE.InstancedMesh(g, mat, count);
      this.mesh.castShadow = this.mesh.receiveShadow = shadows; this.mesh.frustumCulled = false;
      this.items = Array.from({ length: count }, (_, i) => ({ i, key: null, zone: '', p: V(0, 0, 0), q: new THREE.Quaternion(), s: 0, a: null }));
      this.byKey = new Map(); this.m = new THREE.Matrix4(); this.sv = V(1, 1, 1);
      this.items.forEach(t => this.write(t));
    }
    write(t) {
      this.sv.setScalar(t.s || 1e-5); this.m.compose(t.p, t.q, this.sv); this.mesh.setMatrixAt(t.i, this.m);
      this.mesh.instanceMatrix.needsUpdate = true; this.mesh.boundingSphere = null;
    }
    look(t, face, tint) {
      this.face.setX(t.i, face); this.face.needsUpdate = true;
      const c = tint || [0, 0, 0, 0]; this.tint.setXYZW(t.i, c[0], c[1], c[2], c[3]); this.tint.needsUpdate = true;
    }
    move(t, o, now, ms) {
      t.a = null;
      const s = o.scale || 1;
      if (ms <= 0) { t.p.copy(o.pos); t.q.copy(o.quat); t.s = o.hide ? 0 : s; this.write(t); return; }
      if (t.p.distanceToSquared(o.pos) < 1e-6 && t.q.angleTo(o.quat) < 1e-3 && Math.abs(t.s - s) < 1e-3 && !o.hide) return;
      t.a = { p0: t.p.clone(), q0: t.q.clone(), s0: t.s || s, p1: o.pos.clone(), q1: o.quat.clone(), s1: s, t0: now + (o.delay || 0), ms, arc: o.arc == null ? Math.min(1.2, t.p.distanceTo(o.pos) * .14) : o.arc, hide: o.hide };
    }
    /** Match targets to tiles already on the table so motion reads as real play. */
    sync(targets, now, ms, exit) {
      const want = new Set(targets.map(t => t.key)), spare = this.items.filter(t => t.key != null && !want.has(t.key)), fresh = [];
      const assign = (t, o) => { t.key = o.key; t.zone = o.zone || ''; this.byKey.set(o.key, t); this.look(t, o.face, o.tint); this.move(t, o, now, ms); };
      spare.forEach(t => this.byKey.delete(t.key));
      for (const o of targets) { const t = this.byKey.get(o.key); if (t) assign(t, o); else fresh.push(o); }
      for (const o of fresh) {
        let j = o.prefer ? spare.findIndex(t => t.zone === o.prefer) : -1;
        if (j < 0 && !o.enter) j = spare.findIndex(t => t.zone === o.zone);
        let t;
        if (j >= 0) t = spare.splice(j, 1)[0];
        else {
          t = this.items.find(x => x.key == null && !x.a) || this.items.find(x => x.key == null);
          if (!t) continue;
          const e = o.enter || o; t.p.copy(e.pos); t.q.copy(e.quat); t.s = o.enter ? (o.scale || 1) : 0; this.write(t);
        }
        assign(t, o);
      }
      for (const t of spare) {
        t.key = null; t.zone = '';
        if (exit) this.move(t, { ...exit, hide: true }, now, ms); else { t.s = 0; t.a = null; this.write(t); }
      }
    }
    update(now) {
      let busy = false;
      for (const t of this.items) {
        const a = t.a; if (!a) continue;
        const u = Math.min(1, (now - a.t0) / a.ms); busy = true;
        if (u < 0) continue;
        const e = u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
        t.p.lerpVectors(a.p0, a.p1, e); t.p.y += Math.sin(Math.PI * e) * a.arc; t.q.slerpQuaternions(a.q0, a.q1, e); t.s = a.s0 + (a.s1 - a.s0) * e;
        if (u >= 1) { t.a = null; if (a.hide) t.s = 0; }
        this.write(t);
      }
      return busy;
    }
  }

  // ---- textures drawn from the product photos --------------------------------
  function grain(g, w, h, base, dark, light, n, len, thick) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const r = MJ.seeded(11);
    for (let i = 0; i < n; i++) {
      const y = r() * h, x = r() * w, l = len * (.4 + r()); g.globalAlpha = .05 + r() * .1; g.strokeStyle = r() < .55 ? dark : light; g.lineWidth = thick * (.4 + r());
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * .3, y + (r() - .5) * 5, x + l * .6, y + (r() - .5) * 5, x + l, y + (r() - .5) * 3); g.stroke();
    }
    g.globalAlpha = 1;
  }
  function boardTexture() {
    const S = 2048, c = canvas(S, S), g = c.getContext('2d'), LINE = '#0f4637', FELT = '#1f7a58', r = MJ.seeded(3);
    g.fillStyle = FELT; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) { // cloudy suede
      const x = r() * S, y = r() * S, R = 60 + r() * 220, d = g.createRadialGradient(x, y, 0, x, y, R);
      d.addColorStop(0, r() < .5 ? 'rgba(8,66,46,.10)' : 'rgba(74,170,128,.08)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(x - R, y - R, 2 * R, 2 * R);
    }
    for (let i = 0; i < 26000; i++) { g.fillStyle = r() < .5 ? 'rgba(6,58,40,.12)' : 'rgba(120,200,160,.08)'; g.fillRect(r() * S, r() * S, 1.5 + r() * 3, 1.5); }
    g.strokeStyle = LINE; g.lineJoin = 'miter'; g.lineCap = 'round';
    const line = (pts, w) => { g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); };
    const engraved = pts => { line(pts, 13); g.save(); g.strokeStyle = '#1b6b4e'; line(pts, 3); g.restore(); };
    g.lineWidth = 7; g.strokeRect(12, 12, S - 24, S - 24); g.lineWidth = 3; g.strokeRect(26, 26, S - 52, S - 52);
    const mid = S / 2;
    const plain = MJ.faces.plain, A = MJ.ATLAS;
    for (let q = 0; q < 4; q++) {
      g.save(); g.translate(mid, mid); g.rotate(q * Math.PI / 2);
      // twelve squares along the edge
      const sw = 97, y0 = mid - 158, y1 = mid - 44;
      g.lineWidth = 9; g.strokeRect(-6 * sw, y0, 12 * sw, y1 - y0);
      for (let i = 1; i < 12; i++) line([[(i - 6) * sw, y0], [(i - 6) * sw, y1]], 8);
      // corner fretwork
      g.save(); g.translate(-mid + 40, -mid + 40);
      for (const flip of [0, 1]) {
        g.save(); if (flip) g.transform(0, 1, 1, 0, 0, 0);
        engraved([[14, 14], [132, 14], [132, 100], [48, 100], [48, 46], [100, 46], [100, 72], [74, 72]]);
        engraved([[132, 30], [210, 30], [210, 92], [164, 92], [164, 60], [188, 60]]);
        engraved([[210, 40], [320, 40]]); engraved([[210, 64], [272, 64]]);
        g.restore();
      }
      g.restore();
      // the wind for this side, outlined, its top toward the middle: West, South, North, East
      const k = [29, 27, 30, 28][q], t = canvas(A.cw + 16, A.ch + 16), tg = t.getContext('2d');
      tg.drawImage(plain, (k % A.cols) * A.cw, Math.floor(k / A.cols) * A.ch, A.cw, A.ch, 8, 8, A.cw, A.ch);
      const im = tg.getImageData(0, 0, t.width, t.height);
      for (let i = 0; i < im.data.length; i += 4) { const a = im.data[i + 3] ? 255 - im.data[i + 1] : 0; im.data[i] = 15; im.data[i + 1] = 70; im.data[i + 2] = 55; im.data[i + 3] = a; }
      tg.putImageData(im, 0, 0);
      const fill = canvas(t.width, t.height), fg = fill.getContext('2d'); fg.drawImage(t, 0, 0); fg.globalCompositeOperation = 'source-in'; fg.fillStyle = '#217c5a'; fg.fillRect(0, 0, 999, 999);
      const gx = -t.width * .42, gy = mid - 440, gw = t.width * .84, gh = t.height * .84;
      for (let a = 0; a < 8; a++) g.drawImage(t, gx + 5 * Math.cos(a * .785), gy + 5 * Math.sin(a * .785), gw, gh);
      g.drawImage(fill, gx, gy, gw, gh);
      g.restore();
    }
    // the coin
    const ring = (R, w) => { g.lineWidth = w; g.beginPath(); g.arc(mid, mid, R, 0, 7); g.stroke(); };
    ring(500, 5); ring(486, 4); ring(384, 5);
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; g.lineWidth = 5; g.beginPath(); g.arc(mid + 435 * Math.cos(a), mid + 435 * Math.sin(a), 43, 0, 7); g.stroke(); }
    g.lineWidth = 6; g.strokeRect(mid - 72, mid - 72, 144, 144); g.lineWidth = 3; g.strokeRect(mid - 60, mid - 60, 120, 120);
    return c;
  }

  class Stage {
    constructor(el) {
      this.el = el; this.quality = Math.min(window.devicePixelRatio || 1, 2);
      const r = this.renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
      r.setPixelRatio(this.quality); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.autoClear = false;
      r.toneMapping = THREE.NoToneMapping;
      this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#17100d');
      this.camera = new THREE.PerspectiveCamera(32, 1, 1, 200);
      this.handScene = new THREE.Scene(); this.handCam = new THREE.OrthographicCamera(0, 1, 1, 0, -2000, 2000); this.handCam.position.z = 500;
      const env = new THREE.PMREMGenerator(r).fromScene(new THREE.RoomEnvironment(), .04).texture;
      this.scene.environment = this.handScene.environment = env; this.scene.environmentIntensity = .42; this.handScene.environmentIntensity = .5;
      this.view = { az: 0, el: 52, zoom: 1, px: 0, py: 0 }; this.home = { az: 0, el: 52 };
      this.rect = { x: 0, y: 0, w: 1, h: 1 }; this.fitPts = []; this.speed = 360; this.handRects = new Map(); this.dirty = true; this.onFrame = [];
      this.lights(); this.furniture();
      const tex = this.tex = new THREE.CanvasTexture(MJ.faces.sheet());
      tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy()); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
      const geo = new THREE.RoundedBoxGeometry(TW, TH, TD, 4, .065), mat = tileMaterial(tex);
      this.table = new TileField(176, geo, mat, true); this.scene.add(this.table.mesh);
      this.hand = new TileField(44, geo, tileMaterial(tex, true), false); this.handScene.add(this.hand.mesh);
      this.handTray = this.tray(1, 1); this.handTray.visible = false; this.handScene.add(this.handTray);
      this.ray = new THREE.Raycaster();
      el.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
      el.addEventListener('webglcontextrestored', () => { this.lost = false; this.dirty = true; });
      const loop = now => { requestAnimationFrame(loop); this.frame(now); }; requestAnimationFrame(loop);
    }
    refreshFaces() { this.tex.needsUpdate = true; this.dirty = true; }
    lights() {
      const d = new THREE.DirectionalLight('#fff8ee', 1.55); d.position.set(-9, 20, 7); d.castShadow = true;
      d.shadow.mapSize.set(2048, 2048); Object.assign(d.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 5, far: 45 }); d.shadow.bias = -.0004; d.shadow.normalBias = .02; d.shadow.radius = 4;
      this.scene.add(d, new THREE.HemisphereLight('#ffffff', '#5a4a3c', .35));
      const h = new THREE.DirectionalLight('#ffffff', 1.9); h.position.set(-150, 420, 900); this.handScene.add(h, new THREE.AmbientLight('#ffffff', 1.2));
    }
    /** A clear plastic tray like the four in the box. */
    tray(len, scale) {
      const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#dfe9ee', transparent: true, opacity: .2, roughness: .15, side: THREE.DoubleSide, depthWrite: false });
      const w = .62, h = .34, t = .035, box = (a, b, c, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), m); o.position.set(x, y, z); g.add(o); };
      box(len, t, w, 0, t / 2, 0); box(len, h, t, 0, h / 2, w / 2); box(len, h, t, 0, h / 2, -w / 2); box(t, h, w, len / 2, h / 2, 0); box(t, h, w, -len / 2, h / 2, 0);
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(len, h, w)), new THREE.LineBasicMaterial({ color: '#cfe0e6', transparent: true, opacity: .45 })); edge.position.y = h / 2; g.add(edge);
      g.scale.setScalar(scale); return g;
    }
    furniture() {
      const add = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; this.scene.add(o); return o; };
      const texOf = (c, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; };
      // dark desk
      const dc = canvas(1024, 1024); grain(dc.getContext('2d'), 1024, 1024, '#2b1e19', '#0f0907', '#5b4338', 1500, 420, 2.4);
      const desk = add(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: texOf(dc, [5, 5]), roughness: .75, envMapIntensity: .4 }), 0, -1.35, 0); desk.rotation.x = -Math.PI / 2; desk.castShadow = false;
      // pine case, opened flat in two halves
      const pc = canvas(1024, 128); grain(pc.getContext('2d'), 1024, 128, '#dcc5a3', '#a8814f', '#f3e4cb', 240, 380, 3);
      const pine = new THREE.MeshStandardMaterial({ map: texOf(pc), roughness: .7 }), mdf = new THREE.MeshStandardMaterial({ color: '#8a6a4b', roughness: .9 });
      for (const s of [-1, 1]) {
        add(new THREE.RoundedBoxGeometry(HALF - .03, 1.2, HALF * 2, 2, .06), pine, s * (HALF / 2 + .015), -.74, 0);
        add(new THREE.BoxGeometry(HALF - .02, .1, HALF * 2), mdf, s * (HALF / 2 + .01), -.1, 0);
      }
      const felt = texOf(boardTexture());
      for (const s of [-1, 1]) {
        const g = new THREE.PlaneGeometry(HALF - .02, HALF * 2), uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * .5 + (s > 0 ? .5 : 0));
        const p = add(g, new THREE.MeshStandardMaterial({ map: felt, roughness: .95, envMapIntensity: .25 }), s * (HALF / 2 + .01), 0, 0); p.rotation.x = -Math.PI / 2; p.castShadow = false;
      }
      // gold handle and latches
      const gold = new THREE.MeshStandardMaterial({ color: '#e2b13a', metalness: 1, roughness: .22, envMapIntensity: 1.6 });
      const path = new THREE.CatmullRomCurve3([V(-HALF, -.7, -1.9), V(-HALF - 1.1, -.7, -1.85), V(-HALF - 1.75, -.7, -1.35), V(-HALF - 1.6, -.7, 0), V(-HALF - 1.75, -.7, 1.35), V(-HALF - 1.1, -.7, 1.85), V(-HALF, -.7, 1.9)]);
      add(new THREE.TubeGeometry(path, 60, .17, 12), gold, 0, 0, 0);
      for (const z of [-1.9, 1.9]) add(new THREE.RoundedBoxGeometry(.3, .7, .7, 2, .05), gold, -HALF - .1, -.7, z);
      for (const z of [-5.6, 5.6]) { add(new THREE.RoundedBoxGeometry(.1, .7, .6, 2, .04), gold, HALF + .04, -.7, z); add(new THREE.TorusGeometry(.24, .05, 8, 20), gold, HALF + .3, -.55, z).rotation.x = Math.PI / 2; add(new THREE.RoundedBoxGeometry(.1, .5, .45, 2, .04), gold, -HALF - .04, -.7, z); }
      // racks and dice
      this.trays = [1, 2, 3].map(q => { const t = this.tray(12.2, 1); t.position.copy(V(0, 0, 8.6).applyQuaternion(TURN[q])); t.quaternion.copy(TURN[q]); t.visible = false; this.scene.add(t); return t; });
      const pips = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
      const face = n => { const c = canvas(128, 128), g = c.getContext('2d'); g.fillStyle = '#fbfaf7'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#15151a'; for (const [x, y] of pips[n]) { g.beginPath(); g.arc(64 + x * 32, 64 + y * 32, n === 1 ? 16 : 12.5, 0, 7); g.fill(); } return new THREE.MeshStandardMaterial({ map: texOf(c), roughness: .3 }); };
      const mats = [2, 5, 1, 6, 3, 4].map(face); // +x -x +y -y +z -z
      this.dieUp = { 1: Q(0, 0, 0), 6: Q(Math.PI, 0, 0), 2: Q(0, 0, Math.PI / 2), 5: Q(0, 0, -Math.PI / 2), 3: Q(-Math.PI / 2, 0, 0), 4: Q(Math.PI / 2, 0, 0) };
      this.dice = [0, 1].map(i => { const o = add(new THREE.RoundedBoxGeometry(.52, .52, .52, 3, .08), mats, i * .9 - .45, .26, 0); o.visible = false; return o; });
    }
    rollDice(vals, at, animate) {
      const now = performance.now();
      this.dice.forEach((d, i) => {
        d.visible = !!vals; if (!vals) return;
        const end = V(at[0] + (i ? .55 : -.45), .26, at[1] + (i ? .25 : -.2)), q = Q(0, i ? .5 : -.3, 0).multiply(this.dieUp[vals[i]]);
        d.roll = animate && this.speed ? { t0: now, ms: 750, p0: V(end.x + 5, 4, 7 + i), p1: end, q1: q, spin: V(9 + i * 3, 7, 11) } : null;
        if (!d.roll) { d.position.copy(end); d.quaternion.copy(q); }
      });
      this.dirty = true;
    }

    // ---- camera -------------------------------------------------------------
    resize(w, h) { this.w = w; this.h = h; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; Object.assign(this.handCam, { left: 0, right: w, top: h, bottom: 0 }); this.handCam.updateProjectionMatrix(); this.fit(); }
    /** Fit a list of points into a screen rectangle, whatever the screen shape. */
    fit() {
      if (!this.w || !this.fitPts.length) return;
      const c = this.camera, { az, el, zoom, px, py } = this.view, a = az * Math.PI / 180, e = el * Math.PI / 180, R = this.rect;
      const dir = V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), t = V(0, 0, 0); let d = 40;
      c.clearViewOffset(); c.near = 1; c.far = 260; let b;
      const box = new THREE.Box3().setFromPoints(this.fitPts); box.getCenter(t); t.y = 0;
      for (let i = 0; i < 12; i++) {
        c.position.copy(t).addScaledVector(dir, d); c.up.set(0, 1, 0); if (el > 86) c.up.set(-Math.sin(a), 0, -Math.cos(a)); c.lookAt(t); c.updateMatrixWorld(); c.updateProjectionMatrix();
        b = [1e9, 1e9, -1e9, -1e9];
        for (const p of this.fitPts) { const s = p.clone().project(c), x = (s.x + 1) / 2 * this.w, y = (1 - s.y) / 2 * this.h; b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; }
        const f = Math.max((b[2] - b[0]) / R.w, (b[3] - b[1]) / R.h);
        if (Math.abs(f - 1) < .002) break; d = Math.max(4, d * f);
      }
      const cx = this.w / 2, cy = this.h / 2;
      if (zoom !== 1) { c.position.copy(t).addScaledVector(dir, d / zoom); c.updateMatrixWorld(); b = b.map((v, i) => (i % 2 ? cy : cx) + (v - (i % 2 ? cy : cx)) * zoom); }
      c.setViewOffset(this.w, this.h, (b[0] + b[2]) / 2 - (R.x + R.w / 2) - px, (b[1] + b[3]) / 2 - (R.y + R.h / 2) - py, this.w, this.h);
      c.updateProjectionMatrix(); this.dirty = true; if (this.onView) this.onView();
    }
    setView(v) { Object.assign(this.view, v); this.view.el = Math.min(89, Math.max(24, this.view.el)); this.view.az = Math.min(55, Math.max(-55, this.view.az)); this.view.zoom = Math.min(4, Math.max(1, this.view.zoom)); const m = this.w * .5 * this.view.zoom; this.view.px = Math.min(m, Math.max(-m, this.view.px)); this.view.py = Math.min(m, Math.max(-m, this.view.py)); this.fit(); }
    resetView() { this.setView({ ...this.home, zoom: 1, px: 0, py: 0 }); }
    /** Screen rectangle around a tile on the table. */
    screenRect(key) {
      const t = this.table.byKey.get(key); if (!t) return null;
      const p = t.a ? t.a.p1 : t.p, q = t.a ? t.a.q1 : t.q; let b = [1e9, 1e9, -1e9, -1e9];
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [1]) {
        const s = V(x * TW / 2, y * TH / 2, z * TD / 2).applyQuaternion(q).add(p).project(this.camera), sx = (s.x + 1) / 2 * this.w, sy = (1 - s.y) / 2 * this.h;
        b = [Math.min(b[0], sx), Math.min(b[1], sy), Math.max(b[2], sx), Math.max(b[3], sy)];
      }
      return { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] };
    }
    /** Which tile is under a screen point: {hand:true,key} or {key}. */
    pick(x, y) {
      for (const [key, r] of this.handRects) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return { hand: true, key };
      this.ray.setFromCamera(new THREE.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.camera);
      const hit = this.ray.intersectObject(this.table.mesh)[0]; if (!hit) return null;
      return { key: this.table.items[hit.instanceId].key };
    }

    // ---- the player's own hand, drawn large along the bottom -----------------
    /** Work out rows and sizes so tiles stay big enough to tap on any screen. */
    handLayout(n, gap, tiles) {
      const portrait = this.h > this.w, maxH = this.h * (portrait ? .3 : .25), pad = 10; let best = null;
      for (let rows = 1; rows <= 3; rows++) {
        // Lesson hands are grouped into sets, so break rows between groups.
        const cut = tiles && rows === 2 ? tiles.map((t, i) => (t.gap ? i : 0)).filter(Boolean).sort((a, b) => Math.abs(a - n / 2) - Math.abs(b - n / 2))[0] : 0;
        const per = cut ? Math.max(cut, n - cut) : Math.ceil(n / rows), gaps = tiles ? Math.ceil(tiles.filter(t => t.gap).length / rows) : gap ? 1 : 0, tw = Math.min(portrait ? 74 : 82, (this.w - 2 * pad) / (per * 1.04 + gaps * .35), (maxH / rows) / (TH / TW * 1.13));
        if (!best || tw > best.tw * 1.12) best = { rows, per, tw, cut };
      }
      const th = best.tw * TH / TW; return { ...best, th, height: Math.ceil(best.rows * th * 1.12 + 10) };
    }
    /** tiles: [{key, face, tint, raised, gap}] left to right. Returns the height used in pixels. */
    showHand(tiles, animate = true) {
      const n = tiles.length; this.handRects.clear(); this.lastHand = tiles;
      if (!n) { this.hand.sync([], performance.now(), 0); this.handTray.visible = false; this.dirty = true; return 0; }
      const many = tiles.filter(t => t.gap).length > 1, L = this.handLayout(n, tiles.some(t => t.gap), many ? tiles : null), from = r => (L.cut ? [0, L.cut, n][r] : r * L.per), k = L.tw / TW, step = L.tw * 1.04, targets = [], quat = Q(.3, 0, 0);
      for (let r = 0; r < L.rows; r++) {
        const row = tiles.slice(from(r), from(r + 1)).map((t, i) => (i ? t : { ...t, gap: false })), extra = row.reduce((a, t) => a + (t.gap ? .35 * L.tw : 0), 0);
        let x = (this.w - (row.length * step - (step - L.tw)) - extra) / 2 + L.tw / 2; const y = 6 + (L.rows - 1 - r) * L.th * 1.12 + L.th / 2;
        for (const t of row) {
          if (t.gap) x += .35 * L.tw;
          const up = t.raised ? L.th * .12 : 0;
          targets.push({ key: t.key, zone: 'hand', face: t.face, tint: t.tint, pos: V(x, y + up, 0), quat, scale: k, arc: 0, enter: animate ? { pos: V(x, y + L.th * .8, 0), quat } : null });
          this.handRects.set(t.key, { x: x - L.tw / 2, y: this.h - y - up - L.th / 2, w: L.tw, h: L.th });
          x += step;
        }
      }
      this.hand.sync(targets, performance.now(), animate ? this.speed * .7 : 0);
      this.dirty = true; return L.height;
    }
    showTable(targets, exit, instant) { this.table.sync(targets, performance.now(), instant ? 0 : this.speed, exit); this.dirty = true; }

    frame(now) {
      if (this.lost || !this.w) return;
      let busy = this.table.update(now) | this.hand.update(now);
      for (const d of this.dice) if (d.roll) {
        const r = d.roll, u = Math.min(1, (now - r.t0) / r.ms), e = 1 - (1 - u) ** 2; busy = true;
        d.position.lerpVectors(r.p0, r.p1, e); d.position.y += Math.abs(Math.sin(u * Math.PI * 3)) * (1 - u) * 1.6;
        d.quaternion.copy(r.q1).premultiply(Q(r.spin.x * (1 - e), r.spin.y * (1 - e), r.spin.z * (1 - e))); if (u >= 1) d.roll = null;
      }
      for (const f of this.onFrame) busy |= f(now);
      if (!busy && !this.dirty) return;
      this.dirty = false;
      const r = this.renderer; r.clear(); r.render(this.scene, this.camera); r.clearDepth(); const bg = this.handScene; r.render(bg, this.handCam);
    }
  }
  Object.assign(MJ, { Stage, TILE: { W: TW, H: TH, D: TD }, HALF, seatPlace });
})();

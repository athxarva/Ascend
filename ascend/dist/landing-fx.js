// Landing page motion: a living character-grid sky, scroll-scrubbed stories,
// reveal-on-scroll and small pointer parallax. No dependencies.
// Everything pauses while hidden or off screen and settles to its final
// state when the visitor prefers reduced motion.

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Small value-noise implementation for the drifting clouds.
const perm = (() => {
  const p = Array.from({length: 256}, (_, i) => i);
  let seed = 7;
  for (let i = 255; i > 0; i--) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  return Uint8Array.from([...p, ...p]);
})();
const hash = (x, y) => perm[(perm[x & 255] + y) & 255] / 255;
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.03, y * 2.03) * .3 + noise(x * 4.1, y * 4.1) * .15;

const GLYPHS = ['·', ':', '-', '=', '+', '*', '#'];

function createSky(canvas, {reduced, color = '37, 86, 170', fade: fadeOut = true, cellSize = 0, clear = null}) {
  const ctx = canvas.getContext('2d');
  let width = 0, height = 0, dpr = 1, cell = 10, cols = 0, rows = 0, atlas = null, glyph = 0;
  const pointer = {x: -9999, y: -9999, tx: -9999, ty: -9999, energy: 0};

  function buildAtlas() {
    glyph = Math.ceil(cell * dpr);
    atlas = document.createElement('canvas');
    atlas.width = glyph * GLYPHS.length; atlas.height = glyph;
    const a = atlas.getContext('2d');
    a.font = `500 ${Math.round(glyph * .92)}px 'Geist Mono', ui-monospace, monospace`;
    a.textAlign = 'center'; a.textBaseline = 'middle';
    GLYPHS.forEach((g, i) => {
      a.fillStyle = `rgba(${color}, ${.28 + i * .11})`;
      a.fillText(g, i * glyph + glyph / 2, glyph / 2 + glyph * .04);
    });
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = rect.width; height = rect.height;
    cell = cellSize || (width < 700 ? 11 : 9);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    cols = Math.ceil(width / cell); rows = Math.ceil(height / cell);
    buildAtlas();
  }
  function draw(t) {
    if (!atlas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pointer.x += (pointer.tx - pointer.x) * .12; pointer.y += (pointer.ty - pointer.y) * .12;
    pointer.energy *= .97;
    // Slow, ambient drift: roughly 15px a second sideways, a slight rise.
    // Areas kept free of cloud, such as text sitting on the sky.
    const zones = clear ? clear() : null;
    const driftX = t * .00007, driftY = t * .000015, radius = Math.min(170, width * .16), levels = GLYPHS.length;
    for (let r = 0; r < rows; r++) {
      const fy = r / rows, fade = fadeOut ? 1 - smooth(.18, .98, fy) : 1;
      if (fade <= .02) continue;
      for (let c = 0; c < cols; c++) {
        const x = c * cell, y = r * cell;
        let cloud = smooth(.42, .78, fbm(c * .045 + driftX, r * .07 + driftY));
        const dx = x - pointer.x, dy = y - pointer.y, dist = Math.sqrt(dx * dx + dy * dy);
        let ripple = 0;
        if (dist < radius) {
          const f = 1 - dist / radius;
          cloud -= f * f * .9;
          ripple = Math.sin(dist * .09 - t * .0024) * f * .35 * (.4 + pointer.energy);
        }
        let keep = 1;
        if (zones) for (const z of zones) {
          const cx = x + cell / 2, cy = y + cell / 2;
          const d = Math.hypot(Math.max(z.x - cx, 0, cx - z.x - z.w), Math.max(z.y - cy, 0, cy - z.y - z.h));
          if (d < z.pad) keep = Math.min(keep, smooth(0, z.pad, d));
        }
        const density = clamp((1 - clamp(cloud)) * fade + ripple) * keep;
        const level = Math.floor(density * levels - .35);
        if (level < 0) continue;
        ctx.drawImage(atlas, Math.min(level, levels - 1) * glyph, 0, glyph, glyph, Math.round(x * dpr), Math.round(y * dpr), glyph, glyph);
      }
    }
  }
  function move(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.tx = clientX - rect.left; pointer.ty = clientY - rect.top;
    if (pointer.x < -999) { pointer.x = pointer.tx; pointer.y = pointer.ty; }
    pointer.energy = Math.min(1, pointer.energy + .08);
  }
  function leave() { pointer.tx = pointer.ty = -9999; }
  resize();
  document.fonts?.ready.then(() => { buildAtlas(); if (reduced) draw(0); });
  return {resize, draw, move, leave};
}

// A hand-sketched desk calendar, drawn once into an ink map and then
// rendered in the same character grid as the sky. The ink shimmers slowly,
// a few cells twinkle, and the grid bulges and ripples under the pointer.
// top(): where the calendar starts, in canvas pixels (below the headline).
function createCalendar(canvas, {reduced, top = () => 0, color = '28, 68, 150'}) {
  const ctx = canvas.getContext('2d');
  let width = 0, height = 0, dpr = 1, cell = 8, cols = 0, rows = 0, atlas = null, glyph = 0, ink = null;
  const pointer = {x: -9999, y: -9999, tx: -9999, ty: -9999, energy: 0};

  function buildAtlas() {
    glyph = Math.ceil(cell * dpr);
    atlas = document.createElement('canvas');
    atlas.width = glyph * GLYPHS.length; atlas.height = glyph;
    const a = atlas.getContext('2d');
    a.font = `700 ${Math.round(glyph * 1.05)}px 'Geist Mono', ui-monospace, monospace`;
    a.textAlign = 'center'; a.textBaseline = 'middle';
    GLYPHS.forEach((g, i) => {
      a.fillStyle = `rgba(${color}, ${.38 + i * .1})`;
      a.fillText(g, i * glyph + glyph / 2, glyph / 2 + glyph * .04);
    });
  }

  // Sketch units → CSS pixels. The whole drawing (x 140–1000) spans the
  // screen; on phones the face is about three quarters of the width.
  const scaleFor = W => W < 700 ? W * .74 / 580 : Math.min(W, 2200) / 860;
  const RING_TOP = 48, BAR_BOTTOM = 134;
  // Draw the tent calendar from the reference sketch, in CSS pixels, with a
  // slightly wobbly, doubled line. Points are in the sketch's own 1150×860
  // frame and mapped onto the canvas below the headline.
  function sketch(g, W, H, y0, cell) {
    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - .5; };
    const narrow = W < 700;
    const s = scaleFor(W);
    const map = ([x, y]) => [W / 2 + (x - 570) * s, y0 + (y - RING_TOP) * s];
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const TL = [290, 140], TR = [870, 108], BR = [790, 770], BL = [140, 740], SIDE = [990, 690];
    const face = (u, v) => lerp(lerp(TL, TR, u), lerp(BL, BR, u), v);
    const at = (u, v) => map(face(u, v));
    const stroke = (pts, passes = 2, wob = 2) => {
      for (let p = 0; p < passes; p++) {
        g.beginPath();
        pts.forEach(([x, y], i) => { const jx = x + rnd() * wob, jy = y + rnd() * wob; i ? g.lineTo(jx, jy) : g.moveTo(jx, jy); });
        g.stroke();
      }
    };
    const line = (a, b, passes, wob) => { const pts = []; for (let i = 0; i <= 6; i++) pts.push(lerp(a, b, i / 6)); stroke(pts, passes, wob); };
    const img = (a, b, passes, wob) => line(map(a), map(b), passes, wob);
    const weight = k => { g.lineWidth = Math.max(cell * k * (narrow ? 1.3 : Math.max(1.9, s * 1.5)), 1); };
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#000'; g.fillStyle = '#000';
    weight(1);
    // The face, the tent's right side and the base it stands on.
    line(at(0, 0), at(0, 1), 3); line(at(1, 0), at(1, 1), 3); line(at(0, 1), at(1, 1), 3);
    img(TR, SIDE, 3); img(BR, SIDE, 2);
    img([150, 768], [800, 800], 2); img(BL, [150, 768], 2); img([800, 800], [1000, 716], 2); img(SIDE, [1000, 716], 2);
    // Binding bar across the top, doubled like the sketch.
    img([258, 146], [884, 102], 3); img([262, 172], [878, 130], 2);
    img([258, 146], [262, 172], 2); img([884, 102], [878, 130], 2);
    // Pencil hatching: top-left corner, the side face and the base.
    weight(.55);
    for (let i = 0; i < 6; i++) img([272 + i * 9, 186], [300 + i * 9, 160], 1, 1);
    for (let i = 0; i < 9; i++) { const t = .12 + i * .09; img(lerp(TR, SIDE, t), lerp(BR, SIDE, Math.min(1, t + .05)), 1, 1.2); }
    for (let i = 0; i < 12; i++) img([620 + i * 16, 796 - i * 2.6], [640 + i * 16, 772 - i * 2.6], 1, 1);
    weight(1);
    // Five rings rising above the bar, each with its punched hole.
    for (let i = 0; i < 5; i++) {
      const x = 390 + i * 100, base = lerp([258, 146], [884, 102], (x - 258) / 626), [cx, cy] = map([x, base[1] - 25]);
      const rx = 20 * s, ry = 34 * s;
      for (let p = 0; p < 2; p++) {
        g.beginPath(); g.ellipse(cx + rnd() * 1.5, cy + rnd() * 1.5, rx, ry, -.05 + rnd() * .05, Math.PI * .72, Math.PI * 2.28); g.stroke();
      }
      const [hx, hy] = map([x - 4, base[1] + 12]);
      g.beginPath(); g.ellipse(hx, hy, 11 * s, 6 * s, -.05, 0, Math.PI * 2); g.stroke();
    }
    // Day names, the header rule and the grid.
    const head = .115, rule = .19, rowH = (1 - rule) / 5;
    const fontFor = px => `${Math.round(px)}px 'Patrick Hand', 'Comic Sans MS', cursive`;
    const widthAt = v => 1 + (Math.hypot(BR[0] - BL[0], BR[1] - BL[1]) / Math.hypot(TR[0] - TL[0], TR[1] - TL[1]) - 1) * v;
    const write = (text, [x, y], px, k) => {
      g.save(); g.translate(x, y); g.rotate(-.05 + rnd() * .03); g.font = fontFor(px);
      g.lineWidth = Math.max(cell * k * (narrow ? 1 : Math.max(1, s * .85)), 1); g.strokeText(text, 0, 0); g.fillText(text, 0, 0); g.restore();
    };
    g.textAlign = 'center'; g.textBaseline = 'middle';
    ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].forEach((d, i) => write(d, at((i + .5) / 7, head), 32 * s * widthAt(head), .35));
    weight(1);
    line(at(0, rule), at(1, rule), 2);
    for (let r = 1; r < 5; r++) line(at(0, rule + r * rowH), at(1, rule + r * rowH), 2);
    for (let c = 1; c < 7; c++) line(at(c / 7, rule), at(c / 7, 1), 2);
    g.textAlign = 'left'; g.textBaseline = 'top';
    for (let day = 1; day <= 31; day++) {
      const slot = day + 1, r = Math.floor(slot / 7), c = slot % 7, v = rule + r * rowH + .022;
      const px = 50 * s * widthAt(v);
      write(String(day), at((c + .13) / 7, v), px, .45);
      if (day === 25) {
        // A quick pencil loop around the 25th.
        const [x, y] = at((c + .42) / 7, v + rowH * .36), rx = px * .78, ry = px * .62;
        weight(.8);
        g.beginPath(); g.ellipse(x, y, rx, ry, -.12, -.4, Math.PI * 2.08); g.stroke();
        weight(1);
      }
    }
  }

  function buildInk() {
    const S = 3, w = cols * S, h = rows * S;
    const off = document.createElement('canvas'); off.width = w; off.height = h;
    const g = off.getContext('2d');
    g.scale(S / cell, S / cell);
    sketch(g, width, height, top(), cell);
    const data = g.getImageData(0, 0, w, h).data;
    ink = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let sum = 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) sum += data[((r * S + y) * w + c * S + x) * 4 + 3];
      ink[r * cols + c] = Math.min(1, sum / (S * S * 255) * 2.2);
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = rect.width; height = rect.height;
    cell = width < 700 ? 4 : 6;
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    cols = Math.ceil(width / cell); rows = Math.ceil(height / cell);
    buildAtlas(); buildInk();
  }

  const at = (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows) ? 0 : ink[(r | 0) * cols + (c | 0)];
  function draw(t) {
    if (!atlas || !ink) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pointer.x += (pointer.tx - pointer.x) * .12; pointer.y += (pointer.ty - pointer.y) * .12;
    pointer.energy *= .97;
    const radius = Math.min(150, width * .14), levels = GLYPHS.length, twinkle = Math.floor(t / 420);
    for (let r = 0; r < rows; r++) {
      const fy = r / rows, fade = 1 - smooth(.94, 1, fy);
      if (fade <= .02) continue;
      for (let c = 0; c < cols; c++) {
        const x = c * cell, y = r * cell, dx = x - pointer.x, dy = y - pointer.y, dist = Math.sqrt(dx * dx + dy * dy);
        let base, ripple = 0;
        if (dist < radius) {
          // Lens: sample a little closer to the pointer, so the lines swell.
          const f = 1 - dist / radius, k = 1 - f * f * .32;
          base = at((pointer.x + dx * k) / cell, (pointer.y + dy * k) / cell);
          ripple = Math.sin(dist * .1 - t * .003) * f * .28 * (.35 + pointer.energy);
        } else base = ink[r * cols + c];
        if (base < .04 && ripple <= 0) continue;
        const shimmer = .9 + (fbm(c * .07 + t * .00005, r * .07 - t * .00003) - .5) * .4;
        let density = clamp(base * shimmer * fade + ripple * base);
        if (base > .25 && hash(c * 7 + twinkle, r * 3 + twinkle) > .965) density = clamp(density + .25);
        const level = Math.floor(density * levels - .15);
        if (level < 0) continue;
        ctx.drawImage(atlas, Math.min(level, levels - 1) * glyph, 0, glyph, glyph, Math.round(x * dpr), Math.round(y * dpr), glyph, glyph);
      }
    }
  }
  function move(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.tx = clientX - rect.left; pointer.ty = clientY - rect.top;
    if (pointer.x < -999) { pointer.x = pointer.tx; pointer.y = pointer.ty; }
    pointer.energy = Math.min(1, pointer.energy + .08);
  }
  function leave() { pointer.tx = pointer.ty = -9999; }
  resize();
  Promise.all([document.fonts?.load("40px 'Patrick Hand'"), document.fonts?.ready]).catch(() => {}).then(() => { resize(); if (reduced) draw(0); });
  // Where the binding bar's lower edge sits, in canvas pixels.
  const barY = () => top() + (BAR_BOTTOM - RING_TOP) * scaleFor(width);
  return {resize, draw, move, leave, barY};
}

export function startLanding(root, {reduced = false} = {}) {
  const cleanups = [];
  const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); cleanups.push(() => target.removeEventListener(type, fn, opts)); };
  const nav = root.querySelector('#obNav');
  const canvas = root.querySelector('#obSky');
  const hero = root.querySelector('.lp-hero');
  const stage = root.querySelector('#obStage');
  const scrubs = [...root.querySelectorAll('[data-scrub]')];
  const steps = root.querySelector('.lp-steps');
  const caption = root.querySelector('#obBoardCaption');
  root.classList.toggle('lp-reduced', reduced);

  // Reveal on scroll.
  const reveal = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); reveal.unobserve(e.target); }
  }), {root, threshold: .12, rootMargin: '0px 0px -6% 0px'});
  root.querySelectorAll('[data-reveal]').forEach((el, i) => {
    if (reduced) el.classList.add('is-in');
    else { el.style.setProperty('--reveal-delay', `${(el.dataset.reveal || 0) * 90}ms`); reveal.observe(el); }
  });
  cleanups.push(() => reveal.disconnect());

  // Scroll-scrubbed sections. Pinned sections measure progress through
  // their own height; on layouts where they are not pinned, progress
  // follows the section as it passes through the viewport.
  let scrollQueued = false;
  function updateScroll() {
    scrollQueued = false;
    const vh = root.clientHeight;
    nav?.classList.toggle('is-scrolled', root.scrollTop > 24);
    for (const section of scrubs) {
      let p = 1;
      if (!reduced) {
        const rect = section.getBoundingClientRect();
        if (rect.bottom < -vh || rect.top > vh * 2) continue;
        const sticky = section.querySelector('.lp-sticky');
        const pinned = sticky && getComputedStyle(sticky).position === 'sticky' && rect.height > vh * 1.2;
        p = pinned ? clamp(-rect.top / (rect.height - vh)) : clamp((vh * .9 - rect.top) / (rect.height + vh * .3));
      }
      section.style.setProperty('--p', p.toFixed(4));
      if (section.id === 'obHow') {
        const active = p < .3 ? 0 : p < .58 ? 1 : 2;
        if (steps && steps.dataset.active !== String(active)) steps.dataset.active = active;
        if (caption) caption.textContent = p < .3 ? 'Your week, as it is' : p < .58 ? 'The gaps between' : 'Your week, with room';
      }
    }
  }
  const queueScroll = () => { if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(updateScroll); } };
  on(root, 'scroll', queueScroll, {passive: true});
  on(window, 'resize', queueScroll);
  updateScroll();

  // Living sky.
  let sky = null, frame = 0, visible = true, lastDraw = 0;
  if (canvas) {
    const title = root.querySelector('#lpTitle');
    // Start the calendar just below the headline (ignoring its reveal offset).
    const top = () => { if (!title) return 220; let y = title.offsetHeight, el = title; while (el && el !== canvas.offsetParent) { y += el.offsetTop; el = el.offsetParent; } return y - canvas.offsetTop + (innerWidth < 700 ? 18 : 14); };
    sky = createCalendar(canvas, {reduced, top});
    // Redraw once the headline settles (web fonts change its height) and on resize.
    let fit = 0;
    // On wider screens the chat sits just under the calendar's binding bar,
    // so the rings fill the space between it and the headline.
    const fitStage = () => {
      if (!stage) return;
      if (innerWidth < 700) { stage.style.removeProperty('--cal-gap'); return; }
      stage.style.setProperty('--cal-gap', `${Math.round(sky.barY() - (top() - 14) + 6)}px`);
    };
    const refit = new ResizeObserver(() => { cancelAnimationFrame(fit); fit = requestAnimationFrame(() => { sky.resize(); fitStage(); if (reduced) sky.draw(0); }); });
    refit.observe(canvas); if (title) refit.observe(title);
    cleanups.push(() => { refit.disconnect(); cancelAnimationFrame(fit); });
    fitStage();
    if (reduced) sky.draw(0);
    const skyObserver = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }, {root});
    skyObserver.observe(canvas);
    cleanups.push(() => skyObserver.disconnect());
    on(window, 'resize', () => { sky.resize(); fitStage(); if (reduced) sky.draw(0); });
    if (!reduced && matchMedia('(pointer: fine)').matches) {
      on(hero, 'pointermove', e => sky.move(e.clientX, e.clientY));
      on(hero, 'pointerleave', () => sky.leave());
    }
  }
  function loop(now = performance.now()) {
    cancelAnimationFrame(frame);
    if (reduced || !sky || !visible || document.hidden || root.hidden) return;
    if (now - lastDraw > 33) { sky.draw(now); lastDraw = now; }
    frame = requestAnimationFrame(loop);
  }
  on(document, 'visibilitychange', () => loop());
  loop();
  cleanups.push(() => cancelAnimationFrame(frame));

  // Floating hero cards lean gently toward the pointer.
  if (stage && !reduced && matchMedia('(pointer: fine)').matches) {
    on(hero, 'pointermove', e => {
      const r = hero.getBoundingClientRect();
      stage.style.setProperty('--mx', ((e.clientX - r.left) / r.width - .5).toFixed(3));
      stage.style.setProperty('--my', ((e.clientY - r.top) / r.height - .5).toFixed(3));
    });
    on(hero, 'pointerleave', () => { stage.style.setProperty('--mx', 0); stage.style.setProperty('--my', 0); });
  }

  return {stop() { cleanups.splice(0).forEach(fn => fn()); }, refresh: queueScroll};
}

// A small, self-managing sky for the app: the album art, the top of the
// dashboard and the focus screen. It keeps its own clock so the drift can
// speed up or slow down without jumping, and it rests whenever it is hidden.
export function mountSky(canvas, {color, fade = true, cellSize = 0, speed = 1, isActive = () => true, keepClear = []} = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // keepClear: elements whose text should never have cloud behind it.
  const range = document.createRange();
  const clear = keepClear.length ? () => {
    const c = canvas.getBoundingClientRect(), out = [];
    for (const el of keepClear) {
      if (!el?.isConnected) continue;
      range.selectNodeContents(el);
      for (const r of range.getClientRects()) if (r.width && r.height) out.push({x: r.left - c.left - 10, y: r.top - c.top - 6, w: r.width + 20, h: r.height + 12, pad: 34});
    }
    return out;
  } : null;
  const sky = createSky(canvas, {reduced, color, fade, cellSize, clear});
  let frame = 0, last = performance.now(), clock = 20000, rate = speed, visible = true, lastDraw = 0;
  const draw = () => { sky.draw(clock); };
  const resizer = new ResizeObserver(() => { sky.resize(); draw(); });
  resizer.observe(canvas);
  const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; loop(); });
  seen.observe(canvas);
  function loop(now = performance.now()) {
    cancelAnimationFrame(frame);
    const dt = Math.min(100, now - last); last = now;
    if (reduced || !visible || document.hidden || !isActive()) { draw(); return; }
    clock += dt * rate;
    if (now - lastDraw > 33) { draw(); lastDraw = now; }
    frame = requestAnimationFrame(loop);
  }
  const wake = () => { last = performance.now(); loop(); };
  document.addEventListener('visibilitychange', wake);
  document.fonts?.ready.then(() => { sky.resize(); draw(); });
  draw(); loop();
  return {
    setSpeed(v) { rate = v; },
    wake,
    stop() { cancelAnimationFrame(frame); resizer.disconnect(); seen.disconnect(); document.removeEventListener('visibilitychange', wake); }
  };
}

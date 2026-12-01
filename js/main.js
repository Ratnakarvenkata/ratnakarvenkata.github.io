// Particles forming CONNECT, a heart-monitor light pass and the heartbeat that ties them together.
(() => {
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLOURS = ['#49A8FF', '#818CF8', '#A78BFA', '#E879F9', '#FB7185', '#FB923C', '#FBBF24'].map(hex => [
    parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16),
  ]);
  const TAU = Math.PI * 2;

  let W, H, dpr, particles = [], cx, cy, wordW, fontPx;
  // ECG line: y position, half-width of the beat, spike height
  let ly, ew, amp;
  const ECG_PERIOD = 3; // seconds for the light to cross the screen
  const dot = document.querySelector('.status i');
  const mouse = { x: -9999, y: -9999 };

  function gradient(u) {
    // u in [0,1) wraps across the 7 theme colours
    u = ((u % 1) + 1) % 1;
    const f = u * COLOURS.length, i = Math.floor(f), t = f - i;
    const a = COLOURS[i], b = COLOURS[(i + 1) % COLOURS.length];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  // Points inside the letters of CONNECT
  function sampleWord() {
    const off = document.createElement('canvas');
    const ow = Math.round(wordW), fs = Math.round(ow / 4.6);
    fontPx = fs;
    const oh = Math.round(fs * 1.3);
    off.width = ow; off.height = oh;
    const o = off.getContext('2d');
    o.fillStyle = '#fff';
    o.textAlign = 'center'; o.textBaseline = 'middle';
    o.font = `700 ${fs}px 'Space Grotesk', system-ui, sans-serif`;
    o.fillText('CONNECT', ow / 2, oh / 2);
    const data = o.getImageData(0, 0, ow, oh).data;
    const step = Math.max(3, Math.round(ow / 260));
    const pts = [];
    for (let y = 0; y < oh; y += step)
      for (let x = 0; x < ow; x += step)
        if (data[(y * ow + x) * 4 + 3] > 128) pts.push([x - ow / 2, y - oh / 2, x / ow]);
    return pts;
  }

  function build() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W / 2;
    cy = H * (H > W ? 0.4 : 0.4);
    wordW = Math.min(W * (W < 700 ? 0.9 : 0.78), 980);

    const pts = sampleWord();

    // ECG runs straight through the middle of the word
    ly = cy;
    ew = Math.min(W * 0.3, 340);
    amp = Math.max(24, Math.min(fontPx * 0.55, 96));

    const max = W < 700 ? 1400 : 2600;
    const keep = Math.min(1, max / pts.length);
    const R = Math.min(W, H);
    particles = [];
    for (const [tx, ty, u] of pts) {
      if (Math.random() > keep) continue;
      particles.push({
        tx, ty, u,
        a: Math.random() * TAU,                         // orbit angle in the cloud
        r: R * (0.06 + Math.pow(Math.random(), 0.7) * 0.42),
        s: (0.04 + Math.random() * 0.12) * (Math.random() < 0.5 ? -1 : 1),
        d: Math.random(),                               // personal delay: some arrive early, some late
        size: 0.8 + Math.random() * 1.4,
        ox: 0, oy: 0, vx: 0, vy: 0,
      });
    }
  }

  const smooth = t => t * t * (3 - 2 * t);
  const gauss = (v, m, s) => Math.exp(-(((v - m) / s) ** 2));
  // P wave, Q dip, R spike, S dip, T wave; u = distance from centre / ew
  function ecgShape(u) {
    if (u < -0.5 || u > 0.5) return 0;
    return 0.12 * gauss(u, -0.32, 0.06) - 0.1 * gauss(u, -0.05, 0.018) + gauss(u, 0, 0.02)
      - 0.32 * gauss(u, 0.045, 0.02) + 0.22 * gauss(u, 0.3, 0.07);
  }
  const ecgY = x => ly - amp * ecgShape((x - cx) / ew);
  // where the travelling light is, 0..1 across the screen (with a margin off each edge)
  const MARGIN = 30;
  const headX = t => -MARGIN + ((t % ECG_PERIOD) / ECG_PERIOD) * (W + MARGIN * 2);
  // lub-dub, fired when the light crosses the spike
  function heartbeat(t) {
    const tR = ((cx + MARGIN) / (W + MARGIN * 2)) * ECG_PERIOD;
    let tau = (t % ECG_PERIOD) - tR;
    if (tau < -ECG_PERIOD / 2) tau += ECG_PERIOD;
    if (tau > ECG_PERIOD / 2) tau -= ECG_PERIOD;
    return gauss(tau, 0.03, 0.07) + 0.6 * gauss(tau, 0.24, 0.08);
  }

  function tracePath(x0, x1) {
    ctx.beginPath();
    for (let x = x0; x <= x1; x += 2) {
      const y = ecgY(x);
      x === x0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
  }

  function drawECG(t) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = ctx.lineCap = 'round';
    // the faint resting trace
    tracePath(0, W);
    ctx.lineWidth = 1;
    ctx.strokeStyle = reduced ? 'rgba(167,139,250,0.45)' : 'rgba(234,246,255,0.08)';
    ctx.stroke();
    if (reduced) return;

    // the travelling light and its fading tail
    const hx = headX(t), tail = Math.min(280, W * 0.28);
    const [r, g, b] = gradient(hx / W * 0.85);
    const x0 = Math.max(0, Math.floor(hx - tail)), x1 = Math.min(W, hx);
    if (x1 > x0) {
      const lg = ctx.createLinearGradient(hx - tail, 0, hx, 0);
      lg.addColorStop(0, `rgba(${r | 0},${g | 0},${b | 0},0)`);
      lg.addColorStop(1, `rgba(${r | 0},${g | 0},${b | 0},0.95)`);
      tracePath(x0, x1);
      ctx.strokeStyle = lg;
      ctx.lineWidth = 6; ctx.globalAlpha = 0.25; ctx.stroke(); // glow
      ctx.lineWidth = 1.8; ctx.globalAlpha = 1; ctx.stroke();  // core
    }
    // the bright head
    if (hx > -20 && hx < W + 20) {
      const hy = ecgY(Math.max(0, Math.min(W, hx)));
      const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, 18);
      hg.addColorStop(0, 'rgba(255,255,255,0.95)');
      hg.addColorStop(0.25, `rgba(${r | 0},${g | 0},${b | 0},0.8)`);
      hg.addColorStop(1, `rgba(${r | 0},${g | 0},${b | 0},0)`);
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(hx, hy, 18, 0, TAU); ctx.fill();
    }
  }
  // Gathers towards the word but never fully arrives: 0.15 → ~0.9 → back
  function formation(t) {
    const cyc = (t % 14) / 14;
    const up = smooth(Math.min(1, cyc / 0.6));
    const down = cyc > 0.82 ? smooth((cyc - 0.82) / 0.18) : 0;
    return 0.12 + 0.85 * up * (1 - down * 0.9);
  }

  function draw(t, dt) {
    const beat = heartbeat(t);
    const form = reduced ? 0.86 : formation(t);

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);

    // the core: a soft glow that beats like a heart
    const coreR = Math.min(W, H) * (0.18 + beat * 0.03);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
    g.addColorStop(0, `rgba(232,121,249,${0.10 + beat * 0.10})`);
    g.addColorStop(0.5, `rgba(129,140,248,${0.05 + beat * 0.04})`);
    g.addColorStop(1, 'rgba(5,9,20,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, coreR, 0, TAU); ctx.fill();

    const shift = t * 0.04;
    // where the light is now: particles near it light up and part around it
    const hx = reduced ? -1e5 : headX(t);
    const hy = reduced ? 0 : ecgY(Math.max(0, Math.min(W, hx)));
    for (const p of particles) {
      p.a += p.s * dt;
      // each particle has its own timing, so the word assembles unevenly
      const f = Math.max(0, Math.min(1, (form - p.d * 0.25) / 0.75));
      const wx = Math.cos(p.a) * p.r, wy = Math.sin(p.a) * p.r * 0.62;
      // breathe outwards with each beat
      const pulse = 1 + beat * 0.06 * (1 - f * 0.4);
      // stragglers still shiver slightly: not quite finished
      const jit = (1 - f) * 3;
      let x = cx + (wx + (p.tx - wx) * f) * pulse + Math.sin(t * 3 + p.a * 7) * jit;
      let y = cy + (wy + (p.ty - wy) * f) * pulse + Math.cos(t * 2.6 + p.a * 5) * jit;

      // pointer pushes particles aside, a spring pulls them back
      if (!reduced) {
        const dx = x + p.ox - mouse.x, dy = y + p.oy - mouse.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 14400) {
          const d = Math.sqrt(d2) || 1, k = (1 - d / 120) * 900 * dt;
          p.vx += (dx / d) * k; p.vy += (dy / d) * k;
        }
        p.vx += -p.ox * 6 * dt; p.vy += -p.oy * 6 * dt;
        p.vx *= 0.9; p.vy *= 0.9;
        p.ox += p.vx * dt * 10; p.oy += p.vy * dt * 10;
        x += p.ox; y += p.oy;
      }

      // the passing signal: brighten and nudge away from the line
      let spark = 0;
      const sdx = x - hx;
      if (sdx > -70 && sdx < 70) {
        const sdy = y - hy;
        spark = gauss(sdx, 0, 30) * gauss(sdy, 0, 60);
        y += Math.sign(sdy || 1) * spark * 7;
      }

      const [r, gg, b] = gradient(p.u * 0.85 - shift);
      const alpha = Math.min(1, 0.35 + f * 0.55 + spark * 0.6);
      ctx.fillStyle = `rgba(${r | 0},${gg | 0},${b | 0},${alpha})`;
      const s = p.size * (1 + beat * 0.3 * f + spark * 1.2);
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }

    drawECG(t);
    if (dot && !reduced) {
      dot.style.transform = `scale(${1 + beat * 0.7})`;
      dot.style.opacity = 0.55 + Math.min(beat, 1) * 0.45;
    }
  }

  let last = performance.now(), t0 = last;
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    draw((now - t0) / 1000, dt);
    requestAnimationFrame(loop);
  }

  function start() {
    build();
    if (reduced) { draw(0, 0); return; }
    requestAnimationFrame(loop);
  }

  addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') mouse.x = mouse.y = -9999; });
  let rt;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { build(); if (reduced) draw(0, 0); }, 150);
  });

  // Wait for the font so the letters sample correctly (max 2.5 s)
  const fontReady = document.fonts
    ? Promise.race([document.fonts.load("700 100px 'Space Grotesk'"), new Promise(r => setTimeout(r, 2500))])
    : Promise.resolve();
  fontReady.catch(() => {}).then(start);
})();

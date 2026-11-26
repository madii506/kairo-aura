// The way in, with no words: launches spiral into one point of light, the light becomes the mark,
// a line of light opens through its slit, and the camera dives through it into the site.
// Plays once per visit (pre.js decides before the first paint). ?intro replays it, ?nointro skips it.
const H = document.documentElement, root = document.getElementById('intro');
const AT = +(new URLSearchParams(location.search).get('introAt') || 0); // one frozen frame, for checking the film
if (root && H.classList.contains('intro')) play();

function play() {
  try { sessionStorage.setItem('aura:in', '1'); } catch { }
  const cv = root.querySelector('canvas'), g = cv.getContext('2d');
  const DPR = Math.min(2, window.devicePixelRatio || 1), SKY = '106,211,255', PALE = '232,244,255';
  let w = 0, h = 0, cx = 0, cy = 0, R = 0, s = 0, D = 0;
  const size = () => { w = innerWidth; h = innerHeight; cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR); g.setTransform(DPR, 0, 0, DPR, 0, 0); cx = w / 2; cy = h / 2; R = Math.min(w, h) * (w < 700 ? .2 : .14); s = R / 500; D = Math.hypot(w, h) / 2; };
  size(); addEventListener('resize', size);
  const lin = (a, b, t) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const sm = (a, b, t) => { const u = lin(a, b, t); return u * u * (3 - 2 * u); };
  const back = u => 1 + 2.7 * Math.pow(u - 1, 3) + 1.7 * Math.pow(u - 1, 2);
  const outExpo = u => u >= 1 ? 1 : 1 - Math.pow(2, -10 * u);
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; // the same film every visit
  const stars = Array.from({ length: w < 700 ? 80 : 150 }, () => ({ x: rnd(), y: rnd(), r: rnd() * 1.1 + .4, p: rnd() * 6.28, k: .5 + rnd() }));
  const N = w < 700 ? 22 : 32; // the launches: half sky, half pale, the two halves of every fee
  const P = Array.from({ length: N }, (_, i) => ({ t0: .25 + i / N * 1.8 + rnd() * .1, d: .9 + rnd() * .45, a: rnd() * 6.283, r0: .75 + rnd() * .45, c: i % 2 ? SKY : PALE }));
  P.forEach(p => { p.ta = p.t0 + p.d; });
  // the mark: the logo's A on a 1000-unit disc
  const A = [[268, 734], [400, 734], [500, 454], [600, 734], [732, 734], [534, 286], [466, 286]];
  const AL = A.reduce((L, q, i) => L + Math.hypot(q[0] - A[(i + 1) % 7][0], q[1] - A[(i + 1) % 7][1]), 0);
  const M = (x, y) => [cx + (x - 500) * s, cy + (y - 500) * s];
  const aPath = () => { g.beginPath(); A.forEach((q, i) => { const [x, y] = M(q[0], q[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); };
  const at = (p, t) => { const u = lin(p.t0, p.ta, t), e = Math.pow(u, 1.8), rho = p.r0 * D * (1 - e), th = p.a + e * 4.4; return [cx + Math.cos(th) * rho, cy + Math.sin(th) * rho * .46, u]; };

  function frame(t) {
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#02050c'; g.fillRect(0, 0, w, h);
    const dive = lin(4.3, 5.05, t), z = 1 + Math.pow(dive, 3) * 16, fade = 1 - sm(4.25, 4.7, t), fy = cy + 35 * s;
    // stars
    const sa = sm(0, 1.1, t) * fade;
    for (const st of stars) { g.fillStyle = `rgba(190,230,255,${(.12 + .32 * (.5 + .5 * Math.sin(t * 2 * st.k + st.p))) * sa})`; g.fillRect(st.x * w, st.y * h, st.r, st.r); }
    // the field: rings breathing out of the centre
    const fa = sm(.5, 2.4, t) * fade;
    if (fa > 0) { g.lineWidth = 1; for (let i = 0; i < 16; i++) { const br = (i / 16 + t * .045) % 1, r = R * .4 + br * D * 1.25; g.strokeStyle = `rgba(${SKY},${Math.pow(1 - br, 1.6) * (i % 4 === 0 ? .26 : .1) * fa})`; g.beginPath(); g.ellipse(cx, cy, r * 1.3, r * .56, 0, 0, 6.2832); g.stroke(); } }
    g.globalCompositeOperation = 'lighter';
    // launches spiral in with a trail, and each landing sends a wave through the disc
    let landed = 0; g.lineCap = 'round';
    for (const p of P) {
      if (t < p.t0) continue; if (t >= p.ta) { landed++; continue; }
      let prev = at(p, t); g.lineWidth = 1.4;
      for (let k = 1; k <= 12; k++) { const q = at(p, Math.max(p.t0, t - k * .014)); g.strokeStyle = `rgba(${p.c},${(1 - k / 13) * .7 * fade})`; g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(q[0], q[1]); g.stroke(); prev = q; }
      const [x, y, u] = at(p, t), r = (1.3 + u * 1.8) * 5, gl = g.createRadialGradient(x, y, 0, x, y, r);
      gl.addColorStop(0, `rgba(${p.c},${.9 * fade})`); gl.addColorStop(1, `rgba(${p.c},0)`); g.fillStyle = gl; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
    }
    for (const p of P) { const age = t - p.ta; if (age < 0 || age > 1.5) continue; const r = R * .12 + age * R * 2.4; g.lineWidth = 1.2; g.strokeStyle = `rgba(${p.c},${Math.pow(1 - age / 1.5, 2) * .55 * fade})`; g.beginPath(); g.ellipse(cx, cy, r, r * .46, 0, 0, 6.2832); g.stroke(); }
    // the core grows with every landing
    const ca = sm(.05, .5, t), core = (3 + landed * .6) * (1 + .08 * Math.sin(t * 9)), cg = g.createRadialGradient(cx, cy, 0, cx, cy, core * 7);
    cg.addColorStop(0, `rgba(${PALE},${.95 * ca})`); cg.addColorStop(.25, `rgba(${SKY},${.45 * ca})`); cg.addColorStop(1, `rgba(${SKY},0)`);
    g.fillStyle = cg; g.beginPath(); g.arc(cx, cy, core * 7, 0, 6.2832); g.fill();
    g.globalCompositeOperation = 'source-over';
    // the mark, and the camera diving into its slit
    g.save(); g.translate(cx, fy); g.scale(z, z); g.translate(-cx, -fy);
    const oa = sm(2.85, 3.4, t);
    if (oa > 0) {
      g.save(); g.translate(cx, cy); g.lineWidth = 1.2;
      g.rotate(t * .35); g.setLineDash([2, 9]); g.strokeStyle = `rgba(${SKY},${.55 * oa})`; g.beginPath(); g.arc(0, 0, R * 1.34, 0, 6.2832); g.stroke();
      g.rotate(-t * .7); g.setLineDash([26, 16]); g.strokeStyle = `rgba(${PALE},${.22 * oa})`; g.beginPath(); g.arc(0, 0, R * 1.66, 0, 6.2832); g.stroke();
      g.restore(); g.setLineDash([]);
    }
    const form = lin(2.45, 3.05, t);
    if (form > 0) {
      const rd = Math.max(0, R * back(form)), hg = g.createRadialGradient(cx, cy, rd * .9, cx, cy, rd * 1.7);
      hg.addColorStop(0, `rgba(${SKY},.28)`); hg.addColorStop(1, `rgba(${SKY},0)`); g.fillStyle = hg; g.beginPath(); g.arc(cx, cy, rd * 1.7, 0, 6.2832); g.fill();
      g.fillStyle = '#6ad3ff'; g.beginPath(); g.arc(cx, cy, rd, 0, 6.2832); g.fill();
      const pa = sm(2.8, 3.45, t), fl = sm(3.3, 3.55, t), sw = sm(3.55, 3.85, t);
      g.save(); g.beginPath(); g.arc(cx, cy, rd, 0, 6.2832); g.clip();
      g.lineJoin = 'round'; g.lineWidth = 18 * s; g.strokeStyle = g.fillStyle = '#07142e';
      if (pa > 0 && fl < 1) { aPath(); g.setLineDash([AL * s * pa, AL * s]); g.stroke(); g.setLineDash([]); }
      if (fl > 0) { g.globalAlpha = fl; aPath(); g.fill(); g.stroke(); g.globalAlpha = 1; }
      if (sw > 0) { const [x0, y0] = M(500 - 520 * sw, 520), [x1, y1] = M(500 + 520 * sw, 550); g.fillStyle = '#6ad3ff'; g.fillRect(x0, y0, x1 - x0, y1 - y0); }
      g.restore();
    }
    // a line of light leaks out through the slit, then a wave clears the field
    const la = lin(3.75, 4.3, t);
    if (la > 0) {
      g.globalCompositeOperation = 'lighter';
      const half = 130 * s + outExpo(la) * (w / 2 + 60), L1 = g.createLinearGradient(cx - half, 0, cx + half, 0);
      L1.addColorStop(0, `rgba(${SKY},0)`); L1.addColorStop(.5, `rgba(${PALE},.95)`); L1.addColorStop(1, `rgba(${SKY},0)`);
      g.fillStyle = L1; g.fillRect(cx - half, fy - .9, half * 2, 1.8);
      const L2 = g.createLinearGradient(0, fy - 16, 0, fy + 16); L2.addColorStop(0, `rgba(${SKY},0)`); L2.addColorStop(.5, `rgba(${SKY},.16)`); L2.addColorStop(1, `rgba(${SKY},0)`);
      g.fillStyle = L2; g.fillRect(cx - half * .8, fy - 16, half * 1.6, 32);
      g.globalCompositeOperation = 'source-over';
    }
    const bu = lin(3.78, 4.7, t);
    if (bu > 0 && bu < 1) { g.lineWidth = 2; g.strokeStyle = `rgba(${SKY},${Math.pow(1 - bu, 2) * .6})`; g.beginPath(); g.arc(cx, cy, R * 1.05 + outExpo(bu) * D, 0, 6.2832); g.stroke(); }
    g.restore();
    const fl2 = sm(4.72, 5.05, t); if (fl2 > 0) { g.fillStyle = `rgba(${SKY},${fl2})`; g.fillRect(0, 0, w, h); }
  }

  if (AT) { frame(AT); window.__introFrame = frame; return; } // checking mode: one still, and a hook to draw any moment
  let t0 = performance.now(), off = 0, raf = 0, entered = false, left = false;
  const now = () => (performance.now() - t0) / 1000 + off;
  const skip = () => { const t = now(); if (t < 4.3) off += 4.3 - t; };
  const EV = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
  EV.forEach(e => addEventListener(e, skip, { passive: true }));
  const enter = () => { if (entered) return; entered = true; window.__auraIn = true; dispatchEvent(new Event('aura:enter')); };
  const finish = () => { if (left) return; left = true; cancelAnimationFrame(raf); enter(); H.classList.remove('intro'); root.remove(); EV.forEach(e => removeEventListener(e, skip)); removeEventListener('resize', size); };
  const loop = () => { raf = requestAnimationFrame(loop); const t = now(); frame(t); if (t >= 5.05 && !entered) { enter(); root.classList.add('out'); setTimeout(finish, 950); } };
  loop(); setTimeout(finish, 11000);
}

// Aura home: the halo, the split, forever, afk, live launches, payout rounds, real holders, proof, faq.
import { $, $$, RM, DPR, esc, short, clamp, usd, sol, num, ago, solscan, api, boot, splitText, countTo, onWallet, connect, W, mark, PLAN, coinCard } from './core.js?v=1';

$$('.split').forEach(splitText);
boot();
$$('#h1 .ch').forEach((c, i) => { c.style.setProperty('--d', (.12 + i * .26).toFixed(2) + 's'); c.style.setProperty('--f', [7.3, 5.1, 3.3, 8.9][i % 4] + 's'); }); // each letter of the sign lights on its own, then hums

// ---------------------------------------------------------------- a canvas that only draws while it's on screen
function stage(cv, draw, opt = {}) {
  if (!cv) return; const g = cv.getContext('2d'); let w = 0, h = 0, on = false, t0 = performance.now(), last = 0;
  const size = () => { const r = cv.getBoundingClientRect(); w = r.width; h = r.height; cv.width = Math.max(1, w * DPR); cv.height = Math.max(1, h * DPR); g.setTransform(DPR, 0, 0, DPR, 0, 0); };
  size(); addEventListener('resize', size);
  new IntersectionObserver(es => es.forEach(e => on = e.isIntersecting), { rootMargin: '120px' }).observe(cv);
  const fr = now => { requestAnimationFrame(fr); if (!on || document.hidden || now - last < (opt.ms || 16)) return; last = now; g.clearRect(0, 0, w, h); draw(g, w, h, RM ? 3 : (now - t0) / 1000); };
  requestAnimationFrame(fr); return { size };
}

// ---------------------------------------------------------------- hero: a breathing halo, orbiting sparks, comets falling in
{
  const comets = []; let mx = 0, my = 0;
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });
  stage($('#halo'), (g, w, h, t) => {
    const cx = w / 2 + mx * 30, cy = h / 2 + my * 20, R = Math.min(w, h) / 2;
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, R * .55);
    glow.addColorStop(0, 'rgba(106,211,255,.16)'); glow.addColorStop(1, 'rgba(106,211,255,0)');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const k = i / 16, br = (k + t * .035) % 1, r = R * (.12 + br * .9), a = Math.sin(Math.PI * br) * (i % 4 === 0 ? .5 : .2);
      g.strokeStyle = `rgba(140,220,255,${a})`; g.lineWidth = i % 4 === 0 ? 1.4 : .8;
      g.beginPath(); g.ellipse(cx, cy, r, r * .42, -.08, 0, 6.29); g.stroke();
      if (i % 4 === 0) { const th = t * (.4 + k) + i; g.fillStyle = `rgba(200,240,255,${a * 1.6})`; g.beginPath(); g.arc(cx + Math.cos(th) * r, cy + Math.sin(th) * r * .42, 2.2, 0, 6.29); g.fill(); }
    }
    if (!RM && Math.random() < .05 && comets.length < 14) { const a = Math.random() * 6.28; comets.push({ x: cx + Math.cos(a) * R * 1.1, y: cy + Math.sin(a) * R * .6, a, p: 0, s: .004 + Math.random() * .006 }); }
    for (let i = comets.length - 1; i >= 0; i--) {
      const c = comets[i]; c.p += c.s; const e = c.p * c.p, x = c.x + (cx - c.x) * e, y = c.y + (cy - c.y) * e;
      const tx = c.x + (cx - c.x) * Math.max(0, e - .06), ty = c.y + (cy - c.y) * Math.max(0, e - .06);
      const gr = g.createLinearGradient(tx, ty, x, y); gr.addColorStop(0, 'rgba(106,211,255,0)'); gr.addColorStop(1, 'rgba(210,245,255,.9)');
      g.strokeStyle = gr; g.lineWidth = 1.6; g.beginPath(); g.moveTo(tx, ty); g.lineTo(x, y); g.stroke();
      if (c.p >= 1) comets.splice(i, 1);
    }
  });
  const heroIn = () => setTimeout(() => $('#h1').classList.add('in'), 150); // after the intro, if one is playing
  if (document.documentElement.classList.contains('intro') && !window.__auraIn) addEventListener('aura:enter', heroIn, { once: true }); else heroIn();
}

// ---------------------------------------------------------------- live numbers
let CONF = null, PAD = null;
async function loadStats() {
  try {
    const s = await api('stats');
    if (s.coins) { countTo($('#sCoins'), s.coins.count); countTo($('#sGrad'), s.coins.graduated); $('#sCoinsN').textContent = 'on Aura\'s launchpad'; }
    else if (s.open) $('#sCoinsN').textContent = s.coinsError ? 'Raydium is not answering' : 'none yet';
    if (s.paid) { countTo($('#sPaid'), s.paid.sol, v => num(v, 3) + ' SOL'); $('#sPaidN').textContent = s.paid.last ? 'last round ' + ago(s.paid.last) : 'no rounds yet'; }
    if (s.aura) countTo($('#sHold'), s.aura.holders);
    if (s.pad && s.pad.exists) { PAD = s.pad; rate(); }
  } catch (e) { $('#sCoinsN').textContent = 'the chain is not answering'; }
}

// ---------------------------------------------------------------- 01 the split: a trade, its fee, two streams
const tr = $('#trade');
const amtOf = v => Math.round(10 * Math.pow(10, v / 100 * 4)); // $10 .. $100,000
function rate() {
  const side = PAD ? PAD.feePct : PLAN.side, cside = PAD ? PAD.creatorFeePct : PLAN.side;
  $('#rateChip').className = 'chip' + (PAD ? ' live' : '');
  $('#rateTxt').textContent = PAD ? `${side}% + ${cside}% on-chain` : `planned ${PLAN.side}% + ${PLAN.side}%`;
  $('#rateNote').textContent = PAD ? 'Read from Aura\'s launchpad account on Solana just now.' : `Planned: ${PLAN.side}% to each side. The exact rate is read from the chain once the launchpad is live.`;
  calc();
}
function calc() {
  const v = +tr.value, a = amtOf(v); tr.style.setProperty('--v', v + '%');
  $('#tradeAmt').textContent = '$' + a.toLocaleString('en-US');
  const c = a * (PAD ? PAD.creatorFeePct : PLAN.side) / 100, h = a * (PAD ? PAD.feePct : PLAN.side) / 100;
  $('#toC').textContent = '$' + c.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  $('#toH').textContent = '$' + h.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
tr.addEventListener('input', calc); calc();
{
  const ps = [];
  stage($('#splitCv'), (g, w, h, t) => {
    const v = +tr.value, rateN = 1 + v / 9, sx = 26, sy = h / 2, nx = w * .46, ny = h / 2, cx = w - 50, cyT = h * .2, cyB = h * .8;
    // the paths
    g.lineWidth = 1; g.strokeStyle = 'rgba(140,200,255,.16)';
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(nx, ny); g.stroke();
    g.beginPath(); g.moveTo(nx, ny); g.bezierCurveTo(nx + 80, ny, cx - 120, cyT, cx, cyT); g.stroke();
    g.beginPath(); g.moveTo(nx, ny); g.bezierCurveTo(nx + 80, ny, cx - 120, cyB, cx, cyB); g.stroke();
    if (!RM && Math.random() < rateN / 12) for (let k = 0; k < Math.ceil(rateN / 6); k++) ps.push({ p: 0, s: .007 + Math.random() * .004, side: Math.random() < .5 ? 0 : 1, j: (Math.random() - .5) * 6 });
    for (let i = ps.length - 1; i >= 0; i--) {
      const q = ps[i]; q.p += q.s; let x, y;
      if (q.p < .45) { const u = q.p / .45; x = sx + (nx - sx) * u; y = sy + q.j * (1 - u); }
      else { const u = (q.p - .45) / .55, ty = q.side ? cyB : cyT, a = 1 - u; x = a * a * a * nx + 3 * a * a * u * (nx + 80) + 3 * a * u * u * (cx - 120) + u * u * u * cx; y = a * a * a * ny + 3 * a * a * u * ny + 3 * a * u * u * ty + u * u * u * ty; }
      g.fillStyle = q.p < .45 ? 'rgba(230,245,255,.85)' : q.side ? 'rgba(106,211,255,.95)' : 'rgba(220,232,246,.8)';
      g.beginPath(); g.arc(x, y, q.p < .45 ? 2 : 2.4, 0, 6.29); g.fill();
      if (q.p >= 1) ps.splice(i, 1);
    }
    const node = (x, y, r, fill, label, sub) => { const gl = g.createRadialGradient(x, y, 0, x, y, r * 2.6); gl.addColorStop(0, fill.replace('1)', '.35)')); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gl; g.beginPath(); g.arc(x, y, r * 2.6, 0, 6.29); g.fill(); g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill(); g.fillStyle = '#eef7ff'; g.font = '600 12.5px Disp'; g.textAlign = 'center'; g.fillText(label, x, y + r + 18); if (sub) { g.fillStyle = '#5b6d88'; g.font = '500 10.5px Mono'; g.fillText(sub, x, y + r + 32); } };
    node(sx, sy, 7, 'rgba(230,245,255,1)', 'trade', '');
    const pul = 9 + Math.sin(t * 3) * 1.5; node(nx, ny, pul, 'rgba(106,211,255,1)', 'the fee', 'split on-chain');
    node(cx, cyT, 10, 'rgba(220,232,246,1)', 'creator', '');
    node(cx, cyB, 12, 'rgba(106,211,255,1)', '$AURA holders', '');
    g.textAlign = 'left';
  });
}

// ---------------------------------------------------------------- 02 forever: scroll moves the story sideways
{
  const pin = $('#forever'), track = $('#track'), rail = $('#rail'), dots = $$('b', rail);
  const onS = () => {
    const r = pin.getBoundingClientRect(), span = pin.offsetHeight - innerHeight, p = clamp(-r.top / Math.max(1, span));
    const max = track.scrollWidth - innerWidth + 60; track.style.transform = `translate3d(${-p * Math.max(0, max)}px,0,0)`;
    rail.style.setProperty('--p', p.toFixed(4)); dots.forEach((d, i) => d.classList.toggle('on', p >= i / 3 - .02));
  };
  addEventListener('scroll', onS, { passive: true }); addEventListener('resize', onS); onS();
  const A = {
    birth(g, w, h, t) { const cx = w / 2, cy = h / 2, u = (t % 4) / 4, r = 10 + u * 60;
      for (let i = 0; i < 4; i++) { const rr = r + i * 16; g.strokeStyle = `rgba(106,211,255,${(1 - u) * (.5 - i * .1)})`; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, rr, 0, 6.29); g.stroke(); }
      const gr = g.createLinearGradient(cx - 26, cy - 26, cx + 26, cy + 26); gr.addColorStop(0, '#a8e6ff'); gr.addColorStop(1, '#2a8fd8');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 24 + Math.sin(t * 2) * 2, 0, 6.29); g.fill();
      g.fillStyle = '#07142e'; g.font = '700 22px Disp'; g.textAlign = 'center'; g.fillText('$', cx, cy + 8); g.textAlign = 'left'; },
    curve(g, w, h, t) { const x0 = 16, y0 = h - 16, x1 = w - 16, y1 = 14;
      g.strokeStyle = 'rgba(106,211,255,.8)'; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i <= 60; i++) { const u = i / 60, x = x0 + (x1 - x0) * u, y = y0 - (y0 - y1) * u * u; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      const u = (t * .18) % 1, x = x0 + (x1 - x0) * u, y = y0 - (y0 - y1) * u * u;
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 5, 0, 6.29); g.fill();
      for (let k = 0; k < 6; k++) { const v = ((t * .9 + k / 6) % 1), side = k % 2; g.fillStyle = side ? 'rgba(106,211,255,.9)' : 'rgba(220,232,246,.8)'; g.beginPath(); g.arc(x + (side ? 1 : -1) * v * 60, y + v * 70, 2.4 * (1 - v) + .6, 0, 6.29); g.fill(); }
      g.fillStyle = '#5b6d88'; g.font = '500 10.5px Mono'; g.fillText('creator', 16, h - 30); g.textAlign = 'right'; g.fillText('holders', w - 16, h - 30); g.textAlign = 'left'; },
    lock(g, w, h, t) { const cx = w / 2, cy = h / 2 + 6, R = Math.min(w, h) * .32;
      g.lineWidth = 16; g.strokeStyle = 'rgba(220,232,246,.85)'; g.beginPath(); g.arc(cx, cy, R, Math.PI / 2 + .04, Math.PI * 1.5 - .04); g.stroke();
      g.strokeStyle = '#6ad3ff'; g.shadowColor = 'rgba(106,211,255,.8)'; g.shadowBlur = 14; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2 + .04, Math.PI / 2 - .04); g.stroke(); g.shadowBlur = 0;
      g.lineWidth = 3; g.strokeStyle = '#eef7ff'; g.beginPath(); g.arc(cx, cy - 14, 11, Math.PI, 0); g.stroke(); g.fillStyle = '#eef7ff'; g.fillRect(cx - 15, cy - 14, 30, 24);
      g.fillStyle = '#07142e'; g.beginPath(); g.arc(cx, cy - 4, 3.5, 0, 6.29); g.fill();
      const a = t * 1.2; g.fillStyle = '#a8e6ff'; g.beginPath(); g.arc(cx + Math.cos(a) * (R + 22), cy + Math.sin(a) * (R + 22), 3, 0, 6.29); g.fill();
      g.fillStyle = '#5b6d88'; g.font = '500 10.5px Mono'; g.fillText('creator', 10, cy + 4); g.textAlign = 'right'; g.fillText('aura', w - 10, cy + 4); g.textAlign = 'left'; },
    forever(g, w, h, t) { const cx = w / 2, cy = h / 2, A_ = Math.min(w * .42, h * .8);
      g.strokeStyle = 'rgba(106,211,255,.35)'; g.lineWidth = 1.5; g.beginPath();
      for (let i = 0; i <= 120; i++) { const s = i / 120 * 6.29, d = 1 + Math.sin(s) ** 2, x = cx + A_ * Math.cos(s) / d, y = cy + A_ * Math.sin(s) * Math.cos(s) / d; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      for (let k = 0; k < 14; k++) { const s = (t * .7 + k / 14 * 6.29) % 6.29, d = 1 + Math.sin(s) ** 2, x = cx + A_ * Math.cos(s) / d, y = cy + A_ * Math.sin(s) * Math.cos(s) / d; g.fillStyle = `rgba(190,238,255,${.35 + .6 * (k / 14)})`; g.beginPath(); g.arc(x, y, 2.6, 0, 6.29); g.fill(); } },
  };
  $$('#track canvas').forEach(cv => stage(cv, A[cv.dataset.anim], { ms: 30 }));
}

// ---------------------------------------------------------------- 03 afk: what the launches paid you
let SHARE = 0;
stage($('#lvCv'), (g, w, h, t) => {
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 18, fill = SHARE > 0 ? clamp(Math.sqrt(SHARE / 100)) : 0;
  for (let i = 0; i < 6; i++) { const rr = R + 8 + i * 6 + Math.sin(t * 1.5 + i) * 2; g.strokeStyle = `rgba(106,211,255,${.12 - i * .015})`; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, rr, 0, 6.29); g.stroke(); }
  g.lineWidth = 14; g.strokeStyle = 'rgba(140,200,255,.12)'; g.beginPath(); g.arc(cx, cy, R, 0, 6.29); g.stroke();
  g.strokeStyle = '#6ad3ff'; g.lineCap = 'round'; g.shadowColor = 'rgba(106,211,255,.9)'; g.shadowBlur = 16;
  g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.max(.001, fill) * 6.283); g.stroke(); g.shadowBlur = 0; g.lineCap = 'butt';
  g.fillStyle = '#eef7ff'; g.font = '700 34px Disp'; g.textAlign = 'center'; g.fillText(SHARE > 0 ? (SHARE < .01 ? '<0.01%' : SHARE.toFixed(2) + '%') : '—', cx, cy + 8);
  g.fillStyle = '#5b6d88'; g.font = '500 11px Mono'; g.fillText('of every payout', cx, cy + 30); g.textAlign = 'left';
});
$('#afkBtn').addEventListener('click', () => W.pk ? loadMe() : connect());
async function loadMe() {
  if (!W.pk) { $('#afkState').textContent = 'connect to see yours'; $('#afkBtn').textContent = 'Connect a wallet'; $('#afkBtn').classList.remove('hide'); return; }
  $('#afkBtn').classList.add('hide'); $('#afkState').textContent = 'reading ' + short(W.pk); $('#afkChip').className = 'chip';
  try {
    const m = await api('me', 'wallet=' + W.pk);
    $('#afkChip').className = 'chip live'; $('#afkState').textContent = short(W.pk);
    const got = m.received ? m.received.sol : 0; $('#afkCtr').classList.remove('empty'); countTo($('#afkCtr'), got, v => num(v, 4) + ' ');
    setTimeout(() => { const el = $('#afkCtr'); if (el && !el.querySelector('small')) el.insertAdjacentHTML('beforeend', '<small>SOL</small>'); }, 1500);
    $('#afkBal').textContent = m.aura == null ? 'not live yet' : num(m.aura, 2);
    $('#afkShare').textContent = m.sharePct == null ? '—' : m.sharePct.toFixed(4) + '%';
    $('#afkLast').textContent = m.received && m.received.last ? ago(m.received.last) : 'none yet';
    SHARE = m.sharePct || 0; $('#afkBar').style.setProperty('--w', clamp(Math.sqrt(SHARE / 100)) * 100 + '%');
    $('#lvTxt').textContent = m.aura ? 'This is your share of every hourly payout, from every coin launched on Aura.' : 'Hold $AURA and this ring fills with your share of every payout.';
    let lastV = 0; try { lastV = +localStorage.getItem('aura:seen') || 0; localStorage.setItem('aura:seen', String(Math.floor(Date.now() / 1000))); } catch { }
    $('#afkSub').textContent = lastV ? 'Paid to your wallet by Aura in total. Your last visit was ' + ago(lastV) + '.' : 'Paid to your wallet by Aura in total, read from the chain.';
  } catch (e) { $('#afkState').textContent = 'the chain is not answering'; $('#afkChip').className = 'chip off'; $('#afkBtn').classList.remove('hide'); $('#afkBtn').textContent = 'Try again'; }
}
onWallet(() => loadMe());

// ---------------------------------------------------------------- 04 live launches
async function loadCoins() {
  try {
    const j = await api('coins');
    if (!j.open) { $('#coins').innerHTML = '<div class="empty"><b>The launchpad opens at launch.</b>The first coin launched on Aura starts the stream. It could be yours.</div>'; return; }
    $('#coins').innerHTML = j.coins.length ? j.coins.slice(0, 9).map(coinCard).join('') : '<div class="empty"><b>No launches yet.</b>The first coin launched on Aura starts the stream. It could be yours.</div>';
  } catch (e) { $('#coins').innerHTML = `<div class="empty"><b>Raydium's launch index is not answering.</b>${esc(e.message)}. It retries on its own.</div>`; }
}

// ---------------------------------------------------------------- 05 rounds
async function loadRounds() {
  try {
    const j = await api('rounds');
    $('#rounds').innerHTML = j.rounds.length ? j.rounds.slice(0, 8).map(r => `<div class="lrow"><span>${r.time ? new Date(r.time * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : r.round}</span><span class="mono">${num(r.sol, 4)} SOL</span><span class="mono">${num(r.holders, 0)}</span><span><a href="${solscan(r.txs[0])}" target="_blank" rel="noopener">${short(r.txs[0], 6)} ↗</a></span></div>`).join('') : '<div class="lrow"><span class="dim" style="grid-column:1/-1">No payout rounds yet. The first one goes out in the first hour after launch.</span></div>';
  } catch (e) { $('#rounds').innerHTML = `<div class="lrow"><span class="dim" style="grid-column:1/-1">The chain is not answering right now: ${esc(e.message)}</span></div>`; }
}

// ---------------------------------------------------------------- 07 real holders: a snapshot, pools skipped, pulses to people
{
  const D = []; const cols = 18, rows = 9;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) D.push({ c, r, pool: Math.random() < .12, ph: Math.random() * 6.28, hit: 0 });
  const pulses = []; let lastRound = 0;
  stage($('#dotsCv'), (g, w, h, t) => {
    const pad = 26, gx = (w - pad * 2) / (cols - 1), gy = (h - pad * 2 - 40) / (rows - 1), ox = w / 2, oy = h - 18;
    if (t - lastRound > 2.6) { lastRound = t; D.forEach((d, i) => { if (!d.pool) pulses.push({ i, p: -Math.random() * .4 }); }); }
    for (let i = pulses.length - 1; i >= 0; i--) { const q = pulses[i]; q.p += .02; if (q.p < 0) continue; const d = D[q.i], x = pad + d.c * gx, y = pad + d.r * gy, e = Math.min(1, q.p), px = ox + (x - ox) * e, py = oy + (y - oy) * e;
      g.fillStyle = 'rgba(106,211,255,.7)'; g.beginPath(); g.arc(px, py, 1.4, 0, 6.29); g.fill(); if (q.p >= 1) { d.hit = 1; pulses.splice(i, 1); } }
    for (const d of D) { const x = pad + d.c * gx, y = pad + d.r * gy; d.hit *= .94;
      if (d.pool) { g.strokeStyle = '#2a3a58'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, 5, 0, 6.29); g.stroke(); continue; }
      const a = .45 + .3 * Math.sin(t * 2 + d.ph) + d.hit * .5; g.fillStyle = `rgba(106,211,255,${clamp(a)})`; g.beginPath(); g.arc(x, y, 3.2 + d.hit * 3, 0, 6.29); g.fill(); }
    const gl = g.createRadialGradient(ox, oy, 0, ox, oy, 30); gl.addColorStop(0, 'rgba(106,211,255,.6)'); gl.addColorStop(1, 'rgba(106,211,255,0)'); g.fillStyle = gl; g.beginPath(); g.arc(ox, oy, 30, 0, 6.29); g.fill();
    g.fillStyle = '#eef7ff'; g.font = '500 11px Mono'; g.textAlign = 'center'; g.fillText('payout wallet', ox, oy - 14); g.textAlign = 'left';
  }, { ms: 30 });
}

// ---------------------------------------------------------------- 09 proof
async function loadProof() {
  let c = {}; try { c = await api('config'); CONF = c; } catch { }
  let p = null; try { if (c.pad) p = await api('pad'); } catch { }
  const rows = [
    ['Aura launchpad (LaunchLab platform)', c.pad], ['Holders\' fee vault', p && p.exists ? p.vault : null], ['$AURA mint', c.mint], ['Payout wallet', c.payout || (p && p.exists ? p.claimWallet : null)], ['Every Aura transaction is tagged with', c.tag],
  ];
  $('#proofs').innerHTML = rows.map(([k, v]) => `<div class="card pf rv in"><div style="min-width:0"><span>${esc(k)}</span><b>${v ? esc(v) : '<span class="faint">set at launch</span>'}</b></div>${v ? `<a class="btn btn-g btn-s" href="${solscan(v, 'account')}" target="_blank" rel="noopener">Solscan ↗</a>` : ''}</div>`).join('');
  if (p && p.exists) { PAD = p; rate(); }
}

// ---------------------------------------------------------------- faq
const FAQ = [
  ['What is Aura?', 'A launchpad on Raydium LaunchLab. Every coin launched here charges a fee on every trade, split in two: half to the coin\'s creator, half to Aura, which pays it out to $AURA holders every hour.'],
  ['Why does it keep paying after a coin graduates?', 'When a coin reaches 85 SOL it moves to a Raydium pool and its liquidity is locked. The lock keeps earning pool fees for as long as the coin trades: half for the creator, half for Aura. Most launchpads stop earning for their holders at graduation.'],
  ['How do I get paid?', 'Hold $AURA in a normal wallet. Each round snapshots every balance and sends SOL to every real holder by share. There is nothing to claim and nothing to stake.'],
  ['Who counts as a real holder?', 'Any wallet that can sign. Pools, the bonding curve and other program accounts are skipped, and so is the payout wallet. Everyone else is paid pro rata.'],
  ['Can the split be changed?', 'The fee rates and the graduation split are written into Aura\'s launchpad account on Raydium when it is created, and every coin launched on it inherits them. Anyone can read them on-chain.'],
  ['Does Aura hold my keys?', 'No. Every launch, trade and claim is built on the server and signed in your own wallet. The server never sees a private key.'],
  ['Is Aura part of Raydium?', 'No. Aura is independent. It is built on Raydium\'s public LaunchLab program and routes trades through Jupiter.'],
  ['What are the risks?', 'Memecoins are volatile and most go to zero. Payouts depend on trading volume: no volume, no fees. Hourly payouts are sent by Aura\'s payout wallet, so they depend on Aura running its rounds. Nothing here is financial advice.'],
];
$('#faqs').innerHTML = FAQ.map(([q, a]) => `<div class="q"><button type="button"><span>${esc(q)}</span><i></i></button><div class="a"><div><p>${esc(a)}</p></div></div></div>`).join('');
$('#faqs').addEventListener('click', e => { const b = e.target.closest('.q > button'); if (b) b.parentElement.classList.toggle('on'); });

// ---------------------------------------------------------------- closing: rings closing in on the word
stage($('#endCv'), (g, w, h, t) => {
  const cx = w / 2, cy = h / 2;
  for (let i = 0; i < 26; i++) { const k = (i / 26 + t * .05) % 1, r = (1 - k) * Math.max(w, h) * .7 + 40, a = Math.sin(Math.PI * k) * .22; g.strokeStyle = `rgba(106,211,255,${a})`; g.lineWidth = 1; g.beginPath(); g.ellipse(cx, cy, r, r * .45, 0, 0, 6.29); g.stroke(); }
}, { ms: 30 });

loadStats(); loadCoins(); loadRounds(); loadProof();
setInterval(() => { if (!document.hidden) { loadStats(); loadCoins(); } }, 30000);

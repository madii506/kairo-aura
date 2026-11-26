// Aura shared: helpers, the API, the wallet, the header, the field behind every page, reveals.
export const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
export const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const DPR = Math.min(2, devicePixelRatio || 1);
export const SOL = 'So11111111111111111111111111111111111111112';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const short = (a, n = 4) => a ? a.slice(0, n) + '…' + a.slice(-n) : '';
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const usd = x => x == null || !isFinite(x) ? '—' : x >= 1e6 ? '$' + (x / 1e6).toFixed(2) + 'M' : x >= 1e3 ? '$' + (x / 1e3).toFixed(1) + 'K' : '$' + (+x).toFixed(x >= 1 ? 2 : 4);
export const sol = (x, d = 3) => x == null || !isFinite(x) ? '—' : (+x).toLocaleString('en-US', { maximumFractionDigits: d }) + ' SOL';
export const num = (x, d = 2) => x == null || !isFinite(x) ? '—' : (+x).toLocaleString('en-US', { maximumFractionDigits: d });
export const ago = t => { if (!t) return '—'; const s = Date.now() / 1000 - t; return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : Math.floor(s / 86400) + 'd ago'; };
export const solscan = (x, kind = 'tx') => `https://solscan.io/${kind}/${x}`;
export const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const PLAN = { side: 0.5 }; // the planned fee per side, shown as "planned" until the launchpad exists on-chain

export async function api(a, q = '', ms = 15000) {
  const r = await fetch('/api/aura?a=' + a + (q ? '&' + q : ''), { signal: AbortSignal.timeout(ms) });
  const j = await r.json().catch(() => ({ error: 'the server sent something unreadable' }));
  if (!r.ok || j.error) throw new Error(j.error || r.statusText); return j;
}
export async function post(a, b, ms = 45000) {
  const r = await fetch('/api/aura?a=' + a, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b), signal: AbortSignal.timeout(ms) });
  const j = await r.json().catch(() => ({ error: 'the server sent something unreadable' }));
  if (!r.ok || j.error) throw new Error(j.error || r.statusText); return j;
}

export function toast(m) { let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.append(t); } t.innerHTML = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 4600); }
export function copy(text, what = 'Copied') { navigator.clipboard.writeText(text).then(() => toast(what)).catch(() => toast('Copy failed')); }

// ---------------------------------------------------------------- the signer, loaded only when a transaction needs it
let w3 = null;
export const web3 = () => w3 || (w3 = new Promise((ok, no) => { if (window.solanaWeb3) return ok(window.solanaWeb3); const s = document.createElement('script'); s.src = '/assets/web3.min.js'; s.onload = () => ok(window.solanaWeb3); s.onerror = () => no(new Error('could not load the signer')); document.head.append(s); }));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64 = u => { let s = ''; u.forEach(c => s += String.fromCharCode(c)); return btoa(s); };

// ---------------------------------------------------------------- the wallet
const LIST = () => [
  ['Phantom', window.phantom && window.phantom.solana, 'https://phantom.app'],
  ['Solflare', window.solflare && window.solflare.isSolflare ? window.solflare : null, 'https://solflare.com'],
  ['Backpack', window.backpack, 'https://backpack.app'],
];
export const W = { pk: null, p: null, name: '', subs: [] };
export const onWallet = fn => { W.subs.push(fn); fn(W.pk); };
const emit = () => { W.subs.forEach(f => { try { f(W.pk); } catch { } }); paintChip(); };
async function useProvider(name, p, silent) {
  const r = await p.connect(silent ? { onlyIfTrusted: true } : undefined);
  const key = (r && r.publicKey) || p.publicKey; if (!key) throw new Error('no account');
  W.pk = key.toString(); W.p = p; W.name = name; try { localStorage.setItem('aura:w', name); } catch { }
  p.on && p.on('accountChanged', k => { if (k) { W.pk = k.toString(); emit(); } else disconnect(); });
  emit();
}
export function connect() {
  const m = $('#wmodal'); if (!m) return; const L = LIST();
  $('.wl', m).innerHTML = L.map(([n, p, url]) => p ? `<button data-w="${n}"><img src="/assets/img/w-${n.toLowerCase()}.svg" alt="">${n}<small>detected</small></button>` : `<button data-url="${url}"><img src="/assets/img/w-${n.toLowerCase()}.svg" alt="">${n}<small>install</small></button>`).join('');
  m.classList.add('on');
}
export function disconnect() { try { W.p && W.p.disconnect && W.p.disconnect(); } catch { } W.pk = null; W.p = null; try { localStorage.removeItem('aura:w'); } catch { } emit(); }
function paintChip() { const b = $('#wbtn'); if (!b) return; b.classList.toggle('on', !!W.pk); $('.t', b).textContent = W.pk ? short(W.pk) : 'Connect'; }
function walletInit() {
  const m = document.createElement('div'); m.className = 'modal'; m.id = 'wmodal';
  m.innerHTML = '<div class="box"><h3>Connect a wallet</h3><p class="dim" style="margin:6px 0 0;font-size:14.5px">It signs your launches, trades and claims. Aura never sees a key.</p><div class="wl"></div><button class="btn btn-g btn-s" style="margin-top:16px;width:100%" data-close>Not now</button></div>';
  document.body.append(m);
  m.addEventListener('click', async e => {
    if (e.target === m || e.target.closest('[data-close]')) return m.classList.remove('on');
    const b = e.target.closest('button[data-w],button[data-url]'); if (!b) return;
    if (b.dataset.url) return window.open(b.dataset.url, '_blank', 'noopener');
    const [n, p] = LIST().find(x => x[0] === b.dataset.w) || [];
    try { await useProvider(n, p); m.classList.remove('on'); toast('Connected ' + short(W.pk)); } catch (er) { toast('Not connected: ' + esc(er.message || 'refused')); }
  });
  const btn = $('#wbtn'); let armed = 0; if (btn) btn.addEventListener('click', () => { if (!W.pk) return connect(); if (Date.now() - armed < 3000) { disconnect(); toast('Disconnected'); return; } armed = Date.now(); toast('Tap the wallet button again to disconnect ' + short(W.pk)); });
  let pref = null; try { pref = localStorage.getItem('aura:w'); } catch { }
  const hit = pref && LIST().find(x => x[0] === pref && x[1]); if (hit) useProvider(hit[0], hit[1], true).catch(() => { });
  paintChip();
}
// sign every transaction in the wallet, then send them in order through the server
export async function signSend(txsB64, onStep) {
  if (!W.p) throw new Error('connect a wallet first');
  const S = await web3();
  const list = txsB64.map(t => { const raw = unb64(t); try { return S.VersionedTransaction.deserialize(raw); } catch { return S.Transaction.from(raw); } });
  onStep && onStep('Approve in ' + W.name + '…');
  const signed = W.p.signAllTransactions ? await W.p.signAllTransactions(list) : [await W.p.signTransaction(list[0])];
  onStep && onStep('Sending to Solana…');
  const ser = signed.map(t => b64(t.serialize()));
  return post('send', { txs: ser }, 120000);
}

// ---------------------------------------------------------------- the field: rings of light that drift with the page
function field() {
  const c = $('#field'); if (!c) return; const g = c.getContext('2d'); let w, h, t0 = performance.now(), mx = .5, my = .4, sy = 0;
  const size = () => { w = innerWidth; h = innerHeight; c.width = w * DPR; c.height = h * DPR; g.setTransform(DPR, 0, 0, DPR, 0, 0); };
  size(); addEventListener('resize', size);
  addEventListener('pointermove', e => { mx = e.clientX / w; my = e.clientY / h; }, { passive: true });
  addEventListener('scroll', () => { sy = scrollY; }, { passive: true });
  const N = innerWidth < 700 ? 18 : 30;
  const stars = Array.from({ length: innerWidth < 700 ? 60 : 130 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.2 + .2, p: Math.random() * 6.28, s: .2 + Math.random() * .8 }));
  let fx = .5, fy = .4, last = 0;
  function frame(now) {
    requestAnimationFrame(frame); if (document.hidden || now - last < 33) return; last = now;
    const t = RM ? 4 : (now - t0) / 1000;
    fx += ((.5 + (mx - .5) * .12) - fx) * .04; fy += ((.42 + (my - .5) * .08) - fy) * .04;
    g.clearRect(0, 0, w, h);
    const bg = g.createRadialGradient(w * fx, h * fy, 0, w * fx, h * fy, Math.max(w, h) * .9);
    bg.addColorStop(0, '#0b1c38'); bg.addColorStop(.45, '#060e20'); bg.addColorStop(1, '#03070f');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (const s of stars) { const a = .15 + .35 * (.5 + .5 * Math.sin(t * s.s + s.p)); g.fillStyle = `rgba(190,230,255,${a})`; g.beginPath(); g.arc(s.x * w, ((s.y * h - sy * .05 * s.s) % h + h) % h, s.r, 0, 6.29); g.fill(); }
    const cx = w * fx, cy = h * fy - sy * .08, R = Math.max(w, h);
    g.lineWidth = 1;
    for (let i = 0; i < N; i++) {
      const k = i / N, br = (k + (t * .018)) % 1, r = 40 + br * R * .95;
      const a = Math.pow(1 - br, 1.6) * (i % 6 === 0 ? .30 : .12);
      g.strokeStyle = `rgba(106,211,255,${a})`;
      g.beginPath(); g.ellipse(cx, cy, r * 1.35, r * .62, 0, 0, 6.29); g.stroke();
    }
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- reveals, split text, card spotlights, header state
export function splitText(el) {
  if (!el || el.dataset.split) return; el.dataset.split = 1;
  const walk = n => { [...n.childNodes].forEach(ch => {
    if (ch.nodeType === 3) { const f = document.createDocumentFragment(); ch.textContent.split(/(\s+)/).forEach(word => { if (!word) return; if (/^\s+$/.test(word)) return f.append(word); const wv = document.createElement('span'); wv.style.display = 'inline-block'; wv.style.whiteSpace = 'nowrap'; [...word].forEach(c => { const s = document.createElement('span'); s.className = 'ch'; s.textContent = c; wv.append(s); }); f.append(wv); }); ch.replaceWith(f); }
    else if (ch.nodeType === 1 && ch.tagName !== 'BR') walk(ch); }); };
  walk(el); $$('.ch', el).forEach((s, i) => s.style.transitionDelay = (i * .022) + 's');
}
export function reveals() {
  const go = () => { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' }); $$('.rv,.split').forEach(el => io.observe(el)); };
  // while the intro plays, the page waits to make its entrance until the camera comes through
  if (document.documentElement.classList.contains('intro') && !window.__auraIn) { let on = false; const f = () => { if (!on) { on = true; go(); } }; addEventListener('aura:enter', f, { once: true }); setTimeout(f, 12000); } else go();
}
// cards lean toward the pointer and the main buttons follow it a little
function motion() {
  if (RM || !matchMedia('(pointer:fine)').matches) return;
  let cur = null; const rest = el => { el.style.transform = ''; el.style.transition = ''; };
  document.addEventListener('pointermove', e => {
    const el = e.target.closest && e.target.closest('.coin,.stat,.rail4,.trio>.card,.preview,.idle,.lv,.stepc');
    if (cur && cur !== el) rest(cur); cur = el;
    if (!el || (el.classList.contains('rv') && !el.classList.contains('in')) || el.querySelector('input,select,textarea')) return;
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    el.style.transition = 'transform .25s cubic-bezier(.2,.8,.2,1)';
    el.style.transform = `perspective(900px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg) translateY(-3px)`;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { if (cur) rest(cur); cur = null; });
  $$('.btn-p').forEach(b => { b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.translate = `${(((e.clientX - r.left) / r.width) - .5) * 10}px ${(((e.clientY - r.top) / r.height) - .5) * 8}px`; }); b.addEventListener('pointerleave', () => { b.style.translate = ''; }); });
}
export function spots() {
  $$('.spot').forEach(el => el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); el.style.setProperty('--mx', (e.clientX - r.left) + 'px'); el.style.setProperty('--my', (e.clientY - r.top) + 'px'); }));
}
export function countTo(el, to, fmt = v => num(v, 0), ms = 1400) {
  if (!el) return; if (to == null || !isFinite(to)) { el.textContent = '—'; return; }
  if (RM) { el.textContent = fmt(to); return; }
  const from = +(el.dataset.v || 0), t0 = performance.now(); el.dataset.v = to;
  const step = now => { const u = clamp((now - t0) / ms), e = 1 - Math.pow(1 - u, 3); el.textContent = fmt(from + (to - from) * e); if (u < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
export function mark(bg = '#6ad3ff', fg = '#07142e', id = 'm') {
  return `<svg viewBox="0 0 1000 1000" aria-hidden="true"><defs><mask id="${id}"><rect width="1000" height="1000" fill="#fff"/><rect y="520" width="1000" height="30" fill="#000"/></mask></defs><circle cx="500" cy="500" r="500" fill="${bg}"/><path d="M268 734 L400 734 L500 454 L600 734 L732 734 L534 286 L466 286 Z" fill="${fg}" stroke="${fg}" stroke-width="18" stroke-linejoin="round" mask="url(#${id})"/></svg>`;
}

// a coin card: the home page stream and the coins page
export const ringSvg = p => { const r = 15, c = 2 * Math.PI * r, v = clamp((p || 0) / 100); return `<svg class="ring" viewBox="0 0 38 38"><circle cx="19" cy="19" r="${r}" fill="none" stroke="rgba(140,200,255,.15)" stroke-width="3"/><circle cx="19" cy="19" r="${r}" fill="none" stroke="#6ad3ff" stroke-width="3" stroke-linecap="round" stroke-dasharray="${c * v} ${c}" transform="rotate(-90 19 19)"/></svg>`; };
export const coinCard = c => `<a class="coin spot" href="/coin#${esc(c.mint)}"><span class="im" style="background-image:url('${esc(c.image || '')}')"></span><span style="min-width:0"><b>${esc(c.name || c.symbol)}</b><small>$${esc(c.symbol || '?')} · ${c.created ? ago(c.created / (c.created > 1e12 ? 1000 : 1)) : ''}</small></span><span class="r"><b>${usd(c.mcapUsd)}</b><small>${c.graduated ? 'graduated' : Math.round(c.progress || 0) + '% to grad'}</small></span>${c.graduated ? '' : ringSvg(c.progress)}</a>`;

export function boot() {
  field(); walletInit(); reveals(); spots(); motion();
  const top = $('.top'), prog = $('.prog');
  const onS = () => { top && top.classList.toggle('solid', scrollY > 20); if (prog) prog.style.setProperty('--p', clamp(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)).toFixed(4)); };
  addEventListener('scroll', onS, { passive: true }); onS();
  const path = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  $$('.nav a,.sheet a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === path));
  const sh = $('.sheet'), mb = $('.menu'); if (mb && sh) { mb.addEventListener('click', () => sh.classList.add('on')); $('.x', sh).addEventListener('click', () => sh.classList.remove('on')); $$('a', sh).forEach(a => a.addEventListener('click', () => sh.classList.remove('on'))); }
  const cur = $('.cursor'); if (cur && !RM && matchMedia('(pointer:fine)').matches) addEventListener('pointermove', e => { cur.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, { passive: true }); else if (cur) cur.remove();
  $$('[data-copy]').forEach(b => b.addEventListener('click', () => copy(b.dataset.copy, b.dataset.what || 'Copied')));
}

// aura app pages: launch, coins, coin, rewards, docs, console. One module; the page is picked from <body data-page>.
import { $, $$, esc, short, clamp, sol, num, ago, solscan, B58, SOL, api, post, toast, copy, W, onWallet, connect, signSend, splitText, boot, countTo, coinCard } from './core.js?v=1';

$$('.split').forEach(splitText);
boot();
const page = document.body.dataset.page;
const say = (el, m, kind = '') => { if (!el) return; el.className = 'msg' + (kind ? ' ' + kind : ''); el.innerHTML = m; };
const busy = (b, on, label) => { if (!b) return; b.classList.toggle('busy', on); b.disabled = on; if (label != null) b.textContent = label; };
const txLink = sig => sig ? `<a class="sky" href="${solscan(sig)}" target="_blank" rel="noopener">${short(sig, 6)} ↗</a>` : '';
const val = id => +String($('#' + id).value || '').replace(',', '.').trim();
let cfgP = null; const config = () => cfgP || (cfgP = api('config').catch(() => ({})));
document.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) copy(b.dataset.c, 'Address copied'); });
const stagger = root => $$('.coin', root).forEach((el, i) => el.style.animationDelay = Math.min(i, 14) * 45 + 'ms');

// ---------------------------------------------------------------- launch
function launch() {
  const go = $('#lGo'), msg = $('#lMsg'); let img = '1', open = false;
  $('#lPres').innerHTML = [1, 2, 3, 4, 5, 6].map(i => `<button type="button" data-i="${i}" aria-label="Image ${i}" class="${i === 1 ? 'on' : ''}" style="background-image:url('/coins/${i}.png')"></button>`).join('');
  const link = () => { const v = $('#lImg').value.trim(); return /^https:\/\/[^\s"'<>()]{6,150}$/.test(v) ? v : null; };
  const paint = () => {
    const n = $('#lName').value.trim(), s = $('#lSym').value.trim();
    $('#pvName').textContent = n || 'Your coin'; $('#pvSym').textContent = '$' + (s || 'TICKER');
    $('#pvIm').style.backgroundImage = `url("${link() || '/coins/' + img + '.png'}")`;
  };
  $('#lPres').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b) return; img = b.dataset.i; $('#lImg').value = ''; $$('#lPres button').forEach(x => x.classList.toggle('on', x === b)); paint(); });
  $('#lSym').addEventListener('input', e => { const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10); if (v !== e.target.value) e.target.value = v; });
  $('#lX').addEventListener('input', e => { const v = e.target.value.replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, ''); if (v !== e.target.value) e.target.value = v; });
  $('#lImg').addEventListener('input', () => { if (link()) $$('#lPres button').forEach(x => x.classList.remove('on')); else $$('#lPres button').forEach(x => x.classList.toggle('on', x.dataset.i === img)); });
  ['lName', 'lSym', 'lImg'].forEach(id => $('#' + id).addEventListener('input', paint)); paint();
  const label = () => { go.disabled = !open; go.textContent = !open ? 'Opens at launch' : W.pk ? 'Launch' : 'Connect a wallet'; };
  onWallet(label);
  config().then(async c => {
    if (!c.pad) { label(); say(msg, 'Aura’s launchpad opens at launch. The form is ready for it.'); return; }
    try {
      const p = await api('pad'); if (!p.exists) { say(msg, 'Aura’s launchpad is not on-chain yet.'); return; }
      open = true; label(); say(msg, '');
      $('#lFee').textContent = `${num(p.creatorFeePct, 3)}% + ${num(p.feePct, 3)}%`; $('#lRate').textContent = 'Live from Aura’s launchpad on Raydium.';
      $('#lLp').textContent = p.lp.burn ? `${num(p.lp.burn, 1)}% burned, the rest locked and split` : 'locked, half yours';
    } catch (e) { say(msg, 'Could not read Aura’s launchpad: ' + esc(e.message), 'err'); }
  });
  $('#lf').addEventListener('submit', async e => {
    e.preventDefault(); if (!open) return; if (!W.pk) return connect();
    const name = $('#lName').value.trim(), symbol = $('#lSym').value.trim(), buy = val('lBuy') || 0;
    if (name.length < 2) return say(msg, 'Give your coin a name.', 'err');
    if (symbol.length < 2) return say(msg, 'Give it a ticker, 2 to 10 letters.', 'err');
    if ($('#lImg').value.trim() && !link()) return say(msg, 'An image link has to start with https://', 'err');
    if (!(buy >= 0) || buy > 20) return say(msg, 'The first buy is 0 to 20 SOL.', 'err');
    busy(go, true, 'Building…');
    try {
      const r = await post('buildLaunch', { wallet: W.pk, name, symbol, image: link() || img, x: $('#lX').value.trim(), buySol: buy });
      const s = await signSend(r.txs, t => say(msg, t));
      say(msg, `Launched. $${esc(symbol)} is live on the curve. ${txLink(s.sigs[s.sigs.length - 1])}`, 'ok');
      setTimeout(() => { location.href = '/coin#' + r.mint; }, 2200);
    } catch (er) { say(msg, esc(er.message || 'Something went wrong'), 'err'); }
    busy(go, false); label();
  });
}

// ---------------------------------------------------------------- coins
function coins() {
  const grid = $('#cGrid'); let all = null, sort = 'new', kind = 'all';
  const draw = () => {
    if (!all) return; const q = $('#cQ').value.trim().toLowerCase();
    const key = { new: c => +c.created || 0, vol: c => +c.volumeUsd || 0, mcap: c => +c.mcapUsd || 0 }[sort];
    const L = all.filter(c => (kind === 'all' || (kind === 'grad') === !!c.graduated) && (!q || [c.name, c.symbol, c.mint].some(v => String(v || '').toLowerCase().includes(q)))).sort((a, b) => key(b) - key(a));
    grid.innerHTML = L.length ? L.map(coinCard).join('') : all.length ? '<div class="empty"><b>Nothing matches.</b>Try another name or filter.</div>' : '<div class="empty"><b>No launches yet.</b>The first coin launched on Aura starts the stream. <a class="sky" href="/launch">Launch it</a>.</div>';
    stagger(grid);
  };
  const load = async () => {
    try {
      const j = await api('coins');
      if (!j.open) { grid.innerHTML = '<div class="empty"><b>The launchpad opens at launch.</b>Every coin launched on Aura shows up here, live from Raydium.</div>'; return; }
      all = j.coins; draw();
    } catch (e) { if (!all) grid.innerHTML = `<div class="empty"><b>Raydium’s launch index is not answering.</b>${esc(e.message)}. It retries on its own.</div>`; }
  };
  const seg = (id, set) => $('#' + id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; set(b); $$('#' + id + ' button').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  seg('cSort', b => sort = b.dataset.s); seg('cKind', b => kind = b.dataset.k);
  $('#cQ').addEventListener('input', draw);
  load(); setInterval(load, 30000);
}

// ---------------------------------------------------------------- one coin: its curve, its split, a trade box
function coin() {
  const head = $('#cHead'), go = $('#tGo'), tmsg = $('#tMsg'), mint = decodeURIComponent(location.hash.slice(1)).trim();
  addEventListener('hashchange', () => location.reload());
  let meta = null, st = null, note = '', side = 'buy', q = null, qT = 0, qSeq = 0, bal = { sol: null, tok: null, dec: 6 };
  if (!B58.test(mint)) {
    head.innerHTML = '<div class="empty" style="border:0;padding:30px 10px"><b>No coin picked.</b>Open one from <a class="sky" href="/coins">the coins page</a>.</div>';
    go.textContent = 'Pick a coin first'; go.disabled = true; $('#tAmt').disabled = true; return;
  }
  const tick = () => meta && meta.symbol ? meta.symbol : 'tokens';
  const drawHead = () => {
    const m = meta || {};
    head.innerHTML = `<div class="chead"><span class="im" style="background-image:url('${esc(m.image || '/assets/img/icon.png')}')"></span><div style="min-width:0"><h1>${esc(m.name || short(mint, 6))}</h1><div class="mono dim" style="margin-top:6px">${m.symbol ? '$' + esc(m.symbol) + ' · ' : ''}${short(mint, 6)}</div></div></div>
      <div class="links"><button class="btn btn-g btn-s" data-c="${mint}">Copy address</button><a class="btn btn-g btn-s" href="${solscan(mint, 'token')}" target="_blank" rel="noopener">Solscan ↗</a><a class="btn btn-g btn-s" href="https://raydium.io/launchpad/token/?mint=${mint}" target="_blank" rel="noopener">Raydium ↗</a></div>${note}`;
    $('#tUnit').textContent = side === 'buy' ? 'SOL' : tick();
  };
  const claimBtn = () => $('#cClaim').classList.toggle('hide', !(W.pk && st && st.creator === W.pk));
  const goLabel = () => { const t = meta && meta.symbol ? ' $' + meta.symbol : ''; go.textContent = !W.pk ? 'Connect a wallet' : (side === 'buy' ? 'Buy' : 'Sell') + t; };
  const drawBal = () => { $('#tBal').textContent = !W.pk ? '—' : side === 'buy' ? sol(bal.sol, 4) : bal.tok == null ? '—' : num(bal.tok, 2) + ' ' + tick(); };
  const loadMeta = async () => { try { const j = await api('coins'); meta = (j.coins || []).find(c => c.mint === mint) || meta; } catch { } drawHead(); goLabel(); };
  const loadState = async () => {
    try {
      st = await api('coin', 'mint=' + mint);
      if (!st.exists) { $('#cStatus').textContent = 'not on LaunchLab'; $('#cProgTxt').textContent = 'This address has no LaunchLab pool.'; return; }
      const p = clamp(st.progress) * 100;
      $('#cProg').style.setProperty('--w', (st.graduated ? 100 : p).toFixed(1) + '%');
      $('#cProgTxt').textContent = st.graduated ? 'Graduated to a Raydium pool. Its locked liquidity keeps paying both halves.' : `${num(p, 1)}% of the way to ${num(st.raiseSol, 0)} SOL.`;
      $('#cRaised').textContent = `${num(st.raisedSol, 2)} / ${num(st.raiseSol, 0)} SOL`;
      $('#cPrice').textContent = `${num(st.priceSol * 1e6, 4)} SOL per 1M`;
      $('#cMcap').textContent = sol(st.mcapSol, 1);
      $('#cStatus').textContent = st.graduated ? 'graduated' : 'on the curve';
      claimBtn();
      const c = await config();
      if (c.pad && st.pad !== c.pad && !note) { note = '<div class="coinnote">This coin was launched on a different LaunchLab launchpad, so Aura’s split does not apply to it.</div>'; drawHead(); }
    } catch (e) { $('#cProgTxt').textContent = 'The chain is not answering right now. It retries on its own.'; }
  };
  const loadBal = async () => {
    if (!W.pk) { bal = { sol: null, tok: null, dec: 6 }; drawBal(); return; }
    try { const j = await api('wallet', 'addr=' + W.pk); const t = j.tokens.find(x => x.mint === mint); bal = { sol: j.sol, tok: t ? t.amount : 0, dec: t ? t.decimals : 6 }; } catch { }
    drawBal();
  };
  const clearQuote = () => { q = null; $('#qOut').textContent = '—'; $('#qImp').textContent = '—'; };
  async function getQuote() {
    const v = val('tAmt'); clearQuote(); if (!(v > 0)) return;
    const amt = Math.round(side === 'buy' ? v * 1e9 : v * 10 ** bal.dec), seq = ++qSeq; $('#qOut').textContent = 'quoting…';
    try {
      const j = await api('quote', `in=${side === 'buy' ? SOL : mint}&out=${side === 'buy' ? mint : SOL}&amt=${amt}&slip=300`); if (seq !== qSeq) return; q = j;
      $('#qOut').textContent = side === 'buy' ? num(+j.outAmount / 10 ** bal.dec, 2) + ' ' + tick() : num(+j.outAmount / 1e9, 5) + ' SOL';
      $('#qImp').textContent = num(+j.priceImpactPct * 100, 2) + '%';
    } catch (e) { if (seq !== qSeq) return; clearQuote(); say(tmsg, 'No route yet: ' + esc(e.message), 'err'); }
  }
  const quoteSoon = () => { clearTimeout(qT); qT = setTimeout(getQuote, 380); };
  $('#tSide').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; side = b.dataset.s;
    $$('#tSide button').forEach(x => x.classList.toggle('on', x === b));
    $('#tLbl').textContent = side === 'buy' ? 'Spend' : 'Sell'; $('#tUnit').textContent = side === 'buy' ? 'SOL' : tick();
    say(tmsg, ''); goLabel(); drawBal(); quoteSoon();
  });
  $('#tAmt').addEventListener('input', () => { say(tmsg, ''); quoteSoon(); });
  $('#tf').addEventListener('submit', async e => {
    e.preventDefault(); if (!W.pk) return connect();
    if (!q) { await getQuote(); if (!q) return say(tmsg, tmsg.textContent || 'Enter an amount first.', 'err'); }
    busy(go, true, 'Building…');
    try {
      const r = await post('swap', { wallet: W.pk, quote: q }); const s = await signSend([r.tx], t => say(tmsg, t));
      say(tmsg, 'Done. ' + txLink(s.sigs[0]), 'ok'); $('#tAmt').value = ''; clearQuote(); setTimeout(() => { loadBal(); loadState(); }, 1500);
    } catch (er) { say(tmsg, esc(er.message), 'err'); }
    busy(go, false); goLabel();
  });
  $('#cClaim').addEventListener('click', async () => {
    const b = $('#cClaim'), m = $('#cClaimMsg'); busy(b, true, 'Building…');
    try { const r = await post('claimCreator', { wallet: W.pk }); const s = await signSend(r.txs, t => say(m, t)); say(m, 'Claimed to your wallet. ' + txLink(s.sigs[s.sigs.length - 1]), 'ok'); }
    catch (er) { say(m, esc(er.message), 'err'); }
    busy(b, false, 'Claim my creator fees');
  });
  drawHead(); onWallet(() => { goLabel(); loadBal(); claimBtn(); });
  loadMeta(); loadState(); setInterval(loadState, 20000);
}

// ---------------------------------------------------------------- rewards: the vault, the rounds, the holders, your share
function rewards() {
  const loadStats = async () => {
    try {
      const s = await api('stats');
      countTo($('#rVault'), s.pad ? s.pad.unclaimedSol : null, v => num(v, 4) + ' SOL');
      countTo($('#rPaid'), s.paid ? s.paid.sol : null, v => num(v, 4) + ' SOL');
      countTo($('#rRounds'), s.paid ? s.paid.rounds : null);
      countTo($('#rHolders'), s.aura ? s.aura.holders : null);
      $('#rLast').textContent = s.paid ? (s.paid.last ? 'last ' + ago(s.paid.last) : 'none yet') : '—';
      if (!s.open) $('#rVault').nextElementSibling.textContent = 'opens at launch';
    } catch { }
  };
  const loadRounds = async () => {
    const el = $('#rList');
    try {
      const j = await api('rounds');
      el.innerHTML = j.rounds.length ? '<div class="lrow h"><span>Round</span><span>Paid</span><span>Holders</span><span>Proof</span></div>' + j.rounds.map(r => `<div class="lrow"><span>${r.time ? new Date(r.time * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : esc(r.round)}</span><span class="mono">${num(r.sol, 4)} SOL</span><span class="mono">${num(r.holders, 0)}</span><span>${txLink(r.txs[0])}${r.txs.length > 1 ? ' <span class="faint">+' + (r.txs.length - 1) + '</span>' : ''}</span></div>`).join('') : '<div class="dim">No payout rounds yet. The first one goes out in the first hour after launch.</div>';
    } catch (e) { el.innerHTML = `<div class="dim">The chain is not answering right now: ${esc(e.message)}. It retries on its own.</div>`; }
  };
  const loadHolders = async () => {
    const el = $('#hList');
    try {
      const h = await api('holders');
      if (!h.pinned) { el.innerHTML = '<div class="dim">The holder list appears the moment $AURA is live.</div>'; return; }
      $('#hNote').textContent = `${num(h.count, 0)} real holders${h.full ? '' : ', largest accounts only'}. Pools and programs are left out.`;
      el.innerHTML = h.top.length ? h.top.map((x, i) => `<div class="trow"><span class="mono faint">${i + 1}</span><a class="mono" href="${solscan(x.owner, 'account')}" target="_blank" rel="noopener">${short(x.owner, 5)}</a><b>${num(x.sharePct, 3)}%</b></div>`).join('') : '<div class="dim">No holders yet.</div>';
    } catch (e) { el.innerHTML = `<div class="dim">The chain is not answering right now: ${esc(e.message)}.</div>`; }
  };
  const mBtn = $('#mBtn');
  const loadMe = async () => {
    if (!W.pk) { ['mBal', 'mShare', 'mGot', 'mLast'].forEach(i => $('#' + i).textContent = '—'); mBtn.textContent = 'Connect a wallet'; return; }
    mBtn.textContent = 'Refresh';
    try {
      const m = await api('me', 'wallet=' + W.pk);
      $('#mBal').textContent = m.aura == null ? 'opens at launch' : num(m.aura, 0) + ' $AURA';
      $('#mShare').textContent = m.sharePct == null ? '—' : num(m.sharePct, 4) + '%';
      $('#mGot').textContent = m.received ? sol(m.received.sol, 4) : '—';
      $('#mLast').textContent = m.received && m.received.last ? ago(m.received.last) : 'not yet';
    } catch (e) { toast('Could not read your wallet: ' + esc(e.message)); }
  };
  mBtn.addEventListener('click', () => W.pk ? loadMe() : connect());
  onWallet(loadMe);
  const all = () => { loadStats(); loadRounds(); loadHolders(); }; all(); setInterval(all, 30000);
}

// ---------------------------------------------------------------- docs: the contents follow the reading
function docs() {
  const links = $$('#toc a'), hs = links.map(a => $(a.getAttribute('href'))).filter(Boolean);
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-15% 0px -75% 0px' });
  hs.forEach(h => io.observe(h));
}

// ---------------------------------------------------------------- console: everything the operator signs
function consolePage() {
  const padBtn = $('#oPad'), payBtn = $('#oPay'); let off = 0, round = null;
  const load = async () => {
    const c = await config();
    $('#oPinned').innerHTML = c.pad ? `pad ${short(c.pad, 5)}${c.mint ? ' · mint ' + short(c.mint, 5) : ''}${c.payout ? ' · payout ' + short(c.payout, 5) : ''}` : 'nothing yet';
    if (!W.pk) { $('#oMine').textContent = 'connect to check'; $('#oVault').textContent = '—'; padBtn.disabled = false; padBtn.textContent = 'Create the launchpad'; return; }
    try {
      const mine = await api('pad', 'admin=' + W.pk);
      $('#oMine').innerHTML = mine.exists ? `<button class="lnk mono" data-c="${mine.id}">${short(mine.id, 6)} · copy</button>` : 'none yet';
      $('#oVault').textContent = mine.exists ? sol(mine.unclaimedSol, 4) : '—';
      padBtn.disabled = !!mine.exists; padBtn.textContent = mine.exists ? 'Already created' : 'Create the launchpad';
    } catch (e) { $('#oMine').textContent = 'could not read: ' + e.message; }
  };
  const run = async (btn, m, label, fn) => {
    if (!W.pk) return connect(); busy(btn, true, 'Building…');
    try { await fn(); } catch (er) { say(m, esc(er.message), 'err'); }
    busy(btn, false, typeof label === 'function' ? label() : label); load();
  };
  padBtn.addEventListener('click', () => {
    const m = $('#oPadMsg'), side = val('oSide'), burn = val('oBurn');
    if (!(side >= 0 && side <= 2.5)) return say(m, 'Fee per side is 0 to 2.5%.', 'err');
    if (!(burn >= 0 && burn <= 100)) return say(m, 'The burn is 0 to 100%.', 'err');
    run(padBtn, m, 'Create the launchpad', async () => {
      const r = await post('buildPad', { wallet: W.pk, sidePct: side, burnPct: burn }); const s = await signSend(r.txs, t => say(m, t));
      say(m, `Created: <button class="lnk mono" data-c="${r.pad}">${short(r.pad, 6)} · copy</button>. Pin it as AURA_PAD. ${txLink(s.sigs[s.sigs.length - 1])}`, 'ok');
    });
  });
  $('#oClaim').addEventListener('click', () => {
    const m = $('#oClaimMsg');
    run($('#oClaim'), m, 'Claim', async () => { const r = await post('claim', { wallet: W.pk }); const s = await signSend(r.txs, t => say(m, t)); say(m, 'Claimed to this wallet. ' + txLink(s.sigs[s.sigs.length - 1]), 'ok'); });
  });
  payBtn.addEventListener('click', () => {
    const m = $('#oPayMsg'), amount = val('oSol'), min = val('oMin') || 0.0001;
    if (!(amount > 0)) return say(m, 'Enter the SOL to pay out.', 'err');
    run(payBtn, m, () => off ? 'Send the next batch' : 'Build and send a batch', async () => {
      const r = await post('buildPayout', { wallet: W.pk, sol: amount, minSol: min, offset: off, round: round || undefined }, 90000);
      if (!r.txs.length) { off = r.next || 0; round = r.next != null ? r.round : null; return say(m, 'Nobody in this batch can be paid yet.' + (r.next != null ? ' Click again for the next batch.' : ''), 'err'); }
      const s = await signSend(r.txs, t => say(m, t)); round = r.round;
      const skip = r.skipped ? ` ${r.skipped} empty wallets wait for a bigger round.` : '';
      if (r.next != null) { off = r.next; say(m, `Sent ${num(r.batchSol, 4)} SOL to ${r.batch} holders.${skip} ${r.paid - off} left in round ${esc(r.round)}: click again. ${txLink(s.sigs[0])}`, 'ok'); }
      else { off = 0; round = null; say(m, `Round ${esc(r.round)} is out: ${num(r.batchSol, 4)} SOL to ${r.batch} holders in this batch.${skip} ${txLink(s.sigs[0])}`, 'ok'); }
    });
  });
  onWallet(load);
}

({ launch, coins, coin, rewards, docs, console: consolePage })[page]?.();

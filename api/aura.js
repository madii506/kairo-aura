// AURA API. A launchpad on Raydium LaunchLab where every coin's fees are split down the middle:
// half to the coin's creator, half to $AURA holders, on the curve and, through locked LP, after graduation.
// GET  a=stats · a=coins · a=coin&mint= · a=pad · a=t (token metadata) · a=holders · a=rounds · a=me&wallet= · a=wallet&addr=
//      a=quote&in=&out=&amt=&slip= · a=bh
// POST a=buildPad · a=buildLaunch · a=claim · a=claimCreator · a=buildPayout · a=swap · a=send
// Every transaction is built here and signed in the visitor's own wallet. This server never holds a key.
const { Connection, PublicKey, Keypair, SystemProgram, Transaction, TransactionInstruction } = require('@solana/web3.js');
const SPL = require('@solana/spl-token');
const BN = require('bn.js');
const R = require('@raydium-io/raydium-sdk-v2');
const CFG = require('./aura-config.json');

const RPC = process.env.RPC_URL || 'https://api.mainnet-beta.solana.com';
const LAUNCH_API = 'https://launch-mint-v1.raydium.io';
const JUP = 'https://lite-api.jup.ag';
const WSOL = new PublicKey('So11111111111111111111111111111111111111112');
const PROGRAM = R.LAUNCHPAD_PROGRAM, RAYDIUM_PLATFORM = R.LAUNCHPAD_PLATFORM;
const CONFIG = R.getPdaLaunchpadConfigId(PROGRAM, WSOL, 0, 0).publicKey;
// every Aura launchpad, coin and payout transaction sends 0 SOL here, so the whole history can be found on-chain without a database
const TAG = new PublicKey(process.env.AURA_TAG || CFG.tag);
const MEMO = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const SUPPLY = new BN('1000000000000000'), SELL = new BN('793100000000000');
const PPM = 1e6;
const conn = new Connection(RPC, 'confirmed');
const PIN = { pad: process.env.AURA_PAD || CFG.pad, mint: process.env.AURA_MINT || CFG.mint, payout: process.env.AURA_PAYOUT || CFG.payout };

const out = (res, code, body, cache) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', cache || 'no-store'); res.end(JSON.stringify(body)); };
const b64u = s => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString();
const host = req => process.env.AURA_HOST || ('https://' + (req.headers['x-forwarded-host'] || req.headers.host));
const body = req => new Promise(ok => { if (req.body) return ok(typeof req.body === 'string' ? JSON.parse(req.body) : req.body); let d = ''; req.on('data', c => d += c); req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch { ok({}); } }); });
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n);
const str = b => Buffer.from(b).toString('utf8').replace(/\0/g, '').trim();
const pk = (s, what) => { try { return new PublicKey(String(s)); } catch { throw new Error(what || 'bad address'); } };
const padIdOf = admin => R.getPdaPlatformId(PROGRAM, admin).publicKey;
const vaultOf = padId => R.getPdaPlatformVault(PROGRAM, padId, WSOL).publicKey;
const pct = n => +(+n.toString() / PPM * 100).toFixed(4);
const getJ = async (url, ms = 8000, opt = {}) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { accept: 'application/json', ...(opt.headers || {}) }, method: opt.method || 'GET', body: opt.body }); if (!r.ok) throw new Error(url.split('/')[2] + ' answered ' + r.status); return r.json(); };
const memoIx = (signer, text) => new TransactionInstruction({ programId: MEMO, keys: [{ pubkey: signer, isSigner: true, isWritable: false }], data: Buffer.from(text, 'utf8') });
const tagIx = (from, extra) => { const ix = SystemProgram.transfer({ fromPubkey: from, toPubkey: TAG, lamports: 0 }); if (extra) ix.keys.push({ pubkey: extra, isSigner: false, isWritable: false }); return ix; };

// ---------------------------------------------------------------- chain reads
let chainCache = null;
async function chain() {
  if (chainCache && Date.now() - chainCache.t < 60000) return chainCache.v;
  const [ca, pa] = await conn.getMultipleAccountsInfo([CONFIG, RAYDIUM_PLATFORM]);
  if (!ca) throw new Error('LaunchLab config not found');
  const v = { cfg: R.LaunchpadConfig.decode(ca.data), ray: pa ? R.PlatformConfig.decode(pa.data) : null };
  chainCache = { t: Date.now(), v }; return v;
}
function decodePad(id, data) {
  const p = R.PlatformConfig.decode(data);
  return { id: id.toBase58(), name: str(p.name), web: str(p.web), img: str(p.img), feePct: pct(p.feeRate), creatorFeePct: pct(p.creatorFeeRate), lp: { burn: pct(p.burnScale), platform: pct(p.platformScale), creator: pct(p.creatorScale) }, claimWallet: p.platformClaimFeeWallet.toBase58(), admin: p.platformAdmin ? p.platformAdmin.toBase58() : null };
}
async function pad(q) {
  const idStr = (q && (q.get('id') || q.get('admin'))) ? null : PIN.pad;
  if (!idStr && !(q && (q.get('id') || q.get('admin')))) return { exists: false, open: false };
  const id = q && q.get('id') ? pk(q.get('id'), 'bad pad id') : q && q.get('admin') ? padIdOf(pk(q.get('admin'), 'bad wallet')) : pk(idStr);
  const [acc, vault] = await conn.getMultipleAccountsInfo([id, vaultOf(id)]);
  if (!acc || !acc.owner.equals(PROGRAM)) return { exists: false, id: id.toBase58() };
  let unclaimedSol = 0; if (vault && vault.data.length >= 72) unclaimedSol = Number(vault.data.readBigUInt64LE(64)) / 1e9;
  return { exists: true, ...decodePad(id, acc.data), vault: vaultOf(id).toBase58(), unclaimedSol };
}
// a LaunchLab pool, read straight from the chain
async function poolState(mintStr) {
  const mint = pk(mintStr, 'bad mint'), pool = R.getPdaLaunchpadPoolId(PROGRAM, mint, WSOL).publicKey;
  const acc = await conn.getAccountInfo(pool); if (!acc) return { exists: false, mint: mint.toBase58() };
  const p = R.LaunchpadPool.decode(acc.data); const vA = +p.virtualA.toString(), vB = +p.virtualB.toString(), rA = +p.realA.toString(), rB = +p.realB.toString(), sup = +p.supply.toString();
  const price = (vB + rB) / (vA - rA);
  return { exists: true, mint: mint.toBase58(), pool: pool.toBase58(), pad: p.platformId.toBase58(), creator: p.creator ? p.creator.toBase58() : null, graduated: p.status > 0, progress: rB / +p.totalFundRaisingB.toString(), raisedSol: rB / 1e9, raiseSol: +p.totalFundRaisingB.toString() / 1e9, priceSol: price * 1e6 / 1e9, mcapSol: price * sup / 1e9, platformFeeSol: +p.platformFee.toString() / 1e9 };
}

// ---------------------------------------------------------------- the launchpad (made once, from the console, by the wallet that will receive the holders' half)
const fits = t => { try { t.serialize({ requireAllSignatures: false, verifySignatures: false }); return true; } catch { return false; } };
async function finish(txs, wallet, signers, tagFn, simulate) {
  const { blockhash } = await conn.getLatestBlockhash('confirmed');
  const mk = ixs => { const t = new Transaction(); t.add(...ixs); t.feePayer = wallet; t.recentBlockhash = blockhash; const need = signers.filter(s => t.instructions.some(ix => ix.keys.some(k => k.isSigner && k.pubkey.equals(s.publicKey)))); if (need.length) t.partialSign(...need); return t; };
  let list = txs.map((tx, i) => mk(i === 0 && tagFn ? [...tx.instructions, tagFn(false)] : tx.instructions));
  if (tagFn && !fits(list[0])) { list = txs.map(tx => mk(tx.instructions)); list.push(mk([tagFn(true)])); }
  let sim = null;
  if (simulate) sim = await Promise.all(list.slice(0, 1).map(async t => { const r = await conn.simulateTransaction(t); return { err: r.value.err, units: r.value.unitsConsumed, logs: (r.value.logs || []).slice(-16) }; }));
  return { txs: list.map(t => Buffer.from(t.serialize({ requireAllSignatures: false, verifySignatures: false })).toString('base64')), sim };
}
const txsOf = m => m.transactions ? m.transactions : [{ instructions: m.transaction && m.transaction.instructions && m.transaction.instructions.length ? m.transaction.instructions : m.builder.allInstructions }];
async function sdk(owner) { return R.Raydium.load({ connection: conn, owner, cluster: 'mainnet', disableLoadToken: true, disableFeatureCheck: true, blockhashCommitment: 'confirmed' }); }

// the split: a platform fee and a creator fee of the same size on every curve trade; at graduation the LP is locked,
// half of it earning pool fees for the platform wallet and half for the coin's creator, forever (nothing withdrawable)
async function buildPad(req) {
  const b = await body(req); const wallet = pk(b.wallet, 'connect a wallet first');
  const id = padIdOf(wallet); if (await conn.getAccountInfo(id)) throw new Error(`this wallet already has a launchpad (${id.toBase58()}). one per wallet.`);
  const { ray } = await chain(); if (!ray) throw new Error('could not read Raydium’s platform settings');
  const side = Math.max(0, Math.min(2.5, +(b.sidePct ?? 0.5)));        // percent of every trade, each side
  const burn = Math.max(0, Math.min(100, +(b.burnPct ?? 0)));         // percent of graduation LP burned outright
  const rest = (100 - burn) / 2;
  const raydium = await sdk(wallet);
  const made = await raydium.launchpad.createPlatformConfig({
    programId: PROGRAM, platformAdmin: wallet, platformClaimFeeWallet: wallet, platformLockNftWallet: wallet, platformVestingWallet: wallet,
    cpConfigId: ray.cpConfigId, migrateCpLockNftScale: { platformScale: new BN(Math.round(rest * 1e4)), creatorScale: new BN(Math.round(rest * 1e4)), burnScale: new BN(Math.round(burn * 1e4)) },
    transferFeeExtensionAuth: wallet, creatorFeeRate: new BN(Math.round(side * 1e4)), feeRate: new BN(Math.round(side * 1e4)),
    name: CFG.name, web: clean(b.web || host(req), 120), img: clean(b.img || host(req) + '/assets/img/icon.png', 200), txVersion: R.TxVersion.LEGACY, feePayer: wallet,
  });
  const r = await finish(txsOf(made), wallet, [], () => tagIx(wallet), !!b.simulate);
  return { pad: id.toBase58(), sidePct: side, lp: { platform: rest, creator: rest, burn }, ...r };
}
async function buildLaunch(req) {
  const b = await body(req); const wallet = pk(b.wallet, 'connect a wallet first'), padId = pk(b.pad || PIN.pad || '', 'Aura’s launchpad is not open yet');
  const padAcc = await conn.getAccountInfo(padId); if (!padAcc || !padAcc.owner.equals(PROGRAM)) throw new Error('Aura’s launchpad is not open yet');
  const { cfg } = await chain(); const raise = 85;
  const name = clean(b.name, 32), symbol = String(b.symbol || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  if (name.length < 2) throw new Error('give your coin a name'); if (symbol.length < 2) throw new Error('give your coin a ticker (2 to 10 letters)');
  let img = String(b.image || '1'); if (/^[1-6]$/.test(img)) img = img; else if (/^https:\/\/[^\s"'<>]{6,150}$/.test(img)) img = 'u' + b64u(img); else throw new Error('pick an image, or paste an https image link');
  const x = clean(b.x, 15).replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '');
  const uri = host(req) + '/api/aura?a=t&n=' + encodeURIComponent(name) + '&s=' + symbol + '&i=' + img + (x ? '&x=' + x : '');
  if (uri.length > 200) throw new Error('name or image link too long for on-chain metadata. use a preset image or a shorter link');
  const buySol = Math.max(0, +b.buySol || 0); if (buySol > 20) throw new Error('the first buy is capped at 20 SOL here');
  const mint = Keypair.generate(); const raydium = await sdk(wallet);
  const { transactions, extInfo } = await raydium.launchpad.createLaunchpad({
    programId: PROGRAM, mintA: mint.publicKey, decimals: 6, name, symbol, uri, migrateType: 'cpmm', configId: CONFIG, configInfo: cfg, mintBDecimals: 9, platformId: padId,
    txVersion: R.TxVersion.LEGACY, slippage: new BN(100), buyAmount: new BN(Math.round(buySol * 1e9)), createOnly: buySol === 0,
    supply: SUPPLY, totalSellA: SELL, totalFundRaisingB: new BN(Math.round(raise * 1e9)), totalLockedAmount: new BN(0), cliffPeriod: new BN(0), unlockPeriod: new BN(0),
    extraSigners: [mint], feePayer: wallet, computeBudgetConfig: { units: 600000, microLamports: 60000 },
  });
  const r = await finish(transactions, wallet, [mint], extra => tagIx(wallet, extra ? mint.publicKey : null), !!b.simulate);
  return { mint: mint.publicKey.toBase58(), pool: extInfo?.address?.poolId?.toBase58() || R.getPdaLaunchpadPoolId(PROGRAM, mint.publicKey, WSOL).publicKey.toBase58(), uri, ...r };
}
function tokenMeta(req, q) {
  const name = clean(q.get('n'), 32), symbol = clean(q.get('s'), 10), i = String(q.get('i') || '1'), x = clean(q.get('x'), 15).replace(/[^A-Za-z0-9_]/g, '');
  const image = /^[1-6]$/.test(i) ? host(req) + '/coins/' + i + '.png' : i[0] === 'u' ? unb64u(i.slice(1)) : host(req) + '/coins/1.png';
  return { name, symbol, image, description: `Launched on Aura. Half of the fees on every trade of $${symbol} go to its creator, half to $AURA holders, on the curve and after it graduates.`, external_url: host(req), ...(x ? { twitter: 'https://x.com/' + x } : {}), createdOn: host(req) };
}
async function coins() {
  if (!PIN.pad) return { open: false, coins: [] };
  const j = await getJ(`${LAUNCH_API}/get/list?sort=new&size=60&mintType=default&platformId=${PIN.pad}`).catch(() => null);
  if (!j) throw new Error('Raydium’s launch index is not answering');
  const rows = (j.data && j.data.rows) || [];
  return { open: true, pad: PIN.pad, coins: rows.filter(r => !r.platformInfo || r.platformInfo.pubKey === PIN.pad).map(r => ({ mint: r.mint, pool: r.poolId, name: r.name, symbol: r.symbol, image: r.imgUrl, created: r.createAt, mcapUsd: r.marketCap, progress: r.finishingRate, volumeUsd: r.volumeU, creator: r.creator || r.owner || null, graduated: !!(r.migrateAmmId || r.status === 'migrated' || r.finishingRate >= 100) })) };
}
async function claim(req) {
  const b = await body(req); const wallet = pk(b.wallet, 'connect a wallet first'), id = padIdOf(wallet);
  if (!(await conn.getAccountInfo(id))) throw new Error('this wallet has no launchpad');
  const raydium = await sdk(wallet);
  const made = await raydium.launchpad.claimVaultPlatformFee({ programId: PROGRAM, platformId: id, mintB: WSOL, claimFeeWallet: wallet, txVersion: R.TxVersion.LEGACY, feePayer: wallet });
  return finish(txsOf(made), wallet, [], null, !!b.simulate);
}
// a creator claims their half: every creator fee their coins earned on the curve, in SOL
async function claimCreator(req) {
  const b = await body(req); const wallet = pk(b.wallet, 'connect a wallet first');
  const raydium = await sdk(wallet);
  const made = await raydium.launchpad.claimCreatorFee({ programId: PROGRAM, mintB: WSOL, txVersion: R.TxVersion.LEGACY, feePayer: wallet });
  return finish(txsOf(made), wallet, [], null, !!b.simulate);
}

// ---------------------------------------------------------------- $AURA holders and the payout rounds
async function holdersOf(mintStr, exclude = []) {
  const mint = pk(mintStr, 'bad mint'), acc = await conn.getAccountInfo(mint); if (!acc) throw new Error('mint not found'); const prog = acc.owner;
  let rows = [], full = true;
  try { const r = await conn.getParsedProgramAccounts(prog, { filters: [...(prog.equals(SPL.TOKEN_PROGRAM_ID) ? [{ dataSize: 165 }] : []), { memcmp: { offset: 0, bytes: mint.toBase58() } }] });
    rows = r.map(x => ({ owner: x.account.data.parsed.info.owner, raw: BigInt(x.account.data.parsed.info.tokenAmount.amount) })); }
  catch (e) { full = false; const top = await conn.getTokenLargestAccounts(mint); const infos = await conn.getMultipleParsedAccounts(top.value.map(x => x.address)); rows = infos.value.map((x, i) => x ? { owner: x.data.parsed.info.owner, raw: BigInt(top.value[i].amount) } : null).filter(Boolean); }
  // real holders only: pools, the bonding curve and other program accounts are off the curve; the payout wallet itself is left out
  const by = {}; for (const r of rows) { if (r.raw <= 0n || exclude.includes(r.owner)) continue; let on = false; try { on = PublicKey.isOnCurve(new PublicKey(r.owner).toBytes()); } catch { } if (!on) continue; by[r.owner] = (by[r.owner] || 0n) + r.raw; }
  const list = Object.entries(by).map(([owner, raw]) => ({ owner, raw })).sort((a, b) => (b.raw > a.raw ? 1 : -1)); return { full, list };
}
let scanCache = null;
async function scanTag() {
  if (scanCache && Date.now() - scanCache.t < 45000) return scanCache.v;
  const sigs = await conn.getSignaturesForAddress(TAG, { limit: 400 }); const ok = sigs.filter(x => !x.err), rounds = {}, paidTo = {};
  for (let i = 0; i < ok.length; i += 25) {
    const txs = await conn.getParsedTransactions(ok.slice(i, i + 25).map(x => x.signature), { maxSupportedTransactionVersion: 0 }).catch(() => []);
    txs.forEach((t, k) => { if (!t) return; const sig = ok[i + k].signature, time = t.blockTime, ins = t.transaction.message.instructions;
      const memo = ins.find(ix => ix.program === 'spl-memo' && typeof ix.parsed === 'string' && ix.parsed.startsWith('aura:payout:'));
      if (!memo) return;
      const [round] = memo.parsed.slice(12).split(':');
      const sends = ins.filter(ix => ix.program === 'system' && ix.parsed && ix.parsed.type === 'transfer' && ix.parsed.info.destination !== TAG.toBase58());
      const r = rounds[round] || (rounds[round] = { round, time, sol: 0, holders: 0, txs: [] });
      r.time = Math.min(r.time, time); r.txs.push(sig);
      for (const s of sends) { const sol = s.parsed.info.lamports / 1e9; r.sol += sol; r.holders++; const to = s.parsed.info.destination; paidTo[to] = paidTo[to] || { sol: 0, last: 0 }; paidTo[to].sol += sol; paidTo[to].last = Math.max(paidTo[to].last, time); } });
  }
  const v = { rounds: Object.values(rounds).sort((a, b) => b.time - a.time), paidTo }; scanCache = { t: Date.now(), v }; return v;
}
// one payout round: SOL from the payout wallet to every real $AURA holder, pro rata, 18 holders per transaction
async function buildPayout(req) {
  const b = await body(req), w = pk(b.wallet, 'connect the payout wallet');
  if (!PIN.mint) throw new Error('$AURA is not pinned yet');
  const total = BigInt(Math.floor(+b.sol * 1e9) || 0); if (total <= 0n) throw new Error('enter the SOL to pay out');
  const minLam = BigInt(Math.floor((+b.minSol || 0.0001) * 1e9)), from = Math.max(0, +b.offset || 0), round = String(b.round || Math.floor(Date.now() / 3600000)).replace(/[^0-9a-z]/gi, '').slice(0, 16);
  const { full, list } = await holdersOf(PIN.mint, [w.toBase58()]); const sum = list.reduce((a, x) => a + x.raw, 0n); if (!sum) throw new Error('$AURA has no holders yet');
  const pays = list.map(x => ({ owner: x.owner, amt: total * x.raw / sum })).filter(x => x.amt >= minLam);
  const slice = pays.slice(from, from + 108);
  // a wallet with no SOL at all can only be sent the rent minimum or more; a smaller share to an empty wallet waits for a bigger round
  const infos = []; for (let i = 0; i < slice.length; i += 100) infos.push(...await conn.getMultipleAccountsInfo(slice.slice(i, i + 100).map(p => new PublicKey(p.owner))));
  const send = slice.filter((p, i) => infos[i] || p.amt >= 890880n);
  // each batch only needs its own share in the wallet, so a round can go out over several batches
  const need = send.reduce((a, p) => a + p.amt, 0n) + 2000000n, bal = BigInt(await conn.getBalance(w));
  if (need > bal) throw new Error('the payout wallet holds less than this batch needs, plus fees');
  const { blockhash } = await conn.getLatestBlockhash('confirmed'), txs = [];
  for (let i = 0; i < send.length; i += 18) { const t = new Transaction(); t.feePayer = w; t.recentBlockhash = blockhash;
    for (const p of send.slice(i, i + 18)) t.add(SystemProgram.transfer({ fromPubkey: w, toPubkey: new PublicKey(p.owner), lamports: p.amt }));
    t.add(memoIx(w, `aura:payout:${round}:${send.slice(i, i + 18).length}`), tagIx(w));
    txs.push(t.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64')); }
  scanCache = null;
  return { round, txs, holders: list.length, paid: pays.length, batch: send.length, skipped: slice.length - send.length, batchSol: Number(need - 2000000n) / 1e9, next: from + slice.length < pays.length ? from + slice.length : null, fullHolderList: full };
}

// ---------------------------------------------------------------- the platform at a glance, and one wallet's view
async function stats() {
  const o = { open: !!PIN.pad, pad: null, coins: null, aura: null, paid: null };
  const jobs = [];
  if (PIN.pad) jobs.push(pad(null).then(p => { o.pad = p; }).catch(e => { o.padError = e.message; }));
  if (PIN.pad) jobs.push(coins().then(c => { o.coins = { count: c.coins.length, graduated: c.coins.filter(x => x.graduated).length, volumeUsd: c.coins.reduce((a, x) => a + (+x.volumeUsd || 0), 0) }; }).catch(e => { o.coinsError = e.message; }));
  if (PIN.mint) jobs.push(holdersOf(PIN.mint, PIN.payout ? [PIN.payout] : []).then(h => { o.aura = { mint: PIN.mint, holders: h.list.length }; }).catch(e => { o.auraError = e.message; }));
  jobs.push(scanTag().then(s => { o.paid = { rounds: s.rounds.length, sol: s.rounds.reduce((a, r) => a + r.sol, 0), last: s.rounds[0] ? s.rounds[0].time : null }; }).catch(e => { o.paidError = e.message; }));
  await Promise.all(jobs);
  return o;
}
async function me(addr) {
  const w = pk(addr, 'bad wallet'); const o = { wallet: w.toBase58(), aura: null, sharePct: null, received: null };
  const [bal, s] = await Promise.all([conn.getBalance(w), scanTag().catch(() => null)]);
  o.sol = bal / 1e9;
  if (s) o.received = s.paidTo[w.toBase58()] || { sol: 0, last: 0 };
  if (PIN.mint) {
    const r = await conn.getParsedTokenAccountsByOwner(w, { mint: new PublicKey(PIN.mint) }); o.aura = r.value.reduce((a, x) => a + (+x.account.data.parsed.info.tokenAmount.uiAmount || 0), 0);
    const h = await holdersOf(PIN.mint, PIN.payout ? [PIN.payout] : []).catch(() => null);
    if (h) { const sum = h.list.reduce((a, x) => a + x.raw, 0n), mine = (h.list.find(x => x.owner === w.toBase58()) || { raw: 0n }).raw; o.sharePct = sum ? Number(mine * 1000000n / sum) / 10000 : 0; }
  }
  return o;
}
async function walletView(addr) {
  const w = pk(addr, 'bad wallet');
  const [bal, a1, a2] = await Promise.all([conn.getBalance(w), conn.getParsedTokenAccountsByOwner(w, { programId: SPL.TOKEN_PROGRAM_ID }), conn.getParsedTokenAccountsByOwner(w, { programId: SPL.TOKEN_2022_PROGRAM_ID })]);
  const held = {}; for (const x of [...a1.value, ...a2.value]) { const i = x.account.data.parsed.info, ui = +i.tokenAmount.uiAmount || 0; if (!ui) continue; held[i.mint] = { amount: (held[i.mint] ? held[i.mint].amount : 0) + ui, raw: i.tokenAmount.amount, decimals: i.tokenAmount.decimals }; }
  return { wallet: w.toBase58(), sol: bal / 1e9, tokens: Object.entries(held).map(([mint, v]) => ({ mint, ...v })) };
}
// swaps: Jupiter routes LaunchLab curve coins and graduated Raydium pools; quotes and transactions pass through here so the page talks to one origin
async function quote(q) {
  const inM = pk(q.get('in'), 'bad input mint').toBase58(), outM = pk(q.get('out'), 'bad output mint').toBase58(), amt = String(q.get('amt') || '').replace(/[^0-9]/g, ''), slip = Math.max(10, Math.min(5000, +q.get('slip') || 300));
  if (!amt || amt === '0') throw new Error('enter an amount');
  return getJ(`${JUP}/swap/v1/quote?inputMint=${inM}&outputMint=${outM}&amount=${amt}&slippageBps=${slip}`);
}
async function swap(req) {
  const b = await body(req); const w = pk(b.wallet, 'connect a wallet first'); if (!b.quote) throw new Error('get a quote first');
  const j = await getJ(`${JUP}/swap/v1/swap`, 12000, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ quoteResponse: b.quote, userPublicKey: w.toBase58(), wrapAndUnwrapSol: true, dynamicComputeUnitLimit: true, prioritizationFeeLamports: 'auto' }) });
  return { tx: j.swapTransaction };
}
async function sendTxs(req) {
  const b = await body(req); if (!Array.isArray(b.txs) || !b.txs.length || b.txs.length > 6) throw new Error('nothing to send');
  const sigs = [];
  for (const t of b.txs) { const sig = await conn.sendRawTransaction(Buffer.from(t, 'base64'), { skipPreflight: false, maxRetries: 3 }); sigs.push(sig);
    for (let k = 0; k < 30; k++) { const s = (await conn.getSignatureStatuses([sig])).value[0]; if (s && s.err) throw new Error('transaction failed: ' + JSON.stringify(s.err)); if (s && /confirmed|finalized/.test(s.confirmationStatus || '')) break; await new Promise(r => setTimeout(r, 800)); } }
  return { sigs };
}

module.exports = async (req, res) => {
  if (req.method === 'GET') res.setHeader('access-control-allow-origin', '*');
  const q = new URL(req.url, 'http://x').searchParams, a = q.get('a');
  try {
    if (a === 'stats') return out(res, 200, await stats(), 's-maxage=20, stale-while-revalidate=60');
    if (a === 'coins') return out(res, 200, await coins(), 's-maxage=20, stale-while-revalidate=60');
    if (a === 'coin') return out(res, 200, await poolState(q.get('mint')), 's-maxage=10, stale-while-revalidate=30');
    if (a === 'pad') return out(res, 200, await pad(q), 's-maxage=10');
    if (a === 't') return out(res, 200, tokenMeta(req, q), 'public, max-age=31536000, immutable');
    if (a === 'rounds') { const v = await scanTag(); return out(res, 200, { rounds: v.rounds.slice(0, 40) }, 's-maxage=20'); }
    if (a === 'holders') { if (!PIN.mint) return out(res, 200, { pinned: false }); const h = await holdersOf(PIN.mint, PIN.payout ? [PIN.payout] : []); const sum = h.list.reduce((x, y) => x + y.raw, 0n); return out(res, 200, { pinned: true, full: h.full, count: h.list.length, top: h.list.slice(0, 25).map(x => ({ owner: x.owner, sharePct: sum ? Number(x.raw * 1000000n / sum) / 10000 : 0 })) }, 's-maxage=30'); }
    if (a === 'me') return out(res, 200, await me(q.get('wallet')));
    if (a === 'wallet') return out(res, 200, await walletView(q.get('addr')));
    if (a === 'quote') return out(res, 200, await quote(q));
    if (a === 'bh') { const r = await conn.getLatestBlockhash('confirmed'); return out(res, 200, { blockhash: r.blockhash }); }
    if (a === 'config') return out(res, 200, { name: CFG.name, pad: PIN.pad || null, mint: PIN.mint || null, payout: PIN.payout || null, tag: TAG.toBase58(), x: CFG.x || null }, 's-maxage=60');
    if (req.method === 'POST' && a === 'buildPad') return out(res, 200, await buildPad(req));
    if (req.method === 'POST' && a === 'buildLaunch') return out(res, 200, await buildLaunch(req));
    if (req.method === 'POST' && a === 'claim') return out(res, 200, await claim(req));
    if (req.method === 'POST' && a === 'claimCreator') return out(res, 200, await claimCreator(req));
    if (req.method === 'POST' && a === 'buildPayout') return out(res, 200, await buildPayout(req));
    if (req.method === 'POST' && a === 'swap') return out(res, 200, await swap(req));
    if (req.method === 'POST' && a === 'send') return out(res, 200, await sendTxs(req));
    return out(res, 404, { error: 'unknown action' });
  } catch (e) { return out(res, 400, { error: e.message || String(e) }); }
};
module.exports._t = { buildPad, buildLaunch, conn, holdersOf, scanTag, setChain: v => { chainCache = { t: Date.now() + 1e9, v }; } };

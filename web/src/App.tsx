import { useEffect, useMemo, useState } from 'react';
import type { InjectedAccountWithMeta } from '@polkadot/extension-inject/types';
import './App.css';
import {
  loadAllSubnets,
  simSwapTaoForAlpha,
  simSwapAlphaForTao,
  topValidators,
} from './lib/subnets';
import type { Subnet, Validator } from './lib/subnets';
import { connectWallet } from './lib/wallet';
import { executeSwap, splitFee, feeOn } from './lib/swap';
import type { SwapStatus, SwapDirection } from './lib/swap';
import { formatRao, parseTao, shortAddr, formatStake } from './lib/format';
import { FEE_RATE_BPS, SLIPPAGE_DEFAULT_BPS } from './lib/config';
import { SubnetPicker } from './components/SubnetPicker';

function App() {
  const [subnets, setSubnets] = useState<Subnet[]>([]);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [selected, setSelected] = useState<Subnet | null>(null);
  const [amount, setAmount] = useState('');
  const [direction, setDirection] = useState<SwapDirection>('buy');

  const [quote, setQuote] = useState<{ tao: bigint; alpha: bigint } | null>(null);
  const [quoting, setQuoting] = useState(false);

  const [validators, setValidators] = useState<Validator[]>([]);
  const [chosenHotkey, setChosenHotkey] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<InjectedAccountWithMeta[]>([]);
  const [selectedAcct, setSelectedAcct] = useState<string | null>(null);
  const [walletErr, setWalletErr] = useState<string | null>(null);

  const [status, setStatus] = useState<SwapStatus | null>(null);

  useEffect(() => {
    loadAllSubnets()
      .then((list) => {
        setSubnets(list);
        setSelected((prev) => prev ?? list.find((s) => s.netuid === 1) ?? list[0] ?? null);
      })
      .catch((e) => setLoadErr(e.message));
  }, []);

  useEffect(() => {
    if (!selected) return;
    setValidators([]);
    setChosenHotkey(null);
    topValidators(selected.netuid, 3)
      .then((vs) => {
        setValidators(vs);
        if (vs.length) setChosenHotkey(vs[0].hotkey);
      })
      .catch(() => setValidators([]));
  }, [selected?.netuid]);

  const inputRao = useMemo(() => parseTao(amount), [amount]);
  const { fee: buyFee, swap: buyNet } = useMemo(() => splitFee(inputRao), [inputRao]);

  useEffect(() => {
    if (!selected || inputRao <= 0n) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    setQuoting(true);
    const h = setTimeout(async () => {
      let r: { taoAmount: bigint; alphaAmount: bigint } | null;
      if (direction === 'buy') {
        r = await simSwapTaoForAlpha(selected.netuid, buyNet);
      } else {
        r = await simSwapAlphaForTao(selected.netuid, inputRao);
      }
      if (cancelled) return;
      setQuoting(false);
      if (r) setQuote({ tao: r.taoAmount, alpha: r.alphaAmount });
      else setQuote(null);
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(h);
    };
  }, [selected?.netuid, direction, buyNet.toString(), inputRao.toString()]);

  function toggleDirection() {
    setDirection((d) => (d === 'buy' ? 'sell' : 'buy'));
    setAmount('');
    setQuote(null);
    setStatus(null);
  }

  async function onConnect() {
    try {
      setWalletErr(null);
      const accs = await connectWallet();
      setAccounts(accs);
      if (accs.length) setSelectedAcct(accs[0].address);
    } catch (e: any) {
      setWalletErr(e.message || 'wallet error');
    }
  }

  async function onSwap() {
    if (!selected || !chosenHotkey || !selectedAcct || !quote || inputRao <= 0n) return;
    try {
      if (direction === 'buy') {
        await executeSwap(
          {
            kind: 'buy',
            from: selectedAcct,
            netuid: selected.netuid,
            hotkey: chosenHotkey,
            totalTaoRao: inputRao,
            expectedAlpha: quote.alpha,
            slippageBps: SLIPPAGE_DEFAULT_BPS,
          },
          setStatus,
        );
      } else {
        await executeSwap(
          {
            kind: 'sell',
            from: selectedAcct,
            netuid: selected.netuid,
            hotkey: chosenHotkey,
            alphaRao: inputRao,
            expectedTao: quote.tao,
            slippageBps: SLIPPAGE_DEFAULT_BPS,
          },
          setStatus,
        );
      }
    } catch {}
  }

  const isBuy = direction === 'buy';
  const symbol = selected?.symbol ?? '?';

  // Top leg = input, Bottom leg = output
  const topToken = isBuy ? { avaClass: 'tao', ava: 'τ', label: 'TAO', sub: '' }
                         : { avaClass: '', ava: symbol, label: `SN${selected?.netuid ?? '?'}`, sub: selected?.name || '' };
  const bottomToken = isBuy ? { avaClass: '', ava: symbol, label: `SN${selected?.netuid ?? '?'}`, sub: selected?.name || '' }
                            : { avaClass: 'tao', ava: 'τ', label: 'TAO', sub: '' };

  const outputAmount = quote
    ? formatRao(isBuy ? quote.alpha : quote.tao, 4)
    : '';

  const sellFee = !isBuy && quote ? feeOn(quote.tao) : 0n;
  const feeDisplay = isBuy ? buyFee : sellFee;

  const minOut = quote
    ? ((isBuy ? quote.alpha : quote.tao) * BigInt(10_000 - SLIPPAGE_DEFAULT_BPS)) / 10_000n
    : 0n;

  let ctaLabel = 'Enter an amount';
  let ctaDisabled = true;
  if (inputRao > 0n && selected && chosenHotkey) {
    if (!selectedAcct) {
      ctaLabel = 'Connect wallet';
      ctaDisabled = false;
    } else if (quoting) {
      ctaLabel = 'Fetching quote…';
    } else if (!quote) {
      ctaLabel = 'Quote unavailable';
    } else if (status?.kind === 'signing') {
      ctaLabel = 'Awaiting signature…';
    } else if (status?.kind === 'broadcasting') {
      ctaLabel = 'Broadcasting…';
    } else if (status?.kind === 'inBlock') {
      ctaLabel = 'In block…';
    } else {
      ctaLabel = isBuy ? `Swap for ${symbol}` : 'Swap for TAO';
      ctaDisabled = false;
    }
  }

  const priceHint = selected
    ? (isBuy
        ? `1 τ ≈ ${(1 / (Number(selected.priceRaoPerAlpha) / 1e9 || 1)).toFixed(4)} ${symbol}`
        : `1 ${symbol} ≈ ${(Number(selected.priceRaoPerAlpha) / 1e9).toFixed(6)} τ`)
    : '';

  const topPlaceholder = '0';
  const topSubLabel = isBuy ? `Fee ${Number(FEE_RATE_BPS) / 100}%` : selected?.name || '';
  const topSubValue = isBuy
    ? `${formatRao(feeDisplay, 6)} τ`
    : priceHint;

  const bottomSubLabel = isBuy ? (selected?.name || '') : `Fee ${Number(FEE_RATE_BPS) / 100}%`;
  const bottomSubValue = isBuy
    ? priceHint
    : quote ? `${formatRao(feeDisplay, 6)} τ` : '';

  return (
    <div className="app">
      <nav className="nav">
        <div className="brand">
          <span className="brand-dot" />
          tao.swap
        </div>
        <div className="nav-right">
          {selectedAcct ? (
            <span className="nav-chip">
              <span className="dot" />
              {shortAddr(selectedAcct)}
            </span>
          ) : (
            <button className="nav-chip" onClick={onConnect}>Connect</button>
          )}
        </div>
      </nav>

      <div className="main">
        <div className="hero">
          <h1>The simplest and fastest subnet bridge.</h1>
          <p>Trade quickly with minimal slippage</p>
        </div>

        {loadErr && <div className="status-banner err" style={{ maxWidth: 436, width: '100%' }}>Failed to load subnets: {loadErr}</div>}
        {subnets.length === 0 && !loadErr && <div className="loading">Connecting to finney…</div>}

        {subnets.length > 0 && (
          <div className="widget">
            <div className="leg">
              <div className="leg-label">From</div>
              <div className="leg-row">
                <input
                  className="amount-input"
                  placeholder={topPlaceholder}
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                />
                <button
                  className="token-pill"
                  onClick={() => !isBuy && setPicker(true)}
                  style={isBuy ? { cursor: 'default' } : {}}
                >
                  <span className={`ava ${topToken.avaClass}`}>{topToken.ava}</span>
                  <span>{topToken.label}</span>
                  {!isBuy && <span className="chev">▾</span>}
                </button>
              </div>
              <div className="leg-sub">
                <span className="usd">{topSubLabel}</span>
                <span>{topSubValue}</span>
              </div>
            </div>

            <div className="swap-notch">
              <button onClick={toggleDirection} aria-label="Flip direction" title="Flip direction">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M5 2v10M5 12L2.5 9.5M5 12L7.5 9.5M11 14V4M11 4l-2.5 2.5M11 4l2.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            </div>

            <div className="leg">
              <div className="leg-label">To</div>
              <div className="leg-row">
                <div className={`amount-readonly ${outputAmount ? '' : 'dim'}`}>
                  {outputAmount || '0'}
                </div>
                <button
                  className="token-pill"
                  onClick={() => isBuy && setPicker(true)}
                  style={!isBuy ? { cursor: 'default' } : {}}
                >
                  <span className={`ava ${bottomToken.avaClass}`}>{bottomToken.ava}</span>
                  <span>{bottomToken.label}</span>
                  {isBuy && <span className="chev">▾</span>}
                </button>
              </div>
              <div className="leg-sub">
                <span className="usd">{bottomSubLabel}</span>
                <span>{quoting ? 'Quoting…' : bottomSubValue}</span>
              </div>
            </div>

            {selected && validators.length > 0 && (
              <div className="validator-block">
                <div className="lbl">{isBuy ? 'Stake to validator' : 'Unstake from validator'}</div>
                <div className="validator-row">
                  {validators.map((v) => (
                    <button
                      key={v.hotkey}
                      className={`validator-opt ${chosenHotkey === v.hotkey ? 'active' : ''}`}
                      onClick={() => setChosenHotkey(v.hotkey)}
                    >
                      <span className="rank">#{v.rank}</span>
                      <span className="hk">{shortAddr(v.hotkey, 4, 4)}</span>
                      <span className="stake">{formatStake(v.totalStake)}α</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="meta">
              <div className="meta-row">
                <span className="k">Route</span>
                <span className="v">
                  {isBuy ? 'batchAll · addStakeLimit' : 'batchAll · removeStakeLimit'}
                </span>
              </div>
              <div className="meta-row">
                <span className="k">Slippage</span>
                <span className="v">{SLIPPAGE_DEFAULT_BPS / 100}%</span>
              </div>
              {quote && (
                <div className="meta-row">
                  <span className="k">Min received</span>
                  <span className="v">
                    {formatRao(minOut, 4)} {isBuy ? symbol : 'τ'}
                  </span>
                </div>
              )}
            </div>

            <button className="cta" disabled={ctaDisabled} onClick={selectedAcct ? onSwap : onConnect}>
              {ctaLabel}
            </button>

            {walletErr && <div className="status-banner err">{walletErr}</div>}
            {status?.kind === 'signing' && <div className="status-banner info">Waiting for signature…</div>}
            {status?.kind === 'broadcasting' && <div className="status-banner info">Broadcasting to finney…</div>}
            {status?.kind === 'inBlock' && (
              <div className="status-banner info">In block · {shortAddr(status.hash, 8, 8)}</div>
            )}
            {status?.kind === 'finalized' && (
              <div className="status-banner ok">
                Finalized · <a href={`https://taostats.io/extrinsic/${status.hash}`} target="_blank" rel="noreferrer">{shortAddr(status.hash, 8, 8)}</a>
              </div>
            )}
            {status?.kind === 'error' && <div className="status-banner err">{status.message}</div>}

            {accounts.length > 1 && selectedAcct && (
              <div className="acct-switch">
                Account:
                <select value={selectedAcct} onChange={(e) => setSelectedAcct(e.target.value)}>
                  {accounts.map((a) => (
                    <option key={a.address} value={a.address}>
                      {a.meta.name || 'unnamed'} — {shortAddr(a.address)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </div>

      {picker && (
        <SubnetPicker
          subnets={subnets}
          onSelect={(s) => { setSelected(s); setPicker(false); }}
          onClose={() => setPicker(false)}
        />
      )}

      <footer className="footer">
        finney · non-custodial · {subnets.length} subnets
      </footer>

      <a
        className="x-fab"
        href="https://x.com/KnightRach38737"
        target="_blank"
        rel="noreferrer"
        aria-label="Follow on X"
        title="Follow on X"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      </a>
    </div>
  );
}

export default App;

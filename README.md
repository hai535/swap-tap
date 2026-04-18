# swap-tap

A Relay.link-style non-custodial swap frontend for **Bittensor** — swap TAO ↔ any of the 128 subnet alpha tokens in a single atomic transaction.

Live demo: http://46.224.8.188:28888/

---

## ✨ Features

- **Atomic swaps** — TAO ↔ subnet alpha via a single `utility.batchAll` extrinsic. Either the fee + stake op both succeed, or the whole batch reverts. No orphaned fees.
- **Non-custodial** — users sign with their own Polkadot.js / Talisman / SubWallet extension. The app never holds funds or private keys.
- **All 128 subnets** — real-time subnet list loaded from the Bittensor mainnet chain (runtime spec 393).
- **Smart validator picking** — enumerates the top 3 validators per subnet by `totalStake`, defaults to #1, user can override.
- **Slippage protection** — uses `addStakeLimit` / `removeStakeLimit` with `limit_price` + `allow_partial=false`. Default 1% (100 bps), configurable.
- **0.12% fee** (12 bps) — taken from input TAO on buy, from output TAO on sell, bundled inside the same atomic batch.

---

## 🏗 Architecture

```
┌─────────────────────┐     batchAll extrinsic     ┌────────────────────┐
│  User wallet        │ ──────────────────────────▶│  Bittensor mainnet │
│  (Polkadot.js ext)  │   [transfer fee + stake]   │  finney            │
└─────────────────────┘                             └────────────────────┘
         ▲                                                    │
         │ sign request                                       │ events
         ▼                                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│  swap-tap web (React + Vite, @polkadot/api)                         │
│   - subnet metagraph fetcher                                        │
│   - top-validator ranker                                            │
│   - quote simulator (AMM math, mirrors runtime pricing)             │
│   - batchAll composer (fee tx + addStakeLimit / removeStakeLimit)   │
└─────────────────────────────────────────────────────────────────────┘
```

No backend. Browser talks directly to the Bittensor WebSocket endpoint.

---

## 📂 Repo layout

```
.
├── web/                    React + TypeScript + Vite frontend
│   ├── src/
│   │   ├── App.tsx         main swap UI
│   │   ├── lib/
│   │   │   ├── api.ts      @polkadot/api singleton
│   │   │   ├── config.ts   RPC endpoint, fee wallet, fee bps
│   │   │   ├── format.ts   TAO / RAO / planck formatting
│   │   │   ├── subnets.ts  subnet + validator loading + AMM sim
│   │   │   ├── swap.ts     batchAll composer, limit-price math
│   │   │   └── wallet.ts   extension detection, account list, signer
│   │   └── components/
│   │       └── SubnetPicker.tsx
│   └── vite.config.ts
├── verify/                 Standalone Node scripts to sanity-check
│   │                       runtime queries outside the browser.
│   ├── verify.mjs          end-to-end dry run
│   ├── subnets.mjs         list all netuids + prices
│   ├── pools.mjs           inspect TAO / alpha pool reserves
│   └── validators.mjs      rank validators by stake
└── ecosystem.config.cjs    PM2 config (runs `vite preview` on :28888)
```

---

## 🚀 Run locally

### Prerequisites
- Node.js ≥ 20
- A Polkadot.js-compatible browser extension with a funded Bittensor account

### Dev
```bash
cd web
npm install
npm run dev          # Vite dev server
```

### Production build + preview
```bash
cd web
npm install
npm run build
npm run preview -- --host 0.0.0.0 --port 28888
```

### PM2 deploy
```bash
npm install --prefix web
npm run build --prefix web
pm2 start ecosystem.config.cjs
pm2 save
```

---

## ⚙️ Configuration

All constants live in [`web/src/lib/config.ts`](web/src/lib/config.ts):

| Constant | Value | Purpose |
|---|---|---|
| `RPC_ENDPOINT` | `wss://entrypoint-finney.opentensor.ai:443` | Bittensor mainnet WS |
| `FEE_RECIPIENT` | `5D313eR8tpRREFcBjXbmTfAXnbRt8uTYxWmzpbfUhAqwjQQE` | Where the 0.12% fee lands |
| `FEE_RATE_BPS` | `12n` | Fee rate in basis points (0.12%) |
| `SLIPPAGE_DEFAULT_BPS` | `10` | Default slippage — **note: 10 bps = 0.1% default in code** |
| `SUBNET_REFRESH_MS` | `60_000` | Metagraph refresh cadence |
| `VALIDATOR_REFRESH_MS` | `600_000` | Validator-ranking refresh cadence |

---

## 🔒 Safety model

- The app **never** asks for seed phrases or private keys.
- Every transaction is composed in-browser and handed to the wallet extension for the user to review and sign.
- `utility.batchAll` guarantees atomicity — if any sub-call fails (insufficient TAO, slippage breach, validator no longer valid), nothing is committed on-chain.
- `limit_price` with `allow_partial=false` ensures the user either gets the expected rate (within slippage) or the tx reverts. No partial fills at worse prices.

---

## 🛠 Verify scripts

The `verify/` folder contains read-only Node scripts to validate assumptions against the live chain without signing anything:

```bash
cd verify
npm install
node subnets.mjs         # print all netuids + current alpha price
node pools.mjs 1         # inspect pool state for netuid 1
node validators.mjs 1    # list top validators for netuid 1
node verify.mjs          # full dry run
```

---

## 📜 License

MIT

---

## 🔗 Links

- Bittensor docs: https://docs.bittensor.com
- Relay.link (UX inspiration): https://relay.link
- Developer on X: [@KnightRach38737](https://x.com/KnightRach38737)

# Deadline — Will it ship?

Prediction markets for software deadlines, built on Solana and PREDICT’s open-source pm-AMM. Turn a public GitHub issue into a YES/NO market, trade whether it closes on time, and resolve against the issue’s public event history.

**Live app:** https://xshadowxiq.github.io/deadline-markets/  
**Demo video:** [17-second MP4](https://github.com/xShadowxIQ/deadline-markets/releases/download/v1.0.0/deadline-demo.mp4)  
**Network:** Solana devnet only — test assets have no value.

![Deadline desktop app](artifacts/deadline-desktop.png)

## Why this exists

Teams make deadline forecasts every day, but those forecasts are usually vague and accountability arrives too late. Deadline makes the forecast explicit, priced, and verifiable. The target user is an engineering team planning a release, a maintainer triaging an issue, or a hackathon team asking whether a feature will really ship.

The wedge is deliberately narrow: **a market on any public GitHub issue, with a resolution rule stored in the market itself.**

## Working product

- Paste a public GitHub issue URL; the app rejects invalid URLs and already-closed issues.
- Create a real PREDICT market with initial mUSDC liquidity.
- Buy and sell YES or NO with exact time-aware pm-AMM quotes and a 1% slippage bound.
- Use an automatically funded browser burner wallet; no extension or devnet configuration required.
- Inspect the live GitHub issue and its current state.
- After expiry, replay every `closed` / `reopened` transition through the exact on-chain deadline.
- Let the market creator sign the computed outcome, then claim winning tokens for 1 mUSDC each.
- Verify every market and transaction through Solscan links.

## Deterministic resolution rule

A market name contains its complete subject:

```text
deadline:owner/repository#issue-number
```

Its `end_ts` contains the deadline. YES wins when the issue’s last `closed` or `reopened` transition **at or before** that timestamp is `closed`; otherwise NO wins. Events after the deadline do not change the outcome. A close exactly at the deadline counts. The resolver follows up to 2,000 timeline events and refuses to guess if the evidence is incomplete or unavailable.

This is **evidence-guided, not trustless**. PREDICT’s market authority can always bypass this UI and call `resolve_market` directly. Deadline computes the outcome deterministically and exposes the evidence before signing, but it does not prevent a creator from submitting a different result through another client. GitHub is also a centralized evidence source. A future on-chain adapter could add bonded proposals, disputes, and a permissionless fallback.

## Why Solana + PREDICT

- Markets, outcome tokens, collateral, and settlement share public on-chain state.
- Low transaction fees make small team markets practical.
- PREDICT’s dynamic pm-AMM supplies instant two-sided liquidity without waiting for a matching order.
- The 64-byte market name is enough to encode the issue identity, so no private database is needed to discover or interpret Deadline markets.

## Architecture

```text
React + TypeScript + Vite
  ├── On-chain metadata codec: deadline:owner/repo#issue
  ├── PREDICT SDK: create / exact quote / swap / resolve / claim
  ├── GitHub REST API: issue receipt + paginated timeline
  ├── Burner wallet: localStorage keypair, devnet faucet, direct signing
  └── Solana devnet: PREDICT program + mock USDC
```

The app is a static site. There is no backend, custody service, indexer, or private market registry.

### Devnet constants

- PREDICT program: `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`
- Mock USDC: `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`
- RPC: `https://api.devnet.solana.com`

## Run locally

Requires Node.js 22+.

```bash
npm ci
npm test
npm run dev
```

Open the printed local URL. The app creates a devnet-only keypair in `localStorage` and asks PREDICT’s faucet for test SOL/mUSDC when balances are low. The public faucet has rate limits and a daily cap; if it is exhausted, market reading still works but new transactions need test funds.

## Verify

```bash
node node_modules/playwright-core/cli.js install chromium # once, for browser checks
npm test          # unit and resolution-rule tests
npm run build     # strict TypeScript + production Vite build
npm run test:browser # live public UI, real GitHub preview, desktop + mobile
TEST_CREATE_RACE=1 SKIP_SCREENSHOTS=1 npm run test:local # bounded local regression harness
npm run test:devnet  # live create → trade → resolve → claim (uses devnet faucet)
```

The devnet script is intentionally a real integration test, not a mock. It writes its generated keypair to the gitignored `scripts/.devnet-wallet.json` so an interrupted run can resume without losing the market authority.

## Verified devnet proof

The full lifecycle completed on December 4, 2026. See [`artifacts/devnet-e2e.json`](artifacts/devnet-e2e.json) for machine-readable evidence.

- Resolved market: [`#233482415536131`](https://xshadowxiq.github.io/deadline-markets/#/market/233482415536131)
- [Create transaction](https://solscan.io/tx/5aLYvdJgzJ8iZ557yXbzdEEkWTspxvMKHbPRfVfm5XXF1om1dqvztKEmryEURGB1pmCDPT36FSssuHJNpiuXAms1?cluster=devnet)
- [YES trade](https://solscan.io/tx/3TmKrtuUnxMKwqoAZh8YPWy61Xj4wRKAhmjKZ8ZanKYdBMzZizTEiMEfWsD4BmGRFiBhd9MbMLoVRaAG9SYVXyYQ?cluster=devnet)
- [YES resolution](https://solscan.io/tx/3YVv6bA1upCzTf481XDH4F1QLWyAtoJm62NoNVdh2vU9DvLrcBfQq8Byu6GLXTEZKxr9BuC2ao1LjPtypD4TB7xi?cluster=devnet)
- [Winning claim](https://solscan.io/tx/3T7BNeYsdjeNw4eEQTdwqHKRnG4GDjXwL5zqZNKNfSfe7ko12tAg186ZoPUebGXzYuAdFWtzdSWs6jHvJt8AkqiL?cluster=devnet)
- Open seven-day demo: [`#161751696497201`](https://xshadowxiq.github.io/deadline-markets/#/market/161751696497201)

The claim left **0 YES tokens** in the integration wallet, confirming that settlement burned the claimed position.

## Five-minute judge path

1. Open the live app and wait for the temporary wallet to show a balance.
2. Choose **New market** and paste an open public GitHub issue.
3. Select **6 minutes**, preview the issue, and create with 50 mUSDC.
4. Buy YES or NO. Open the confirmed transaction on Solscan.
5. After expiry, choose **Check GitHub evidence**. The app displays YES/NO and the exact close/reopen reason.
6. With the same browser wallet, submit the resolution and claim any winning tokens.

For a deterministic YES demonstration, use an issue in a repository you control, close it before the six-minute deadline, and leave it closed until resolution.

## Project status and limits

- Devnet proof of concept, not audited and not intended for real funds.
- Burner secret keys live in browser `localStorage`; do not import a mainnet wallet or reuse the key for real assets.
- GitHub’s unauthenticated API rate limit is 60 requests/hour/IP; reading the chain does not depend on GitHub.
- The public devnet RPC and PREDICT faucet can rate-limit visitors.
- Resolution is creator-submitted, not dispute-protected or trustless.
- No LP dashboard or historical chart yet; the shipped wedge is issue markets and their complete settlement loop.

## Open-source components

Built during the Solana Perps and Prediction Markets Hackathon. PREDICT’s SDK, burner-wallet example, and exact-quote helper are MIT-licensed open-source components; their upstream headers are retained and their use is disclosed here. Everything specific to Deadline—the issue codec, evidence resolver, market discovery, product UI, and tests—was built for this submission.

- PREDICT: https://github.com/sparkfun-labs/pm-amm
- Hackathon brief: https://hackathons.solana.com/hackathons/perps-and-prediction-markets
- pm-AMM paper: https://www.paradigm.xyz/writing/pm-amm

## License

MIT. See `LICENSE` and `NOTICE`.

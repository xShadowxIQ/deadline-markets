# Deadline — Will it ship?

PREDICT markets for public bounties and cross-team GitHub deadlines. Turn a public issue into a YES/NO market, trade whether it closes on time, and use its public event history to propose a resolution on Solana devnet.

- **Live app:** https://xshadowxiq.github.io/deadline-markets/
- **External demo:** [PREDICT issue #12 market](https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821)
- **Demo video:** [83-second MP4](https://github.com/xShadowxIQ/deadline-markets/releases/download/v1.1.0/deadline-demo-v2.mp4)
- **Measured traction:** 0 third-party wallets and 0 third-party swaps as of December 5; project-wallet trades are excluded in [`artifacts/traction.json`](artifacts/traction.json).
- **Network:** Solana devnet only — test assets have no value.

![Deadline desktop app](artifacts/deadline-desktop.png)

## Why this exists

Public bounties and cross-team dependencies have a forecast problem: contributors and downstream teams need a signal about whether promised work will land. Deadline makes that forecast explicit and priced, with a public issue receipt for the evidence check. The target user is a bounty funder, an external contributor, or a team waiting on another team’s deliverable.

The wedge is deliberately narrow: **a market on a public bounty or cross-team GitHub issue, with its resolution rule stored in the market itself.** This focus reduces the most direct self-dealing incentive of betting on work you completely control, although maintainers still control issue state.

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

The app is a static site. There is no backend, custody service, indexer, or private market registry. **Deadline does not deploy a new Solana program:** its contribution is the PREDICT integration, market metadata codec, evidence-guided resolution, and product UX. PREDICT’s existing deployed program owns the AMM, outcome tokens, collateral, and settlement.

### Devnet constants

- PREDICT program: `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`
- Account-layout source pin: `sparkfun-labs/pm-amm@d5b407b6dbb83272e7dcd5b767270d5fd64786f1`; live 443-byte accounts place `name` at byte 315.
- Mock USDC: `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`
- RPC: `https://api.devnet.solana.com`

## Run locally

Requires Node.js 22+.

```bash
npm ci
npm test
npm run dev
```

Open the printed local URL. The app creates a devnet-only keypair in `localStorage` and asks PREDICT’s faucet for test SOL/mUSDC when balances are low. The public faucet has rate limits and a daily cap; if it is exhausted, a visible banner explains that market reading still works and provides copy-address, official SOL faucet, PREDICT app, and retry actions. The PREDICT link was manually checked to render `/markets` with its devnet wallet selector; after connecting, PREDICT exposes `$FAUCET_mUSDC`. For Deadline’s generated burner, **Retry funding** calls the same faucet directly. New transactions require test funds.

## Verify

```bash
node node_modules/playwright-core/cli.js install chromium # once, for browser checks
npm test          # unit and resolution-rule tests
npm run build     # strict TypeScript + production Vite build
npm run test:browser # live public UI, real GitHub preview, desktop + mobile
TEST_CREATE_RACE=1 SKIP_SCREENSHOTS=1 npm run test:local # bounded local regression harness
npm run test:devnet  # live create → trade → resolve → claim (uses devnet faucet)
```

The latest public UI reports are in `artifacts/browser-check.json`, `artifacts/browser-faucet-check.json`, and `artifacts/browser-race-check.json`. They cover the trust disclosures, exact mobile widths, faucet-cap recovery, and stale-preview race.

The devnet script is intentionally a real integration test, not a mock. It writes its generated keypair to the gitignored `scripts/.devnet-wallet.json` so an interrupted run can resume without losing the market authority.

## Verified devnet proof

The primary live demo is external: [`sparkfun-labs/pm-amm#12`](https://github.com/sparkfun-labs/pm-amm/issues/12), opened by `Degenapetrader`, not by this project. See [`artifacts/external-demo.json`](artifacts/external-demo.json) for its machine-readable proof.

- External market: [`#202847948557821`](https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821)
- [Market creation transaction](https://solscan.io/tx/5KMV9nHotQvYG64VmSvrxxQmBdnDUmnPhXN91RcmZo6ZNQWabUJN3qikQjay9QNSpwUwANXKectLM9zN8PXrsif8?cluster=devnet)
- [Creator-only sanity trade](https://solscan.io/tx/3zPTmmRhLicdvTzVftuKwJpXLYb4Uw9YMLnExeqCYgxqU6FGRFgfskkahZPxkdEyPyryPnyTcqq9F6cq59QGLEDy?cluster=devnet)

The full lifecycle completed on December 4, 2026. Its self-owned issue was **necessarily self-referential**: controlling the repository let the test close the issue at a known time and verify settlement without interfering with an external maintainer. It proves the mechanics, not the cross-team incentive model or external adoption. See [`artifacts/devnet-e2e.json`](artifacts/devnet-e2e.json) for machine-readable evidence.

- Resolved market: [`#233482415536131`](https://xshadowxiq.github.io/deadline-markets/#/market/233482415536131)
- [Create transaction](https://solscan.io/tx/5aLYvdJgzJ8iZ557yXbzdEEkWTspxvMKHbPRfVfm5XXF1om1dqvztKEmryEURGB1pmCDPT36FSssuHJNpiuXAms1?cluster=devnet)
- [YES trade](https://solscan.io/tx/3TmKrtuUnxMKwqoAZh8YPWy61Xj4wRKAhmjKZ8ZanKYdBMzZizTEiMEfWsD4BmGRFiBhd9MbMLoVRaAG9SYVXyYQ?cluster=devnet)
- [YES resolution](https://solscan.io/tx/3YVv6bA1upCzTf481XDH4F1QLWyAtoJm62NoNVdh2vU9DvLrcBfQq8Byu6GLXTEZKxr9BuC2ao1LjPtypD4TB7xi?cluster=devnet)
- [Winning claim](https://solscan.io/tx/3T7BNeYsdjeNw4eEQTdwqHKRnG4GDjXwL5zqZNKNfSfe7ko12tAg186ZoPUebGXzYuAdFWtzdSWs6jHvJt8AkqiL?cluster=devnet)
- Open seven-day demo: [`#161751696497201`](https://xshadowxiq.github.io/deadline-markets/#/market/161751696497201)

The claim left **0 YES tokens** in the integration wallet, confirming that settlement burned the claimed position.

## Five-minute judge path

1. Open the [external PREDICT issue market](https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821). Its subject is `sparkfun-labs/pm-amm#12`, not an issue controlled by Deadline.
2. Wait for the temporary devnet wallet. If automatic funding is rate-limited, follow the visible copy-address, faucet, and retry banner.
3. Buy YES or NO with 1–5 mUSDC and open the confirmed Solscan transaction.
4. Inspect the external GitHub issue, the exact UTC deadline, and the evidence-resolution trust boundary.
5. Optionally create a separate market on another open public issue. After expiry, the creator can check GitHub evidence and submit a resolution; winners can then claim.

The self-owned six-minute resolution demo is only a deterministic mechanics test. It is not presented as external usage or as proof that self-controlled incentives are sound.

## Project status and limits

**Incentive-design weakness:** a team trading its own issue can influence both the forecast and the outcome by choosing trivial work or timing closes and reopens. That makes prices manipulable rather than independent delivery forecasts, and financial rewards can amplify the incentive. V1 therefore focuses on public bounties and cross-team issues, where incentives are less directly self-referential, though maintainers still control issue state.

**No-resolution gap:** if the creator never submits an outcome, the market remains unsettled and winning tokens cannot be claimed. V1 has no dispute or timeout fallback.

- Devnet proof of concept, not audited and not intended for real funds.
- Burner secret keys live in browser `localStorage`; do not import a mainnet wallet or reuse the key for real assets.
- GitHub’s unauthenticated API rate limit is 60 requests/hour/IP. A 403/rate-limit during an evidence check produces a visible error, submits no outcome, and suggests retrying later or from another network; chain reading still works.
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

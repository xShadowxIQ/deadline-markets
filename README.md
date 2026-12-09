# Deadline — Will it ship?

PREDICT markets for public bounties and cross-team GitHub deadlines. Turn a public issue into a YES/NO market, trade whether it closes on time, and use its public event history to propose a resolution on Solana devnet.

![The live board: three open markets, two of them on issues we do not control, with the traction panel decoded from chain](artifacts/demo-preview.gif)

<sub>The live app, captured frame by frame: the board, the traction panel read from chain, and the external market's pm-AMM quote and price-impact table. The full 99-second walkthrough is <a href="https://github.com/xShadowxIQ/deadline-markets/releases/download/v2.4.0/deadline-demo-v4.mp4">here</a>.</sub>

- **Live app:** https://xshadowxiq.github.io/deadline-markets/
- **External demo:** [PREDICT issue #12 market](https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821)
- **Second external market:** [solana-foundation/solana-improvement-documents#747](https://xshadowxiq.github.io/deadline-markets/#/market/66488752408300) — a live SIMD discussion in the canonical Solana repo, created through the app's own **New market** flow (`artifacts/create-flow-live.json`)
- **Also listed in PREDICT's own devnet app** (`pm-amm-devnet.vercel.app/markets` — at the time of writing that deployment is switched off and answers **402 `DEPLOYMENT_DISABLED`**, so it is unreachable for everyone, not just for us; the sponsor's main site at [predict-pm-amm.dev](https://predict-pm-amm.dev) and their [DEVNET.md](https://github.com/sparkfun-labs/pm-amm/blob/main/DEVNET.md) are up), which has no internal market API — it scans the pm-AMM program on devnet, so our markets are in its list by construction and visible to every builder using the sponsor's front end, not only through ours. We verified this by intercepting the sponsor app's own `getProgramAccounts` call: all four of our live market PDAs are in the account set it fetched (`artifacts/sponsor-app-listing.json`)
- **Demo video:** [99-second MP4](https://github.com/xShadowxIQ/deadline-markets/releases/download/v2.4.0/deadline-demo-v4.mp4) ([release v2.4.0](https://github.com/xShadowxIQ/deadline-markets/releases/tag/v2.4.0)) — built from individually verified frames (including the on-chain trade tape and the simulator's create action); an automated per-second check confirms no shot is blank (`artifacts/deadline-demo-v4-qc.json`)
- **Measured traction:** 0 third-party wallets and 0 third-party swaps as of December 9, 2026 (0 pm-AMM volume, 0 fees). Project-wallet activity is excluded: 13.88 mUSDC pm-AMM volume and 0.2776 mUSDC in swap fees across all six markets. We also exclude every wallet **we** caused to exist — including in-app burner wallets we created and funded ourselves — and list them with the reason in [`artifacts/our-wallets.json`](artifacts/our-wallets.json). Full audit: [`artifacts/traction.json`](artifacts/traction.json).
- **The shipped Buy YES path, verified live:** a real browser, the deployed app, one click on the external market produced a confirmed swap — `5Mc5TWvT9SFxcSy8d5KDjM5f2gYxMWqzF5tsSK5CYLvKDV2LgodNFJHfWEhNnej61XtVcREyXTpEjFrRNSMpQXmN` (`err: null`, 5,000-lamport fee, 537,365 CU, touching the external market PDA and the mUSDC/YES/NO mints). Artifact: [`artifacts/trade-path-live.json`](artifacts/trade-path-live.json); regenerate with `node scripts/trade-path-proof.cjs`.
- **Network:** Solana devnet only — test assets have no value.
- **Paste-ready submission copy:** [`SUBMISSION-FORM.md`](SUBMISSION-FORM.md) — tagline, short/full descriptions, links, tech stack, and a pre-submit checklist.

![Deadline desktop app](artifacts/deadline-desktop.png)

## Why this exists

**Software teams miss their own deadlines constantly, and nothing on-chain prices that risk.** A GitHub issue is a public, dated, verifiable promise. Deadline turns any public issue into a YES/NO market on PREDICT's pm-AMM: *"will `owner/repo#issue` close by `<UTC date>`?"*

The wedge is on the sponsor's own list: PREDICT's builder brief names, under **Apps**, *"a market on every GitHub issue or tweet"* ([predict-pm-amm.dev/hackathon.md](https://predict-pm-amm.dev/hackathon.md)). We built the issue half, end to end.

See [`JUDGING-SCORECARD.md`](JUDGING-SCORECARD.md) for how each published judging criterion is answered, and which one we still fail.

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
- See live traction in the product: the home page decodes every market's swaps from chain and shows **third-party wallets, swaps, volume and fees** — with every wallet we caused to exist (the project wallet and our own burner wallets, listed in [`artifacts/our-wallets.json`](artifacts/our-wallets.json)) excluded and shown separately, never merged into the headline number. It is the same rule and the same numbers as `artifacts/traction.json`.
- Read live pm-AMM activity per market—traders, swaps, USDC volume and swap fees—straight from on-chain swap instructions, plus a **recent-trades tape** that decodes each successful swap's direction and size (e.g. `USDC → NO 1.00`) from the instruction itself.
- Share any market in one click to X or Telegram, or copy its link—built so visitors can pull other traders in.
- Provide pm-AMM liquidity: deposit, watch L_eff decay, trigger the permissionless dC_t accrual, claim residuals, withdraw. A live 10 mUSDC deposit credited **+10.197 LP shares** with a read-back proof in `artifacts/lp-proof.json`.
- Test the resolution rule yourself: paste **any** public GitHub issue and replay its close/reopen history against a chosen date. The simulator shows the verdict, the exact events it counted, and a link to GitHub to verify — without waiting for a market to expire, and without submitting anything on-chain. A verdict can be shared as a deep link (`#/simulate?issue=owner/repo#12`), so one person can hand another a check on any issue. Live-checked against the real GitHub API in [`artifacts/simulator-live.json`](artifacts/simulator-live.json): an open issue → NO, a closed issue judged after its close → YES, and the same issue judged at a deadline before its close → NO with the close marked *after the deadline — not counted*. When the verdict looks interesting, one button opens the market form with that issue prefilled — verified live in [`artifacts/simulator-funnel-live.json`](artifacts/simulator-funnel-live.json).

## Evidence index

[`artifacts/README.md`](artifacts/README.md) indexes every proof file — which one shows the on-chain lifecycle, which shows the liquidity deposit, which holds the audited traction numbers, and the exact command that regenerates each.

## The whole judge path, verified in one run

[`artifacts/judge-path-report.json`](artifacts/judge-path-report.json) records one live walkthrough of every surface a judge touches — board → external market → live pm-AMM quote → trade tape → LP panel → simulator verdict → one-click market form → live traction panel → settled market → public API (now 26 checks) — with 35 checks live, and the same 34 when the chain read has to fall back, screenshots per step (`artifacts/judge-path/`), and the page's own errors. Regenerate with `node scripts/judge-path-check.cjs`.

When the public devnet RPC is busy, the report records the *honest* fallback the page shows rather than a fabricated number.

## The first 10 seconds, verified

A judge opens the app with no wallet and no setup. We check that path every hour on the live site (`scripts/fresh-visitor-check.cjs`, artifact `artifacts/fresh-visitor.json`):

- the browser creates its own burner wallet; the faucet funds it with 1,000 test mUSDC the first time the visitor trades (the address is per browser, so it differs for every visitor, and funding on demand keeps the shared faucet quota free)
- **or bring your own wallet:** if the visitor has Phantom, Solflare or Backpack installed, the header offers **Connect wallet**, and their own wallet signs every transaction — so a judge whose devnet SOL already works can trade even when the shared faucet has no SOL to give
- the external market opens with its rule, deadline and evidence
- the trade panel shows an exact pm-AMM quote — fee, slippage floor and payout all derived from the program's own curve, never from a rounded estimate. The recorded quote in `artifacts/trade-path-live.json` (2026-12-07, on the external market) was *you pay 1 mUSDC → you receive 1.951 YES, fee 0.02 mUSDC, minimum received 1.931 at 1% slippage, payout 1.951 mUSDC if YES wins*. **That number moves** — the pool has traded since and its liquidity decays with time — so the live quote you see will differ; the app re-quotes on every visit and never shows a stale one. Compute the current quote yourself with `node scripts/current-quote.cjs`.

A first visit now shows a **number** in the traction panel within ~1.5 s (the audited reading is fetched in parallel with the chain read) on 25 devnet RPC calls instead of ~60 — measured in [`artifacts/cold-load.json`](artifacts/cold-load.json).

Screenshot: [`artifacts/fresh-visitor.png`](artifacts/fresh-visitor.png). If the faucet refuses a wallet, the page shows the copy-address / faucet / retry banner instead of failing silently — and a canary workflow re-runs this exact first-visit path every hour (see `.github/workflows/canary.yml`).

## Public API

The live board is published as JSON: <https://xshadowxiq.github.io/deadline-markets/markets.json>

Each entry carries the market id, PDA, the on-chain resolution rule (`deadline:owner/repo#issue`), the issue URL, the UTC deadline, the current YES price, the resolution state, the creator, an explorer link, and the chain-decoded activity (swaps, traders, volume, fees). Other builders can consume it to price, display or settle against the same markets. Regenerate with `node scripts/publish-markets-api.cjs`; the copy in [`artifacts/markets.json`](artifacts/markets.json) is committed for the repo.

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

## Why the pm-AMM (not a side feature)

PREDICT’s pm-AMM is the engine under every market, quote, swap, and settlement in this app. It is built for outcome tokens—claims that pay $1 or $0—and it prices them with **uniform loss-versus-rebalancing**: an LP’s expected loss to arbitrage stays a constant fraction of pool value at any price. The dynamic schedule `Lₜ = L₀√(T−t)` withdraws liquidity as expiry approaches, so expected pool value decays linearly instead of collapsing, and the withdrawn liquidity is released to LPs continuously.

Why that matters for GitHub-issue markets, and how it compares to the alternatives the brief asks about:

- **vs. order books:** every market here is a single GitHub issue. An order book needs someone to quote the other side; the pm-AMM fills both sides instantly from pooled liquidity, so niche markets are tradable on day one instead of waiting for a maker.
- **vs. constant-product AMMs (Uniswap-style):** those curves are a poor fit for tokens that pay $1 or $0—LPs bleed value unevenly and are nearly guaranteed to lose everything at expiry.
- **vs. LMSR (Hanson-style scoring rules):** LMSR prices a state from a scalar pool; it does not give binary outcome tokens continuous two-sided LP liquidity that earns a fee while the market runs.
- **vs. parimutuel:** parimutuel needs stakes pooled and odds equalized at settlement; pm-AMM markets trade continuously, settle 1 winning token = 1 USDC, and check vault solvency on every swap.

What we actually use: `createMarket` (binary, custom deadline, seeded liquidity) · exact time-aware quote from the SDK math · `swap` with a 1% slippage bound · `resolve` · `claim`. That is 34 instructions from PREDICT — and 266 tests across the upstream repo, 72 of them Rust unit tests over the maths and accrual — on the same program ID for devnet and mainnet. Both counts are stated in the [upstream repo](https://github.com/sparkfun-labs/pm-amm).

**We checked the SDK against the program, and the program won.** Our quote is not a black box: `src/lib/pm-amm-contract.test.ts` pins every rule to the upstream Rust — the 2% fee on the USDC leg (`swap.rs`), `L_eff = L₀√(T−t)` and all six swap directions (`pm_math.rs`), the ±5.9 z-clamp, and the curve's `base(u) = uΦ(u) + φ(u)` — and cross-checks our client quote against an independent implementation at the same net amount. It matches to the raw unit, and it matches the chain: the app quoted 1.95 YES and the chain moved **1,950,100 raw YES** to the buyer.

That check found two sharp edges worth passing on. First, the SDK's `estimateSwapOutput` returns the **pre-fee** output, so a client that shows it as "you receive" over-promises by the 2% swap fee. Second, and larger: a token→USDC swap is **not** the buy maths with the side reversed. The program moves the price instead (`new_z IS Phi_inv(P_new), use LUT directly`, `anchor/programs/pm_amm/src/pm_math.rs`), so mirroring the buy over-quotes a sell by ~4× — on a live devnet market the mirrored path predicts **207,461** where the program moves **51,818** out of the vault. We filed the first with the measurement and the receipt ([pm-amm#16](https://github.com/sparkfun-labs/pm-amm/issues/16)) and fixed **both** upstream in **[PR #20](https://github.com/sparkfun-labs/pm-amm/pull/20)**, verified against the program by simulating the real instruction on devnet and comparing the token deltas it caused (within 1 raw unit in all four USDC-leg directions). Our client applies the fee itself and follows the program's mechanism, which is why its quotes are within one unit of the chain.

**Model caveat, stated plainly:** the pm-AMM paper notes it is optimal for random-walk-like scores and less so for one-off surprises. We use it for its liquidity and LVR properties on binary markets with deterministic, verifiable resolution—not because a deadline close is a perfect random walk. Sources: [pm-AMM docs](https://predict-pm-amm.dev/) and the [Paradigm paper](https://www.paradigm.xyz/writing/pm-amm).

## Provide liquidity (and the one known pm-AMM limit)

The market page has a full LP surface, not a trading-only demo: deposit USDC, watch `L_eff` decay with `√(T−t)`, trigger the **permissionless** `dC_t` accrual that releases withdrawn liquidity, claim residuals, and withdraw. The panel quotes the deposit before you sign using PREDICT’s own math.

Proven live on devnet — see [`artifacts/lp-proof.json`](artifacts/lp-proof.json):

| Step | Result |
|---|---|
| Baseline | 50.000 LP shares · 50.000 mUSDC collateral |
| One `depositLiquidity(10 mUSDC)` | +10.197 LP shares · +10.000 mUSDC collateral |
| Read-back | both the LP position and the market’s `totalLpShares` increased; the app’s pre-deposit quote (~10.19 shares) matched the chain |

**Known upstream limit, surfaced in the UI:** PREDICT’s `deposit_liquidity` can exceed Solana’s 1.4M compute-unit limit in pools far from 50%—the exact bug tracked in [sparkfun-labs/pm-amm#12](https://github.com/sparkfun-labs/pm-amm/issues/12), which is also the subject of our live external market. When that happens, Deadline shows a readable explanation instead of a raw program error, and trading still works.

## Why now

Cross-team software work is now recorded in public GitHub issues, and AI-assisted delivery makes “will this actually land?” a question with real economic stakes: bounty funders, dependent teams, and contributors all price delivery risk differently. What was missing is a market primitive that can price *niche* questions—each one a single issue—without a counterparty waiting to quote the other side. The pm-AMM finally provides that: pooled, time-decaying liquidity with continuous LP yield and 1:1 collateralized settlement.

## Standalone potential

PREDICT’s own roadmap lists **resolution adapters, dispute windows, and a permissionless fallback** as the layer the engine still lacks. Deadline is that layer for one concrete domain, and the same shape generalizes: bounty platforms, dependency and release risk, grant milestones, and any team that already tracks commitments in GitHub.

Next milestones, in order: bonded optimistic proposals · dispute window with a permissionless fallback resolver · a GitHub App that pushes close/reopen events instead of polling the REST API · multi-outcome markets for “which of these five issues closes first?” · a public LP and fee dashboard. The fee split (2% on the USDC leg, half to the protocol and half to the market creator) means a real product can pay for its own resolution infrastructure.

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

That exact sequence is verified from a **fresh clone** on every release: `bash scripts/fresh-clone-check.sh` clones the repo, installs, runs the suite, builds and starts the dev server, and writes [`artifacts/fresh-clone-check.json`](artifacts/fresh-clone-check.json).

Open the printed local URL. The app creates a devnet-only keypair in `localStorage` and asks PREDICT's faucet for test SOL/mUSDC when balances are low. **Right now that faucet is switched off**: PREDICT's whole devnet deployment answers `402 DEPLOYMENT_DISABLED`, so the app says so in a visible banner instead of failing quietly - market reading still works, and the banner names the way forward. Test mUSDC lives on PREDICT's main site (`predict-pm-amm.dev`): connect a devnet wallet and use the `$FAUCET_mUSDC` action. You can also bring your own wallet (the **Connect wallet** button), which never touches the faucet. For Deadline's generated burner, **Retry funding** calls the faucet directly once it is back. The public faucet also has rate limits and a daily cap; when it is exhausted, the banner explains that reading still works and offers copy-address, the official SOL faucet and a retry. New transactions require test funds.

## Verify

```bash
node node_modules/playwright-core/cli.js install chromium # once, for browser checks
npm test          # unit and resolution-rule tests
npm run build     # strict TypeScript + production Vite build
npm run test:browser # live public UI, real GitHub preview, desktop + mobile
TEST_CREATE_RACE=1 SKIP_SCREENSHOTS=1 npm run test:local # bounded local regression harness
npm run test:devnet  # live create → trade → resolve → claim (uses devnet faucet)

node scripts/judge-path-check.cjs      # every judge-facing surface, live chain reads (35 checks)
node scripts/judge-path-check.cjs --self-test  # the quote-agreement gate on its own
node scripts/docs-number-audit.cjs     # every number in the docs against the artifacts
node scripts/upstream-links-audit.cjs  # our upstream PR/issue claims against GitHub
node scripts/upstream-count-audit.cjs  # the instruction/test counts we quote from PREDICT
node scripts/outreach-link-check.cjs   # every link in the public outreach kit
node scripts/link-check.cjs            # every link in the docs and the live app
node scripts/current-quote.cjs         # the live pm-AMM quote, recomputed from chain state
node scripts/claim-payout-proof.cjs    # what a winner is actually paid, from the claim tx
node scripts/docs-coverage-report.cjs  # numbers in the docs that no audit pattern covers yet
node scripts/release-asset-check.cjs # the published release assets against the repo (run it after publishing)
node scripts/artifacts-index-audit.cjs # every artifact named in the index, every link in it resolves
node scripts/live-payload-check.cjs  # the deployed /traction.json and /markets.json against the repo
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
5. Open the [rule simulator](#/simulate) and paste any public issue — it replays the close/reopen history against a date you choose and shows the verdict with the events it counted; hit **Create a market on this issue** and the market form opens prefilled.
6. Optionally create a separate market on another open public issue. After expiry, the creator can check GitHub evidence and submit a resolution; winners can then claim.

The self-owned resolution demo (a scripted create → close → resolve run on an issue we control) is only a deterministic mechanics test. It is not presented as external usage or as proof that self-controlled incentives are sound.

## PREDICT bounty criteria — where to look

- **Traction (biggest weight):** [`artifacts/traction.json`](artifacts/traction.json) measures third-party wallets, swaps, pm-AMM volume, and swap fees from chain state. Current honest numbers: 0 third-party wallets, 0 swaps, 0 volume, 0 fees; our own 13.88 mUSDC volume and 0.2776 mUSDC in fees are excluded and labelled as such, as are every wallet we caused to exist ([`artifacts/our-wallets.json`](artifacts/our-wallets.json)).
- **Why the pm-AMM:** [Why the pm-AMM](#why-the-pm-amm-not-a-side-feature) above, and the same comparison is in-app at `#why-pmamm`.
- **Narrative:** [Why now](#why-now) plus the real-user section above.
- **Depth of pm-AMM integration:** every market, quote, swap, resolution, and claim goes through PREDICT’s SDK and program; the market rule itself lives in the on-chain market name.
- **Product today:** the five-minute judge path, the 99-second walkthrough, and `npm run test:devnet` (real create → trade → resolve → claim).
- **Standalone potential:** [Standalone potential](#standalone-potential) above.

## Project status and limits

**Incentive-design weakness:** a team trading its own issue can influence both the forecast and the outcome by choosing trivial work or timing closes and reopens. That makes prices manipulable rather than independent delivery forecasts, and financial rewards can amplify the incentive. V1 therefore focuses on public bounties and cross-team issues, where incentives are less directly self-referential, though maintainers still control issue state.

**No-resolution gap:** if the creator never submits an outcome, the market remains unsettled and winning tokens cannot be claimed. V1 has no dispute or timeout fallback.

- Devnet proof of concept, not audited and not intended for real funds.
- Burner secret keys live in browser `localStorage`; do not import a mainnet wallet or reuse the key for real assets.
- GitHub’s unauthenticated API rate limit is 60 requests/hour/IP. A 403/rate-limit during an evidence check produces a visible error, submits no outcome, and suggests retrying later or from another network; chain reading still works.
- The live traction panel reads chain directly; when the public RPC is busy it falls back to the **audited** report we publish at `/traction.json` (timestamped in the panel), so it never shows a fabricated zero and never shows nothing at all.
- The trade path treats an *unreadable* balance as unknown, not as empty: it still submits the swap and lets the chain's own error speak. Our background reads (the trade tape, the activity strip) yield while a trade is in flight, so the judge's click gets the public RPC's request budget.
- The public devnet RPC and PREDICT faucet can rate-limit visitors. Chain reads are bounded by a timeout, so a busy RPC shows "live activity is unavailable right now" instead of a spinner that never resolves — trading and settlement keep working.
- The board itself never depends on the RPC: it renders from our published index (`/markets.json`, refreshed every 30 minutes) and upgrades to live chain state when the read succeeds. A cold load measured **2.1 s** with no program-wide scan (`artifacts/board-load-check.json`), and the board still lists every market when the RPC is refusing (`artifacts/mobile-keyboard-qa.json`).
- The temporary wallet funds itself from the faucet on the **first trade**, not on page load, so browsing never spends the shared faucet quota (the faucet is capped globally for all apps). Right now the sponsor's devnet deployment is **switched off** (`402 DEPLOYMENT_DISABLED`), so that automatic funding cannot succeed - the banner says so, and **Connect wallet** or PREDICT's main site is the way to get test mUSDC. A slim strip on every page says so and offers **Fund my test wallet now**; the SOL floor is what a trade actually costs (~0.0005 SOL in fees plus ~0.002 SOL for the outcome-token account), and creating a market carries its own heavier floor because it rents four accounts.
- Resolution is creator-submitted, not dispute-protected or trustless.
- No historical price chart yet; the LP panel shows live pool value, expected daily LVR, your position and pending residuals, and supports deposit, accrual, residual claims and withdrawal.

## Engineering record

[`PATH-NOTES.md`](PATH-NOTES.md) is the project's path journal: every blocker beaten and finding landed, with the decision that produced it and what was ruled out — the Pages deployment that failed three times, a simulator that resolved the previous issue URL, a rate-limited RPC that surfaced as an unhandled rejection, and a traction audit that was undercounting our own activity.

## Open-source components

Built during the Solana Perps and Prediction Markets Hackathon. PREDICT’s SDK, burner-wallet example, and exact-quote helper are MIT-licensed open-source components; their upstream headers are retained and their use is disclosed here. Everything specific to Deadline—the issue codec, evidence resolver, market discovery, product UI, and tests—was built for this submission.

- PREDICT: https://github.com/sparkfun-labs/pm-amm
- Hackathon brief: https://hackathons.solana.com/hackathons/perps-and-prediction-markets
- pm-AMM paper: https://www.paradigm.xyz/writing/pm-amm

## Upstream contribution

We contribute back rather than only consuming the engine. Open pull requests to PREDICT: **[#13](https://github.com/sparkfun-labs/pm-amm/pull/13)** — a runnable example for the use case the sponsor’s own brief names (*“a market on every GitHub issue or tweet”*): `examples/github-issue-market/` parses an issue URL, encodes the resolution rule in the market name, and creates the market on devnet with a dry-run default and duplicate protection. It also documents the creator-submits trust boundary and the known compute-unit limit. A second PR, **[#15](https://github.com/sparkfun-labs/pm-amm/pull/15)**, adds the client-side handling for that compute-unit limit to the devnet guide, crediting the measurement to the issue that carries it. We also filed **[issue #16](https://github.com/sparkfun-labs/pm-amm/issues/16)**: the SDK's `estimateSwapOutput` returns the **pre-fee** output, so a client that shows it as “you receive” over-promises by the 2% swap fee — we include the measurement and the on-chain receipt that settles it — and we opened the **fix** as **[PR #20](https://github.com/sparkfun-labs/pm-amm/pull/20)**: a fee-aware `estimateSwapOutputNet` that applies the fee the way the program does, verified against the program by simulating the real instruction on devnet and comparing the token deltas it caused (within 1 raw unit in all four USDC-leg directions). That work also found a second sharp edge: a token→USDC swap is **not** the buy maths with the side reversed, so the SDK's mirrored sell path over-quotes by ~4×; the PR implements the program's own price-identity mechanism instead. Status: our pull requests are **open, not merged** — the sponsor lists merged contributors as authors on [predict-pm-amm.dev](https://predict-pm-amm.dev/), and we are not claiming credit we have not received.

Our findings on the program are public too: a reproduction and client-side handling of the `deposit_liquidity` compute-unit limit in [pm-amm#12](https://github.com/sparkfun-labs/pm-amm/issues/12#issuecomment-7448742190). We also filed a short builder report upstream — [pm-amm#14](https://github.com/sparkfun-labs/pm-amm/issues/14) — covering what runs on devnet, the honest traction numbers (0 third-party wallets so far) and the weak spots we know about.

## License

MIT. See `LICENSE` and `NOTICE`.
# Solana hackathon submission — submitted December 5, 2026

> **Status:** submitted to the Solana Perps & Prediction Markets hackathon on December 5, 2026, before the Dec 8, 4:00pm ET deadline (which has now passed). Paste-ready form copy lives in [`SUBMISSION-FORM.md`](SUBMISSION-FORM.md).

## Project name

Deadline

## Tagline

Will it ship? PREDICT markets for public bounties and cross-team deadlines, with evidence-guided GitHub resolution.

## Links

- Live demo: https://xshadowxiq.github.io/deadline-markets/
- Demo video: https://github.com/xShadowxIQ/deadline-markets/releases/download/v2.4.0/deadline-demo-v4.mp4
- Source: https://github.com/xShadowxIQ/deadline-markets
- External demo market (PREDICT issue #12): https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821
- External-market proof: https://github.com/xShadowxIQ/deadline-markets/blob/main/artifacts/external-demo.json
- Controlled self-owned demo: https://xshadowxiq.github.io/deadline-markets/#/market/161751696497201
- Resolved mechanics test: https://xshadowxiq.github.io/deadline-markets/#/market/233482415536131
- Verified chain proof: https://github.com/xShadowxIQ/deadline-markets/blob/main/artifacts/devnet-e2e.json

**The judge's first click is proven, not asserted.** `artifacts/trade-path-live.json` records a real browser on the deployed app clicking Buy YES on the external market: the funded burner, the exact quote (1 mUSDC → 1.95 YES, fee 0.02, minimum 1.931 at 1% slippage), the toast `Bought YES · transaction confirmed`, and the receipt `5Mc5TWvT9SFxcSy8d5KDjM5f2gYxMWqzF5tsSK5CYLvKDV2LgodNFJHfWEhNnej61XtVcREyXTpEjFrRNSMpQXmN` — confirmed on chain with `err: null`, a 5,000-lamport fee and 537,365 compute units, touching the external market PDA and the mUSDC/YES/NO mints. Regenerate it with `node scripts/trade-path-proof.cjs`.

**What was built during the hackathon:** everything in this submission. The pm-AMM program, its IDL and the SDK are unchanged — no Rust was written, no program was deployed, and no upstream code was modified to make this work; the app is a client that integrates the sponsor's engine, and the two open upstream pull requests are separate documentation contributions, not dependencies.

**Our markets are also listed in PREDICT's own devnet app** (`pm-amm-devnet.vercel.app/markets` — at the time of writing that deployment is switched off and answers **402 `DEPLOYMENT_DISABLED`**, so it is unreachable for everyone; the sponsor's main site and their DEVNET.md are up). That front end has no internal market API: it scans the pm-AMM program on devnet, so our markets are in its list by construction — visible to every builder using the sponsor's app, not only through ours. We proved it by intercepting the sponsor app's own `getProgramAccounts` call and finding all four of our live market PDAs in the account set it fetched (`artifacts/sponsor-app-listing.json`).

**Two of the six markets are external** — one on `sparkfun-labs/pm-amm#12`, one on a live SIMD discussion in `solana-foundation/solana-improvement-documents` — and the second was created through the app's own **New market** flow in a real browser (`artifacts/create-flow-live.json`: the issue preview, the on-chain market `66488752408300`, and the toast "Market created with real devnet liquidity").

**Measured traction:** 0 third-party wallets and 0 third-party swaps as of December 9, 2026 (0 pm-AMM volume, 0 fees). Project-wallet activity is excluded: 13.88 mUSDC pm-AMM volume and 0.2776 mUSDC in swap fees across all six markets. The auditable report is `artifacts/traction.json`.

## Short description

Deadline turns public bounty and cross-team GitHub issues into YES/NO markets on whether the work closes by a deadline. Bounty funders, contributors, and dependent teams can price a delivery forecast instead of relying on vague status updates. The issue identity is encoded directly in the PREDICT market name, so no private database is needed. Users create real markets with mUSDC liquidity, trade YES/NO through PREDICT’s time-aware pm-AMM, replay GitHub close/reopen events at the exact on-chain deadline, submit the proposed result, and claim winnings. Auto-funded burner wallets make the devnet demo usable without a wallet extension.

## What is new during this hackathon

The entire project was built for this hackathon: the GitHub issue codec, deterministic close/reopen resolver, paginated evidence fetcher, on-chain market discovery, responsive product UI, burner-wallet integration, test suite, devnet integration harness, and deployment.

PREDICT’s MIT-licensed SDK, burner-wallet example, and exact-quote helper are used as disclosed open-source components. Their upstream notices are retained in `NOTICE` and `LICENSE-pm-amm`.

## Why PREDICT

PREDICT supplies the financial primitive: instant two-sided liquidity, time-decaying AMM reserves, outcome tokens, collateralized settlement, and claims. Deadline adds the user and evidence layer instead of rebuilding an AMM. This submission targets both the main track and the **Best use of the pm-AMM by PREDICT** bounty.

The wedge is on the sponsor’s own list: PREDICT’s builder brief names, under **Apps**, *"a market on every GitHub issue or tweet"* ([predict-pm-amm.dev/hackathon.md](https://predict-pm-amm.dev/hackathon.md)). We built the issue half, end to end.

`JUDGING-SCORECARD.md` in the repo maps every published judging criterion — main track and sponsor bounty — to the surface and artifact that answers it, including the one criterion we currently fail (third-party traction).

## Why the pm-AMM (PREDICT bounty criteria)

PREDICT’s pm-AMM prices binary outcome tokens with **uniform loss-versus-rebalancing**: an LP’s expected loss to arbitrage stays a constant fraction of pool value at any price. The dynamic schedule `Lₜ = L₀√(T−t)` withdraws liquidity as expiry nears, so expected pool value decays linearly instead of collapsing, and the withdrawn liquidity is released to LPs continuously.

**The market page survives an unreachable chain.** With the public devnet RPC blocked, the page still shows the issue title, the resolution rule, the deadline, the issue state and author, the trust boundary and the links — only the live price and the trade form are missing, and it says so. The judge path verifies this with the chain blocked: 38 checks in that mode, 0 page errors. The walkthrough shows it on camera (the "Solana unreachable" shot at ~48 s). 

**An adversarial review of the whole product** — a judge driving the live app in a real browser, plus a code review against the upstream Rust — found five real bugs in our client, all now fixed and verified live: we were showing the liquidity parameter as if it were money (the pool value is now the same number the LP panel shows), the price-impact table always quoted buying YES while claiming to match the quote above, the simulator's "CUSTOM DEADLINE (UTC)" was parsed in the browser's local zone, a connected wallet still funded the burner, and a failed balance read rendered as zero. The mobile market page also moved the Buy button from y=3,864 to y=1,346 on a 390px phone.

**Our quote is pinned to the program's own source.** `src/lib/pm-amm-contract.test.ts` asserts each rule against the upstream Rust — the 2% fee on the USDC leg (`swap.rs`), `l_eff = l₀·√(T−t)` and the six swap directions (`pm_math.rs`), the ±5.9 z-clamp, and the curve's `base(u) = uΦ(u) + φ(u)` — and cross-checks our client quote against an independent implementation at the same net amount. It matches to the raw unit, and it matches the chain: the app quoted 1.95 YES and the chain moved 1,950,100 raw YES to the buyer.

**And the shape is shown in numbers, not adjectives:** every market page carries a live price-impact table — 1 / 5 / 25 / 100 mUSDC, the realised average price, where the pool lands, and the fee — computed with the program's own curve and fee from that market's reserves. The impact grows smoothly with size and the price stays inside 0–100%, which is exactly the property a deadline market needs: a trader's forecast can move, but it cannot run away from the pool.

- **vs. order books:** each market is one GitHub issue; an order book needs someone to quote the other side, while the pm-AMM fills both sides instantly from pooled liquidity.
- **vs. constant-product AMMs:** Uniswap-style curves are a poor fit for tokens that pay $1 or $0—LPs bleed value unevenly and nearly always lose everything at expiry.
- **vs. LMSR:** Hanson-style scoring rules price a state from a scalar pool; they do not give binary outcome tokens continuous two-sided LP liquidity that earns a fee while the market runs.
- **vs. parimutuel:** parimutuel needs stakes pooled and odds equalized at settlement; pm-AMM markets trade continuously, settle 1 winning token = 1 USDC, and check vault solvency on every swap.

Depth of integration: `createMarket` (binary, custom deadline, seeded liquidity) · exact time-aware quote from the SDK math · `swap` with a 1% slippage bound · `depositLiquidity` / `withdrawLiquidity` / permissionless `accrue` (dC_t release) / `claimLpResiduals` · `resolve` · `claim`—PREDICT’s 34 instructions and 266 tests, same program ID on devnet and mainnet. A live 10 mUSDC liquidity deposit credited **+10.197 LP shares** with a baseline → mutation → read-back diff in `artifacts/lp-proof.json`; the app’s pre-deposit quote (~10.19 shares) matched the chain.

Model caveat, stated plainly: the pm-AMM paper notes it is optimal for random-walk-like scores and less so for one-off surprises. We use it for its liquidity and LVR properties on binary markets with deterministic, verifiable resolution—not because a deadline close is a perfect random walk. Sources: [pm-AMM docs](https://predict-pm-amm.dev/) and the [Paradigm paper](https://www.paradigm.xyz/writing/pm-amm).

## Why now

Cross-team software work is now recorded in public GitHub issues, and AI-assisted delivery makes “will this actually land?” economically real for bounty funders, dependent teams, and contributors. What was missing was a primitive that can price *niche* questions—each one a single issue—without waiting for a counterparty to quote the other side. Pooled, time-decaying liquidity with continuous LP yield and 1:1 collateralized settlement is that primitive.

## Standalone potential

PREDICT’s own roadmap lists **resolution adapters, dispute windows, and a permissionless fallback** as the layer the engine still lacks. Deadline is that layer for one concrete domain, and the same shape generalizes to bounty platforms, dependency and release risk, grant milestones, and any team tracking commitments in GitHub. Next: bonded optimistic proposals · dispute window with a permissionless fallback resolver · a GitHub App that pushes close/reopen events instead of polling REST · multi-outcome markets (“which of these five issues closes first?”) · a public LP and fee dashboard. PREDICT’s 2% USDC-leg swap fee—half to the protocol, half to the market creator—lets a real product fund its own resolution infrastructure.

## Real user and problem

Bounty funders, external contributors, and teams waiting on another team’s deliverable repeatedly ask “will this issue land on time?” Deadline turns that forecast into a small, transparent market. Observers and contributors can express confidence with YES/NO positions, while the public GitHub timeline supplies an objective evidence receipt. The narrower focus is public bounties and cross-team dependencies, where the most direct incentive to bet on work you completely control is reduced.

## Why the PREDICT integration uses Solana

The market subject, deadline, reserves, outcome tokens, resolution, and payout are public on-chain state. Low fees make small markets viable. A compact `deadline:owner/repo#issue` rule in the market account makes markets permissionlessly discoverable and interpretable without a proprietary indexer.

Deadline does **not** deploy a new Solana program or claim new AMM research. Its scope is the PREDICT integration, market metadata codec, evidence-guided resolution, and user experience; PREDICT’s existing deployed program owns the AMM, tokens, collateral, and settlement.

## Judge path

The first-visit experience is verified on the live site, not just described: a brand-new browser gets its own burner wallet, which funds itself from the devnet faucet with 1,000 test mUSDC on the first trade (the burner address is per browser, so it differs for every visitor; funding on demand keeps the shared faucet quota free for other visitors). **Today that faucet is switched off** - PREDICT's whole devnet deployment answers `402 DEPLOYMENT_DISABLED` - so the burner cannot be funded automatically right now, and the app says so by name in the banner and points to PREDICT's main site for `$FAUCET_mUSDC`. The first-visit path above was recorded in `artifacts/fresh-visitor.json` when the faucet was up; **Connect wallet** is the path that works without it, and it is proven in a real browser. **Today the sponsor's devnet deployment is switched off** — it answers `402 DEPLOYMENT_DISABLED` — so the burner cannot be funded automatically right now, and the app says so in the banner instead of failing quietly: the **Get test mUSDC** button opens PREDICT's working main site for `$FAUCET_mUSDC`, and **Connect wallet** lets a judge bring their own wallet instead. The automated first-visit path was recorded while the faucet was up (`artifacts/fresh-visitor.json`); the outage is watched every 15 minutes (`artifacts/sponsor-deployment-state.json`) so this paragraph cannot quietly become wrong again, the external market opens with its rule and deadline, and the trade panel shows an exact pm-AMM quote — fee, slippage floor and payout all derived from the program's own curve, never from a rounded estimate. The recorded quote in `artifacts/trade-path-live.json` (2026-12-07, on the external market) was *pay 1 mUSDC → receive 1.951 YES, fee 0.02 mUSDC, minimum received 1.931 at 1% slippage, payout 1.951 mUSDC if YES wins*. **That number moves** — the pool has traded since and its liquidity decays with time — so the live quote you see will differ; the app re-quotes on every visit and never shows a stale one. Compute the current quote yourself with `node scripts/current-quote.cjs`. Evidence: `artifacts/fresh-visitor.json` and `artifacts/fresh-visitor.png`. A canary workflow (`.github/workflows/canary.yml`, hourly) re-runs that exact first-visit path against the deployed site with `scripts/fresh-visitor-check.cjs`, so a broken judge path shows up in our CI history instead of being discovered by a judge.

1. Open the [external demo market](https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821), whose subject is PREDICT’s public `sparkfun-labs/pm-amm#12` issue—not an issue controlled by Deadline.
2. Wait for the temporary devnet wallet. If the PREDICT faucet is down or rate-limited, the visible banner provides copy-address, SOL/mUSDC faucet, and retry actions while market browsing remains available.
3. Buy YES or NO with 1–5 mUSDC and open the confirmed Solscan transaction.
4. Inspect the external GitHub issue, exact UTC deadline, and evidence-resolution trust boundary.
5. Optionally create a market on another open public issue to exercise creation.
6. After expiry, the creator can check GitHub evidence, submit the proposed result, and winners can claim.

**Demo provenance:** the create → close → resolve demo necessarily uses a self-owned issue so the test can control close timing without interfering with an external maintainer. It proves mechanics only, not external adoption or sound incentives for self-controlled work.

If GitHub returns 403 or a shared-IP rate limit during evidence checking, the UI reports that no outcome was submitted and suggests retrying later or from another network. It never fabricates an outcome from incomplete evidence.

## Verification evidence

`artifacts/README.md` indexes every proof file with the command that regenerates it, so a reviewer can go straight from a claim to the artifact that supports it.

- 148 unit and component tests passing locally and in GitHub Actions.
- The judge path survives a throttled public RPC: the board renders from our published index and upgrades to live chain state (`artifacts/board-load-check.json` measures a 2.1 s cold load with no program-wide scan), the trade tape and traction panel degrade to an explicit "unavailable" message instead of a fabricated zero, and a phone-sized layout plus keyboard-reachability pass covers the judge on a small screen (`artifacts/mobile-keyboard-qa.json`).
- Server-side RPC filtering returns only Deadline markets instead of downloading thousands of unrelated PREDICT accounts.
- Strict TypeScript and production Vite build passing.
- Public deployment exercised in isolated Chromium at 1440px, 390px, and 320px.
- Real GitHub issue preview verified; zero page errors. The only console output during the browser suite is the public devnet RPC's websocket reconnect messages (`ws error: undefined`), which the app tolerates and retries — the browser check records them in `artifacts/browser-check.json` rather than hiding them.
- `npm run test:devnet` exercises real create → trade → GitHub close → resolve → claim and writes transaction signatures to `artifacts/devnet-e2e.json`.
- A separate external market on `sparkfun-labs/pm-amm#12` has confirmed creation and trade signatures in `artifacts/external-demo.json`.
- The 99-second captioned walkthrough shows the external market, a real UI trade, the pm-AMM liquidity panel, the rule simulator (verdict plus the GitHub events it counted), the on-chain trade tape, the live traction panel decoded from chain, the one-click path from a simulated issue to a market form, a settled market with its on-chain outcome, Solscan links, why Solana, why the pm-AMM, and the incentive caveat. Every shot is a captured frame that passes an automated blank-frame check (`artifacts/deadline-demo-v3-qc.json`: zero blank seconds).
- `artifacts/traction.json` counts successful third-party swap instructions only; creator swaps and failed transactions are excluded.
- The **product shows the same number**: the home page decodes swaps from chain for every market and reports third-party wallets, swaps, volume and fees, with the project's own trades in a separate, visibly excluded row (live evidence: `artifacts/traction-panel-live.png` — 0 third-party wallets, with the project's own swaps shown in a separate excluded row). The product and the audit use one rule, so they cannot disagree.
- The market page shows live pm-AMM activity read from chain—traders, swaps, USDC volume and swap fees—using the same methodology, so the product and the repo report cannot drift apart. A **recent-trades tape** decodes each successful swap instruction's direction and size (`USDC → NO 1.00`, `USDC → YES 2.00`) and shows the trader and timestamp; failed transactions never appear. Live evidence: `artifacts/trade-tape-live.png`.
- Every market page has one-click share links (X intent, Telegram, copy link) so visitors can bring other traders in without needing an account on our side. The site ships Open Graph and Twitter card tags with a real preview image, so a shared link renders as a product card instead of a bare URL.
- The LP panel uses PREDICT's `depositLiquidity`, `withdrawLiquidity`, permissionless `accrue` (dC_t release) and `claimLpResiduals`. A live 10 mUSDC deposit credited +10.197 LP shares with a baseline → mutation → read-back diff in `artifacts/lp-proof.json`; the app's pre-deposit quote (~10.19 shares) matched the chain.
- The **rule simulator** (`#/simulate`) lets anyone paste any public GitHub issue and replay its close/reopen history against a chosen date. It shows the verdict, the exact transitions it counted (marking any that fall after the deadline), and a link to GitHub to verify. It submits nothing on-chain and says so on screen — a judge can test our resolution rule in 15 seconds instead of waiting for a market to expire. Verified live against the deployed app and the real GitHub API (`artifacts/simulator-live.json`): open issue → NO, closed issue after its close → YES, the same issue at a deadline before its close → NO marked *after the deadline — not counted*. The simulator also closes the loop: **Create a market on this issue** opens the market form prefilled with that issue, verified live in `artifacts/simulator-funnel-live.json`.
- The external-issue outreach comment is public: https://github.com/sparkfun-labs/pm-amm/issues/12#issuecomment-7442400833
- We contribute upstream instead of only consuming the engine, with **four open pull requests**: **[#13](https://github.com/sparkfun-labs/pm-amm/pull/13)** (a runnable `examples/github-issue-market/` example for the use case the sponsor’s own brief names — *“a market on every GitHub issue or tweet”* — with a dry-run default, duplicate protection, the creator-submits trust boundary documented, and the known compute-unit limit), **[#15](https://github.com/sparkfun-labs/pm-amm/pull/15)** (client-side handling for the compute-unit limit, added to the devnet guide), **[#21](https://github.com/sparkfun-labs/pm-amm/pull/21)** (a one-line fix for an upstream CI break we found while verifying our own PR — the `Rust unit tests + Clippy` job fails on `main` because `cargo clippy -- -D warnings` treats an unused workspace dependency in `anchor/Cargo.toml` as an error; we verified on a GitHub runner that with this and #10 the whole Rust job is green), and **[#20](https://github.com/sparkfun-labs/pm-amm/pull/20)** (the **fix** for **[issue #16](https://github.com/sparkfun-labs/pm-amm/issues/16)**, where the SDK’s `estimateSwapOutput` returns the pre-fee output and a client showing it as “you receive” over-promises by the 2% swap fee — the fix is a fee-aware `estimateSwapOutputNet`, verified against the program by simulating the real instruction on devnet and comparing the token deltas it caused, within 1 raw unit in all four USDC-leg directions). Status: **open, not merged** — the sponsor lists merged contributors as authors on [predict-pm-amm.dev](https://predict-pm-amm.dev/), and we are not claiming credit we have not received. Our reproduction of the `deposit_liquidity` compute-unit limit is public in [pm-amm#12](https://github.com/sparkfun-labs/pm-amm/issues/12#issuecomment-7448742190), and our builder report upstream is [pm-amm#14](https://github.com/sparkfun-labs/pm-amm/issues/14) — it states what runs on devnet, the traction numbers (0 third-party wallets so far) and the weak spots we know about, because a submission that hides those reads worse than one that names them.

## Updating the submitted entry

The form stays editable until Dec 8. The only fields that changed since it was submitted are listed in
[`SUBMISSION-UPDATE.md`](SUBMISSION-UPDATE.md) (paste-ready, with the old and new values).

## How to reach it

Paste-ready posts for X, Discord and Telegram — including the community channels the hackathon page points to — are in [`OUTREACH.md`](OUTREACH.md). The same kit names the one thing we need from readers: someone opening the app and trading, so the chain-decoded traction count stops being zero.

## Important limitation

Resolution is evidence-guided, not trustless. PREDICT’s creator authority can bypass Deadline and submit another result through a different client. Deadline proposes the correct outcome deterministically and exposes the evidence before signing, but does not claim to remove that authority. GitHub is also a centralized evidence source. The next milestone is a bonded proposal/dispute adapter with a permissionless fallback.

**Incentive-design weakness:** a team trading its own issue can influence both the forecast and outcome by choosing trivial work or timing closes/reopens. Prices can therefore be manipulable rather than independent delivery forecasts. V1 focuses on public bounties and cross-team issues to reduce that direct self-dealing incentive, though maintainers still control issue state.

If the creator never resolves, the market remains unsettled and winning tokens cannot be claimed; V1 has no dispute or timeout fallback.

Upstream: PREDICT’s `deposit_liquidity` can exceed Solana’s 1.4M compute-unit limit in pools far from 50% ([pm-amm#12](https://github.com/sparkfun-labs/pm-amm/issues/12)). Deadline detects that failure and explains it in plain language instead of showing a raw program error; trading is unaffected.

## Submission eligibility checklist

- New project built during the hackathon: yes.
- Perpetuals or prediction-market product on Solana: yes, binary prediction markets on devnet.
- Real user and problem: bounty funders, contributors, and dependent teams forecasting public issue delivery.
- Working end-to-end demo: create, trade, resolve, claim.
- Solana-native reason: public market state, outcome tokens, low-fee settlement, no private registry.
- At least one submission link: live app and public GitHub repository.
- Open-source components disclosed: yes, in README, NOTICE, and LICENSE-pm-amm.
- One team / one submission: submit once through the owning team account.
- Main track and PREDICT sponsor bounty: explicitly identified.
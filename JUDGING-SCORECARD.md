# Judging scorecard

How this submission answers each **published** criterion, where the evidence lives, and what is still missing. Nothing here is a self-assessment of quality — every row points at something a judge can open.

Sources, re-read on **Dec 5, 2026**:

- Main track rules and judging: <https://hackathons.solana.com/hackathons/perps-and-prediction-markets#rules>
- Sponsor brief and judging notes (PREDICT): <https://predict-pm-amm.dev/hackathon.md>
- Sponsor project page (paper, deployed program, limitations): <https://predict-pm-amm.dev/>

---

## Main track — Solana Foundation, $50,000

Published judging question: *"could this be a real product that people will actually use?"* Judges look for **a real user and problem, a working end-to-end demo, a reason it belongs on Solana, and quality of execution**.

| Criterion | Our answer | Surface | Evidence | Status |
|---|---|---|---|---|
| Real user and problem | Teams, bounty hunters and open-source maintainers who need a market on **someone else's** deadline — not their own | [App](https://xshadowxiq.github.io/deadline-markets/), [Why this exists](README.md#why-this-exists) | The live board's first market is on `sparkfun-labs/pm-amm#12`, an issue Deadline does not control | **Proven** (problem); **gap** (users — see traction) |
| First-visit path | A new visitor's browser creates its own burner wallet, then sees a live pm-AMM quote — verified on the live site and re-checked hourly by the in-repo canary workflow | [`artifacts/fresh-visitor.json`](artifacts/fresh-visitor.json), [`artifacts/fresh-visitor.png`](artifacts/fresh-visitor.png), [`.github/workflows/canary.yml`](.github/workflows/canary.yml) | Hourly canary | **Proven** |
| Market creation, proven live | The shipped **New market** flow, driven in a real browser on the deployed app, previewed a live GitHub issue and created the market on devnet with real seeded liquidity — market `66488752408300` on `solana-foundation/solana-improvement-documents#747`, a second external market on a live SIMD discussion in the canonical Solana repo | [`artifacts/create-flow-live.json`](artifacts/create-flow-live.json) | `node scripts/create-flow-proof.cjs` | **Proven** |
| The judge's first click, proven live | A real browser on the deployed app clicked Buy YES on the external market and got a confirmed swap — not a script, not a recording: the funded burner, the exact quote, the confirmation toast and the receipt `5Mc5TWvT9SFxcSy8d5KDjM5f2gYxMWqzF5tsSK5CYLvKDV2LgodNFJHfWEhNnej61XtVcREyXTpEjFrRNSMpQXmN` (`err: null`, 537,365 CU, the external market PDA and the mUSDC/YES/NO mints in the same transaction) | [`artifacts/trade-path-live.json`](artifacts/trade-path-live.json) | `node scripts/trade-path-proof.cjs` | **Proven** |
| Whole judge path in one verified run | One live walkthrough covering all ten judge-facing surfaces, with 35 checks live, and the same 34 when the chain read has to fall back and per-step screenshots — including the market page **with the chain blocked**, which must still show the rule, the GitHub evidence and the trust boundary | One live walkthrough covering all ten judge-facing surfaces, with 35 checks live, and the same 34 when the chain read has to fall back and per-step screenshots | [`artifacts/judge-path-report.json`](artifacts/judge-path-report.json) | `node scripts/judge-path-check.cjs` | **Proven** |
| Working end-to-end demo | Burner wallet → create market → swap → provide liquidity → evidence check → on-chain resolution → claim | [App](https://xshadowxiq.github.io/deadline-markets/), [99-second walkthrough](https://github.com/xShadowxIQ/deadline-markets/releases/download/v2.4.0/deadline-demo-v4.mp4) | [`artifacts/devnet-e2e.json`](artifacts/devnet-e2e.json) (create → trade → resolve → claim, 0 YES tokens left), [`artifacts/lp-proof.json`](artifacts/lp-proof.json) (one deposit, read-back diff), [`artifacts/external-demo.json`](artifacts/external-demo.json) | **Proven** |
| Reason it belongs on Solana | Market state, settlement, fees and the outcome are public on-chain; the resolution rule travels inside the on-chain market name; no private database needed for the market lifecycle; every swap is solvency-checked by the program | [Why Solana + PREDICT](README.md#why-solana--predict), in-app `#why-pmamm` | [`artifacts/external-demo.json`](artifacts/external-demo.json), Solscan links in-product | **Proven** |
| Quality of execution | 147 unit/component tests, browser suites at 1440/390/320 px plus a phone-sized layout and keyboard-reachability pass, CI that builds and publishes, per-market on-chain activity read live, honest limits named before judges find them | [Repo](https://github.com/xShadowxIQ/deadline-markets), [Verify](README.md#verify) | `artifacts/browser-check.json`, `artifacts/mobile-keyboard-qa.json`, `artifacts/judge-path-report.json` (35/35 checks) | **Proven** |

---

## Sponsor bounty — "Best use of the pm-AMM by PREDICT" ($1,000)

The sponsor's brief asks for **a working app anyone can open and use** (deployed URL, burner wallets so the jury can trade in one tap) with **an interesting use case for prediction markets**, and names the areas it wants built on: *"resolution, multi-outcome coherence, apps, tooling"*.

| Criterion | Our answer | Surface | Evidence | Status |
|---|---|---|---|---|
| Working app, one tap | Deployed devnet app; the browser burner wallet is created automatically and funds itself from the faucet on the first trade, so no extension and no manual devnet setup | App header, trade panel note, funding banner on failure | [`src/lib/burner.ts`](src/lib/burner.ts), [`artifacts/fresh-visitor.json`](artifacts/fresh-visitor.json), visible fallback if the faucet refuses | **Proven** |
| Interesting use case | Any public GitHub issue becomes a YES/NO "will it close by the deadline?" market. The sponsor's own brief lists this idea under **Apps**: *"a market on every GitHub issue or tweet"* — we built the issue half | [Why this exists](README.md#why-this-exists), in-app | Live external market on `sparkfun-labs/pm-amm#12` | **Proven** |
| Depth of pm-AMM integration | `createMarket`, `swap` (both legs), `depositLiquidity`, `withdrawLiquidity`, permissionless `accrue` (dC_t release), `claimLpResiduals`, `resolve`, `claimWinnings` — all through PREDICT's SDK, with the PM math used for quotes, pool value, daily LVR and LP shares | [LP panel](README.md#provide-liquidity-and-the-one-known-pm-amm-limit) | [`artifacts/lp-proof.json`](artifacts/lp-proof.json): one 10 mUSDC deposit credited **+10.197 LP shares**, and the app's pre-sign quote (~10.19 shares) matched the chain | **Proven** |
| Why the pm-AMM | Uniform LVR across price and time, `Lₜ = L₀√(T−t)` decay, liquidity released to LPs continuously, on-chain solvency check per swap — plus the honest caveat that the model is weaker for one-off surprises | [Why the pm-AMM](README.md#why-the-pm-amm-not-a-side-feature), in-app `#why-pmamm` | Video card and app section | **Proven** |
| Product today | A deployed app with real markets, real trades, real liquidity and real settlement on devnet — plus a rule simulator that lets a stranger test the resolution rule on any issue and open a market on it in one click | [App](https://xshadowxiq.github.io/deadline-markets/) | [`artifacts/traction.json`](artifacts/traction.json), [`artifacts/traction-live.json`](artifacts/traction-live.json) | **Proven** |
| Standalone potential | Any public issue in any repo is a market candidate; the codec and resolver are generic, so pointing the same front end at the mainnet program is a configuration change (program id, RPC endpoint, collateral mint) rather than a rewrite. Open-sourced under MIT | [Standalone potential](README.md#standalone-potential) | [`LICENSE`](LICENSE), [`NOTICE`](NOTICE) | **Partial** — mainnet deployment is out of scope for this devnet submission |
| Third-party traction | **0 third-party wallets, 0 swaps, 0 volume, 0 fees.** We exclude our own 9 swaps (13.88 mUSDC volume, 0.2776 mUSDC fees) — and every wallet we caused to exist, burners included, each listed with its reason in [`artifacts/our-wallets.json`](artifacts/our-wallets.json) — and they are labelled — and the **product shows the same split live** on the home page, decoded from chain with the identical rule | [`artifacts/traction.json`](artifacts/traction.json), in-app live traction panel (`artifacts/traction-panel-live.png`) | Chain-decoded, regenerated on every publish | **GAP — ours, and the largest one** |
| Community contribution | We contribute upstream instead of only consuming the engine: three open PRs — a runnable example for the sponsor's own "market on every GitHub issue" idea, client-side handling for the compute-unit limit in the devnet guide, and a **fee-aware swap quote** that fixes the pre-fee `estimateSwapOutput` we reported, verified against the program on devnet by simulating the real instruction and comparing the token deltas it caused (within 1 raw unit in all four USDC-leg directions) | [pm-amm#13](https://github.com/sparkfun-labs/pm-amm/pull/13), [pm-amm#15](https://github.com/sparkfun-labs/pm-amm/pull/15), [pm-amm#20](https://github.com/sparkfun-labs/pm-amm/pull/20) | Verified against the live devnet market it resolves and against the program itself; **open, not merged** — the sponsor lists merged contributors as authors, and we claim nothing before that happens | **Partial** |

---

| A dry shared faucet | The devnet faucet grants test mUSDC but its SOL drip stops when its reserve runs low, so a judge's first trade can fail on the network fee. We now: (a) name the missing fee in the banner, (b) set the SOL floors from measured costs, (c) let a visitor **connect their own devnet wallet** (Phantom/Solflare/Backpack) so their own SOL pays the fee — proven in a real browser (`artifacts/connect-wallet-check.json`), and (d) publish the burner address so the judge can fund it at any public devnet faucet. |
| Adversarial review | Two lanes (a judge in a real browser, and a code review against the upstream Rust) were run against the current build | This document's fixes: the pool value now equals the LP panel's, the impact table follows the quote's side, the simulator's UTC deadline is parsed as UTC, a connected wallet is really used, failed reads say "unknown" | **Fixed** |
| Known risks to our own score |

Stated here so a judge does not have to find them:

- **The field grew all week.** The official page showed 289 submissions and 1,708 registered when this
  scorecard was last refreshed (`artifacts/rules-check.json` re-reads it); submissions close Dec 8 at
  4:00pm ET and judging runs through Dec 15.

- **Traction is zero outside our own wallets.** The chain contains no third-party trade yet. The chain-decoded number is published rather than described, and it updates automatically.
- **Self-referential risk.** A team trading its own issue can influence both the forecast and the outcome. V1 therefore focuses on public bounty and cross-team issues, and the self-owned case in the demo is labelled a mechanics test, not external usage.
- **The resolution authority is centralized.** The UI proposes the GitHub-derived outcome, but the creator can still submit the other outcome on-chain from another client. There is no dispute or timeout path in V1.
- **The faucet and public RPC can rate-limit a visitor.** The funding banner shows a copy-address, a SOL faucet, the PREDICT faucet and a retry, so the judge path cannot die silently at step 1.
- **The shared devnet faucet currently grants mUSDC but not devnet SOL.** Its SOL drip stops when the faucet's own reserve gets low, so a brand-new browser wallet can hold test mUSDC and still be unable to pay a network fee. The app says exactly what is missing (`copy the address, get a little SOL, Retry`) and the funding floor is now what a trade actually costs, so a wallet with a little SOL is not locked out. This is a property of the shared devnet environment, not of Deadline — but it is the most likely thing to make a judge's first click fail, so it is named here.
- **PREDICT's own limits are inherited.** Single-key upgrade authority, no third-party audit, centralized resolution, and a `deposit_liquidity` compute-unit limit in pools far from 50% ([pm-amm#12](https://github.com/sparkfun-labs/pm-amm/issues/12)). Deadline explains the last one in plain language instead of showing a raw program error.

---

## Verify in three minutes

1. Open the external market: <https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821> — its subject is an issue Deadline does not control.
2. Buy YES or NO with a few test mUSDC, then open the Solscan link in the app.
3. Read the traction artifact: [`artifacts/traction.json`](artifacts/traction.json) — the honest number, including the zeros and the exclusions.
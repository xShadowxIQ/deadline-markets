# Deadline — paste-ready hackathon submission

Everything below is ready to copy into the official form. The form is login-gated (`hackathons.solana.com/hackathons/perps-and-prediction-markets/submit`), so it could not be pre-filled programmatically.

**Choose these tracks/bounties:** `Main track` **and** `Best use of the pm-AMM by PREDICT`.

**Already submitted?** Only the fields that changed are in [`SUBMISSION-UPDATE.md`](SUBMISSION-UPDATE.md) — video URL, test count, the live trade proof, and the explicit "built during the hackathon" sentence. Everything below is the full copy.

---

## Project name

```
Deadline
```

## Tagline (short version — 53 characters)

```
Will it ship? Prediction markets on GitHub deadlines.
```

**Alt tagline (42 characters), if the field is stricter:**

```
Prediction markets for software deadlines.
```

## One-liner (109 characters)

```
Deadline turns public GitHub issues into YES/NO "will it close by the deadline?" markets on PREDICT's pm-AMM.
```

## Short description (896 characters, use if the field is small)

**Tighter variant (if the field is stricter still):**

```
Deadline turns a public GitHub issue into a YES/NO "will it close by the deadline?" market on PREDICT's pm-AMM. The rule lives on-chain as deadline:owner/repo#issue; GitHub's close/reopen history proposes the outcome at expiry. A rule simulator replays any issue's history against a date, so a judge can check the rule in 15 seconds. Devnet only; test funds have no value.

Live: https://xshadowxiq.github.io/deadline-markets/
```

```
Deadline is a prediction market for public bounties and cross-team GitHub deadlines: paste a public issue and get a YES/NO market with an on-chain deadline; at expiry GitHub's close/reopen history proposes the outcome, which the creator submits on-chain. Built during the hackathon on PREDICT's unchanged program.

Every quote, swap and settlement runs through PREDICT's pm-AMM (uniform LVR, dynamic L_t = L₀√(T−t) liquidity, LP yield). The rule lives on-chain as deadline:owner/repo#issue.

Two of the six live markets are external (a PREDICT issue and a Solana SIMD discussion). A rule simulator replays any issue's history against a date, so a judge can check the rule in 15 seconds without a wallet. Devnet only; test funds have no value.

Live: https://xshadowxiq.github.io/deadline-markets/
Video: https://github.com/xShadowxIQ/deadline-markets/releases/download/v2.4.0/deadline-demo-v4.mp4
```

## Full description (use if the field is generous)

```
Deadline is a prediction market for public bounties and cross-team GitHub deadlines: a market on one issue answers "will this close by the deadline?"

Why it exists: bounty funders, dependent teams and contributors price delivery risk differently, but today the forecast lives in a status update. Deadline makes it explicit and tradable, with the evidence public. The wedge is on the sponsor's own list: PREDICT's builder brief names, under Apps, "a market on every GitHub issue or tweet" — we built the issue half.

How it works: a public GitHub issue becomes a PREDICT binary market whose name encodes the resolution rule (deadline:owner/repo#issue). Traders buy YES or NO through PREDICT's pm-AMM with exact time-aware quotes and a 1% slippage bound. After expiry, the app replays the issue's closed/reopened timeline through the exact on-chain deadline and proposes the outcome; the market creator submits it on-chain and winners claim 1 USDC per winning token.

Why the pm-AMM, and not something else: outcome tokens pay $1 or $0, and a Uniswap-style constant-product curve or Hanson's LMSR give LPs badly matched liquidity that bleeds unevenly and collapses at expiry. PREDICT's pm-AMM prices outcome tokens with uniform loss-versus-rebalancing and a dynamic L_t = L₀√(T−t) liquidity schedule, so expected pool value decays linearly while withdrawn liquidity is released to LPs continuously. It fills both sides instantly from pooled liquidity — essential when every market is one niche issue — and settles 1 winning token = 1 USDC with an on-chain solvency check on every swap. Honest caveat: the paper notes the model is less suited to one-off surprises; we use it for liquidity and LVR on binary markets with deterministic, verifiable resolution.

Why Solana: market state, liquidity, settlement and the resolution rule are public on-chain, there is no private market registry, small markets stay cheap, and anyone can discover and price them.

Built during the hackathon: everything above — the issue codec, deterministic close/reopen resolver, paginated GitHub evidence fetcher, on-chain market discovery and filtering, the product UI, burner-wallet integration, the pm-AMM integration layer (create, quote, swap, provide liquidity, permissionless dC_t accrual, claim residuals, resolve, claim), the test suite (148 tests), the devnet create→trade→resolve→claim harness, the live liquidity-deposit proof, the live UI trade and market-creation proofs, the rule simulator, the chain-decoded trade tape, the in-product live traction panel, the public markets API, the 99-second walkthrough and the deployment. **The pm-AMM program, its IDL and the SDK are unchanged** — no Rust, no program deploy, no upstream code was modified to build this, and our app does not depend on any of our own pull requests; the three open pull requests to the sponsor are separate contributions (two documentation, one an SDK fee-aware quote), not dependencies.

The judge's first click is proven: a real browser on the deployed app clicked Buy YES on the external market and got a confirmed swap (artifacts/trade-path-live.json, regenerate with node scripts/trade-path-proof.cjs). Traction, measured on-chain: 0 third-party wallets and 0 third-party swaps so far (0 pm-AMM volume, 0 fees) — our own 9 swaps / 13.88 mUSDC volume / 0.2776 mUSDC in fees are excluded and labelled in artifacts/traction.json, as is every wallet we created ourselves (artifacts/our-wallets.json lists them with reasons) — the market page applies the same rule, so its trader count cannot contradict this panel. We publish the raw numbers rather than projections; a monitor we run every 30 minutes reports real on-chain changes in artifacts/traction-live.json.

Known limits, stated up front: resolution is creator-submitted rather than dispute-protected, and V1 deliberately scopes to cross-team and public-bounty issues because betting on your own deadline is weak incentive design.
```

## Links

```
Live app:      https://xshadowxiq.github.io/deadline-markets/
Video:         https://github.com/xShadowxIQ/deadline-markets/releases/download/v2.4.0/deadline-demo-v4.mp4
Source:        https://github.com/xShadowxIQ/deadline-markets
External demo: https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821
Traction:      https://github.com/xShadowxIQ/deadline-markets/blob/main/artifacts/traction.json
API:           https://xshadowxiq.github.io/deadline-markets/markets.json
Scorecard:     https://github.com/xShadowxIQ/deadline-markets/blob/main/JUDGING-SCORECARD.md
```

## Tech stack

```
React 19 + TypeScript + Vite · @pm-amm/sdk 0.2.0 (PREDICT) · @solana/web3.js · @anchor-lang/core
Solana devnet (program GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y) · GitHub REST API
Vitest + Testing Library (148 tests) · Playwright browser regressions · GitHub Actions + Pages
```

## Before you hit submit

1. Sign in with a Solana wallet, Google, or an email magic link.
2. Paste the **one-liner** as the tagline, the **short description** if the box is small, otherwise the **full description**.
3. Add all five links above (the rules require at least one).
4. Select **both** Main track and **Best use of the pm-AMM by PREDICT**.
5. Invite teammates in the form if this is a team submission (one submission per team).
6. Re-check the traction line against `artifacts/traction.json` — if real users traded before you submit, update the number and say so.
7. Run `node scripts/rules-check.cjs` — it re-reads the official page and lists every stated requirement against how this entry satisfies it (artifact: `artifacts/rules-check.json`).
8. Make sure the description states **what was built during the hackathon** — the rules score that explicitly, and our copy says the program/IDL/SDK are unchanged and everything else is ours.
9. Keep the devnet-only caveat and the creator-submits trust boundary: they are the two most credible sentences in the entry.
10. Submissions closed on Dec 8, 4:00pm ET. If the form still accepts edits, the copy in this file is the current version; the repo, the live app and release v2.4.0 are the source of truth.

## If a judge asks in one sentence

> Deadline turns a public GitHub issue into a YES/NO "will it close by the deadline?" market that trades on PREDICT's pm-AMM and settles against the issue's own event history.
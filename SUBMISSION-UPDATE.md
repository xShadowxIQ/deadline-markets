# Submission update — paste-ready (v2.4.0)

You already submitted the entry. If the form is still editable, these are the only fields that need
replacing so the entry matches the current build. Everything else in `SUBMISSION-FORM.md` is unchanged.

Every number below is checked by `node scripts/docs-number-audit.cjs`, which fails if any of them drifts
from the artifacts or the live test suite.

## 1. Links to swap

| Field | Old | New |
|---|---|---|
| Video | `.../releases/download/v1.5.0/deadline-demo-v3.mp4` | `https://github.com/xShadowxIQ/deadline-markets/releases/download/v2.4.0/deadline-demo-v4.mp4` |
| Source | unchanged | `https://github.com/xShadowxIQ/deadline-markets` |
| App | unchanged | `https://xshadowxiq.github.io/deadline-markets/` |

## 2. One sentence to add to the description

> The judge's first click is proven: a real browser on the deployed app clicked Buy YES on the external
> market and produced a confirmed swap (`5Mc5TWvT9SFxcSy8d5KDjM5f2gYxMWqzF5tsSK5CYLvKDV2LgodNFJHfWEhNnej61XtVcREyXTpEjFrRNSMpQXmN`, `err: null`), verified on devnet.

## 2b. If you want to replace the short description

The description below folds in the strongest facts proven since you submitted. It is 678 characters,
which fits the field the current copy uses (896) — and leaves room if the form counts differently.

```
Deadline turns a public GitHub issue into a YES/NO "will it close by the deadline?" market on PREDICT's pm-AMM. The rule lives on-chain as deadline:owner/repo#issue; GitHub's close/reopen history proposes the outcome at expiry. A rule simulator replays any issue's history against a date, so a judge can check the rule in 15 seconds. Two of six live markets are external (a PREDICT issue, a Solana SIMD). Our quotes are pinned to the program's source, and market creation, trading and settlement are proven on devnet. Traction counts exclude every wallet we created, listed with reasons. Devnet only; test funds have no value.

Live: https://xshadowxiq.github.io/deadline-markets/
```

**Tighter (461 characters), if the field is stricter still:**

```
Deadline turns a public GitHub issue into a YES/NO "will it close by the deadline?" market on PREDICT's pm-AMM. The rule lives on-chain as deadline:owner/repo#issue; GitHub's close/reopen history proposes the outcome at expiry. A rule simulator replays any issue's history against a date so a judge can check the rule in 15 seconds. Two of six live markets are external. Devnet only; test funds have no value.

Live: https://xshadowxiq.github.io/deadline-markets/
```

## 3. Numbers to update

| Claim | Old | New |
|---|---|---|
| Tests | 63 | **148** unit and component tests |
| Video length | 89 seconds | **99 seconds** |
| Our own activity (excluded from traction) | 5 swaps / 9.90 mUSDC / 0.198 mUSDC fees | **9 swaps / 13.88 mUSDC / 0.2776 mUSDC fees** (two of them from an in-app burner we identified as ours and excluded, one from a trade that landed after the SDK's 30-second confirmation window - the app now waits and checks itself) |
| Third-party traction | 0 wallets / 0 swaps | **unchanged: 0 wallets / 0 swaps** — still the honest number, and now provably so: our own wallets are excluded by a committed list (`artifacts/our-wallets.json`) that the app, the API and the report all read |
| Judge path | 18 checks | **35 checks** live against the deployed site, 0 page errors (38 when the chain read has to fall back) |

## 4. Optional: what is new since you submitted

- **An adversarial review of the whole product** (a judge in a real browser, plus a code review against the
  upstream Rust) found five real bugs, all now fixed and verified live: the pool value was overstated ~2.5x
  because we were showing the liquidity parameter instead of the money; the price-impact table always quoted
  buying YES while claiming to match the quote above; the simulator's "CUSTOM DEADLINE (UTC)" was parsed in
  the browser's local zone (a five-hour shift in EST); a connected wallet still funded the burner; and a
  failed balance read rendered as zero.
- **The mobile market page now puts the trade form near the top** (the Buy button moved from y=3,864 to
  y=1,346 on a 390px phone).

- **Our own traction counter caught us counting ourselves.** The monitor reported our first non-zero traction
  ever — 1 third-party wallet, 2 swaps — and the chain showed it was our own burner wallet, alive for four
  minutes. We now exclude every wallet we caused to exist, each listed with its reason in
  `artifacts/our-wallets.json`, and the app, the public API and the report all read that one list. The
  honest number is unchanged: 0 third-party wallets, 0 third-party swaps.
- **A second adversarial wave, whose HIGH finding was ours again:** with the public devnet RPC rate-limited
  the market page lost the trade form and "Retry" did nothing (it re-ran a 12k-account scan). The first paint
  is now short-budget and scan-free; Retry is fast. Six MEDIUM contradictions between our own screens went
  with it — a Sell NO impact row labelled YES, the market page counting our burner as a trader, LP-yield copy
  that contradicted the page's own fee disclosure, an empty traction panel when the chain client was null, an
  "8 wallets" label for 8 swaps, and a swap with no USDC leg counting as traction.

- A **rule simulator** (`#/simulate`) that replays any public issue's close/reopen history against a chosen
  date, with a one-click path from a simulated issue to a prefilled market form.
- **A public JSON API** for the board (`/markets.json`) and a **trade tape** that decodes every swap from chain.
- **A liquidity panel**: pool value, expected daily LVR, LP shares, and the permissionless `dC_t` accrual.
- **Resilience work**: the board renders even when the public devnet RPC refuses, the traction panel falls
  back to the audited report, and the funding action is available on every page.
- **A second external market** on `solana-foundation/solana-improvement-documents#747`, created through the app's own New market flow in a real browser (market `66488752408300`) — six markets on devnet now, two of them external.
- **A live price-impact table** on every market page: 1 / 5 / 25 / 100 mUSDC with the realised average
  price, where the pool lands, and the fee, computed with the program's own curve — the pm-AMM's shape in
  numbers rather than adjectives.
- **Connect your own wallet**: Phantom / Solflare / Backpack can sign the trades, so a judge whose devnet
  SOL already works can trade even when the shared faucet has no SOL to give.
- **Our markets are listed in PREDICT's own devnet app** — their front end has no internal market
  API, it scans the pm-AMM program on chain, so every Deadline market is in its list by construction.
  We proved it by intercepting their chain read: all four of our live market PDAs came back in the
  account sets they fetched (`artifacts/sponsor-app-listing.json`). (Their devnet deployment is
  switched off at the moment, so their URL answers 402; ours is up.)
- **Four upstream contributions**: a runnable GitHub-issue market example (PR #13), the client-side
  handling for the compute-unit limit (PR #15) and a measured SDK finding — `estimateSwapOutput` returns
  the pre-fee output, so a client showing it as "you receive" over-promises by the 2% swap fee (issue #16) —
  with the **fix** opened as PR #20: a fee-aware quote verified against the program by simulating the real
  instruction on devnet and comparing the token deltas it caused (within 1 raw unit in all four USDC-leg
  directions). It also found that a token→USDC swap is not the buy maths with the side reversed, so the
  mirrored sell path over-quotes by ~4×. And **PR #21**: a one-line fix for an upstream CI break we found while verifying our own PR — the `Rust unit tests + Clippy` job fails on `main` because `cargo clippy -- -D warnings` treats an unused workspace dependency in `anchor/Cargo.toml` as an error; verified on a GitHub runner that with it and PR #10 the whole Rust job is green. All open, and marked as such.

## 5. What not to change

- Do **not** inflate traction. `0 third-party wallets / 0 third-party swaps` is the number, and naming the
  weakness is worth more to a judge than a larger-sounding claim.
- Keep the devnet-only caveat and the creator-submits trust boundary. They are the two most credible sentences
  in the entry.

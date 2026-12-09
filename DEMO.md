# Demo recording

**Published cut:** 99 seconds, built from individually verified frames of the live app (per-second QC: zero
blank seconds — `artifacts/deadline-demo-v4-qc.json`).

[Download the MP4](https://github.com/xShadowxIQ/deadline-markets/releases/download/v2.4.0/deadline-demo-v4.mp4)
· [release v2.4.0](https://github.com/xShadowxIQ/deadline-markets/releases/tag/v2.4.0)

An earlier 17-second cut (v1.0.0, `deadline-demo.mp4`) still exists in the release history; this file
describes the current one.

## Shots

1. **Problem and product** — the board, the hero, and what a GitHub deadline has to do with a price.
2. **Why Solana, why the pm-AMM** — public market state, pooled liquidity, uniform loss-versus-rebalancing,
   `L_t = L₀√(T−t)`, and the honest caveat about one-off surprises.
3. **The board** — three open markets, two of them on issues we do not control.
4. **Live traction** — decoded from chain, with our own swaps excluded and labelled (OUR SWAPS (EXCLUDED)).
5. **The external market** — `sparkfun-labs/pm-amm#12`, the rule, and an exact pm-AMM quote.
6. **What a trade costs here** — the live price-impact table: 1 / 5 / 25 / 100 mUSDC with the realised
   average price (labelled with the side it is about), where the pool lands, and the fee, computed with the
   program's own curve.
7. **With Solana unreachable** — the same market page, still readable: the issue title, the rule, the
   deadline, the issue state and author, the trust boundary.
8. **Live pm-AMM activity** — the swap tape read from chain.
9. **Liquidity** — pool value, expected daily LVR, LP shares, and the permissionless `dC_t` accrual.
10. **The rule simulator** — any issue's close/reopen history replayed against a date, with the events it counted.
11. **The simulator's create action** — one click from a simulated issue to a prefilled market form.
12. **Settlement** — a resolved market with its on-chain outcome and explorer links.
13. **The proof** — the live create, trade, liquidity-deposit and resolution receipts.
14. **The caveat and the CTA** — creator-submitted resolution, devnet only, and where to go next.

## What is proven on camera

- The create flow: a real browser on the deployed app previewed a live GitHub issue and created market
  `66488752408300` on devnet (`artifacts/create-flow-live.json`).
- The trade: a real Buy YES click produced a confirmed swap —
  `5Mc5TWvT9SFxcSy8d5KDjM5f2gYxMWqzF5tsSK5CYLvKDV2LgodNFJHfWEhNnej61XtVcREyXTpEjFrRNSMpQXmN`
  (`err: null`, 537,365 CU, the external market PDA and the mUSDC/YES/NO mints in the same transaction;
  `artifacts/trade-path-live.json`).
- The liquidity deposit: 10 mUSDC credited **+10.197 LP shares**, read back from chain
  (`artifacts/lp-proof.json`).

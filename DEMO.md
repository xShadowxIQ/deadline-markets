# Demo recording

**Published cut:** 17 seconds, real public app and real devnet transactions. No mock chain state. The MP4 ends on the resolved YES market and its claim link.

[Download the MP4](https://github.com/xShadowxIQ/deadline-markets/releases/download/v1.0.0/deadline-demo.mp4)

## Narration and shots

1. **0:00–0:06 — Problem and product**
   - Shot: Deadline home with the open and resolved markets.
   - “Deadline turns a GitHub issue into a market on whether the work ships on time.”

2. **0:06–0:15 — Solana-native market**
   - Shot: Open the seven-day issue #2 market; highlight the issue identity, live probability, deadline, and trade quote.
   - “The issue and deadline live in the PREDICT market account. Its pm-AMM supplies instant YES and NO liquidity.”

3. **0:15–0:27 — Real trade**
   - Shot: Buy 1 mUSDC of NO in the open market. Show the confirmed toast and Solscan transaction link.
   - “This is a real devnet swap with an exact quote and a one-percent slippage bound—not a simulated interface.”

4. **0:27–0:38 — Evidence and resolution**
   - Shot: Issue #1’s closed GitHub receipt, then the resolved YES market.
   - “After expiry, Deadline replays every close and reopen event through the exact on-chain deadline. The creator sees the verdict before signing it.”

5. **0:38–0:48 — Settlement and proof**
   - Shot: Resolved YES view and chain account links. Show `artifacts/devnet-e2e.json` if useful.
   - “Winning tokens settle for one mUSDC each. The integration proof records create, trade, resolve, and claim signatures.”

6. **0:48–0:55 — Close**
   - Shot: Home and public repository.
   - “Deadline is open source, static, and uses disclosed PREDICT components. Try the live devnet app.”

## Honest limitation to mention if time permits

“Resolution is evidence-guided, not yet trustless: PREDICT’s creator authority can bypass the UI. The next milestone is a bonded dispute adapter.”

## Reproduce

After `artifacts/devnet-e2e.json` exists:

```bash
npm run record:demo
```

The script imports the devnet-only integration wallet into the browser context, records the public app with Playwright, performs one real 1 mUSDC trade on issue #2, and saves the video under `artifacts/`.

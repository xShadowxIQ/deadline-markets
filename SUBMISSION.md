# Solana hackathon submission draft

## Project name

Deadline

## Tagline

Will it ship? Prediction markets for software deadlines, resolved against GitHub evidence.

## Links

- Live demo: https://xshadowxiq.github.io/deadline-markets/
- Demo video: https://github.com/xShadowxIQ/deadline-markets/releases/download/v1.0.0/deadline-demo.mp4
- Source: https://github.com/xShadowxIQ/deadline-markets
- Open demo market: https://xshadowxiq.github.io/deadline-markets/#/market/161751696497201
- Resolved market: https://xshadowxiq.github.io/deadline-markets/#/market/233482415536131
- Verified chain proof: https://github.com/xShadowxIQ/deadline-markets/blob/main/artifacts/devnet-e2e.json

## Short description

Deadline turns any public GitHub issue into a YES/NO market on whether it closes by a deadline. Engineering teams can price a release forecast instead of relying on vague status updates. The issue identity is encoded directly in the PREDICT market name, so no private database is needed. Users create real markets with mUSDC liquidity, trade YES/NO through PREDICT’s time-aware pm-AMM, replay GitHub close/reopen events at the exact on-chain deadline, submit the result, and claim winnings. Auto-funded burner wallets make the devnet demo usable without a wallet extension.

## What is new during this hackathon

The entire project was built for this hackathon: the GitHub issue codec, deterministic close/reopen resolver, paginated evidence fetcher, on-chain market discovery, responsive product UI, burner-wallet integration, test suite, devnet integration harness, and deployment.

PREDICT’s MIT-licensed SDK, burner-wallet example, and exact-quote helper are used as disclosed open-source components. Their upstream notices are retained in `NOTICE` and `LICENSE-pm-amm`.

## Why PREDICT

PREDICT supplies the financial primitive: instant two-sided liquidity, time-decaying AMM reserves, outcome tokens, collateralized settlement, and claims. Deadline adds the user and evidence layer instead of rebuilding an AMM. This submission targets both the main track and the **Best use of the pm-AMM by PREDICT** bounty.

## Real user and problem

Software teams repeatedly ask “will this issue or release land on time?” Deadline turns that forecast into a small, transparent market. Maintainers and teammates can express confidence with YES/NO positions, while the public GitHub timeline supplies an objective receipt. It is useful for release planning, hackathon milestones, bug-fix estimates, and public accountability.

## Solana-native value

The market subject, deadline, reserves, outcome tokens, resolution, and payout are public on-chain state. Low fees make small team markets viable. A compact `deadline:owner/repo#issue` rule in the market account makes markets permissionlessly discoverable and interpretable without a proprietary indexer.

## Judge path

1. Open the live app; a temporary devnet wallet is created and funded automatically when the PREDICT faucet has capacity.
2. Select **New market** and paste an open public GitHub issue.
3. Choose **6 minutes** for a fast demo, inspect the real issue preview, and create with 50 mUSDC.
4. Buy YES or NO and open the confirmed Solscan transaction.
5. For a YES demo, close an issue you control before expiry.
6. After expiry, choose **Check GitHub evidence**, inspect the verdict and reason, then resolve with the same creator wallet.
7. Claim winning tokens. The open seven-day market on issue #2 is available for visitors who only want to trade.

## Verification evidence

- 14 unit and component tests passing locally and in GitHub Actions.
- Server-side RPC filtering returns only Deadline markets instead of downloading thousands of unrelated PREDICT accounts.
- Strict TypeScript and production Vite build passing.
- Public deployment exercised in isolated Chromium at 1440px, 390px, and 320px.
- Real GitHub issue preview verified; zero page errors or unexpected console errors.
- `npm run test:devnet` exercises real create → trade → GitHub close → resolve → claim and writes transaction signatures to `artifacts/devnet-e2e.json`.
- A separate real browser trade is confirmed in `artifacts/demo-browser-check.json` and recorded in the 17-second demo video.

## Important limitation

Resolution is evidence-guided, not trustless. PREDICT’s creator authority can bypass Deadline and submit another result through a different client. Deadline makes the correct outcome deterministic and inspectable, but does not claim to remove that authority. GitHub is also a centralized evidence source. The next milestone is a bonded proposal/dispute adapter with a permissionless fallback.

## Submission eligibility checklist

- New project built during the hackathon: yes.
- Perpetuals or prediction-market product on Solana: yes, binary prediction markets on devnet.
- Real user and problem: engineering teams forecasting issue/deadline delivery.
- Working end-to-end demo: create, trade, resolve, claim.
- Solana-native reason: public market state, outcome tokens, low-fee settlement, no private registry.
- At least one submission link: live app and public GitHub repository.
- Open-source components disclosed: yes, in README, NOTICE, and LICENSE-pm-amm.
- One team / one submission: submit once through the owning team account.
- Main track and PREDICT sponsor bounty: explicitly identified.

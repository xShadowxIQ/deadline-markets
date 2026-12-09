# Artifacts — what each file proves

Everything here is regenerated from Solana, GitHub or a live browser run. The current demo video is
`deadline-demo-v4.mp4` (99 seconds, also published as release **v2.4.0** — the newest release, with the second QA wave's evidence).

## The demo video

Shot-by-shot notes live in [`DEMO.md`](../DEMO.md).

| File | What it is |
|---|---|
| [`deadline-demo-v4.mp4`](deadline-demo-v4.mp4) | **The current 99-second walkthrough.** Cards plus twelve captured app frames: board, live traction panel, external market with a pm-AMM quote, the live price-impact table, the same market **with Solana unreachable** (the rule and the evidence still read), chain-decoded trade tape, LP panel, rule simulator, simulator→market funnel, settled market, proof, caveat, CTA. |
| [`deadline-demo-v4.json`](deadline-demo-v4.json) | Manifest: duration, segment list, and the source numbers the cards were built from. |
| [`deadline-demo-v4-qc.json`](deadline-demo-v4-qc.json) | Automated QC: one frame sampled per second, pixel-variance check, `blankSeconds: []`. |

## On-chain proof

| File | What it proves |
|---|---|
| [`devnet-e2e.json`](devnet-e2e.json) | Full lifecycle: create → trade YES → close the GitHub issue → resolve YES → claim (0 YES tokens left afterwards). Real signatures. |
| [`lp-proof.json`](lp-proof.json) | One liquidity deposit: baseline → mutation → read-back diff. 10 mUSDC credited **+10.197 LP shares**; the app's pre-deposit quote (~10.19 shares) matched the chain. |
| [`external-demo.json`](external-demo.json) | The external market on `sparkfun-labs/pm-amm#12` — an issue Deadline does not control. |
| [`resolution-demo-final.json`](resolution-demo-final.json) | The controlled self-owned resolution case (labelled a mechanics test, not external adoption). |

## Auditable numbers

| File | What it measures |
|---|---|
| [`traction.json`](traction.json) | Chain-decoded traction across **all** Deadline markets: third-party wallets/swaps/volume/fees, with project-wallet trades excluded and listed separately. Regenerate with `node scripts/traction-report.cjs`. |
| `sponsor-deployment-state.json` (written by `scripts/sponsor-deployment-watch.py`, not committed - it is a live reading) | The sponsor's devnet deployment and the public devnet RPC, probed read-only every 15 minutes. The sponsor's front end (and its faucet) is currently switched off with HTTP 402, so this is what tells us when a judge can obtain test mUSDC again. |
| `canary-state.json` (written by the local canary, not committed - it is a live reading) | The local judge's-canary state: whether the first-visit path is currently broken. The canary prints here only when it breaks, and once when it recovers. |
| [`final-verify.json`](final-verify.json) | One pass over everything the last two QA waves changed, measured on the deployed build: the traction panel's labels and reading time, the published API's trader counts, the impact table's side in all four directions, and the phone type sizes and tap targets. |
| [`final-verify-wallet.json`](final-verify-wallet.json) | The wallet path, on the deployed build: after the visitor's wallet changes account, and after a **failed** reconnect, trading stays disabled and no burner address returns. |
| [`deployed-fix-verify.json`](deployed-fix-verify.json) | A real browser on the deployed build after the QA wave: the Sell NO impact row reads "1 NO → 0.48 mUSDC → 47.70% NO", the market activity says "our wallets excluded", and every trade-tape row of ours is labelled "(ours)". No page errors. |
| [`traction-panel-check.json`](traction-panel-check.json) | A real browser on the deployed app: the live traction panel's numbers match the published artifact, the excluded bucket is labelled **OUR WALLETS**, and the exclusion rule is stated on screen. No page errors. |
| [`our-wallets.json`](our-wallets.json) | Every wallet **we** caused to exist, with the reason. The traction report excludes all of them, so a wallet we created and funded minutes before its first trade can never be counted as third-party traction. |
| `traction-live.json` (written by the traction monitor, not committed - it is a live reading; the committed audited report is [`traction.json`](traction.json)) | The monitor's latest run of the same report; only written from a complete chain read. |
| [`traction.json`](traction.json) | The audited traction report — also served live at `/traction.json`, which is what the in-product traction panel falls back to when the chain read stalls. |
| [`markets.json`](markets.json) | The public API payload (also served live at `/markets.json`): market id, PDA, on-chain rule, issue URL, deadline, price, resolution state, creator, explorer link, activity. |

## Screenshots and manifests

These are the still images and machine-readable manifests behind the proofs above. They are named here
so the evidence trail is complete: every file in this directory is listed in this index, and
`node scripts/artifacts-index-audit.cjs` fails the build if that stops being true.

| File | What it shows |
|---|---|
| [`create-flow-preview.png`](create-flow-preview.png) | The create dialog with a real GitHub issue checked - the rule the market would carry. |
| [`create-flow-result.png`](create-flow-result.png) | The market the create flow produced, with its id and the on-chain rule. |
| [`trade-path-before.png`](trade-path-before.png) | The trade panel before the swap: the quote and the minimum received. |
| [`trade-path-after.png`](trade-path-after.png) | The same panel after the swap, with the confirmed signature. |
| [`mobile-home.png`](mobile-home.png) | The board on a phone-width viewport. |
| [`mobile-market.png`](mobile-market.png) | The market page on a phone-width viewport, including the trade form. |
| [`simulator-live.png`](simulator-live.png) | The rule simulator's verdict on a real issue timeline. |
| [`sponsor-app-listing.png`](sponsor-app-listing.png) | The sponsor's own devnet app listing our market PDAs. |
| [`video-v4-frames.json`](video-v4-frames.json) | The manifest of the twelve captured frames the current walkthrough is built from. |
| [`video-v3-frames.json`](video-v3-frames.json) | The same manifest for the previous cut, kept for comparison. |
| [`deadline-demo-v3.mp4`](deadline-demo-v3.mp4) | The **previous** 99-second cut. Superseded by `deadline-demo-v4.mp4`, which quotes the current audited reading. |
| [`deadline-demo-v3.json`](deadline-demo-v3.json) | Manifest of the previous cut. |
| [`deadline-demo-v3-qc.json`](deadline-demo-v3-qc.json) | Per-second QC of the previous cut. |
| [`video-v2-main-report.json`](video-v2-main-report.json) | The capture report for the earlier main-sequence cut. |
| [`video-v2-resolution-report.json`](video-v2-resolution-report.json) | The capture report for the earlier resolution cut. |
| [`video-v2-simulator-report.json`](video-v2-simulator-report.json) | The capture report for the earlier simulator cut. |
| [`devnet-e2e-state.json`](devnet-e2e-state.json) | The resumable state of the devnet integration run, so an interrupted cycle continues instead of restarting. |
| [`curve-comparison.json`](curve-comparison.json) | The impact curve of the pool we trade in, computed with the program's own maths - the live price impact rather than a comparison against another market design. |

## Live browser evidence

| File | What it shows |
|---|---|
| [`judge-path-report-fallback.json`](judge-path-report-fallback.json) | The same walkthrough with the public devnet RPC blocked on purpose (`node scripts/judge-path-check.cjs --force-fallback`) — 38 checks, all passed, `liveChainReads: false`. |
| [`judge-path-report.json`](judge-path-report.json) | One walkthrough of every judge-facing surface with 35 checks (38 when the chain read has to fall back), per-step screenshots in [`judge-path/`](judge-path/) and zero page errors. Includes the check that the published traction API matches the audited artifact. |
| [`create-flow-live.json`](create-flow-live.json) | The shipped **New market** flow in a real browser against the deployed app: the GitHub issue preview, the on-chain market it created (`deadline:solana-foundation/solana-improvement-documents#747`, market `66488752408300`) and the confirmation toast. |
| [`trade-path-live.json`](trade-path-live.json) | The shipped trade path in a real browser against the deployed app: the funded burner, the exact pm-AMM quote, the confirmation toast and the on-chain receipt — verified on chain (`err: null`, 537,365 CU, the external market PDA and the mUSDC/YES/NO mints in the same transaction). It also records the honest failure when the public RPC refuses. |
| `demo-preview.gif` | An 11-second silent preview of the live app (board → traction → market), used at the top of the README so the product is visible before a line of text is read. It is cut from the current video, so the traction frame shows the same audited reading as the docs. |
| `.github/assets/social-preview.png` | The 1200×630 card GitHub shows when the repo link is shared — it states the two external markets, the browser proofs and the honest third-party number. |
| [`sponsor-app-listing.json`](sponsor-app-listing.json) | Proof that our markets are reachable from PREDICT's own devnet front end: we intercept the sponsor app's own `getProgramAccounts` call for the pm-AMM program and find all four of our live market PDAs in the account set it fetched (12,316 accounts). Their app has no internal market API, so our markets are in its list by construction. |
| [`connect-wallet-check.json`](connect-wallet-check.json) | A real browser on the deployed app with a fake injected wallet: the **Connect wallet** button appears, the pill switches to the connected address, and **Use burner wallet** switches the burner back — no page errors. |
| [`impact-table-live.json`](impact-table-live.json) | The live market page's price-impact table read from the deployed app in BOTH directions: 1 / 5 / 25 / 100 mUSDC with the realised average price, where the pool lands, and the fee. It shows the pool value (50.1 mUSDC, the money — not the liquidity parameter) and that buying NO moves the pool down (49.92%), matching the quote above it. |
| `upstream-count-audit` | `node scripts/upstream-count-audit.cjs` — checks the instruction and test counts we quote from PREDICT against the upstream source and README, so our README cannot drift out of sync with the program. |
| `cold-load.json` | What a first visit actually costs: the traction panel shows a NUMBER **1.5 s** after load (the audited reading is fetched in parallel with the chain read), on 25 devnet RPC calls with 5 rate-limited — previously a blank panel for ~25 s on 60 calls with 63 rate-limited. |
| [`outreach-link-check.json`](outreach-link-check.json) | Every link in the public outreach kit resolves — 17 links, 0 broken — because that copy is posted publicly and a dead link is a public error. |
| [`wallet-change-check.json`](wallet-change-check.json) | A real browser on the deployed app with a fake injected wallet: the visitor connects, then switches account inside their wallet — trading is **blocked**, the burner is **not** substituted, and reconnect is offered. No page errors. |
| [`rules-check.json`](rules-check.json) | The official rules re-read from the hackathon page, with each stated requirement and how our entry satisfies it (and the current counts: 289 submissions, 1,708 registered, closing Dec 8 4pm ET). |
| [`link-check.json`](link-check.json) | Every link in the judge-facing docs and the live app, checked: 45 links, 0 broken. The count moves as the docs change, so this file is the source of truth. Explorer links that block scripts are verified on devnet instead. |
| [`fresh-clone-check.json`](fresh-clone-check.json) | The repository run from a **fresh clone**, exactly as a judge would: `git clone` -> `npm ci` -> `npm test` -> `npm run build` -> `npm run dev` -> HTTP 200. Reproduce it with `bash scripts/fresh-clone-check.sh`. |
| [`fresh-visitor.json`](fresh-visitor.json) / [`fresh-visitor.png`](fresh-visitor.png) | The first-visit path: a brand-new browser creates its own burner wallet, sees a live pm-AMM quote, and funds itself from the faucet on the first trade. Recorded when the faucet was up; the sponsor's devnet deployment is now switched off (`402 DEPLOYMENT_DISABLED`, see `sponsor-deployment-state.json`), so the same path today ends in the funding banner that names the outage. |
| [`simulator-live.json`](simulator-live.json) | The rule simulator against the real GitHub API: open issue → NO, closed issue after its close → YES, the same issue at a deadline before its close → NO marked *after the deadline — not counted*. |
| [`simulator-funnel-live.json`](simulator-funnel-live.json) / [`simulator-to-market.png`](simulator-to-market.png) | One click from a simulated issue to a market form prefilled with it. |
| [`trade-tape-live.png`](trade-tape-live.png) | The trade tape on the live site: each swap decoded from chain with direction, size, trader and time. |
| [`traction-panel-live.png`](traction-panel-live.png) | The in-product traction panel: third-party numbers and the project's own trades shown as excluded. |
| [`browser-check.json`](browser-check.json) | The standing browser suite: overflow at 1440/390/320, trust-boundary copy, judge path, pm-AMM section, activity, share controls, LP panel, simulator, trade tape, traction panel. |
| `browser-faucet-check.json`, `browser-race-check.json` | Simulated faucet-cap and create-race regressions. |
| [`mobile-type-check.json`](mobile-type-check.json) | Type sizes and tap targets on a 390px phone, measured on the deployed build: no label under 10px, the Buy/Sell tabs and the amount presets 25px tall, zero horizontal overflow. |
| [`mobile-keyboard-qa.json`](mobile-keyboard-qa.json) | Phone-sized layout (390px: no overflow, tappable Buy button) and keyboard reachability of every primary action on the live site. |
| [`board-load-check.json`](board-load-check.json) | Cold-load timing of the board on the live site. |
| `deadline-desktop.png`, `deadline-mobile.png`, `deadline-create-modal.png` | Screenshots of the current UI. |

## Keeping the numbers honest

`node scripts/docs-number-audit.cjs` compares every numeric claim in the judge-facing docs against the
artifacts and the live test suite, and prints `NO STALE NUMERIC CLAIMS` when they agree. Run it after any
change to the traction report, the market count or the test suite. It **exits non-zero** on a mismatch, so it
gates the build rather than only reporting. What it checks: the test count, the link count, the judge-path check
count, the video length, the market count, third-party wallets and swaps, our own excluded swaps and fees, and
the liquidity proof (baseline shares, deposit amount, credited LP shares). Markdown emphasis does not hide a
claim - a bold test count is checked exactly like a plain one, and the
historical "Old" column of a `| Claim | Old | New |` table is skipped, because it records the past, not the
present.

Numbers are not the only thing that can go stale. `node scripts/upstream-links-audit.cjs` asks GitHub what is
actually true about our upstream contributions and checks the judge-facing docs against it: every pull request
and issue we cite must exist, must be ours (or must carry a comment of ours, if we only contributed to it), every
open pull request of ours must be mentioned in the docs, and a doc that says "two open pull requests" must say the
number that is actually open. It prints `UPSTREAM LINKS AUDIT OK - every claim matches GitHub`, and writes
[`upstream-links-audit.json`](upstream-links-audit.json).

## Regenerating

```bash
node scripts/traction-report.cjs        # -> artifacts/traction.json
node scripts/traction-panel-check.cjs    # -> artifacts/traction-panel-check.json (live panel vs published audit)
node scripts/deployed-fix-verify.cjs      # -> artifacts/deployed-fix-verify.json (the QA-wave fixes, on the deployed build)
node scripts/mobile-type-check.cjs        # -> artifacts/mobile-type-check.json (type sizes and tap targets at 390px)
node scripts/final-verify.cjs              # -> artifacts/final-verify.json (the last QA wave's fixes, measured live)
node scripts/final-verify-wallet.cjs       # -> artifacts/final-verify-wallet.json (the wallet-change path, measured live)
node scripts/sponsor-deployment-watch.py   # -> artifacts/sponsor-deployment-state.json (is the sponsor's devnet faucet up?)
node scripts/docs-number-audit.cjs       # -> checks every number in the docs against the artifacts
node scripts/upstream-links-audit.cjs   # -> artifacts/upstream-links-audit.json (our upstream claims vs GitHub)
node scripts/link-check.cjs               # -> artifacts/link-check.json (every doc + app link)
node scripts/upstream-count-audit.cjs       # -> checks the instruction/test counts we quote from PREDICT
node scripts/outreach-link-check.cjs          # -> artifacts/outreach-link-check.json (the public copy's links)
node scripts/wallet-change-check.cjs           # -> artifacts/wallet-change-check.json (wallet switch blocks trading)
node scripts/rules-check.cjs              # -> artifacts/rules-check.json (requirements vs. our entry)
node scripts/publish-markets-api.cjs     # -> public/markets.json + artifacts/markets.json
node scripts/judge-path-check.cjs        # -> artifacts/judge-path-report.json (+ screenshots)
node scripts/fresh-visitor-check.cjs     # -> artifacts/fresh-visitor.json
node scripts/simulator-live-check.cjs    # -> artifacts/simulator-live.json
node scripts/simulator-funnel-check.cjs  # -> artifacts/simulator-funnel-live.json
node scripts/lp-proof.cjs                # -> artifacts/lp-proof.json (writes on-chain)
node scripts/trade-path-proof.cjs         # -> artifacts/trade-path-live.json (real UI trade)
node scripts/create-flow-proof.cjs         # -> artifacts/create-flow-live.json (real UI market creation)
node scripts/trade-path-retry.cjs         # retries the UI trade until the public RPC accepts it
node scripts/record-frames.cjs && node scripts/make-video-v3.cjs && node scripts/video-qc.cjs
ffmpeg -y -ss 27 -t 11 -i artifacts/deadline-demo-v4.mp4 -vf "fps=10,scale=720:-1" artifacts/demo-preview.gif
node scripts/make-social-preview.cjs         # -> .github/assets/social-preview.png (+ public/)
```

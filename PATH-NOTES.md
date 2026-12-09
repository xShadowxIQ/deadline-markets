# PATH-NOTES — Deadline (Solana Perps & Prediction Markets hackathon)

Path journal for this project. Entries are appended, newest last. Each records a finding that landed or a
blocker that was beaten, in the seven-field format: FINDING / TURN / PATH / RULED OUT / SPAWNED / SURPRISE /
WORKAROUND. Corrections are appended as new entries, never edits to earlier ones.

Program dir: `/root/hackathons/perps-prediction-2026/deadline`
Live app: `https://xshadowxiq.github.io/deadline-markets/`
Upstream engine: `https://github.com/sparkfun-labs/pm-amm` (program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, devnet)

---

## Entry 1 — GitHub Pages deployment API failed three times in a row

FINDING   The Pages deployment action failed repeatedly ("try again later") while every test and build was green,
so the submission had no live URL — a total loss of the judge path.

TURN      The failure was in the platform's deployment step, not in our build, and `gh run rerun --failed` failed
identically each time. Rather than keep retrying the same path, I changed the publishing mechanism: build the
site, push `dist` to a `gh-pages` branch, and set the Pages API to `build_type=legacy` with that branch as source.

PATH      `gh run view 47504508205 --log-failed` (no error detail) -> `gh run rerun --failed` x3 (same failure) ->
rewrite `.github/workflows/deploy.yml` to `git push origin gh-pages` with `permissions: contents: write` ->
`PATCH /repos/:owner/:repo/pages` with `build_type=legacy`, `source.branch=gh-pages`, `source.path=/` ->
run `47506132880` green.

RULED OUT Retrying the deployment action, re-running the workflow, and waiting for a platform-side recovery —
none of these are under our control, and three identical failures is a signal to change mechanism, not to wait.

SPAWNED   None; all work was direct.

SURPRISE  Switching from the Pages action to plain git publishing also removed the deploy step's implicit
authentication dependency, so the workflow became reviewable at a glance and deterministic.

WORKAROUND Build -> `git push origin HEAD:gh-pages` -> Pages API `build_type=legacy` + `source.branch=gh-pages`.
Verify with `curl -sSL -o /dev/null -w '%{http_code}' <live-url>`.

---

## Entry 2 — The simulator resolved the previous issue URL, not the one on screen

FINDING   Clicking "Run simulation" right after editing the issue field produced a verdict for the *previous*
issue. Caught by a live browser run against the deployed site, not by unit tests.

TURN      The component read React state inside the click handler. Under a fast edit-then-submit sequence the
state update had not landed yet, so the handler saw the old value. The fix was to make the DOM the source of
truth at submit time: the controls became a real `<form>` and the handler reads `FormData` on submit.

PATH      Live run (Playwright, deployed site) -> filled the field and submitted immediately -> verdict referenced
the earlier issue -> reproduced in jsdom with a regression test -> `RuleSimulator` rewritten to read
`new FormData(event.currentTarget)` -> test passes.

RULED OUT Adding a debounce or a "wait for state" delay: that trades a correctness bug for a timing heuristic.

SPAWNED   None.

SURPRISE  The same class of bug was later found in a second place (the traction panel refetching on every market
poll), which confirmed the pattern: anything that derives work from frequently recreated state needs an
explicit dependency key or a DOM read, not a captured object.

WORKAROUND Submit through a form and read `FormData`; derive effects from a stable key (e.g. joined market PDAs)
rather than from array identity.

---

## Entry 3 — A rate-limited devnet RPC became an unhandled rejection in the wallet hook

FINDING   When the public devnet RPC returned 429 during burner-wallet funding, the app threw an unhandled
rejection ("failed to get balance of account ..."), which a judge on a shared IP would have seen as a broken page.

TURN      The funding promise and the balance refresh had no rejection path. I reproduced the exact production
failure in a hook test (it failed with an *Unhandled Rejection* — the signature of the real bug), then made both
paths total: funding failures set an error state with plain guidance, and a failed refresh keeps the last known
balance instead of throwing.

PATH      Demo capture surfaced the page error -> `src/hooks/useBurnerWallet.test.tsx` with a mocked burner module
-> test failed with an unhandled rejection -> added `.catch()` on funding and a try/catch on refresh, both routed
through `friendlyError` -> 54/54 tests green, live capture clean.

RULED OUT Pointing the app at a paid RPC: no credentials are available, and the judge path must work on the
free public endpoint anyway.

SPAWNED   None.

SURPRISE  The SDK already retries 429s with backoff, so the failure surfaced only after the retry budget was
exhausted — meaning the app appeared healthy until the very last attempt.

WORKAROUND Catch and degrade: `friendlyError` maps 429 to "Devnet RPC is busy. Wait a moment and retry."

---

## Entry 4 — Our own traction audit undercounted the project wallet

FINDING   `artifacts/traction.json` scanned a hardcoded list of two markets while five Deadline markets existed
on chain. The published figure (4 swaps / 4.95 mUSDC / 0.099 mUSDC fees) was wrong; the true figures are
5 swaps / 9.90 mUSDC / 0.198 mUSDC fees. A judge checking a third market would have caught it.

TURN      Building the public markets API made the discrepancy visible: the API discovered five markets from
chain, and the audit still reported two. The fix was to make the audit discover its own targets with the same
filter the app uses (`dataSize: 443` + `memcmp` on `deadline:` at offset 315), and to treat each market's
creator authority as project-owned when excluding.

PATH      `scripts/publish-markets-api.cjs` -> chain discovery found 5 markets -> compared with
`artifacts/traction.json` -> `scripts/traction-report.cjs` rewritten to call `discoverTargets(client)` ->
regenerated report -> video CTA card, README, SUBMISSION, scorecard and form copy updated -> re-verified by
reading the rendered frame of the recut video.

RULED OUT Patching the hardcoded list with the three missing market ids: it would re-break the next time a
market is created, which is the same class of bug.

SPAWNED   None.

SURPRISE  The public API was built as a feature and immediately paid for itself as an audit tool — the artifact
that proves the board's contents is also what exposed the audit's blind spot.

WORKAROUND One discovery function shared by the app, the API publisher and the audit: `dataSize 443` +
`memcmp` name-prefix filter, then decode the name and parse `deadline:owner/repo#issue`.

---

## Entry 5 — `deposit_liquidity` exceeds the compute-unit limit away from 50%

FINDING   PREDICT's `depositLiquidity` fails with an exceeded-CU error in pools far from 50% (upstream issue #12),
so an LP adding liquidity to a tail market gets a raw program error.

TURN      Instead of hiding the failure, we mapped it to plain language ("hit Solana's compute limit… trading
still works, try a pool nearer 50%"), documented it in the README and the submission, and reported the
reproduction upstream — a client-side fix plus an honest note that the program limit is inherited, not ours.

PATH      Live `depositLiquidity` on a far-from-50% pool -> raw `exceeded CUs meter` -> `friendlyError` mapping in
`src/lib/view.ts` with a regression test -> README "Provide liquidity (and the one known pm-AMM limit)" section ->
upstream comment on pm-amm#12 -> upstream PR #13 documenting the same limitation in our example.

RULED OUT Raising the compute budget client-side and retrying: the ceiling is the program's, and the retry would
burn fees without changing the outcome.

SPAWNED   None.

SURPRISE  The same upstream issue was also the subject of our showcase market — the bug we documented is the
market we trade, which made the demo and the engineering note the same story.

WORKAROUND Add liquidity to a pool nearer 50%; surface the failure as guidance, not as a stack trace.

---

## Entry 6 — Playwright's video recorder produced blank frames

FINDING   The first published walkthrough drew a large share of its UI segments as blank white frames. (A first
pass mis-diagnosed this: a pixel-mean heuristic read our *light-themed* UI as "blank", and a vision check of the
actual frame disproved it. The recorder output was later confirmed to be genuinely empty in places.)

TURN      Stopped trusting the recorder and rebuilt the video from individually captured screenshots, each
inspectable before publishing, plus an automated per-second variance check that fails the build on any
near-uniform frame.

PATH      `scripts/record-frames.cjs` captures named frames -> each frame checked with vision ->
`scripts/make-video-v3.cjs` renders cards and animates frames with a slow zoom and burned-in captions ->
`scripts/video-qc.cjs` samples every second and fails on stddev < 6 -> release v1.2.0 onward.

RULED OUT Reading frame brightness to decide whether a shot is empty: our UI is cream/white, so mean luminance
alone cannot distinguish "blank" from "light theme".

SPAWNED   None.

SURPRISE  The variance check is a better detector than brightness: a real UI frame has structure even when it is
mostly white, while an empty capture has none.

WORKAROUND `node scripts/video-qc.cjs` must report `blankSeconds: []` before a release is published.

---

## Entry 7 — The public devnet RPC rate-limited our own market page

FINDING   Under load (our recorder, the judge path, the market page), the public RPC returned 429 and the
trade tape took over 45 seconds to appear; the browser check failed intermittently.

TURN      Two causes, both ours: the market page fetched the same transactions twice (once for the activity
summary, once for the tape), and the traction panel refetched on every 20-second market poll. Fixing the
duplicate work cut the RPC load roughly fourfold; the checks were also made resilient (retry with reload)
because a stalled public RPC is not a product failure.

PATH      Live capture timed out on `.trade-tape li` -> counted the RPC calls (25 signatures x 2 fetches) ->
single fetch deriving both views, limit 25 -> 12, traction panel keyed on the market set, poll 20s -> 30s ->
browser check retries -> local suite green, live suite green.

RULED OUT Caching all market activity for the session: it would show stale activity right after a trade, which
is worse than a slow first load.

SPAWNED   None.

SURPRISE  The same rate limiting that broke our recorder would have hit a judge on a shared IP — the fix was a
product improvement, not just a test-harness fix.

WORKAROUND One RPC pass per view, small signature limits, and retry-with-reload in every browser check.

---

## Entry 8 — Three independent QA lanes found five defects we shipped

FINDING   An adversarial user lane, a source-code audit lane and a docs-audit lane ran against the live app and
the repository. Five findings were real: the footer's "Public JSON API" link resolved to the domain root
(404 on a project Pages site); a *failed* on-chain transaction was counted as an *unreadable* one, so one
slippage failure turned the whole activity panel into "unavailable"; the docs overstated the console-error
count, listed a `redeemPair` instruction we never call, claimed a "no code change" mainnet switch, quoted a
fixed burner address, and promised an hourly canary that only existed outside the repository.

TURN      Fixed each at the source: the API link and the published-index fetch are now relative to the app
base; failed transactions are excluded from activity counts but no longer make a read "incomplete"; the docs
now state exactly what the artifacts show; the hourly canary became an in-repo workflow
(`.github/workflows/canary.yml`) and the burner address is described as per-browser.

PATH      Browser lane -> 404 on the footer link -> base-relative URLs -> code lane -> `signature.err` treated
as unreadable -> separate failed from unreadable -> docs lane -> each claim re-checked against the artifacts
-> workflow added -> 86 tests green, judge path 20/20, canary green.

RULED OUT Trusting the docs lane's numbers without checking: it reported 19 console errors from an artifact
that had one (a newer run had replaced it). Every claim was re-verified against the current files.

SPAWNED   The code lane also confirmed the pm-AMM curve math is exact in both directions and that the unit
conversions (6-dp mUSDC, Q64.64 LP shares) are right.

SURPRISE  The docs lane's most useful finding was not a bug but a missing artifact: our "hourly canary" was
real but lived on a machine a judge cannot see. Making it an in-repo workflow turned a claim into evidence.

WORKAROUND Every QA finding is re-verified by the parent before a line changes; the lanes report, the parent
decides.

---

## Entry 9 — An adversarial user lane found a P0 in the published index

FINDING   An adversarial first-time-user lane (65 browser steps against the live site) found that the public
JSON index published the WRONG winner for settled markets: the app maps PREDICT's `winningSide` 1=YES/2=NO,
but the API publisher mapped 0=YES, so 2 of 3 settled markets published "NO WON" and a 50% price. The board
fallback I had just added renders from that file, so the site and the API disagreed in front of a judge. The
same lane also found raw JSON-RPC error bodies in the funding banner, a trade panel above the market question
on mobile, a simulator verdict label that changed without re-running, and the previous market's activity
numbers briefly shown on the next market.

TURN      One shared source of truth for the encoding (`src/lib/winner-side.json`), used by the app, the API
contract and the publisher; settled prices now settle to 1 or 0; every raw error goes through
`friendlyError`; the phone layout puts the question first and keeps the wallet address visible; the
simulator's verdict is bound to the run that produced it; activity state clears when the market changes; the
traction panel got a retry control; and liquidity and market creation now fund the wallet on demand like
trading does.

PATH      Browser lane -> 404/API mismatch -> read the publisher's mapping -> chain cross-check (winningSide
1/2/0 read straight from devnet) -> shared JSON mapping + unit tests -> regenerate the index -> live API
now matches the chain for all five markets.

RULED OUT Trusting the docs lane's second report: it never produced one (the owner exited mid-run), so the
numeric claims were audited by a script instead (`scripts/docs-number-audit.cjs`) that compares every number
in the judge-facing docs against the artifacts and the test suite.

SPAWNED   The audit script became part of the repo: it now prints "NO STALE NUMERIC CLAIMS" instead of us
eyeballing numbers that change every time we trade.

SURPRISE  The bug was invisible for weeks because the app read the chain directly and the publisher only fed
the public API. Adding a fallback that renders from that file turned a latent data bug into a visible one on
the home page — the fallback made the defect matter.

WORKAROUND Any file that feeds a user-visible surface gets its encoding from one shared definition, and the
chain itself is the oracle when the two disagree.

---

## Entry 10 — The judge-facing surfaces got a polish pass, and the video had to be re-cut

FINDING   Working through the adversarial lane's P3 list and my own review turned up a set of small but
judge-visible defects: the create dialog defaulted to a six-minute deadline, the dialog let Tab walk into the
page behind it, the trade form appeared before the market question on a phone while the wallet address was
hidden, a settled market still offered the dC_t accrual action, the copy said "USDC" where the devnet
collateral is mUSDC, shared links produced bare unfurls, and the live traction panel showed dashes whenever
the public RPC throttled.

TURN      Default deadline 24 hours with a focus trap and a scroll lock; question before trade form on mobile
with the wallet address and balance visible again; accrue hidden on settled markets; mUSDC named correctly;
Open Graph and Twitter card tags with the real preview image; the traction panel falls back to the audited
report we publish at `/traction.json` with its timestamp, so it always shows numbers and never invents them.

PATH      Each defect reproduced against the live site -> fix at the source -> re-run the browser suite at
1440/390/320 -> re-captured the video frames (the board frame now frames the market rows, the traction frame
waits for a number or the audited stamp) -> re-cut and re-QC'd the 89-second walkthrough -> published v1.6.0.

RULED OUT Re-capturing the video from Playwright's recorder: it produced blank frames in this environment
before; the screenshot pipeline is deterministic.

SPAWNED   `scripts/docs-number-audit.cjs` — a script that compares every numeric claim in the judge-facing
docs against the artifacts and the test suite, so the numbers cannot drift again.

SURPRISE  The traction panel's honest "unavailable" state was technically correct but *weaker* than showing
the audited numbers with a timestamp. Degrading to a labelled older reading is more honest than degrading to
nothing, and it is what a judge needs to see.

WORKAROUND Any panel that reads a flaky dependency gets two states: a live read and a labelled fallback from
our own published audit — never a dash and never a zero it cannot prove.

---

## Entry 11 — The judge's click lost the race with our own background reads

FINDING   Trying to prove the shipped trade path live exposed a chain-budget problem: from this IP the public
devnet RPC answered 429 to every browser request, and the trade never went through. Three causes were ours.
The SOL floor (0.08) was an arbitrary round number rather than what a swap costs (~0.0005 SOL in fees plus
~0.002 SOL for the outcome-token account), so a wallet with 0.058 SOL was treated as unfunded. A failed
*balance read* was treated as an *empty wallet*, so a throttled read blocked the trade with "could not be
funded" — the opposite of what the user asked for. And the market page's background reads (the trade tape,
the activity strip) competed with the click for the same request budget.

TURN      The SOL floor is now what a trade actually costs, with a separate heavier floor for creating a
market (four rented accounts). An unreadable balance is unknown, not empty: the swap is submitted and the
chain's own error is shown. Background reads wait for the page to settle and yield entirely while a trade is
in flight.

PATH      Live trade proof -> 429 on every browser request -> measured the real costs -> cost-based floors ->
balance-read semantics -> background reads yield to the click -> 100 tests green -> a bounded retry loop now
keeps attempting the live proof until the public RPC accepts a transaction from this IP.

RULED OUT An alternative public devnet endpoint as a fallback: Ankr, Alchemy, Helius, dRPC, PublicNode and
Blockeden all need keys or refuse devnet (401/404/400), so the public endpoint stays the only free one.

SPAWNED   `scripts/trade-path-proof.cjs` (a real browser, the deployed app, a real Buy YES click, the
receipt) and `scripts/trade-path-retry.cjs` (bounded retries until the endpoint accepts it).

SURPRISE  The honest "your wallet could not be funded" message was *wrong*: the wallet was funded, the
endpoint was busy. Degrading to a message we cannot prove is worse than attempting the action and showing the
chain's own error.

WORKAROUND When a dependency is shared and rate-limited, our own reads must yield to the user's action, and
"we could not check" must never be reported as "it is not there".

---

## Entry 12 — The judge's first click, proven live

FINDING   The trade path had never been exercised through the shipped UI with the current build. A real
browser on the deployed app, clicking Buy YES, failed for three different reasons in one evening: the SOL
floor was an arbitrary round number, a failed balance read was reported as an empty wallet, and our own
background reads competed with the click for the public RPC's request budget.

TURN      The floors are now cost-based (a swap needs ~0.0025 SOL, creating a market ~0.05), an unreadable
balance is treated as unknown rather than empty, the background reads yield while a trade is in flight, and
the balance read never blocks a click. A bounded retry loop kept attempting the proof until the public
endpoint accepted a transaction.

PATH      Live proof script -> 429 on every browser request -> measured the real costs -> cost-based floors ->
balance-read semantics -> background reads yield -> retry loop -> a confirmed swap: signature
5Mc5TWvT9SFxcSy8d5KDjM5f2gYxMWqzF5tsSK5CYLvKDV2LgodNFJHfWEhNnej61XtVcREyXTpEjFrRNSMpQXmN, verified on chain
(err: null, 5,000-lamport fee, 537,365 CU, the external market PDA and the mUSDC/YES/NO mints in the same
transaction) -> v1.7.0 published with the proof and the refreshed video.

RULED OUT Treating a failed read as a failed wallet, and treating a busy endpoint as a broken product: both
produced messages we could not prove, which is worse than an honest error from the chain itself.

SPAWNED   `scripts/verify-trade-signature.cjs` — reads the receipt back from devnet and checks the transaction
involved the right market and mints.

SURPRISE  The proof only succeeded once the *background* reads stopped competing: the trade's own requests are
few, but the page had been spending the same budget on the tape and the activity strip.

WORKAROUND Prove the one interaction the judge will perform, in the real UI, on the deployed site — then make
the code paths around it give that interaction the whole budget.

---

## Entry 13 — The second external market, created through the app itself

FINDING   The board had one external market and the "New market" flow had never been exercised with the
current build. The dialog also turned out to require an explicit **Check issue** click before it previews
anything — my first proof script filled the URL and waited, so it looked like a silent failure when the app
was behaving exactly as designed.

TURN      The proof script was corrected, and the market was created through the shipped UI: preview the
issue, choose 7 days and 25 mUSDC of seed liquidity, click Create on Solana. The subject was chosen to be
external and meaningful rather than ours: `solana-foundation/solana-improvement-documents#747`, a live SIMD
discussion in the canonical Solana repo.

PATH      Real browser -> Check issue -> preview (title, OPEN, author) -> Create on Solana -> toast "Market
created with real devnet liquidity" -> market `66488752408300` verified on chain (6 markets now, seeded
liquidity, PDA BG9ow8DBNrzuoh6kBuzccguxp5bZPuwDnN2dPFJMY3NZ) -> published index regenerated -> judge path
21/21 -> the walkthrough re-cut from the current build (90 s, QC zero blank seconds) -> v1.8.0.

RULED OUT A subject from our own repository: it would have read as self-referential, the weakness we name
ourselves in the scorecard.

SPAWNED   `scripts/create-flow-proof.cjs` (the market-creation proof) and `scripts/list-markets.cjs` (a
chain-wide listing of our markets with their rules and PDAs).

SURPRISE  The docs audit did not catch a stale project-swap count in the scorecard because that line used a
different phrasing; the audit now covers that format too.

WORKAROUND When a number in prose can be written several ways, teach the audit every phrasing, or the audit
only certifies the wording it knows.

---

## Entry 14 — The SDK's quote helper is pre-fee, so we stopped trusting it for user-facing numbers

FINDING   We wanted to quantify the pm-AMM's price impact against a constant-product AMM for the submission.
The first step was to quote the pm-AMM, and the obvious helper — the SDK's `estimateSwapOutput` — did not
agree with our own quote by ~20%. Two competing explanations: our maths was wrong, or the SDK's was.

TURN      The chain settled it. Our live trade (receipt
`5Mc5TWvT9SFxcSy8d5KDjM5f2gYxMWqzF5tsSK5CYLvKDV2LgodNFJHfWEhNnej61XtVcREyXTpEjFrRNSMpQXmN`) showed the app
displaying "You receive 1.95 YES" and the chain moving 1,950,100 raw YES to the buyer — so our quote was
right. Then the reconciliation: the SDK's estimate equals our quote *exactly* when both are given the same
**net** amount (1,966,998 = 1,966,998 raw at 1 mUSDC, 9,616,222 at 5, 43,784,494 at 25). The SDK helper is
**gross, pre-fee**; the program charges 2% on the USDC leg. A client that shows it as "you receive"
over-promises by the fee.

PATH      Measured the deltas on chain -> compared net-for-net -> proved the SDK returns the pre-fee output
-> filed upstream issue #16 with the table and the receipt -> replaced the planned constant-product
comparison with a live price-impact panel computed from the program's own curve (1 / 5 / 25 / 100 mUSDC,
realised average price, where the pool lands, fee) -> 8 new tests -> judge-path check 21 -> 22.

RULED OUT A numeric pm-AMM-vs-constant-product table. Every calibration is arguable: matching the price,
the pool value, the local depth or the inventory each gives a different CP pool, and a judge can fairly
call a rigged calibration a rigged calibration. The honest, checkable version is the impact curve of the
pool you are actually trading in.

SPAWNED   `src/lib/impact.ts` (+ tests), `src/components/ImpactTable.tsx` (+ tests), upstream issue #16.

SURPRISE  The reference app does its own fee math (`app/src/hooks/use-swap-quote.ts`) and never calls
`estimateSwapOutput`, which is why this sharp edge has not bitten the sponsor's own client.

WORKAROUND When two implementations disagree, find a case where the chain is the referee — a real receipt
with token deltas — instead of arguing from formulas.

---

## Entry 15 — The sponsor's app lists our markets because it scans the chain, and we proved it

FINDING   Our markets appear in PREDICT's own devnet app. The first check was a DOM scrape, and it was
unreliable: one run found all four of our markets, the next found none. A judge-facing claim cannot rest on
a flaky sample.

TURN      The sponsor's app has no internal market API — it calls `getProgramAccounts` on the pm-AMM program
on devnet (their filters: discriminator `dkokXHR3DTw` at offset 0 with `dataSize: 443`, plus other account
types). So instead of scraping, we intercepted their own RPC call, read the response ourselves, and looked
for our market PDAs inside it. All four of our live PDAs are in the account set their front end fetched
(12,316 accounts). The claim is now deterministic and the mechanism is understood: our markets are in their
list by construction, not by a listing.

PATH      DOM scrape (flaky) -> network capture to find the data source (their RPC, no API) -> route
interception to read the response body -> PDA check -> deterministic script (`scripts/sponsor-app-check.cjs`)
-> docs claim rewritten with the mechanism.

RULED OUT A screenshot-only proof, and a DOM-text proof: the first is not reproducible, the second is a race.

SPAWNED   `scripts/sponsor-app-check.cjs` (now fails loudly if our PDAs are missing from their scan).

SURPRISE  Their list also renders progressively, which is why the scrape missed us twice — their front end
loads the market set in chunks.

WORKAROUND When a claim about someone else's product is flaky to observe, find the data path they use and
read it at that level: a programmatic check beats a screenshot that happens to have worked.

---

## Entry 16 — Our quote, checked against the program's own Rust

FINDING   The QA wave's code-review lane died mid-way, while it was comparing our client maths with the
upstream Rust (`pm_math.rs`). That comparison is the one thing that protects our most important claim — "the
quote you see is what the program charges" — so we did it ourselves instead of waiting.

TURN      Read the upstream source next to our TypeScript. All six swap directions match line for line
(`pm_math.rs:543-585` vs our `curveOut`), the z-clamp is ±5.9 on both sides, `l_eff = l_zero·sqrt(t)` is
identical, the fee is `amount * 200 / 10_000` with integer division (floor) on both sides, and the fee
placement matches: skimmed off the input on a buy, off the curve output on a sell, nothing on YES<->NO.
The program computes the curve through a LUT with ~1e-11 error; our client solves the exact curve, so the
two differ by ~1e-11 relative — far inside the 1% `minOutput` tolerance.

PATH      upstream source -> line-by-line comparison -> `src/lib/pm-amm-contract.test.ts`: seven tests, each
citing the upstream file and lines, including a cross-check against an independent implementation at the
same net amount (the property that caught the SDK's pre-fee helper). 115 -> 122 tests.

RULED OUT A numeric pm-AMM-vs-constant-product table (a calibration argument, not a fact), and re-running
the dead QA lane for work we could finish faster and more precisely ourselves.

SPAWNED   `src/lib/pm-amm-contract.test.ts`.

SURPRISE  Two fixture bugs hid the real numbers: our synthetic market first lacked the program's 1e6 raw
scale, then its reserves were off the curve (for a 50/50 pool, `x = y = L·phi(0)`, not `L/2`). The helper
was right both times; the test was wrong — a reminder to check the fixture before touching the code.

WORKAROUND When a review lane dies mid-comparison, do the comparison directly and turn it into a cited
test: the artefact then outlives the reviewer.

---

## Entry 17 — The adversarial QA wave found five real bugs, and the worst one was our own panel

FINDING   Two lanes (an adversarial judge in a real browser, and a code review against the upstream Rust)
came back with findings. Five were ours, and two were trust bugs rather than crashes:

1. **"pool X mUSDC" was L_eff, not money** — overstating the pool by ~2.5x at 50/50, and contradicting the
   LP panel on the same page (52.42 vs 131.4). L_eff is the liquidity parameter; the pool's VALUE is
   `L_eff * phi(u)`. Now both panels use `poolValue()`.
2. **The price-impact table always quoted buying YES** while claiming to match "the quote above" — with NO
   selected it said the pool moves to 51.13% when buying NO moves it DOWN. The table now follows the trade
   the visitor is looking at (buy/sell, YES/NO).
3. **The simulator's "CUSTOM DEADLINE (UTC)" was parsed as local time** — `Date.parse` read the zone-less
   value in the browser's zone, shifting a verdict by 5 hours in EST, close enough to flip one near the
   deadline. Now parsed as UTC explicitly, with a helper and six tests.
4. **A connected wallet was never really used**: trades and LP actions still funded the BURNER from the
   shared faucet, and `connect({ onlyIfTrusted: true })` silently refused on a first visit (Phantom only
   auto-connects a trusted dApp). Also, a new `PublicKey` per render made the page fire ~3 RPC reads per
   second, which is the fastest way to trigger the 429s that corrupt the numbers.
5. **A failed read rendered as zero** — "You only hold 0 YES", "Claimable value 0.00" — all false, all
   plausible. Failed reads are now "unknown", and a partial batched market read falls back to the full scan
   instead of quietly shortening the board.

PATH      Two-lane review -> triage by trust impact -> fix with tests (122 -> 132 tests) -> verify live in a
browser: the NO row now shows the pool moving DOWN (49.92%), and the simulator prints "VERDICT AT
2026-12-05 12:00:00 UTC" where it used to print 17:00.

RULED OUT A rewrite of the trade panel's quote/slippage logic: the reviewer's concern (the enforced floor is
re-quoted at signing) is real but unavoidable, because L_eff decays — so the screen now says the floor is
re-quoted when you sign, instead of promising a number it might not enforce.

SPAWNED   `src/lib/utc-deadline.ts` (+ tests); the impact table grew a direction and a real pool value.

SURPRISE  The mobile page put the trade form ~80% down the page (the Buy button at y=3,864 on a 390px
phone). Splitting the detail column into a hero area and a rest area, with the trade panel as its own grid
area, moved the Buy button to y=1,346 — the "two clicks" promise now holds on a phone.

WORKAROUND When a review lands, fix the trust bugs first and the polish second: "pool value overstated by
2.5x" costs more credibility than any layout nit.

---

## Entry 18 — A regression wave on our own fixes, and the worst bug was ours again

FINDING   We fixed five bugs, then asked two lanes to check the fixes: one driving the live app as a judge,
one reading the code against the upstream Rust. Both confirmed the fixes (the impact table now matches the
quote for all four directions, the pool value matches the LP panel, the UTC deadline is UTC even with the
browser in New York, the offline page is content-complete, the traction panel shows a number in ~1 s) — and
both found new problems. Three were HIGH:

1. **An account switch silently moved trading to the burner.** Our own fix nulled the external wallet on
   `accountChanged`, which made the app fall back to the burner client AND fund it from the shared faucet —
   so a visitor who switched accounts in Phantom would have their next trade signed by a different key, with
   no warning. Now the wallet-changed state has NO client at all: nothing can be signed until they reconnect
   or explicitly switch back.
2. **The settlement panel printed 0 and hid the Claim button on a failed read.** A winner holding 10 YES
   would see "Claimable value 0.00 mUSDC" and no button. Unknown now prints as unknown, and the button is
   hidden with an explanation rather than with a wrong amount.
3. **The balances were not tied to the active wallet.** After connecting, the header could show the burner's
   1000 mUSDC under the visitor's own address. Balances are now cleared whenever the active wallet changes.

Also fixed: a missing token account is a real ZERO, not an unknown (the RPC says "could not find account" —
the app was calling that a failed read); a hung market read could latch the board forever (now bounded at
20 s with a queued refresh instead of a dropped one); the cached PDA list now wins over the published index
(so a market created since the last publish does not 404 for 30 s); sell rows are labelled in tokens, not
mUSDC; the price columns say which side they are; the fallback page no longer overflows at 390 px; and the
tap targets are at least 24 px.

PATH      Two-lane regression review -> triage by trust impact -> fix with tests (134 -> 136) -> deploy ->
judge path re-run (27/27 in fallback mode, 0 page errors).

RULED OUT Nothing. Every finding was real; the two lanes were worth more than the time they took.

SPAWNED   Two regression tests: the wallet-change must block trading (client is null), and the traded size
must carry the right unit.

SURPRISE  Fixing the account-switch bug needed a ref, not the status: the balance effect's closure captured a
stale status and kept resetting it, so the first two attempts silently failed the new test.

WORKAROUND When a state must survive an effect that also writes it, keep a ref next to it — the effect's
closure is a snapshot, not a live value.

---

## Entry 19 — The traction counter caught us counting ourselves

FINDING   The 30-minute traction monitor suddenly reported **1 third-party wallet and 2 swaps** - our first
non-zero traction ever. Before celebrating, I asked the chain who that wallet was. Its whole history:
23:40:31 created the outcome-token account, 23:41:48 received devnet SOL, 23:43:56 bought 1 mUSDC YES,
23:44:20 bought 1 mUSDC NO. That is the app's own burner wallet, alive for four minutes. The counter was
counting our own QA as traction, and the live site had already published those numbers.

PATH      The monitor's number looked good, which is exactly why it needed checking. Ask the chain who the
wallet is before believing any counter: one `getSignaturesForAddress` read and the logs answered it.

RULED OUT A real outsider. The wallet was funded three minutes before its first trade and traded both sides
of both demo markets - nobody browses, funds, and trades both sides that fast.

SPAWNED   `artifacts/our-wallets.json`: every wallet we caused to exist, each with the reason, committed so
the exclusion is auditable. The traction report now excludes every wallet in it, not just the project wallet,
and the methodology string says so. Republished the audited fallback with the honest numbers (0 third-party,
8 project swaps) and updated the docs the audit checks.

SURPRISE  The published `public/traction.json` had already carried the inflated numbers to the live site.
The monitor publishes automatically - a wrong number travels faster than a correction.

WORKAROUND For any traction, sign, or usage metric, the subject's wallet identity is part of the metric.
Exclude by wallet, with a committed list and a written reason per wallet, and republish the artifact rather
than only editing the prose.

---

## Entry 20 — The canary caught a judge waiting a minute and a half

FINDING   The hourly first-visit canary failed with "waiting for .trade-panel" after 60 seconds, while the
report on disk still showed a healthy run. Two problems in one: the check had been reporting a STALE
artifact's checks next to a fresh failure, and the failure was real - with the public devnet RPC rate-limited,
the first paint ran three 20-second attempts plus a full program scan (12,303 accounts) before giving up. A
judge on a cold visit could stare at a spinner for over a minute.

PATH     The canary's own report was the clue: the artifact was older than the failure. Fixed both ends - the
first paint now uses a short, fast budget (8 s x 3) and is never allowed to trigger the full scan, and the
check now distinguishes "the app is broken" from "the public RPC is busy": the degraded page, which still
shows the issue, the rule and the trust boundary, counts as an honest state rather than a failure.

RULED OUT A regression in the trade panel. The market read, not the panel, was the problem - and the honest
fallback page was already there.

SPAWNED   `scripts/deadline-canary.py` in the repo, and the host cron now announces a RECOVERY once when the
path comes back, so a break is never silently forgotten.

SURPRISE  The check script writes its report at the END, so a failure at the first step leaves the PREVIOUS
run's artifact on disk - and our canary printed that stale artifact next to the fresh error. A monitoring
script that reads an artifact must know when that artifact was written.

WORKAROUND For any check that writes a report only on success, write a failure report too (with the error),
and stamp it with its own timestamp so the reader can tell old from new.

---

## Entry 21 — A two-lane QA wave on the honesty of the whole product

FINDING   Two lanes, one driving the live app as a cold judge, one auditing the traction measurement against
the chain. The measurement lane's verdict was the important one: **no overstatement on the chain** - 19
transactions, 8 swaps, only two wallets ever traded (the project wallet and our own burner), third-party
genuinely 0, and the volume/fees recompute exactly (12.89 mUSDC, 0.2578). But the judge lane found a HIGH
dead end and six MEDIUM contradictions, most of them of our own making:

1. **HIGH - the judge path dead-ended on a throttled RPC, and Retry did not recover it.** The Retry re-ran
   the full 12,303-account program scan, which takes minutes; a judge clicking it saw nothing happen. The
   first paint now uses a short budget and can never trigger a scan, and Retry uses the fast light path.
2. **MED - the Sell NO impact row said "47.70% YES"** while the quote said "YOU SELL NO". The realised
   average price now carries the side it is about, and a sell row says how many outcome tokens it sells.
3. **MED - the market activity panel counted our own burner as a trader** ("TRADERS 1 creator excluded")
   while the traction panel said 0 - two screens contradicting each other on the same chain. Both now use
   the same committed exclusion list, and the tape marks our own trades "(ours)".
4. **MED - the LP panel said the 2% swap fee was where LP yield comes from**, two lines below the page's own
   disclosure that the fee is split 50/50 protocol and creator. The fee is not LP yield; the dC_t release
   is. The home page's "LPs earn a fee" went with it.
5. **MED - the traction panel could sit empty** ("read chain to count") because the audited fallback was
   fetched inside an effect that is skipped when the chain client is null. It now loads on its own, and the
   panel renders with no client at all.
6. **MED - "OUR WALLETS (EXCLUDED) 8"** - 8 is swaps, not wallets - and the fee tile showed the whole 2% as
   "mUSDC to the protocol" (the protocol's share is 1%). Both relabelled.
7. **MED - a swap with no USDC leg counted as traction** (the old test only covered swaps: 0). Now excluded
   in the app, in the report, and in a new test.

PATH     Lane -> triage by trust impact -> fix with tests (137 -> 140) -> deploy -> judge path re-run (29/29).

RULED OUT Nothing. Every finding was real, and two of the MEDIUMs were contradictions between our own
screens - the kind a judge reads as carelessness.

SPAWNED   Three tests: our burners are never traders; a swap without a USDC leg is not activity; the impact
table labels its side in every direction (also added to the live judge path).

SURPRISE  One of my own earlier "fixes" had encoded the bug in its test: the impact test asserted that a
sell's size unit was "mUSDC", which is exactly what the panel was getting wrong. A test written to match the
current output certifies the current output.

WORKAROUND When a test is added for a bug, write the assertion from the SPEC ("a sell trades outcome
tokens"), not from what the code currently prints.

---

## Entry 22 — The walkthrough had to agree with the app

FINDING   After the QA wave the live app said "OUR SWAPS (EXCLUDED) 8 / 12.89 mUSDC" while the published
walkthrough still showed "PROJECT WALLET (EXCLUDED) 6 / 10.89" - a judge who watched the video and then opened
the site would see two different numbers from the same chain. Small drift, exactly the kind that reads as
carelessness when the whole entry is about measurement honesty.

PATH     Re-recorded all twelve frames against the deployed build (the recorder injects the project wallet, so
no trade is signed), recomposed, and re-ran the per-second QC: 99 seconds, zero blank seconds, minimum pixel
variation 20.7. Read the traction frame with vision to confirm it says what the app says. Published as
release v2.3.0 and repointed every release URL in the repo.

RULED OUT A shorter re-cut. The first eight seconds of the video are the problem and the product; the drift
was in the live-app shots, so only those frames needed re-recording - but a partial re-record would have mixed
two captures of the same build, which is worse.

SPAWNED   `artifacts/video-v3-frames.json` now lists twelve fresh frames with eleven automated checks green
and no page errors; the QC artifact carries the new samples.

SURPRISE  The traction panel's number is now embedded in the build (the audited artifact is imported at build
time), so it shows a number at 742 ms with no network at all. Before that, under a throttled RPC the panel's
static fetch competed with the browser's chain calls and could lose - the canary caught it.

WORKAROUND For a number a judge will see, embed it in the artifact you publish and let the live read upgrade
it. Do not make a static file compete with the network for a request slot.

---

## Entry 23 — The same number, four screens, one rule

FINDING   The third QA wave found the contradiction we had been eliminating one screen at a time, this time in
the *published API*: `/markets.json` said `activity.traders: 1` on two of our markets while the app said "our
wallets excluded" and `/traction.json` said 0. The publisher's own schema note claimed it used the app's rule -
but the code only excluded the market creator, and our burner was counted as an outside trader.

PATH     Before changing anything, ask the chain who traded: every swap on both markets is from the project
wallet or our burner. The API was wrong, not the app. The publisher now reads the same committed
`artifacts/our-wallets.json`, and a judge-path check asserts the published API counts no outside trader on any
of our markets - it failed against the old deployment (`0, 0, 1, 1`) and passes now (`0, 0, 0, 0, 0, 0`).

RULED OUT A real third-party trader. Seven transactions on that market, all ours.

SPAWNED   Two more checks: the API's trader counts, and a phone check (390px: no label under 10px, the Buy/Sell
tabs and amount presets at least 24px tall, no horizontal overflow). The judge path is now 32 checks in either
mode, and the docs audit verifies that quoted count against the artifact.

SURPRISE  The wave's mobile finding named the Buy/Sell tabs as 22px tall. I had already fixed the YES/NO picker
and the amount presets - but the Buy/Sell tabs are a different class (`.mini-tabs`), so my earlier fix missed
them. A fix for "the small buttons" is only as good as the list of buttons you enumerated.

WORKAROUND When you fix a legibility class, enumerate the elements it covers by selector and verify with a
measurement script - not by eye on one screen. `scripts/mobile-type-check.cjs` now prints the computed sizes on
the deployed build, so the claim is a measurement, not an impression.

---

## Entry 24 — The lane that drove the hook found the one path that mattered

FINDING   The code-review lane reproduced a real path back to **burner signing**: after a visitor connected their
own wallet and then switched account inside it, the app blocked trading correctly - but if they then dismissed
the reconnect prompt, the status became "error", the wallet-changed flag cleared, and the burner client came
back. The next trade would have been signed by a key the visitor did not choose. Everything else the lane
checked was sound: the impact maths and all four "pool moves to" directions are correct to displayed precision,
and the live read, `artifacts/traction.json`, `public/traction.json` and the build-embedded copy all agree with
a fresh full-chain scan.

PATH     The burner client is now gated on a ref that says "the visitor has connected their own wallet", not on
the current status - a failed reconnect cannot clear it. The visitor has to press "Use burner wallet" to get
the burner back, which is an explicit choice.

RULED OUT A regression from the fix. The bug was in the *catch* branch of the reconnect, which the previous
fix never touched.

SPAWNED   Two tests: a failed reconnect must leave `client` null, and one transaction seen on two of our markets
must count once (the traction read now carries the signature and dedupes).

ALSO      Three smaller fixes from the same lane: the fee tile said "2% mUSDC leg" while our volume measure is
the signer's net delta - it now says "2% of the volume shown", and the report's methodology says the same; the
trade tape labelled only OUR_WALLETS as ours, not the market creator; and "Invalid param" is no longer read as
a real zero balance (only an explicit missing-account answer is).

WORKAROUND Gate a safety property on a fact ("the visitor chose this wallet"), not on a derived state
("the status happens to be X"). A catch branch can change the status without changing the fact.

---

## Entry 25 — A trade that landed was reported as failed

FINDING   Re-proving the trade path in the last hour surfaced a defect no lane had found: the SDK abandons
confirmation after 30 seconds, and on a throttled public RPC a swap that **does** land is reported as
"Transaction was not confirmed in 30.00 seconds. It is unknown if it succeeded or failed" - with a
**truncated signature** (55 characters, not 88), so the visitor cannot even look it up. Our own test trade was
exactly this case: the app gave up at 18:56 UTC and the swap landed minutes later. It is the ninth excluded
swap in `artifacts/traction.json`, which is how the judge path caught it: the live panel said 9 and the audited
artifact said 8, and the check failed rather than the page.

PATH     New `src/lib/confirmation.ts`: when the SDK times out, the app looks the transaction up itself for up
to 90 seconds, surviving throttles, and reports either "confirmed" (with the explorer link) or "sent but not
confirmed yet - signature `<full>`, check it before trying again". The full signature is taken from the error
object, not from the SDK's message, which truncates it. Four tests cover confirmed, throttled, on-chain-failure
and timeout. 147/147 pass.

RULED OUT A failed transaction. The wallet's signature history shows the swap landed; the wallet had 0.03 SOL
and the fee was paid. The blockhash had simply expired before inclusion - the signature was valid, the window
was not.

SPAWNED   `artifacts/trade-path-live.json` had been **overwritten** by that failed run, and the judge-facing
copy points straight at it. Restored to the last confirmed swap (`5Mc5TWvT9SFxcSy8d5KDjM5f2gYxMWqzF5tsSK5CYLvKDV2LgodNFJHfWEhNnej61XtVcREyXTpEjFrRNSMpQXmN`, no error) with an honest note recording the timeout run and the fix.

ALSO      The sponsor's devnet deployment was switched off mid-session - `pm-amm-devnet.vercel.app` answers
**402 `DEPLOYMENT_DISABLED`** for every path, including their faucet, so no judge can obtain test mUSDC. The
app now names that outage exactly ("PREDICT's devnet faucet is switched off right now") instead of guessing
from a status code, the button points at the documented `DEVNET.md` path, and a read-only watcher probes every
15 minutes and reports only on a change. A POST probe was deliberately avoided: it would mint mUSDC and burn the
IP's daily faucet quota.

SURPRISE  The proof that the trade path still works was the thing that broke the judge path. A failed re-run
writing over a good artifact is worse than no artifact: the number moved because the chain moved, and every
published figure had to follow it within the hour (8 swaps / 12.89 mUSDC -> 9 / 13.88, 0.2578 -> 0.2776 fees,
143 -> 147 tests) or the app and the audit would have contradicted each other again.

WORKAROUND A client-side timeout is not a transaction failure. Before telling a visitor that a swap failed,
check the signature yourself, and show the signature in full - a truncated one cannot be verified by anyone.
And keep the last good proof artifact separate from the newest run: a proof script that overwrites its artifact
on failure will eventually publish a failure as the proof.

---

## Entry 26 — We filed a bug, then we fixed it upstream

FINDING   Our own issue #16 said the SDK's `estimateSwapOutput` is pre-fee. Reporting it was the easy half. Turning it into a
**fix** exposed a second, larger defect nobody had filed: a token->USDC swap is **not** the buy maths with the side reversed.
The program moves the price instead (`new_z IS Phi_inv(P_new), use LUT directly`, `anchor/programs/pm_amm/src/pm_math.rs`),
but the SDK's documented mirror trick predicts **207,461** where the program moves **51,818** out of the vault - a ~4x
over-quote on a sell. Anyone using the SDK's sell path for a user-facing "you receive" number is wrong by 4x.

PATH     Wrote `estimateSwapOutputNet` in the SDK: fee off the input for USDC-in, fee off the output for USDC-out, and the
program's own price-identity mechanism (with its `z` clamp of `[-5.9, 5.9]`) for the sell directions. Verified it by
**simulating the real `swap` instruction on devnet** and reading the token-balance deltas the program caused: within 1 raw
unit in all four USDC-leg directions. Cross-checked against the Python oracle over 96 price/`L_eff`/amount combinations.
Opened as PR #20 (2 commits, mergeable) and commented the evidence on issue #16.

RULED OUT A docs-only fix. The SDK's `llms.txt` already warned that `estimateSwapOutput` is fee-unaware - the maintainers
knew, and a client following the docs still has to hand-apply the fee in two places, once per direction. A helper removes
the chance of getting it wrong.

SPAWNED   `packages/sdk/test/math.cjs` - 12 pure-math checks with no chain and no validator. `smoke.cjs` needs a local
validator and cannot run in CI, so these can, and the workflow now runs them (`pnpm --filter @pm-amm/sdk test:math`).

ALSO      **The oracle and the program disagree by a few units, and the program is right.** The oracle round-trips through the
price (`Phi(z) -> Phi_inv(Phi(z))`); the program deliberately does not ("avoids expensive Phi(z) -> Phi_inv(Phi(z))
round-trip that blows CU budget"). Since `capitalPhi` here is Abramowitz & Stegun (~1.5e-7), the oracle drifts. We follow the
program, so we match it to ~1 unit rather than the oracle's ~5. And **my first inverse-CDF attempt made things worse** -
refining Acklam's approximation with the low-precision `capitalPhi` degraded an already-good result. I removed the refinement
and the unused function rather than ship a plausible-looking inverse.

WORKAROUND Let the chain referee: simulate the instruction and compare the balances it moved. A quote that agrees with the
oracle is not proof; a quote that agrees with the *program* is. And when two implementations disagree, read the program's
source comment - it said exactly which path it took and why.

## Entry 27 — The audit that printed its findings and still passed

FINDING   The paste-ready file, `SUBMISSION-UPDATE.md`, claimed **140 tests** (actual: 147) and **30 judge-path checks**
(actual: 34). It passed every gate. Two independent reasons, and each one alone was enough to hide it:

1. **The patterns did not match markdown.** The audit matched `/(\d+) unit and component tests/`; the file said
   `**140** unit and component tests`, so the `**` between the number and the words made every pattern miss. Unbolded
   phrasings were checked; the bold ones - the ones that read as current and authoritative - were invisible.
2. **The audit never exited non-zero.** It printed stale claims as JSON and exited 0. The CI step I had wired an hour
   earlier (`- run: node scripts/docs-number-audit.cjs`) would have **passed the build** on a stale claim. The gate was
   decorative: it reported without deciding.

PATH     Strip `**` before matching; `process.exit(1)` when any claim is stale; skip the historical "Old" column of a
`| Claim | Old | New |` table, because it records the past rather than the present (my first fix flagged that column as a
false positive - 11 claims - so I made the comparison know about the table's shape instead of loosening the check).
Proved it by injecting drift: `**99** unit and component tests` -> exit 1 naming the claim; restored -> exit 0.

SPAWNED   `scripts/docs-coverage-report.cjs`, which lists every number in the judge-facing docs that **no** audit pattern
covers. It found what the patterns could not: the README quoted a **live** pm-AMM price ("you receive 1.951 YES") that
the chain no longer produces - the pool had traded and `L_eff` had decayed, so the live quote was **1.878**. A judge
reading the README and then opening the app would have seen two different numbers.

ALSO      Two duplicated paragraphs in `SUBMISSION.md` (the same proof stated twice in a row, and once doubled inside a
single line) - found by reading, not by tooling. The number audit cannot see a repeated sentence, only a wrong one.

RULED OUT Freezing today's quote in the README. It would drift again with the next trade, and the decay makes it drift on a
timer. The quote is now stated as a **dated measurement** (2026-12-07, from `artifacts/trade-path-live.json`), the README
says the live number differs and why, and `scripts/current-quote.cjs` recomputes it from chain state so a judge can check
instead of trusting.

WORKAROUND The judge path now compares the **displayed** quote against an independent computation from chain state, and
fails if they disagree (35th check). Two details made it real rather than decorative: the comparison lives in a pure
function with a `--self-test` mode (six cases, including "a wrong quote never agrees"), because the live run kept
*deferring* under RPC throttling and I could not otherwise tell a gate that never fires from one that passes; and a
throttled RPC is a **deferral** (with the reason recorded), not a failure - a mismatch is a defect, a 429 is weather.

SURPRISE  The public devnet RPC rate-limits so hard that the independent read and the page read fight each other. The
fix was endpoint fallback with a short per-endpoint window (the SDK's own retries otherwise eat the entire budget before
the second endpoint is tried) - and `rpc.ankr.com/solana_devnet` answers when `api.devnet.solana.com` is 429.

## Entry 28 - The video, the gate, and the two ways CI failed

FINDING   The published demo video showed the traction panel reading **8 swaps / 12.89 mUSDC** (the audited
reading of 2026-12-08 05:17 UTC) while the docs and the live site quoted **9 swaps / 13.88 mUSDC / 0.2776 mUSDC
fees**. One frame contradicted every other artifact - and a video is the artifact a judge is most likely to watch
without reading anything else.

PATH     Re-recorded the frames against the deployed app (`scripts/record-frames-v4.cjs`), re-rendered the cut
(`make-video-v4.cjs`) and re-ran the per-second QC: 99 seconds, zero blank seconds, zero low-variation seconds,
min standard deviation 20.7 - the same structure as the previous cut, with current numbers. Published as release
**v2.4.0**, repointed the docs, the app's "Watch the 99s demo" button and the outreach kit, and verified the deployed
bundle really serves `deadline-demo-v4.mp4` from `releases/download/v2.4.0`.

ALSO      Adding `artifacts/README.md` - the evidence index, a judge-facing document - to the docs audit immediately
found two stale claims in it: the test count (140, from far back) and the link count. It had never been audited, because
nobody checked whether the list of audited documents was complete.

SPAWNED   `scripts/docs-coverage-report.cjs`, which lists every number in the judge-facing docs that **no** audit pattern
covers. It is how the stale live quote in the README was found in the first place, and how the "1 mUSDC each" claim was
pinned down and then verified against the claim transaction's token deltas: 9,511,750 raw USDC paid for 9,511,750 raw
winning tokens - exactly 1:1, so the docs were right and now the claim is checkable (`scripts/claim-payout-proof.cjs`).

WORKAROUND Two ways CI failed on the same new checks, both worth recording:

1. **The audit read a file that CI does not have.** `artifacts/sponsor-deployment-state.json` is written by a local
   watcher and is gitignored, so the audit crashed with ENOENT in CI and the deploy stopped for three commits. The fix
   is not to commit the file (a stale committed copy would keep saying "the sponsor is down" after they come back) but
   to read it when it exists and skip that one claim when it does not.
2. **An unknown ground truth is not a stale claim.** The audit scraped the test count from vitest's text output; in CI the
   summary was not in the last lines, so the count came back as **-1** and every document was reported as stale - a gate
   that cries wolf gets ignored. The count now comes from vitest's JSON reporter, and when the truth is unavailable the
   audit reports **UNDETERMINED** and exits 0 instead of inventing a mismatch.

SURPRISE  The docs quote the link count, and the link count includes the docs' own links - so publishing a new video URL
changed the number the docs have to quote (45 -> 44 once the live app stopped carrying the old one). The audit caught the
loop on its own, which is the only reason it did not become another silent drift.

## Entry 29 - The gate that had no teeth, and the index that was not an index

FINDING   The paste-ready file, `SUBMISSION-UPDATE.md`, claimed **140 tests** (actual: 147) and **30 judge-path
checks** (actual: 34). It passed every gate. Two independent reasons, each sufficient on its own:

1. **The patterns did not match markdown.** The audit matched `/(\d+) unit and component tests/`; the file said
   `**140** unit and component tests`, so the `**` between the number and the words made every pattern miss. Unbolded
   phrasings were checked; the bold ones - the ones that read as current and authoritative - were invisible.
2. **The audit never exited non-zero.** It printed stale claims as JSON and exited 0. The CI step I had wired an hour
   earlier (`- run: node scripts/docs-number-audit.cjs`) would have **passed the build** on a stale claim. The gate was
   decorative: it reported without deciding.

PATH     Strip `**` before matching; `process.exit(1)` when any claim is stale; skip the historical "Old" column of a
`| Claim | Old | New |` table, because it records the past rather than the present (my first fix flagged that column as a
false positive - 11 claims - so I made the comparison know about the table's shape instead of loosening the check).
Proved it by injecting drift: `**99** unit and component tests` -> exit 1 naming the claim; restored -> exit 0.

SPAWNED   `scripts/docs-coverage-report.cjs`, which lists every number in the judge-facing docs that **no** audit pattern
covers. It found what the patterns could not: the README quoted a **live** pm-AMM price ("you receive 1.951 YES") that
the chain no longer produces - the pool had traded and `L_eff` had decayed, so the live quote was **1.878**. A judge
reading the README and then opening the app would have seen two different numbers.

ALSO      Two duplicated paragraphs in `SUBMISSION.md` (the same proof stated twice in a row, and once doubled inside a
single line) - found by reading, not by tooling. The number audit cannot see a repeated sentence, only a wrong one.

RULED OUT Freezing today's quote in the README. It would drift again with the next trade, and the decay makes it drift on a
timer. The quote is now stated as a **dated measurement** (2026-12-07, from `artifacts/trade-path-live.json`), the README
says the live number differs and why, and `scripts/current-quote.cjs` recomputes it from chain state so a judge can check
instead of trusting.

WORKAROUND The judge path now compares the **displayed** quote against an independent computation from chain state, and
fails if they disagree (35th check). Two details made it real rather than decorative: the comparison lives in a pure
function with a `--self-test` mode (six cases, including "a wrong quote never agrees"), because the live run kept
*deferring* under RPC throttling and I could not otherwise tell a gate that never fires from one that passes; and a
throttled RPC is a **deferral** (with the reason recorded), not a failure - a mismatch is a defect, a 429 is weather.

SURPRISE  The public devnet RPC rate-limits so hard that the independent read and the page read fight each other. The
fix was endpoint fallback with a short per-endpoint window (the SDK's own retries otherwise eat the entire budget before
the second endpoint is tried) - and `rpc.ankr.com/solana_devnet` answers when `api.devnet.solana.com` is 429.

## Entry 30 - The evidence index was not an index

FINDING   `artifacts/README.md` presents itself as the evidence trail, and **19 of the 62 artifacts were never named in
it** - including the create-flow screenshots, the mobile screenshots, the trade path before/after, the simulator and
sponsor-app-listing shots, the frame manifests, and the previous video cut. A judge reading the index to find the proofs
would not find them.

PATH     `scripts/artifacts-index-audit.cjs` checks both directions: every artifact is named in the index, and every local
link the index contains resolves. It found the 19 gaps immediately; I added a "Screenshots and manifests" section
describing what each one shows. The audit now reports 62 files and every link resolving, and it is a CI step.

ALSO      The same audit caught the index linking to three files that are **gitignored live readings**
(`sponsor-deployment-state.json`, `canary-state.json`, `traction-live.json`). A judge following those links in a fresh
clone gets nothing. They are now named in prose with the script that writes them, and the committed audited report is
linked instead.

WORKAROUND Inserting a CI step between a step and its `env:` block silently moves the token: the upstream-links audit
lost `GH_TOKEN` and CI failed with a `gh` usage dump. Re-read the workflow after inserting, and make every audit fail with
a clear message when it cannot authenticate - "gh cannot authenticate, so the upstream claims cannot be checked" - rather
than a CLI usage error. My first fix was too strict (it required the env var, which breaks the local path where `gh` uses
its own login); the correct check asks `gh` whether it can authenticate at all.

RULED OUT Committing the live readings to make the links work. They change on every run, so a committed copy is a stale
snapshot that the index would then present as current - the same failure as a frozen quote in prose.

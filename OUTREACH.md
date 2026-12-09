# Deadline outreach kit — ready to publish

All assets are devnet-only. Do not imply adoption before `artifacts/traction.json` shows third-party swaps.
Current honest number: **0 third-party wallets, 0 third-party swaps** (project-wallet trades are excluded and
labelled). Every claim below is backed by a chain-decoded artifact.

---

## Where to post

| Channel | Link | Notes |
|---|---|---|
| Official launch thread (X) | https://x.com/solana/status/2127781103926952198 | Replying here is the most visible spot for a hackathon entry |
| Sponsor's X (PREDICT) | https://x.com/Predict_PM_AMM | Tag them in your own post so the entry reaches other builders |
| Sponsor author's X | https://x.com/JustSparkIdeas | Same |
| Partner Discord (invite) | https://discord.gg/orbitflare | Hackathon builders hang out here — ask for feedback, not just a click |
| Sponsor's tracker | https://github.com/sparkfun-labs/pm-amm/issues/14 | Our builder report; reply there if someone asks about the integration |

Posting only needs your account — nothing has to be authorized on our side.

---

## X — single post

> Built **Deadline** for the Solana hackathon: YES/NO prediction markets on public GitHub issues, powered by PREDICT's pm-AMM.
>
> "Will this issue close by the deadline?" → trade it, then settle it from GitHub's own close/reopen history.
>
> Devnet demo (test funds only): https://xshadowxiq.github.io/deadline-markets/
> External market on PREDICT issue #12: https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821
> Second one, on a Solana SIMD discussion: https://xshadowxiq.github.io/deadline-markets/#/market/66488752408300
>
> The resolution rule lives on-chain (`deadline:owner/repo#issue`). No private registry.
> Both markets were listed in PREDICT's own devnet app — we intercepted its chain read to check.
> (Their devnet deployment is switched off at the moment, so that URL answers 402; ours is up.)

## X — thread (3 posts)

**1/**
> Built **Deadline** for the Solana hackathon: prediction markets on public GitHub issues, on PREDICT's pm-AMM.
>
> Any public issue becomes a YES/NO market: "will `owner/repo#issue` close by the deadline?"
>
> The rule lives on-chain as `deadline:owner/repo#issue`, so the market is self-describing.
> https://xshadowxiq.github.io/deadline-markets/

**2/**
> What it does beyond trading:
> → **Rule simulator** — paste any issue, replay its close/reopen history against a date, see the verdict + the events it counted (and a link to GitHub to check us). No market needed.
> → **LP panel** — pool value, expected daily LVR, your position, the permissionless `dC_t` accrual.
> → **Live traction panel** — our own numbers, decoded from chain, with project trades shown as excluded.
> → **Price-impact table** — what 1 / 5 / 25 / 100 mUSDC actually costs you in that pool, from the program's own curve.
> → **Our quote is pinned to PREDICT's Rust** (fee, six swap directions, z-clamp) and matches the chain to the raw unit.

**3/**
> Honest part first: traction is **0 third-party wallets / 0 third-party swaps** so far — all chain activity is ours, and we exclude it rather than count it.
>
> Resolution is creator-submitted, not dispute-protected yet, and V1 scopes to cross-team/public-bounty issues because betting on your own deadline is a weak incentive.
>
> Devnet only, test funds have no value. Try it and tell me what breaks: https://xshadowxiq.github.io/deadline-markets/

## Discord / Telegram

> **Deadline** — a Solana hackathon build on PREDICT's pm-AMM: any public GitHub issue becomes a YES/NO "will it close by the deadline?" market.
>
> • The resolution rule lives on-chain (`deadline:owner/repo#issue`) — no private registry
> • **Rule simulator**: paste any issue, replay its close/reopen history against a date, see the verdict and the events it counted — no market required
> • **LP panel**: pool value, expected daily LVR, permissionless `dC_t` accrual
> • A **live traction panel** that decodes our own numbers from chain and shows project trades as excluded
> • A **price-impact table** per market: what 1 / 5 / 25 / 100 mUSDC costs you, from the program's own curve
> • Public JSON API for the board: https://xshadowxiq.github.io/deadline-markets/markets.json
>
> App: https://xshadowxiq.github.io/deadline-markets/
> External market (PREDICT issue #12): https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821
> 99s walkthrough: https://github.com/xShadowxIQ/deadline-markets/releases/download/v2.4.0/deadline-demo-v4.mp4
>
> Devnet only — test funds have no value. Traction so far: 0 third-party wallets / 0 third-party swaps; our own trades are excluded and labelled rather than counted. Feedback on the resolution model is especially welcome.

## Direct message to a participant

> Hey — I built **Deadline** for the Solana Perps & Prediction Markets hackathon: it turns a public GitHub issue into a YES/NO deadline market on PREDICT's pm-AMM. Live devnet app: https://xshadowxiq.github.io/deadline-markets/ External demo: https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821
>
> If you have a few minutes, I'd value you trying it and trading 5–25 mUSDC (devnet/test funds only). Honest caveat: V1 scopes to cross-team/bounty issues because betting on your own deadline is weak incentive design, and resolution is still creator-submitted rather than dispute-protected.

## GitHub comment — external PREDICT issue #12 (already posted)

> @Degenapetrader — for the Solana Perps & Prediction Markets hackathon I built **Deadline**, a PREDICT pm-AMM app that turns public GitHub issues into YES/NO “will this close by the deadline?” markets. I created a 7-day devnet market for this issue so the flow uses an external repo rather than only my own: https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821
>
> This is an unofficial, test-only experiment (no real funds, not affiliated with PREDICT). The market points at this issue, and the GitHub timeline proposes the outcome; PREDICT’s creator authority still submits the resolution on-chain. Happy to remove it if that is unwelcome, and feedback on the resolution model is very welcome.
>
> If you are building prediction markets or issue trackers, I would value a real try: https://xshadowxiq.github.io/deadline-markets/

---

## Fact sheet (for comments and replies)

- **Live app:** https://xshadowxiq.github.io/deadline-markets/
- **External market** (PREDICT's own issue #12): https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821
- **Rule simulator** (paste any issue): https://xshadowxiq.github.io/deadline-markets/#/simulate?issue=sparkfun-labs%2Fpm-amm%2312
- **Public JSON API:** https://xshadowxiq.github.io/deadline-markets/markets.json
- **Source (MIT):** https://github.com/xShadowxIQ/deadline-markets
- **99-second walkthrough:** https://github.com/xShadowxIQ/deadline-markets/releases/download/v2.4.0/deadline-demo-v4.mp4
- **Judge scorecard** (criterion → evidence → gap): https://github.com/xShadowxIQ/deadline-markets/blob/main/JUDGING-SCORECARD.md
- **Traction audit (chain-decoded):** https://github.com/xShadowxIQ/deadline-markets/blob/main/artifacts/traction.json
- **Upstream contributions to PREDICT:** https://github.com/sparkfun-labs/pm-amm/pull/13 (GitHub-issue market example) · https://github.com/sparkfun-labs/pm-amm/pull/15 (client-side handling for the compute-unit limit) · https://github.com/sparkfun-labs/pm-amm/pull/20 (the fix for it: a fee-aware swap quote, verified against the program on devnet) · https://github.com/sparkfun-labs/pm-amm/issues/16 (the SDK's `estimateSwapOutput` is pre-fee — measured, with the receipt) · **builder report:** https://github.com/sparkfun-labs/pm-amm/issues/14

## Likely questions

**"Is this real or a demo?"** — A working app on devnet with real pm-AMM markets, real liquidity, and a settled
market; the only thing missing is other people trading. Everything is open source and the numbers are decoded
from chain, not asserted.

**"How does it resolve?"** — Replay the issue's `closed`/`reopened` events up to the exact on-chain deadline: closed
means YES, open means NO. The rule is encoded in the market name. The creator submits the outcome on-chain —
that is the trust boundary, and the app says so on screen.

**"Why the pm-AMM and not an order book?"** — Outcome tokens pay $1 or $0, and a constant-product curve bleeds LPs
unevenly and collapses at expiry. PREDICT's pm-AMM gives uniform loss-versus-rebalancing with a dynamic
`Lₜ = L₀√(T−t)` schedule, so liquidity fills both sides instantly and is released to LPs continuously.

**"Is it audited?"** — No. It is a devnet proof of concept built on PREDICT's open-source program; we inherit
PREDICT's own limits (centralized resolution, single-key upgrade authority, no third-party audit).

## If a judge asks for the latest

`SUBMISSION-UPDATE.md` lists what changed since the entry was submitted (video URL, test count, the live
trade proof) — paste-ready, old value next to new.

## Tracking rule

After outreach, rerun:

```bash
node scripts/traction-report.cjs
```

Only report wallet and swap counts from that report. Do not count views, reactions, likes, creator trades, or failed transactions as third-party traction.

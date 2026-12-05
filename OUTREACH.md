# Deadline outreach — ready to publish

All assets are devnet-only. Do not imply adoption before `artifacts/traction.json` shows third-party swaps.

## GitHub comment — external PREDICT issue #12

Posted in-thread as a transparent devnet experiment, with the author cc’d:

> @Degenapetrader — for the Solana Perps & Prediction Markets hackathon I built **Deadline**, a PREDICT pm-AMM app that turns public GitHub issues into YES/NO “will this close by the deadline?” markets. I created a 7-day devnet market for this issue so the flow uses an external repo rather than only my own: https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821
>
> This is an unofficial, test-only experiment (no real funds, not affiliated with PREDICT). The market points at this issue, and the GitHub timeline proposes the outcome; PREDICT’s creator authority still submits the resolution on-chain. Happy to remove it if that is unwelcome, and feedback on the resolution model is very welcome.
>
> If you are building prediction markets or issue trackers, I would value a real try: https://xshadowxiq.github.io/deadline-markets/

## X — primary post

> Built **Deadline**: YES/NO prediction markets on public GitHub issues, powered by PREDICT’s pm-AMM on Solana.
>
> “Will this issue close by the deadline?” → trade it, then use GitHub’s event history as evidence.
>
> Live devnet demo (test funds only): https://xshadowxiq.github.io/deadline-markets/
> External market on PREDICT issue #12: https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821
>
> No private registry. The market rule lives on-chain.

## X — reply with caveat and honest traction

> Honest caveat: V1 scopes to cross-team/public-bounty issues because betting on your own deadline is a weak incentive. Maintainers still control issue state, and resolution is creator-submitted—not dispute-protected yet.
>
> Traction so far: 0 third-party wallets / 0 third-party swaps (project-wallet trades excluded). We report on-chain swaps, not impressions: https://github.com/xShadowxIQ/deadline-markets/blob/main/artifacts/traction.json

## Discord — Solana / hackathon builders

> **Built for the Solana Perps & Prediction Markets hackathon: Deadline** — public GitHub issues become YES/NO “will it close by the deadline?” markets on PREDICT’s pm-AMM.
>
> Live devnet app: https://xshadowxiq.github.io/deadline-markets/
> External demo on PREDICT’s own issue #12: https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821
>
> If you want to try it, the temporary burner wallet makes the path quick. Test funds only; no real value.
>
> We deliberately scope V1 to cross-team and public-bounty issues because a team betting on its own deadline has a weak incentive. It is not dispute-protected yet.
>
> Honest traction: 0 third-party wallets so far; creator trades are excluded from the on-chain count. If you try it and trade, I’d value the feedback: https://github.com/xShadowxIQ/deadline-markets

## Telegram — concise

> **Deadline** (Solana hackathon): turn a public GitHub issue into a YES/NO “will it close by the deadline?” market on PREDICT’s pm-AMM.
>
> Try the devnet app: https://xshadowxiq.github.io/deadline-markets/
> External demo: https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821
>
> Test funds only. V1 focuses on cross-team/bounty issues because self-controlled deadlines are a weak incentive. Current honest traction: 0 third-party wallets; creator trades excluded.

## Direct message to a participant

> Hey — I built **Deadline** for the Solana Perps & Prediction Markets hackathon: it turns a public GitHub issue into a YES/NO deadline market on PREDICT’s pm-AMM. Live devnet app: https://xshadowxiq.github.io/deadline-markets/ External demo: https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821
>
> If you have a few minutes, I’d value you trying it and trading 1–5 mUSDC (devnet/test funds only). Honest caveat: V1 scopes to cross-team/bounty issues because betting on your own deadline is weak incentive design, and resolution is still creator-submitted rather than dispute-protected.

## Tracking rule

After outreach, rerun:

```bash
node scripts/traction-report.cjs
```

Only report wallet and swap counts from that report. Do not count views, reactions, likes, creator trades, or failed transactions as third-party traction.

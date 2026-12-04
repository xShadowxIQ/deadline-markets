# Security notes

## Deployment boundary

Deadline is a Solana **devnet** proof of concept. It is not audited and must not be used with real funds or mainnet secret keys. The UI labels this limitation, uses the dedicated devnet mUSDC mint, and derives a fresh browser-only burner key rather than requesting a user’s mainnet wallet.

## Browser key handling

The burner secret key is stored in `localStorage` under `deadline-devnet-burner-v1`. Any JavaScript executing on the origin could read it. Do not import a valuable key into this storage or reuse the burner outside devnet. There is no backend and the app never transmits the secret key to Deadline infrastructure.

## Resolution trust model

GitHub is a centralized evidence source and PREDICT’s market creator remains the on-chain resolution authority. Deadline computes a deterministic result from public close/reopen events but cannot stop a creator from bypassing the UI and submitting another result through PREDICT directly. Do not describe this implementation as trustless or dispute-protected.

The resolver refuses to guess when the GitHub API fails or more than 2,000 timeline events would be required. Production use should add bonded proposals, disputes, and a permissionless fallback.

## RPC and third parties

The app talks directly to Solana’s public devnet RPC, GitHub’s public REST API, and PREDICT’s faucet. Those services can observe IP addresses and requested public keys and can rate-limit or become unavailable. Market reading does not depend on GitHub.

## Dependency audit (December 4, 2026)

`npm audit --omit=dev` reports 13 advisories (7 moderate, 6 high) in transitive Solana/Anchor dependencies, including `bigint-buffer`, `stream-json`, `toml`, and `uuid`. npm reports no currently published fix for these paths. This is disclosed rather than suppressed. The audit covers the dependency tree, not a proof that every advisory is exploitable in Deadline’s browser use.

Re-run `npm audit --omit=dev` before any production deployment, update PREDICT/Anchor/Solana packages when patched releases exist, and perform an independent security review before accepting real assets.

## Reporting

Open a private security advisory on the project repository rather than attaching secrets or private exploit details to a public issue.

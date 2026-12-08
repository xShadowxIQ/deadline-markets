#!/usr/bin/env python3
"""Deadline traction + outreach monitor.

Emits output only when:
  1. measured third-party traction changes, or
  2. someone other than the project owner replies on the external PREDICT issue.
Empty stdout means "nothing changed" and the cron job sends nothing.
"""
import json
import os
import pathlib
import shutil
import subprocess
import sys
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
REPORT = ROOT / "artifacts" / "traction-live.json"
STATE = ROOT / "artifacts" / "traction-watch-state.json"
ISSUE_COMMENTS_URL = "https://api.github.com/repos/sparkfun-labs/pm-amm/issues/12/comments"
REPO_URL = "https://api.github.com/repos/xShadowxIQ/deadline-markets"
PROJECT_LOGIN = "xshadowxiq"


def fetch_replies():
    request = urllib.request.Request(
        ISSUE_COMMENTS_URL,
        headers={"User-Agent": "deadline-traction-watch", "Accept": "application/vnd.github+json"},
    )
    with urllib.request.urlopen(request, timeout=25) as response:
        comments = json.load(response)
    return [
        {"author": comment["user"]["login"], "url": comment["html_url"], "createdAt": comment["created_at"]}
        for comment in comments
        if comment["user"]["login"].lower() != PROJECT_LOGIN
    ]


def fetch_repo_stats():
    """Stars and forks on our repo — a signal a judge can see for themselves."""
    request = urllib.request.Request(
        REPO_URL,
        headers={"User-Agent": "deadline-traction-watch", "Accept": "application/vnd.github+json"},
    )
    with urllib.request.urlopen(request, timeout=25) as response:
        payload = json.load(response)
    return {"stars": int(payload.get("stargazers_count", 0)), "forks": int(payload.get("forks_count", 0))}


def run_report(attempts=3, delay=45):
    """Run the chain report, retrying while the public RPC is busy."""
    last_error = None
    for attempt in range(attempts):
        try:
            subprocess.run(
                ["node", "scripts/traction-report.cjs"],
                cwd=ROOT,
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
                timeout=300,
                text=True,
                env={**os.environ, "TRACTION_REPORT_FILE": str(REPORT)},
            )
            return json.loads(REPORT.read_text())
        except Exception as error:  # noqa: BLE001
            last_error = error
            if attempt < attempts - 1:
                time.sleep(delay)
    raise last_error


try:
    report = run_report()
    # Keep the public index fresh too: the app renders its board from it.
    try:
        shutil.copyfile(REPORT, ROOT / "public" / "traction.json")
    except Exception:
        pass
    try:
        subprocess.run(
            ["node", "scripts/publish-markets-api.cjs"],
            cwd=ROOT,
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            timeout=300,
            text=True,
        )
    except Exception:
        pass
    current = {
        "uniqueThirdPartyWallets": int(report["uniqueThirdPartyWallets"]),
        "thirdPartySwapCount": int(report["thirdPartySwapCount"]),
        "projectWalletSwapCount": int(report["projectWalletSwapCount"]),
        "thirdPartyVolumeUsdc": report.get("pmAmmMetrics", {}).get("thirdPartyVolumeUsdc", 0),
    }
    # Markets carrying OUR rule format that someone else created: the clearest
    # adoption signal we could ask for.
    project_wallets = {wallet.lower() for wallet in report.get("excludedWallets", [])}
    adopted = [
        market for market in report.get("marketsScanned", [])
        if market.get("creator", "").lower() not in project_wallets
    ]
    current["adoptedMarkets"] = sorted(
        f"{market.get('issue', 'unknown issue')} (market {market.get('marketId')})"
        for market in adopted
    )
    replies = fetch_replies()
    try:
        current.update(fetch_repo_stats())
    except Exception:
        pass
    if not report.get("excludedWallets"):
        print("WARNING: no wallets are excluded from the traction count - our own trades would be counted as traction.")
    current["excludedWallets"] = sorted(report.get("excludedWallets", []))
except Exception as error:  # noqa: BLE001
    # A busy public RPC must not break the monitor: keep the last known report,
    # say plainly that it is stale, and let the next tick pick it up.
    stale = ""
    if REPORT.exists():
        try:
            previous_report = json.loads(REPORT.read_text())
            stale = f" Keeping the last known report from {previous_report.get('generatedAt')}."
        except Exception:
            stale = ""
    print(f"Deadline monitor: chain read failed ({error}).{stale}", file=sys.stderr)
    raise SystemExit(0)

previous = None
if STATE.exists():
    try:
        previous = json.loads(STATE.read_text())
    except Exception:
        previous = None

traction_changed = previous is not None and any(
    key in previous and previous[key] != value for key, value in current.items()
)
first_run = previous is None
previous_replies = (previous or {}).get("githubReplies", [])
previous_urls = {item.get("url") for item in previous_replies}
new_replies = [reply for reply in replies if reply["url"] not in previous_urls]

STATE.write_text(json.dumps({**current, "githubReplies": replies}, sort_keys=True))

if first_run:
    raise SystemExit(0)
if traction_changed:
    direction = "grew" if current["thirdPartySwapCount"] >= (previous or {}).get("thirdPartySwapCount", 0) else "was corrected down"
    print(
        f"Deadline traction {direction} on-chain: "
        f"{current['uniqueThirdPartyWallets']} third-party wallet(s), "
        f"{current['thirdPartySwapCount']} third-party swap(s), "
        f"{current['thirdPartyVolumeUsdc']} mUSDC third-party pm-AMM volume. "
        f"Excluded as ours: {current['projectWalletSwapCount']} swap(s) from "
        f"{len(current.get('excludedWallets', []))} wallet(s). "
        "External market: https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821"
    )
previous_adopted = set((previous or {}).get("adoptedMarkets", []))
new_adopted = [entry for entry in current.get("adoptedMarkets", []) if entry not in previous_adopted]
for entry in new_adopted:
    print(
        "Someone else created a market with OUR on-chain rule format (deadline:owner/repo#issue): "
        f"{entry}. That is another builder adopting the convention, not our own trade."
    )
if previous is not None:
    stars = current.get("stars")
    old_stars = previous.get("stars")
    if stars is not None and old_stars is not None and stars != old_stars:
        print(
            f"The repo moved: {old_stars} -> {stars} stars "
            f"({current.get('forks', 0)} forks). https://github.com/xShadowxIQ/deadline-markets"
        )
for reply in new_replies:
    print(
        f"New reply on PREDICT issue #12 from @{reply['author']} — "
        f"reply here: {reply['url']}"
    )

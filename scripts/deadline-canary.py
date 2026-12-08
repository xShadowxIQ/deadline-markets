#!/usr/bin/env python3
# The local judge-path canary: runs the repo's first-visit check against the
# deployed site, prints only when the judge path breaks, and says so once when
# it recovers. Run by a cron every 60 minutes on the build host; the GitHub
# Actions canary (.github/workflows/canary.yml) runs the same check hourly.
"""Deadline judge-path canary.

Runs the first-time-visitor check against the deployed app: a brand-new browser
must get a burner wallet, be funded, and see a live pm-AMM quote. Silent on
success; prints an alert only when the judge path breaks - and one line when it
breaks and then recovers, so a broken judge path is never silently forgotten.
"""
import json
import pathlib
import subprocess
import sys

ROOT = pathlib.Path("/root/hackathons/perps-prediction-2026/deadline")
CHECK = ROOT / "scripts" / "fresh-visitor-check.cjs"
REPORT = ROOT / "artifacts" / "fresh-visitor.json"
STATE = ROOT / "artifacts" / "canary-state.json"


def previous_state() -> dict:
    if not STATE.exists():
        return {}
    try:
        return json.loads(STATE.read_text())
    except Exception:
        return {}


def save_state(state: dict) -> None:
    STATE.write_text(json.dumps(state))


def main() -> int:
    before = previous_state()
    try:
        result = subprocess.run(
            ["node", str(CHECK)],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            timeout=600,
        )
    except subprocess.TimeoutExpired:
        print("DEADLINE JUDGE-PATH CANARY FAILED - the first-visit check did not finish within 10 minutes.")
        return 0

    details = ""
    checks: dict = {}
    if REPORT.exists():
        try:
            report = json.loads(REPORT.read_text())
            checks = report.get("checks", {}) or {}
            details = json.dumps(checks, indent=2)
            if report.get("fundingBannerShown"):
                details += "\nFunding fallback banner was showing (faucet refused this wallet)."
            if report.get("notes"):
                details += "\n" + "\n".join(report["notes"])
            page_errors = report.get("pageErrors") or []
            if page_errors:
                details += "\npage errors: " + "; ".join(str(error) for error in page_errors[:5])
        except Exception as error:  # noqa: BLE001
            details = f"could not read report: {error}"
    else:
        details = (result.stderr or result.stdout or "").strip()[-800:]

    broken = result.returncode != 0
    state = {"broken": broken, "checks": checks}
    save_state(state)

    if broken:
        if before.get("broken") is False:
            print("DEADLINE JUDGE-PATH CANARY BROKE - a first-time visitor could not complete the flow.")
        print(
            f"checks: {details}\n"
            f"artifact: {REPORT}\n"
            f"stderr: {(result.stderr or '').strip()[-600:]}"
        )
        return 0

    if before.get("broken") is True:
        print("DEADLINE JUDGE-PATH CANARY RECOVERED - the first-visit path works again.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

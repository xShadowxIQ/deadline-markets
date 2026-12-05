#!/usr/bin/env python3
"""Emit a message only when Deadline's measured third-party traction changes."""
import json
import os
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
REPORT = ROOT / "artifacts" / "traction-live.json"
STATE = ROOT / "artifacts" / "traction-watch-state.json"

try:
    subprocess.run(
        ["node", "scripts/traction-report.cjs"],
        cwd=ROOT,
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        timeout=150,
        text=True,
        env={**os.environ, "TRACTION_REPORT_FILE": str(REPORT)},
    )
    report = json.loads(REPORT.read_text())
    current = {
        "uniqueThirdPartyWallets": int(report["uniqueThirdPartyWallets"]),
        "thirdPartySwapCount": int(report["thirdPartySwapCount"]),
        "projectWalletSwapCount": int(report["projectWalletSwapCount"]),
    }
except Exception as error:
    print(f"Deadline traction monitor failed: {error}", file=sys.stderr)
    raise SystemExit(1)

previous = None
if STATE.exists():
    try:
        previous = json.loads(STATE.read_text())
    except Exception:
        previous = None

STATE.write_text(json.dumps(current, sort_keys=True))
if current == previous:
    raise SystemExit(0)

wallets = current["uniqueThirdPartyWallets"]
swaps = current["thirdPartySwapCount"]
print(
    "Deadline traction changed on-chain: "
    f"{wallets} third-party wallet(s), {swaps} third-party swap(s). "
    f"Project-wallet swaps excluded: {current['projectWalletSwapCount']}. "
    "External market: https://xshadowxiq.github.io/deadline-markets/#/market/202847948557821"
)

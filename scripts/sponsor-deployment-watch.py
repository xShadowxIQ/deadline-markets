
#!/usr/bin/env python3
"""Watches the sponsor's devnet deployment and the devnet RPC.

The sponsor's front end (and its faucet) is currently switched off with
HTTP 402 DEPLOYMENT_DISABLED, which means nobody can obtain test mUSDC and
our in-app funding path cannot work. This probe is read-only (a GET, never a
faucet POST) and reports only when the state changes.
"""
import json
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path("/root/hackathons/perps-prediction-2026/deadline")
STATE = ROOT / "artifacts" / "sponsor-deployment-state.json"
URLS = {
    "sponsorDevnetApp": "https://pm-amm-devnet.vercel.app/markets",
    "sponsorMainSite": "https://predict-pm-amm.dev",
    "devnetRpc": "https://api.devnet.solana.com",
}


def status(url: str, rpc: bool = False) -> int:
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": "deadline-sponsor-watch",
            **({"Content-Type": "application/json"} if rpc else {}),
        },
        data=json.dumps({"jsonrpc": "2.0", "id": 1, "method": "getSlot"}).encode() if rpc else None,
        method="POST" if rpc else "GET",
    )
    try:
        with urllib.request.urlopen(request, timeout=25) as response:
            return int(response.status)
    except urllib.error.HTTPError as error:
        return int(error.code)
    except Exception:
        return 0


def main() -> int:
    current = {
        "sponsorDevnetApp": status(URLS["sponsorDevnetApp"]),
        "sponsorMainSite": status(URLS["sponsorMainSite"]),
        "devnetRpc": status(URLS["devnetRpc"], rpc=True),
    }
    previous = {}
    if STATE.exists():
        try:
            previous = json.loads(STATE.read_text())
        except Exception:
            previous = {}
    STATE.write_text(json.dumps(current, sort_keys=True))

    changed = previous and any(previous.get(key) != value for key, value in current.items())
    if not previous or not changed:
        return 0

    app = current["sponsorDevnetApp"]
    if previous.get("sponsorDevnetApp") == 402 and app not in (0, 402):
        print(
            "PREDICT's devnet deployment is answering again (HTTP "
            f"{app}) - the $FAUCET_mUSDC path in our app should work once more. "
            "A judge can now obtain test mUSDC from their devnet front end."
        )
    elif previous.get("sponsorDevnetApp") not in (0, 402) and app == 402:
        print(
            "PREDICT's devnet deployment is answering 402 again (it is switched off). "
            "Nobody can obtain test mUSDC through it right now; our app says so and points at their DEVNET.md."
        )
    if previous.get("devnetRpc") == 200 and current["devnetRpc"] != 200:
        print("The public devnet RPC stopped answering (HTTP " + str(current["devnetRpc"]) + ").")
    elif previous.get("devnetRpc") != 200 and current["devnetRpc"] == 200:
        print("The public devnet RPC is answering again.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

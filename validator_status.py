#!/usr/bin/env python3
"""Read-only IceRoot public testnet status. No keys, wallet or service writes."""
import argparse
import json
import re
import subprocess
import urllib.request
from datetime import datetime, timezone

BASE = "http://127.0.0.1:17669/api"
NETWORK = {"network_identifier": {"blockchain": "iceroot", "network": "testnet"}}
CHAIN = 17668


def post(path, extra=None):
    body = dict(NETWORK, **(extra or {}))
    req = urllib.request.Request(BASE + path, json.dumps(body).encode(),
                                 {"Content-Type": "application/json"}, method="POST")
    # This client must not follow redirects away from local loopback.
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args, **kwargs):
            return None
    with urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect()).open(req, timeout=10) as r:
        raw = r.read(2_000_001)
        if len(raw) > 2_000_000:
            raise ValueError("response too large")
        data = json.loads(raw)
    if not isinstance(data, dict) or "error" in data:
        raise ValueError("invalid API response")
    return data


def service(role):
    try:
        p = subprocess.run(["systemctl", "--user", "is-active", "heartwood-testnet-" + role + ".service"],
                           stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, timeout=5)
        result = p.stdout.strip()
        return result if result in {"active", "inactive", "failed", "activating", "deactivating", "reloading"} else None
    except (OSError, subprocess.TimeoutExpired):
        return None


def nonnegative(x):
    return x if type(x) is int and x >= 0 else None


def boolean(x):
    return x if type(x) is bool else None


def parse_weight(value):
    # Keep large base-unit integers exact. Leave unexpected formats unknown.
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{1,100}", value):
        return None
    return value


def parse_validator(payload, name):
    v = payload.get("validator")
    if not isinstance(v, dict) or v.get("name") != name:
        raise ValueError("validator identity mismatch")
    ranking = v.get("ranking")
    ranking = ranking if isinstance(ranking, dict) else {}
    attestation = v.get("attestation")
    attestation = attestation if isinstance(attestation, dict) else {}
    r = nonnegative(ranking.get("round"))
    a = nonnegative(attestation.get("round"))
    return {"registration_status": v.get("status") if isinstance(v.get("status"), str) else None,
            "ranking_round": r, "rank": nonnegative(ranking.get("rank")),
            "within_cutoff": boolean(ranking.get("within_cutoff")),
            "voters": nonnegative(ranking.get("voters")),
            "vote_weight_base_units": parse_weight(ranking.get("vote_weight")),
            "attestation_round": a, "attestation_lag_rounds": r-a if r is not None and a is not None and r>=a else None,
            "release": attestation.get("release") if isinstance(attestation.get("release"), str) else None}


def parse_roster(payload, name):
    round_id = nonnegative(payload.get("round"))
    rows = payload.get("validators")
    if round_id is None or not isinstance(rows, list):
        raise ValueError("invalid roster")
    if any(not isinstance(row, dict) or not isinstance(row.get("name"), str) for row in rows):
        raise ValueError("invalid roster item")
    if len({row["name"] for row in rows}) != len(rows) or not rows:
        raise ValueError("empty or duplicate roster")
    matches = [row for row in rows if row["name"] == name]
    return {"roster_round": round_id, "seated_now": bool(matches),
            "forging_position": nonnegative(matches[0].get("forging_position")) if matches else None,
            "blocks_produced_this_round": nonnegative(matches[0].get("blocks_produced")) if matches else None}


def collect(name, request=post, service_status=service):
    out = {"validator": name, "observed_utc": datetime.now(timezone.utc).isoformat(),
           "relay_service": service_status("relay"), "forger_service": service_status("forger"),
           "chain_verified": False, "synced": None, "height": None, "target_height": None,
           "registration_status": None, "ranking_round": None, "rank": None, "within_cutoff": None,
           "voters": None, "vote_weight_base_units": None, "attestation_round": None,
           "attestation_lag_rounds": None, "release": None, "roster_round": None,
           "seated_now": None, "forging_position": None, "blocks_produced_this_round": None,
           "errors": []}
    try:
        network = request("/network/status")
        if network.get("metadata", {}).get("chain_id") != CHAIN:
            raise ValueError("Wrong chain")
        out["chain_verified"] = True
        sync = network.get("sync_status", {})
        out.update(synced=boolean(sync.get("synced")), height=nonnegative(sync.get("current_index")),
                   target_height=nonnegative(sync.get("target_index")))
    except Exception:
        out["errors"].append("Network API unavailable or chain/sync response invalid")
        return out
    try:
        out.update(parse_validator(request("/validator", {"validator_identifier": {"name": name}}), name))
    except Exception:
        out["errors"].append("Validator API unavailable or response invalid")
    try:
        out.update(parse_roster(request("/round/validators"), name))
    except Exception:
        out["errors"].append("Current-round roster unavailable or response invalid")
    # A local relay behind the network cannot establish current membership.
    if out["synced"] is not True:
        out.update(seated_now=None, forging_position=None, blocks_produced_this_round=None)
        out["errors"].append("Local relay not confirmed synced; membership unknown")
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("name", help="Registered validator name, e.g. anatolianode")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z0-9_-]{1,63}", args.name):
        parser.error("Use the registered lowercase validator name")
    result = collect(args.name)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 2 if result["errors"] else 0


if __name__ == "__main__":
    raise SystemExit(main())

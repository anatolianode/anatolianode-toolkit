#!/usr/bin/env python3
"""Offline tabletop rehearsal. Synthetic schedule only; never calls a node."""
from pathlib import Path
import sys

# Reuse the published estimator, not its live CLI or upgrade orchestration.
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "safe-upgrade"))
from safe_upgrade import estimate_window, Refuse, WaitWindow  # noqa: E402

ADDRESS = "fixture-validator"
EPOCH = 1800000000
THRESHOLD = 300


def fixture(offset=60, position=0, produced=1):
    now = EPOCH + 424 * 9 + offset
    config = {
        "chain_id": 17668, "epoch_unix": EPOCH,
        "milestone": {"blockTime": 8, "finality.roundsBySlot": True},
    }
    roster = {
        "round": 10, "seats": 53, "timestamp": int((now - 3) * 1000),
        "validators": [
            {"address": ADDRESS if i == position else f"fixture-peer-{i}",
             "forging_position": i, "blocks_produced": produced if i == position else 0}
            for i in range(53)
        ],
    }
    status = {
        "metadata": {"chain_id": 17668, "round": 10},
        "sync_status": {"synced": True},
        "current_block_timestamp": int((now - 4) * 1000),
    }
    return config, roster, status, ADDRESS, now


def decision(data):
    try:
        sec = estimate_window(*data)[2]
        return ("REVIEW" if sec >= THRESHOLD else "WAIT", sec)
    except WaitWindow:
        return ("WAIT", None)
    except Refuse:
        return ("STOP", None)


def scenarios():
    yield "S01", fixture(), ("REVIEW", 354)
    yield "S02", fixture(offset=114), ("REVIEW", 300)
    yield "S03", fixture(offset=115), ("WAIT", 299)
    yield "S04", fixture(offset=3, produced=0), ("WAIT", None)
    yield "S05", fixture(produced=0), ("WAIT", None)
    data = fixture()
    data[1]["timestamp"] = int((data[4] - 26) * 1000)
    yield "S06", data, ("WAIT", None)
    data = fixture()
    data[2]["metadata"]["round"] = 11
    yield "S07", data, ("WAIT", None)
    data = fixture()
    data[2]["sync_status"]["synced"] = False
    yield "S08", data, ("STOP", None)
    data = fixture()
    data[0]["chain_id"] = 1
    yield "S09", data, ("STOP", None)
    data = fixture()
    data[1]["validators"].pop()
    yield "S10", data, ("STOP", None)


def main():
    print("SIMULATED TESTNET DATA ONLY — no network or service calls")
    count = 0
    failures = 0
    for name, data, expected in scenarios():
        actual = decision(data)
        passed = actual == expected
        failures += not passed
        count += 1
        print(f"{name}: {actual[0]:6}  "
              f"{str(actual[1]) if actual[1] is not None else 'unknown':>7} s  "
              f"{'PASS' if passed else 'FAIL (expected ' + str(expected) + ')'}")
    print(f"{count - failures}/{count} scenarios passed. REVIEW is not permission to update.")
    return int(failures > 0)


if __name__ == "__main__":
    sys.exit(main())

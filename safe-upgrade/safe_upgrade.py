#!/usr/bin/env python3
"""AnatoliaNode Safe Upgrade Assistant 1.0 — IceRoot public testnet only."""
import argparse
import fcntl
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request

VERSION = "1.0.0"
TARGET = "v0.2.4-testnet.1"
SOURCES = {"v0.2.2-testnet.1", "v0.2.3-testnet.1"}
BASE = "http://127.0.0.1:17669/api/"
BODY = {"network_identifier": {"blockchain": "iceroot", "network": "testnet"}}
UNITS = ("heartwood-testnet-relay.service", "heartwood-testnet-forger.service")
NETWORK = ["--network", "testnet", "--token", "heartwood"]
ACK = "ONE_FORGER_ADDRESS_MATCHES_BACKUP_READY"
MAX_AGE = 25
MARGIN = 10


class Refuse(Exception):
    """Unsafe or unsupported; never retry automatically."""


class WaitWindow(Exception):
    """Expected timing issue; re-sample without modifying anything."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def api(path):
    request = urllib.request.Request(BASE + path, json.dumps(BODY).encode(),
                                     {"Content-Type": "application/json"}, method="POST")
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        with opener.open(request, timeout=5) as response:
            raw = response.read(2_000_001)
        if len(raw) > 2_000_000:
            raise ValueError("oversize")
        data = json.loads(raw)
        if not isinstance(data, dict) or "error" in data:
            raise ValueError("unexpected response")
        return data
    except (OSError, ValueError) as exc:
        raise Refuse("Local API unavailable or invalid; no changes.") from exc


def integer(value, name, minimum=0):
    if type(value) is not int or value < minimum:
        raise Refuse("Invalid integer: " + name)
    return value


def check_timestamp(value, now):
    stamp = integer(value, "timestamp") / 1000
    if not 0 <= now - stamp <= MAX_AGE:
        raise WaitWindow("Stale or future timestamp; wait for fresh data.")


def estimate_window(config, roster, status, address, now):
    """Pure calculation; an estimate, not a guarantee of safe downtime."""
    try:
        if config["chain_id"] != 17668 or status["metadata"]["chain_id"] != 17668:
            raise Refuse("Wrong chain.")
        if status["sync_status"]["synced"] is not True:
            raise Refuse("Relay is not confirmed synced.")
        m = config["milestone"]
        if m["finality.roundsBySlot"] is not True:
            raise Refuse("Unsupported round scheduling mode.")
        epoch = integer(config["epoch_unix"], "epoch", 1)
        slot = integer(m["blockTime"], "blockTime", 1)
        seats = integer(roster["seats"], "seats", 1)
        # Deliberately limit the tested scheduling profile.
        if seats != 53 or slot != 8:
            raise Refuse("Unsupported seat count or slot duration.")
        if not math.isfinite(now) or now < epoch:
            raise Refuse("Invalid clock.")
        round_id = int((now - epoch) // (slot * seats)) + 1
        if (integer(roster["round"], "roster round", 1) != round_id or
                integer(status["metadata"]["round"], "status round", 1) != round_id):
            raise WaitWindow("Round transition or inconsistent samples.")
        check_timestamp(roster["timestamp"], now)
        check_timestamp(status["current_block_timestamp"], now)
        rows = roster["validators"]
        if not isinstance(rows, list) or len(rows) != seats:
            raise Refuse("Incomplete roster.")
        positions, addresses, matches = set(), set(), []
        for row in rows:
            pos = integer(row["forging_position"], "position")
            who = row["address"]
            produced = integer(row["blocks_produced"], "blocks produced")
            if not isinstance(who, str) or not who or who in addresses or pos in positions:
                raise Refuse("Duplicate or invalid roster entry.")
            if produced > 1:
                raise Refuse("Unexpected per-round production counter.")
            addresses.add(who)
            positions.add(pos)
            if who == address:
                matches.append((pos, produced))
        if positions != set(range(seats)) or len(matches) != 1:
            raise Refuse("Roster positions or validator membership not established.")
        pos, produced = matches[0]
        round_start = epoch + (round_id - 1) * seats * slot
        own_start = round_start + pos * slot
        own_end = own_start + slot
        if now < own_start:
            if produced != 0:
                raise Refuse("Unexpected production before assigned slot.")
            end = own_start
        elif now >= own_end and produced == 1:
            end = round_start + seats * slot
        else:
            raise WaitWindow("Own slot in progress or completion unconfirmed.")
        seconds = math.floor(end - now) - MARGIN
        return round_id, pos, max(0, seconds)
    except (KeyError, TypeError, AttributeError, OverflowError) as exc:
        raise Refuse("Unknown API schema; refusing to act.") from exc


def run(args, timeout=15):
    # Read-only command output may include local configuration; never print it.
    try:
        p = subprocess.run(args, capture_output=True, text=True, timeout=timeout, check=False)
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise Refuse("Preflight command unavailable or timed out.") from exc
    if p.returncode != 0:
        raise Refuse("Preflight command failed: " + Path(args[0]).name)
    return p.stdout


def prop(unit, key):
    return run(["systemctl", "--user", "show", unit, "-p", key, "--value", "--no-pager"]).strip()


def sample(address):
    if run(["timedatectl", "show", "-p", "NTPSynchronized", "--value"]).strip() != "yes":
        raise Refuse("Clock is not NTP synchronized.")
    c = api("network/configuration")
    r = api("round/validators")
    s = api("network/status")
    return estimate_window(c, r, s, address, time.time())


def release(binary):
    output = run([str(binary), "version", "--verbose"])
    matches = re.findall(r"(?m)^release:\s*(\S+)\s*$", output)
    if len(matches) != 1:
        raise Refuse("Installed release could not be established.")
    return matches[0]


def doctor(binary, address, after=False):
    checks = ["forger.signing-record", "version.installed", "version.floor"]
    args = [str(binary), "doctor", *NETWORK, "--validator", address]
    for check in checks:
        args += ["--check", check]
    report = run(args, timeout=40)
    for check in checks:
        expected = 2 if check == "version.installed" else 1
        if len(re.findall(r"(?m)^\s*PASS\s+" + re.escape(check) + r"\s+", report)) != expected:
            raise Refuse("Doctor did not confirm " + check + ".")
    if not re.search(r"Summary:\s*0 fail,\s*0 warn,\s*4 pass,\s*0 unknown,\s*0 skipped", report):
        raise Refuse("Doctor summary is not clean.")
    if after and release(binary) != TARGET:
        raise Refuse("Installed release differs from the requested target.")


def services(binary):
    # Only the default single-instance user-systemd relay/forger topology.
    listing = run(["systemctl", "--user", "list-unit-files", "--type=service",
                   "--no-pager", "--no-legend"])
    names = {line.split()[0] for line in listing.splitlines() if line.split()
             and line.split()[0].startswith("heartwood-")}
    if names != set(UNITS):
        raise Refuse("Unsupported Heartwood service topology.")
    status = run([str(binary), "status", *NETWORK])
    roles = set(re.findall(r"(?m)^\s*\d+\s+(heartwood-\S+)\s+", status))
    if roles != {u.removesuffix(".service") for u in UNITS}:
        raise Refuse("Heartwood status does not show exactly relay and forger.")
    for unit in UNITS:
        if prop(unit, "ActiveState") != "active" or prop(unit, "SubState") != "running":
            raise Refuse("Both services must already be running.")
        pid_text = prop(unit, "MainPID")
        if not pid_text.isdigit() or int(pid_text) <= 1:
            raise Refuse("Cannot establish service process identity.")
        if prop(unit, "NeedDaemonReload") != "no":
            raise Refuse("Systemd unit differs from loaded definition.")
        try:
            proc = Path("/proc") / pid_text
            if not os.path.samefile(proc / "exe", binary):
                raise Refuse("Running service uses a different binary.")
            argv = (proc / "cmdline").read_bytes().split(b"\0")
            if any(x.split(b"=", 1)[0] in (b"--never-signed", b"--first-start-without-record") for x in argv):
                raise Refuse("Bootstrap signing flag still present.")
        except OSError as exc:
            raise Refuse("Cannot inspect running process.") from exc
        if any(flag in prop(unit, "ExecStart") for flag in ("--never-signed", "--first-start-without-record")):
            raise Refuse("Bootstrap signing flag still present in service.")
    if prop(UNITS[1], "ActiveState") != "active":
        raise Refuse("Forger no longer active.")


def source_release(binary):
    current = release(binary)
    if current not in SOURCES:
        raise Refuse("Unsupported source release or target already installed.")
    check = run([str(binary), "update", "--check", *NETWORK], timeout=40)
    expected = "update available: " + current + " -> " + TARGET
    if expected not in check.splitlines():
        raise Refuse("Release channel does not advertise the pinned transition.")
    help_output = run([str(binary), "update", "--help"])
    if any(flag not in help_output for flag in ("--to", "--restart", "--sync-timeout", "--yes")):
        raise Refuse("Installed CLI lacks required flags.")
    return current


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for piece in iter(lambda: f.read(1024 * 1024), b""):
            h.update(piece)
    return h.hexdigest()


def backup(binary, root):
    path = Path(tempfile.mkdtemp(prefix="anatolianode-upgrade-", dir=root))
    os.chmod(path, 0o700)
    original_digest = digest(binary)
    dest = path / "heartwood"
    shutil.copyfile(binary, dest)
    dest.chmod(0o700)
    if digest(dest) != original_digest or digest(binary) != original_digest:
        raise Refuse("Binary backup verification failed.")
    manifest = {"heartwood": original_digest}
    for unit in UNITS:
        content = run(["systemctl", "--user", "--no-pager", "cat", unit]).encode()
        if not content.strip():
            raise Refuse("Empty service backup.")
        dest = path / (unit + ".txt")
        dest.write_bytes(content)
        dest.chmod(0o600)
        manifest[dest.name] = hashlib.sha256(content).hexdigest()
        if digest(dest) != manifest[dest.name]:
            raise Refuse("Service backup verification failed.")
    (path / "SHA256.json").write_text(json.dumps(manifest, indent=2) + "\n")
    (path / "SHA256.json").chmod(0o600)
    return path, manifest


def verify_backup(path, manifest, binary):
    for name, sha in manifest.items():
        if digest(path / name) != sha:
            raise Refuse("Backup no longer matches its manifest.")
    if digest(binary) != manifest["heartwood"]:
        raise Refuse("Installed binary changed since backup.")
    for unit in UNITS:
        data = run(["systemctl", "--user", "--no-pager", "cat", unit]).encode()
        if hashlib.sha256(data).hexdigest() != manifest[unit + ".txt"]:
            raise Refuse("Service definition changed since backup.")


def wait_ready(address, minimum, deadline, *, probe=sample, clock=time.monotonic, sleep=time.sleep):
    while True:
        if clock() >= deadline:
            raise Refuse("Wait deadline elapsed; no upgrade started.")
        try:
            rnd, pos, remaining = probe(address)
            print(f"Round {rnd}, position {pos}: estimated maintenance budget {remaining}s", flush=True)
            if remaining >= minimum and clock() < deadline:
                return
        except WaitWindow as exc:
            print(str(exc), flush=True)
        sleep(min(10, max(0, deadline - clock())))


def apply_once(binary, address, minimum, wait_seconds, *, root=Path.home()):
    if os.geteuid() == 0:
        raise Refuse("Run as the unprivileged Heartwood service user, not root.")
    os.umask(0o077)
    lock_path = root / ".anatolianode-safe-upgrade.lock"
    fd = os.open(lock_path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "w") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as exc:
            raise Refuse("Another assistant instance is running.") from exc
        current = source_release(binary)
        services(binary)
        doctor(binary, address)
        path, manifest = backup(binary, root)
        print("Verified private binary and service-definition backup:", path, flush=True)
        deadline = time.monotonic() + wait_seconds
        while True:
            wait_ready(address, minimum, deadline)
            services(binary)
            if source_release(binary) != current:
                raise Refuse("Source release changed.")
            doctor(binary, address)
            verify_backup(path, manifest, binary)
            # Schedule is sampled LAST, after every potentially slow preflight.
            try:
                rnd, pos, remaining = sample(address)
            except WaitWindow:
                continue
            if remaining >= minimum and time.monotonic() < deadline:
                break
        command = [str(binary), "update", "--yes", "--restart", "--to", TARGET,
                   "--sync-timeout", "30m", *NETWORK]
        print(f"Launching signed Heartwood updater ONCE ({remaining}s estimated). "
              "Stay connected; no automatic retry or rollback.", flush=True)
        result = subprocess.run(command, check=False)
        if result.returncode:
            raise Refuse("Updater returned nonzero; inspect its output and official recovery guide. Do not retry blindly.")
        # Read-only postcheck; must not restart or restore anything.
        if release(binary) != TARGET:
            raise Refuse("Updater returned success but release verification failed.")
        try:
            services(binary)
            doctor(binary, address, after=True)
        except Refuse as exc:
            raise Refuse("Update returned success; immediate postcheck inconclusive. "
                         "Wait for attestation and re-run Doctor manually; do not restart blindly.") from exc
        print("Postchecks passed. Confirm a new produced block and unchanged missed-slot count independently.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", action="version", version=VERSION)
    parser.add_argument("--address", required=True, help="Public address of the local forger (tice1...)")
    parser.add_argument("--minimum-seconds", type=int, default=300)
    parser.add_argument("--wait-seconds", type=int, default=1800)
    parser.add_argument("--apply", action="store_true", help="Actually run the pinned updater (default read-only)")
    parser.add_argument("--confirm", help="Required for --apply: " + ACK)
    args = parser.parse_args(argv)
    if not re.fullmatch(r"tice1[023456789acdefghjklmnpqrstuvwxyz]{20,100}", args.address):
        parser.error("Expected a public testnet address, not a key.")
    if not 180 <= args.minimum_seconds <= 414 or not 10 <= args.wait_seconds <= 3600:
        parser.error("Minimum 180–414 seconds; wait 10–3600 seconds.")
    try:
        if not args.apply:
            try:
                rnd, pos, remaining = sample(args.address)
                print(f"READ-ONLY: round {rnd}, position {pos}; estimated budget {remaining}s.")
                print("Window meets threshold." if remaining >= args.minimum_seconds else "Below threshold; wait.")
                return 0 if remaining >= args.minimum_seconds else 2
            except WaitWindow as exc:
                print("READ-ONLY: " + str(exc))
                return 2
        if args.confirm != ACK:
            raise Refuse("Explicit confirmation required. Read README and verify topology, address and private backup.")
        binary = shutil.which("heartwood")
        if not binary:
            raise Refuse("Heartwood is not in PATH.")
        apply_once(Path(binary).resolve(), args.address, args.minimum_seconds, args.wait_seconds)
        return 0
    except (Refuse, OSError, KeyboardInterrupt) as exc:
        # Do not print injected command data, paths within keys, or API payloads.
        print(str(exc) if isinstance(exc, Refuse) else "Interrupted or OS error; inspect services before retrying.",
              file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

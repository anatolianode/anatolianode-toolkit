"""Offline synthetic fixtures and mocked subprocess orchestration. No node required."""
import contextlib
import copy
import io
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch, Mock
import safe_upgrade as u

ADDRESS = "tice1" + "q" * 60
EPOCH = 1800000000


def fixtures(offset=60, position=0, produced=1):
    now = EPOCH + 424 * 9 + offset
    c = {"chain_id": 17668, "epoch_unix": EPOCH,
         "milestone": {"blockTime": 8, "finality.roundsBySlot": True}}
    r = {"round": 10, "seats": 53, "timestamp": int((now - 3) * 1000),
         "validators": [{"address": ADDRESS if i == position else f"fixture-{i}",
                         "forging_position": i, "blocks_produced": produced if i == position else 0}
                        for i in range(53)]}
    s = {"metadata": {"chain_id": 17668, "round": 10},
         "sync_status": {"synced": True}, "current_block_timestamp": int((now - 4) * 1000)}
    return c, r, s, ADDRESS, now


class WindowTests(unittest.TestCase):
    def test_after_produced(self):
        self.assertEqual(u.estimate_window(*fixtures()), (10, 0, 354))

    def test_before_slot(self):
        self.assertEqual(u.estimate_window(*fixtures(offset=10, position=45, produced=0)),
                         (10, 45, 340))

    def test_during_slot(self):
        with self.assertRaises(u.WaitWindow):
            u.estimate_window(*fixtures(offset=3, produced=0))

    def test_missed_slot(self):
        with self.assertRaises(u.WaitWindow):
            u.estimate_window(*fixtures(produced=0))

    def test_round_end(self):
        self.assertEqual(u.estimate_window(*fixtures(offset=420))[2], 0)

    def test_stale_timestamp(self):
        c, r, s, a, now = fixtures()
        r["timestamp"] = int((now - 26) * 1000)
        with self.assertRaises(u.WaitWindow):
            u.estimate_window(c, r, s, a, now)

    def test_future_timestamp(self):
        c, r, s, a, now = fixtures()
        s["current_block_timestamp"] = int((now + 1) * 1000)
        with self.assertRaises(u.WaitWindow):
            u.estimate_window(c, r, s, a, now)

    def test_round_transition(self):
        c, r, s, a, now = fixtures()
        s["metadata"]["round"] = 11
        with self.assertRaises(u.WaitWindow):
            u.estimate_window(c, r, s, a, now)

    def test_wrong_chain(self):
        c, r, s, a, now = fixtures()
        s["metadata"]["chain_id"] = 1
        with self.assertRaises(u.Refuse):
            u.estimate_window(c, r, s, a, now)

    def test_unsynced(self):
        c, r, s, a, now = fixtures()
        s["sync_status"]["synced"] = False
        with self.assertRaises(u.Refuse):
            u.estimate_window(c, r, s, a, now)

    def test_no_membership(self):
        c, r, s, a, now = fixtures()
        with self.assertRaises(u.Refuse):
            u.estimate_window(c, r, s, "unknown", now)

    def test_duplicate_position(self):
        c, r, s, a, now = fixtures()
        r["validators"][1]["forging_position"] = 0
        with self.assertRaises(u.Refuse):
            u.estimate_window(c, r, s, a, now)

    def test_incomplete_roster(self):
        c, r, s, a, now = fixtures()
        r["validators"].pop()
        with self.assertRaises(u.Refuse):
            u.estimate_window(c, r, s, a, now)

    def test_unsupported_schedule(self):
        c, r, s, a, now = fixtures()
        c["milestone"]["blockTime"] = 6
        with self.assertRaises(u.Refuse):
            u.estimate_window(c, r, s, a, now)

    def test_bad_type(self):
        c, r, s, a, now = fixtures()
        r["validators"][0]["blocks_produced"] = True
        with self.assertRaises(u.Refuse):
            u.estimate_window(c, r, s, a, now)

    def test_unknown_schema(self):
        c, r, s, a, now = fixtures()
        del c["milestone"]
        with self.assertRaises(u.Refuse):
            u.estimate_window(c, r, s, a, now)

    def test_early_production_counter(self):
        with self.assertRaises(u.Refuse):
            u.estimate_window(*fixtures(offset=10, position=45, produced=1))


class OrchestrationTests(unittest.TestCase):
    def test_dry_run_never_applies(self):
        with patch.object(u, "sample", return_value=(10, 0, 350)), \
                patch.object(u, "apply_once") as apply, contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(u.main(["--address", ADDRESS]), 0)
            apply.assert_not_called()

    def test_apply_needs_confirmation(self):
        with patch.object(u, "apply_once") as apply, contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(u.main(["--address", ADDRESS, "--apply"]), 1)
            apply.assert_not_called()

    def test_wait_retries_timing_only(self):
        probe = Mock(side_effect=[u.WaitWindow("transition"), (10, 0, 100), (11, 0, 310)])
        with contextlib.redirect_stdout(io.StringIO()):
            u.wait_ready(ADDRESS, 300, 100, probe=probe, clock=lambda: 0, sleep=lambda s: None)
        self.assertEqual(probe.call_count, 3)

    def test_fatal_is_not_retried(self):
        probe = Mock(side_effect=u.Refuse("bad chain"))
        with self.assertRaises(u.Refuse):
            u.wait_ready(ADDRESS, 300, 100, probe=probe, clock=lambda: 0)
        probe.assert_called_once()

    def test_deadline_expires(self):
        probe = Mock()
        with self.assertRaises(u.Refuse):
            u.wait_ready(ADDRESS, 300, 0, probe=probe, clock=lambda: 0)
        probe.assert_not_called()

    def test_backup_detects_changes(self):
        old_umask = os.umask(0o077)
        try:
            with tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                binary = root / "fake-heartwood"
                binary.write_bytes(b"synthetic executable")
                with patch.object(u, "run", return_value="[Service]\nExecStart=/mock/heartwood"):
                    path, manifest = u.backup(binary, root)
                    self.assertEqual(path.stat().st_mode & 0o777, 0o700)
                    self.assertEqual((path / "SHA256.json").stat().st_mode & 0o777, 0o600)
                    u.verify_backup(path, manifest, binary)
                    binary.write_bytes(b"changed")
                    with self.assertRaises(u.Refuse):
                        u.verify_backup(path, manifest, binary)
        finally:
            os.umask(old_umask)

    def test_release_pin(self):
        with patch.object(u, "release", return_value="v0.2.3-testnet.1"), \
                patch.object(u, "run", side_effect=[
                    "update available: v0.2.3-testnet.1 -> v0.2.5-testnet.1"]):
            with self.assertRaises(u.Refuse):
                u.source_release(Path("/fake"))

    def test_already_updated(self):
        with patch.object(u, "release", return_value=u.TARGET), patch.object(u, "run") as run:
            with self.assertRaises(u.Refuse):
                u.source_release(Path("/fake"))
            run.assert_not_called()

    def test_single_invocation_even_on_failure(self):
        old_umask = os.umask(0o077)
        try:
            with tempfile.TemporaryDirectory() as tmp, \
                    patch.object(u.os, "geteuid", return_value=1000), \
                    patch.object(u, "source_release", return_value="v0.2.2-testnet.1"), \
                    patch.object(u, "services"), patch.object(u, "doctor"), \
                    patch.object(u, "backup", return_value=(Path(tmp), {})), \
                    patch.object(u, "verify_backup"), patch.object(u, "wait_ready"), \
                    patch.object(u, "sample", return_value=(10, 0, 310)), \
                    patch.object(u.subprocess, "run", return_value=Mock(returncode=1)) as run, \
                    contextlib.redirect_stdout(io.StringIO()):
                with self.assertRaises(u.Refuse):
                    u.apply_once(Path("/fake"), ADDRESS, 300, 10, root=Path(tmp))
                run.assert_called_once()
                command = run.call_args.args[0]
                self.assertIn(u.TARGET, command)
                self.assertIn("--restart", command)
        finally:
            os.umask(old_umask)

    def test_final_recheck_short_window_never_launches(self):
        old_umask = os.umask(0o077)
        try:
            with tempfile.TemporaryDirectory() as tmp, \
                    patch.object(u.os, "geteuid", return_value=1000), \
                    patch.object(u, "source_release", return_value="v0.2.3-testnet.1"), \
                    patch.object(u, "services"), patch.object(u, "doctor"), \
                    patch.object(u, "backup", return_value=(Path(tmp), {})), \
                    patch.object(u, "verify_backup"), \
                    patch.object(u, "wait_ready", side_effect=[None, u.Refuse("deadline")]), \
                    patch.object(u, "sample", return_value=(10, 0, 100)), \
                    patch.object(u.subprocess, "run") as run, contextlib.redirect_stdout(io.StringIO()):
                with self.assertRaises(u.Refuse):
                    u.apply_once(Path("/fake"), ADDRESS, 300, 10, root=Path(tmp))
                run.assert_not_called()
        finally:
            os.umask(old_umask)


if __name__ == "__main__":
    unittest.main()

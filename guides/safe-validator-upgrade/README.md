# Validator Safe Upgrade Guide — operator runbook

[🇹🇷 Türkçe](README.tr.md) · [Safe Upgrade Assistant](../../safe-upgrade/README.md)

An independent AnatoliaNode tutorial for IceRoot **public testnet**, based on the 2 January 2027 v0.2.2 → v0.2.4 maintenance experience. This is a human-operated runbook, not a new updater. Start with the offline rehearsal; it uses no validator, wallet, API, or running service.

**Scope:** one registered validator, one running forger and one running relay, default Heartwood user-systemd instance, Linux, no indexer. Custom tokens, split hosts, standby signers, migrations and mainnet require their own official procedure. A maintenance window reduces timing risk; it does not guarantee zero downtime or zero missed slots.

## 1. Plan and record a baseline

Read the [v0.2.4 release-specific instructions][upgrade], including the earlier-release section, and the [v0.2.3 prerequisites][previous]. Check the actual target, release approval, configuration changes and network deadline. The January 2027 announcement requested v0.2.4 by 4 January at 11:00 UTC for benchmark preparation; this is historical release-specific information, not a standing deadline.

Run the following diagnostics only on your own host as its normal operator account:

```bash
heartwood version --verbose
heartwood status --network testnet
heartwood update --check --network testnet
timedatectl show -p NTPSynchronized --value
df -h "$HOME"
```

Use your public validator address in place of the prompt below. Do not supply a seed phrase or private key.

```bash
read -r -p "Public testnet validator address: " ADDRESS
heartwood doctor --network testnet --validator "$ADDRESS" \
  --check forger.signing-record --check version.floor --check version.installed
```

Confirm both intended roles are running, installed and process versions agree, and the clock, chain and relay tip are synchronized. Compare with an independent trustworthy network view. Write down the current round, finalized height if available, produced blocks and missed slots from a consistent source. Separate network height, validator rank and actual current-round membership: ranking in the top 53 is not a slot schedule.

## 2. Preserve identity and recovery material

- Confirm that exactly one forger uses this validator identity anywhere, and the public address matches its actual configuration. Disable any conflicting scheduled upgrade; do not start a standby signer.
- Verify encrypted offline recovery material and configuration backups under your control, independently of this guide. Follow [validator hardening][hardening]. Keep wallet/account recovery material separate; never upload keys, configurations, passphrases or signing records to GitHub.
- Make and verify a private backup of the current executable and service definitions; retain the pre-upgrade config and version information. This alone is **not** a complete recovery backup. If a release requires a consistent database backup, use its supported procedure, not a casual copy of a running store.
- Preserve the live signing record and existing keys and anchors. Never delete, replace with an older record, or restore an old entire state directory to resume signing. Do not use `--never-signed` for a validator that has previously signed. If a signing record is missing or suspect, stop and follow official restart/recovery guidance.

## 3. Choose a maintenance window

In the scheduling profile exercised by the existing assistant, 53 seats × 8 seconds = 424 seconds per round. Positions are zero-based; the next round may change the assignment. Read the **actual** network configuration rather than assuming these values will always apply.

From the toolkit root, use the existing estimator **without** apply mode:

```bash
python3 safe-upgrade/safe_upgrade.py --address "$ADDRESS"
```

The tool checks local round/roster/timestamp consistency and estimates remaining time until the assigned slot, or until the next round if the current assigned slot has ended and production is confirmed. It subtracts a 10-second margin. For the tested profile, our example threshold is 300 seconds **after the margin**, not an official required interval.

| Decision | Meaning | Operator action |
|---|---|---|
| REVIEW | Estimate ≥ 300 s | Recheck all prerequisites and current timing; authorise manually only if the release procedure and expected duration fit. |
| WAIT | Short estimate, round transition, stale data, or unconfirmed slot completion | Make no changes; obtain fresh data. |
| STOP | Unsupported configuration, wrong chain, unsynced node, incomplete roster or unresolved signing/backup issue | Diagnose first; never override a safety condition. |

Do not use the rank as the next slot, guess a slot after a round change, or re-run an update in a loop. Budget for download, verification, startup and catch-up; the updater's sync timeout is not a downtime bound. A long upgrade can still overlap the next duty. If a suitable window never appears, follow the release deadline and official operator guidance rather than blindly lowering the threshold.

## 4. Apply the official procedure once (live operator step)

This section is **not part of the offline test**. It describes the supervised historical release path; re-read the [official instructions][upgrade] before using it. Confirm the advertised and intended tag is `v0.2.4-testnet.1`, check required flags with `heartwood update --help`, and refresh the timing estimate immediately before committing. Do not proceed if another signer exists or a stopped forger must remain stopped. The release-specific restart option can start a stopped forger.

For this supported single-instance topology, use the signed vendor updater according to the official release page (review the target and restart list before confirming). It should stop the forger before the relay, bring the relay back and synchronize it, then start the forger. The 30-minute sync timeout offered in the release procedure can exceed the estimated window. Do not start the second role manually while the updater runs, interrupt it just because the window expires, or retry it automatically after a failure.

If the updater cannot synchronize a relay or leaves a role stopped, investigate the stated reason; follow the release's recovery instructions, verify chain/tip/finality and single-signer safety before any restart. Never use an old signing record as a rollback method. Rollback is release- and schema-dependent: do not blindly copy the old executable or data back.

## 5. Verify service health and subsequent production

Repeat the baseline version/status/Doctor commands. Allow diagnostics time to recognize the new processes. Require the intended release on both roles and passing version-floor, installed-version and signing-record checks. Check relay sync, current tip, attestation and finality; check again after at least the next assigned slot. Compare block and missed-slot counters at consistent indexer heights; an install message alone is insufficient. If data is stale, mark the result unknown rather than healthy.

### Observed AnatoliaNode case — 2 January 2027

These are operator-recorded terminal snapshots, not a new live experiment or a network-wide benchmark. The host-specific timing guard rejected earlier short windows and found a 308-second estimate, then rechecked 307 seconds before the signed update. Both roles were restarted in dependency order. The post-update targeted Doctor report showed 4 passes, 0 warnings and 0 failures (including each role's installed version).

| Observation (phone clock; timezone not verified) | Produced blocks | Missed slots | Reported success |
|---|---:|---:|---:|
| 07:39 — before update | 26 | 0 | 100% |
| 07:56 — post-update diagnosis | 29 | 0 | 100% |
| 08:07 — subsequent observation | 30 | 0 | 100% |

The additional block observed after the post-update diagnosis is useful production evidence; the counter samples alone cannot prove that every intermediate network event was observed. No missed slots were reported in these samples. This does not establish a guarantee for another machine or future release. The earlier host-specific timing estimate is not the same implementation as the published generalized assistant.

## 6. Offline rehearsal (safe on a non-validator computer)

From the toolkit root, using Python 3.9+ on Linux:

```bash
python3 guides/safe-validator-upgrade/rehearse.py
(cd safe-upgrade && python3 -m unittest -v)
```

The first command runs only the pure estimator against fabricated responses. It does not invoke the updater or send requests. REVIEW means the timing threshold was reached, not a green light to update. The existing assistant tests exercise other checks and mock the updater. Publication validation: 10/10 rehearsal cases and 27/27 existing unit tests passed offline.

| ID | Synthetic situation | Expected |
|---|---|---|
| S01 | Assigned block confirmed; adjusted time 354 s | REVIEW |
| S02 | Adjusted time exactly 300 s | REVIEW |
| S03 | Adjusted time 299 s | WAIT |
| S04 | Own slot is in progress | WAIT |
| S05 | Own slot passed; production unconfirmed | WAIT |
| S06 | Roster timestamp is stale | WAIT |
| S07 | Round samples disagree | WAIT |
| S08 | Relay not synchronized | STOP |
| S09 | Wrong chain | STOP |
| S10 | Incomplete roster | STOP |

For the remaining human checkpoints, practice these three tabletop decisions: another signer might be online → STOP; no verified recovery material → STOP; updater fails midway → do not retry automatically, inspect official recovery procedure. These are operator decisions, not conditions proved by the simulator.

## 7. Maintenance worksheet

Copy the [blank worksheet](worksheet.md) for each maintenance event. Keep detailed logs private; publish only redacted values and the verification scope. This contribution complements the existing Safe Upgrade Assistant and does not modify it, install software or touch a production validator.

## References

- [IceRoot v0.2.4 release instructions][upgrade]
- [IceRoot v0.2.3 release instructions][previous]
- [Testnet node operation][node]
- [Validator hardening and recovery][hardening]
- [Doctor checks][doctor]

[upgrade]: https://docs.iceroot.com/network/upgrade-to-0-2-4/
[previous]: https://docs.iceroot.com/network/upgrade-to-0-2-3/
[node]: https://docs.iceroot.com/network/run-a-testnet-node/
[hardening]: https://docs.iceroot.com/validators/hardening/
[doctor]: https://docs.iceroot.com/validators/doctor/

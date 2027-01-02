# AnatoliaNode Safe Upgrade Assistant v1.0.0

An independent, experimental maintenance-window estimator and opt-in upgrade wrapper for IceRoot Public Testnet. [Türkçe kılavuz](README.tr.md)

## Scope and operational limits

This initial version deliberately supports only the default `heartwood` user-systemd instance on Linux, with one already-running relay and one already-running forger on the same host, one validator identity, and no indexer or other Heartwood instance. Python 3.9+; no third-party packages or root privileges. The guarded upgrade is pinned to **v0.2.2-testnet.1 or v0.2.3-testnet.1 → v0.2.4-testnet.1**. Future releases may require different procedures and must not be enabled by simply changing the target string.

**A maintenance budget is an estimate, not a promise of uninterrupted block production.** Local data may disagree with the network, a new round can change order, the download or synchronization can take longer than the estimated window, and stopping a relay may affect peers. The 30-minute sync timeout is NOT a downtime limit. The assistant cannot prove that another signer does not exist, cannot independently validate external backups, and cannot guarantee against missed slots or double signing. It is not official IceRoot software. Do not use it for mainnet, multi-instance, multi-validator, split-host, sentry, indexer, recovery or migration configurations.

## 1. Read-only estimate (recommended)

On your own validator host as its normal service user, download this folder from the repository or clone the repository. Set your **public** testnet validator address; do not enter a private key or recovery phrase.

```sh
cd safe-upgrade
read -r -p "Your public tice1 address: " ADDRESS
python3 safe_upgrade.py --address "$ADDRESS"
```

Outputs the current round, zero-based forging position and estimated number of seconds before the next possible obligation, subtracting 10 seconds as a margin. The estimate comes from the local loopback relay API (chain 17668), synced clock, fresh timestamps and complete round roster. It is available before the assigned slot or after that slot has passed and one produced block is recorded. Missing/stale/ambiguous scheduling data does not become a safe window. The default threshold is 300 seconds. Exit status 0 = threshold met; 2 = wait; 1 = unsupported/error. The read-only mode neither modifies services nor runs the updater; it does not perform upgrade preflight and is not approval to start an upgrade.

## 2. Opt-in guarded update (experimental)

First read the [official v0.2.4 procedure](https://docs.iceroot.com/network/upgrade-to-0-2-4/) and the migration notes relevant to your starting version. Do not use this wrapper where the official procedure differs. Verify **all** these statements personally:

- Exactly one signer exists for the validator on every machine, and the supplied address is the address actually configured in the running forger (inspect your own local configuration securely). The script cannot prove either assertion across hosts or from a public address alone.
- Both roles are healthy, synchronized, use the expected default instance and executable, and the latest private signing record is present and valid. No bootstrap/recovery flags are needed.
- Your configuration, encrypted keys, and recovery material already have a secure, separately managed backup; never share them or restore an older signing record over a current one.
- You are present at the terminal, have compared the relay with a trustworthy network view and understand the restart risk. Do not run additional upgrades manually or via automation in parallel.

Only if all are true, and only after reviewing the source and read-only output:

```sh
python3 safe_upgrade.py --address "$ADDRESS" --apply \
  --confirm ONE_FORGER_ADDRESS_MATCHES_BACKUP_READY \
  --minimum-seconds 300 --wait-seconds 1800
```

The wrapper checks the installed and advertised release, required CLI flags, service topology, process identity, running states, bootstrap/recovery flags and the official Doctor checks. It makes a private verified copy of the executable and effective unit definitions (not a complete disaster-recovery backup). It waits for an estimated window, repeats checks, verifies backup digests, then refreshes scheduling data immediately before invoking the vendor updater once. It relies on Heartwood to verify the signed release and handle stop/start ordering. It does not manually start services, restore records or modify validator configuration. The local lock protects only other copies of this assistant under the same service user. Timing problems are retried within a bounded wait; unexpected preflight conditions abort. A failed or interrupted update is never automatically retried or rolled back.

The private backup directory under the current user's home may contain sensitive unit details. Keep it private. Do not upload it, terminal logs or configuration to GitHub.

## 3. After the update

Check official diagnostics and monitor the next scheduled block; compare missed-slot counters before and after. These commands are read-only:

```sh
heartwood version --verbose
heartwood status --network testnet
heartwood doctor --network testnet --validator "$ADDRESS" \
  --check version.floor --check version.installed --check forger.signing-record
```

A successful install is not itself proof of subsequent block production. Doctor may need a short time to see newly started processes. If the updater fails or prints that a role is left stopped, follow the [official recovery guidance](https://docs.iceroot.com/network/upgrade-to-0-2-4/#if-the-update-prints-left-stopped). Do not blindly rerun, restore a stale signing record, reintroduce bootstrap flags or start a second signer. If a deadline approaches without a qualifying window, use operator judgment and official instructions instead of lowering safety checks.

## 4. Reproducible offline tests

```sh
python3 -m unittest -v
```

27 passing tests on synthetic API fixtures and mocked upgrade execution cover clock/round consistency, complete roster, slot boundaries, unsupported scheduling, wrong chain, sync state, read-only default, explicit confirmation, timeout, backup integrity, pinned release, final timing check and a single invocation on failure. They do not connect to or restart a node.

**Evidence and limitations:** AnatoliaNode used an earlier host-specific maintenance guard to upgrade a running public testnet validator from 0.2.2 to 0.2.4 on 2 January 2027. The local Doctor returned four passes and the monitored block count subsequently increased from 29 to 30, with zero missed slots reported in those samples. This repository is a new, generalized, stricter implementation. It has NOT been exercised against a live node or a live release updater; additional operator review and isolated staging validation are necessary before use of apply mode. A local success does not guarantee other operators' results. Report reproducible, redacted incompatibilities rather than disabling checks.

## References

- [Official v0.2.4 upgrade procedure](https://docs.iceroot.com/network/upgrade-to-0-2-4/)
- [Heartwood CLI](https://docs.iceroot.com/network/node-commands/)
- [Consensus schedule](https://docs.iceroot.com/network/consensus/)
- [Signing-record safety](https://docs.iceroot.com/network/finality/)
- [Doctor checks](https://docs.iceroot.com/validators/doctor/)

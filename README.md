# AnatoliaNode — IceRoot Testnet Toolkit

An independent community project for IceRoot public testnet operators. It is not official IceRoot software.

## What is included

- `validator_status.py`: a read-only local Heartwood API status checker that distinguishes ranking cutoff from real current-round membership and block production.
- [Validator Safe Upgrade Guide (EN/TR)](guides/safe-validator-upgrade/README.md): operator runbook, maintenance worksheet, historical case study and 10 offline rehearsal scenarios.
- [Safe Upgrade Assistant v1.0.0](safe-upgrade/README.md): experimental read-only maintenance-window estimator and opt-in pinned v0.2.4 upgrade wrapper with offline tests and Turkish documentation.
- [Validator Performance Lab v1.0.0](performance-lab/README.md): bilingual, browser-only comparisons of historical reliability at a common finalized block, version coverage and session vote changes.
- [Benchmark Observer v1.0.0 (EN/TR)](benchmark-observer/README.md): passive finalized-block sampling before, during and after benchmarks, with bounded manual public API reads and JSON evidence.
- `tests/`: offline, synthetic response tests; no wallet or network access.
- `docs/index.html`: bilingual static AnatoliaNode website, suitable for GitHub Pages.
- `docs/guide-tr.html`: Turkish operator checklist and documentation.

## Quick start

On the already-running Heartwood relay host, as the same unprivileged service user:

```sh
python3 validator_status.py anatolianode
```

Replace the name with your own registered validator name. Python 3.9+; standard library only. The API is fixed to local loopback port 17669 and public testnet chain 17668. The tool reads service status and API responses; it cannot sign transactions, modify services, restart a node, or access wallet credentials.

A missing or invalid response is reported as unknown (JSON null), not as zero votes, zero production, or a lost seat. The rank and the current roster may be sampled at different times. The reported block count is for the observed round, not lifetime production or reward income. Even a locally synced relay may have a stale network view; compare with a trustworthy explorer before acting. No signing-record verification is attempted by this tool.

```sh
python3 -m unittest discover -s tests -v
```

**Testing status:** offline fixture tests passed; live deployment and live Heartwood API compatibility have not yet been verified. Report version-specific mismatches with redacted output.

Official references:
- https://docs.iceroot.com/validators/start/
- https://docs.iceroot.com/network/validators/
- https://docs.iceroot.com/validators/doctor/
- https://docs.iceroot.com/validators/hardening/

## GitHub Pages

After uploading the repository, select Settings → Pages → Deploy from a branch, select `main` and `/docs`, then save. Do not add secret keys, credentials, passphrase files, SSH keys or local machine configurations to the repository. The site links to the official validator profile and offers opt-in, read-only snapshots through the public IceRoot API. The Performance Lab performs no background monitoring or local validator access.

The project identity is AnatoliaNode. Current testnet work is independent and experimental. Testnet tokens have no monetary value. No validator seat, reward, future listing or return is promised.

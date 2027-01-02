# AnatoliaNode Benchmark Observer v1.0.0

Independent, bilingual (English / Türkçe) passive research tool for the IceRoot public testnet. Compare short finalized-chain samples before, during and after a benchmark without generating load. This is not an official benchmark, validator score or capacity measurement.

[ Türkçe kılavuz ](README.tr.md)

## Use

From the repository root, serve the static files:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open http://127.0.0.1:8000/benchmark-observer.html, or use the same HTML page on an existing GitHub Pages deployment (main /docs). Select EN or TR. The synthetic demo works without public API requests.

1. Before the event, choose **Before**, select 6 or 12 consecutive block intervals, and capture. Export JSON and keep it locally.
2. During the event, reopen the previous JSON if necessary, select **During**, keep the same window, and make a new manual capture.
3. Repeat **After** and export the complete comparison. Use non-overlapping samples in chronological order; adjacent samples can share the boundary block.
4. Check each displayed UTC block interval against the announced event times. Finality lag means a capture made during the event may still cover pre-event blocks. The phase label is operator-assigned, not proof of benchmark timing.

## Method and safeguards

- Only the fixed public HTTPS testnet relay, chain ID 17668 and pinned genesis. Two network status reads and 7 or 13 block reads per manual capture (9 or 15 total), sequential with at least 800 ms between calls; no polling or retries. No indexer heavy-read queries.
- The status must report sync; each sampled block must report finalized, match the requested height, and form a parent-linked ascending chain on the documented eight-second schedule. The second status must not regress. Unexpected shapes, oversized responses, redirects or HTTP failures stop the capture, leaving the previous session intact.
- The first block is a boundary. For the remaining 6 or 12 blocks: observed TPS = sum of explicit user transaction counts / elapsed chain seconds; reward-only synthetic block records are excluded. Inferred missed slots = elapsed chain seconds / 8 minus observed intervals. Slot success = observed intervals / inferred scheduled slots. Report mean block interval, payload sizes and peak sampled block size. Finality gap and finalized age are measured at the initial sampled tip. Tip age is measured against the browser clock.
- The samples are deliberately small and historical; they do not measure maximum sustainable throughput, confirm causes of slot gaps or independently verify consensus finality. Payload size is not transaction latency. The public relay response is trusted as an observation, not a cryptographic proof.
- JSON contains normalized public block hashes, timestamps and metric inputs, not wallet material. Import validates structure and recalculates metrics; imported provenance is explicitly unverified. Demo and live evidence cannot be mixed. Save before clearing or closing.
- No signing, wallet connection, transfers, local node requests, private keys, SSH, service restarts, configuration changes or software installation on the validator. Public reads still consume a small amount of shared API capacity; capture sparingly and respect service policies.

## Reproducible tests

```sh
node --test tests/benchmark-observer.test.mjs
```

34 offline cases passed on 2027-01-02. The status and block normalizers also accepted previously saved public testnet API fixtures from the Performance Lab session. No new live capture was verified: the public endpoint timed out from this environment.

Optional browser smoke test (mocked API, zero external requests):

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/benchmark-observer-browser.py
```

The script checks the synthetic demo, language switching, mobile width, JSON roundtrip and bounded mocked public capture. It was prepared but could not execute here because the Chromium executable was unavailable. The static app itself requires no third-party dependencies.

## Official references

- https://docs.iceroot.com/developers/explorer-api/
- https://docs.iceroot.com/network/consensus/
- https://api-testnet.iceroot.com/api/api.json

Independent community research; testnet tokens have no monetary value and no incentive allocation is promised.

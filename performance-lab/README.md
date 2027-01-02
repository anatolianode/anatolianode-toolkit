# AnatoliaNode Validator Performance Lab v1.0.0

A new opt-in module for the existing Network Observatory. It complements the daily archive with a side-by-side validator reliability comparison anchored to a common finalized block. The previous Observatory remains intact.

## Use

Open `docs/performance-lab.html` through the toolkit GitHub Pages site (or serve the repository's `docs` directory using a static local development server). Choose **Capture live network** to read the public relay, search or filter registered validators, select at most three, and choose **Compare selected**. Select a 30/90/365-day window. Capture again to compare vote weight and voter count in the same page session. Export the observation, previous observation and comparison as JSON. The demo is explicitly synthetic and never makes API requests. Switch to Turkish with TR.

## Method and safety

- Public testnet only: chain ID 17668 and pinned genesis hash; fixed HTTPS origin. No wallets, credentials, private keys, local node URLs, transaction routes, background polling, service management or VPS changes.
- Sequential, paged listing (at most 10 pages, 100 rows per page); same-round status and roster validation; ranking cutoff and actual roster membership are independent. The current round's produced count does not classify unobserved slots as missed.
- Software coverage is limited to current active roster attestations at most two rounds old; this is a presentation heuristic, not an official compatibility or health rule. Stale, absent or invalid versions are unknown.
- Finality gap is observed height minus finalized height, not an incident diagnosis. Vote changes use exact integer base units, matched by public address, with no interpolation between captures. Comparisons are session-local; no persistent browser storage.
- Reliability: read synchronized relay and indexer status, choose the lower finalized height, query the relay block for its hash and timestamp, then request each selected validator's documented reliability windows by address and historical block identifier. Reject mismatched block stamps, invalid counts and inconsistent reported rates. The API provides the window counts and time seated; it may report insufficient history. Observed percentages are labeled separately from the indexer's official rate; unknowns are not zero.
- The indexer classifies reliability as a heavy read. At most three sequential reliability requests per manual comparison; stop on first failure, no retry loop. No network-wide heavy sweep. If CORS, HTTP errors, a round transition or invalid data prevents a capture, display an error rather than fabricate live results.
- Evidence exports are unsigned, public-data research artifacts (not independent consensus proof). Testnet results do not imply mainnet earnings or incentive allocation.

## Reproducible testing

From the repository root:

```sh
node --test tests/performance-lab.test.mjs
```

Node 20+; no dependencies required for the unit suite. Tests use synthetic fixtures for chain identity, exact arithmetic, pagination, roster/cutoff distinction, insufficient history, zero slots, historical anchor verification, bounded query count and transport restrictions. Public API smoke testing on 2027-01-02 verified the live validator list, roster, version coverage and AnatoliaNode's historical reliability response. No private validator host was contacted.

## Türkçe

Canlı ağ verisini al → Validatorları seç (en çok üç) → Karşılaştır. Aynı kesinleşmiş blokta üretilen/kaçırılan slotlar, kadroda geçen süre ve bildirilen oran gösterilir. Yetersiz geçmişte yalnız gözlenen slotların oranı gösterilir. İkinci canlı gözlem aynı oturumda oy değişimini hesaplar. Cüzdan, özel anahtar, VPS ya da forger erişimi gerekmez; sadece IceRoot'un kamuya açık salt okunur uçları kullanılır.

## References

- https://docs.iceroot.com/developers/explorer-api/
- https://docs.iceroot.com/developers/indexer-api/
- https://api-testnet.iceroot.com/api/api.json
- https://docs.iceroot.com/reference/whitepaper/

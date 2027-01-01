# AnatoliaNode — Network Intelligence (experimental)
Independent IceRoot public testnet analytics. AI-assisted implementation, open-source MIT. No keys, signatures, transactions, production/mainnet promises or third-party dependencies.
 
## Modules
- Round Lens: consistency and capture evidence; rank cutoff is not active membership.
- Validator History: browser-local archive (500 captures); exact tROOT amounts and relative bars, export JSON and import unverified archives.
- Seat Predictor: complete, same-round ranked list; conservative weight gap and rank range when ties exist. Assumes all other weights fixed; no seat-assignment or timing guarantee.
- API Sentinel: four sequential read-only checks, including documented rejection behavior. REVIEW is not a verified bug. Standalone local relay runner in api_regression.py. The scheduled workflow also runs four public checks once daily and on manual dispatch; failures remain REVIEW, not confirmed bugs.
- Consensus Monitor: compares the public relay and indexer at the same finalized height; they can share infrastructure. Offline comparison of two operator-provided evidence files is supported by compare-independent.mjs. Truly independent sources still require verified operator provenance.
- Reward Auditor: reads indexer sharing data on request, and calculates per-voter capped credits from one manually validated completed interval. Does not reconstruct payouts from the chain, validate provenance, or pay voters. Never label a shortfall from incomplete or still-open inputs as a confirmed failure.
 
Run the UI from GitHub Pages or serve docs via a local static server. No polling on page load. Run unit tests: `node --test test_intelligence.mjs` (Node 22+), `python -m unittest discover -s tests -v`, and `python api_regression.py` (synthetic).
 
## Collector
`node collect-intelligence.mjs anatolianode data/intelligence-history.json`
One bounded read-only public capture; only saves coherent snapshots. Archive is bounded to 5,000 entries. Schedule hourly with a single process in your own environment, or run manually. Do not publish private endpoints, credentials, or arbitrary logs. Import JSON into the browser to visualize. The repository workflow runs the collector at minute 17 UTC every hour (subject to GitHub scheduling and API availability) and keeps at most 5,000 observations. The dashboard has a manual Load public archive control. The first manual workflow completed successfully; its scheduled executions are not guaranteed.
 
## Sources and limits
- https://docs.iceroot.com/developers/explorer-api/
- https://docs.iceroot.com/developers/indexer-api/
- https://docs.iceroot.com/network/validators/
- https://docs.iceroot.com/reference/whitepaper/
 
Official tools already have ranking history and sharing measurements. This project adds local capture provenance, what-if calculations and independent reproducibility tooling, not a first-in-ecosystem claim. Public testnet data and schemas may change. Imported records and user-supplied reward amounts cannot establish on-chain truth.
 
## Türkçe
Salt okunur testnet araştırma paneli. Tarayıcı arşivi, tutarlı sıralamadan varsayımsal koltuk hesabı, sınırlı API testleri, relay/indexer blok hash karşılaştırması ve çevrimdışı ödül açığı hesabı. Gerçek aktif koltuğu sıralama sınırıyla karıştırmayın. Ödül tutarlarını doğrulanmış ve kapanmış tek bir döneme ait olarak girin. Sonuçlar hata kanıtı değildir. Başka operatörlerden bağımsız kaynak doğrulaması ve zincirden tam ödül hesabı henüz tamamlanmamıştır. GitHub iş akışı saatlik kayıt ve günlük API kontrolü için yapılandırılmıştır; gerçekleşmesi zamanlayıcı ve API erişimine bağlıdır.

## Independent evidence comparison
To compare independently collected evidence, each operator supplies a JSON object with format `anatolianode-finality-evidence-v1`, operator (a public operator identifier; no host address or credentials), observed (UTC ISO time), status (the full public /network/status response), and block (the full public /block response for the **same** height). Use only a block at or below both finalized heights. Run `node compare-independent.mjs source-a.json source-b.json`. A match is labeled MATCH_UNVERIFIED; operator identity, independence and authenticity cannot be inferred from JSON. A mismatch is a review candidate, not a proven consensus fault. No public submissions or private node access are performed automatically.

Run `node --test test_intelligence.mjs test_independent.mjs` to test the analysis logic offline.

## Evidence tools v3
- In the browser, open **Compare two operator evidence files** to compare same-height finalized block evidence without uploading JSON to a server. Use a synthetic example to exercise the tool.
- To build minimized evidence offline, first export the public JSON responses for /network/status and /block at the same requested finalized height from each operator's own relay using their approved workflow. Then run:
  `node make-finality-evidence.mjs PUBLIC_OPERATOR_NAME status.json block.json > evidence.json`
  Only necessary status and block identifiers are retained. A distinct declared operator is not proof of independent ownership or infrastructure.
- **Reward Auditor** labels a zero-expected-amount summary as not measurable, even when the API returns a perfect-ratio sentinel. It checks the aggregate arithmetic but does not infer individual payments from it.
- **Normalized ledger** recalculates pool, expected per-voter shares, eligible transfer amounts, capped credit, shortfall, and rounding remainder from one operator-prepared interval. Provide format `anatolianode-reward-ledger-v1`, `complete: true`, `payoutAddress`, shareBps (0–10000), `netForgerPayout` (base-unit string), `startMs`, `endMs` and `observedThroughMs` (millisecond timestamps; full 1-day or 7-day interval plus grace interval), `shareDenominator` (common base-10 integer denominator), `voters` (voter, shareNumerator as decimal string) and `transfers` (sender, recipient, amount as base-unit string, txHash, operationIndex, timestampMs). Numerators must already represent correct time-weighted fractions and sum to the denominator. Use only successful ROOT credits from a separately validated source; do not mix intervals or duplicate transfer operations. The example button supplies synthetic data.
- Assumptions: amounts are floored to integral base units, transfer timestamps use a half-open interval including the grace period, payout address and terms are already resolved, data completeness is declared and not independently verified. Exact rounding and boundary semantics of the indexer are not asserted. No transfer execution or signing. Do not infer a confirmed shortfall from an incomplete, open or unverified ledger.
- An independent replay of vote events, term activation, forger economic results and payout transfers against closed real intervals is still not implemented; the current validator has no closed sharing intervals as of the live test. The official relay/indexer match is not two independent operators.
- Source: IceRoot whitepaper reward-sharing section and Indexer API documentation linked above.

Türkçe: Kanıt karşılaştırma ve normalize ödül defteri yeniden hesaplama artık web arayüzünden yapılabilir. Bu araçlar veriyi yerel olarak işler. Gerçek operatör bağımsızlığı ve verinin kaynağı kanıtlanmadan sonuçları doğrulanmış hata veya ödeme olarak sunmayın. Kapalı ödeme dönemi yoksa başarı yüzdesi hesaplanmaz.

## Consensus Monitor — batch finality evidence v0.1.0

Open `docs/consensus-audit.html` from GitHub Pages (or a local static server) or run `node consensus-audit.mjs evidence-a.json evidence-b.json` with existing `anatolianode-finality-evidence-v1` objects or arrays. Generate an example with `node consensus-audit.mjs --sample`; the example deliberately contains a conflict and exits 2. Public operator labels must use letters, digits, hyphens or underscores (maximum 64 characters). UTC timestamps are required. Limit: 100 files, 500 records, 1 MiB per file, 5 MiB total.

The batch audit groups only synced, valid, same-network checkpoints by height. It deduplicates normalized observations, distinguishes single-source from matching and conflicting checkpoints, detects declared-operator finalized-height regressions and ambiguous timestamps, and exports a minimized JSON review report. Unsynced and invalid inputs are counted explicitly, not silently treated as agreement. Browser imports and the CLI do not contact any network. The browser requires static assets to be served initially. No keys, private endpoints or validator services are involved.

CLI exit codes: 0 = MATCH_UNVERIFIED (all included checkpoints have matching declared sources); 2 = a review/coverage/no-comparison result; 1 = invalid invocation or file parsing failure. Results require independent operator verification. Neither a match nor a conflict establishes consensus safety or failure. Synthetic sample data is not live network evidence. Collect real evidence independently before drawing conclusions.

Türkçe: Çok sayıda operatör kanıtını aynı kesinleşmiş blok yüksekliğinde yeniden karşılaştırır. Tek kaynak, eksik veri, senkron olmayan kayıtlar ve geriye giden kesinleşme yüksekliği ayrı gösterilir. Operatör kimlikleri ve bağımsızlık doğrulanmaz; hiçbir sonuç kesin konsensüs hatası olarak sunulmaz.

## Reward Auditor — normalized multi-interval replay v0.1.0

Open `docs/reward-replay.html` (Pages or a local static server) or run `node reward-replay.mjs evidence.json`. The synthetic example is available via `--sample` or Download example input in the UI. Report calculations are exact integer/rational arithmetic: each round snapshot has equal weight; a round with zero total contributes zero but remains in the denominator. The share pool is the floor of the sum of the selected validator's net forger payouts multiplied by its resolved share. Per-voter expected amounts are floored after averaging relative weights. Credit a transfer to the oldest eligible interval with a remaining expected amount, and pass only its unused portion onward. The receipt window uses [start, end + duration); credit cannot exceed each voter's expected amount. This supersedes the single-interval normalized calculator for overlapping receipt windows.

Schema: `anatolianode-reward-replay-v1`, chain 17668, matching genesis hash, validator public label, complete:true, noEarlierEligibleIntervals:true, observedThroughMs. Supply 1–16 contiguous ordered intervals, each with startMs/endMs, shareBps (0–10000), payoutAddress, forgerBlocks (height, timestampMs, hash, producer, payout as base-unit string), snapshots (height, timestampMs, weights array of voter and base-unit weight). Supply transfers once globally, each with txHash, operationIndex, timestampMs, sender, recipient, amount as base-unit string, kind TRANSFER, status SUCCESS, currency {symbol: ROOT, decimals: 18}. Only ordinary successful ROOT credits are supported. Timestamps are UTC Unix milliseconds. Producer labels must match the chosen validator. Public labels use letters, digits, underscores or hyphens. Coverage must extend through every included interval's grace period; earlier eligible intervals must be included. An explicit declaration of completeness is required but NOT evidence of completeness.

Limits: 5 MiB JSON, 50,000 evidence rows, 2,000 round snapshots and 1,000 distinct voters per interval, exact-fraction denominator capped at 16,384 bits (fails closed if exceeded). Zero denominator or insufficient observations never become a perfect score. Unallocated pool and unmatched transfers remain visible. This is an independent implementation of arithmetic on normalized data, **not a raw-chain event decoder or proof of real payments**. Term activation, source provenance, finality, snapshot history completeness and matching official implementation on real closed intervals require external verification. Do not publish private logs, keys or identifying information. No transactions are signed or sent.

References: https://docs.iceroot.com/reference/whitepaper/ (Reward sharing); https://docs.iceroot.com/developers/indexer-api/; public indexer measurement definitions at https://github.com/iceroot-network/heartwood-core/blob/fe931548b114f0f6db812ff5f77a3ae136eebaa1/packages/indexer/src/measure.rs . No upstream source code is incorporated. An independent raw-chain adapter remains future work.

CLI status: 0 = normalized data reconciles with measurable coverage for each interval; 2 = calculated shortfall or non-measurable interval; 1 = invalid file or unsupported data. Even exit 0 does not verify obligations or actual payments. Sample deliberately returns 2.

Türkçe: Ödül paylarını tur bazındaki ağırlık oranlarından tekrar hesaplar; çakışan ödeme sürelerinde her transferi yalnız bir kez kullanır. Zincir verisinin kaynağı ve tamamlığı doğrulanmadan hesaplanan fark gerçek bir ödeme ihlali değildir.

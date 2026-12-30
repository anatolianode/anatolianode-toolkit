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

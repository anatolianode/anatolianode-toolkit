# AnatoliaNode — Network Intelligence (experimental)
Independent IceRoot public testnet analytics. AI-assisted implementation, open-source MIT. No keys, signatures, transactions, production/mainnet promises or third-party dependencies.
 
## Modules
- Round Lens: consistency and capture evidence; rank cutoff is not active membership.
- Validator History: browser-local archive (500 captures); exact tROOT amounts and relative bars, export JSON and import unverified archives.
- Seat Predictor: complete, same-round ranked list; conservative weight gap and rank range when ties exist. Assumes all other weights fixed; no seat-assignment or timing guarantee.
- API Sentinel: four sequential read-only checks, including documented rejection behavior. REVIEW is not a verified bug. Standalone local relay runner in api_regression.py.
- Consensus Monitor: compares the public relay and indexer at the same finalized height; they can share infrastructure. Truly independent relay comparison requires independently controlled endpoint or verified imported evidence.
- Reward Auditor: reads indexer sharing data on request, and calculates per-voter capped credits from one manually validated completed interval. Does not reconstruct payouts from the chain, validate provenance, or pay voters. Never label a shortfall from incomplete or still-open inputs as a confirmed failure.
 
Run the UI from GitHub Pages or serve docs via a local static server. No polling on page load. Run unit tests: `node --test test_intelligence.mjs` (Node 22+), `python -m unittest discover -s tests -v`, and `python api_regression.py` (synthetic).
 
## Collector
`node collect-intelligence.mjs anatolianode data/intelligence-history.json`
One bounded read-only public capture; only saves coherent snapshots. Archive is bounded to 5,000 entries. Schedule hourly with a single process in your own environment, or run manually. Do not publish private endpoints, credentials, or arbitrary logs. Import JSON into the browser to visualize. No scheduler has been enabled merely by running this command.
 
## Sources and limits
- https://docs.iceroot.com/developers/explorer-api/
- https://docs.iceroot.com/developers/indexer-api/
- https://docs.iceroot.com/network/validators/
- https://docs.iceroot.com/reference/whitepaper/
 
Official tools already have ranking history and sharing measurements. This project adds local capture provenance, what-if calculations and independent reproducibility tooling, not a first-in-ecosystem claim. Public testnet data and schemas may change. Imported records and user-supplied reward amounts cannot establish on-chain truth.
 
## Türkçe
Salt okunur testnet araştırma paneli. Tarayıcı arşivi, tutarlı sıralamadan varsayımsal koltuk hesabı, sınırlı API testleri, relay/indexer blok hash karşılaştırması ve çevrimdışı ödül açığı hesabı. Gerçek aktif koltuğu sıralama sınırıyla karıştırmayın. Ödül tutarlarını doğrulanmış ve kapanmış tek bir döneme ait olarak girin. Sonuçlar hata kanıtı değildir. Başka operatörlerden bağımsız kaynak doğrulaması ve zincirden tam ödül hesabı henüz tamamlanmamıştır. Toplayıcı bir defa çalışır; otomatik zamanlama ayrıca kurulmalıdır.

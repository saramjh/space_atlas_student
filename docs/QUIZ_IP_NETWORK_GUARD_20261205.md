# Quiz network diversity and replay safeguards (2026-12-05)

**Status: implemented and tested in isolated Cloudflare Wrangler/D1; first-party production response collection remains DISABLED.** This design is not a verified-unique-student counting system and cannot by itself establish UK GDPR/COPPA compliance.

## Mechanism

| Element | Implementation | Privacy/measurement caveat |
| --- | --- | --- |
| IP input | Read Cloudflare-controlled `CF-Connecting-IP` only inside a Worker POST for one **finished** ten-question round | Cloudflare still processes the IP in transit; raw IP is never inserted into our D1 tables or returned in a response |
| Pseudonym | HMAC-SHA256 with secret Cloudflare Worker binding `IP_HMAC_SECRET`, truncated to 128 bits; message includes UTC date, page route, bank version and the connecting IP | HMAC output is still **pseudonymous personal information**, not anonymous data; secret never belongs in Git/JS or logs |
| Rotation | Token changes at UTC midnight, on page changes, and on an edited sixteen-item pool-bank version | A person can change IP/VPN and be counted on multiple networks; an entire class may share a public IP |
| Network limit | D1 constraint: **max 8 completed run events per public IP, page, bank and UTC date**; ninth returns 429 and rolls back the entire ten-answer batch | Conservative starting limit. It can exclude responses from a class with more than eight shared-IP students; revisit the cap only with documented classroom feedback and abuse/consent controls |
| Approximate burst control | Existing Cloudflare native per-edge-location rate limit, 30 POST requests per IP/minute | Limits are approximate and per Cloudflare location; do not assume bot-proof identity |
| Atomicity | First statement of one D1 `batch()` reserves a network quota; a named SQLite CHECK failure rolls back all 21 item/page counter updates and the quota reservation | Concurrent submissions use D1 transactional semantics, not in-process maps; this does not detect two independent IPs from the same person |
| Network diversity | `quiz_network_daily_insert` SQLite trigger increments **one nonidentifying network-day total** for the first accepted run from a network/day/page/bank; subsequent runs from that network do not increment the network-day total | Network-days across days do **not** equal distinct IPs across time or unique people |
| Public page comparison | Only when **completed runs ≥10 AND network-days ≥10** for that page/bank during the rolling 90 UTC-day window; output a coarse ten-percentage-point mean and a sample-size band, never raw network counts/tokens | A single individual could be represented on different networks/days. Sample remains biased, small, nonindependent and not a normalized achievement/learning-gain measure |
| Public per-item distribution | Existing **n≥100 complete-run first answers**, suppress any nonzero choice cell under five; daily network cap limits the number of events from one public IP | No unique-person or national/age claims; future analytic reports must state denominators and bias |
| Storage retention | `quiz_network_daily` pseudonymous daily tokens deleted on next successful UTC 03:17 cron for the preceding day (<~27h with on-time daily cron). Only aggregate `quiz_network_day_totals` persists up to 90 UTC-day retention with the other aggregate tables | An outage can prolong token storage; remote Cron deletion receipt must be verified before public collection. Do not claim guaranteed sub-27h deletion without uptime evidence |

A shared-IP quota is a *network-level limit*, not first-party login, parental consent, session tracking, independent learner verification, or a comprehensive fraud defense. Teacher classrooms sharing an outbound IP are a material limitation. Avoid offering a percentiled "achievement" benchmark or a claim of 10 distinct students.

## Fail-closed dependencies

When `COLLECTION_ENABLED=false`, every new POST receives 503 and summaries remain hidden. The site does not contain the optional API endpoint meta tag. Once an operator later authorizes collection, the Worker also requires: audited versioned ten-item, selected from sixteen, payload; Origin allowlist; rate-limiting binding; Cloudflare connecting IP; `IP_HMAC_SECRET` of at least 32 characters; D1 tables and trigger; and atomic `batch()` support. If a required input or service is absent, no run is accepted. The raw/HMAC IP is neither included in response JSON nor in the ten-question client payload.

## Test evidence and release requirements

- Node unit test: per-date/per-route HMAC rotation, secret failure, shared-network eight accepted/ninth 429, independent two-network suppression at ten completed runs, ten-network/day coarse-mean enablement, transaction rollback, retention.
- Native SQLite test: exact D1-schema quota CHECK, insert trigger, rejection rollback with no partial item/page counters, daily pseudonym deletion and 90-day nonidentifying counter retention.
- Isolated local Cloudflare Wrangler/D1 runtime: send synthetic ten-answer POSTs from documentation-reserved IP addresses; verify 8 accepted, ninth 429, n10 with two network-day observations hidden, ten different simulated IPs permit only coarse comparison. **These are artificial local IPs and tests, not real visitors.**
- Before any real deployment: apply schema to standalone Space Atlas quiz D1, verify zero rows, provision a secret from the OS cryptographic random generator without printing it, and deploy only to the **disabled, no-route** Worker. Keep public GitHub Pages without an API meta tag and do not modify commerce or other apps.
- Before activation: **do not re-open the completed 2026-11-02/03 GSC site-wide child-directed designation or disabled GA4 Google Signals** (see [`data/completed-google-controls.json`](../data/completed-google-controls.json)). Check only the new Cloudflare Worker/D1 processor's actual retention and HTTP metadata, the remote D1 Cron deletion receipt, classroom shared-IP quota and replay exposure, and record the distinct decision needed to enable its public write collection. Any independent Google account-level consent questions must be grounded in fresh evidence and cannot be inferred from the absence of a per-request TFAT attribute.

Official technical sources: [Cloudflare Web Crypto (HMAC)](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/), [D1 batch transactions](https://developers.cloudflare.com/d1/worker-api/d1-database/), [Cloudflare per-location rate limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/).

Privacy sources: [FTC COPPA FAQ](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions), [UK ICO pseudonymisation guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-sharing/anonymisation/pseudonymisation/), [UK ICO Children's Code](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/introduction-to-the-childrens-code/).

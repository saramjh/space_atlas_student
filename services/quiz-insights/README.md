# Space Atlas quiz statistics — actual collection architecture (feature-gated)

**Status: production Worker deployed without HTTP routes; dedicated APAC D1 provisioned and SQL schema verified, public ingestion OFF, remote quiz counter rows 0.** This is the owner's requested **quiz analytics infrastructure**, NOT the optional research protocol or a fabricated learning-curve experiment. No new fee-bearing service is authorized. The static public site is GitHub Pages; a write-capable database is not part of its hosting.

## What is captured, when enabled

The **default deployed website and the separate Cloudflare Worker remain OFF**. The product has 28 quiz routes, each with six authored questions and randomized on-screen option order; correct-answer and canonical-option metadata stay stable. A lesson quiz stores each selection and outcome only in the visitor's open-page RAM. **No request is sent per question** and unfinished quizzes produce no quiz tally at all. The browser does not create a cookie, session ID or local storage record for quiz stats.

If separately approved later, completing all six questions would send exactly **one compact `quiz_run` POST** with `{event:"quiz_run",path,version,answers:[{question,choice,attempts,solved},...]}`. `answers` has exactly six **ordered** item fingerprints, each a first-choice *canonical* option ID (not shuffled screen location), selected-choice count, and whether the question was solved. There is no name, email, age, country, school, user ID, IP, device ID or submission timestamp in the payload. The server rejects unknown pages, altered bank/answer-key versions, out-of-range choices, missing/duplicate/reordered answers, inconsistent solved/attempt combinations, and extra fields. It **derives** first-choice correctness and the page score from the audited answer key; scores supplied by an untrusted browser are never used. The deployed Worker accepts only this complete-run request type (isolated mocks opt into deprecated legacy events so the old regression suite can still run). Any direct scripted client can still fabricate six self-consistent answers; validation is not proof of a person or an independent participant.

Cloudflare D1 `batch()` handles **13 prepared counter updates atomically for each run**: six first-option counts, six completion/reveal counts and one page-first-correct count. A failed write is rolled back rather than producing missing or duplicated *individual item* rows. A complete submitted run can be repeated; without a unique identifier, the server cannot de-duplicate people or identify whether ten runs came from ten learners. Network failures can omit an entire run; HTTP replay, fabricated requests and IP rotation remain threats. The short-lived Cloudflare per-IP rate limiter is an abuse control, not proof of a real individual or an enforceable unique-learner cap. No real data has yet been collected.

Each item ID is `<bank-position>-<64-bit FNV1a of question, ordered option labels and correct-answer key>`, so changing the answer key (not just a label) increments the statistical version. Page-bank version is a hash over all six item fingerprints. The exact catalog is built from the authored source and `data/quiz-supplements.json`, and checked in CI. All **168** item versions and **28** page-bank versions are allowlisted. Six items have two options; 162 have four. The D1 tables contain UTC-day aggregates only; **not** IP, cookies, user agent, referrer, geolocation, school, student names, session tokens or per-person rows. HTTP providers may still process IP addresses and browser metadata in network delivery/security logs. This architecture alone does not determine legal compliance.

## Personal snapshot and broader item bank (2026-12-05)

Every one of the **27 learning pages and the home model** now has a six-item question bank. The first 58 editorial items remain intact; 110 additional curated concept/evidence/misconception/application/model items live in `data/quiz-supplements.json` and are exported as an audited static JS module. Option **display order** is randomized on each item, but analytics always receive its original stable option ID, not the shuffled screen position. The canonical question/answer catalog is regenerated from the original source and the supplement together; changing any question or option text creates a new fingerprint and the six-question bank version changes accordingly. The supplement also tracks an editorial `skill` category, not a research-validated psychometric construct. All items use the existing lessons' source contexts; they have not been empirically difficulty-calibrated.

After completing six questions, visitors see an **in-memory, no-login, no-localStorage snapshot**: first-selection accuracy (x/6), number solved after retry, number revealed without solving, and a per-question review of the first selected and correct answer. The question order retains the instructional sequence; option display positions vary. After retrying the same quiz, an in-page change-from-previous-attempt line may appear. It is practice feedback, NOT evidence of durable learning or independent first- and second-stage assessments.

The backend schema now includes **daily `quiz_page_counts` aggregate-only counters**, capturing bank version, first-correct count and number of questions for each completed quiz **run**, with no per-user or per-session rows. The public page-summary endpoint has a requested **minimum of 10 completed run events**. Below 10 it returns `available:false`; at 10+, it returns only the mean first-choice accuracy rounded to the nearest **10 percentage points** plus a broad sample-size band (`10–29`, `30–99`, `100+`). No percentile, demographic, per-score cells, named students, geolocation, or unique-person claims. A person can retake a quiz, so 10 runs may be fewer than 10 learners. With n=10, the mean is **provisional** and extremely unstable; it must not be represented as a validated learning achievement, measured improvement, or representative comparison. The stricter existing threshold **n≥100 with small-cell suppression** remains in force for public per-option item distributions. No real data collection is active until independent child-privacy review, abuse/retention checks and explicit deployment gates are satisfied.

## Analysis

D1 `quiz_counts` and `quiz_page_counts` are **daily time-series of counters**, not per-person rows. `reports.sql` provides five operator-only aggregate queries for a future verified dataset; no records exist yet. It enables, after a reviewed and actually authorized collection launch:

- Completed-quiz first-choice counts and option shares for each versioned question, including the most common incorrect choice when joined to its canonical answer key.
- Solved on 1st, 2nd, 3rd or 4th selection; skipped after one or more choices; completion-event total.
- Daily trends and descriptive page/item comparisons of completed runs only, with explicit denominators, question versions and selection bias.
- A public post-quiz `How visitors answered` panel **only when at least 100 first-answer events** are recorded in the last 90 days; outcome counts remain hidden until their own separate n≥100 threshold. Never publish fake zeroes or call counts unique users.

**Question noncompletion and mid-quiz abandonment are not measured by this collector.** Only fully completed six-item runs contribute; do not claim an abandonment rate, unique visitor denominator, retention, adaptive ability or causal improvement. Initial **country segmentation is disabled**: `country` fields are rejected by the Worker schema and no geolocation is read. Any future group comparison must explicitly address minors, provenance, consent, possible reidentification, minimum cells, and national/locale selection bias before activation. The public panel is a descriptive convenience sample, not validated school achievement data.

## Deployment gates (not complete)

**As of 2026-12-05 the decisive blocker is unresolved:** the public US/UK grade-4–8 website already uses third-party **GA4 and AdSense**, and the current privacy page explicitly does not verify child-directed consent, advertising treatment or applicable cross-border rules. Before enabling a *new* quiz reporting endpoint, independently assess those existing processors and record who can lawfully authorize the collection; a developer change or adult-like UI is not parental consent. See `docs/QUIZ_CHILD_PRIVACY_LAUNCH_GATE_20261205.md` for owner-ready requirements and official references. Technical QA does not satisfy these legal or educational evidence gates.


1. Verify children's website privacy treatment (existing GA4/AdSense) and obtain an explicit approved collection policy; update privacy notice. Underage-sensitive production use requires appropriate legal review. Do not treat implementation as consent.
2. **Already provisioned (backend only):** separate Cloudflare Worker and D1 database. `schema.sql` applied, own D1 binding in `wrangler.jsonc`, no production HTTP route and no collection. Cloudflare Workers Free allowance is 100,000 requests/day; D1 Free currently includes 5 million rows read/day, 100,000 rows written/day and 10 databases/account (account-specific use and plan must still be checked). No new paid plan was purchased. Monitor usage to avoid failures.
3. Verify a distinct Worker custom domain `https://insights.spaceatlasedu.org` belongs to the approved Cloudflare zone. DO NOT replace or migrate the GitHub Pages learning domain or alter the frozen shop. CORS permits only `https://spaceatlasedu.org`, although Origin alone is **not authentication** and cannot prevent forged automated counts. Add abuse controls and a documented retention deletion procedure before live collection.
4. `COLLECTION_ENABLED="false"` remains enforced on the deployed Worker. A synthetic SQL count was inserted, read and removed. A separate isolated local Wrangler D1 run-test (10 synthetic complete runs) was performed; no remote test entries were generated. Only after approved privacy and abuse requirements may it be changed to `true`; no real event was submitted.
5. Only with a verified backend and privacy authorization build/deploy the learning site with both `QUIZ_INSIGHTS_ENDPOINT=https://insights.spaceatlasedu.org` and `QUIZ_INSIGHTS_COLLECTION_APPROVED=1`. Build rejects missing/unapproved/wrong-origin values. Default GitHub Pages workflow omits both so no tracking occurs.
6. Run first real event and D1 readback verification, validate privacy and abuse monitoring, and only then claim **real statistics are being collected**. No real collection, public outcome report or SERP impact has been established by development tests.

### Cloudflare resource already provisioned (2026-12-05)

The existing authenticated account was verified to contain the same D1 binding used by Space Atlas commerce staging. Cloudflare is also authoritative DNS for `spaceatlasedu.org`. A **new, separate D1** named `spaceatlas-quiz-insights` was created in the APAC location; `schema.sql` was applied remotely. A synthetic three-count record was inserted, read back and deleted; a subsequent remote `SELECT COUNT(*)` returned **0**. The `spaceatlas-quiz-insights` Worker was deployed with its **HTTP workers.dev endpoint disabled**, no custom domain/route, `COLLECTION_ENABLED="false"` and request observability disabled. The `wrangler.jsonc` file contains a D1 binding identifier, not credentials. The commerce project and main GitHub Pages deployment were untouched. The deployed Worker has a configured UTC 03:17 daily retention handler; its first actual scheduled invocation has not yet been independently observed. No actual quiz events entered the new D1.

This does not complete live collection: no HTTP route exists, no approved privacy collection policy has been demonstrated, and the static GitHub Pages build is uninstrumented. Do **not** turn on `COLLECTION_ENABLED` until all data-use and anti-abuse gates are verified.

The Worker uses Cloudflare's native rate-limiting binding (`EVENT_RATE_LIMIT`, 30 requests per minute per ephemeral Cloudflare-provided IP key, applied per Cloudflare location). The IP value is used by the platform's short-lived limiter, not inserted into D1. Rate limiting is **approximate**, and it cannot guarantee bot exclusion or one event per learner. The backend verifies known question IDs from the build-time catalog and refuses unknown keys/option counts. Public stats require ≥100 first-answer events and suppress the entire option histogram when any nonzero cell has fewer than 5 events; outcome histograms apply a separate threshold and suppression rule. This is not a replacement for a privacy review.

### Authorship and external references

Cloudflare platform rates and APIs were verified against [Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 pricing/Free limits](https://developers.cloudflare.com/d1/platform/pricing/), [Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) and [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/). Workers request origin and rate limiting do not constitute verified consent or guarantee representative samples.

### Retention, spam and measurement limitations

The Worker query displays a rolling **90 UTC dates**, and its disabled-ingest Worker uses a UTC 03:17 scheduled handler that deletes outdated rows from both `quiz_counts` and `quiz_page_counts`. Unit tests verify the real SQL and handler, but the first real scheduled purge has not yet occurred and the live retention claim requires its run receipt. No event is captured now. The endpoint accepts aggregate-only data but can still be flooded/forged through distributed clients or spoofed `Origin`; rate limiting reduces, but does not eliminate this risk, and CORS is not authentication. A bare shared-origin service cannot guarantee one record per unique learner. Real research/claim-quality data require an approved, abuse-resistant sampling protocol. With current 0 collected quiz responses, the public panel remains hidden.

## Reproducible local checks

```sh
python3 scripts/sync_quiz_supplements.py --check
python3 ci/verify_quiz_item_quality.py
python3 build.py                        # default collection remains off
python3 ci/verify_quiz_insights.py
node services/quiz-insights/generate-catalog.mjs --check
node --test services/quiz-insights/test-worker.mjs
node --test services/quiz-insights/test-client.mjs
python3 services/quiz-insights/test_sql.py
```

`schema.sql` is executed against in-memory SQLite in the SQL tests; the Worker is invoked with fake D1 bindings in Node tests. **Those tests do not make external API calls and do not mutate remote D1.** The remotely provisioned D1 and disabled Worker are documented in the deployment receipt.

Sources: [Cloudflare D1](https://developers.cloudflare.com/d1/), [Worker custom domain configuration](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), [FTC COPPA FAQ](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions).

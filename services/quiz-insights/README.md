# Space Atlas quiz statistics — actual collection architecture (feature-gated)

**Status: implemented and locally tested; production ingestion OFF; real response records 0.** This is the owner's requested **quiz analytics infrastructure**, NOT the optional research protocol or a fabricated learning-curve experiment. No new fee-bearing service is authorized. The static public site is GitHub Pages; a write-capable database is not part of its hosting.

## What is captured, when enabled

24 existing quiz routes use `assets/js/quiz-widget.js` and `assets/js/quiz-insights.js`. On the **first answer selection** of each question, send an aggregate-compatible event containing only `{event:"first",path,question,choice}`. Once the same question is solved or the visitor requests the explanation, send `{event:"outcome",path,question,attempts,solved}`. There is no background tracking or event on page load, and normal quiz operation continues if the service is unreachable.

A wrong selection **no longer reveals the answer immediately**: the visitor can try remaining choices or deliberately reveal the explanation. A correct selection finishes the question, reveals the answer, and permits moving to the next question. Clicking through after the answer is revealed does not increment the question's attempt count. `attempts` means **choice count before revealing the answer**, NOT evidence of understanding or independent learning trials. An explicit skip is tracked as `solved=false`. Each **presentation** of a question generates at most one first-answer event and one outcome event. Revisiting a previously seen question, including cycling through the quiz bank, can generate further events, so these counts are **not** deduplicated sessions or unique people. Network failures can also make first-answer and outcome totals diverge.

Question ID format: `<bank-position>-<64-bit FNV1a fingerprint of question text and option labels>`. This versions edited questions automatically without copying the literal text into the request. Pages are strictly allowlisted based on 24 source quiz routes. Store only daily aggregate counts keyed by UTC date, known page, question version, event type, selected option index (0–3), attempt count (0–4) and solved flag. **Do not store IP, cookies, user agent, country, school, name, user ID or a client session identifier.** Incoming requests inevitably traverse an HTTP provider and may still be processed in network logs. This design alone is not a legal compliance determination.

## Analysis

D1 `quiz_counts` is a **daily time-series of counters**, not per-person rows. `reports.sql` provides four operator-only aggregate queries for a future verified dataset; no records exist yet. It enables:

- First-choice counts and option shares for each versioned question, including the most common incorrect choice when joined to its canonical answer key.
- Solved on 1st, 2nd, 3rd or 4th selection; skipped after one or more choices; completion-event total.
- Daily trends and descriptive page/item comparisons, with explicit denominators, question versions and selection bias.
- A public post-quiz `How visitors answered` panel **only when at least 100 first-answer events** are recorded in the last 90 days; outcome counts remain hidden until their own separate n≥100 threshold. Never publish fake zeroes or call counts unique users.

Initial **country segmentation is disabled**: `country` fields are rejected by the Worker schema and no geolocation is read. Any future group comparison must explicitly address minors, provenance, consent, possible reidentification, minimum cells, and national/locale selection bias before activation. The public panel is a descriptive convenience sample, not validated school achievement data.

## Deployment gates (not complete)

1. Verify children's website privacy treatment (existing GA4/AdSense) and obtain an explicit approved collection policy; update privacy notice. Underage-sensitive production use requires appropriate legal review. Do not treat implementation as consent.
2. Provision a **separate Cloudflare Worker and D1 database** on a plan that fits existing no-new-cost policy. Apply `schema.sql`; obtain the real D1 binding ID. Use `wrangler.example.jsonc` as a *template*, not a runnable credential. Cloudflare Workers/D1 Free plans have enforceable daily limits; monitor usage to avoid unexpected failures. No new paid plan.
3. Verify a distinct Worker custom domain `https://insights.spaceatlasedu.org` belongs to the approved Cloudflare zone. DO NOT replace or migrate the GitHub Pages learning domain or alter the frozen shop. CORS permits only `https://spaceatlasedu.org`, although Origin alone is **not authentication** and cannot prevent forged automated counts. Add abuse controls and a documented retention deletion procedure before live collection.
4. Keep `COLLECTION_ENABLED="false"` during backend staging. Verify QA with synthetic events and clean the test database. Only after explicit operational approval change it to `true`. No real events have been submitted by this work.
5. Only with a verified backend and privacy authorization build/deploy the learning site with both `QUIZ_INSIGHTS_ENDPOINT=https://insights.spaceatlasedu.org` and `QUIZ_INSIGHTS_COLLECTION_APPROVED=1`. Build rejects missing/unapproved/wrong-origin values. Default GitHub Pages workflow omits both so no tracking occurs.
6. Run first real event and D1 readback verification, validate privacy and abuse monitoring, and only then claim **real statistics are being collected**. No real collection, public outcome report or SERP impact has been established by development tests.

### Retention, spam and measurement limitations

The Worker query displays only the rolling last **90 days**. D1 does **not** automatically delete older data; the administrator must separately implement/verify its scheduled or manual retention purge and document enforcement before actual collection. Do not claim a 90-day storage retention until that is done. The endpoint accepts aggregate-only anonymous data but can still be flooded/forged by a client that spoofs `Origin`; CORS is not an anti-bot defense. A bare shared-origin service cannot guarantee one record per unique learner. Real research/claim-quality data require an approved, abuse-resistant sampling protocol. With current 0 collected quiz responses, the public panel remains hidden.

## Reproducible local checks

```sh
python3 build.py                        # default collection remains off
python3 ci/verify_quiz_insights.py
node --test services/quiz-insights/test-worker.mjs
node --test services/quiz-insights/test-client.mjs
python3 services/quiz-insights/test_sql.py
```

`schema.sql` is executed against in-memory SQLite in the SQL tests; the Worker is invoked with fake D1 bindings in Node tests. **No external API is called and no D1 database is provisioned by those tests.**

Sources: [Cloudflare D1](https://developers.cloudflare.com/d1/), [Worker custom domain configuration](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), [FTC COPPA FAQ](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions).

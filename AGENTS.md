# Space Atlas — operational instructions for all workers and new sessions

This file applies to the Space Atlas Student repository (`spaceatlasedu.org`), its quiz analytics Worker, and all tasks that read this checkout. Follow the verified source and actual runtime for software state. Do not undo the owner's completed work or silently create additional account setup obligations.

## Completed Google child-directed settings — closed; never ask the owner to redo

- `spaceatlasedu.org` **Google Search Console child-directed site-wide designation: COMPLETED**, verified through the owner's authenticated Google workflow on **2–3 November 2026**. This is a historical verified completion record; a new session does not need to log in and redo it.
- **GA4 Google Signals: DISABLED**, verified in the same prior account-configuration work. Neither task is a pending TODO, launch blocker or request for new evidence.
- Google supports setting child-directed treatment for an entire site using Search Console; individual ad-request `tag_for_child_directed_treatment` / TFAT settings allow more granular treatment and are **not a second mandatory step** for a site already designated at domain level. A missing `data-tag-for-age-treatment` attribute or page-level `gtag('consent',...)` call does **not**, by itself, prove that the completed account-level GSC designation or Google-account consent configuration is absent.
- Do not claim that site-level GSC designation equals verified parental consent, age assurance, UK GDPR certification, or authorization for an unrelated third-party data recipient. If a genuinely new provider-specific obligation arises, identify only that new operation with concrete evidence; **never re-open the completed Google tasks**.
- If an archived checklist contradicts these completed facts, label it historical and use `data/completed-google-controls.json` plus `docs/QUIZ_CHILD_PRIVACY_LAUNCH_GATE_20261205.md` for the reconciled distinction. The owner explicitly corrected repeated false blockers on 5 December 2026.

## Separate, presently disabled first-party quiz aggregation

The Cloudflare `spaceatlas-quiz-insights` Worker and D1 are independent of GSC/AdSense. Existing quiz interface: 28 pages × 16-item pools, ten questions per run, six previously unseen on immediate retry. The Worker currently has `COLLECTION_ENABLED=false`, `workers_dev=false`, no public HTTP route, and no front-end `quiz-insights-api` meta. Do not describe these flags as proof of an unfinished Google GSC/Signals setting. Do not silently enable real quiz event collection or invent student/unique-IP statistics. Follow the scope/authorization and actual operational state when changing this service.

## Mandatory checks before making a privacy/blocker claim

1. Read `data/completed-google-controls.json` and the current root `AGENTS.md` **before** asking for GSC, TFAT, GA4 Signals, or consent-related setup.
2. Read the precise current configuration or authenticated account receipt. Classify already-completed Google site controls as **closed**, never "unverified" solely due to absence of page-level JavaScript.
3. Separate *new Cloudflare quiz processing* from *existing Google child-directed site treatment*. Make any outstanding item specific to the new code, data flow or runtime evidence; do not make blanket statements that all children's privacy setup is pending.
4. Run `python3 ci/verify_completed_google_controls.py` before publishing documentation, changing a privacy notice, or claiming a release is blocked by Google settings. Preserve all existing privacy protections and scientific/quiz CI.

References: [Search Console child-directed treatment](https://support.google.com/webmasters/answer/3221080?hl=en), [Google AdSense child-directed site/request controls](https://support.google.com/adsense/answer/3248194), and [Space Atlas Cloudflare processing review](docs/QUIZ_CHILD_PRIVACY_LAUNCH_GATE_20261205.md).

No paid API/services or native ChatGPT scheduled tasks. Respect the existing Git release, commerce account isolation, and repository-scoped checkpoint protocol.

# Space Atlas — Student Reference

Interactive space-science reference site for students in grades 4–8: a 3D solar
system model, a Moon-phases lab, a planetary scale lab, and a guide to reading
space visualizations critically, with links back to NASA/JPL/ESA sources.

Multi-page static site built with a small dependency-free Python script —
no framework, no npm.

[![Space Atlas homepage with an interactive 3D orbital model, enlarged planets and a selected Earth facts panel](docs/screenshots/space-atlas-home-2026-12.webp)](https://spaceatlasedu.org/)

*Actual [Space Atlas homepage](https://spaceatlasedu.org/) captured on 5 December 2026. The educational solar system visualization is not drawn to a single physical scale.*

## Choose your starting point

This README is mainly for readers exploring or maintaining the project.
The live atlas requires no knowledge of Git or software versions.

| Audience | Start here | What to expect |
| --- | --- | --- |
| **Students and general visitors** | [Explore Space Atlas](https://spaceatlasedu.org/) · [What's New](https://spaceatlasedu.org/updates/) | Try updated interactive lessons and review what the model simplifies. |
| **Teachers and families** | [Free astronomy worksheets & teacher guide](https://spaceatlasedu.org/for-educators/astronomy-worksheets/) · [Classroom learning](https://spaceatlasedu.org/moon/phases/) · [Optional teaching kits](https://shop.spaceatlasedu.org/teaching-resources/) · [Update notes for educators](https://spaceatlasedu.org/updates/#for-educators) | Start with four free no-login activities before opening a model or choosing a kit. Adult review is recommended for public pages that use GA4 and AdSense. |
| **Developers and contributors** | [Architecture](#structure) · [Release process](#release-process) · [Technical history](https://spaceatlasedu.org/updates/#for-builders) | Review implementation, tests, verified commit links and static SEO contracts. |

## See the interactive lessons

| [Planet size comparison](https://spaceatlasedu.org/solar-system/planet-size-comparison/) | [Gravity Lab](https://spaceatlasedu.org/solar-system/gravity-lab/) |
| :--- | :--- |
| [![Interactive Earth–Jupiter diameter comparison on one shared visual scale, with numerical size ratios and selection controls](docs/screenshots/planet-size-lab-2026-12.webp)](https://spaceatlasedu.org/solar-system/planet-size-comparison/) | [![Gravity Lab showing nine selectable worlds, gravity values and the simulated jump experiment](docs/screenshots/gravity-lab-2026-12.webp)](https://spaceatlasedu.org/solar-system/gravity-lab/) |
| Compare planetary diameters on one consistent ruler. | Change gravity in an idealized, controlled jump experiment. The test deck is fictional. |

*Screenshots from the public site, 5 December 2026. Diagrams, illustrative backgrounds and their scientific limitations are explained on the linked lesson pages; image/source credits remain there.*

## Public updates

The [What's New page](https://spaceatlasedu.org/updates/)
shows the same dated releases with different information for three audiences:
learner activities, classroom explanations and expandable developer references.
The curated source is data/releases.json, not an automated dump of Git commits.
Past milestones use verified change dates; **no old software version numbers
were invented retroactively**.

**Published article:** Jihun Oh's [“The Missing Five Degrees: Why a Full Moon Isn't a Monthly Eclipse”](https://liverpoolas.org/newsletters/2026/December) appears on page 7 of the Liverpool Astronomical Society's December 2026 *LAS News Circular*.

The site contains **27 astronomy learning pages and one public updates page**.
The latter is a CollectionPage, not another astronomy topic; topic search
and its count remain focused on the 27 lessons.

## Quizzes and privacy-gated learning insights

All **27 astronomy lessons plus the homepage** now have a **16-question
editorial pool per page (448 authored items across 28 routes)**. A visitor
receives **10 different questions per round**. Starting another round prioritizes
questions not shown in the preceding round (six fresh questions guaranteed
for a 16-item pool), rather than merely shuffling answer choices. Option order
also varies. Each round ends with private first-choice accuracy and a
question-by-question review. Stable per-item identities make future
version-aware statistics possible; this feedback needs no account or stored
learner profile.

**Lesson-aligned by design:** the quiz bank was checked against what each page
teaches. We revised **79 questions across 24 routes**, and every one of the
**448 question IDs** has a source quotation from **earlier on its own page**.
CI rejects stale, missing and mismatched quotations. Source traceability does
not, by itself, prove psychometric validity. Review the
[lesson–quiz alignment audit](docs/QUIZ_LESSON_ALIGNMENT_20261205.md).

[![Example private quiz result showing seven of ten first-choice answers correct, feedback after retries and a disabled community comparison](docs/screenshots/quiz-private-results-2026-12.webp)](https://spaceatlasedu.org/solar-system/temperature-comparison/)

*Illustrative ten-question practice run from a rotating 16-item pool, captured from the isolated release-preview build of the [planet temperature lesson](https://spaceatlasedu.org/solar-system/temperature-comparison/), 5 December 2026. The result is generated locally in the browser; it is not a real student record or community performance statistic.*

The optional first-party quiz analytics backend is implemented but **real
response collection remains OFF**. The standalone Cloudflare Worker has no
public HTTP route (`workers_dev=false`, `COLLECTION_ENABLED=false`), and the
published GitHub Pages site does not include a quiz collector endpoint. The
backend and D1 aggregates have been tested with **synthetic local data only**;
no real quiz community averages or educational-achievement findings exist yet.

The future abuse-control design uses a **short-lived, keyed HMAC of the
Cloudflare-provided connecting IP** for an eight-completed-runs-per-shared-IP,
per-page/bank/day cap, without storing raw IPs in our quiz database. A
provisional page-level comparison requires **both 10 completed run events and
10 network-day observations**, and rounds the mean to 10 percentage points.
Neither an IP nor a network-day observation identifies a unique student;
schools sharing an IP can exceed the cap. HMAC pseudonyms also remain personal
data for privacy purposes. Public per-question option distributions require
at least 100 first-response events and small-cell suppression.

**Already completed Google controls:** the GSC child-directed site designation
for `spaceatlasedu.org` was verified in November 2026 and GA4 Google Signals
is disabled. Per Google documentation, site-level GSC designation already
covers pages under that domain; the lack of an individual ad-unit TFAT field
is **not evidence that the GSC site setting is missing**. These completed
settings must not be repeatedly requested as new blockers. The independent
[Cloudflare collection gate](docs/QUIZ_CHILD_PRIVACY_LAUNCH_GATE_20261205.md)
is about a separate first-party quiz-data processor.

**Collection activation is pending** the US/UK child-privacy assessment,
existing GA4/AdSense treatment, Cloudflare data-handling and real remote
retention verification, classroom fairness/abuse safeguards, and an expressly
authorized launch decision. Technical implementation is not evidence of
COPPA/UK GDPR compliance or learning gains.

Detailed sources and test contracts:
[`quiz-insights backend README`](services/quiz-insights/README.md),
[`IP/network guard`](docs/QUIZ_IP_NETWORK_GUARD_20261205.md), and
[`children's privacy launch gate`](docs/QUIZ_CHILD_PRIVACY_LAUNCH_GATE_20261205.md).

## Structure

```text
templates/
  layout.html         <head> shell + {{NAV}}/{{CONTENT}}/{{FOOTER}} placeholders
  nav.html            Header nav (desktop + mobile) — single source of truth
  footer.html         Footer — single source of truth
pages/
  index/               → /
  moon/phases/          → /moon/phases/
    meta.json          Per-page <title>/description/OG/canonical/JSON-LD + entry script
    content.html       Page body (goes inside <main>)
assets/
  css/style.css        All page styles, shared across every page
  js/
    planet-data.js     Planet facts, scale-lab data, quiz bank — the only
                        place solar-system numbers need to change
    textures.js        Procedural canvas textures (planets + Moon), shared
    three-base.js       Shared Three.js renderer/camera/controls/resize/
                        animate-loop boilerplate used by every 3D module
    scene.js            Home page's 3D solar system
    interactions.js     Home page's scale lab / quiz / card-toggle logic
    moon-phases.js       Moon Phases page's system view + Earth view + quiz
    main.js              Home page's entry point
robots.txt
build.py               Builds pages/** + templates/** into public/
```

To add a new page: create `pages/<path>/{meta.json,content.html}`, add any
page-specific JS under `assets/js/`, and add a link in `templates/nav.html`
once the page is ready to be discoverable. Run `python3 build.py`.

## Run locally

```sh
python3 build.py
python3 -m http.server 8000 --directory public
```

Then open `http://localhost:8000/`. (The 3D scenes use ES modules, which
don't load from `file://` — always serve over HTTP.)

## Deploy

Push to `main`. `.github/workflows/gh-pages.yml` runs `python3 build.py`
(no extra setup — GitHub's `ubuntu-latest` runner has Python preinstalled)
and publishes the resulting `public/` folder to GitHub Pages. `build.py`
also regenerates `sitemap.xml` from the current page list.

## Release process

1. Edit data/releases.json to describe a substantive, verified milestone.
   Include its original date, student benefit, teacher limitations, relevant
   learning page links and traceable Git commits. For an independently verified
   external listing, set kind=external, use the verification date rather than an
   assumed listing date, and include the original publisher URL in sourceLinks
   instead of attributing a software commit to a third-party decision.
2. Run the static build, the existing 27-lesson regressions and
   python3 ci/verify_updates.py. Review the student/teacher/developer copy,
   canonical, schema type, link integrity and mobile layout before publishing.
3. Push approved changes to main. GitHub Pages creates the public static
   timeline and the scheduled read-only health workflow checks published pages.
   Health checks **do not** make unsupervised scientific edits or releases.

All updates remain accessible in generated HTML without JavaScript, and
existing lesson URLs, structured data and advertisement rules stay protected.

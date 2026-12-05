# Quiz–lesson alignment gate — 5 December 2026

**Owner rule:** A Space Atlas quiz must test something taught or demonstrated **on that same lesson page before the quiz**, not unsupported general astronomy knowledge. Question volume is not a sufficient educational goal.

## What was corrected

The previous 28-route bank held 448 questions (16 per route, ten sampled per run). Editorial comparison of each quiz bank against the 27 lesson bodies and homepage exposed off-page, overly advanced, or duplicative prompts. **79 authored questions across 24 routes** were replaced with prompts based on the actual page's concepts, named interactive controls, measured figures, limitations and evidence. This was a content-alignment pass, **not 79 measured student errors**. The [exact before/after audit](evidence/quiz-lesson-realignment-20261205.json) identifies each change by page and canonical bank position.

Examples:

| Page | Rejected question scope | New questions require reading or operating |
| --- | --- | --- |
| Venus vs Mercury temperatures | Kelvin absolute thermodynamics and extra infrared instrument theory | NASA means versus Mercury's day/night extrema, Venus's atmosphere, 1-bar gas-giant reference and the fixed Celsius ruler |
| Milky Way location | Unintroduced galactic rotation curves or stellar cluster statistics | The Sun's 26,000-light-year position, nominal 50,000-light-year disk radius, fuzzy arms and a reconstructed—not photographed—3D model |
| Pluto classification | New Horizons flyby trivia | The three IAU classification criteria, Pluto–Neptune 3:2 orbital resonance and the explicitly tentative 2026 ED138 classification |
| Transiting exoplanets | Unintroduced starspot/habitability physics | Changing radius and phase in the model, interpreting light-curve depth and checking binary-star false positives |
| Lunar eclipses | Unintroduced eclipse color and umbra terminology | Tilting the lunar orbit, aligning nodes at new/full Moon, and why the diagram exaggerates 5.1° to 15° |
| Moon size and distance | Nearly duplicate Earth-diameter questions or off-page Solar System comparisons | The same linear size-and-separation ruler, closer/mean/far distance controls, and illustrative perspective journey |
| Reading space images | Unintroduced arbitrary telescope exposure calculations | Hubble/Webb Pillars observations, filters, color mapping, independent crops and what cannot be inferred from them |

These questions now target what a student can find **without navigating away** or knowing additional specialist facts. Derived arithmetic is permitted when the lesson teaches the relevant inputs and equation, but unexplained formulas are not.

## Source linkage and CI

- [`data/quiz-lesson-alignment.json`](../data/quiz-lesson-alignment.json) contains **448 canonical question IDs, each bound to a verbatim excerpt** of its own lesson's `pages/**/content.html` **before** the `#quizQuestion` DOM element. Post-quiz reference lists, adjacent pages, source titles and feedback do not count as prior teaching.
- [`scripts/quiz_lesson_alignment.py`](../scripts/quiz_lesson_alignment.py) provides a **candidate-generating helper**, `--write`, and a deterministic verification check `--check`. This helper uses local text overlap only; its proposed quotes are starting points **requiring editorial review**. Do not auto-approve them as scientifically accurate explanations. New questions should first be mapped manually to the teaching passage.
- [`ci/verify_quiz_lesson_alignment.py`](../ci/verify_quiz_lesson_alignment.py) rejects stale or absent lesson excerpts, mismatched question versions, wrong-route maps, or lost editorial corrections. [`ci/test_quiz_lesson_alignment.py`](../ci/test_quiz_lesson_alignment.py) supplies positive and negative tests.
- The existing [quiz item-quality gate](../ci/verify_quiz_item_quality.py) still checks structural integrity, four-option distractor uniqueness, answer-position distribution and near-duplicates among authored supplements. The authoritative catalog is rebuilt from unchanged page source + reviewed supplements by `node services/quiz-insights/generate-catalog.mjs`.

**Review contract for a new or edited quiz:** (1) identify its exact route and page learning objective; (2) show the explanation/observation/control **before** the quiz in that page's authored HTML, or revise the lesson first; (3) write an answer that follows from that evidence and three plausible, unambiguous misconceptions; (4) save a verbatim teaching excerpt in the alignment map, regenerate the catalog and validate both; (5) browser-test a full round/retake at mobile width, verify no unexpected quiz data transmission. Changing wording or the answer key generates a new item fingerprint and a new full-pool bank version.

**Limits:** A source quote existing in HTML does **not** prove that a learner has understood it, that all the answer options are valid, that the age/reading level is optimal, or that question sets are psychometrically equated. The new items remain uncalibrated and have not been independently peer-reviewed. Score changes between randomly selected ten-item forms are **practice feedback, not measured learning gains**. Real visitor statistics stay off until the independent US/UK children-privacy, GA4/AdSense, IP processor, retention and authorization launch gates are met.

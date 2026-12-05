-- Operator-only read-only examples for future verified D1 counters.
-- Never expose this raw output publicly or interpret events as unique pupils.
-- Group by question_id: changed wording/options produce a new version.

-- 1. First-answer and finish-event volumes by page/question in the last 90 days.
SELECT page_path, question_id,
       SUM(CASE WHEN event_kind='first' THEN event_count ELSE 0 END) AS first_answer_events,
       SUM(CASE WHEN event_kind='outcome' AND solved=1 THEN event_count ELSE 0 END) AS correct_outcomes,
       SUM(CASE WHEN event_kind='outcome' AND solved=0 THEN event_count ELSE 0 END) AS skip_outcomes
FROM quiz_counts WHERE day_utc >= date('now','-90 days')
GROUP BY page_path, question_id ORDER BY first_answer_events DESC;

-- 2. Most selected first answer by question. Join to the versioned source
-- question and reference key to identify incorrect choices; do not assume
-- answer index is constant across different question versions.
SELECT page_path, question_id, choice_index,
       SUM(event_count) AS first_choice_events
FROM quiz_counts
WHERE event_kind='first' AND day_utc >= date('now','-90 days')
GROUP BY page_path, question_id, choice_index
ORDER BY page_path, question_id, first_choice_events DESC;

-- 3. How many answer selections before reaching the keyed answer, and skips.
SELECT page_path, question_id, attempts, solved,
       SUM(event_count) AS outcome_events
FROM quiz_counts
WHERE event_kind='outcome' AND day_utc >= date('now','-90 days')
GROUP BY page_path, question_id, attempts, solved
ORDER BY page_path, question_id, solved DESC, attempts;

-- 4. Daily sample volume and missing outcome-event context.
SELECT day_utc,
       SUM(CASE WHEN event_kind='first' THEN event_count ELSE 0 END) AS first_answer_events,
       SUM(CASE WHEN event_kind='outcome' THEN event_count ELSE 0 END) AS outcome_events
FROM quiz_counts
GROUP BY day_utc ORDER BY day_utc DESC;

-- 5. Completed quiz RUNS per page and version. A run is not an independent
-- student. Do not publish small per-score cells or infer psychometric validity.
SELECT page_path, bank_version,
       SUM(event_count) AS completed_run_events,
       SUM(first_correct * event_count) AS first_choice_correct_events,
       SUM(question_count * event_count) AS question_events_in_completed_runs
FROM quiz_page_counts
WHERE day_utc >= date('now','-90 days')
GROUP BY page_path, bank_version
ORDER BY page_path, bank_version;

-- 6. Operator-only *network-day* diversity, not unique IPs or people.
-- Pseudonymous daily HMAC tokens are intentionally NOT exported or queried.
SELECT page_path, bank_version,
       SUM(network_days) AS network_day_observations
FROM quiz_network_day_totals
WHERE day_utc >= date('now','-90 days')
GROUP BY page_path, bank_version
ORDER BY page_path, bank_version;

-- Anonymous UTC-day counters only. No session rows, country, IP, device IDs,
-- URLs beyond the finite allowed learning-path set, or learner identifiers.
CREATE TABLE IF NOT EXISTS quiz_counts (
  day_utc TEXT NOT NULL,
  page_path TEXT NOT NULL,
  question_id TEXT NOT NULL,
  event_kind TEXT NOT NULL CHECK(event_kind IN ('first','outcome')),
  choice_index INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  solved INTEGER NOT NULL,
  event_count INTEGER NOT NULL DEFAULT 0 CHECK(event_count >= 0),
  PRIMARY KEY(day_utc,page_path,question_id,event_kind,choice_index,attempts,solved)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_quiz_counts_retention ON quiz_counts(day_utc);
-- Maintenance command, never run against real data without verified retention policy:
-- DELETE FROM quiz_counts WHERE day_utc < date('now','-90 days');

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

-- Page-level first-choice accuracy is a run-event aggregate, not one row per
-- student or session. 10 run events permit ONLY a coarse provisional mean.
CREATE TABLE IF NOT EXISTS quiz_page_counts (
  day_utc TEXT NOT NULL,
  page_path TEXT NOT NULL,
  bank_version TEXT NOT NULL,
  first_correct INTEGER NOT NULL CHECK(first_correct >= 0),
  question_count INTEGER NOT NULL CHECK(question_count >= 1),
  event_count INTEGER NOT NULL DEFAULT 0 CHECK(event_count >= 0),
  PRIMARY KEY(day_utc,page_path,bank_version,first_correct,question_count)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_quiz_page_counts_retention ON quiz_page_counts(day_utc);

-- Short-lived HMAC network quota. `network_token` is a daily / page / bank
-- scoped pseudonym derived on the Worker from Cloudflare's connecting IP and
-- a Cloudflare-secret HMAC key. It remains personal data for privacy purposes.
-- Keep no raw IP, browser fingerprint, session token or per-student response.
-- The constraint aborts the entire D1 batch if a shared network attempts more
-- than eight COMPLETED runs of the same sixteen-item pool-bank in one UTC day.
CREATE TABLE IF NOT EXISTS quiz_network_daily (
  day_utc TEXT NOT NULL,
  page_path TEXT NOT NULL,
  bank_version TEXT NOT NULL,
  network_token TEXT NOT NULL CHECK(length(network_token)=32),
  run_count INTEGER NOT NULL DEFAULT 1
    CONSTRAINT network_daily_cap CHECK(run_count BETWEEN 1 AND 8),
  PRIMARY KEY(day_utc, page_path, bank_version, network_token)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_quiz_network_daily_retention
  ON quiz_network_daily(day_utc);

-- Only NON-IDENTIFYING count of network-days persists over the 90-day period.
-- One daily IP token counts once per (page, bank, UTC day), even if a shared
-- school network contributes up to 8 legitimate quizzes. Not unique students.
CREATE TABLE IF NOT EXISTS quiz_network_day_totals (
  day_utc TEXT NOT NULL,
  page_path TEXT NOT NULL,
  bank_version TEXT NOT NULL,
  network_days INTEGER NOT NULL DEFAULT 0 CHECK(network_days >= 0),
  PRIMARY KEY(day_utc, page_path, bank_version)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_quiz_network_day_totals_retention
  ON quiz_network_day_totals(day_utc);
CREATE TRIGGER IF NOT EXISTS quiz_network_daily_insert
AFTER INSERT ON quiz_network_daily
BEGIN
  INSERT INTO quiz_network_day_totals (day_utc, page_path, bank_version, network_days)
  VALUES (NEW.day_utc, NEW.page_path, NEW.bank_version, 1)
  ON CONFLICT(day_utc, page_path, bank_version)
  DO UPDATE SET network_days=network_days+1;
END;

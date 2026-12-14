CREATE TABLE IF NOT EXISTS llm_summaries (
  content_hash TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  model TEXT NOT NULL,
  result TEXT NOT NULL,
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS llm_summaries_day ON llm_summaries(day);

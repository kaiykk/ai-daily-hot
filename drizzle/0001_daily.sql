CREATE TABLE collection_runs (
  slot TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  report TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE collection_items (
  id TEXT PRIMARY KEY,
  slot TEXT NOT NULL,
  day TEXT NOT NULL,
  source TEXT NOT NULL,
  link_key TEXT NOT NULL UNIQUE,
  event_key TEXT NOT NULL UNIQUE,
  item TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX collection_page ON collection_items(day DESC,id DESC);
--> statement-breakpoint
CREATE INDEX collection_by_slot ON collection_items(slot);

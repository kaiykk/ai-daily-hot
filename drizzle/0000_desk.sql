CREATE TABLE desk (
  owner TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY(owner,key)
);
--> statement-breakpoint
CREATE TABLE revisions (
  owner TEXT NOT NULL,
  revision INTEGER NOT NULL,
  PRIMARY KEY(owner,revision)
);

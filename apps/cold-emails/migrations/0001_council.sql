-- Cold Email Council (docs/cold-email-council.md). Its own database: anonymous visitors' drafts stay apart from customers' data.

-- One browser's saved work. The cookie holds a secret; only its hash is here.
CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,
  secret_hash TEXT NOT NULL UNIQUE,
  contact_email TEXT,
  -- The owner isn't counted against the daily limits, and sees what runs cost.
  owner INTEGER NOT NULL DEFAULT 0,
  visitor_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_workspaces_visitor ON workspaces (visitor_hash);

CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('sender', 'recipient')),
  label TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_profiles_workspace ON profiles (workspace_id, updated_at DESC);

CREATE TABLE sessions (
  -- Random and unguessable: having it is the permission to read the session.
  token TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  -- Its row in `runs`, and the ID of its workflow.
  run_id TEXT NOT NULL,
  -- The session whose email this is a new version of.
  parent_token TEXT REFERENCES sessions(token) ON DELETE SET NULL,
  mode TEXT NOT NULL CHECK (mode IN ('review', 'rewrite', 'write')),
  status TEXT NOT NULL DEFAULT 'working' CHECK (status IN ('working', 'done', 'failed')),
  brief TEXT NOT NULL,
  wants_council INTEGER NOT NULL,
  score INTEGER,
  cost_micro_usd INTEGER,
  contact_email TEXT,
  request_hash TEXT NOT NULL,
  -- Makes two identical requests at the same moment one session. Cleared when it fails, so that it can be tried again.
  request_key TEXT UNIQUE,
  created_at INTEGER NOT NULL,
  finished_at INTEGER
);
CREATE INDEX idx_sessions_workspace ON sessions (workspace_id, created_at DESC);

-- One row per reviewer asked, and one for the Council ('council').
CREATE TABLE reviews (
  session_token TEXT NOT NULL REFERENCES sessions(token) ON DELETE CASCADE,
  reviewer TEXT NOT NULL,
  position INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'working', 'done', 'failed')),
  progress TEXT,
  result TEXT,
  score INTEGER,
  skill_version TEXT NOT NULL,
  skill_hash TEXT NOT NULL,
  model TEXT NOT NULL,
  error TEXT,
  input_tokens INTEGER,
  output_tokens INTEGER,
  cache_read_tokens INTEGER,
  cache_write_tokens INTEGER,
  cost_micro_usd INTEGER,
  started_at INTEGER,
  finished_at INTEGER,
  PRIMARY KEY (session_token, reviewer)
);

-- Every email a session started from or produced. A campaign's outcomes can later be tied to one of these.
CREATE TABLE email_versions (
  id TEXT PRIMARY KEY,
  session_token TEXT NOT NULL REFERENCES sessions(token) ON DELETE CASCADE,
  -- 'original', 'council', 'council_test', or a reviewer's ID.
  source TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (session_token, source)
);

-- What the daily limits and the budget count. Deleting a session leaves its run here, with nothing of its content.
CREATE TABLE runs (
  id TEXT PRIMARY KEY,
  -- Made with a salt that is thrown away within two days, so it counts visits and can't be turned back into an address.
  visitor_hash TEXT NOT NULL,
  email_hash TEXT,
  -- Taken from the budget until the run settles; then what its calls really cost is.
  reserved_micro_usd INTEGER NOT NULL,
  spent_micro_usd INTEGER NOT NULL DEFAULT 0,
  settled INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_runs_created ON runs (created_at);

CREATE TABLE daily_salts (
  day TEXT PRIMARY KEY,
  salt TEXT NOT NULL
);

CREATE TABLE leads (
  email TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);

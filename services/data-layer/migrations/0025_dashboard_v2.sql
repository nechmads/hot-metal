-- Dashboard v2 backend gaps (docs/plans/dashboard-v2.md, Phase 2).

-- G2: when a draft was written for the writer (Autopilot or the Agents API)
-- and is waiting for them to look at it. Cleared when they open or edit it,
-- and when it is published. NULL means "nothing new to review".
ALTER TABLE sessions ADD COLUMN ready_at INTEGER;

-- G6: the account-wide default voice, used when neither the story nor its
-- blog has one. Deleting the style clears it (see deleteWritingStyle).
ALTER TABLE users ADD COLUMN default_style_id TEXT;

-- G5: a blog's address is <slug>.hotmetalapp.com and is resolved by slug
-- alone, so two blogs must never share one. Production had no duplicates
-- when this was added (checked 2026-12-05).
CREATE UNIQUE INDEX IF NOT EXISTS idx_publications_slug_unique ON publications(slug);

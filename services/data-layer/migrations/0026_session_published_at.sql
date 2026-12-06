-- When a story first went live (epoch seconds). Set once, by updateSession,
-- when the session gets its first cms_post_id; later edits, re-publishes and
-- deletion (archiving) never change it. The weekly publish quota counts by it,
-- so an update of a live post doesn't use up a slot and deleting a live story
-- doesn't free one. NULL means "never published from Hot Metal": drafts, and
-- sessions opened to edit a post that was already live.
ALTER TABLE sessions ADD COLUMN published_at INTEGER;

-- Backfill. The true first-publish time was never stored, and only the current
-- week's rows can affect a quota check (every check looks at the week from
-- Monday on), so live stories get updated_at: exactly what the quota counted
-- before. Archived rows stay NULL, as the old count ignored them too; we can't
-- tell a deleted publish from a deleted edit session opened on an existing
-- post. The only count that changes is a 'completed' session with no post
-- link, which was never a publish.
UPDATE sessions SET published_at = updated_at
  WHERE cms_post_id IS NOT NULL AND status = 'completed' AND published_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_sessions_publication_published ON sessions(publication_id, published_at);

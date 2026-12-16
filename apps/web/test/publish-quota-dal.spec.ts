import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { reserveMcpGenerationJob } from '../../../services/data-layer/src/domains/mcp-jobs'
import { countCompletedForWeek, countUnpublishedIdeaDraftsForWeek, createSession, getSessionById, updateSession } from '../../../services/data-layer/src/domains/sessions'
import { createSqliteD1 } from './helpers/sqlite-d1'

const migrations = resolve(import.meta.dirname, '../../../services/data-layer/migrations')
const files = readdirSync(migrations)
  .filter((file) => file.endsWith('.sql'))
  .sort()
const migrate = (f: ReturnType<typeof createSqliteD1>, which: (file: string) => boolean) => {
  for (const file of files.filter(which)) f.sql.exec(readFileSync(resolve(migrations, file), 'utf8'))
}
const PUBLISHED_AT = '0026_session_published_at.sql'
// Every quota check in this file looks at "this week" from here; the rows the
// DAL writes are stamped with the real clock, which is later.
const weekStart = Math.floor(Date.now() / 1000) - 3600

describe('weekly publish quota counts first publishes (migration 0026)', () => {
  let f: ReturnType<typeof createSqliteD1>
  const seed = () =>
    f.sql.exec(`
      INSERT INTO users(id,email,name) VALUES ('owner','owner@example.test','Owner');
      INSERT INTO publications(id,user_id,name,slug) VALUES ('pub','owner','Pub','pub'), ('other','owner','Other','other');
    `)
  const story = (id: string, cmsPostId?: string) => createSession(f.db, { id, userId: 'owner', publicationId: 'pub', title: id, cmsPostId })
  const publish = (id: string, postId = `post-${id}`) => updateSession(f.db, id, { status: 'completed', cmsPostId: postId })
  const count = () => countCompletedForWeek(f.db, 'pub', weekStart)

  beforeEach(() => {
    f = createSqliteD1()
  })
  afterEach(() => f.sql.close())

  describe('after the migration', () => {
    beforeEach(() => {
      migrate(f, () => true)
      seed()
    })

    it('counts a first publish and stamps when it went live', async () => {
      await story('draft')
      await story('live')
      expect(await count()).toBe(0)
      const live = await publish('live')
      expect(live?.publishedAt).toBeGreaterThanOrEqual(weekStart)
      expect((await getSessionById(f.db, 'draft'))?.publishedAt).toBeNull()
      expect(await count()).toBe(1)
      expect(await countCompletedForWeek(f.db, 'other', weekStart)).toBe(0)
    })

    it('does not count an update of a post published in an earlier week', async () => {
      await story('old')
      await publish('old')
      f.sql.exec(`UPDATE sessions SET published_at = ${weekStart - 86_400}, updated_at = ${weekStart - 86_400} WHERE id = 'old'`)
      // Update of the live post (publishDraft re-sends status + link), new image, a retitle.
      await publish('old')
      await updateSession(f.db, 'old', { featuredImageUrl: 'https://img.example.test/new.png' })
      await updateSession(f.db, 'old', { title: 'Revised' })
      const row = await getSessionById(f.db, 'old')
      expect(row?.updatedAt).toBeGreaterThanOrEqual(weekStart)
      expect(row?.publishedAt).toBe(weekStart - 86_400)
      expect(await count()).toBe(0)
    })

    it('keeps counting a story published this week after it is deleted', async () => {
      await story('gone')
      await publish('gone')
      await updateSession(f.db, 'gone', { status: 'archived' })
      expect(await count()).toBe(1)
    })

    it('does not count a session opened on a post that was already live', async () => {
      await story('existing', 'post-existing')
      await publish('existing', 'post-existing')
      expect((await getSessionById(f.db, 'existing'))?.publishedAt).toBeNull()
      expect(await count()).toBe(0)
    })

    it('holds MCP job admission to the same rule', async () => {
      const reserve = (id: string) =>
        reserveMcpGenerationJob(f.db, {
          id,
          userId: 'owner',
          publicationId: 'pub',
          requestKey: id,
          fingerprint: id,
          callerJson: '{}',
          commandJson: '{}',
          quotaLimit: 1,
          weekStart,
        })
      await story('old')
      await publish('old')
      f.sql.exec(`UPDATE sessions SET published_at = ${weekStart - 86_400} WHERE id = 'old'`)
      await publish('old')
      expect(await reserve('first')).toMatchObject({ created: true })
      f.sql.exec(`UPDATE mcp_generation_jobs SET state = 'failed' WHERE id = 'first'`)
      await story('gone')
      await publish('gone')
      await updateSession(f.db, 'gone', { status: 'archived' })
      await expect(reserve('second')).rejects.toThrow('GENERATION_QUOTA_EXCEEDED')
    })
  })

  it('backfills live stories so this week counts what it counted before', async () => {
    migrate(f, (file) => file < PUBLISHED_AT)
    seed()
    const before = weekStart - 86_400
    const during = weekStart + 60
    f.sql.exec(`
      INSERT INTO sessions(id,user_id,publication_id,status,cms_post_id,created_at,updated_at) VALUES
        ('live-this-week','owner','pub','completed','p1',${before},${during}),
        ('live-earlier','owner','pub','completed','p2',${before},${before}),
        ('deleted','owner','pub','archived','p3',${during},${during}),
        ('draft','owner','pub','active',NULL,${during},${during}),
        ('marked-done','owner','pub','completed',NULL,${during},${during}),
        ('deleted-draft','owner','pub','archived',NULL,${during},${during});
    `)
    const legacy = f.sql
      .prepare(`SELECT COUNT(*) AS count FROM sessions WHERE publication_id = 'pub' AND status = 'completed' AND updated_at >= ?`)
      .get(weekStart) as { count: number }
    migrate(f, (file) => file === PUBLISHED_AT)
    const published = Object.fromEntries(
      (f.sql.prepare('SELECT id, published_at FROM sessions').all() as { id: string; published_at: number | null }[]).map((row) => [
        row.id,
        row.published_at,
      ]),
    )
    expect(published).toEqual({
      'live-this-week': during,
      'live-earlier': before,
      deleted: null,
      draft: null,
      'marked-done': null,
      'deleted-draft': null,
    })
    // Live stories count exactly as before; a session marked done with no post was never a publish.
    expect(legacy.count).toBe(2)
    expect(await count()).toBe(1)
  })
})

describe("Autopilot's waiting drafts (cadence, not quota)", () => {
  let f: ReturnType<typeof createSqliteD1>
  beforeEach(() => {
    f = createSqliteD1()
    migrate(f, () => true)
    f.sql.exec(`
      INSERT INTO users(id,email,name) VALUES ('owner','owner@example.test','Owner');
      INSERT INTO publications(id,user_id,name,slug) VALUES ('pub','owner','Pub','pub');
      INSERT INTO ideas(id,publication_id,title,angle,summary) VALUES ('idea','pub','Idea','Angle','Summary');
    `)
  })
  afterEach(() => f.sql.close())
  const fromIdea = async (id: string) => {
    await createSession(f.db, { id, userId: 'owner', publicationId: 'pub', title: id, ideaId: 'idea' })
    await updateSession(f.db, id, { currentDraftVersion: 1 })
  }
  const waiting = () => countUnpublishedIdeaDraftsForWeek(f.db, 'pub', weekStart)

  it('counts drafts written from an idea this week until they are published or deleted', async () => {
    await fromIdea('a')
    await fromIdea('b')
    await fromIdea('c')
    expect(await waiting()).toBe(3)
    await updateSession(f.db, 'a', { status: 'completed', cmsPostId: 'post-a' })
    await updateSession(f.db, 'b', { status: 'archived' })
    expect(await waiting()).toBe(1)
    // The published one moved to the quota count instead.
    expect(await countCompletedForWeek(f.db, 'pub', weekStart)).toBe(1)
  })

  it('ignores stories without a draft, stories not from an idea, and earlier weeks', async () => {
    await createSession(f.db, { id: 'empty', userId: 'owner', publicationId: 'pub', title: 'empty', ideaId: 'idea' })
    await createSession(f.db, { id: 'mine', userId: 'owner', publicationId: 'pub', title: 'mine' })
    await updateSession(f.db, 'mine', { currentDraftVersion: 2 })
    await fromIdea('old')
    f.sql.exec(`UPDATE sessions SET created_at = ${weekStart - 86_400} WHERE id = 'old'`)
    expect(await waiting()).toBe(0)
  })
})

import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { listIdeasByPublications } from '../../../services/data-layer/src/domains/ideas'
import { getSessionById, updateSession } from '../../../services/data-layer/src/domains/sessions'
import { getUserById, updateUser } from '../../../services/data-layer/src/domains/users'
import { deleteWritingStyle } from '../../../services/data-layer/src/domains/writing-styles'
import { createSqliteD1 } from './helpers/sqlite-d1'

const migrations = resolve(import.meta.dirname, '../../../services/data-layer/migrations')

describe('dashboard v2 persistence (migration 0025)', () => {
  let f: ReturnType<typeof createSqliteD1>
  beforeEach(() => {
    f = createSqliteD1()
    for (const file of readdirSync(migrations).filter((file) => file.endsWith('.sql')).sort()) {
      f.sql.exec(readFileSync(resolve(migrations, file), 'utf8'))
    }
    f.sql.exec(`
      INSERT INTO users(id,email,name) VALUES ('owner','owner@example.test','Owner');
      INSERT INTO publications(id,user_id,name,slug) VALUES
        ('a','owner','A','blog-a'), ('b','owner','B','blog-b'), ('c','owner','C','blog-c');
      INSERT INTO ideas(id,publication_id,title,angle,summary,status,created_at) VALUES
        ('a-new','a','A new','Angle','Summary','new',300),
        ('b-new','b','B new','Angle','Summary','new',200),
        ('b-old','b','B dismissed','Angle','Summary','dismissed',100),
        ('c-new','c','C new','Angle','Summary','new',400);
      INSERT INTO sessions(id,user_id,publication_id,title) VALUES ('story','owner','a','Story');
      INSERT INTO writing_styles(id,user_id,name,system_prompt,is_prebuilt) VALUES
        ('mine','owner','Mine','Write like me',0);
    `)
  })
  afterEach(() => f.sql.close())

  it('lists ideas across the given blogs only, newest first, with an optional status', async () => {
    expect((await listIdeasByPublications(f.db, ['a', 'b'])).map((i) => i.id)).toEqual([
      'a-new',
      'b-new',
      'b-old',
    ])
    expect((await listIdeasByPublications(f.db, ['a', 'b'], { status: 'new' })).map((i) => i.id)).toEqual([
      'a-new',
      'b-new',
    ])
    expect(await listIdeasByPublications(f.db, [])).toEqual([])
  })

  it('stores and clears when a draft is ready for review', async () => {
    expect((await getSessionById(f.db, 'story'))?.readyAt).toBeNull()
    expect((await updateSession(f.db, 'story', { readyAt: 1_700_000_000 }))?.readyAt).toBe(1_700_000_000)
    // Unrelated updates leave it alone.
    expect((await updateSession(f.db, 'story', { title: 'Renamed' }))?.readyAt).toBe(1_700_000_000)
    expect((await updateSession(f.db, 'story', { readyAt: null }))?.readyAt).toBeNull()
  })

  it('does not count clearing ready as an edit', async () => {
    f.sql.exec(`UPDATE sessions SET ready_at = 50, updated_at = 100 WHERE id = 'story'`)
    expect(await updateSession(f.db, 'story', { readyAt: null })).toMatchObject({ readyAt: null, updatedAt: 100 })
    expect((await updateSession(f.db, 'story', { readyAt: 60 }))?.updatedAt).toBeGreaterThan(100)
  })

  it('moves a story to another blog or to none', async () => {
    expect((await updateSession(f.db, 'story', { publicationId: 'b' }))?.publicationId).toBe('b')
    expect((await updateSession(f.db, 'story', { publicationId: null }))?.publicationId).toBeNull()
  })

  it('stores the account default voice and clears it when the voice is deleted', async () => {
    expect((await getUserById(f.db, 'owner'))?.defaultStyleId).toBeNull()
    expect((await updateUser(f.db, 'owner', { defaultStyleId: 'mine' }))?.defaultStyleId).toBe('mine')
    await deleteWritingStyle(f.db, 'mine')
    expect((await getUserById(f.db, 'owner'))?.defaultStyleId).toBeNull()
  })

  it('refuses a second blog with the same address', () => {
    expect(() =>
      f.sql.exec(`INSERT INTO publications(id,user_id,name,slug) VALUES ('dup','owner','Dup','blog-a')`),
    ).toThrow(/UNIQUE/)
  })
})

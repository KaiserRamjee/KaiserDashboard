import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, afterEach, describe, expect, it } from 'vitest'

const ME = '11111111-1111-1111-1111-111111111111'
const OTHER = '22222222-2222-2222-2222-222222222222'
const TABLES = ['sections', 'items', 'subtasks', 'sessions']
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

let db: PGlite

async function as(role: 'authenticated' | 'anon', uid = '') {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid}', false); set role ${role};`)
}
async function one<T = any>(sql: string, params: unknown[] = []): Promise<T> {
  return (await db.query<T>(sql, params)).rows[0]
}
async function makeItem(name = 'Strang') {
  const section = await one(`insert into sections (name) values ('Books') returning *`)
  return one(`insert into items (section_id, name) values ($1, $2) returning *`, [section.id, name])
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(read('./supabase-stub.sql'))
  await db.exec(read('../supabase/migrations/001_core.sql'))
  await db.exec(`insert into auth.users (id) values ('${ME}'), ('${OTHER}')`)
})
beforeEach(() => as('authenticated', ME))
afterEach(() => db.exec('reset role; truncate sections cascade;'))

describe('security', () => {
  it('has row level security on every public table', async () => {
    await db.exec('reset role')
    const { rows } = await db.query<any>(
      `select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`)
    expect(rows.map((r) => r.relname).sort()).toEqual([...TABLES].sort())
    expect(rows.every((r) => r.relrowsecurity)).toBe(true)
  })

  it('hides and protects my rows from another account', async () => {
    const item = await makeItem()
    await one(`insert into subtasks (item_id, name) values ($1, 'Ch 1') returning *`, [item.id])
    const session = await one('select * from start_timer($1)', [item.id])
    await as('authenticated', OTHER)
    for (const t of TABLES) {
      expect((await db.query(`select * from ${t}`)).rows).toHaveLength(0)
      expect((await db.query(`delete from ${t} returning *`)).rows).toHaveLength(0)
    }
    expect((await db.query(`update items set name = 'x' returning *`)).rows).toHaveLength(0)
    expect((await db.query('select * from stop_timer($1)', [session.id])).rows).toHaveLength(0)
    await db.query('select reorder_items($1)', [[item.id]])
    await expect(db.query('select * from start_timer($1)', [item.id])).rejects.toThrow()
    await expect(db.query(`insert into sections (user_id, name) values ('${ME}', 'x')`)).rejects.toThrow()
    await as('authenticated', ME)
    expect(await one('select name, sort_order from items')).toEqual({ name: 'Strang', sort_order: 0 })
    expect((await one('select ended_at from sessions')).ended_at).toBeNull()
  })

  it('gives signed-out visitors nothing', async () => {
    await as('anon')
    for (const t of TABLES) await expect(db.query(`select * from ${t}`)).rejects.toThrow(/permission denied/)
    await expect(db.query('select stop_timer(gen_random_uuid())')).rejects.toThrow(/permission denied/)
  })
})

describe('stopwatch', () => {
  it('stops the running session when another starts', async () => {
    const [a, b] = [await makeItem('A'), await makeItem('B')]
    const first = await one('select * from start_timer($1)', [a.id])
    await one('select * from start_timer($1)', [b.id])
    const running = (await db.query<any>('select * from sessions where ended_at is null')).rows
    expect(running.map((s) => s.item_id)).toEqual([b.id])
    expect((await one('select ended_at from sessions where id = $1', [first.id])).ended_at).not.toBeNull()
  })

  it('refuses a second running session', async () => {
    const item = await makeItem()
    await one('select * from start_timer($1)', [item.id])
    await expect(db.query('insert into sessions (item_id) values ($1)', [item.id])).rejects.toThrow(/one_running/)
  })

  it('keeps the current session running if the new one is invalid', async () => {
    const item = await makeItem()
    await one('select * from start_timer($1)', [item.id])
    await expect(db.query('select * from start_timer(gen_random_uuid())')).rejects.toThrow()
    expect((await one('select ended_at from sessions')).ended_at).toBeNull()
  })

  it('ignores a stop for a session that already ended', async () => {
    const [a, b] = [await makeItem('A'), await makeItem('B')]
    const first = await one('select * from start_timer($1)', [a.id])
    await one('select * from start_timer($1)', [b.id])
    expect((await db.query('select * from stop_timer($1)', [first.id])).rows).toHaveLength(0)
    expect((await db.query('select * from sessions where ended_at is null')).rows).toHaveLength(1)
  })
})

describe('data rules', () => {
  it('rejects a stop before the start and blank names', async () => {
    const item = await makeItem()
    await expect(db.query(`insert into sessions (item_id, started_at, ended_at)
      values ($1, '2026-01-02', '2026-01-01')`, [item.id])).rejects.toThrow()
    await expect(db.query(`insert into sections (name) values ('  ')`)).rejects.toThrow()
  })

  it('keeps the time when a subtask is deleted', async () => {
    const item = await makeItem()
    const sub = await one(`insert into subtasks (item_id, name) values ($1, 'Ch 1') returning *`, [item.id])
    await one('select * from start_timer($1, $2)', [item.id, sub.id])
    await db.query('delete from subtasks where id = $1', [sub.id])
    expect(await one('select item_id, subtask_id from sessions')).toEqual({ item_id: item.id, subtask_id: null })
  })

  it("rejects another item's subtask", async () => {
    const [a, b] = [await makeItem('A'), await makeItem('B')]
    const sub = await one(`insert into subtasks (item_id, name) values ($1, 'Ch 1') returning *`, [a.id])
    await expect(db.query('select * from start_timer($1, $2)', [b.id, sub.id])).rejects.toThrow()
  })

  it('reorders', async () => {
    const [a, b] = [await makeItem('A'), await makeItem('B')]
    await db.query('select reorder_items($1)', [[b.id, a.id]])
    const { rows } = await db.query<any>('select name from items order by sort_order')
    expect(rows.map((r) => r.name)).toEqual(['B', 'A'])
  })
})

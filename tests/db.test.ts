import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, afterEach, describe, expect, it } from 'vitest'

const ME = '11111111-1111-1111-1111-111111111111'
const OTHER = '22222222-2222-2222-2222-222222222222'
const TABLES = ['sections', 'items', 'subtasks', 'sessions', 'stat_definitions', 'stat_entries', 'settings', 'day_overrides', 'subsections']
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

const HOUR = { started_at: '2026-01-01T10:00:00Z', ended_at: '2026-01-01T11:00:00Z' }
const makeSubsection = (sectionId: string, name: string) =>
  one(`insert into subsections (section_id, name) values ($1, $2) returning *`, [sectionId, name])
const makeStat = (itemId: string, name: string) =>
  one(`insert into stat_definitions (item_id, name) values ($1, $2) returning *`, [itemId, name])
async function save(id: string | null, values: object, stats: object | null = null) {
  const row = await one('select save_session($1, $2, $3) as r', [id, JSON.stringify(values), stats && JSON.stringify(stats)])
  return row.r as { session: any; entries: any[] }
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(read('./supabase-stub.sql'))
  await db.exec(read('../supabase/migrations/001_core.sql'))
  await db.exec(read('../supabase/migrations/002_stats.sql'))
  await db.exec(read('../supabase/migrations/003_day_hours.sql'))
  await db.exec(read('../supabase/migrations/004_subsections.sql'))
  await db.exec(read('../supabase/migrations/005_pomodoro.sql'))
  await db.exec(read('../supabase/migrations/006_general_time.sql'))
  await db.exec(`insert into auth.users (id) values ('${ME}'), ('${OTHER}')`)
})
beforeEach(() => as('authenticated', ME))
afterEach(() => db.exec('reset role; truncate sections, settings, day_overrides cascade;'))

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
    const stat = await makeStat(item.id, 'Pages')
    await save(session.id, {}, { [stat.id]: 5 })
    await makeSubsection(item.section_id, 'Linear Algebra')
    await db.query('insert into settings default values')
    await db.query(`insert into day_overrides (day, wake, sleep) values ('2026-01-01', '09:00', '01:00')`)
    await as('authenticated', OTHER)
    for (const t of TABLES) {
      expect((await db.query(`select * from ${t}`)).rows).toHaveLength(0)
      expect((await db.query(`delete from ${t} returning *`)).rows).toHaveLength(0)
    }
    expect((await db.query(`update items set name = 'x' returning *`)).rows).toHaveLength(0)
    expect((await db.query('select * from stop_timer($1)', [session.id])).rows).toHaveLength(0)
    await db.query('select reorder_items($1)', [[item.id]])
    await expect(db.query('select * from start_timer($1)', [item.id])).rejects.toThrow()
    await expect(save(session.id, { note: 'x' })).rejects.toThrow(/not found/)
    await expect(save(null, { ...HOUR, item_id: item.id })).rejects.toThrow()
    await expect(db.query(`insert into sections (user_id, name) values ('${ME}', 'x')`)).rejects.toThrow()
    await as('authenticated', ME)
    expect(await one('select name, sort_order from items')).toEqual({ name: 'Strang', sort_order: 0 })
    expect((await one('select ended_at from sessions')).ended_at).toBeNull()
  })

  it('gives signed-out visitors nothing', async () => {
    await as('anon')
    for (const t of TABLES) await expect(db.query(`select * from ${t}`)).rejects.toThrow(/permission denied/)
    await expect(db.query('select stop_timer(gen_random_uuid())')).rejects.toThrow(/permission denied/)
    await expect(save(null, {})).rejects.toThrow(/permission denied/)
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

describe('pomodoro', () => {
  const modes = async () => (await db.query<any>('select pomodoro from sessions order by created_at, ended_at nulls last')).rows.map((r) => r.pomodoro)

  it('is off unless asked for', async () => {
    const item = await makeItem()
    const session = await one('select * from start_timer($1)', [item.id])
    expect(session.pomodoro).toBeNull()
    expect((await one('select * from stop_timer($1)', [session.id])).pomodoro).toBeNull()
  })

  it('stops for a break, and starting again ends the break', async () => {
    const item = await makeItem()
    const first = await one('select * from start_timer($1, null, true)', [item.id])
    expect(first.pomodoro).toBe('focus')
    const rest = await one('select * from stop_timer($1, true)', [first.id])
    expect(rest.pomodoro).toBe('break')
    expect(rest.ended_at).not.toBeNull()
    await one('select * from start_timer($1, null, true)', [item.id])
    expect(await modes()).toEqual(['focus', 'focus'])
  })

  it("leaves another account's break alone", async () => {
    const first = await one('select * from start_timer($1, null, true)', [(await makeItem()).id])
    await one('select * from stop_timer($1, true)', [first.id])
    await as('authenticated', OTHER)
    await one('select * from start_timer($1)', [(await makeItem()).id])
    await as('authenticated', ME)
    expect(await modes()).toEqual(['break'])
  })

  it('starts at 25 and 5 minutes and refuses lengths that make no sense', async () => {
    expect(await one('insert into settings default values returning focus_minutes, break_minutes'))
      .toEqual({ focus_minutes: 25, break_minutes: 5 })
    await expect(db.query('update settings set focus_minutes = 0')).rejects.toThrow()
  })
})

describe('general time', () => {
  const general = (section: string, subsection: string | null = null) => one('select * from general_item($1, $2)', [section, subsection])

  it('makes one hidden item for each section and subsection, once', async () => {
    const { section_id } = await makeItem()
    const sub = await makeSubsection(section_id, 'Linear Algebra')
    const [a, b] = [await general(section_id), await general(section_id, sub.id)]
    expect(a).toMatchObject({ name: 'General', general: true, section_id, subsection_id: null })
    expect(b).toMatchObject({ general: true, section_id, subsection_id: sub.id })
    expect((await general(section_id)).id).toBe(a.id)
    expect((await general(section_id, sub.id)).id).toBe(b.id)
    expect((await db.query('select * from items where general')).rows).toHaveLength(2)
    expect((await one('select * from start_timer($1)', [a.id])).item_id).toBe(a.id)
  })

  it("refuses someone else's section, a mismatched subsection, and signed-out visitors", async () => {
    const [x, y] = [await makeItem(), await one(`insert into sections (name) values ('Math') returning *`)]
    const sub = await makeSubsection(y.id, 'Linear Algebra')
    await expect(general(x.section_id, sub.id)).rejects.toThrow()
    await general(y.id)
    await as('authenticated', OTHER)
    await expect(general(x.section_id)).rejects.toThrow()
    await expect(general(y.id)).rejects.toThrow()
    await as('anon')
    await expect(general(x.section_id)).rejects.toThrow(/permission denied/)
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

  it('deletes everything on an item with it, and nothing else', async () => {
    const [gone, kept] = [await makeItem('Mistake'), await makeItem('Strang')]
    for (const item of [gone, kept]) {
      const sub = await one(`insert into subtasks (item_id, name) values ($1, 'Ch 1') returning *`, [item.id])
      const stat = await makeStat(item.id, 'Pages')
      await save(null, { ...HOUR, item_id: item.id, subtask_id: sub.id }, { [stat.id]: 5 })
    }
    await one('select * from start_timer($1)', [gone.id])
    await db.query('delete from items where id = $1', [gone.id])
    for (const t of ['subtasks', 'sessions', 'stat_definitions', 'stat_entries']) {
      expect((await db.query(`select item_id from ${t}`)).rows).toEqual([{ item_id: kept.id }])
    }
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

describe('saving a session with stats', () => {
  it('logs a finished session with its stats', async () => {
    const item = await makeItem()
    const pages = await makeStat(item.id, 'Pages')
    const { session, entries } = await save(null, { ...HOUR, item_id: item.id, note: 'hi' }, { [pages.id]: 12.5 })
    expect(session).toMatchObject({ item_id: item.id, note: 'hi', subtask_id: null })
    expect(entries.map((e) => e.value)).toEqual([12.5])
  })

  it('refuses to log a session without a stop, so it cannot start a stopwatch', async () => {
    const item = await makeItem()
    await expect(save(null, { item_id: item.id, started_at: HOUR.started_at })).rejects.toThrow(/stop time/)
  })

  it('changes only the fields it is given', async () => {
    const item = await makeItem()
    const pages = await makeStat(item.id, 'Pages')
    const first = await save(null, { ...HOUR, item_id: item.id, note: 'keep' }, { [pages.id]: 5 })
    const next = await save(first.session.id, { ended_at: '2026-01-01T12:00:00Z' })
    expect(next.session).toMatchObject({ note: 'keep', started_at: first.session.started_at })
    expect(next.entries).toEqual(first.entries)
  })

  it('updates and clears stats', async () => {
    const item = await makeItem()
    const [a, b] = [await makeStat(item.id, 'Pages'), await makeStat(item.id, 'Problems')]
    const { session } = await save(null, { ...HOUR, item_id: item.id }, { [a.id]: 5, [b.id]: 2 })
    const { entries } = await save(session.id, {}, { [a.id]: 7 })
    expect(entries.map((e) => [e.stat_id, e.value])).toEqual([[a.id, 7]])
  })

  it('moves a session to another item with that item\'s stats', async () => {
    const [a, b] = [await makeItem('A'), await makeItem('B')]
    const [pa, pb] = [await makeStat(a.id, 'Pages'), await makeStat(b.id, 'Pages')]
    const { session } = await save(null, { ...HOUR, item_id: a.id }, { [pa.id]: 5 })
    const moved = await save(session.id, { item_id: b.id }, { [pb.id]: 5 })
    expect(moved.entries.map((e) => [e.item_id, e.stat_id])).toEqual([[b.id, pb.id]])
  })

  it('saves nothing if any part is invalid', async () => {
    const [a, b] = [await makeItem('A'), await makeItem('B')]
    const wrong = await makeStat(b.id, 'Pages')
    const { session } = await save(null, { ...HOUR, item_id: a.id, note: 'before' })
    await expect(save(session.id, { note: 'after' }, { [wrong.id]: 5 })).rejects.toThrow()
    expect((await one('select note from sessions')).note).toBe('before')
  })

  it('removes entries with their session or stat, and refuses duplicate stat names', async () => {
    const item = await makeItem()
    const [a, b] = [await makeStat(item.id, 'Pages'), await makeStat(item.id, 'Problems')]
    const { session } = await save(null, { ...HOUR, item_id: item.id }, { [a.id]: 5, [b.id]: 2 })
    await expect(makeStat(item.id, ' pages')).rejects.toThrow()
    await db.query('delete from stat_definitions where id = $1', [a.id])
    expect((await db.query('select * from stat_entries')).rows).toHaveLength(1)
    await db.query('delete from sessions where id = $1', [session.id])
    expect((await db.query('select * from stat_entries')).rows).toHaveLength(0)
  })
})

it('keeps one usual day, and one override per date', async () => {
  const usual = `insert into settings (wake, sleep) values ('07:00', '23:00')
    on conflict (user_id) do update set wake = excluded.wake, sleep = excluded.sleep`
  await db.query('insert into settings default values')
  await db.query(usual)
  expect((await db.query('select wake, sleep from settings')).rows).toEqual([{ wake: '07:00:00', sleep: '23:00:00' }])
  const day = `insert into day_overrides (day, wake, sleep) values ('2026-01-01', '09:00', '01:00')`
  await db.query(day)
  await expect(db.query(day)).rejects.toThrow()
  await expect(db.query(`update settings set sleep = wake`)).rejects.toThrow()
})

describe('subsections', () => {
  it('moves an item to a subsection of another section, keeping its time', async () => {
    const item = await makeItem()
    const math = await one(`insert into sections (name) values ('Math') returning *`)
    const algebra = await makeSubsection(math.id, 'Linear Algebra')
    await one('select * from start_timer($1)', [item.id])
    await db.query('update items set section_id = $1, subsection_id = $2 where id = $3', [math.id, algebra.id, item.id])
    expect(await one('select section_id, subsection_id from items')).toEqual({ section_id: math.id, subsection_id: algebra.id })
    expect((await db.query('select * from sessions')).rows).toHaveLength(1)
  })

  it("refuses a subsection from a different section", async () => {
    const item = await makeItem()
    const math = await one(`insert into sections (name) values ('Math') returning *`)
    const algebra = await makeSubsection(math.id, 'Linear Algebra')
    await expect(db.query('update items set subsection_id = $1', [algebra.id])).rejects.toThrow()
    expect((await one('select subsection_id from items where id = $1', [item.id])).subsection_id).toBeNull()
  })

  it('reorders', async () => {
    const math = await one(`insert into sections (name) values ('Math') returning *`)
    const [a, b] = [await makeSubsection(math.id, 'A'), await makeSubsection(math.id, 'B')]
    await db.query('select reorder_subsections($1)', [[b.id, a.id]])
    expect((await db.query<any>('select name from subsections order by sort_order')).rows.map((r) => r.name)).toEqual(['B', 'A'])
  })
})

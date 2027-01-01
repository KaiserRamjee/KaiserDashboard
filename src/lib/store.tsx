import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { USUAL_HOURS, type Hours } from './days'
import { archivedAt, byOrder, parseGeneralKey, resolveKey } from './places'
import { currentSession, onBreak, USUAL_LENGTHS, type Lengths } from './pomodoro'
import { statValues } from './stats'
import { supabase } from './supabase'
import type { DayOverride, Item, Session, Settings, StatEntry, TableName, Tables } from './types'

// All data is loaded once and kept in memory. Every change, whether made here
// or on another device, comes back as a row and goes through applyRow.

type Data = { [T in TableName]: Record<string, Tables[T]> }
const EMPTY: Data = {
  sections: {}, subsections: {}, items: {}, subtasks: {}, sessions: {}, stat_definitions: {}, stat_entries: {}, settings: {}, day_overrides: {},
}
const TABLES = Object.keys(EMPTY) as TableName[]
const PAGE = 1000 // Supabase returns at most this many rows per request.

async function fetchTable<T extends TableName>(table: T): Promise<Record<string, Tables[T]>> {
  const rows: Record<string, Tables[T]> = {}
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select('*').order('id').range(from, from + PAGE - 1)
    if (error) throw error
    for (const row of data as Tables[T][]) rows[row.id] = row
    if (data.length < PAGE) return rows
  }
}

export async function fetchAll(): Promise<Data> {
  const rows = await Promise.all(TABLES.map((table) => fetchTable(table)))
  return Object.fromEntries(TABLES.map((table, i) => [table, rows[i]])) as Data
}

function applyRow<T extends TableName>(data: Data, table: T, row: Tables[T]): Data {
  const current = data[table][row.id]
  // Skip a late echo of an older edit.
  if (current && Date.parse(current.updated_at) > Date.parse(row.updated_at)) return data
  return { ...data, [table]: { ...data[table], [row.id]: row } }
}

function removeRow(data: Data, table: TableName, id: string): Data {
  if (!data[table][id]) return data
  const rows = { ...data[table] } as Record<string, unknown>
  delete rows[id]
  const next = { ...data, [table]: rows }
  if (table === 'items') {
    // The database deletes everything on the item too. Match it here.
    const others = <R extends { item_id: string }>(all: Record<string, R>) =>
      Object.fromEntries(Object.entries(all).filter(([, r]) => r.item_id !== id))
    next.subtasks = others(data.subtasks)
    next.sessions = others(data.sessions)
    next.stat_definitions = others(data.stat_definitions)
    next.stat_entries = others(data.stat_entries)
  }
  return next
}

function useStoreValue() {
  const [data, setData] = useState<Data>(EMPTY)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [message, setMessage] = useState<string | null>(null)
  // A session that just ended on this device and has stats or a note to fill in.
  const [finishing, setFinishing] = useState<string | null>(null)
  const latest = useRef(data)
  latest.current = data
  const changes = useRef(0) // Counts row changes, to notice one that lands mid-load.
  const loading = useRef(false)
  const loadAgain = useRef(false)

  const apply = useCallback(<T extends TableName>(table: T, row: Tables[T]) => {
    changes.current++
    setData((d) => applyRow(d, table, row))
  }, [])
  const drop = useCallback((table: TableName, id: string) => {
    changes.current++
    setData((d) => removeRow(d, table, id))
  }, [])

  const load = useCallback(async () => {
    if (loading.current) {
      loadAgain.current = true
      return
    }
    loading.current = true
    try {
      let tries = 0
      let seen: number
      let fresh: Data
      do {
        loadAgain.current = false
        seen = changes.current
        fresh = await fetchAll()
      } while ((seen !== changes.current || loadAgain.current) && ++tries < 4)
      setData(fresh)
      setStatus('ready')
    } catch {
      setStatus((s) => (s === 'ready' ? s : 'failed'))
      setMessage("Couldn't load your data. Check your connection.")
    } finally {
      loading.current = false
    }
  }, [])

  useEffect(() => {
    load()
    const channel = supabase
      .channel('sync')
      .on('postgres_changes', { event: '*', schema: 'public' }, (change) => {
        const table = change.table as TableName
        if (!TABLES.includes(table)) return
        if (change.eventType === 'DELETE') drop(table, (change.old as { id: string }).id)
        else apply(table, change.new as Tables[TableName])
      })
      // Runs on every reconnect too, which catches anything missed while offline.
      .subscribe((s) => { if (s === 'SUBSCRIBED') load() })
    // Phones cut the connection in the background, so catch up on return.
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', load)
    return () => {
      supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', load)
    }
  }, [apply, drop, load])

  const actions = useMemo(() => {
    /** Runs a change. Shows a message and returns null if it fails. */
    async function attempt<R>(run: () => PromiseLike<{ data: unknown; error: unknown }>): Promise<R | null> {
      try {
        const { data, error } = await run()
        if (error) throw error
        return data as R
      } catch (error) {
        const duplicate = (error as { code?: string }).code === '23505'
        setMessage(duplicate ? 'That name is already used here.' : "That didn't save. Check your connection and try again.")
        return null
      }
    }

    /** Asks for an item's stats, or what general time was spent on. */
    function askAbout(session: Session) {
      const { stat_definitions, items } = latest.current
      if (items[session.item_id]?.general || Object.values(stat_definitions).some((d) => d.item_id === session.item_id)) setFinishing(session.id)
    }

    /** The item id for a key from generalKey, making the hidden item if needed. Null if that fails. */
    async function itemFor(key: string): Promise<string | null> {
      const id = resolveKey(latest.current.items, key)
      const place = parseGeneralKey(id)
      if (!place) return id
      const row = await attempt<Item>(() =>
        supabase.rpc('general_item', { p_section: place.section_id, p_subsection: place.subsection_id }).single())
      if (row) apply('items', row)
      return row?.id ?? null
    }

    return {
      itemFor,
      async add<T extends TableName>(table: T, values: Partial<Tables[T]>) {
        const row = await attempt<Tables[T]>(() => supabase.from(table).insert(values as never).select().single())
        if (row) apply(table, row)
        return row
      },
      async update<T extends TableName>(table: T, id: string, values: Partial<Tables[T]>) {
        const row = await attempt<Tables[T]>(() =>
          supabase.from(table).update(values as never).eq('id', id).select().single())
        if (row) apply(table, row)
        return row
      },
      /** Saves the hours for one day, or the usual hours when day is null. */
      async saveHours(day: string | null, hours: Hours) {
        const table = day ? 'day_overrides' : 'settings'
        const row = await attempt<Settings & DayOverride>(() => supabase.from(table)
          .upsert((day ? { day, ...hours } : hours) as never, { onConflict: day ? 'user_id,day' : 'user_id' }).select().single())
        if (row) apply(table, row)
        return row
      },
      /** Saves how long Pomodoro work and breaks are. */
      async saveLengths({ focus, rest }: Lengths) {
        // The database's own starting hours aren't the app's, so a first row needs both.
        const first = Object.keys(latest.current.settings).length ? {} : USUAL_HOURS
        const row = await attempt<Settings>(() => supabase.from('settings')
          .upsert({ ...first, focus_minutes: focus, break_minutes: rest } as never, { onConflict: 'user_id' }).select().single())
        if (row) apply('settings', row)
        return row
      },
      async remove(table: 'items' | 'subtasks' | 'sessions' | 'stat_definitions' | 'day_overrides', id: string) {
        const row = await attempt(() => supabase.from(table).delete().eq('id', id).select())
        if (row) drop(table, id)
        return Boolean(row)
      },
      async reorder(table: 'sections' | 'subsections' | 'items' | 'subtasks', ids: string[]) {
        const position = new Map(ids.map((id, i) => [id, i + 1]))
        changes.current++
        setData((d) => {
          const rows = { ...d[table] } as Record<string, { sort_order: number }>
          for (const [id, n] of position) if (rows[id]) rows[id] = { ...rows[id], sort_order: n }
          return { ...d, [table]: rows }
        })
        const ok = await attempt(async () => {
          const { error } = await supabase.rpc(`reorder_${table}`, { p_ids: ids })
          return { data: true, error }
        })
        if (!ok) load()
      },
      /** Pomodoro carries over when switching items or coming back from a break, until it's stopped. */
      async startTimer(key: string, subtaskId: string | null = null) {
        const itemId = await itemFor(key)
        if (!itemId) return
        // Looked up first, because live syncing can report the switch before the reply arrives.
        const previous = currentSession(Object.values(latest.current.sessions), Date.now())
        const row = await attempt<Session>(() =>
          supabase.rpc('start_timer', { p_item: itemId, p_subtask: subtaskId, p_pomodoro: Boolean(previous?.pomodoro) }).single())
        if (!row) return
        changes.current++
        setData((d) => {
          // The database just stopped whatever was running and ended any break. Match it here.
          const sessions = { ...d.sessions }
          for (const s of Object.values(sessions)) {
            if (!s.ended_at && s.id !== row.id) {
              sessions[s.id] = { ...s, ended_at: row.started_at, updated_at: row.updated_at }
            } else if (onBreak(s)) {
              sessions[s.id] = { ...s, pomodoro: 'focus', updated_at: row.updated_at }
            }
          }
          return applyRow({ ...d, sessions }, 'sessions', row)
        })
        // Going back to the same item after a break isn't the end of working on it.
        if (previous && !(onBreak(previous) && previous.item_id === itemId)) askAbout(previous)
      },
      /** Stops for good, or for a break. Returns false if it couldn't be stopped. */
      async stopTimer(sessionId: string, forBreak = false) {
        const rows = await attempt<Session[]>(() => supabase.rpc('stop_timer', { p_session: sessionId, p_break: forBreak }))
        if (!rows) return false
        if (!rows[0]) load() // Already stopped on another device.
        else {
          apply('sessions', rows[0])
          if (!forBreak) askAbout(rows[0])
        }
        return true
      },
      /** Ends a break without going back to work. Returns false if that didn't save. */
      async endBreak(sessionId: string) {
        const row = await attempt<Session>(() =>
          supabase.from('sessions').update({ pomodoro: 'focus' } as never).eq('id', sessionId).select().single())
        if (!row) return false
        apply('sessions', row)
        askAbout(row)
        return true
      },
      /** Adds a session (null id) or changes one. Null stats leaves its stats alone. */
      async saveSession(id: string | null, values: Partial<Session>, stats: Record<string, number> | null) {
        const saved = await attempt<{ session: Session; entries: StatEntry[] }>(() =>
          supabase.rpc('save_session', { p_id: id, p_values: values, p_stats: stats }))
        if (!saved) return false
        changes.current++
        setData((d) => {
          const others = Object.values(d.stat_entries).filter((e) => e.session_id !== saved.session.id)
          const stat_entries = Object.fromEntries([...others, ...saved.entries].map((e) => [e.id, e]))
          return applyRow({ ...d, stat_entries }, 'sessions', saved.session)
        })
        return true
      },
    }
  }, [apply, drop, load])

  const lists = useMemo(() => {
    return {
      sections: Object.values(data.sections).filter((s) => !s.archived_at).sort(byOrder),
      /** Everything not in the archive. Leaves out the hidden ones for general time. */
      items: Object.values(data.items).filter((i) => !i.general && !archivedAt(data, i)).sort(byOrder),
      subtasks: Object.values(data.subtasks).sort(byOrder),
      /** Newest first. */
      sessions: Object.values(data.sessions).sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at)),
      stats: Object.values(data.stat_definitions).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)),
      statValues: statValues(data.stat_definitions, data.stat_entries, data.sessions),
    }
  }, [data])

  const hours = useMemo(() => {
    const clean = (h: Hours): Hours => ({ wake: h.wake.slice(0, 5), sleep: h.sleep.slice(0, 5) })
    const saved = Object.values(data.settings)[0]
    const usual = saved ? clean(saved) : USUAL_HOURS
    const byDay = new Map(Object.values(data.day_overrides).map((o) => [o.day, { ...clean(o), id: o.id }]))
    return { usual, override: (day: string) => byDay.get(day), on: (day: string): Hours => byDay.get(day) ?? usual }
  }, [data.settings, data.day_overrides])

  const lengths = useMemo((): Lengths => {
    const saved = Object.values(data.settings)[0]
    return { focus: saved?.focus_minutes ?? USUAL_LENGTHS.focus, rest: saved?.break_minutes ?? USUAL_LENGTHS.rest }
  }, [data.settings])

  const running = lists.sessions.find((s) => !s.ended_at) ?? null

  return { data, ...lists, hours, lengths, running, finishing, setFinishing, status, message, setMessage, load, ...actions }
}

type Store = ReturnType<typeof useStoreValue>
const StoreContext = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  return <StoreContext value={useStoreValue()}>{children}</StoreContext>
}

export function useStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore needs StoreProvider')
  return store
}

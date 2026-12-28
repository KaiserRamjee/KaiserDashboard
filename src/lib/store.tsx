import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import type { Session, TableName, Tables } from './types'

// All data is loaded once and kept in memory. Every change, whether made here
// or on another device, comes back as a row and goes through applyRow.

type Data = { [T in TableName]: Record<string, Tables[T]> }
const TABLES: TableName[] = ['sections', 'items', 'subtasks', 'sessions']
const EMPTY: Data = { sections: {}, items: {}, subtasks: {}, sessions: {} }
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
  return { ...data, [table]: rows }
}

function useStoreValue() {
  const [data, setData] = useState<Data>(EMPTY)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [message, setMessage] = useState<string | null>(null)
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
        const [sections, items, subtasks, sessions] = await Promise.all([
          fetchTable('sections'), fetchTable('items'), fetchTable('subtasks'), fetchTable('sessions'),
        ])
        fresh = { sections, items, subtasks, sessions }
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
      } catch {
        setMessage("That didn't save. Check your connection and try again.")
        return null
      }
    }

    return {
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
      async remove(table: 'subtasks' | 'sessions', id: string) {
        const row = await attempt(() => supabase.from(table).delete().eq('id', id).select())
        if (row) drop(table, id)
        return Boolean(row)
      },
      async reorder(table: 'sections' | 'items' | 'subtasks', ids: string[]) {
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
      async startTimer(itemId: string, subtaskId: string | null = null) {
        const row = await attempt<Session>(() =>
          supabase.rpc('start_timer', { p_item: itemId, p_subtask: subtaskId }).single())
        if (!row) return
        changes.current++
        setData((d) => {
          // The database just stopped whatever was running. Match it here.
          const sessions = { ...d.sessions }
          for (const s of Object.values(sessions)) {
            if (!s.ended_at && s.id !== row.id) {
              sessions[s.id] = { ...s, ended_at: row.started_at, updated_at: row.updated_at }
            }
          }
          return applyRow({ ...d, sessions }, 'sessions', row)
        })
      },
      async stopTimer(sessionId: string) {
        const rows = await attempt<Session[]>(() => supabase.rpc('stop_timer', { p_session: sessionId }))
        if (!rows) return
        if (rows[0]) apply('sessions', rows[0])
        else load() // Already stopped on another device.
      },
    }
  }, [apply, drop, load])

  const lists = useMemo(() => {
    const byOrder = (a: { sort_order: number; created_at: string }, b: { sort_order: number; created_at: string }) =>
      a.sort_order - b.sort_order || Date.parse(a.created_at) - Date.parse(b.created_at)
    return {
      sections: Object.values(data.sections).filter((s) => !s.archived_at).sort(byOrder),
      items: Object.values(data.items).filter((i) => !i.archived_at && !data.sections[i.section_id]?.archived_at).sort(byOrder),
      subtasks: Object.values(data.subtasks).sort(byOrder),
      /** Newest first. */
      sessions: Object.values(data.sessions).sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at)),
    }
  }, [data])

  const running = lists.sessions.find((s) => !s.ended_at) ?? null

  return { data, ...lists, running, status, message, setMessage, load, ...actions }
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

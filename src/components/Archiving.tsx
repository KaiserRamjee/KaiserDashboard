import { useState } from 'react'
import { useStore } from '../lib/store'
import { dayOf, formatDayInline } from '../lib/time'

type Table = 'sections' | 'subsections' | 'items'

/** Archiving is undone with one click, so it doesn't ask first. */
export function ArchiveButton({ table, id }: { table: Table; id: string }) {
  const { update } = useStore()
  return (
    <button className="btn btn-quiet" onClick={() => update(table, id, { archived_at: new Date().toISOString() })}>Archive</button>
  )
}

export function RestoreButton({ table, id, name }: { table: Table; id: string; name: string }) {
  const { update } = useStore()
  const [busy, setBusy] = useState(false)
  return (
    <button className="btn btn-quiet" disabled={busy} aria-label={`Restore ${name}`} onClick={async () => {
      setBusy(true)
      await update(table, id, { archived_at: null })
      setBusy(false)
    }}>Restore</button>
  )
}

type NoticeProps = { table: Table; row: { id: string; name: string; archived_at: string | null }; today: string }

export function ArchivedNotice({ table, row, today }: NoticeProps) {
  const day = formatDayInline(dayOf(Date.parse(row.archived_at!)), today)
  return (
    <div className="panel flex items-center justify-between gap-4 py-3 pr-3 pl-4 text-sm">
      <p>{table === 'items' ? 'Archived' : `The ${row.name} ${table.slice(0, -1)} was archived`} {day}</p>
      <RestoreButton table={table} id={row.id} name={row.name} />
    </div>
  )
}

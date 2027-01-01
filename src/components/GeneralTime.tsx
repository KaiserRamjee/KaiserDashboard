import { useItemTotals } from '../lib/hooks'
import { generalKey, type Place } from '../lib/places'
import { useStore } from '../lib/store'
import { formatDuration } from '../lib/time'
import { ArchiveButton } from './Archiving'
import { LogTimeButton } from './LogTimeButton'
import { Sessions } from './Sessions'

/** The line under a section's or subsection's name: its total time, and what can be done with it. */
export function PlaceTotal({ place, now, archived }: { place: Place; now: number; archived: boolean }) {
  const { data } = useStore()
  const totals = useItemTotals(now)
  const total = Object.values(data.items)
    .filter((i) => (place.subsection_id ? i.subsection_id === place.subsection_id : i.section_id === place.section_id))
    .reduce((sum, i) => sum + (totals[i.id] ?? 0), 0)
  return (
    <div className="mt-2 flex min-h-10 items-center justify-between gap-4">
      <p className="text-sm text-muted">{formatDuration(total)} total</p>
      {!archived && (
        <span className="flex gap-2">
          <LogTimeButton itemId={generalKey(data.items, place)} />
          <ArchiveButton table={place.subsection_id ? 'subsections' : 'sections'} id={place.subsection_id ?? place.section_id} />
        </span>
      )}
    </div>
  )
}

/** Time logged on a section or subsection itself. Nothing until there is some. */
export function GeneralTime({ place, now }: { place: Place; now: number }) {
  const { data, sessions } = useStore()
  const id = generalKey(data.items, place)
  const mine = sessions.filter((s) => s.item_id === id)
  if (!mine.length) return null
  return (
    <section>
      <h2 className="heading">General time</h2>
      <Sessions sessions={mine} now={now} />
    </section>
  )
}

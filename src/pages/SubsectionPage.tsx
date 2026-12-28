import { Link, useParams } from 'react-router'
import { ArchiveButton, ArchivedNotice } from '../components/Archiving'
import { ItemList } from '../components/ItemList'
import { useAutosave, useItemTotals, useNow } from '../lib/hooks'
import { useStore } from '../lib/store'
import { dayOf, formatDuration } from '../lib/time'
import type { Section, Subsection } from '../lib/types'
import { NotFound } from './NotFound'

export function SubsectionPage() {
  const { id = '' } = useParams()
  const { data } = useStore()
  const subsection = data.subsections[id]
  const section = subsection && data.sections[subsection.section_id]
  // The key resets the name field when moving between subsections.
  return section ? <SubsectionDetail key={id} section={section} subsection={subsection} /> : <NotFound />
}

function SubsectionDetail({ section, subsection }: { section: Section; subsection: Subsection }) {
  const { data, running, update } = useStore()
  const now = useNow(Boolean(running))
  const today = dayOf(now)
  const totals = useItemTotals(now)
  const total = Object.values(data.items).reduce((sum, i) => sum + (i.subsection_id === subsection.id ? totals[i.id] ?? 0 : 0), 0)
  const name = useAutosave(subsection.name, (v) => update('subsections', subsection.id, { name: v.trim() }), true)
  const archived = section.archived_at || subsection.archived_at

  return (
    <div className="space-y-6">
      <header>
        <Link to={`/section/${section.id}`} className="text-sm text-muted hover:text-text">{section.name}</Link>
        <div className="flex items-center gap-3">
          <input aria-label="Subsection name" maxLength={200} {...name}
            className="-mx-2 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-2xl font-semibold hover:border-line focus:border-line" />
          {!archived && <ArchiveButton table="subsections" id={subsection.id} />}
        </div>
        <p className="mt-1 text-sm text-muted">{formatDuration(total)} total</p>
      </header>
      {section.archived_at ? <ArchivedNotice table="sections" row={section} today={today} />
        : subsection.archived_at && <ArchivedNotice table="subsections" row={subsection} today={today} />}
      <ItemList section={section} subsection={subsection} now={now} />
    </div>
  )
}

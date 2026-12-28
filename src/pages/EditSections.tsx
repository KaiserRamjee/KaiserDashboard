import { AddForm, MoveButtons } from '../components/ui'
import { useAutosave } from '../lib/hooks'
import { useStore } from '../lib/store'
import type { Section } from '../lib/types'

export function EditSections() {
  const { sections, add, reorder } = useStore()
  const ids = sections.map((s) => s.id)
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Edit sections</h1>
      <ul className="space-y-2">
        {sections.map((s) => (
          <li key={s.id} className="flex items-center gap-2">
            <NameField section={s} />
            <MoveButtons ids={ids} id={s.id} name={s.name} onMove={(next) => reorder('sections', next)} />
          </li>
        ))}
      </ul>
      <AddForm label="New section" onAdd={(name) =>
        add('sections', { name, sort_order: Math.max(0, ...sections.map((s) => s.sort_order)) + 1 })} />
    </div>
  )
}

function NameField({ section }: { section: Section }) {
  const { update } = useStore()
  const name = useAutosave(section.name, (v) => update('sections', section.id, { name: v.trim() }), true)
  return <input className="field" aria-label="Section name" maxLength={200} {...name} />
}

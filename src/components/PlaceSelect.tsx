import { byOrder, endOf, placeName } from '../lib/places'
import { useStore } from '../lib/store'
import type { Item } from '../lib/types'

const valueOf = (sectionId: string, subsectionId: string | null) => `${sectionId}/${subsectionId ?? ''}`

/** Moves an item to another section or subsection. Its logged time goes with it. */
export function PlaceSelect({ item }: { item: Item }) {
  const { data, sections, update } = useStore()
  const current = valueOf(item.section_id, item.subsection_id)
  const groups = sections.map((s) => ({
    section: s,
    subsections: Object.values(data.subsections).filter((x) => x.section_id === s.id && !x.archived_at).sort(byOrder),
  }))
  const listed = groups.some((g) => valueOf(g.section.id, null) === current || g.subsections.some((x) => valueOf(g.section.id, x.id) === current))

  function move(value: string) {
    const [section_id, subsection] = value.split('/')
    const subsection_id = subsection || null
    const there = Object.values(data.items).filter((i) => i.section_id === section_id && i.subsection_id === subsection_id)
    update('items', item.id, { section_id, subsection_id, sort_order: endOf(there) })
  }

  return (
    <select className="field" value={current} onChange={(e) => move(e.target.value)}>
      {!listed && <option value={current}>{placeName(data, item)}</option>}
      {groups.flatMap(({ section, subsections }) => [
        <option key={section.id} value={valueOf(section.id, null)}>{section.name}</option>,
        ...subsections.map((x) => <option key={x.id} value={valueOf(section.id, x.id)}>{section.name} › {x.name}</option>),
      ])}
    </select>
  )
}

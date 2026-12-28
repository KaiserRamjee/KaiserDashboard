import { useStore } from '../lib/store'
import { statKey } from '../lib/stats'
import type { StatDefinition } from '../lib/types'

/** What's typed for each stat, by stat name, so values carry over between items that share a stat. */
export type StatText = Record<string, string>

export function useStatText(sessionId: string | null): StatText {
  const { data } = useStore()
  const text: StatText = {}
  for (const e of Object.values(data.stat_entries)) {
    const definition = data.stat_definitions[e.stat_id]
    if (e.session_id === sessionId && definition) text[statKey(definition.name)] = String(e.value)
  }
  return text
}

/** The typed values by stat id. Blank ones are left out. */
export function readStats(definitions: StatDefinition[], text: StatText): Record<string, number> {
  const values: Record<string, number> = {}
  for (const d of definitions) {
    const typed = text[statKey(d.name)]?.trim()
    if (typed && Number.isFinite(Number(typed))) values[d.id] = Number(typed)
  }
  return values
}

type Props = { definitions: StatDefinition[]; text: StatText; onChange: (text: StatText) => void }

export function StatFields({ definitions, text, onChange }: Props) {
  return definitions.map((d) => (
    <label key={d.id} className="block text-sm">
      <span className="mb-1 block text-muted">{d.name}{d.unit && ` (${d.unit})`}</span>
      <input type="number" inputMode="decimal" step="any" className="field" value={text[statKey(d.name)] ?? ''}
        onChange={(e) => onChange({ ...text, [statKey(d.name)]: e.target.value })} />
    </label>
  ))
}

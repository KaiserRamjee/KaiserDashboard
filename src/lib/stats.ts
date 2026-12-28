import type { Session, StatDefinition, StatEntry } from './types'

type Rows<T> = Record<string, T>

/** The current value of every stat that has entries, by stat id. */
export function statValues(definitions: Rows<StatDefinition>, entries: Rows<StatEntry>, sessions: Rows<Session>) {
  const values: Record<string, number> = {}
  const newest: Record<string, number> = {}
  for (const entry of Object.values(entries)) {
    const definition = definitions[entry.stat_id]
    const session = sessions[entry.session_id]
    if (!definition || !session) continue
    if (definition.mode === 'sum') {
      values[definition.id] = (values[definition.id] ?? 0) + entry.value
    } else {
      // The latest value is the one from the most recent session, not the last one typed in.
      const at = Date.parse(session.started_at)
      if (!(newest[definition.id] >= at)) {
        newest[definition.id] = at
        values[definition.id] = entry.value
      }
    }
  }
  return values
}

const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })

export const formatStat = (value: number, unit: string) => `${numberFormat.format(value)}${unit ? ` ${unit}` : ''}`

/** Names are matched this way when a session moves to an item with the same stat. */
export const statKey = (name: string) => name.trim().toLowerCase()

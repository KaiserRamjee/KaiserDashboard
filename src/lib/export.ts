import { fetchAll } from './store'
import { dayOf } from './time'

/** Downloads everything in the database, including the archive, as one JSON file. */
export async function exportData() {
  const all = await fetchAll()
  const tables = Object.fromEntries(Object.entries(all).map(([name, rows]) => [name, Object.values(rows)]))
  const file = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), ...tables }, null, 2)], { type: 'application/json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = `kaiserdashboard-export-${dayOf(Date.now())}.json`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

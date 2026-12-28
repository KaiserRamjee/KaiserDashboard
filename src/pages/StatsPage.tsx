import { Fragment, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Calendar } from '../components/Calendar'
import { HoursDialog } from '../components/HoursDialog'
import { Icon } from '../components/Icon'
import { Info } from '../components/Info'
import { formatShare, Pie, type Slice } from '../components/Pie'
import { Sessions } from '../components/Sessions'
import { Empty } from '../components/ui'
import { sectionColors, UNLOGGED_COLOR } from '../lib/colors'
import { firstDay, logByDay, rangeDays, summarize, type Range } from '../lib/days'
import { useNow } from '../lib/hooks'
import { useStore } from '../lib/store'
import { addDays, dayOf, durationOnDay, formatDay, formatDuration, formatMonth, formatShortDay, formatTimeOfDay } from '../lib/time'

const RANGES: Record<Range, string> = { day: 'Day', week: 'Week', month: 'Month', all: 'All time' }

export function StatsPage() {
  const { data, sessions, hours } = useStore()
  const now = useNow(false)
  const today = dayOf(now)
  const [params, setParams] = useSearchParams()
  const [active, setActive] = useState<string | null>(null)
  const [editing, setEditing] = useState<'day' | 'usual' | null>(null)

  // The range and date live in the address, so back and refresh keep your place.
  const range = (params.get('range') ?? 'day') in RANGES ? (params.get('range') as Range | null) ?? 'day' : 'day'
  const asked = params.get('date') ?? ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked)) && asked <= today ? asked : today
  const go = (range: Range, date: string) => {
    setActive(null)
    setParams(date === today ? { range } : { range, date }, { replace: true })
  }

  const log = useMemo(() => logByDay(sessions, data.items, now), [sessions, data.items, now])
  const colors = useMemo(() => sectionColors(data.sections), [data.sections])
  const [from, to] = rangeDays(range, date, firstDay(log) ?? today, today)
  const summary = useMemo(() => summarize(log, from, to, hours.on, now), [log, from, to, hours, now])

  // Each section's total, plus a line for each of its subsections with time.
  const sectionTimes = new Map<string, number>()
  const parts: Record<string, { id: string; name: string; ms: number }[]> = {}
  for (const [group, ms] of summary.groups) {
    const subsection = data.subsections[group]
    const id = subsection?.section_id ?? group
    sectionTimes.set(id, (sectionTimes.get(id) ?? 0) + ms)
    ;(parts[id] ??= []).push({ id: group, name: subsection?.name ?? 'Not in a subsection', ms })
  }

  const slices: Slice[] = [...colors].flatMap(([id, color]) => {
    const ms = sectionTimes.get(id)
    return ms ? [{ id, name: data.sections[id].name, ms, color }] : []
  })
  const biggestFirst = [...slices].sort((a, b) => b.ms - a.ms)
  if (summary.unlogged > 0) {
    const unlogged = { id: 'unlogged', name: 'Unlogged', ms: summary.unlogged, color: UNLOGGED_COLOR }
    slices.push(unlogged)
    biggestFirst.push(unlogged)
  }
  const whole = summary.logged + summary.unlogged

  const title = range === 'day' ? formatDay(date, today)
    : range === 'week' ? `${formatShortDay(from)} to ${formatShortDay(to)}`
    : range === 'month' ? formatMonth(from)
    : `Since ${formatDay(from, today)}`
  const dayHours = hours.on(date)
  const daySessions = range === 'day' ? sessions.filter((s) => durationOnDay(s, date, now) > 0) : []

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Stats</h1>
        <button className="btn btn-quiet" onClick={() => setEditing('usual')}>Usual hours</button>
      </div>

      <section>
        <h2 className="heading">Last 12 months</h2>
        <Calendar log={log} today={today} selected={range === 'day' ? date : null} onSelect={(day) => go('day', day)} />
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Range" className="flex rounded-lg border border-line p-0.5">
            {(Object.keys(RANGES) as Range[]).map((r) => (
              <button key={r} aria-pressed={r === range} onClick={() => go(r, date)}
                className={`min-h-9 rounded-md px-3 text-sm ${r === range ? 'bg-accent text-white' : 'text-muted hover:text-text'}`}>{RANGES[r]}</button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            {range !== 'all' && <button className="icon-btn" aria-label={`Previous ${range}`} onClick={() => go(range, addDays(from, -1))}><Icon name="left" /></button>}
            <h2 className="min-w-32 text-center font-medium">{title}</h2>
            {range !== 'all' && <button className="icon-btn" aria-label={`Next ${range}`} disabled={to >= today} onClick={() => go(range, addDays(to, 1))}><Icon name="right" /></button>}
          </div>
        </div>

        <div className="panel p-5">
          <p className="text-sm text-muted">Logged</p>
          <p className="text-4xl font-semibold tabular-nums">{formatDuration(summary.logged)}</p>
          {whole > 0 ? (
            <div className="mt-5 grid items-center gap-6 sm:grid-cols-[15rem_1fr]">
              <Pie slices={slices} active={active} onActive={setActive} />
              <table className="w-full text-sm">
                <thead className="sr-only"><tr><th>Section</th><th>Time</th><th>Share</th></tr></thead>
                <tbody>{biggestFirst.map((s) => (
                  <Fragment key={s.id}>
                  <tr onPointerEnter={() => setActive(s.id)} onPointerLeave={() => setActive(null)}
                    className={`h-10 border-b border-line last:border-0 ${active === s.id ? 'bg-raised' : ''}`}>
                    <td className="max-w-0 w-full pl-1">
                      <span className="flex items-center gap-2.5">
                        <span className="size-3 shrink-0 rounded-[3px]" style={{ background: s.color }} />
                        <span className="truncate">{s.name}</span>
                        {s.id === 'unlogged' && (
                          <Info label="What is unlogged time?">
                            <p>The hours you were awake minus everything you logged. Work outside those hours counts as logged too.</p>
                            <p>It starts from your first logged day, and today only counts up to now.</p>
                          </Info>
                        )}
                      </span>
                    </td>
                    <td className="px-3 text-right whitespace-nowrap tabular-nums">{formatDuration(s.ms)}</td>
                    <td className="pr-1 text-right text-muted tabular-nums">{formatShare(s.ms, whole)}</td>
                  </tr>
                  {/* Only worth splitting up when some of it is in a subsection. */}
                  {parts[s.id]?.some((p) => p.id !== s.id) && parts[s.id].sort((a, b) => b.ms - a.ms).map((p) => (
                    <tr key={p.id} className="h-8 border-b border-line text-muted last:border-0">
                      <td className="w-full max-w-0 truncate pl-[1.65rem]">{p.name}</td>
                      <td className="px-3 text-right whitespace-nowrap tabular-nums">{formatDuration(p.ms)}</td>
                      <td className="pr-1 text-right tabular-nums">{formatShare(p.ms, whole)}</td>
                    </tr>
                  ))}
                  </Fragment>
                ))}</tbody>
              </table>
            </div>
          ) : <p className="mt-2 text-sm text-muted">Nothing logged yet.</p>}
        </div>

        {range === 'day' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm text-muted">
                Awake {formatTimeOfDay(dayHours.wake)} to {formatTimeOfDay(dayHours.sleep)}{!hours.override(date) && ' (usual)'}
              </p>
              <button className="btn btn-quiet shrink-0" onClick={() => setEditing('day')}>Change hours</button>
            </div>
            <div>
              <h2 className="heading">Sessions</h2>
              {daySessions.length ? <Sessions sessions={daySessions} now={now} showItem onDay={date} /> : <Empty>No sessions on this day.</Empty>}
            </div>
          </>
        )}
      </section>

      {editing && <HoursDialog day={editing === 'day' ? date : null} today={today} onClose={() => setEditing(null)} />}
    </div>
  )
}

import ICAL from 'ical.js'

const DAY = 86_400_000
const EASTERN = 'America/New_York'

/** The moment a clock in a time zone shows this time. */
function momentIn(zone, t) {
  const wall = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second)
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  })
  const offsetAt = (ms) => {
    const p = Object.fromEntries(format.formatToParts(ms).map((x) => [x.type, +x.value]))
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms
  }
  const guess = wall - offsetAt(wall)
  return wall - offsetAt(guess)
}

/** All-day times stay as YYYY-MM-DD. The rest become exact moments. */
function plain(t) {
  if (t.isDate) return t.toString()
  // A time with no zone means whatever the clock says, and here that's Eastern.
  const ms = t.zone === ICAL.Timezone.localTimezone ? momentIn(EASTERN, t) : t.toUnixTime() * 1000
  return new Date(ms).toISOString()
}

/**
 * Reads a calendar file and lists what happens from one day to another,
 * including each repeat of a repeating event. It keeps a day extra on both
 * sides, because the days here are Eastern and the file can use any time zone.
 */
export function eventsBetween(text, from, to) {
  const first = Date.parse(from) - DAY
  const last = Date.parse(to) + 2 * DAY
  const list = []

  function add(event, start, end) {
    if (event.component.getFirstPropertyValue('status') === 'CANCELLED') return
    const e = { start: plain(start), end: plain(end) }
    if (Date.parse(e.end) < first || Date.parse(e.start) >= last) return
    list.push({
      id: `${event.uid} ${e.start}`,
      title: event.summary?.trim() || '(No title)',
      location: event.location?.trim() || '',
      allDay: start.isDate,
      ...e,
    })
  }

  const all = new ICAL.Component(ICAL.parse(text)).getAllSubcomponents('vevent')
  // Single repeats that were moved or changed, by the event they came from.
  const changed = Map.groupBy(all.filter((c) => c.hasProperty('recurrence-id')), (c) => c.getFirstPropertyValue('uid'))

  for (const component of all) {
    // One unreadable event shouldn't hide the others.
    try {
      const isChange = component.hasProperty('recurrence-id')
      const event = new ICAL.Event(component, { exceptions: isChange ? [] : changed.get(component.getFirstPropertyValue('uid')) ?? [] })
      if (isChange || !event.isRecurring()) {
        add(event, event.startDate, event.endDate)
        continue
      }
      const length = event.duration.toSeconds() * 1000
      const repeats = event.iterator()
      for (let t; (t = repeats.next());) {
        const roughly = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute)
        if (roughly > last + DAY) break
        if (roughly + length < first - DAY) continue
        const { item, startDate, endDate } = event.getOccurrenceDetails(t)
        if (item === event) add(event, startDate, endDate) // A changed repeat is added on its own.
      }
    } catch (error) {
      console.error('Skipped an event that could not be read:', error.name)
    }
  }
  return list.sort((a, b) => a.start.localeCompare(b.start))
}

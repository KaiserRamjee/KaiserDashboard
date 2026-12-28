import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// @ts-ignore plain JavaScript, because it runs on the server
import { GET } from '../api/calendar.js'
// @ts-ignore
import { eventsBetween } from '../server/ics.js'

const ZONE = `BEGIN:VTIMEZONE
TZID:America/New_York
BEGIN:DAYLIGHT
TZOFFSETFROM:-0500
TZOFFSETTO:-0400
TZNAME:EDT
DTSTART:19700308T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:-0400
TZOFFSETTO:-0500
TZNAME:EST
DTSTART:19701101T020000
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU
END:STANDARD
END:VTIMEZONE`
const NY = ';TZID=America/New_York'
const file = (...events: string[]) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', ZONE, ...events.map((e, i) => `BEGIN:VEVENT\n${e.includes('UID:') ? '' : `UID:e${i}\n`}${e}\nEND:VEVENT`), 'END:VCALENDAR']
    .join('\n').replaceAll('\n', '\r\n')
const starts = (text: string, from: string, to: string) => eventsBetween(text, from, to).map((e: any) => e.start)

describe('reading the calendar', () => {
  it('reads a timed event, its text, and its place', () => {
    const text = file(`DTSTART${NY}:20261228T150000\nDTEND${NY}:20261228T163000\nSUMMARY:Dentist\\, then a very\n  long title\nLOCATION:Main St`)
    expect(eventsBetween(text, '2026-12-28', '2026-12-28')).toEqual([{
      id: 'e0 2026-12-28T20:00:00.000Z', title: 'Dentist, then a very long title', location: 'Main St', allDay: false,
      start: '2026-12-28T20:00:00.000Z', end: '2026-12-28T21:30:00.000Z',
    }])
  })
  it('reads UTC times, and times with no zone as Eastern', () => {
    expect(starts(file('DTSTART:20261228T200000Z\nDTEND:20261228T210000Z', 'DTSTART:20260728T150000\nDTEND:20260728T160000'), '2026-12-28', '2026-12-28')).toEqual(['2026-12-28T20:00:00.000Z'])
    expect(starts(file('DTSTART:20260728T150000\nDTEND:20260728T160000'), '2026-07-28', '2026-07-28')).toEqual(['2026-07-28T19:00:00.000Z'])
  })
  it('keeps all-day events as days', () => {
    const text = file('DTSTART;VALUE=DATE:20261224\nDTEND;VALUE=DATE:20261229\nSUMMARY:Trip', 'DTSTART;VALUE=DATE:20261228')
    expect(eventsBetween(text, '2026-12-28', '2026-12-28')).toMatchObject([
      { title: 'Trip', allDay: true, start: '2026-12-24', end: '2026-12-29' },
      { title: '(No title)', allDay: true, start: '2026-12-28', end: '2026-12-29' },
    ])
  })
  it('repeats at the same Eastern time across a clock change, even years later', () => {
    const text = file(`DTSTART${NY}:20150105T090000\nDTEND${NY}:20150105T100000\nRRULE:FREQ=DAILY`)
    expect(starts(text, '2026-03-07', '2026-03-08').slice(1, 3)).toEqual(['2026-03-07T14:00:00.000Z', '2026-03-08T13:00:00.000Z'])
  })
  it('skips deleted repeats, and stops when the repeating does', () => {
    const text = file(`DTSTART${NY}:20261201T180000\nDTEND${NY}:20261201T190000\nRRULE:FREQ=WEEKLY;UNTIL=20261223T045959Z\nEXDATE${NY}:20261215T180000`)
    expect(starts(text, '2026-12-01', '2027-01-10').map((s: string) => s.slice(0, 10))).toEqual(['2026-12-01', '2026-12-08', '2026-12-22'])
  })
  it('moves a changed repeat, even into another week, and drops a cancelled one', () => {
    const text = file(
      `UID:w\nDTSTART${NY}:20261201T180000\nDTEND${NY}:20261201T190000\nSUMMARY:Class\nRRULE:FREQ=WEEKLY`,
      `UID:w\nRECURRENCE-ID${NY}:20270119T180000\nDTSTART${NY}:20261230T120000\nDTEND${NY}:20261230T130000\nSUMMARY:Class (moved)`,
      `UID:w\nRECURRENCE-ID${NY}:20261229T180000\nDTSTART${NY}:20261229T180000\nDTEND${NY}:20261229T190000\nSTATUS:CANCELLED`)
    expect(eventsBetween(text, '2026-12-27', '2027-01-02').map((e: any) => [e.title, e.start])).toEqual([['Class (moved)', '2026-12-30T17:00:00.000Z']])
    expect(starts(text, '2027-01-19', '2027-01-19')).toEqual([])
  })
  it('still shows the rest when one event is broken', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(starts(file('SUMMARY:No start', 'DTSTART:20261228T200000Z\nDTEND:20261228T210000Z'), '2026-12-28', '2026-12-28')).toHaveLength(1)
  })
})

describe('who can see it', () => {
  const link = (n: string) => `https://calendar.google.com/calendar/ical/me/private-${n}/basic.ics`
  let asked: string[]
  let google: () => Response
  beforeEach(() => {
    asked = []
    google = () => new Response(file('DTSTART:20261228T200000Z\nDTEND:20261228T210000Z\nSUMMARY:Dentist'))
    vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'key')
    vi.stubGlobal('fetch', async (url: string, init: any) => {
      asked.push(url)
      return url.startsWith('https://db.test') ? new Response('{}', { status: init.headers.authorization === 'Bearer mine' ? 200 : 403 }) : google()
    })
  })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })
  const ask = async (token: string | null, query = 'from=2026-12-28&to=2026-12-29') => {
    const r = await GET(new Request('https://site.test/api/calendar?' + query, { headers: token ? { authorization: token } : {} }))
    return { status: r.status, body: await r.json(), cache: r.headers.get('cache-control') }
  }

  it('refuses anyone not signed in, without touching the calendar', async () => {
    vi.stubEnv('GOOGLE_CALENDAR_ICS_URL', link('a'))
    for (const token of [null, 'mine', 'Bearer fake']) expect((await ask(token)).status).toBe(401)
    expect(asked.some((u) => u.includes('google'))).toBe(false)
  })
  it('gives me my events, and never lets them be cached', async () => {
    vi.stubEnv('GOOGLE_CALENDAR_ICS_URL', ` ${link('b')}\n`)
    expect(await ask('Bearer mine')).toMatchObject({ status: 200, cache: 'private, no-store', body: { connected: true, events: [{ title: 'Dentist' }] } })
  })
  it('says when nothing is connected yet', async () => {
    vi.stubEnv('GOOGLE_CALENDAR_ICS_URL', '')
    expect((await ask('Bearer mine')).body).toEqual({ connected: false, events: [] })
  })
  it('refuses bad dates', async () => {
    for (const q of ['', 'from=2026-12-28&to=x', 'from=2026-12-28&to=2026-12-01', 'from=2020-01-01&to=2026-12-01']) expect((await ask('Bearer mine', q)).status).toBe(400)
  })
  it('never shows or logs the secret link when something fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    google = () => new Response('Not found', { status: 404 })
    for (const l of [link('c'), 'https://evil.test/private-c']) {
      vi.stubEnv('GOOGLE_CALENDAR_ICS_URL', l)
      const r = await ask('Bearer mine')
      expect(r.status).toBe(502)
      expect(JSON.stringify([r.body, log.mock.calls])).not.toContain('private-c')
    }
    expect(asked).not.toContain('https://evil.test/private-c')
  })
})

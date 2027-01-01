import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { currentSession } from './pomodoro'
import { useStore } from './store'
import { duration } from './time'

/** The current time, refreshed every second while something is running. */
export function useNow(fast: boolean): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), fast ? 1000 : 15_000)
    return () => clearInterval(id)
  }, [fast])
  return now
}

/** What the stopwatch is showing, running or on a break, and the current time. */
export function useCurrent() {
  const { sessions } = useStore()
  const now = useNow(currentSession(sessions, Date.now()) !== null)
  return { current: currentSession(sessions, now), now }
}

/** Whether the window is wide enough for the menu to stay open beside the page. */
export function useWide(): boolean {
  const query = '(min-width: 768px)'
  const [wide, setWide] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const media = matchMedia(query)
    const onChange = () => setWide(media.matches)
    onChange()
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])
  return wide
}

/** All time logged on each item, by item id. */
export function useItemTotals(now: number): Record<string, number> {
  const { sessions } = useStore()
  return useMemo(() => {
    const totals: Record<string, number> = {}
    for (const s of sessions) totals[s.item_id] = (totals[s.item_id] ?? 0) + duration(s, now)
    return totals
  }, [sessions, now])
}

/**
 * Text that saves itself shortly after typing stops, and right away on blur or
 * when leaving the page. While there are unsaved edits, changes from other
 * devices don't replace what's being typed.
 */
export function useAutosave(saved: string, save: (value: string) => Promise<unknown>, required = false) {
  const [draft, setDraft] = useState<string | null>(null)
  const latest = useRef({ draft, saved, save })
  latest.current = { draft, saved, save }
  const timer = useRef<number>(undefined)

  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    const { draft, saved, save } = latest.current
    if (draft === null) return
    if (draft === saved || (required && !draft.trim())) return setDraft(null)
    const ok = await save(draft)
    // Keep the draft if saving failed or more was typed in the meantime.
    if (ok) setDraft((d) => (d === draft ? null : d))
  }, [required])

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      flush()
    }
  }, [flush])

  return {
    value: draft ?? saved,
    onChange: (e: { target: { value: string } }) => {
      setDraft(e.target.value)
      clearTimeout(timer.current)
      // A required field waits for blur, so clearing it to retype isn't undone.
      if (!required) timer.current = window.setTimeout(flush, 800)
    },
    onBlur: flush,
  }
}

/** An on/off choice remembered on this device. Off until it's turned on. */
export function useRemembered(key: string): [boolean, (on: boolean) => void] {
  const read = () => {
    try { return localStorage.getItem(key) === 'on' } catch { return false }
  }
  const [state, setState] = useState(() => ({ key, on: read() }))
  // A different key, such as another section's, has its own choice.
  if (state.key !== key) setState({ key, on: read() })
  return [state.on, (on) => {
    setState({ key, on })
    try { on ? localStorage.setItem(key, 'on') : localStorage.removeItem(key) } catch { /* Still works until the page closes. */ }
  }]
}

/** Keeps the screen from dimming or locking while this is showing, where the browser can. */
export function useScreenOn() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    let done = false
    async function hold() {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return
      try {
        const next = await navigator.wakeLock?.request('screen')
        if (done) next?.release()
        else lock = next
      } catch { /* Low battery can refuse it. The screen just dims as usual. */ }
    }
    hold()
    // The browser lets go whenever the tab is hidden.
    document.addEventListener('visibilitychange', hold)
    return () => {
      done = true
      document.removeEventListener('visibilitychange', hold)
      lock?.release()
    }
  }, [])
}

/** Hides the browser's own bars. Leaves full screen when the component goes away. */
export function useFullscreen() {
  const [on, setOn] = useState(() => Boolean(document.fullscreenElement))
  useEffect(() => {
    const onChange = () => setOn(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    }
  }, [])
  return {
    available: Boolean(document.fullscreenEnabled),
    on,
    toggle: () => { (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}) },
  }
}

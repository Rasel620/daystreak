import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  AppData, Attempt, DAY_MS, Language, QUOTES, RANKS, STRINGS, ThemeChoice, durationLabel,
  loadData, nextRank, parseBackup, randomQuoteIndex, rankForDays,
  saveData, uid, wholeDays,
} from './lib'

type View = 'counter' | 'rank' | 'history' | 'settings'

/** One layer of in-app navigation that owns one pushed history entry. */
type NavLayer =
  | { kind: 'view'; view: View }
  | { kind: 'dismiss'; id: string }

/** History helpers handed to sub-views so their dialogs join the back stack. */
interface LayerNav {
  pushDismiss: (id: string, close: () => void) => void
  replaceDismiss: (oldId: string, newId: string, close: () => void) => void
  navBack: () => void
}

function Gear({ size = 19 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09c0 .68.4 1.3 1 1.51.61.22 1.3.1 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.22.61.83 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.68 0-1.3.4-1.51 1z" />
    </svg>
  )
}

function ResetIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  )
}

function StarIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.6l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.3l-5.1 2.7L8 13.4 3.8 9.5l5.7-.7L12 3.6z" />
    </svg>
  )
}

function HistoryIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
      <path d="M12 7v5l3.5 2" />
    </svg>
  )
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad2 = (n: number) => String(n).padStart(2, '0')

/** "21 Sep 2026 01:19" — dd Mon yyyy hh:mm (24h), as in the reference History. */
function formatHistoryDateTime(ts: number): string {
  const d = new Date(ts)
  return `${pad2(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export default function App() {
  const [data, setData] = useState<AppData>(() => loadData())
  const [view, setView] = useState<View>('counter')
  const [now, setNow] = useState(() => Date.now())
  const [showRelapse, setShowRelapse] = useState(false)
  const [showBackdate, setShowBackdate] = useState(false)
  // Motivational quote: a random one is picked on load and again each time
  // the user returns to the counter view. It never repeats back-to-back and
  // never changes while the counter is on screen.
  const [quoteIdx, setQuoteIdx] = useState(() => randomQuoteIndex(-1))
  const prevViewRef = useRef<View>('counter')
  useEffect(() => {
    const prev = prevViewRef.current
    prevViewRef.current = view
    if (view === 'counter' && prev !== 'counter') setQuoteIdx((p) => randomQuoteIndex(p))
  }, [view])
  const update = (next: AppData) => { setData(next); saveData(next) }

  // ---- History-API navigation --------------------------------------------
  // The layer stack mirrors the history entries pushed above the base entry:
  //   base (ds 0)  = counter view, nothing open -> back exits the app
  //   view layer   = rank / history / settings is showing
  //   dismiss layer = a dialog is open (relapse sheet, backdate form, note
  //                   editor, inline confirmation)
  // The Android hardware back button steps back through WebView history, so
  // each press fires popstate and closes exactly the topmost layer. In-app
  // back arrows and dialog buttons call history.back() too, so React state
  // and the history stack can never drift apart.
  const stackRef = useRef<NavLayer[]>([])
  const closersRef = useRef(new Map<string, () => void>())

  const closeTopLayer = useCallback(() => {
    const top = stackRef.current.pop()
    if (!top) return
    if (top.kind === 'dismiss') {
      const close = closersRef.current.get(top.id)
      closersRef.current.delete(top.id)
      close?.()
    } else {
      setView('counter')
    }
  }, [])

  useEffect(() => {
    window.history.replaceState({ ds: 0 }, '')
    const onPop = (e: PopStateEvent) => {
      const st = (e.state ?? {}) as { ds?: number; view?: View }
      const target = typeof st.ds === 'number' ? st.ds : 0
      while (stackRef.current.length > target) closeTopLayer()
      if (stackRef.current.length < target && st.view) {
        // Browser "forward" back into a sub-view entry: restore that view.
        stackRef.current.push({ kind: 'view', view: st.view })
        setView(st.view)
      } else if (stackRef.current.length < target) {
        // Browser "forward" landed on a former dialog entry. Dialogs are
        // not restored, so step back over the phantom entry to the one
        // matching the live stack — otherwise the next back press would
        // land on it and close nothing (a zero-step press). The Android
        // app has no forward navigation, so this is browser-only hygiene.
        window.history.go(stackRef.current.length - target)
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [closeTopLayer])

  const goView = (v: View) => {
    stackRef.current.push({ kind: 'view', view: v })
    window.history.pushState({ ds: stackRef.current.length, view: v }, '')
    setView(v)
  }

  const pushDismiss = (id: string, close: () => void) => {
    closersRef.current.set(id, close)
    stackRef.current.push({ kind: 'dismiss', id })
    window.history.pushState({ ds: stackRef.current.length }, '')
  }

  // Re-label the history layer owned by one dialog as another dialog's,
  // without touching the browser history (used when one inline editor is
  // swapped for another, or an editor gives way to a confirmation).
  const replaceDismiss = (oldId: string, newId: string, close: () => void) => {
    const layer = stackRef.current.find((l) => l.kind === 'dismiss' && l.id === oldId)
    if (!layer || layer.kind !== 'dismiss') return
    closersRef.current.delete(oldId)
    closersRef.current.set(newId, close)
    layer.id = newId
  }

  const navBack = () => {
    if (stackRef.current.length > 0) window.history.back()
  }

  const exitToRoot = () => {
    const d = stackRef.current.length
    if (d > 0) window.history.go(-d)
  }

  // Close a dismiss layer from code rather than via popstate: pop it off the
  // stack and run its closer, then step the browser history back to match —
  // the resulting popstate finds the stack already at the target depth and
  // closes nothing further.
  const consumeDismiss = (id: string) => {
    const top = stackRef.current[stackRef.current.length - 1]
    if (!top || top.kind !== 'dismiss' || top.id !== id) return
    stackRef.current.pop()
    const close = closersRef.current.get(id)
    closersRef.current.delete(id)
    close?.()
    window.history.back()
  }

  // Turn the top dismiss layer into a view layer in place, keeping the same
  // history depth (relapse confirm: the sheet closes and History opens).
  const transformTopDismissToView = (id: string, v: View): boolean => {
    const top = stackRef.current[stackRef.current.length - 1]
    if (!top || top.kind !== 'dismiss' || top.id !== id) return false
    stackRef.current[stackRef.current.length - 1] = { kind: 'view', view: v }
    closersRef.current.delete(id)
    window.history.replaceState({ ds: stackRef.current.length, view: v }, '')
    setView(v)
    return true
  }

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  // Theme: explicit choice overrides the system theme.
  useEffect(() => {
    const apply = () => {
      const dark = data.settings.theme === 'dark' ||
        (data.settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [data.settings.theme])

  const elapsed = data.currentStart !== null ? Math.max(0, now - data.currentStart) : 0
  const days = wholeDays(elapsed)
  const upcoming = nextRank(days)
  const hms = {
    h: Math.floor((elapsed % DAY_MS) / 3_600_000),
    m: Math.floor((elapsed % 3_600_000) / 60_000),
    s: Math.floor((elapsed % 60_000) / 1000),
  }
  const timerText = `${pad2(hms.h)}:${pad2(hms.m)}:${pad2(hms.s)}`
  // Overall progress toward the next rank threshold (not just within the tier).
  const ringProgress = upcoming
    ? Math.min(1, days / upcoming.days)
    : 1

  const stats = useMemo(() => {
    const attemptDays = data.attempts.map((a) => a.endedAt - a.startedAt)
    const longest = Math.max(0, ...attemptDays, elapsed)
    const totalClean = data.attempts.reduce((sum, a) => sum + wholeDays(a.endedAt - a.startedAt), 0) + days
    return { longest, totalAttempts: data.attempts.length + (data.currentStart !== null ? 1 : 0), totalClean }
  }, [data, elapsed, days])

  const quote = QUOTES[quoteIdx]
  const active = data.currentStart !== null
  const lang: Language = data.settings.language
  const s = STRINGS[lang]

  const startStreak = (startTs: number) => {
    update({ ...data, currentStart: startTs })
    // Starting from the backdate form consumes its history layer.
    if (showBackdate) consumeDismiss('backdate')
  }

  const relapse = (note: string) => {
    if (data.currentStart === null) return
    const attempt: Attempt = { id: uid(), startedAt: data.currentStart, endedAt: Date.now(), note: note.trim() }
    update({ ...data, currentStart: null, attempts: [attempt, ...data.attempts] })
    setShowRelapse(false)
    // The sheet's history layer becomes the History view's layer in place.
    if (!transformTopDismissToView('relapse', 'history')) setView('history')
  }

  const RING_R = 90
  const RING_C = 2 * Math.PI * RING_R

  return (
    <div className="pt-safe pb-safe mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 sm:max-w-lg">
      {view === 'counter' && (
        <div className="flex w-full flex-1 flex-col">
          <header className="flex items-center justify-between">
            <span className="text-[22px] font-medium tracking-wide">DayStreak</span>
            <button
              onClick={() => goView('settings')}
              aria-label={s.settings}
              className="flex h-10 w-10 items-center justify-center rounded-md border"
              style={{ borderColor: 'var(--muted)' }}
            >
              <Gear />
            </button>
          </header>

          {/* Middle group: centred vertically in the space between the
              header and the bottom nav, so tall screens get no dead void
              (my-auto margins collapse to 0 when space is tight). */}
          <div className="my-auto flex flex-col">
          {data.settings.habitName && (
            <p className="mt-2 text-center text-[13px] text-muted">{s.breaking(data.settings.habitName)}</p>
          )}

          {/* Ring + edge reset tab */}
          <div className="relative mt-2">
            <div className="relative mx-auto w-[min(320px,82vw,34dvh)]">
              <svg className="h-auto w-full" viewBox="0 0 200 200">
                <circle cx="100" cy="100" r={RING_R} fill="none" stroke="var(--track)" strokeWidth="8" />
                <circle
                  cx="100" cy="100" r={RING_R} fill="none" stroke="var(--ring)" strokeWidth="8"
                  strokeDasharray={RING_C}
                  strokeDashoffset={RING_C * (1 - ringProgress)}
                  transform="rotate(-90 100 100)"
                  style={{ transition: 'stroke-dashoffset 1s linear' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="lnum font-serif text-[clamp(2.5rem,12vw,3.25rem)] font-bold leading-none">
                  {s.counterDays(days)}
                </span>
                <span className="mt-3 text-lg tabular-nums text-muted">{timerText}</span>
              </div>
            </div>

            {active && (
              <button
                onClick={() => { setShowRelapse(true); pushDismiss('relapse', () => setShowRelapse(false)) }}
                aria-label={s.resetCounter}
                className="absolute -right-4 top-1/2 flex h-14 w-[68px] -translate-y-1/2 items-center justify-center rounded-l-full"
                style={{ background: 'var(--red)', color: '#1f2a37' }}
              >
                <ResetIcon />
              </button>
            )}
          </div>

          {!active && (
            <div className="mx-auto mt-3 w-full max-w-[320px] text-center">
              <button
                onClick={() => startStreak(Date.now())}
                className="w-full rounded-full py-3.5 font-semibold text-white"
                style={{ background: 'var(--accent)' }}
              >
                {s.startMyStreak}
              </button>
              <button
                onClick={() => {
                  if (showBackdate) navBack()
                  else { setShowBackdate(true); pushDismiss('backdate', () => setShowBackdate(false)) }
                }}
                className="mt-1 w-full py-2.5 text-sm text-muted"
              >
                {s.orStartEarlier}
              </button>
              {showBackdate && <BackdateForm onStart={startStreak} lang={lang} />}
            </div>
          )}

          {/* Quote */}
          {data.settings.showQuotes && (
            <figure className="mx-auto mt-2 max-w-sm px-2 text-center">
              <blockquote className="font-serif text-[17px] italic leading-relaxed">“{quote.text}”</blockquote>
              {quote.author && <figcaption className="mt-2 text-sm text-muted">- {quote.author}</figcaption>}
            </figure>
          )}
          </div>

          {/* Bottom navigation pills */}
          <nav className="flex gap-4 pt-4">
            <button
              onClick={() => goView('rank')}
              className="flex flex-1 items-center justify-center gap-2.5 rounded-full py-5 text-[15px] font-medium"
              style={{ background: 'var(--pill)', boxShadow: 'var(--shadow)' }}
            >
              <StarIcon /> {s.myRank}
            </button>
            <button
              onClick={() => goView('history')}
              className="flex flex-1 items-center justify-center gap-2.5 rounded-full py-5 text-[15px] font-medium"
              style={{ background: 'var(--pill)', boxShadow: 'var(--shadow)' }}
            >
              <HistoryIcon /> {s.history}
            </button>
          </nav>
        </div>
      )}

      {view === 'rank' && <RankView days={days} active={active} onBack={navBack} lang={lang} />}
      {view === 'history' && (
        <HistoryView
          data={data}
          lang={lang}
          stats={stats}
          onBack={navBack}
          onChange={update}
          onStart={navBack}
          pushDismiss={pushDismiss}
          replaceDismiss={replaceDismiss}
          navBack={navBack}
        />
      )}
      {view === 'settings' && (
        <SettingsView
          data={data}
          lang={lang}
          onBack={navBack}
          onChange={update}
          pushDismiss={pushDismiss}
          navBack={navBack}
          exitToRoot={exitToRoot}
        />
      )}

      {showRelapse && <RelapseModal onCancel={navBack} onConfirm={relapse} lang={lang} />}
    </div>
  )
}

function BackdateForm({ onStart, lang }: { onStart: (ts: number) => void; lang: Language }) {
  const [value, setValue] = useState('')
  const s = STRINGS[lang]
  return (
    <div className="surface-muted mt-4 rounded-2xl p-4 text-left">
      <label className="text-xs text-muted">{s.whenDidYouStart}</label>
      <input
        type="datetime-local"
        value={value}
        max={new Date().toISOString().slice(0, 16)}
        onChange={(e) => setValue(e.target.value)}
        className="mt-1.5 w-full rounded-xl border border-theme px-3 py-2.5 text-sm outline-none"
        style={{ background: 'var(--surface)', color: 'var(--text)' }}
      />
      <button
        disabled={!value}
        onClick={() => { const ts = new Date(value).getTime(); if (!Number.isNaN(ts) && ts <= Date.now()) onStart(ts) }}
        className="mt-3 w-full rounded-full py-2.5 text-sm font-semibold text-white disabled:opacity-40"
        style={{ background: 'var(--accent)' }}
      >
        {s.startFromThisDate}
      </button>
    </div>
  )
}

function RelapseModal({ onCancel, onConfirm, lang }: { onCancel: () => void; onConfirm: (note: string) => void; lang: Language }) {
  const [note, setNote] = useState('')
  const s = STRINGS[lang]
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6" onClick={onCancel}>
      <div
        className="w-full max-w-[340px] p-6"
        style={{ background: 'var(--panel)', borderRadius: '24px', boxShadow: 'var(--shadow)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-[22px] font-normal">{s.reset}</h2>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={s.resetNotePlaceholder}
          className="mt-5 w-full rounded-lg border border-theme px-3.5 py-3 text-[15px] outline-none"
          style={{ background: 'transparent', color: 'var(--text)' }}
        />
        <div className="mt-5 flex items-center justify-end gap-1">
          <button
            onClick={onCancel}
            className="rounded-md px-4 py-2.5 text-[15px]"
            style={{ color: 'var(--text)' }}
          >
            {s.cancel}
          </button>
          <button
            onClick={() => onConfirm(note)}
            className="rounded-md px-4 py-2.5 text-[15px]"
            style={{ color: 'var(--text)' }}
          >
            {s.reset}
          </button>
        </div>
      </div>
    </div>
  )
}

function DotsIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="5" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="12" cy="19" r="1.8" />
    </svg>
  )
}

function BackIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5" />
      <path d="M12 19l-7-7 7-7" />
    </svg>
  )
}

function SubHeader({ title, onBack, rightAction, lang }: { title: string; onBack: () => void; rightAction?: ReactNode; lang: Language }) {
  return (
    <header className="mb-5 flex items-center gap-1.5">
      <button
        onClick={onBack}
        aria-label={STRINGS[lang].back}
        className="-ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
      >
        <BackIcon />
      </button>
      <h1 className="text-2xl font-medium">{title}</h1>
      {rightAction && <div className="ml-auto">{rightAction}</div>}
    </header>
  )
}

function RankView({ days, active, onBack, lang }: { days: number; active: boolean; onBack: () => void; lang: Language }) {
  const current = rankForDays(days)
  const s = STRINGS[lang]
  return (
    <div>
      <SubHeader title={s.myRank} onBack={onBack} lang={lang} />
      <div className="flex flex-col gap-3">
        {RANKS.map((r) => {
          const achieved = days >= r.days
          const isCurrent = r.name === current.name
          return (
            <div
              key={r.name}
              className="rounded-[20px] px-4 py-5 text-center"
              style={{
                background: 'var(--rank-card)',
                border: isCurrent ? '2px solid #22c55e' : '2px solid transparent',
              }}
            >
              <div
                className="font-serif text-[22px] font-bold leading-tight"
                style={isCurrent ? { color: 'var(--orange)' } : undefined}
              >
                {r.name}
              </div>
              <div className="mx-auto mt-2.5 h-px w-3/5" style={{ background: 'var(--border)' }} />
              <div className="mt-2.5 text-sm text-muted">
                {r.days === 0 ? (isCurrent && active ? s.currentRank : s.startYourStreak) : s.reachDays(r.days)}
                {!achieved && r.days > 0 && s.daysAway(r.days - days)}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

interface Stats {
  longest: number
  totalAttempts: number
  totalClean: number
}

function HistoryView({ data, lang, stats, onBack, onChange, onStart, pushDismiss, replaceDismiss, navBack }: { data: AppData; lang: Language; stats: Stats; onBack: () => void; onChange: (d: AppData) => void; onStart: () => void } & LayerNav) {
  const s = STRINGS[lang]
  const [confirmClear, setConfirmClear] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const longestMs = data.attempts.reduce((max, a) => Math.max(max, a.endedAt - a.startedAt), 0)

  const setNote = (id: string, note: string) =>
    onChange({ ...data, attempts: data.attempts.map((a) => (a.id === id ? { ...a, note } : a)) })

  // One note editor at a time; it owns a history layer so the phone's back
  // button cancels editing before it leaves History. Switching straight to
  // another note re-labels the same layer instead of stacking a new one.
  const beginEdit = (id: string) => {
    if (editingId === id) return
    if (editingId) replaceDismiss(`note:${editingId}`, `note:${id}`, () => setEditingId(null))
    else pushDismiss(`note:${id}`, () => setEditingId(null))
    setEditingId(id)
  }

  // The header ⋮ menu owns a history layer, so the phone's back button (or a
  // tap outside) closes the menu before anything else — exactly one step.
  const toggleMenu = () => {
    if (menuOpen) {
      navBack()
    } else {
      setMenuOpen(true)
      pushDismiss('history-menu', () => setMenuOpen(false))
    }
  }

  // Choosing "Clear history" hands the menu's history layer over to the
  // confirmation (same pattern as the note editor -> confirmation swap), so
  // one back press on the confirmation lands back in History, menu closed.
  const chooseClear = () => {
    setMenuOpen(false)
    setConfirmClear(true)
    replaceDismiss('history-menu', 'history-clear', () => setConfirmClear(false))
  }

  const remove = (id: string) => {
    // If this attempt's note editor is open, consume its history layer too.
    if (editingId === id) { setEditingId(null); navBack() }
    // If the clear-all confirmation is open and this was the last attempt,
    // its card unmounts with the list — consume its history layer as well.
    else if (confirmClear && data.attempts.length === 1) navBack()
    onChange({ ...data, attempts: data.attempts.filter((a) => a.id !== id) })
  }

  return (
    <div>
      <SubHeader
        title={s.history}
        onBack={onBack}
        lang={lang}
        rightAction={data.attempts.length > 0 ? (
          <div className="relative">
            <button
              onClick={toggleMenu}
              aria-label={s.historyOptions}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full"
            >
              <DotsIcon />
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={navBack} />
                <div
                  className="absolute right-0 top-full z-50 mt-1 min-w-[180px] rounded-2xl border border-theme py-1.5"
                  style={{ background: 'var(--panel)', boxShadow: 'var(--shadow)' }}
                  role="menu"
                >
                  <button
                    onClick={chooseClear}
                    className="block w-full px-4 py-2.5 text-left text-[15px]"
                    role="menuitem"
                  >
                    {s.clearHistory}
                  </button>
                </div>
              </>
            )}
          </div>
        ) : undefined}
      />

      <p className="mb-5 text-center text-sm text-muted">
        {s.statsLine(wholeDays(stats.longest), stats.totalAttempts, stats.totalClean)}
      </p>

      {data.attempts.length === 0 ? (
        <div className="p-8 text-center">
          <div className="surface-muted mx-auto flex h-20 w-20 items-center justify-center rounded-full text-muted">
            <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M12 7v5l3.5 2" /></svg>
          </div>
          <p className="mt-4 text-lg font-semibold">{s.noAttemptsTitle}</p>
          <p className="mt-1 text-sm text-muted">{s.noAttemptsBody}</p>
          <button
            onClick={onStart}
            className="mt-5 rounded-full px-6 py-3 font-semibold text-white"
            style={{ background: 'var(--accent)' }}
          >
            {s.startYourStreak}
          </button>
        </div>
      ) : (
        <>
          <div className="-mx-4">
            {data.attempts.map((a) => {
              const ms = a.endedAt - a.startedAt
              const isLongest = ms === longestMs && ms > 0
              return (
                <article
                  key={a.id}
                  className="border-b px-5 py-4"
                  style={{ background: 'var(--panel)', borderColor: 'var(--border)' }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className="lnum font-serif text-[22px] font-bold leading-tight"
                      style={isLongest ? { color: 'var(--orange)' } : undefined}
                    >
                      {durationLabel(ms, lang)}
                    </div>
                    <button onClick={() => remove(a.id)} aria-label={s.deleteAttempt} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7" /></svg>
                    </button>
                  </div>
                  <div className="mt-1 text-[13px] text-muted min-[420px]:text-sm">
                    {formatHistoryDateTime(a.startedAt)} --&gt; {formatHistoryDateTime(a.endedAt)}
                  </div>
                  <NoteEditor
                    note={a.note}
                    lang={lang}
                    editing={editingId === a.id}
                    onBeginEdit={() => beginEdit(a.id)}
                    onSave={(note) => setNote(a.id, note)}
                    onEndEdit={navBack}
                  />
                </article>
              )
            })}
          </div>
        </>
      )}

      {confirmClear && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6" onClick={navBack}>
          <div
            className="w-full max-w-[340px] p-6"
            style={{ background: 'var(--panel)', borderRadius: '24px', boxShadow: 'var(--shadow)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-[22px] font-normal">{s.clearAllTitle}</h2>
            <p className="mt-3 text-sm text-muted">{s.clearAllBody}</p>
            <div className="mt-5 flex items-center justify-end gap-1">
              <button
                onClick={navBack}
                className="rounded-md px-4 py-2.5 text-[15px]"
                style={{ color: 'var(--text)' }}
              >
                {s.no}
              </button>
              <button
                onClick={() => { onChange({ ...data, attempts: [] }); navBack() }}
                className="rounded-md px-4 py-2.5 text-[15px]"
                style={{ color: 'var(--text)' }}
              >
                {s.yes}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function NoteEditor({ note, lang, editing, onBeginEdit, onSave, onEndEdit }: { note: string; lang: Language; editing: boolean; onBeginEdit: () => void; onSave: (note: string) => void; onEndEdit: () => void }) {
  const [draft, setDraft] = useState(note)
  const s = STRINGS[lang]
  if (!editing) {
    return note ? (
      <button onClick={() => { setDraft(note); onBeginEdit() }} className="mt-2 flex w-full items-center justify-between gap-3 py-1 text-left">
        <span className="flex-1 text-[15px] text-muted">{note}</span>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted" aria-label={s.editNote}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" /></svg>
        </span>
      </button>
    ) : (
      <button onClick={() => { setDraft(''); onBeginEdit() }} className="mt-1 py-2.5 text-sm font-medium" style={{ color: 'var(--accent)' }}>
        {s.addNote}
      </button>
    )
  }
  return (
    <div className="mt-2">
      <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} autoFocus placeholder={s.notePlaceholder}
        className="surface-muted w-full rounded-xl border border-theme px-3 py-2.5 text-sm outline-none" />
      <div className="mt-2 flex gap-2">
        <button onClick={() => { onSave(draft.trim()); onEndEdit() }} className="rounded-full px-5 py-2.5 text-sm font-semibold text-white" style={{ background: 'var(--accent)' }}>{s.save}</button>
        <button onClick={onEndEdit} className="surface-muted rounded-full px-5 py-2.5 text-sm font-medium">{s.cancel}</button>
      </div>
    </div>
  )
}

function Segmented<T extends string>({ value, options, onPick }: { value: T; options: { value: T; label: string }[]; onPick: (v: T) => void }) {
  return (
    <div className="surface-muted flex shrink-0 rounded-full p-1">
      {options.map((o) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            onClick={() => onPick(o.value)}
            className="flex min-h-10 items-center rounded-full px-2.5 text-[13px] font-medium min-[400px]:px-3"
            style={selected
              ? { background: 'var(--surface)', color: 'var(--text)', boxShadow: 'var(--shadow)' }
              : { color: 'var(--muted)' }}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

function SettingsView({ data, lang, onBack, onChange, pushDismiss, navBack, exitToRoot }: { data: AppData; lang: Language; onBack: () => void; onChange: (d: AppData) => void; exitToRoot: () => void } & Omit<LayerNav, 'replaceDismiss'>) {
  const s = STRINGS[lang]
  const [habit, setHabit] = useState(data.settings.habitName)
  const habitTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [habitSaved, setHabitSaved] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Restore-from-backup: a chosen file is parsed and validated first; the
  // parsed data only replaces the live data after the confirmation dialog
  // (a dismiss layer, so the phone's back button cancels it — one step).
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [pendingRestore, setPendingRestore] = useState<AppData | null>(null)
  const [restoreMsg, setRestoreMsg] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null)

  const setSettings = (patch: Partial<AppData['settings']>) =>
    onChange({ ...data, settings: { ...data.settings, ...patch } })

  const onHabitChange = (value: string) => {
    setHabit(value)
    setHabitSaved(false)
    if (habitTimer.current) clearTimeout(habitTimer.current)
    if (savedTimer.current) clearTimeout(savedTimer.current)
    habitTimer.current = setTimeout(() => {
      setSettings({ habitName: value.trim() })
      setHabitSaved(true)
      savedTimer.current = setTimeout(() => setHabitSaved(false), 2000)
    }, 400)
  }

  const exportData = () => {
    const payload = {
      app: 'DayStreak — Streak Counter',
      exportedAt: new Date().toISOString(),
      currentStart: data.currentStart ? new Date(data.currentStart).toISOString() : null,
      attempts: data.attempts.map((a) => ({
        startedAt: new Date(a.startedAt).toISOString(),
        endedAt: new Date(a.endedAt).toISOString(),
        days: wholeDays(a.endedAt - a.startedAt),
        note: a.note,
      })),
      settings: data.settings,
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'daystreak-data.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  const showRestoreMsg = (kind: 'error' | 'ok', text: string) => {
    setRestoreMsg({ kind, text })
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current)
    feedbackTimer.current = setTimeout(() => setRestoreMsg(null), 3500)
  }

  const onBackupFile = async (file: File) => {
    try {
      const text = typeof file.text === 'function'
        ? await file.text()
        : await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result ?? ''))
            reader.onerror = () => reject(reader.error)
            reader.readAsText(file)
          })
      const parsed = parseBackup(JSON.parse(text))
      if (!parsed) {
        showRestoreMsg('error', s.restoreError)
        return
      }
      setRestoreMsg(null)
      setPendingRestore(parsed)
      pushDismiss('settings-restore', () => setPendingRestore(null))
    } catch {
      showRestoreMsg('error', s.restoreError)
    }
  }

  const applyRestore = () => {
    if (!pendingRestore) return
    const restored = pendingRestore
    // A habit-name autosave still in flight must not overwrite the backup,
    // and the input must show the restored habit name afterwards.
    if (habitTimer.current) clearTimeout(habitTimer.current)
    if (savedTimer.current) clearTimeout(savedTimer.current)
    setHabitSaved(false)
    setHabit(restored.settings.habitName)
    onChange(restored)
    // Pop the confirmation's history layer; its closer clears pendingRestore.
    navBack()
    showRestoreMsg('ok', STRINGS[restored.settings.language].restoreSuccess)
  }

  const deleteAll = () => {
    onChange({ currentStart: null, attempts: [], settings: { habitName: '', theme: data.settings.theme, showQuotes: true, language: data.settings.language } })
    setHabit('')
    // One history jump back to the base entry; popstate reconciliation
    // closes the confirmation layer and then the Settings view layer.
    exitToRoot()
  }

  const sectionLabel = (text: string) => (
    <h2 className="px-1 text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: 'var(--muted)' }}>
      {text}
    </h2>
  )
  const cardStyle: CSSProperties = {
    background: 'var(--panel)',
    border: '1px solid var(--border)',
    borderRadius: '24px',
  }

  return (
    <div>
      <SubHeader title={s.settings} onBack={onBack} lang={lang} />

      <section>
        {sectionLabel(s.habitSection)}
        <div className="mt-2 p-5" style={cardStyle}>
          <label className="text-sm font-semibold" htmlFor="habit-name">{s.habitName}</label>
          <p className="mt-0.5 text-xs text-muted">{s.habitHelp}</p>
          <input
            id="habit-name"
            value={habit}
            onChange={(e) => onHabitChange(e.target.value)}
            placeholder={s.habitPlaceholder}
            className="surface-muted mt-3 w-full rounded-xl border border-theme px-3 py-2.5 text-sm outline-none"
          />
          {habitSaved && <p className="mt-2 text-xs font-semibold" style={{ color: 'var(--accent)' }}>{s.saved}</p>}
        </div>
      </section>

      <section className="mt-5">
        {sectionLabel(s.appearanceSection)}
        <div className="mt-2 p-5" style={cardStyle}>
          <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-x-3 gap-y-2 py-1.5">
            <span className="min-w-0 text-sm font-semibold">{s.theme}</span>
            <Segmented
              value={data.settings.theme}
              onPick={(v) => setSettings({ theme: v })}
              options={[
                { value: 'system', label: s.themeSystem },
                { value: 'light', label: s.themeLight },
                { value: 'dark', label: s.themeDark },
              ]}
            />
          </div>
          <div className="border-t" style={{ borderColor: 'var(--border)' }} />
          <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-x-3 gap-y-2 py-1.5">
            <span className="min-w-0 text-sm font-semibold">{s.language}</span>
            <Segmented
              value={data.settings.language}
              onPick={(v) => setSettings({ language: v })}
              options={[
                { value: 'en', label: 'English' },
                { value: 'bn', label: 'বাংলা' },
              ]}
            />
          </div>
          <div className="border-t" style={{ borderColor: 'var(--border)' }} />
          <div className="flex min-h-[52px] items-center justify-between gap-x-3 py-1.5">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold">{s.quoteToggle}</div>
              <div className="text-xs text-muted">{s.quoteToggleHelp}</div>
            </div>
            <button
              role="switch"
              aria-checked={data.settings.showQuotes}
              aria-label={s.quoteToggle}
              onClick={() => setSettings({ showQuotes: !data.settings.showQuotes })}
              className="flex h-10 w-14 shrink-0 items-center justify-center"
            >
              <span
                className="relative h-7 w-12 shrink-0 rounded-full transition"
                style={{ background: data.settings.showQuotes ? 'var(--accent)' : '#9ca3af' }}
              >
                <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${data.settings.showQuotes ? 'left-[22px]' : 'left-0.5'}`} />
              </span>
            </button>
          </div>
        </div>
      </section>

      <section className="mt-5">
        {sectionLabel(s.yourDataSection)}
        <div className="mt-2 p-5" style={cardStyle}>
          <p className="text-xs text-muted">{s.yourDataHelp}</p>
          <button onClick={exportData} className="surface-muted mt-3 w-full rounded-full py-3 text-sm font-semibold">
            {s.exportData}
          </button>
          <button onClick={() => fileInputRef.current?.click()} className="surface-muted mt-2.5 w-full rounded-full py-3 text-sm font-semibold">
            {s.restoreData}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              // Reset the input so picking the same file again re-triggers.
              e.target.value = ''
              if (file) void onBackupFile(file)
            }}
          />
          {restoreMsg && (
            <p
              className="mt-2 text-xs font-semibold"
              style={{ color: restoreMsg.kind === 'error' ? 'var(--red)' : 'var(--accent)' }}
            >
              {restoreMsg.text}
            </p>
          )}
        </div>
      </section>

      <section className="mt-5">
        {sectionLabel(s.dangerSection)}
        <div className="mt-2 p-5" style={cardStyle}>
          {confirmDelete ? (
            <div className="rounded-xl border border-red-300 p-3">
              <p className="text-sm font-medium">{s.deleteConfirmBody}</p>
              <div className="mt-3 flex gap-2">
                <button onClick={deleteAll} className="flex-1 rounded-full bg-[#e5484d] px-2 py-2.5 text-sm font-semibold text-white">{s.deleteConfirmYes}</button>
                <button onClick={navBack} className="surface-muted flex-1 rounded-full px-2 py-2.5 text-sm font-semibold">{s.cancel}</button>
              </div>
            </div>
          ) : (
            <button onClick={() => { setConfirmDelete(true); pushDismiss('settings-delete', () => setConfirmDelete(false)) }} className="w-full rounded-full py-3 text-sm font-semibold" style={{ color: 'var(--red)' }}>
              {s.deleteAll}
            </button>
          )}
        </div>
      </section>

      <section className="mt-5">
        {sectionLabel(s.aboutSection)}
        <div className="mt-2 p-5 text-center" style={cardStyle}>
          <div className="font-serif text-xl font-bold">DayStreak — Streak Counter</div>
          <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
            {s.aboutTagline}
          </p>
          <p className="mt-2 text-xs text-muted">{s.version('1.0.0')}</p>
        </div>
      </section>

      {pendingRestore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6" onClick={navBack}>
          <div
            className="w-full max-w-[340px] p-6"
            style={{ background: 'var(--panel)', borderRadius: '24px', boxShadow: 'var(--shadow)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-[22px] font-normal">{s.restoreTitle}</h2>
            <p className="mt-3 text-sm text-muted">{s.restoreBody}</p>
            <div className="mt-5 flex items-center justify-end gap-1">
              <button
                onClick={navBack}
                className="rounded-md px-4 py-2.5 text-[15px]"
                style={{ color: 'var(--text)' }}
              >
                {s.no}
              </button>
              <button
                onClick={applyRestore}
                className="rounded-md px-4 py-2.5 text-[15px]"
                style={{ color: 'var(--text)' }}
              >
                {s.yes}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

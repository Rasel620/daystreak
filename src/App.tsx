import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AppData, Attempt, DAY_MS, RANKS, ThemeChoice, durationLabel,
  loadData, nextRank, quoteOfTheDay, rankForDays,
  saveData, uid, wholeDays,
} from './lib'

type View = 'counter' | 'rank' | 'history' | 'settings'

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
  const update = (next: AppData) => { setData(next); saveData(next) }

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

  const quote = quoteOfTheDay(new Date(now))
  const active = data.currentStart !== null

  const startStreak = (startTs: number) => {
    update({ ...data, currentStart: startTs })
    setShowBackdate(false)
  }

  const relapse = (note: string) => {
    if (data.currentStart === null) return
    const attempt: Attempt = { id: uid(), startedAt: data.currentStart, endedAt: Date.now(), note: note.trim() }
    update({ ...data, currentStart: null, attempts: [attempt, ...data.attempts] })
    setShowRelapse(false)
    setView('history')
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
              onClick={() => setView('settings')}
              aria-label="Settings"
              className="flex h-9 w-9 items-center justify-center rounded-md border"
              style={{ borderColor: 'var(--muted)' }}
            >
              <Gear />
            </button>
          </header>

          {data.settings.habitName && (
            <p className="mt-3 text-center text-[13px] text-muted">Breaking: {data.settings.habitName}</p>
          )}

          {/* Ring + edge reset tab */}
          <div className="relative mt-10">
            <div className="relative mx-auto w-[min(330px,82vw,50dvh)]">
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
                <span className="font-serif text-[clamp(2.5rem,12vw,3.25rem)] font-bold leading-none">
                  {days} {days === 1 ? 'day' : 'days'}
                </span>
                <span className="mt-3 text-lg tabular-nums text-muted">{timerText}</span>
              </div>
            </div>

            {active && (
              <button
                onClick={() => setShowRelapse(true)}
                aria-label="Reset counter"
                className="absolute -right-4 top-1/2 flex h-14 w-[68px] -translate-y-1/2 items-center justify-center rounded-l-full"
                style={{ background: 'var(--red)', color: '#1f2a37' }}
              >
                <ResetIcon />
              </button>
            )}
          </div>

          {!active && (
            <div className="mx-auto mt-10 w-full max-w-[320px] text-center">
              <button
                onClick={() => startStreak(Date.now())}
                className="w-full rounded-full py-3.5 font-semibold text-white"
                style={{ background: 'var(--accent)' }}
              >
                Start my streak
              </button>
              <button
                onClick={() => setShowBackdate((v) => !v)}
                className="mt-3 text-sm text-muted"
              >
                or start from an earlier date
              </button>
              {showBackdate && <BackdateForm onStart={startStreak} />}
            </div>
          )}

          {/* Quote */}
          {data.settings.showQuotes && (
            <figure className="mx-auto mt-10 max-w-sm px-2 text-center">
              <blockquote className="font-serif text-lg italic leading-relaxed">“{quote.text}”</blockquote>
              {quote.author && <figcaption className="mt-3 text-sm text-muted">- {quote.author}</figcaption>}
            </figure>
          )}

          {/* Bottom navigation pills */}
          <nav className="mt-auto flex gap-4 pt-10">
            <button
              onClick={() => setView('rank')}
              className="flex flex-1 items-center justify-center gap-2.5 rounded-full py-5 text-[15px] font-medium"
              style={{ background: 'var(--pill)', boxShadow: 'var(--shadow)' }}
            >
              <StarIcon /> My Rank
            </button>
            <button
              onClick={() => setView('history')}
              className="flex flex-1 items-center justify-center gap-2.5 rounded-full py-5 text-[15px] font-medium"
              style={{ background: 'var(--pill)', boxShadow: 'var(--shadow)' }}
            >
              <HistoryIcon /> History
            </button>
          </nav>
        </div>
      )}

      {view === 'rank' && <RankView days={days} onBack={() => setView('counter')} />}
      {view === 'history' && (
        <HistoryView
          data={data}
          stats={stats}
          onBack={() => setView('counter')}
          onChange={update}
          onStart={() => setView('counter')}
        />
      )}
      {view === 'settings' && (
        <SettingsView data={data} onBack={() => setView('counter')} onChange={update} />
      )}

      {showRelapse && <RelapseModal onCancel={() => setShowRelapse(false)} onConfirm={relapse} />}
    </div>
  )
}

function BackdateForm({ onStart }: { onStart: (ts: number) => void }) {
  const [value, setValue] = useState('')
  return (
    <div className="surface-muted mt-4 rounded-2xl p-4 text-left">
      <label className="text-xs text-muted">When did you start?</label>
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
        Start from this date
      </button>
    </div>
  )
}

function RelapseModal({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: (note: string) => void }) {
  const [note, setNote] = useState('')
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }} onClick={onCancel}>
      <div className="card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-semibold">End this streak?</h2>
        <p className="mt-1.5 text-sm text-muted">
          This attempt will be saved to your history. Add a short note about what happened — it helps you come back stronger.
        </p>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What went wrong? (e.g. Stressful day)"
          rows={3}
          className="surface-muted mt-4 w-full rounded-xl border border-theme px-3 py-2.5 text-sm outline-none"
        />
        <button
          onClick={onCancel}
          className="mt-4 w-full rounded-full py-3.5 font-semibold text-white"
          style={{ background: 'var(--accent)' }}
        >
          Keep going
        </button>
        <button
          onClick={() => onConfirm(note)}
          className="mt-2.5 w-full rounded-full border py-2.5 text-sm font-medium"
          style={{ borderColor: 'rgba(255,82,82,0.55)', color: 'var(--red)' }}
        >
          Reset counter
        </button>
      </div>
    </div>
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

function SubHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <header className="mb-5 flex items-center gap-1.5">
      <button
        onClick={onBack}
        aria-label="Back"
        className="-ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
      >
        <BackIcon />
      </button>
      <h1 className="text-2xl font-medium">{title}</h1>
    </header>
  )
}

function RankView({ days, onBack }: { days: number; onBack: () => void }) {
  const current = rankForDays(days)
  return (
    <div>
      <SubHeader title="My Rank" onBack={onBack} />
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
                {r.days === 0 ? 'Start your streak' : `Reach ${r.days} ${r.days === 1 ? 'day' : 'days'}`}
                {!achieved && r.days > 0 && ` · ${r.days - days} ${r.days - days === 1 ? 'day' : 'days'} away`}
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

function HistoryView({ data, stats, onBack, onChange, onStart }: { data: AppData; stats: Stats; onBack: () => void; onChange: (d: AppData) => void; onStart: () => void }) {
  const [confirmClear, setConfirmClear] = useState(false)
  const longestMs = data.attempts.reduce((max, a) => Math.max(max, a.endedAt - a.startedAt), 0)

  const setNote = (id: string, note: string) =>
    onChange({ ...data, attempts: data.attempts.map((a) => (a.id === id ? { ...a, note } : a)) })
  const remove = (id: string) =>
    onChange({ ...data, attempts: data.attempts.filter((a) => a.id !== id) })

  return (
    <div>
      <SubHeader title="History" onBack={onBack} />

      <p className="mb-5 text-center text-sm text-muted">
        Longest {wholeDays(stats.longest)}d · {stats.totalAttempts} {stats.totalAttempts === 1 ? 'attempt' : 'attempts'} · {stats.totalClean} clean {stats.totalClean === 1 ? 'day' : 'days'}
      </p>

      {data.attempts.length === 0 ? (
        <div className="p-8 text-center">
          <div className="surface-muted mx-auto flex h-20 w-20 items-center justify-center rounded-full text-muted">
            <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M12 7v5l3.5 2" /></svg>
          </div>
          <p className="mt-4 text-lg font-semibold">No past attempts yet</p>
          <p className="mt-1 text-sm text-muted">When a streak ends, it will be saved here with your note.</p>
          <button
            onClick={onStart}
            className="mt-5 rounded-full px-6 py-3 font-semibold text-white"
            style={{ background: 'var(--accent)' }}
          >
            Start your streak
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
                      className="font-serif text-[22px] font-bold leading-tight"
                      style={isLongest ? { color: 'var(--orange)' } : undefined}
                    >
                      {durationLabel(ms)}
                    </div>
                    <button onClick={() => remove(a.id)} aria-label="Delete attempt" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7" /></svg>
                    </button>
                  </div>
                  <div className="mt-1 text-sm text-muted">
                    {formatHistoryDateTime(a.startedAt)} --&gt; {formatHistoryDateTime(a.endedAt)}
                  </div>
                  <NoteEditor note={a.note} onSave={(note) => setNote(a.id, note)} />
                </article>
              )
            })}
          </div>
          {confirmClear ? (
            <div className="card mt-5 border border-red-300 p-4">
              <p className="text-sm font-medium">Clear all history? This cannot be undone.</p>
              <div className="mt-3 flex gap-2">
                <button onClick={() => { onChange({ ...data, attempts: [] }); setConfirmClear(false) }} className="flex-1 rounded-full bg-[#e5484d] py-2.5 text-sm font-semibold text-white">Yes, clear all</button>
                <button onClick={() => setConfirmClear(false)} className="surface-muted flex-1 rounded-full py-2.5 text-sm font-semibold">Cancel</button>
              </div>
            </div>
          ) : (
            <button onClick={() => setConfirmClear(true)} className="mt-5 w-full rounded-full py-3 text-sm font-semibold" style={{ color: 'var(--red)' }}>
              Clear history
            </button>
          )}
        </>
      )}
    </div>
  )
}

function NoteEditor({ note, onSave }: { note: string; onSave: (note: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(note)
  if (!editing) {
    return note ? (
      <button onClick={() => { setDraft(note); setEditing(true) }} className="mt-2 flex w-full items-center justify-between gap-3 py-1 text-left">
        <span className="flex-1 text-[15px] text-muted">{note}</span>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted" aria-label="Edit note">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" /></svg>
        </span>
      </button>
    ) : (
      <button onClick={() => { setDraft(''); setEditing(true) }} className="mt-2 text-sm font-medium" style={{ color: 'var(--accent)' }}>
        + Add note
      </button>
    )
  }
  return (
    <div className="mt-2">
      <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} autoFocus placeholder="What happened?"
        className="surface-muted w-full rounded-xl border border-theme px-3 py-2.5 text-sm outline-none" />
      <div className="mt-2 flex gap-2">
        <button onClick={() => { onSave(draft.trim()); setEditing(false) }} className="rounded-full px-4 py-1.5 text-sm font-semibold text-white" style={{ background: 'var(--accent)' }}>Save</button>
        <button onClick={() => setEditing(false)} className="surface-muted rounded-full px-4 py-1.5 text-sm font-medium">Cancel</button>
      </div>
    </div>
  )
}

function SettingsView({ data, onBack, onChange }: { data: AppData; onBack: () => void; onChange: (d: AppData) => void }) {
  const [habit, setHabit] = useState(data.settings.habitName)
  const habitTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [habitSaved, setHabitSaved] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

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

  const deleteAll = () => {
    onChange({ currentStart: null, attempts: [], settings: { habitName: '', theme: data.settings.theme, showQuotes: true } })
    setHabit('')
    setConfirmDelete(false)
    onBack()
  }

  return (
    <div>
      <SubHeader title="Settings" onBack={onBack} />

      <section className="card p-5">
        <label className="text-sm font-semibold" htmlFor="habit-name">Habit name</label>
        <p className="mt-0.5 text-xs text-muted">What are you breaking free from? It shows on your counter.</p>
        <input
          id="habit-name"
          value={habit}
          onChange={(e) => onHabitChange(e.target.value)}
          placeholder="e.g. Smoking, Social media, Sugar…"
          className="surface-muted mt-3 w-full rounded-xl border border-theme px-3 py-2.5 text-sm outline-none"
        />
        {habitSaved && <p className="mt-2 text-xs font-semibold" style={{ color: 'var(--accent)' }}>Saved ✓</p>}
      </section>

      <section className="card mt-4 p-5">
        <h2 className="text-sm font-semibold">Appearance</h2>
        <div className="surface-muted mt-3 grid grid-cols-3 gap-1 rounded-full p-1">
          {([['system', 'System'], ['light', 'Light'], ['dark', 'Dark']] as [ThemeChoice, string][]).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setSettings({ theme: value })}
              className="rounded-full py-2 text-sm font-medium"
              style={data.settings.theme === value
                ? { background: 'var(--accent)', color: '#ffffff' }
                : { color: 'var(--muted)' }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold">Daily quote</div>
            <div className="text-xs text-muted">Show the motivational quote on the counter</div>
          </div>
          <button
            role="switch"
            aria-checked={data.settings.showQuotes}
            onClick={() => setSettings({ showQuotes: !data.settings.showQuotes })}
            className="relative h-7 w-12 shrink-0 rounded-full transition"
            style={{ background: data.settings.showQuotes ? 'var(--accent)' : '#9ca3af' }}
          >
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${data.settings.showQuotes ? 'left-[22px]' : 'left-0.5'}`} />
          </button>
        </div>
      </section>

      <section className="card mt-4 p-5">
        <h2 className="text-sm font-semibold">Your data</h2>
        <p className="mt-0.5 text-xs text-muted">Everything is stored only on this device — no account, no server.</p>
        <button onClick={exportData} className="surface-muted mt-3 w-full rounded-full py-3 text-sm font-semibold">
          Export my data (JSON)
        </button>
        {confirmDelete ? (
          <div className="mt-3 rounded-xl border border-red-300 p-3">
            <p className="text-sm font-medium">Delete all data? Your streak, history and settings will be wiped.</p>
            <div className="mt-3 flex gap-2">
              <button onClick={deleteAll} className="flex-1 rounded-full bg-[#e5484d] py-2 text-sm font-semibold text-white">Yes, delete everything</button>
              <button onClick={() => setConfirmDelete(false)} className="surface-muted flex-1 rounded-full py-2 text-sm font-semibold">Cancel</button>
            </div>
          </div>
        ) : (
          <button onClick={() => setConfirmDelete(true)} className="mt-2.5 w-full rounded-full py-3 text-sm font-semibold" style={{ color: 'var(--red)' }}>
            Delete all data
          </button>
        )}
      </section>

      <section className="mt-8 p-5 text-center">
        <div className="font-serif text-xl font-bold">DayStreak — Streak Counter</div>
        <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
          A simple, beautiful counter for people who want to change their lives and break bad habits — one day at a time.
        </p>
        <p className="mt-2 text-xs text-muted">Version 1.0.0</p>
      </section>
    </div>
  )
}

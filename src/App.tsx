import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AppData, Attempt, DAY_MS, RANKS, ThemeChoice, durationLabel, formatDateTime,
  last7Days, loadData, nextRank, quoteOfTheDay, rankForDays,
  saveData, uid, wholeDays,
} from './lib'

type View = 'counter' | 'rank' | 'history' | 'settings'

function Flame({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="flame-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#14b8a6" />
          <stop offset="0.55" stopColor="#22c55e" />
          <stop offset="1" stopColor="#a3e635" />
        </linearGradient>
      </defs>
      <path fill="url(#flame-g)" d="M33.6 6.4c.9 6.2-1.8 9.4-4.4 12.4-2.3 2.7-4.6 5.3-4.6 9.4a10.4 10.4 0 0 0 20.8 0c0-3-1.4-5.4-3-7.7-.5 1.5-1.4 2.7-2.8 3.6.4-4.9-1.2-11.5-6-17.7zM32 50.9a7.6 7.6 0 0 1-7.6-7.6c0-3.2 2-5.4 3.8-7.5 1.4-1.6 2.8-3.3 3.8-5.4 1 2.1 2.4 3.8 3.8 5.4 1.8 2.1 3.8 4.3 3.8 7.5A7.6 7.6 0 0 1 32 50.9z" />
    </svg>
  )
}

function Gear({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09c0 .68.4 1.3 1 1.51.61.22 1.3.1 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.22.61.83 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.68 0-1.3.4-1.51 1z" />
    </svg>
  )
}

function Shield({ size = 22, filled = false }: { size?: number; filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l7 2.6v5.2c0 4.6-3 8.4-7 10.2-4-1.8-7-5.6-7-10.2V5.6L12 3z" />
    </svg>
  )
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
  const rank = rankForDays(days)
  const upcoming = nextRank(days)
  const hms = {
    h: Math.floor((elapsed % DAY_MS) / 3_600_000),
    m: Math.floor((elapsed % 3_600_000) / 60_000),
    s: Math.floor((elapsed % 60_000) / 1000),
  }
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
  const week = last7Days(data, now)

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

  return (
    <div className="mx-auto min-h-screen w-full max-w-md px-4 pb-10 pt-5 sm:max-w-lg">
      {view === 'counter' && (
        <>
          <header className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame size={26} />
              <span className="font-display text-xl font-semibold tracking-wide">DayStreak</span>
            </div>
            <button
              onClick={() => setView('settings')}
              aria-label="Settings"
              className="card flex h-10 w-10 items-center justify-center rounded-full"
            >
              <Gear />
            </button>
          </header>

          {/* Hero counter card */}
          <section className="hero-card relative overflow-hidden p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium" style={{ color: 'var(--hero-muted)' }}>
                <Flame size={18} /> Current streak
              </div>
              <span className="rounded-full px-3 py-1 text-xs font-semibold tracking-wide text-[#1a1405]" style={{ background: 'linear-gradient(120deg,#f5c542,#e8a91c)' }}>
                {rank.name}
              </span>
            </div>

            {data.currentStart === null ? (
              <div className="py-10 text-center">
                <p className="font-display text-3xl font-semibold">Start your streak</p>
                <p className="mx-auto mt-2 max-w-xs text-sm" style={{ color: 'var(--hero-muted)' }}>
                  One day at a time. Start now, or set the day you actually began.
                </p>
                <button
                  onClick={() => startStreak(Date.now())}
                  className="mt-6 w-full rounded-2xl py-3.5 font-semibold text-[#07130d]"
                  style={{ background: 'linear-gradient(120deg,#14b8a6,#22c55e 55%,#a3e635)' }}
                >
                  Start my streak
                </button>
                <button
                  onClick={() => setShowBackdate((v) => !v)}
                  className="mt-3 w-full rounded-2xl border py-3 text-sm font-medium"
                  style={{ borderColor: 'rgba(255,255,255,0.18)', color: 'var(--hero-text)' }}
                >
                  I already started earlier
                </button>
                {showBackdate && <BackdateForm onStart={startStreak} />}
              </div>
            ) : (
              <>
                <div className="relative mx-auto my-6 h-60 w-60">
                  <svg className="ring-glow h-full w-full -rotate-90" viewBox="0 0 200 200">
                    <defs>
                      <linearGradient id="ring-g" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="#14b8a6" />
                        <stop offset="0.55" stopColor="#22c55e" />
                        <stop offset="1" stopColor="#a3e635" />
                      </linearGradient>
                    </defs>
                    <circle cx="100" cy="100" r="86" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="13" />
                    <circle
                      cx="100" cy="100" r="86" fill="none" stroke="url(#ring-g)" strokeWidth="13"
                      strokeLinecap="round" strokeDasharray={2 * Math.PI * 86}
                      strokeDashoffset={2 * Math.PI * 86 * (1 - ringProgress)}
                      style={{ transition: 'stroke-dashoffset 1s linear' }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-display text-6xl font-bold leading-none">{days}</span>
                    <span className="mt-1 text-sm tracking-widest" style={{ color: 'var(--hero-muted)' }}>
                      {days === 1 ? 'DAY' : 'DAYS'}
                    </span>
                    {data.settings.habitName && (
                      <span className="mt-2 max-w-[180px] truncate text-xs" style={{ color: 'var(--hero-muted)' }}>
                        Breaking: {data.settings.habitName}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mx-auto flex max-w-xs items-stretch justify-center gap-2">
                  {([['HRS', hms.h], ['MIN', hms.m], ['SEC', hms.s]] as const).map(([label, value]) => (
                    <div key={label} className="flex-1 rounded-xl px-2 py-2 text-center" style={{ background: 'rgba(255,255,255,0.07)' }}>
                      <div className="font-display text-2xl font-semibold tabular-nums">{String(value).padStart(2, '0')}</div>
                      <div className="text-[10px] tracking-widest" style={{ color: 'var(--hero-muted)' }}>{label}</div>
                    </div>
                  ))}
                </div>

                {upcoming ? (
                  <div className="mt-5">
                    <div className="flex justify-between text-xs" style={{ color: 'var(--hero-muted)' }}>
                      <span>{rank.name}</span>
                      <span>{upcoming.days - days} {upcoming.days - days === 1 ? 'day' : 'days'} to {upcoming.name}</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.10)' }}>
                      <div className="h-full rounded-full" style={{ width: `${Math.round(ringProgress * 100)}%`, background: 'linear-gradient(90deg,#14b8a6,#22c55e,#a3e635)', transition: 'width 1s linear' }} />
                    </div>
                  </div>
                ) : (
                  <p className="mt-5 text-center text-sm font-medium text-lime-300">Highest rank reached — Champion of the Light</p>
                )}

                <button
                  onClick={() => setShowRelapse(true)}
                  className="mt-6 w-full rounded-2xl bg-[#e5484d] py-3 font-semibold text-white transition hover:bg-[#d13438]"
                >
                  I relapsed — reset counter
                </button>
              </>
            )}
          </section>

          {/* Last 7 days */}
          <section className="card mt-4 p-5">
            <h2 className="text-sm font-semibold">Last 7 days</h2>
            <div className="mt-3 flex justify-between">
              {week.map((d, i) => (
                <div key={i} className="flex flex-col items-center gap-1.5">
                  {d.relapsed ? (
                    <span className="flex h-9 w-9 items-center justify-center rounded-full text-base font-bold text-white"
                      style={{ background: 'linear-gradient(120deg,#f43f5e,#e5484d)' }}>
                      ✕
                    </span>
                  ) : (
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full ${d.clean ? 'text-base font-bold text-white' : 'surface-muted text-sm text-muted'}`}
                      style={d.clean ? { background: 'linear-gradient(120deg,#14b8a6,#22c55e)' } : undefined}>
                      {d.clean ? '✓' : '·'}
                    </span>
                  )}
                  <span className={`text-[11px] ${d.isToday ? 'font-bold' : 'text-muted'}`}>{d.label}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Quote */}
          {data.settings.showQuotes && (
            <figure className="card mt-4 p-5 text-center">
              <blockquote className="text-[15px] italic leading-relaxed">“{quote.text}”</blockquote>
              <figcaption className="mt-2 text-xs font-medium text-muted">— {quote.author}</figcaption>
            </figure>
          )}

          {/* Stats */}
          <section className="mt-4 grid grid-cols-3 gap-3">
            {[
              { label: 'Longest streak', value: `${wholeDays(stats.longest)}d` },
              { label: 'Attempts', value: String(stats.totalAttempts) },
              { label: 'Total clean days', value: String(stats.totalClean) },
            ].map((s) => (
              <div key={s.label} className="card p-4 text-center">
                <div className="font-display text-2xl font-semibold">{s.value}</div>
                <div className="mt-0.5 text-[11px] leading-tight text-muted">{s.label}</div>
              </div>
            ))}
          </section>

          {/* Navigation cards */}
          <nav className="mt-4 grid grid-cols-2 gap-3">
            <button onClick={() => setView('rank')} className="card flex items-center gap-3 p-4 text-left">
              <span className="text-amber-500"><Shield size={26} filled /></span>
              <span>
                <span className="block text-sm font-semibold">My Rank</span>
                <span className="block text-xs text-muted">{rank.name}</span>
              </span>
            </button>
            <button onClick={() => setView('history')} className="card flex items-center gap-3 p-4 text-left">
              <span className="text-teal-500">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M12 7v5l3.5 2" /></svg>
              </span>
              <span>
                <span className="block text-sm font-semibold">History</span>
                <span className="block text-xs text-muted">{data.attempts.length} past {data.attempts.length === 1 ? 'attempt' : 'attempts'}</span>
              </span>
            </button>
          </nav>
        </>
      )}

      {view === 'rank' && <RankView days={days} onBack={() => setView('counter')} />}
      {view === 'history' && (
        <HistoryView
          data={data}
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
    <div className="mt-4 rounded-2xl p-3 text-left" style={{ background: 'rgba(255,255,255,0.06)' }}>
      <label className="text-xs" style={{ color: 'var(--hero-muted)' }}>When did you start?</label>
      <input
        type="datetime-local"
        value={value}
        max={new Date().toISOString().slice(0, 16)}
        onChange={(e) => setValue(e.target.value)}
        className="mt-1.5 w-full rounded-xl border px-3 py-2.5 text-sm"
        style={{ borderColor: 'rgba(255,255,255,0.18)', background: 'rgba(0,0,0,0.25)', color: 'var(--hero-text)' }}
      />
      <button
        disabled={!value}
        onClick={() => { const ts = new Date(value).getTime(); if (!Number.isNaN(ts) && ts <= Date.now()) onStart(ts) }}
        className="mt-3 w-full rounded-xl bg-white py-2.5 text-sm font-semibold text-[#0b1512] disabled:opacity-40"
      >
        Start from this date
      </button>
    </div>
  )
}

function RelapseModal({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: (note: string) => void }) {
  const [note, setNote] = useState('')
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center" onClick={onCancel}>
      <div className="card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-display text-xl font-semibold">End this streak?</h2>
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
        <button onClick={onCancel} className="mt-4 w-full rounded-2xl py-3.5 font-semibold text-[#07130d]" style={{ background: 'linear-gradient(120deg,#14b8a6,#22c55e 55%,#a3e635)' }}>
          Keep going
        </button>
        <button onClick={() => onConfirm(note)} className="mt-2.5 w-full rounded-2xl border border-[#e5484d]/50 py-2.5 text-sm font-medium text-[#e5484d]">
          Reset counter
        </button>
      </div>
    </div>
  )
}

function SubHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <header className="mb-4 flex items-center gap-3">
      <button onClick={onBack} aria-label="Back" className="card flex h-10 w-10 items-center justify-center rounded-full text-lg">←</button>
      <h1 className="font-display text-xl font-semibold tracking-wide">{title}</h1>
    </header>
  )
}

function RankView({ days, onBack }: { days: number; onBack: () => void }) {
  const current = rankForDays(days)
  return (
    <div>
      <SubHeader title="My Rank" onBack={onBack} />
      <div className="flex flex-col gap-2.5">
        {RANKS.map((r) => {
          const achieved = days >= r.days
          const isCurrent = r.name === current.name
          return (
            <div
              key={r.name}
              className="card flex items-center gap-3.5 p-4"
              style={isCurrent ? { borderColor: '#e8a91c', boxShadow: '0 0 0 1.5px #e8a91c, var(--shadow)' } : undefined}
            >
              <span className={achieved ? 'text-amber-500' : 'text-muted'} style={{ opacity: achieved ? 1 : 0.45 }}>
                <Shield size={26} filled={achieved} />
              </span>
              <span className="flex-1">
                <span className={`block text-[15px] font-semibold ${isCurrent ? 'text-amber-500' : ''}`}>{r.name}</span>
                <span className="block text-xs text-muted">{r.days === 0 ? 'Start your streak' : `Reach ${r.days} days`}</span>
              </span>
              {!achieved && <span className="text-xs font-medium text-muted">{r.days - days} {r.days - days === 1 ? 'day' : 'days'} away</span>}
              {isCurrent && <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#1a1405]">CURRENT</span>}
              {!isCurrent && achieved && <span className="text-lg text-emerald-500">✓</span>}
              {!isCurrent && !achieved && (
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-muted" aria-label="Locked"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function HistoryView({ data, onBack, onChange, onStart }: { data: AppData; onBack: () => void; onChange: (d: AppData) => void; onStart: () => void }) {
  const [confirmClear, setConfirmClear] = useState(false)
  const longestMs = data.attempts.reduce((max, a) => Math.max(max, a.endedAt - a.startedAt), 0)

  const setNote = (id: string, note: string) =>
    onChange({ ...data, attempts: data.attempts.map((a) => (a.id === id ? { ...a, note } : a)) })
  const remove = (id: string) =>
    onChange({ ...data, attempts: data.attempts.filter((a) => a.id !== id) })

  return (
    <div>
      <SubHeader title="History" onBack={onBack} />
      {data.attempts.length === 0 ? (
        <div className="card p-8 text-center">
          <div className="surface-muted mx-auto flex h-20 w-20 items-center justify-center rounded-full text-teal-500">
            <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M12 7v5l3.5 2" /></svg>
          </div>
          <p className="font-display mt-4 text-lg font-semibold">No past attempts yet</p>
          <p className="mt-1 text-sm text-muted">When a streak ends, it will be saved here with your note.</p>
          <button
            onClick={onStart}
            className="mt-5 rounded-2xl px-6 py-3 font-semibold text-[#07130d]"
            style={{ background: 'linear-gradient(120deg,#14b8a6,#22c55e 55%,#a3e635)' }}
          >
            Start your streak
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            {data.attempts.map((a) => {
              const ms = a.endedAt - a.startedAt
              const isLongest = ms === longestMs && ms > 0
              const reached = rankForDays(wholeDays(ms))
              return (
                <article key={a.id} className="card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-display text-2xl font-semibold">{durationLabel(ms)}</div>
                      <div className="mt-0.5 text-xs text-muted">{formatDateTime(a.startedAt)} → {formatDateTime(a.endedAt)}</div>
                    </div>
                    <button onClick={() => remove(a.id)} aria-label="Delete attempt" className="surface-muted flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7" /></svg>
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="surface-muted rounded-full px-2.5 py-1 text-[11px] font-medium">Reached {reached.name}</span>
                    {isLongest && <span className="rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-[#1a1405]">Longest</span>}
                  </div>
                  <NoteEditor note={a.note} onSave={(note) => setNote(a.id, note)} />
                </article>
              )
            })}
          </div>
          {confirmClear ? (
            <div className="card mt-4 border-red-300 p-4">
              <p className="text-sm font-medium">Clear all history? This cannot be undone.</p>
              <div className="mt-3 flex gap-2">
                <button onClick={() => { onChange({ ...data, attempts: [] }); setConfirmClear(false) }} className="flex-1 rounded-xl bg-[#e5484d] py-2.5 text-sm font-semibold text-white">Yes, clear all</button>
                <button onClick={() => setConfirmClear(false)} className="surface-muted flex-1 rounded-xl py-2.5 text-sm font-semibold">Cancel</button>
              </div>
            </div>
          ) : (
            <button onClick={() => setConfirmClear(true)} className="mt-4 w-full rounded-2xl py-3 text-sm font-semibold text-[#e5484d]">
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
      <button onClick={() => { setDraft(note); setEditing(true) }} className="surface-muted mt-3 flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left text-sm">
        <span className="flex-1">{note}</span>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-theme text-muted" aria-label="Edit note">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" /></svg>
        </span>
      </button>
    ) : (
      <button onClick={() => { setDraft(''); setEditing(true) }} className="mt-3 text-sm font-medium text-teal-600 dark:text-teal-400">
        + Add note
      </button>
    )
  }
  return (
    <div className="mt-3">
      <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} autoFocus placeholder="What happened?"
        className="surface-muted w-full rounded-xl border border-theme px-3 py-2.5 text-sm outline-none" />
      <div className="mt-2 flex gap-2">
        <button onClick={() => { onSave(draft.trim()); setEditing(false) }} className="rounded-lg bg-emerald-500 px-4 py-1.5 text-sm font-semibold text-white">Save</button>
        <button onClick={() => setEditing(false)} className="surface-muted rounded-lg px-4 py-1.5 text-sm font-medium">Cancel</button>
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
        {habitSaved && <p className="mt-2 text-xs font-semibold text-emerald-500">Saved ✓</p>}
      </section>

      <section className="card mt-4 p-5">
        <h2 className="text-sm font-semibold">Appearance</h2>
        <div className="surface-muted mt-3 grid grid-cols-3 gap-1 rounded-xl p-1">
          {([['system', 'System'], ['light', 'Light'], ['dark', 'Dark']] as [ThemeChoice, string][]).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setSettings({ theme: value })}
              className={`rounded-lg py-2 text-sm font-medium ${data.settings.theme === value ? 'bg-emerald-500 text-white' : 'text-muted'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold">Daily quote</div>
            <div className="text-xs text-muted">Show the motivational quote card</div>
          </div>
          <button
            role="switch"
            aria-checked={data.settings.showQuotes}
            onClick={() => setSettings({ showQuotes: !data.settings.showQuotes })}
            className={`relative h-7 w-12 rounded-full transition ${data.settings.showQuotes ? 'bg-emerald-500' : 'bg-zinc-400'}`}
          >
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${data.settings.showQuotes ? 'left-[22px]' : 'left-0.5'}`} />
          </button>
        </div>
      </section>

      <section className="card mt-4 p-5">
        <h2 className="text-sm font-semibold">Your data</h2>
        <p className="mt-0.5 text-xs text-muted">Everything is stored only in this browser — no account, no server.</p>
        <button onClick={exportData} className="surface-muted mt-3 w-full rounded-xl py-3 text-sm font-semibold">
          Export my data (JSON)
        </button>
        {confirmDelete ? (
          <div className="mt-3 rounded-xl border border-red-300 p-3">
            <p className="text-sm font-medium">Delete all data? Your streak, history and settings will be wiped.</p>
            <div className="mt-3 flex gap-2">
              <button onClick={deleteAll} className="flex-1 rounded-lg bg-[#e5484d] py-2 text-sm font-semibold text-white">Yes, delete everything</button>
              <button onClick={() => setConfirmDelete(false)} className="surface-muted flex-1 rounded-lg py-2 text-sm font-semibold">Cancel</button>
            </div>
          </div>
        ) : (
          <button onClick={() => setConfirmDelete(true)} className="mt-2.5 w-full rounded-xl py-3 text-sm font-semibold text-[#e5484d]">
            Delete all data
          </button>
        )}
      </section>

      <section className="card mt-4 p-5 text-center">
        <div className="flex justify-center"><Flame size={30} /></div>
        <div className="font-display mt-2 text-lg font-semibold">DayStreak — Streak Counter</div>
        <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
          A simple, beautiful counter for people who want to change their lives and break bad habits — one day at a time.
        </p>
        <p className="mt-2 text-xs text-muted">Version 1.0.0</p>
      </section>
    </div>
  )
}

export interface Attempt {
  id: string
  startedAt: number
  endedAt: number
  note: string
}

export type ThemeChoice = 'system' | 'light' | 'dark'

export interface Settings {
  habitName: string
  theme: ThemeChoice
  showQuotes: boolean
}

export interface AppData {
  currentStart: number | null
  attempts: Attempt[]
  settings: Settings
}

export const DEFAULT_DATA: AppData = {
  currentStart: null,
  attempts: [],
  settings: { habitName: '', theme: 'system', showQuotes: true },
}

const STORAGE_KEY = 'daystreak:v1'

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return structuredClone(DEFAULT_DATA)
    const parsed = JSON.parse(raw) as Partial<AppData>
    return {
      currentStart: typeof parsed.currentStart === 'number' ? parsed.currentStart : null,
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      settings: { ...DEFAULT_DATA.settings, ...(parsed.settings ?? {}) },
    }
  } catch {
    return structuredClone(DEFAULT_DATA)
  }
}

export function saveData(data: AppData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // storage full / unavailable — the app keeps working in memory
  }
}

export interface Rank {
  name: string
  days: number
}

export const RANKS: Rank[] = [
  { name: 'Recruit', days: 0 },
  { name: 'Private', days: 3 },
  { name: 'Corporal', days: 5 },
  { name: 'Sergeant', days: 7 },
  { name: 'Master Sergeant', days: 10 },
  { name: 'Knight', days: 14 },
  { name: 'Knight-Lieutenant', days: 21 },
  { name: 'Knight-Captain', days: 30 },
  { name: 'Knight-Champion', days: 60 },
  { name: 'Champion of the Light', days: 90 },
  { name: 'Commander', days: 120 },
  { name: 'Conqueror', days: 150 },
  { name: 'Marshal', days: 180 },
  { name: 'Field Marshal', days: 240 },
  { name: 'Grand Marshal', days: 300 },
  { name: 'High Overlord', days: 365 },
  { name: 'The Immortal', days: 500 },
]

export function rankForDays(days: number): Rank {
  let current = RANKS[0]
  for (const rank of RANKS) if (days >= rank.days) current = rank
  return current
}

export function nextRank(days: number): Rank | null {
  for (const rank of RANKS) if (days < rank.days) return rank
  return null
}

export interface Quote {
  text: string
  author: string
}

export const QUOTES: Quote[] = [
  { text: 'There is only one quality worse than hardness of heart and that is softness of head.', author: 'Theodore Roosevelt' },
  { text: "Courage isn't having the strength to go on — it is going on when you don't have strength.", author: 'Napoléon Bonaparte' },
  { text: 'Discipline is choosing between what you want now and what you want most.', author: 'Abraham Lincoln' },
  { text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.', author: 'Will Durant' },
  { text: 'The first and best victory is to conquer self.', author: 'Plato' },
  { text: 'It is not that we have a short time to live, but that we waste a great deal of it.', author: 'Seneca' },
  { text: 'He who conquers himself is the mightiest warrior.', author: 'Confucius' },
  { text: 'Freedom is the reward of discipline.', author: 'Jocko Willink' },
  { text: 'You will never change your life until you change something you do daily.', author: 'John C. Maxwell' },
  { text: 'Success is nothing more than a few simple disciplines, practiced every day.', author: 'Jim Rohn' },
  { text: 'The pain of discipline weighs ounces; the pain of regret weighs tons.', author: 'Jim Rohn' },
  { text: 'A year from now you may wish you had started today.', author: 'Karen Lamb' },
  { text: 'Motivation gets you going, but discipline keeps you growing.', author: 'John C. Maxwell' },
  { text: 'Self-control is strength. Right thought is mastery. Calmness is power.', author: 'James Allen' },
  { text: 'What lies in our power to do, lies in our power not to do.', author: 'Aristotle' },
  { text: 'The successful person has the habit of doing things failures don’t like to do.', author: 'E. M. Gray' },
  { text: 'Once you learn to quit, it becomes a habit.', author: 'Vince Lombardi' },
  { text: 'Strength does not come from physical capacity. It comes from an indomitable will.', author: 'Mahatma Gandhi' },
]

export function quoteOfTheDay(date = new Date()): Quote {
  const start = new Date(date.getFullYear(), 0, 0)
  const dayOfYear = Math.floor((date.getTime() - start.getTime()) / 86_400_000)
  return QUOTES[dayOfYear % QUOTES.length]
}

/** Index of a random quote, never equal to `exclude` (pass -1 for no exclusion). */
export function randomQuoteIndex(exclude: number): number {
  const n = QUOTES.length
  if (n <= 1) return 0
  if (exclude < 0 || exclude >= n) return Math.floor(Math.random() * n)
  // Pick from the n-1 slots other than `exclude`, then shift past it.
  const i = Math.floor(Math.random() * (n - 1))
  return i >= exclude ? i + 1 : i
}

export const DAY_MS = 86_400_000

export function wholeDays(ms: number): number {
  return Math.max(0, Math.floor(ms / DAY_MS))
}

export function formatDateTime(ts: number): string {
  const d = new Date(ts)
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) +
    ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

export function formatRange(start: number, end: number): string {
  const fmt = (ts: number) =>
    new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  return `${fmt(start)} → ${fmt(end)}`
}

export function durationLabel(ms: number): string {
  const days = wholeDays(ms)
  const hours = Math.floor((ms % DAY_MS) / 3_600_000)
  if (days === 0) return hours === 1 ? '1 hour' : `${hours} hours`
  if (hours === 0) return days === 1 ? '1 day' : `${days} days`
  return `${days}d ${hours}h`
}

function dayFloor(ts: number): number {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/**
 * Clean = that calendar day falls inside the current streak, or inside a past
 * attempt BEFORE its end day. The calendar day a streak ended (relapse day)
 * is NOT clean — the attempt only covers up to the start of that day.
 */
export function isCleanDay(dayStart: number, data: AppData, now: number): boolean {
  const dayEnd = dayStart + DAY_MS
  const overlaps = (from: number, to: number) => from < dayEnd && to > dayStart
  if (data.currentStart !== null && overlaps(data.currentStart, now)) return true
  return data.attempts.some((a) => {
    const cleanUntil = dayFloor(a.endedAt)
    return cleanUntil > a.startedAt && overlaps(a.startedAt, cleanUntil)
  })
}

/** True when that calendar day is the day a past attempt ended (relapse day). */
export function isRelapseDay(dayStart: number, data: AppData): boolean {
  return data.attempts.some((a) => dayFloor(a.endedAt) === dayStart)
}

const WEEKDAY_2 = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

export function last7Days(data: AppData, now: number): { label: string; clean: boolean; relapsed: boolean; isToday: boolean }[] {
  const out: { label: string; clean: boolean; relapsed: boolean; isToday: boolean }[] = []
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  for (let i = 6; i >= 0; i--) {
    const dayStart = today.getTime() - i * DAY_MS
    const clean = isCleanDay(dayStart, data, now)
    out.push({
      label: WEEKDAY_2[new Date(dayStart).getDay()],
      clean,
      relapsed: !clean && isRelapseDay(dayStart, data),
      isToday: i === 0,
    })
  }
  return out
}

export function uid(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

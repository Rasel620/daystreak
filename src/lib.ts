export interface Attempt {
  id: string
  startedAt: number
  endedAt: number
  note: string
}

export type ThemeChoice = 'system' | 'light' | 'dark'

export type Language = 'en' | 'bn'

export interface Settings {
  habitName: string
  theme: ThemeChoice
  showQuotes: boolean
  language: Language
}

export interface AppData {
  currentStart: number | null
  attempts: Attempt[]
  settings: Settings
}

export const DEFAULT_DATA: AppData = {
  currentStart: null,
  attempts: [],
  settings: { habitName: '', theme: 'system', showQuotes: true, language: 'en' },
}

const STORAGE_KEY = 'daystreak:v1'

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return structuredClone(DEFAULT_DATA)
    const parsed = JSON.parse(raw) as Partial<AppData>
    const settings: Settings = { ...DEFAULT_DATA.settings, ...(parsed.settings ?? {}) }
    // Data saved before the language option existed has no field — and any
    // unrecognised value falls back to English.
    if (settings.language !== 'bn') settings.language = 'en'
    return {
      currentStart: typeof parsed.currentStart === 'number' ? parsed.currentStart : null,
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      settings,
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

/** A date as stored in a backup: epoch ms (app data) or an ISO string (export file). */
function parseBackupDate(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const t = Date.parse(value)
    return Number.isNaN(t) ? null : t
  }
  return null
}

/**
 * Validate an imported backup and normalise it to AppData, or return null
 * when the file is not a usable DayStreak backup. Accepts the export-file
 * shape (metadata keys alongside ISO-string dates, attempts without ids)
 * and a bare AppData object (epoch-ms dates). Missing optional fields fall
 * back to the same defaults loadData() uses; anything structurally wrong
 * (non-array attempts, an attempt with an unparseable date, a non-object
 * settings) rejects the whole file.
 */
export function parseBackup(input: unknown): AppData | null {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return null
  let src = input as Record<string, unknown>
  // Tolerate a { data: { ... } } wrapper around the payload.
  if (typeof src.data === 'object' && src.data !== null && !Array.isArray(src.data)) {
    src = src.data as Record<string, unknown>
  }
  if (!('currentStart' in src) && !('attempts' in src) && !('settings' in src)) return null

  let currentStart: number | null = null
  if (src.currentStart !== undefined && src.currentStart !== null) {
    currentStart = parseBackupDate(src.currentStart)
    if (currentStart === null) return null
  }

  const attempts: Attempt[] = []
  if (src.attempts !== undefined) {
    if (!Array.isArray(src.attempts)) return null
    for (const raw of src.attempts) {
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
      const a = raw as Record<string, unknown>
      const startedAt = parseBackupDate(a.startedAt ?? a.start)
      const endedAt = parseBackupDate(a.endedAt ?? a.end)
      if (startedAt === null || endedAt === null) return null
      attempts.push({
        id: typeof a.id === 'string' && a.id !== '' ? a.id : uid(),
        startedAt,
        endedAt,
        note: typeof a.note === 'string' ? a.note : '',
      })
    }
  }

  const settings: Settings = { ...DEFAULT_DATA.settings }
  if (src.settings !== undefined) {
    if (typeof src.settings !== 'object' || src.settings === null || Array.isArray(src.settings)) return null
    const s = src.settings as Record<string, unknown>
    if (typeof s.habitName === 'string') settings.habitName = s.habitName
    if (s.theme === 'system' || s.theme === 'light' || s.theme === 'dark') settings.theme = s.theme
    if (typeof s.showQuotes === 'boolean') settings.showQuotes = s.showQuotes
    // Backups exported before the language option existed omit this field;
    // it then stays at the 'en' default from DEFAULT_DATA.settings.
    if (s.language === 'en' || s.language === 'bn') settings.language = s.language
  }

  return { currentStart, attempts, settings }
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

const BN_DIGIT_CHARS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯']

/** Render a number/string with Bangla digits (০১২৩৪৫৬৭৮৯). */
export function bnDigits(value: number | string): string {
  return String(value).replace(/[0-9]/g, (c) => BN_DIGIT_CHARS[Number(c)])
}

/** Digits in the UI language: Latin for English, Bangla digits for Bangla. */
export function localizeDigits(value: number | string, lang: Language): string {
  return lang === 'bn' ? bnDigits(value) : String(value)
}

export function durationLabel(ms: number, lang: Language = 'en'): string {
  const days = wholeDays(ms)
  const hours = Math.floor((ms % DAY_MS) / 3_600_000)
  // Sub-hour durations: whole minutes, or "less than a minute" — never "0 hours".
  if (days === 0 && hours === 0) {
    const minutes = Math.floor(ms / 60_000)
    if (minutes < 1) return STRINGS[lang].durationLessThanMinute
    return STRINGS[lang].durationMinutes(minutes)
  }
  if (lang === 'bn') {
    if (days === 0) return `${bnDigits(hours)} ঘণ্টা`
    if (hours === 0) return `${bnDigits(days)} দিন`
    return `${bnDigits(days)} দিন ${bnDigits(hours)} ঘণ্টা`
  }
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

// ---------------------------------------------------------------------------
// UI strings. Every user-visible label goes through STRINGS[lang]; the `en`
// values are exactly the strings the app shipped with, so English stays
// pixel-identical. Rank names and the motivational quotes are NOT here —
// they stay in English in both languages.
// ---------------------------------------------------------------------------

const en = {
  // Chrome / navigation
  settings: 'Settings',
  myRank: 'My Rank',
  history: 'History',
  back: 'Back',
  historyOptions: 'History options',
  deleteAttempt: 'Delete attempt',
  editNote: 'Edit note',
  resetCounter: 'Reset counter',
  // Counter screen
  breaking: (habit: string) => `Breaking: ${habit}`,
  counterDays: (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`,
  startMyStreak: 'Start my streak',
  startYourStreak: 'Start your streak',
  orStartEarlier: 'or start from an earlier date',
  whenDidYouStart: 'When did you start?',
  startFromThisDate: 'Start from this date',
  // Reset dialog
  reset: 'Reset',
  resetNotePlaceholder: 'reason/short note',
  cancel: 'Cancel',
  // My Rank
  reachDays: (n: number) => `Reach ${n} ${n === 1 ? 'day' : 'days'}`,
  daysAway: (n: number) => ` · ${n} ${n === 1 ? 'day' : 'days'} away`,
  currentRank: 'Current rank',
  // History entry durations below one hour
  durationMinutes: (n: number) => (n === 1 ? '1 minute' : `${n} minutes`),
  durationLessThanMinute: '< 1 minute',
  // History
  clearHistory: 'Clear history',
  statsLine: (longest: number, attempts: number, clean: number) =>
    `Longest ${longest}d · ${attempts} ${attempts === 1 ? 'attempt' : 'attempts'} · ${clean} clean ${clean === 1 ? 'day' : 'days'}`,
  noAttemptsTitle: 'No past attempts yet',
  noAttemptsBody: 'When a streak ends, it will be saved here with your note.',
  clearAllTitle: 'Clear all history?',
  clearAllBody: 'All past attempts will be deleted. This cannot be undone.',
  yes: 'Yes',
  no: 'No',
  addNote: '+ Add note',
  notePlaceholder: 'What happened?',
  save: 'Save',
  // Settings
  habitSection: 'Habit',
  habitName: 'Habit name',
  habitHelp: 'What are you breaking free from? It shows on your counter.',
  habitPlaceholder: 'e.g. Smoking, Social media, Sugar…',
  saved: 'Saved ✓',
  appearanceSection: 'Appearance',
  theme: 'Theme',
  themeSystem: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
  language: 'Language',
  quoteToggle: 'Motivational quote',
  quoteToggleHelp: 'Show the motivational quote on the counter',
  yourDataSection: 'Your data',
  yourDataHelp: 'Everything is stored only on this device — no account, no server.',
  exportData: 'Export my data (JSON)',
  restoreData: 'Restore from backup (JSON)',
  restoreTitle: 'Restore this backup?',
  restoreBody: 'Your current streak, history and settings will be replaced.',
  restoreError: 'That file is not a valid DayStreak backup.',
  restoreSuccess: 'Backup restored ✓',
  dangerSection: 'Danger zone',
  deleteAll: 'Delete all data',
  deleteConfirmBody: 'Delete all data? Your streak, history and settings will be wiped.',
  deleteConfirmYes: 'Yes, delete everything',
  aboutSection: 'About',
  aboutTagline: 'A simple, beautiful counter for people who want to change their lives and break bad habits — one day at a time.',
  version: (v: string) => `Version ${v}`,
}

export type UIStrings = typeof en

const bn: UIStrings = {
  settings: 'সেটিংস',
  myRank: 'আমার র‍্যাংক',
  history: 'ইতিহাস',
  back: 'ফিরে যান',
  historyOptions: 'ইতিহাসের অপশন',
  deleteAttempt: 'চেষ্টা মুছুন',
  editNote: 'নোট বদলান',
  resetCounter: 'কাউন্টার রিসেট',
  breaking: (habit: string) => `যা ছাড়ছি: ${habit}`,
  counterDays: (days: number) => `${bnDigits(days)} দিন`,
  startMyStreak: 'আমার স্ট্রিক শুরু করুন',
  startYourStreak: 'স্ট্রিক শুরু করুন',
  orStartEarlier: 'অথবা আগের তারিখ থেকে শুরু করুন',
  whenDidYouStart: 'কবে শুরু করেছিলেন?',
  startFromThisDate: 'এই তারিখ থেকে শুরু করুন',
  reset: 'রিসেট',
  resetNotePlaceholder: 'কারণ / ছোট নোট',
  cancel: 'বাতিল',
  reachDays: (n: number) => `${bnDigits(n)} দিন পূর্ণ করুন`,
  daysAway: (n: number) => ` · আরও ${bnDigits(n)} দিন বাকি`,
  currentRank: 'বর্তমান র‍্যাংক',
  durationMinutes: (n: number) => `${bnDigits(n)} মিনিট`,
  durationLessThanMinute: '১ মিনিটের কম',
  clearHistory: 'ইতিহাস মুছুন',
  statsLine: (longest: number, attempts: number, clean: number) =>
    `সর্বোচ্চ ${bnDigits(longest)} দিন · ${bnDigits(attempts)}টি চেষ্টা · ${bnDigits(clean)}টি পরিষ্কার দিন`,
  noAttemptsTitle: 'এখনো কোনো আগের চেষ্টা নেই',
  noAttemptsBody: 'স্ট্রিক শেষ হলে তা তোমার নোটসহ এখানে সেভ হবে।',
  clearAllTitle: 'সব ইতিহাস মুছবেন?',
  clearAllBody: 'সব আগের চেষ্টা মুছে যাবে। এটি আর ফেরানো যাবে না।',
  yes: 'হ্যাঁ',
  no: 'না',
  addNote: '+ নোট যোগ করুন',
  notePlaceholder: 'কী হয়েছিল?',
  save: 'সেভ করুন',
  habitSection: 'অভ্যাস',
  habitName: 'অভ্যাসের নাম',
  habitHelp: 'তুমি কী ছাড়তে চাও? এটি তোমার কাউন্টারে দেখা যাবে।',
  habitPlaceholder: 'যেমন: ধূমপান, সোশ্যাল মিডিয়া, চিনি…',
  saved: 'সেভ হয়েছে ✓',
  appearanceSection: 'অ্যাপিয়ারেন্স',
  theme: 'থিম',
  themeSystem: 'সিস্টেম',
  themeLight: 'লাইট',
  themeDark: 'ডার্ক',
  language: 'ভাষা',
  quoteToggle: 'অনুপ্রেরণামূলক উক্তি',
  quoteToggleHelp: 'কাউন্টারে অনুপ্রেরণামূলক উক্তি দেখাও',
  yourDataSection: 'তোমার ডেটা',
  yourDataHelp: 'সবকিছু শুধু এই ডিভাইসেই সেভ থাকে — কোনো অ্যাকাউন্ট নেই, কোনো সার্ভার নেই।',
  exportData: 'আমার ডেটা এক্সপোর্ট করুন (JSON)',
  restoreData: 'ব্যাকআপ থেকে রিস্টোর করুন (JSON)',
  restoreTitle: 'এই ব্যাকআপটি রিস্টোর করবেন?',
  restoreBody: 'তোমার বর্তমান স্ট্রিক, ইতিহাস ও সেটিংস বদলে যাবে।',
  restoreError: 'এই ফাইলটি সঠিক DayStreak ব্যাকআপ নয়।',
  restoreSuccess: 'ব্যাকআপ রিস্টোর হয়েছে ✓',
  dangerSection: 'সতর্কতা',
  deleteAll: 'সব ডেটা মুছে ফেলুন',
  deleteConfirmBody: 'সব ডেটা মুছে ফেলবেন? তোমার স্ট্রিক, ইতিহাস ও সেটিংস মুছে যাবে।',
  deleteConfirmYes: 'হ্যাঁ, সব মুছে ফেলুন',
  aboutSection: 'সম্পর্কে',
  aboutTagline: 'যারা জীবন বদলাতে ও খারাপ অভ্যাস ছাড়তে চান, তাদের জন্য সহজ ও সুন্দর একটি কাউন্টার — একদিন করে এগিয়ে যান।',
  version: (v: string) => `ভার্সন ${bnDigits(v)}`,
}

export const STRINGS: Record<Language, UIStrings> = { en, bn }

# DayStreak — Streak Counter

A beautiful streak counter for people who want to change their lives and break bad habits — one day at a time.

**Live app:** https://rasel620.github.io/daystreak/

## About

DayStreak is built around a clean, easy-to-use counter. Start your streak, watch the ring fill up as the days pass, earn ranks as you reach milestones, and keep a history of your previous attempts — with a short note on each one, so you can look back, learn what went wrong, and come back stronger.

Your data is stored only in your own browser (localStorage). No account, no sign-up, no server — your streak is completely private.

## Features

- **Live streak counter** — a gradient progress ring with your day count and a live hours / minutes / seconds timer
- **Start now or backdate** — already started a few days ago? Set your real start date and time
- **Relapse with a note** — ending a streak saves it to your history with an optional note about what happened
- **Rank ladder** — climb from Recruit through Private, Sergeant and Knight, all the way to Champion of the Light at 90 days
- **History** — every past attempt with its date range, duration, the rank you reached, a "Longest" badge, and editable notes
- **Last 7 days** — your clean days at a glance
- **Daily motivational quote** — a rotating quote from well-known authors to keep you going
- **Stats** — longest streak, total attempts, and total clean days
- **Settings** — habit name, light / dark / system theme, quote on/off, export your data as JSON, and delete-all-data
- **Light and dark themes** — follows your system, or pick your own in Settings

## Tech stack

- React 19 + TypeScript
- Vite
- Tailwind CSS 4
- Browser localStorage for persistence (no backend)

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

The production build is output to `dist/` and is deployed to GitHub Pages automatically on every push to `main`.

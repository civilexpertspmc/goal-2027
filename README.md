# Goal-2027

Goals, daily planner and private introspection diary, as an installable phone app (PWA).

**Open the app:** https://civilexpertspmc.github.io/goal-2027/

## Install
- **Android (Chrome):** open the link → menu ⋮ → Add to Home screen → Install
- **iPhone (Safari):** open the link → Share → Add to Home Screen

## Features
- Email + 4-digit password lock
- Up to 5 running goals (30–365 days) with targets, progress and pictures
- Daily page with a theme, goal actions, time slots, meetings, meditation, exercise, repeats
- Tick off completed tasks, streaks, month calendar
- Dashboard: completion donut, daily bars, effort pie chart, goal and mood trends
- Diary: mood, feelings, thoughts and day review
- Works offline; backup and restore

## Google Sheets + Drive backend (optional, for sync across phones)

1. Open https://script.google.com and choose **New project**.
2. Replace the contents of `Code.gs` with [server/Code.gs](server/Code.gs) and save.
3. Select the function `setup`, press **Run**, and allow the permissions (Sheets, Drive, send mail).
4. **Deploy → New deployment → Web app**. Execute as **Me**, Who has access **Anyone**. Copy the URL ending in `/exec`.
5. Put that URL in [config.js](config.js) and commit.

New users then verify their email with a 6-digit code, and their data syncs between phones.

Every sync also writes each user's micro-target logs (date, goal, micro target, amount, money, note) to a Google Sheet named **goal-2027 logs**, one tab per user, so you can filter and chart them. After updating `Code.gs`, run `setup` once more and use **Manage deployments → Edit → New version**.

## Privacy
Without the backend, data stays on the phone and is never uploaded; download backups regularly.
With the backend, data is stored in the deployer's Google Drive. **The owner of that Google account can
read every user's planner and diary**, so tell anyone you share the app with. The 4-digit password is a
login lock (with lockout after wrong tries), not encryption.

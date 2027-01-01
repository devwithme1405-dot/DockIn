# DockIn

One app for a Bennett student's college day: attendance, timetable, mess, tasks, outpass, and
friends. It runs as a website (and installs from the browser), and as an Android app that adds what a
website cannot do: exact reminders, home-screen widgets, and talking to MyCamu and the LMS from the
student's own phone.

Everything is kept on the phone first, so it works with no internet. Signing in backs it up and adds
friends, groups and chat.

## Run it

Node.js 22 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

Without cloud keys it runs on this phone or laptop only. For the rest, copy `.env.example` to
`.env.local`, and see `docs/supabase-setup.md`.

## Before you push

| Command | What it proves |
| --- | --- |
| `npm run typecheck` | the types agree |
| `npm run lint` | no unused code, no server code in the browser |
| `npm test` | the rules of attendance, chat, sync, outpass, and the shape of the code |
| `npm run db:check` | the migrations run, and a student cannot read or change what is not theirs (needs a local Postgres) |
| `npm run android:check` | the Android code compiles and its MyCamu forms match |
| `node scripts/iphone-check.mjs` | the web app as an iPhone sees it: opening, refreshing, passes, a new account (needs `npm start`) |
| `node scripts/talk-check.mjs` | chats: scrolling, photos, voice, holding a message, drafts, search (needs `npm start`); `DESKTOP=1`, `THEME=dark` |
| `node scripts/admin-check.mjs` | every page and button of DockIn Admin, on a laptop and a phone (needs `npm start`) |
| `npm run build` | it builds for production |
| `node scripts/campus-check.mjs` | every screen in a real browser on a pretend phone (needs `npm start`); `WEB=android`, `WEB=iphone` or `WEB=desktop` for the website |

`npm run verify` runs all that need no server.

## Where things are

`docs/ARCHITECTURE.md` is the map of the code. `docs/SECURITY.md` is who can see what, and why.

## The Android app

`android/` is a Capacitor project. It opens the live site (with a copy inside the APK for no
internet), so a change to a screen reaches phones with a deploy; a new APK is needed only when the
Java changes. GitHub builds and signs it on every push that touches it (`apk-latest`). A commit message
with `[preview]` also builds the test APK (`apk-v3-preview`).

`android-admin/` is a small separate app that opens the admin pages. Its icon and its opening are drawn by
`node scripts/admin-icon.mjs`.

## Next.js

This version differs from older ones: read `AGENTS.md` before changing framework code.

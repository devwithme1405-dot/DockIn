# How DockIn is built

```
 phone                                         cloud
 ─────                                         ─────
 screen (src/app, src/components)
    │ reads with live queries
 phone's own database (IndexedDB, lib/db.ts)
    ▲ writes only through lib/repo, chat, social
    │
    ├── lib/sync ────────────────────────────▶ Supabase: my records (user_id = me)
    ├── lib/chat, lib/social ────────────────▶ Supabase: rows and functions, each guarded by RLS
    ├── /api/* (src/app/api → src/server) ───▶ push, AI, MyCamu and LMS for the web app
    └── DockIn.java plugins (lib/native.ts) ─▶ MyCamu and LMS straight from an Android phone
```

**The phone comes first.** A screen reads the phone's database and never waits for the network. The
network fills that database behind it. So every screen opens at once, and offline is not a special case.

## The folders

| Folder | What goes there |
| --- | --- |
| `src/app` | One file per address. It decides what is on the screen; the parts are in `components`. |
| `src/app/api` | One small file per server address: its rules, and a call into `src/server`. |
| `src/components` | What is drawn. A folder per area: `chat`, `circle`, `outpass`, `solution`, `settings`, `attendance`, `mess`, `task`, `today`, `shell`. `campus` is the new look. |
| `src/lib` | What the app knows and does; nothing is drawn here. |
| `src/lib/campus` | The new look's own logic: the map, snaps, semesters. |
| `src/server` | Code that holds keys. It never reaches a phone. |
| `supabase/migrations` | The database, in order. Run by hand, once each. |
| `android` | What only an app can do. |

A folder with an `index.ts` (`lib/chat`, `lib/social`, `lib/repo`, `lib/college`, `lib/pdfSwap`) is used
through it: `import { sendMessage } from "@/lib/chat"`. The list at its top says what each file inside does.

## Rules, checked by `tests/structure.test.ts` and lint

1. No two files import each other, however long the way round.
2. Nothing a phone downloads can reach `src/server`.
3. Secrets are read in `src/server/env.ts` only.
4. Every API route goes through `endpoint()` (`src/server/http.ts`): who may call it, how often, how big, and the body's shape are checked before any work.
5. No file over 800 lines. No unused code.

## Two looks

The new look ("campus") is on when `useCampus()` says so (`src/lib/campus/flag.ts`): in every browser, and in the
preview APK. The everyday look is what the everyday Android app has. Shared logic is in `lib`; only the drawing
differs. The map and snaps are part of the new look. Browser checks written for the everyday screens say so with
`scripts/everyday.mjs`.

### On a laptop

DockIn Admin (`/admin`) has a look of its own: `src/app/admin/admin.css` and `src/components/admin`, and nothing of the
students' looks reaches it (`html[data-admin]`, set in the head script). The page is the address (`#students/risky`,
`route.ts`), so Back always works. Its numbers come from `admin_*` functions in the database, which ask again who is
calling. `node scripts/admin-check.mjs` walks every page and button, and `android-admin/` is the same page as an app.

From 1024px the new look has a side menu, a top bar with search, and pages in columns (`src/app/campus-desktop.css`,
`src/components/desktop`, `useWide()` for what CSS alone cannot do). The pages are the phone's own, laid out again:
there is no second copy of a screen. Sheets become dialogs, a chat opens beside the list, snaps use the laptop's
camera. The menu stays usable beside an open chat or the map, so moving on goes through `leaveLayers()`
(`src/lib/backClose.ts`), which closes what is open first. `WEB=desktop node scripts/campus-check.mjs` walks it.

## MyCamu, which DockIn does not control

MyCamu can be slow, down, between semesters, or changed overnight. The same rules hold on Android
(`Camu.java`, `College.java`) and on the web (`src/server/camu`, `src/lib/camu/webSync.ts`):

- **Nothing is taken away.** Attendance, timetable, mess and history are separate questions. One that fails, or comes
  back empty, keeps its last copy and never holds back the others.
- **Signed in is signed in.** No attendance is not "not connected". "Sign in again" is shown only when MyCamu itself
  says so to every question.
- **It signs in again by itself** with the email and password login: always on the web, on Android when the parents' login
  is saved. One sign-in at a time, and a refused password is never tried twice (it could lock the login).
- **Reading is asked twice, changing once.** A pass is never sent a second time; MyCamu's own list says whether it was made.
- **When MyCamu is down** the server stops waiting for it after a few silences, and the apps ask again with longer and longer gaps.
- **Trouble is seen.** What MyCamu answered instead of attendance is in Admin, Health, "What's breaking"; "MyCamu itself" there
  says whether it is up.

`scripts/android-camu-test.sh` and `tests/camuTrouble.test.ts` play every one of these against a pretend MyCamu. A new way
of failing gets a new step there first.

## Chats

- **Staying at the newest message** is `useStick` (`src/components/chat`). It watches sizes, not messages: a picture
  that loads, the keyboard, a longer box. Only your own scrolling up lets go; sending always comes back down.
- **Photos and voice messages** are `kind: "file"`, so older versions show them as a document. They are made small on
  the phone (`src/lib/chat/media.ts`), shown at once, and the outbox sends the file, then the message. Migration 0041
  lets the server take them.
- **Answering from a notification** works with DockIn closed, so nobody is signed in then. `/api/push` puts a signed
  ticket for that one chat in the push; `/api/push/act` takes it back with the reply or the read mark, and checks again
  that the person may write there. On Android: `Notes`, `NoteAction`, and `NoteJob` for when there is no network.
- One place decides what a notification says and who gets it: `src/server/push/notes.ts`, for the app and for browsers.

`scripts/talk-check.mjs` walks the new look's chat, `scripts/chat-check.mjs` the everyday one's.

## The web app on an iPhone

iPhones have no DockIn app, so the web app does the same work another way:

- **MyCamu and the LMS** go through DockIn's server (`src/server/camu`, `src/server/lms`), with a login the student
  types in DockIn. MyCamu says a session is over in three ways (401, a redirect, its login page as an answer);
  all three mean "sign in again", never "empty".
- **Making a pass** follows MyCamu's own list, as on Android: a pass is made when it is in that list.
- **`src/lib/webApp.ts`** is what an installed web app does not get from iOS: no zooming in on a text box, room for
  the keyboard, the new version when the app comes back. `shell/PullToRefresh.tsx` is the refresh.
- **Snaps**: Safari shows CSS filters but cannot draw with them, so `lib/campus/camera.ts` works them out itself. A
  screenshot cannot be blocked on the web, and the privacy page says so.
- **Start pictures** (`public/start`) stop the white page at the start. A new iPhone size goes in `src/lib/startImages.ts`.
- **A failed question is not a no.** `lib/camu/web.ts` keeps the last known answer, or a weak signal looks like "not connected".
- The server runs in Mumbai (`vercel.json`), next to the database, MyCamu and the students.

## The database and the app can be of different ages

Vercel puts new code live in minutes; a migration is run by hand. So:

- A migration never breaks the app that is already out: it adds, and keeps what older phones call.
- New code asks for a new function through `callServer()` (`src/lib/remote.ts`). "Not there yet" is an
  ordinary answer, and it then reads the older way.
- Every migration can be run twice.

## Many students at once

- A phone asks one question on opening (`chat_pull`, `social_pull`), and the database answers starting
  from *my* chats and *my* friends. It never looks through everyone's rows. (`0039_scale.sql`)
- MyCamu and the LMS are asked by each phone for itself, with a growing pause after a failure.
- Limits (`src/server/limits.ts`) are counted in the database, so they hold across all of Vercel's machines.
- What will need attention next: Supabase Realtime. Each new message is checked against every open
  phone that listens. When there are thousands open at once, move chat to one private channel per student.

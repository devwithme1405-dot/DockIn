# Who can see what, and why

## The three doors

1. **The database** (Supabase). The key in the app is public, so anyone can send any request. What
   protects the data is row level security: each table says whose rows are whose. `npm run db:check`
   signs in as different students and tries to read, change and forge what is not theirs.
2. **The server** (`src/app/api`). Every route is an `endpoint()`: signed in or not, how many times an
   hour, how big, and the exact shape of the body. It uses the service key, which passes the database's rules,
   so a route always works on `me`, taken from the login, never on an id that came in the body.
3. **The phone** (Android). Only DockIn's own pages can call its Java. Links and shares from other apps can open
   DockIn's own screens and hand it documents, nothing else.

## Secrets

| Secret | Where it is | If it leaks |
| --- | --- | --- |
| Supabase service key | Vercel only | Make a new one in Supabase at once: it opens everything |
| `CAMU_ENC_KEY` | Vercel only | Change it; everyone connects MyCamu again on the web |
| MyCamu and LMS sessions (web) | Database, encrypted with the key above, no student can read them | They end by themselves; `unlink` deletes them |
| MyCamu and LMS sessions (Android) | The phone, encrypted by the phone's own keystore, never in a backup | |
| DockIn passwords | Supabase, as a hash only | Reset them |
| MyCamu password, web and iPhone only | Database, encrypted with `CAMU_ENC_KEY`, so DockIn can sign in again when MyCamu ends the session. Android never sends it here: MyCamu's own page takes it | Change `CAMU_ENC_KEY`, empty `camu_creds`, tell those students to change it |
| Parents' approval login (Android) | The phone, encrypted by its keystore. Stays through a logout, wiped when another student signs in | |
| APK signing key | GitHub Actions secrets | Nobody can update the app without it: keep a copy offline |

Never put a secret in the code, a commit, a chat or a screenshot. `src/server/env.ts` is the only reader.

## What is encrypted

- Everything on the way (HTTPS).
- A snap: locked on the phone before upload. Its key sits in the database, where only the sender and the people it
  was sent to can read it. So a leaked file is useless, but whoever runs the database could open one.
- Chat messages are protected by the database's rules, not end to end: whoever runs the database could read them.
  Say so plainly wherever the app talks about privacy.

## Known, and still open

- **Whose enrollment is it?** On the web the server asks MyCamu itself, and hands the phone a locked slip
  (`src/server/camu/proof.ts`) that sign-up needs. The Android app still tells the server what it read on MyCamu's page,
  and the server believes it: someone who writes their own request could register an enrollment that nobody uses yet.
  An account used in the last 30 days cannot be taken over this way. The full fix is the same slip on Android.
  Supabase's own sign-up is a second way round it: keep "Allow new users to sign up" off (the server makes accounts with
  its own key, so sign-up still works).
- Deleting an account removes its rows (every table refers to the login) and its files (`src/lib/wipeFiles.ts`).
  A new bucket must be added there.

## When something goes wrong

1. Stop it: Vercel → Deployments → the last good one → Promote. Or, for a key, make a new one.
2. Look: Admin → Health, Vercel's logs (each failure has a short code the student also sees), Supabase's logs.
3. Fix it with a test that fails first, then deploy.

## Every few months

- `npm audit --omit=dev`, and update Next.js.
- Supabase → Advisors → Security.
- Take away access that is no longer needed: GitHub tokens, admins.

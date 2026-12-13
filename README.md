# 12×30

Set a daily work goal, invite up to five friends, and track your streaks together. The default challenge is 12 hours a day for 30 days with three freezes per person.

## Play

1. Sign up with a username and password. If you have a friend's invite, open it first, choose a free color and join.
2. To host, choose your daily hours, days in a row, freezes and color. Daily goals use quarter-hour increments. Challenges last 1–365 calendar days.
3. Copy the invite link. Anyone with the link can join while there is room, so share it privately. The group can see each other's times and notes.
4. The creator presses **Start challenge**. Today is day one and the link closes. You can start solo.
5. Clock in, work and leave an optional note when you clock out. Click your own calendar blocks to correct time or notes.

A pending or active challenge takes your one spot. To leave, use the account menu. Cancelling as the host before the start closes the lobby for everyone. Leaving after the start stops your clock and preserves your previous results for the group. You cannot rejoin a running challenge. After the last day you can create or join another challenge.

## Scoring

Days run midnight to midnight Eastern (America/New_York). Overnight sessions split at midnight. Only time inside the challenge counts.

| Result | Effect |
| --- | --- |
| 🔥 Goal reached | Add one day to your streak as soon as you reach the target. |
| ❄️ Frozen | At midnight, automatically spend one freeze to keep an existing streak. The day earns no extra hours or goal credit. |
| 💀 Miss | A missed day with no available freeze resets the streak. No freeze is spent if your streak is already zero. |

Every member has a separate allowance. Time corrections recalculate streaks and freeze usage in date order. A freeze never moves the finish date.

## Local development

Use Node.js 22 and npm.

```sh
git clone https://github.com/EvanHite/12x30.git
cd 12x30
npm ci
npm run dev
```

Open [the local app](http://127.0.0.1:3000) and sign up. Without `DATABASE_URL`, development uses PGlite in `.data/pglite`.

For an optional demo, put the following in `.env.local`, leave `DATABASE_URL` unset and restart the dev server. Log in as Alex or Sam with `demo-local`. The in-memory demo resets on restart.

```dotenv
DEV_DB=memory
DEV_FIXTURES=1
DEV_NOW=2027-01-12T15:53:00-05:00
```

## Deploy

Use a dedicated Neon Postgres database and a Next.js host with HTTPS. Configure both server-side variables.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | The Neon connection string |
| `SESSION_SECRET` | A random secret of at least 32 characters. Rotating it signs everyone out. |

With `DATABASE_URL` in the shell environment, run `npm run db:setup` before deploying. New installations start empty with open signup. No email provider is required. Do not commit environment files, passwords or database exports.

### Upgrade an existing two-person installation

Back up the database, keep the existing session secret, and set `X30_LEGACY_START` to the original first day in `YYYY-MM-DD` format. Set `X30_LEGACY_FIRST` to the original blue account ID if it does not come first alphabetically. Existing accounts, timestamps, open timers, notes and passwords are preserved. The original 12-hour, 30-day board receives three freezes per person.

Run `npm run db:setup` at cutover, or supply those variables to the new deployment at runtime to perform the same transaction on its first database request. The migration renames both original tables so older builds cannot read all groups. Use a compatible build for any subsequent rollback. Remove the legacy variables on the next deploy. Repeat setup leaves existing challenges intact.

For an account reset, use `npm run db:setup -- --reset-password=USERNAME --logins=LOGINS.local.txt`. Store the generated password securely and delete the local file. A reset revokes the account's sessions.

## Checks

```sh
npm test
npm run lint
npm run build
```

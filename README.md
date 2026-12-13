# 12×30

A two-person productivity tracker for a 30-day challenge. Clock in, get to work, and leave a short note when you clock out. Both people can see the week's sessions, compare streaks, and check the full month at a glance.

| | Monday | Tuesday | Wednesday | Today |
| --- | ---: | ---: | ---: | ---: |
| Alex | 12h 05m 🔥 | 10h 18m 💀 | 12h 00m 🔥 | 6h 10m |
| Sam | 11h 50m 💀 | 12h 20m 🔥 | 12h 07m 🔥 | 4h 30m |

Each person earns 🔥 the moment they reach 12 hours. A shorter day gets 💀 only after midnight Eastern. A session that crosses midnight splits across the two dates. Correcting a session updates that day's result, the streak, and the total.

## Try it locally

Use Node.js 22 and npm.

```sh
git clone https://github.com/EvanHite/12x30.git
cd 12x30
npm ci
npm run dev
```

Open [the local app](http://127.0.0.1:3000), choose Alex or Sam, and enter `demo-local`. With no `DATABASE_URL`, development uses a local Postgres database in `.data/pglite`. The sample password applies only to new local accounts.

To explore a filled calendar, put these settings in `.env.local` and restart the dev server. Leave `DATABASE_URL` unset. This demo starts on day 12 and resets each time the server restarts.

```dotenv
NEXT_PUBLIC_CHALLENGE_START=2027-01-01
DEV_DB=memory
DEV_FIXTURES=1
DEV_NOW=2027-01-12T15:53:00-05:00
```

## Start your own challenge

1. Before creating a database, set two distinct account IDs and display names in [people.ts](src/lib/people.ts). Display names appear on the login screen. Both participants can read each other's sessions and notes.
2. Set `NEXT_PUBLIC_CHALLENGE_START` to your first day in `YYYY-MM-DD` format. The default is January 1, 2027. Change the time zone or the start of the workday in [config.ts](src/lib/config.ts) if needed.
3. Remove the demo settings beginning with `DEV_`. Restart locally or rebuild for production.

## Deploy

Use a Next.js host with HTTPS and a dedicated Neon Postgres database. Set the start date at build time and configure two server-only environment variables on the host.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | The connection string for your Neon database |
| `SESSION_SECRET` | A randomly generated secret of at least 32 characters. Rotating it signs everyone out. |

With the same `DATABASE_URL` in your shell environment, run the setup command before the first deployment. It creates the tables and writes generated passwords for missing accounts to a local file.

```sh
node --import tsx scripts/setup-db.ts --logins=LOGINS.local.txt
```

Keep that file private. Store each password in a password manager and remove the file once the passwords are saved. The repository ignores `LOGINS*`, environment files, and the local database. Production requires its own database and session secret.

## Development checks

```sh
npm test
npm run lint
npm run build
```

# Deploying Simba (free plans)

The live site uses three free services. Each one does one job:

| Part | Service | Why this one |
| --- | --- | --- |
| Website (`frontend/`) | **Vercel** Hobby | Made by the Next.js team, deploys every push to `main` |
| API (`backend/`) | **Render** free web service | Runs a normal long-running Node.js server (our order-expiry timer needs that) |
| Database | **Neon** free PostgreSQL | Does not expire (Render's free database is deleted after 30 days) |

```
Browser ──> Vercel (Next.js) ──/api/v1/*──> Render (NestJS) ──> Neon (PostgreSQL)
```

The browser only talks to Vercel. Vercel forwards `/api/v1/*` to Render, so there is no
CORS problem and the API address is never in the browser code.

## What the free plans mean (say this in an interview)

- **Render sleeps after 15 minutes without visitors.** The first visit after that waits
  about a minute while the API wakes up. Fine for a portfolio, not for a real shop.
- **Kept awake by a schedule:** `.github/workflows/keep-awake.yml` calls `/health` every
  10 minutes so visitors do not wait. GitHub pauses scheduled workflows after 60 days with
  no commits; re-enable it in the Actions tab if that happens.
- **Neon sleeps after 5 minutes without queries** and wakes in under a second.
  The health check (`/health`) does not touch the database, so it does not keep Neon awake.
- **The order-expiry timer only runs while the API is awake.** That is safe: when a buyer
  tries to pay a late deposit, the API checks the time itself and refuses (tested in Step 6).
- **The login lock is kept in memory**, so it resets when Render restarts the API. With
  more than one server it would need Redis or a database table.

## Security that comes with this setup

- HTTPS everywhere: Vercel and Render both redirect HTTP to HTTPS, and Vercel sends the
  HSTS header on `*.vercel.app` by itself, so we do not add our own.
- The API sends `nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer`
  (see `backend/src/app.setup.ts`); the website sends the same kind of headers from `next.config.js`.
- Login: 5 wrong passwords lock that phone number for 15 minutes (`LOGIN_MAX_FAILURES`,
  `LOGIN_LOCK_MINUTES`). Counted per phone, not per IP, because every login reaches the API
  through Vercel's servers.
- Secrets live only in the Render and Vercel dashboards, never in git.

## Steps (in this order)

You do the sign-ups and paste secrets yourself; never put them in the repository.

### 1. Database on Neon

1. Sign up at https://neon.com with GitHub.
2. Create a project: name `simba`, PostgreSQL 16 or newer, region **AWS Europe (Frankfurt)**
   (the same region as the API, so queries are fast).
3. On the dashboard, open **Connect**, turn **Connection pooling off**, and copy the
   connection string. It looks like
   `postgresql://USER:PASSWORD@ep-xxxx.eu-central-1.aws.neon.tech/neondb?sslmode=require`.
   Why the direct one: `prisma migrate deploy` needs a direct connection.

Expected result: a connection string you keep private (it contains a password).

### 2. API on Render

1. Sign up at https://render.com with GitHub and allow it to see `simba-supermarket`.
2. **New > Blueprint**, pick the repository. Render reads `render.yaml`.
3. It asks for the values marked `sync: false`:
   - `DATABASE_URL`: the Neon string from step 1.
   - `CORS_ORIGIN`: leave `https://localhost` for now; set it after step 3.
   - `SEED_ADMIN_PHONE` / `SEED_ADMIN_PASSWORD`: the first admin login (password: at least
     8 characters, a new one only used here).
4. Deploy. The log should show the 2 migrations applied, then
   `Seed complete: { categories: 11, products: 789, branches: 9, admins: 1 }`.
   On later deploys it says `Seed skipped`, so admin changes to prices and stock are kept.

Expected result: `https://simba-api-XXXX.onrender.com/health` shows `{"status":"ok"}` and
`/api/docs` shows the API documentation.

### 3. Website on Vercel

1. Sign up at https://vercel.com with GitHub (Hobby plan).
2. **Add New > Project**, import `simba-supermarket`.
3. Set **Root Directory** to `frontend`. Vercel detects Next.js.
4. Environment variable `BACKEND_URL` = the Render address from step 2 (no `/` at the end).
5. Deploy.

Expected result: the Vercel address shows the shop with products.

### 4. Finish

- In Render, set `CORS_ORIGIN` to the Vercel address and save (Render redeploys).
- Log in as the admin and open the dashboard.

## Updating the live site

Merge a pull request into `main`. Vercel and Render both deploy it automatically.
A new migration is applied by `npm run start:prod` when the API starts.

## If something goes wrong

| What you see | Likely cause |
| --- | --- |
| Render log: `JWT_ACCESS_SECRET must be set` | The Blueprint did not generate it; add 32+ random characters |
| Render log: `Set SEED_ADMIN_PHONE and SEED_ADMIN_PASSWORD` | Empty database and no admin settings |
| Website shows an error on the first visit | The API was asleep; reload after a minute |
| Login says "Too many wrong passwords" | 5 wrong passwords for that phone; wait 15 minutes |

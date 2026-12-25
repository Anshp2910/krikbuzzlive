# Krikbuzz Live — Deploy Settings

Last verified from this machine: 2026-12-25

This file records the exact settings used to deploy the two tiers, so the servers can be recreated or audited without re-deriving them from chat.

## Backend (Render)

- Service type: Web service
- Repository: this repo root, with the backend living in `backend/`
- Root directory: `backend`
- Runtime: Node
- Build command: `npm install --omit=dev && npm run build`
- Start command: `node dist/index.js`
- Auto-Deploy: on (new commits to the configured branch)
- Health check path: `/api/health`
- Database: MongoDB Atlas, referenced through the `DATABASE_URL` environment variable.
  The `DATABASE_URL` env var is set manually on the service, not wired through `render.yaml`
  `fromDatabase`, because the repo config uses a plain `DATABASE_URL` value.
- Environment variables:
  - `NODE_ENV=production`
  - `PORT=4000`
  - `DATABASE_URL=mongodb+srv://anshp5388_db_user:Ansh2910@anshotms.4tb2fji.mongodb.net/?retryWrites=true&w=majority&appName=anshotms`
  - `JWT_SECRET=<32+ character production secret>`
  - `CORS_ORIGIN=https://frontend-eight-kappa-abxzud278w.vercel.app`
  - `REDIS_URL=<redis connection string>` if Redis is available; otherwise leave it unset and the app falls back to in-memory rate limiting + local WebSocket dispatch
  - `NVIDIA_API_KEY=<nvidia api key>` if AI commentary is enabled
  - Optional demo seeding: `SEED_DEMO_USERS=true`, `DEMO_FAN_PASSWORD`, `DEMO_ADMIN_PASSWORD`
- Note on `npm install`: Render's build command intentionally uses `npm install --omit=dev`, not `npm ci`, because there is no committed `backend/package-lock.json`.
- Note on degraded mode: if `DATABASE_URL` is a PostgreSQL URL, the backend still starts in a degraded
  in-memory mode and logs a warning. Fix `DATABASE_URL` and restart for MongoDB features to work.

## Frontend (Vercel)

- Framework: Next.js
- Build command: `npm run build:frontend` (from the repo root)
- Output directory: `frontend/.next`
- Development command: `npm run dev`
- Install command: `npm install`
- Environment variables:
  - `NEXT_PUBLIC_BACKEND_URL=<backend-origin>`
  - any other frontend env vars required by `frontend/.env*` files
- The deployed frontend origin for this project is the Vercel preview
  domain `https://frontend-eight-kappa-abxzud278w.vercel.app`.
- The alias `https://frontend-anshp2910s-projects.vercel.app` is currently broken.
  It redirects all traffic to `vercel.com/sso-api` and breaks same-origin fetches
  such as `/manifest.json`. Do not use it until the Vercel domain alias is fixed.
- The frontend connects to the backend over WebSocket at the backend origin,
  so it must know the deployed backend URL at build/runtime via
  `NEXT_PUBLIC_BACKEND_URL`.

## Database

- Target name in app config: `mongodb`
- Provider: MongoDB Atlas
- Connection is supplied to the backend via `DATABASE_URL`.

## Local behavior notes

- The backend build compiles to `backend/dist`.
- The backend starts by running `node dist/index.js`.
- If `DATABASE_URL` is a PostgreSQL URL, the backend starts in a degraded in-memory mode
  instead of crashing at `validateDatabaseUrl()` time.

## Startup checklist

1. Set `DATABASE_URL` to the MongoDB Atlas string.
2. Set `JWT_SECRET` to a production secret of at least 32 characters.
3. Set `CORS_ORIGIN` to the frontend origin.
4. On Render: use build command `npm install --omit=dev && npm run build` and start command `node dist/index.js`.
5. On Vercel: use build command `npm run build:frontend` and output directory `frontend/.next`.

# Krikbuzz Live — Deploy Settings

Last verified from this machine: 2026-12-21

This file records the exact settings used to deploy the two tiers, so the
servers can be recreated or audited without re-deriving them from chat.

## Backend (Render)

- Service type: Web service
- Repository: this repo root, with the backend living in `backend/`
- Root directory: `backend`
- Runtime: Node
- Build command: `npm install && npm run build && npx prisma generate`
- Start command: `npx prisma migrate deploy && npx prisma db seed && npm start`
- Auto-Deploy: on (new commits to the configured branch)
- Health check path: `/api/health`
- Database: PostgreSQL, attached and referenced through the `DATABASE_URL`
  environment variable. The `DATABASE_URL` env var is set manually on the
  service, not wired through `render.yaml` `fromDatabase`, because the repo
  config made Render otherwise fall back to the unreachable local connection.
- Environment variables:
  - `NODE_ENV=production`
  - `DATABASE_URL=<postgresql-connection-string-from-attached-database>`
  - `DATABASE_TARGET=prosql`
  - any other app-specific vars required by `backend/src/config/env.ts`
    (e.g. `JWT_SECRET`, `REDIS_URL` if the app still needs them)
- Note on `npm ci`: Render's build command intentionally uses `npm install`,
  not `npm ci`, because there is no committed `backend/package-lock.json`.

## Frontend (Vercel)

- Framework: Next.js
- Build command: `npm run build` (from the `frontend` folder)
- Output directory: `.next`
- Development command: `npm run dev`
- Install command: `npm install`
- Environment variables:
  - `NEXT_PUBLIC_BACKEND_URL=<backend-origin>`
  - any other frontend env vars required by `frontend/.env*` files
- The frontend connects to the backend over WebSocket at the backend origin,
  so it must know the deployed backend URL at build/runtime via
  `NEXT_PUBLIC_BACKEND_URL`.

## Database

- Target name in app config: `prosql`
- Provider: PostgreSQL
- Connection is supplied to the backend via `DATABASE_URL`.

## Local behavior notes

- `backend/prisma/schema.prisma` generator writes to
  `../node_modules/.prisma/client`.
- `backend/prisma.config.ts` skips environment variable loading during
  `prisma generate`, so `prisma generate` does not need `DATABASE_URL` to
  run locally.
- Local `prisma generate` currently fails on this machine because the installed
  `@prisma/client` runtime package does not include `runtime/wasm.js`. The
  generator tries to copy that file into `.prisma/client/runtime`, and the copy
  fails with `ENOENT`. This is a local install/toolchain issue on this machine;
  it does not change the deploy commands above.

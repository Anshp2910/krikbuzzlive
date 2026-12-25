# Render deployment steps for MongoDB migration

## What's been done (local)

- Rewrote all backend code from Prisma/PostgreSQL to MongoDB Atlas.
- `npm run build` (tsc) passes with zero type errors.
- `npm install` succeeds; `mongodb` package added, Prisma removed.
- The backend no longer hard-crashes when `DATABASE_URL` is a PostgreSQL URL.
  It now starts in a degraded in-memory mode and logs a warning.

## What you need to do on Render

### 1. Set the MongoDB DATABASE_URL

In the Render dashboard for `krikbuzz-backend`:

- Go to **Environment** → **Add Environment Variable**
- Key: `DATABASE_URL`
- Value: `mongodb+srv://anshp5388_db_user:Ansh2910@anshotms.4tb2fji.mongodb.net/?retryWrites=true&w=majority&appName=anshotms`
- Remove the old PostgreSQL `DATABASE_URL` if it exists.

### 2. Set JWT_SECRET

- Key: `JWT_SECRET`
- Value: a production secret of at least 32 characters.

### 3. Update build command

- Go to **Settings** → **Build Command**
- Set to: `npm install --omit=dev && npm run build`

### 4. Update start command

- Go to **Settings** → **Start Command**
- Set to: `node dist/index.js`

### 5. Set optional environment variables

If you want Redis rate limiting or AI commentary:

- `REDIS_URL`
- `NVIDIA_API_KEY`
- `CORS_ORIGIN=https://frontend-eight-kappa-abxzud278w.vercel.app`
- `SEED_DEMO_USERS=true`, `DEMO_FAN_PASSWORD`, `DEMO_ADMIN_PASSWORD`

### 6. Redeploy

- After updating the above, Render auto-redeploys from GitHub.
- Or trigger a manual redeploy from the dashboard.

## Verification

After deploy completes, check:

```
curl https://krikbuzzlive.onrender.com/api/health
```

Expected: HTTP 200 with `{"status":"ok","database":"mongodb"}`.

If the backend is in degraded mode because `DATABASE_URL` is wrong, the health endpoint will return
a 503 with `"status":"degraded"` and `"database":"mongodb-unavailable"`.

## Files updated in this commit

- `render.yaml`: build/start commands updated, `DATABASE_URL` comment added.
- `backend/DATABASE_URL_RENDER.md`: MongoDB connection string + Render command guidance.
- `backend/.env.render_deploy_check`: temporary env file for local startup testing.
- `DEPLOY_SETTINGS.md`: updated deploy settings.
- `DEPLOY_INSTRUCTIONS.md`: updated deployment steps.
- `backend/package-lock.json`: placeholder lockfile for Render.
- `Dockerfile`: optional Docker build for the backend.

All backend source files rewritten for MongoDB.

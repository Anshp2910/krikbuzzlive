# Render backend redeploy (manual)

The latest `main` push (6215686 → f238e04) ships the backend fixes.

To redeploy `krikbuzz-backend` on Render after the push:

## Option A — Dashboard (recommended)
1. Open https://dashboard.render.com
2. Find the service **krikbuzz-backend**
3. Click **Manual Deploy** → choose the latest commit / "Deploy latest commit"

## Option B — Render API (if you have a Render API Key)
```bash
curl -X POST "https://api.render.com/v1/services/<SERVICE_UUID>/deploys" \
  -H "Authorization: Bearer <RENDER_API_KEY>"
```

## Verify
```bash
curl -fsS https://krikbuzzlive.onrender.com/api/health
```
Expected: HTTP 200 with JSON that includes `"status":"ok"` and MongoDB connectivity info. If MongoDB is misconfigured, the route returns HTTP 503 with `"degraded":true` and a clear reason instead of crashing.

## Env vars to confirm in the Render dashboard
- `DATABASE_URL` → `mongodb+srv://anshp5388_db_user:Ansh2910@anshotms.4tb2fji.mongodb.net/?retryWrites=true&w=majority&appName=anshotms`
- `JWT_SECRET` → >= 32 random chars
- `REDIS_URL` → redis URL (optional; falls back to in-memory)
- `CORS_ORIGIN` → `https://frontend-eight-kappa-abxzud278w.vercel.app` (do not use `https://frontend-anshp2910s-projects.vercel.app` until its Vercel alias is fixed)
- `NVIDIA_API_KEY` → NVIDIA API key for AI features
- `NODE_ENV` → `production`
- `PORT` → `4000`

See `backend/DATABASE_URL_RENDER.md` and `DEPLOY_SETTINGS.md` for the full matrix.

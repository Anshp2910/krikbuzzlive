# Render deployment steps for MongoDB migration

## What's been done (local)
- Rewrote all backend code from Prisma/PostgreSQL to MongoDB Atlas.
- `npm run build` (tsc) passes with zero type errors.
- `npm install` succeeds; `mongodb` package added, Prisma removed.

## What you need to do on Render

### 1. Set the MongoDB DATABASE_URL
In the Render dashboard for `krikbuzz-backend`:
- Go to **Environment** → **Add Environment Variable**
- Key: `DATABASE_URL`
- Value: `mongodb+srv://anshp5388_db_user:ANSH%402910@anshotms.4tb2fji.mongodb.net/ANSHOTMS?retryWrites=true&w=majority&appName=anshotms`
- Remove the old PostgreSQL `DATABASE_URL` if it exists.

### 2. Update build command
- Go to **Settings** → **Build Command**
- Set to: `npm install && npm run build`
- Remove any `npx prisma generate` from the command.

### 3. Update start command
- Go to **Settings** → **Start Command**
- Set to: `npm start`
- Remove any `npx prisma migrate deploy && npx prisma db seed` from the command.

### 4. Redeploy
- After updating the above, Render auto-redeploys from GitHub.
- Or trigger a manual redeploy from the dashboard.

## Verification
After deploy completes, check:
```
curl https://krikbuzzlive.onrender.com/api/health
```
Expected: HTTP 200 with `{"status":"ok","mongodb":true,...}`.

## Files updated in this commit
- `render.yaml`: build/start commands updated, DATABASE_URL comment added.
- `backend/DATABASE_URL_RENDER.md`: MongoDB connection string + Render command guidance.
- All backend source files rewritten for MongoDB.

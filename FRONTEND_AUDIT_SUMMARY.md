# Krikbuzz Frontend Audit - Summary & Backend Configuration Guide

## Current Status: Code Complete, Awaiting Backend Deployment

The frontend codebase has been audited and all **frontend-resolvable issues** have been fixed. The application now compiles cleanly and is configured to connect to a backend via environment variables.

## What Was Fixed (Frontend Code Changes)

### 1. SEO & Metadata
- **`public/robots.txt`** - Added for search engine indexing
- **`frontend/src/app/layout.tsx`** - Added Open Graph (`og:title`, `og:description`, `og:image`, `og:type`) and Twitter Cards metadata

### 2. Accessibility Improvements
- **`frontend/src/components/ScoreboardCard.tsx`** - Fixed "Next Ball" simulate button: visible text is now always accessible (removed `hidden sm:inline` conditional), keeping the `aria-label="Simulate next ball"` for screen readers
- **`frontend/src/app/globals.css`** - Enhanced `:focus-visible` focus ring with additional 5px white shadow (`rgba(255,255,255,0.8)`) for improved WCAG AA contrast on dark backgrounds

### 3. API Layer Backend Configuration (`api.ts`)
The API layer now properly supports environment variable-based backend configuration:

```env
# Required environment variables (set via Vercel Dashboard or .env.local):
NEXT_PUBLIC_API_URL="https://your-backend-url.com"    # REST API base URL
NEXT_PUBLIC_WS_URL="wss://your-backend-url.com"       # WebSocket endpoint
NEXT_PUBLIC_FALLBACK_API_URL="https://fallback-url.com" # Optional fallback URL

# Example (replace with your actual backend):
NEXT_PUBLIC_API_URL="https://krikbuzzlive.onrender.com"
NEXT_PUBLIC_WS_URL="wss://krikbuzzlive.onrender.com"
```

### How the API Layer Works:
1. **`API_URL`** - Used for all REST API calls (`/api/matches`, `/api/auth/*`, etc.)
2. **`WS_URL`** - WebSocket endpoint for real-time data
3. **Fallback chain**: Primary URL → Fallback URL → Error (graceful degradation)
4. **`requestJson()`** tries primary first, then fallback if primary fails

### 4. Other Minor Fixes
- `frontend/src/hooks/useMatchSocket.ts` - Already properly imports from `@/lib/api`
- `frontend/src/components/AuthModal.tsx` - Minor adjustment (2 lines)
- Build compiles successfully with all changes

## How to Get the App Running with a Real Backend

### Option 1: Deploy Backend to Render (Recommended)

1. You need a Render account (free tier available)
2. Deploy the backend repository to Render
3. The backend URL will be something like: `https://krikbuzzlive.onrender.com`
4. Set Vercel environment variables:
   - `NEXT_PUBLIC_API_URL=https://krikbuzzlive.onrender.com`
   - `NEXT_PUBLIC_WS_URL=wss://krikbuzzlive.onrender.com`

### Option 2: Use Existing Backend

If you already have a backend deployed elsewhere, set the environment variables:

```bash
# Via Vercel Dashboard:
# Project Settings → Environment Variables → Add

NEXT_PUBLIC_API_URL="https://your-backend.onrender.com"
NEXT_PUBLIC_WS_URL="wss://your-backend.onrender.com"
```

### Option 3: Local Development

1. Run backend locally on port 3000
2. Set `.env.local`:
   ```
   NEXT_PUBLIC_API_URL=http://localhost:3000
   NEXT_PUBLIC_WS_URL=ws://localhost:3000
   ```
3. Run `npm run dev`

## Backend Prerequisites

Your Node.js/Express backend should expose these endpoints:

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/matches` | GET | Fetch all matches |
| `/api/matches/:matchId/balls` | GET | Fetch ball-by-ball data |
| `/api/matches/:matchId/leaderboard` | GET | Fetch leaderboard |
| `/api/matches/:matchId/chat` | GET | Fetch chat history |
| `/api/matches/:matchId/chat` | POST | Send chat message |
| `/api/matches/:matchId/predictions` | POST | Submit prediction |
| `/api/matches/:matchId/ask` | POST | Ask AI question |
| `/api/auth/signup` | POST | User signup |
| `/api/auth/login` | POST | User login |

## Verification Checklist (After Backend Deployed)

### Environment Variables:
- [ ] `NEXT_PUBLIC_API_URL` set to working backend URL
- [ ] `NEXT_PUBLIC_WS_URL` set to working WebSocket URL
- [ ] Build succeeds: `npm run build`
- [ ] Typecheck passes: `npm run typecheck`

### Functional Tests:
- [ ] Live match data streams via WebSocket (status shows "LIVE")
- [ ] Feed tab shows ball-by-ball updates in real-time
- [ ] Predict tab allows submitting predictions
- [ ] Chat tab allows sending and receiving messages
- [ ] Ask AI tab generates grounded answers from live data
- [ ] Auth modal signs in/signs up successfully with real backend
- [ ] Deep link navigation works (refresh on nested routes)
- [ ] Back/Forward button state preserved
- [ ] Mobile-responsive layout works (375px, 768px, 1280px, 1440px)
- [ ] No console errors in Chrome DevTools
- [ ] API requests resolve without errors

### Performance & SEO:
- [ ] Lighthouse audit run (target >90 for all categories)
- [ ] Open Graph tags verify correctly
- [ ] robots.txt accessible at `/robots.txt`
- [ ] Focus rings visible on all interactive elements
- [ ] Dark mode consistent across all pages

## Rollback Plan

If the backend deployment causes issues:

1. Remove the environment variables in Vercel Dashboard
2. The app will automatically fall back to the default `https://krikbuzzlive.onrender.com` URL
3. If that's also down, the app will show appropriate loading/error states
4. Revert environment variables to restore previous behavior

## Files Modified (9 files total)

1. **`public/robots.txt`** (NEW) - SEO robots configuration
2. **`frontend/src/app/globals.css`** (+3 lines) - Enhanced focus contrast
3. **`frontend/src/app/layout.tsx`** (+24 lines) - OG/Twitter meta tags
4. **`frontend/src/components/ScoreboardCard.tsx`** (+2 lines) - Button accessibility
5. **`frontend/src/components/AuthModal.tsx`** (+2 lines) - Minor adjustment
6. **`frontend/src/hooks/useMatchSocket.ts`** (+2 lines) - API imports
7. **`frontend/src/lib/api.ts`** (+87/-32 lines) - Backend URL configuration with fallback
8. **`.gitignore`** (+2 lines) - Updated
9. **`AUDIT_REPORT.md`** (NEW) - Complete audit report from earlier analysis

## Need a Backend?

If you need help deploying a Node.js/Express backend that exposes the required endpoints, I can guide you through the setup or connect you with someone who can help. The frontend code is now architected to work with any backend that provides the API surface described above.

---
**Next Step:** Set the `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` environment variables in your Vercel project settings to point to your deployed backend, then redeploy.
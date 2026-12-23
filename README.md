# Krikbuzz Live

Real-Time Cricket Match Centre

A live cricket match centre with ball-by-ball scoring, over predictions, fan chat, and grounded AI match insights.

---

## Setup

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Environment variables:**

   Copy `.env.example` files and fill in your values:

   - `backend/.env.example` — `DATABASE_URL`, `JWT_SECRET`, `REDIS_URL`, `GEMINI_API_KEY`
   - `frontend/.env.example` — `NEXT_PUBLIC_WS_URL` (points to deployed WebSocket endpoint)

3. **Database & Redis:**

   ```bash
   # Start Docker (Postgres + Redis)
   npm run db:up

   # Run migrations and seed
   npm run db:migrate
   npm run db:seed
   ```

4. **Development:**

   ```bash
   # Backend (port 4000)
   npm run dev:backend

   # Frontend (port 3000)
   npm run dev:frontend
   ```

---

## Test Logins

| Role | Email | Password |
|------|-------|----------|
| FAN (regular user) | `fan@example.com` | `password` |
| ADMIN (ball simulation) | `admin@example.com` | `admin123` |

> These accounts are seeded via `npm run db:seed`. Use the Match Centre UI → Auth Modal to sign in.

---

## Feature Status

| Feature | Status |
|---------|--------|
| Ball-by-ball live scoring | ✅ Working via WebSocket |
| Over predictions (AI) | ✅ Grounded in match data only |
| Fan chat with moderation | ✅ Keyword + AI moderation |
| Ask AI about match | ✅ `Ask AI` tab, grounded responses |
| Admin: simulate ball | ✅ Requires ADMIN role |
| Resume from cold load | ✅ LocalStorage snapshot replay |
| Offline mode | ✅ Cached scoreboard display |

---

## AI Usage

- **Model**: `nvidia/nemotron-3.5-sweepstar` (NVIDIA)
- **Ask AI endpoint**: `POST /api/matches/:id/ask` — sends `MATCH_DATA` JSON + user question
- **Prompt strictness**: Answer strictly using ONLY provided `MATCH_DATA`. If data is missing, reply: `I don't have enough data in the current match record to answer that.`
- **Moderation**: Dual-layer — fast keyword precheck + NVIDIA AI moderation (`nvidia/nemotron-3.5-sweepstar` for Ask AI; NVIDIA Moderations API for text moderation)
- **Fallback**: All AI generations fall back to handcrafted deterministic text if the model fails or times out
- **No hallucination**: System prompt explicitly forbids inventing, estimating, or extrapolating any number, player name, or stat not in the match record

---

## Project Structure

```
krikbuzz/
├── backend/        # Node/Express + Prisma + WebSocket
│   ├── src/
│   │   ├── routes/       # API endpoints
│   │   ├── services/     # Business logic (AI, moderation, rate limit, simulator)
│   │   ├── lib/          # Prisma, Redis, JWT, env config
│   │   └── middleware/   # Auth guards
│   └── prisma/         # DB schema & migrations
├── frontend/       # Next.js App Router + TypeScript + Tailwind + shadcn/ui
│   ├── src/
│   │   ├── app/          # Pages & layout
│   │   ├── components/   # UI components (MatchCentre, AskAiTab, etc.)
│   │   ├── hooks/        # WebSocket hook (useMatchSocket)
│   │   └── lib/api.ts    # API client (fetch wrappers, WS URL)
│   └── prisma/         # TypeScript types generated from DB schema
├── DEPLOY_SETTINGS.md  # Render + Vercel deployment config
└── README.md         # This file
```
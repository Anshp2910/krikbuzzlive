# Krikbuzz Live — Architecture

## High-Level Diagram

```mermaid
flowchart TD
  subgraph Client [Browser / Vercel Frontend]
    direction LR
    UI[Next.js App Router UI]
    WS[WebSocket Client] -- /ws?matchId=... -->|WebSocket| Backend
    API[fetch / REST] -- HTTPS -->|REST API| Backend
    Auth[Auth Modal] -->| JWT token | Backend
  end

  subgraph Backend [Render Node.js Backend]
    direction LR
    Expr[Express Router] -->|Routes| WSHub[ReplaySafeWsHub]
    Expr -->|HTTP| AIService[AiService (Gemini 2.5 Flash)]
    Expr -->|HTTP| Moderation[Moderation Service]
    Expr -->|SQL| PostgreSQL[(PostgreSQL DB)]
    Expr -->|Pub/Sub| Redis[(Redis — optional, free tier disabled)]
    WSHub -->|publishBall|| WSHub
    WSHub -->|publishChat|| WSHub
    WSHub -->|publishLeaderboard|| WSHub
    WSHub -->|publishInningsSummary|| WSHub
  end

  subgraph Data [Data Layer]
    direction LR
    Prisma[Prisma Client] <-->|queries / writes| PostgreSQL
    RedisDB[Redis] <-->|pub/sub messages| WSHub
  end

  style Client fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
  style Backend fill:#e8f5e9,stroke:#388e3c,stroke-width:2px
  style Data fill:#fff3e0,stroke:#fb8c00,stroke-width:2px
```

---

## Data Model (Prisma Schema Summary)

The application uses a single PostgreSQL database with the following core models:

| Model | Key Fields | Relationships |
|-------|-----------|--------------|
| **User** | `id`, `email` (unique), `passwordHash`, `name`, `role` (`FAN` \| `ADMIN`) | `⦁ 1:N` `predictions`, `chatMessages` |
| **Match** | `id`, `teamA`, `teamB`, `status` (`LIVE` \| `COMPLETED`), `currentInnings`, `currentSeq`, `oversLimit` (default 20) | `⦁ 1:N` `balls`, `predictions`, `chatMessages` |
| **Ball** | `id`, `seq`, `innings`, `over`, `ballInOver`, `runs`, `extras`, `extraType`, `isLegal`, `isWicket`, `wicketType`, `striker`, `nonStriker`, `bowler`, `commentary` | `⇞ N:1` `Match` (cascade delete) <br> `@@unique([matchId, seq])` <br> `@@index([matchId, innings, over])` |
| **Prediction** | `id`, `innings`, `over`, `bucket` (`0-5` \| `6-10` \| `11+`), `pointsAwarded` | `⇞ N:1` `Match`, `⇞ N:1` `User` <br> `@@unique([userId, matchId, innings, over])` |
| **ChatMessage** | `id`, `text`, `createdAt` | `⇞ N:1` `Match`, `⇞ N:1` `User` <br> `@@index([matchId, createdAt])` |

**Key constraints:**

- `Ball`: unique sequence per match; indexed by `(matchId, innings, over)` for fast "current over" queries.
- `Prediction`: unique per user per `(matchId, innings, over)` — prevents double-prediction.
- `ChatMessage`: indexed by `(matchId, createdAt)` for reverse-chronological fetch.

---

## Trade-offs & Design Decisions

| Area | Decision | Rationale |
|------|----------|-----------|
| **Real-time delivery** | **WebSocket (`/ws`)** vs. long-polling | WebSocket provides sub-second latency for ball events. `ReplaySafeWsHub` adds cold-load resilience by replaying stored ball history on connect. |
| **DB choice** | **PostgreSQL** vs. MongoDB | Chosen for strong relational guarantees (ball sequencing, prediction uniqueness), ACID migrations via Prisma, and existing team expertise. JSONB not needed — schema is well-defined. |
| **AI integration** | **NVIDIA** (`nvidia/nemotron-3.5-sweepstar`) via NVIDIA API | Generates ball commentary, innings summaries, and Ask AI answers. Strict system prompt enforces "grounded only" responses — no hallucination of stats not in match data. |
| **Moderation** | **Dual-layer**: keyword precheck + NVIDIA Moderations API | Keyword precheck is instant (no API call) and catches overtly harmful text. NVIDIA Moderations API handles nuanced cases; falls back to allowing if the API fails or times out. |
| **Redis** | Optional, free tier disabled in Render | Used only for chat rate limiting. Disabled on free tier Render plan; fallback to in-memory rate limiting (`memoryWindows` map). |
| **State persistence** | **LocalStorage snapshot** in frontend | Enables cold-load resumption — when a user returns to a match, the last cached snapshot restores scoreboard/balls instantly while WebSocket reconnects. |
| **Deployment** | **Backend on Render**, **Frontend on Vercel** | Render provides managed Postgres + Node hosting with automatic deploys on git push. Vercel serves the Next.js App Router with zero-config SSRs and edge-friendly assets. |
| **Environment separation** | `.env.example` + `.env.local.example` | Example values committed for onboarding; local overrides (`JWT_SECRET`, `REDIS_URL`) keep dev experience smooth without exposing secrets. |
| **API versioning** | Not implemented (v1 implied) | Internal tool; public surface kept stable. If versioning is needed later, prefix with `/api/v1/`. |

---

## Diagrams & References

- **Deployment config**: `DEPLOY_SETTINGS.md` — Render Web service (`backend/`), Vercel (`frontend/`).
- **DB schema**: `backend/prisma/schema.prisma` — full Prisma model definitions.
- **API surface**: `backend/src/routes/` — Express routers; `frontend/src/lib/api.ts` — client helpers.
- **WebSocket**: `backend/src/services/wsHub.ts` — `ReplaySafeWsHub` with heartbeat, replay, and buffered event flush.
- **AI prompts**: `backend/src/services/ai.ts` — `ASK_MATCH_SYSTEM_PROMPT` enforces grounded answers only.
- **Moderation**: `backend/src/services/moderation.ts` — keyword blocklist + Gemini JSON output.
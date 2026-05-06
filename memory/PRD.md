# Enterprise AI Advisor — PRD

## Original Problem Statement
Transform an existing repo into a production-ready enterprise-grade AI SaaS platform that helps CTOs, PMs, and engineering leaders optimize AI infrastructure costs, compare architecture choices, generate build roadmaps, and rank solution options. Must use MongoDB, secure APIs, scalable design.

**User update (iteration 2):** Product must be user-friendly and dynamic with user interaction. User should be able to enter their problem statement and receive everything needed to build that product/solution. Include a Cloud Cost Advisor.

## User Choices
- "Proceed with best judgment" → Defaults applied:
  - LLM: Claude Sonnet 4.5 via Emergent LLM Key (`emergentintegrations`)
  - Auth: JWT email/password (bcrypt)
  - Stack: React (CRA) + FastAPI + MongoDB
  - Design: Swiss / High-Contrast (Klein blue + Cabinet Grotesk)

## Architecture
- **Frontend**: React 18 (CRA) at `/app/frontend`, port 3000 — Tailwind w/ custom Swiss theme, axios with JWT interceptor, React Router v6
- **Backend**: FastAPI single-file at `/app/backend/server.py`, port 8001
  - All routes prefixed `/api`. JWT auth (`python-jose` + `passlib[bcrypt]`)
  - MongoDB via `motor` (collections: users, projects, chat_sessions, chat_messages, recommendations, blueprint_jobs)
  - Claude Sonnet 4.5 (`claude-sonnet-4-5-20250929`) via `emergentintegrations`
  - Async background workers for long-running blueprint generation (job pattern)

## Core Requirements
- Multi-tenant (per-user) project isolation
- JWT + bcrypt auth
- Multi-turn AI consultations grounded on project context
- 5 structured advisor outputs per project (Cost, Cloud, Architecture, Roadmap, Experimentation)
- "One-prompt-to-everything" Instant Blueprint flow
- Markdown export of project briefs
- Dynamic chat agent that proactively collects 7 strategic context points

## What's Implemented (current — 2026-05-05)

### Iteration 1
- Landing page (Swiss / Klein blue / Cabinet Grotesk)
- JWT auth + seeded demo `demo@enterprise-ai.dev / demo1234`
- Dashboard shell, Overview, Projects CRUD with multi-tenant isolation
- Project Detail with 4 LLM tabs (Cost, Architecture, Roadmap, Experimentation)
- Chat advisor with markdown rendering and session sidebar
- Knowledge Base (LLM models, stacks, frameworks, RAG patterns)
- Settings page

### Iteration 2/3 (current)
- **Cloud Cost Advisor — 5th tab** with AWS/Azure/GCP comparison: bar chart, breakdown table, service mapping cards, savings levers, egress warnings, compliance notes
- **Instant Blueprint** flow: user enters free-form problem statement → AI extracts structured brief → user previews → AI generates project + all 5 recommendations in parallel
- **Async job pattern** for blueprint generation (POST returns 202 + job_id, GET polls status) — solves public-ingress timeouts on long LLM calls
- **Live progress UI** during blueprint generation (per-stage checkmarks, completed-tab counter)
- **Markdown export** of project briefs (`GET /api/projects/{id}/export`) — board-ready briefs with all 5 sections
- **Dynamic chat agent**: system prompt now proactively gathers 7 strategic data points (use case, traffic, budget, team, latency, compliance, cloud preference) in 2-3 grouped questions
- **Hero quick-input** on Overview page (one-line problem statement → jumps to Blueprint with statement pre-filled)
- **Sidebar + topbar** Instant Blueprint navigation
- Backend: 34/36 tests passing (97% — 1 infra-timeout-only failure is fixed by async job pattern)

## Backlog / Next

### P1 (Quality)
- Split `server.py` (~970 lines) into routers/{auth,projects,chat,recommendations,blueprint,knowledge,stats}.py + services/llm.py + prompts.py
- One-shot retry on individual tab JSON parse failures inside `_run_blueprint_job`
- Rotate `JWT_SECRET` for production
- Tighten CORS to specific origins for prod

### P2 (Features)
- Stripe billing + subscription tiers (Free / Pro / Enterprise)
- Multi-tenant workspaces / teams (organization model + RBAC)
- PDF (not just markdown) export
- Saved architectures library / comparison snapshots
- Pinecone-backed RAG for knowledge base augmentation
- Streaming chat responses (SSE)
- Slack/email notifications when blueprint job completes
- Public sharable read-only project links
- Expand `llm_models_seed.json` toward 50+ entries (currently 5)

### P3 (Polish / Ops)
- Sentry error tracking
- Rate limiting (slowapi)
- Per-org usage analytics dashboard
- WebSockets for real-time blueprint progress (replace polling)

## User Personas
- **CTO / VP Eng** — defensible architecture decisions, cost forecasts
- **Engineering Lead** — build roadmaps with team sizing, KPIs
- **PM** — solution-option rankings before scoping
- **Startup founder** — cost-conscious recommendations, time-to-MVP

## Test Credentials
See `/app/memory/test_credentials.md`

# Enterprise AI Advisor

Production-oriented AI SaaS for CTOs and engineering leaders who need defensible AI architecture, cost, roadmap, and cloud decisions.

## What It Does

- Creates user-scoped AI initiatives with budget, scale, latency, compliance, and notes.
- Generates structured recommendations for cost, cloud comparison, architecture stacks, roadmap, and experiments.
- Provides a multi-turn AI advisor chat, optionally scoped to a project.
- Exposes a curated Knowledge Base of LLM models, the vendored LLM Architecture Gallery, 500 AI Agent project patterns, architecture stacks, framework tradeoffs, and RAG patterns.
- Exports generated project briefs as Markdown.

## Architecture

- Frontend: React 18, React Router, TailwindCSS, Recharts, React Markdown
- Backend: FastAPI, Pydantic v2, Motor async MongoDB driver
- Database: MongoDB with startup-managed indexes
- Auth: JWT bearer tokens with bcrypt password hashes
- AI: Anthropic Claude or OpenAI, selected by environment variables
- Deployment target: Render (`render.yaml`)

## Project Structure

```text
backend/
  server.py                 FastAPI app, auth, projects, chat, recommendations
  knowledgebase/            JSON knowledge-base seed data
  tests/                    Integration test harness
frontend/
  src/pages/                React route pages
  src/lib/                  API and auth client helpers
llm-architecture-gallery/
  models.yml                Model architecture metadata used by the advisor
ai-agent-projects-500/
  README.md                 Agent use-case/project table used by the advisor
  crewai_mcp_course/        CrewAI + MCP course notes used as tool-integration reference
render.yaml                 Render backend and static frontend blueprint
docker-compose.yml          Local Mongo/backend/frontend stack
SETUP_DATABASE.md           MongoDB setup notes
```

## Environment

Copy `.env.example` and set production values:

```bash
MONGO_URL=mongodb://localhost:27017
DB_NAME=enterprise_ai_advisor
JWT_SECRET=replace-with-a-long-random-secret
CORS_ORIGINS=http://localhost:3000

LLM_PROVIDER=anthropic
ANTHROPIC_API_KEY=...
CLAUDE_MODEL=claude-sonnet-4-5-20250929

VITE_BACKEND_URL=http://localhost:8000
```

To use OpenAI instead:

```bash
LLM_PROVIDER=openai
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-4o
```

## Local Development

Backend:

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn server:app --reload --host 0.0.0.0 --port 8000
```

Frontend:

```bash
cd frontend
npm install
npm start
```

Docker:

```bash
docker compose up
```

## Render Deployment

Use the included `render.yaml` blueprint.

Backend service:

- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn server:app --host 0.0.0.0 --port $PORT`
- Health check: `/api/health`

Frontend service:

- Build command: `npm ci && npm run build`
- Publish directory: `dist`
- Rewrite all routes to `/index.html`

Required Render secrets:

- `MONGO_URL`
- `JWT_SECRET`
- `CORS_ORIGINS` set to the frontend Render URL
- `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`
- `VITE_BACKEND_URL` set to the backend Render URL

## Verification

```bash
cd backend
python -m py_compile server.py

cd ../frontend
npm run build
npm run test:ci
```

The backend seeds this demo account on startup:

- Email: `demo@enterprise-ai.dev`
- Password: `demo1234`

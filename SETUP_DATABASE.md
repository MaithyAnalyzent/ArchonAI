# MongoDB Setup Guide

Enterprise AI Advisor uses MongoDB as its primary database. The FastAPI backend creates required indexes at startup and seeds a demo account only when it does not already exist.

## Local Development

Start MongoDB with Docker:

```bash
docker compose up mongo
```

Use these backend environment variables:

```bash
MONGO_URL=mongodb://localhost:27017
DB_NAME=enterprise_ai_advisor
JWT_SECRET=replace-with-a-long-random-secret
```

## Collections

The backend manages these collections:

- `users`: JWT-authenticated user profiles with bcrypt password hashes
- `projects`: user-scoped AI initiatives
- `chat_sessions`: user-scoped advisory conversations
- `chat_messages`: chronological user and assistant messages
- `recommendations`: generated cost, cloud, architecture, roadmap, and experiment outputs
- `blueprint_jobs`: async Instant Blueprint job state

## Indexes

Created automatically on startup:

- Unique `users.email` and `users.id`
- Unique `projects.id`, plus `projects.user_id + created_at`
- Unique `chat_sessions.id`, plus `chat_sessions.user_id + created_at`
- `chat_messages.session_id + created_at`
- `recommendations.project_id + tab + created_at`
- Unique `blueprint_jobs.id`, plus `blueprint_jobs.user_id + created_at`

## Render

Use MongoDB Atlas or another managed MongoDB provider, then set:

```bash
MONGO_URL=mongodb+srv://...
DB_NAME=enterprise_ai_advisor
JWT_SECRET=<strong generated secret>
```

The `render.yaml` file includes these as service environment variables. Keep `MONGO_URL`, `JWT_SECRET`, and LLM API keys secret.

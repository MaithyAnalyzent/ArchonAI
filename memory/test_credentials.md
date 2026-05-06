# Enterprise AI Advisor — Test Credentials

## Demo Account (seeded automatically at backend startup)
- **Email**: demo@enterprise-ai.dev
- **Password**: demo1234
- **Name**: Demo CTO
- **Company**: Acme AI Labs
- **Role**: CTO

## Notes
- JWT-based auth (Bearer token in Authorization header)
- Token persisted in localStorage under key `ea_token`
- User object persisted in localStorage under key `ea_user`
- Auth endpoints: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- Demo account is created on startup only if it doesn't exist (idempotent)

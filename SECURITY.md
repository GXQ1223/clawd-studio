# Security Policy

## Reporting Vulnerabilities

If you discover a security vulnerability, please report it responsibly:

1. **Do not** open a public issue
2. Email **security@YOUR_ORG.com** with details
3. Include steps to reproduce if possible
4. We will acknowledge within 48 hours and provide a fix timeline

## Security Measures

### Authentication & Authorization

- All Supabase edge functions verify JWT tokens (except cron webhooks which verify `CRON_SECRET`)
- Row-Level Security (RLS) enabled on all database tables with user-scoped policies
- Storage paths are user-scoped: `project-assets/{userId}/{projectId}/`

### Input Validation

- All request bodies validated with Zod schemas
- User text sanitized before inclusion in LLM prompts (markdown stripped, 2000 char limit, escaped)
- File uploads validated for type and size

### Rate Limiting

- `generate-render`: 20 requests/hour per user
- `generate-swipe-batch`: 5 requests/hour per user

### Secrets Management

- No secrets committed to git (`.env` in `.gitignore`)
- Edge function secrets set via `supabase secrets set`
- Client-side code only has access to the Supabase anon key

### CORS

- Edge functions configured with allowed origins
- Set `ALLOWED_ORIGIN` to restrict to your domain

## Supported Versions

| Version | Supported |
|---------|-----------|
| Latest  | Yes       |

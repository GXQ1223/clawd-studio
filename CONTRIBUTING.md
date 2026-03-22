# Contributing to Clawd Studio

## Development Setup

### Prerequisites

- Node.js >= 18
- pnpm >= 9
- Docker (for local Supabase)

### Getting Started

```bash
git clone https://github.com/YOUR_ORG/clawd-studio.git
cd clawd-studio
pnpm install
cp .env.example .env
# Fill in your Supabase credentials

# Start local Supabase
npx supabase start

# Start dev server
pnpm dev
```

### Running Checks

```bash
pnpm typecheck    # TypeScript type-check
pnpm lint         # ESLint
pnpm test         # Vitest (all packages)
pnpm build        # Production build
```

All four must pass before submitting a PR.

## Project Structure

- `packages/agent-core/` — Core agent, skill types, registry, event bus. Open-sourceable, no app dependencies.
- `apps/studio/` — Main web app: React components, hooks, skill implementations, pages.
- `apps/studio/src/skills/` — Skill plugin implementations (one directory per skill).
- `supabase/functions/` — Deno edge functions for AI, cron, and analysis.
- `supabase/migrations/` — Database migrations with RLS policies.

## Pull Request Process

1. Create a feature branch from `main`: `git checkout -b feat/my-feature`
2. Make your changes following the coding standards below
3. Ensure all checks pass: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`
4. Commit using conventional commits: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`
5. Open a PR against `main` with a clear description
6. CI runs automatically — all steps must pass

## Coding Standards

### TypeScript

- **Strict mode** — no `any`, no `@ts-ignore`
- `type` for data shapes, `interface` for contracts
- All parameters and return types explicitly typed
- `zod` for runtime validation of external inputs
- `const` over `let`, never `var`

### React

- Functional components only
- Props interfaces named `{ComponentName}Props`
- `React.memo` for expensive renders
- Custom hooks prefixed with `use`
- No inline styles — Tailwind classes only

### Edge Functions

- TypeScript on Deno runtime
- `verify_jwt = true` (except cron webhooks which verify `CRON_SECRET`)
- Zod validation on all request bodies
- Response shape: `{ success: boolean, data?: T, error?: string }`
- CORS headers on all responses

### Git

- Conventional commits: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`
- One logical change per commit
- Never commit `.env` or secrets

## Writing Skills

See [SKILL_AUTHORING.md](./SKILL_AUTHORING.md) for a complete guide to creating skill plugins.

## Security

See [SECURITY.md](./SECURITY.md) for our security policy and how to report vulnerabilities.

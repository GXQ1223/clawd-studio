[![CI](https://github.com/YOUR_ORG/clawd-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/YOUR_ORG/clawd-studio/actions/workflows/ci.yml)
[![Deploy Edge Functions](https://github.com/YOUR_ORG/clawd-studio/actions/workflows/deploy-functions.yml/badge.svg)](https://github.com/YOUR_ORG/clawd-studio/actions/workflows/deploy-functions.yml)

# Clawd Studio

AI-powered design agent with a **chat-first interface**, embedded **swipe-to-curate** mechanics, **voice input**, and **preference learning** that converges on your unique design taste.

Users open a familiar ChatGPT-style conversation window and interact with a design agent through three channels:

1. **Swipe left/right** on design cards (renderings, floor plans, color palettes, materials, 3D models, and more) embedded inline in the chat
2. **Voice & text conversation** — the agent interviews you, extracts preferences, and refines over time
3. **Reference image uploads** — drop inspiration images and the agent learns from them

Every interaction updates a **taste profile** that conditions all future generations. The more you use it, the better it gets.

## Quick Start

```bash
# Clone and install
git clone https://github.com/YOUR_ORG/clawd-studio.git
cd clawd-studio
pnpm install

# Configure environment
cp .env.example .env
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY

# Start Supabase locally (requires Docker)
npx supabase start

# Run the app
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173).

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Vite + React 18 + TypeScript (strict) |
| Styling | TailwindCSS 4 + shadcn/ui (dark theme) |
| 3D Engine | Three.js + React Three Fiber + Drei |
| State | Zustand + immer |
| Animations | Framer Motion |
| Voice | Whisper API via edge function |
| Backend | Supabase (Auth, PostgreSQL, Storage, Edge Functions, Realtime, pg_cron) |
| Vector Search | pgvector (CLIP embeddings) |
| AI — Renders | Google Gemini 2.5 Flash |
| AI — Analysis | OpenAI GPT-4.1-mini |
| AI — 3D | Meshy API |
| Testing | Vitest + React Testing Library |

## Architecture

```
clawd-studio/
├── packages/agent-core/     ← Open-sourceable core: DesignerAgent, SkillRegistry, EventBus
├── apps/studio/             ← Main web app: chat, swipe, 3D editor, skills
│   └── src/skills/          ← Skill plugin implementations
└── supabase/
    ├── migrations/          ← Database schema with RLS
    └── functions/           ← 14 edge functions (AI, cron, analysis)
```

### Skill Plugin System

Every capability is a **skill plugin** registered with the `SkillRegistry`. The core `DesignerAgent` is a thin orchestrator that routes tool calls to skills.

Built-in skills: `preference-engine`, `swipe-queue`, `render-gen`, `conversation-agent`, `reference-analyzer`, `floor-plan-3d`, `meshy-3d`, `product-sourcing`, `ifc-export`.

Skills communicate via an `EventBus` with typed events (`SWIPE_RECORDED`, `TASTE_PROFILE_UPDATED`, `CATEGORY_UNLOCKED`, etc.).

See [SKILL_AUTHORING.md](./SKILL_AUTHORING.md) for how to create your own skill.

### Swipe Categories

| Category | Content |
|----------|---------|
| `rendering` | Photorealistic renders |
| `floor_layout` | Top-down floor plan variations |
| `color_palette` | Curated color palette cards |
| `material` | Material sample cards |
| `axonometric` | Axon/isometric drawings |
| `furniture` | Room layout variations |
| `movement_flow` | Circulation diagrams |
| `3d_model` | Interactive 3D models (rotatable) |

Categories unlock progressively as the user swipes more (20 → 50 → 100 swipes).

### Gamification

- **Daily Design Drops** — 5 fresh designs at 8am
- **Swipe Streaks** — consecutive days with rewards at 3/7/14/30/60 days
- **Style Badges** — Minimalist Master, Color Explorer, Material Maven, and more
- **Perfect Match** — golden-bordered designs with >95% alignment
- **Daily Challenges** — Style Safari, Speed Round, Contrast Day, etc.

## Scripts

```bash
pnpm dev          # Start dev server
pnpm build        # Production build
pnpm test         # Run all tests
pnpm lint         # Lint all packages
pnpm typecheck    # Type-check all packages
```

## Environment Variables

See [.env.example](./.env.example) for all required variables. Edge function secrets are set via `supabase secrets set`.

## License

[MIT](./LICENSE)

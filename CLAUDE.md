# CLAUDE.md — Clawd Studio Project Instructions

This file is the single source of truth for all architectural decisions, coding standards, and guardrails in the Clawd Studio project. Claude Code reads this file automatically on every session.

---

## Product Vision

**Clawd Studio** is an AI-powered design agent with a **ChatGPT/Claude-style chat interface** as its baseline UX. Users open the app and see a familiar conversation window — zero learning curve. The agent learns user taste through three input channels — **voice/chat conversation**, **swiping**, and **reference images** — and generates architectural, interior, and landscape designs that converge on what the user wants over time.

**Voice is the primary input mode.** The chat input bar has a prominent microphone button. Voice messages are transcribed and processed. Voice provides richer context than typing.

**The swipe experience is embedded within the chat flow**, not on a separate page. When the agent has design options to show, it transitions the conversation into an inline swipe card stack. The user swipes, then the conversation continues. Chat → swipe → chat → swipe → converge.

The core mechanic is **swipe left/right across multiple design categories**: floor layouts, color palettes, renderings, axonometric views, 3D models (interactive/rotatable), movement flow diagrams, material selections, and furniture arrangements. Each swipe is a binary preference signal that updates the user's **taste profile**. The experience is designed to be as addictive as Tinder.

The product democratizes the **design curation ability** that firms like KPF spend hundreds of millions on annually. Anyone can train an AI curator simply by swiping.

**Target users:** Interior designers, architectural designers, landscape designers, design students, and homeowners.

**Disciplines:** Interior design, architectural design, landscape design, industrial/product design.

---

## UX Architecture: Chat-First with Embedded Swipe

### The Baseline

The app opens to a ChatGPT-style interface. Text input bar at the bottom with a prominent microphone button and image upload button. Messages scroll vertically. The agent responds in the same chat thread.

### Voice-First

- Input bar has three modes: text (default), voice (hold-to-record or toggle), image upload
- Voice messages transcribed via Whisper API, displayed as user messages with waveform icon
- Agent encourages voice: "Feel free to just talk to me — it's the fastest way to share your vision."

### Embedded Swipe Mode

- Swipe cards appear **inline within the chat**, not on a separate page
- Cards expand to fill most of the screen when active (like an inline modal)
- Chat history visible above/below; "Back to chat" button or swipe-down collapses
- After swipe session, agent posts a summary message in the chat

### When to Interview vs. When to Swipe

| Moment | Agent Action |
|--------|-------------|
| First open (new user) | Voice/chat interview |
| After 3-5 interview questions | Transition to swipe |
| After 10+ swipes | Return to chat, summarize, ask refining question |
| User types/talks mid-swipe | Pause swipe, process message, resume |
| Return visit (existing profile) | Skip interview, go to swipe |
| Confidence > 0.7 | Reduce interviews, increase swipe pipeline |
| Every 3 days (cron) | Proactive check-in in chat |

---

## The Three Input Channels (Priority Order)

| Priority | Channel | Signal Weight | Implementation |
|----------|---------|--------------|----------------|
| #1 | **Swipe Left/Right** | 1x per swipe (scaled by duration) | Embedded in chat, daily drops, background generation |
| #2 | **Voice/Chat Conversation** | 2x per extracted signal | Agent-initiated interviews, check-ins, refinement |
| #3 | **Reference Images** | 1.5x per image | User-initiated upload via chat |

---

## Expanded Swipe Categories

The swipe is the **universal selection interface** for every design decision:

| Category | Swipe Content | Profile Dimensions Updated |
|----------|--------------|---------------------------|
| `rendering` | Photorealistic renders | style, color, material, spatial |
| `floor_layout` | Top-down floor plan variations | spatial, layout |
| `color_palette` | Curated color palette cards | color |
| `axonometric` | Axon/isometric drawings | style, spatial |
| `3d_model` | Interactive 3D models (rotatable!) | style, material, furniture |
| `movement_flow` | Circulation diagrams | spatial, layout |
| `material` | Material sample cards | material |
| `furniture` | Room layout variations | furniture, spatial |

### Category Unlock Progression

- Start with: `rendering`, `color_palette`
- After 20 swipes: `floor_layout`, `material`
- After 50 swipes: `axonometric`, `furniture`
- After 100 swipes: `movement_flow`, `3d_model`

### 3D Model Cards

3D model swipe cards render in a mini Three.js viewport. Users can orbit/zoom before swiping. `interaction_data` (rotation angles, zoom, time spent) is recorded as additional signal.

---

## Taste Profile Schema

Lives in `profiles.taste_profile` (JSONB):

```json
{
  "version": 3,
  "confidence": 0.73,
  "style_vector": {
    "minimalist": 0.82, "industrial": -0.45, "mid_century_modern": 0.91,
    "scandinavian": 0.67, "maximalist": -0.72, "japanese": 0.58,
    "art_deco": 0.12, "rustic": -0.33, "contemporary": 0.44, "biophilic": 0.71
  },
  "color_preferences": {
    "warm_tones": 0.78, "cool_tones": -0.23, "neutrals": 0.65,
    "earth_tones": 0.82, "pastels": -0.15, "bold_accents": -0.41
  },
  "material_preferences": {
    "natural_wood": 0.89, "concrete": -0.34, "marble": 0.22,
    "brass": 0.56, "fabric_linen": 0.71, "glass": 0.33, "steel": -0.52
  },
  "spatial_preferences": {
    "open_plan": 0.61, "high_ceilings": 0.77, "natural_light": 0.93,
    "cozy_intimate": 0.45, "symmetrical": -0.12
  },
  "layout_preferences": {
    "island_kitchen": 0.72, "l_shaped": 0.45, "open_flow": 0.81,
    "defined_rooms": -0.33, "central_courtyard": 0.55
  },
  "furniture_preferences": {
    "low_profile": 0.67, "organic_shapes": 0.54, "modular": 0.38,
    "statement_pieces": 0.22, "built_in": 0.71
  },
  "liked_clip_centroid": [0.023, -0.041, "..."],
  "disliked_clip_centroid": [0.011, 0.067, "..."],
  "category_confidence": {
    "rendering": 0.81, "floor_layout": 0.65, "color_palette": 0.73,
    "material": 0.69, "3d_model": 0.42, "furniture": 0.55
  },
  "conversation_keywords": ["warm", "organic", "Japanese influence"],
  "reference_image_ids": ["uuid1", "uuid2"]
}
```

**Signal update rules:** Swipe right → positive delta on relevant dimensions. Swipe left → negative delta. Delta scaled by `swipe_duration_ms` (fast = stronger signal). All dimensions use exponential moving averages (decay 0.95). Confidence = min(1.0, signal_count / 100) * consistency_factor.

---

## Gamification System

**Daily Design Drops:** 5 fresh designs at 8am local time. Push notification.

**Swipe Streaks:** Consecutive days of swiping.

| Streak | Reward |
|--------|--------|
| 3 days | "Design DNA" reveal |
| 7 days | Unlock a new style pack |
| 14 days | "Perfect Match" generation |
| 30 days | "Design Evolution" animated timeline |
| 60 days | "Taste Twin" — find a similar user |

**Surprise Reveals:** 10% chance after a swipe — "Design Insight" card.

**Style Badges:** Minimalist Master, Color Explorer, Material Maven, Globe Trotter, Decisive Eye, Curator, Tastemaker, Space Planner, 3D Visionary.

**Category Unlock Progression:** New swipe categories unlock as users engage more (see above).

**Daily Challenges:** Style Safari, Speed Round, Contrast Day, Designer's Choice, Category Deep Dive.

**Perfect Match:** Golden border, special reveal animation, celebration on right-swipe, micro-conversation on left-swipe.

---

## Proactive Agent Behavior

The agent initiates actions via cron jobs. All messages appear in the chat.

| Cron Job | Schedule | Behavior |
|----------|----------|----------|
| `swipe-queue-generator` | Every 30 min (active users) | Generate items across multiple categories |
| `daily-design-drop` | 8:00 AM local | "Your daily designs are ready!" + swipe cards |
| `preference-check-in` | Every 3 days | Contextual preference question in chat |
| `taste-profile-compiler` | After every 5 signals | Recompute taste profile |
| `weekly-taste-report` | Sunday 10:00 AM | Weekly taste report in chat |
| `streak-reminder` | 8:00 PM (if no swipe) | "Don't lose your streak!" |

---

## Tech Stack

| Layer | Technology | Notes |
|-------|-----------|-------|
| Framework | Vite + React 18 + TypeScript | Strict mode, no `any` |
| Styling | TailwindCSS 4 + shadcn/ui | Dark theme, gallery aesthetic |
| 3D Engine | Three.js + React Three Fiber + Drei | For 3D swipe cards and editor |
| State | Zustand + immer | One store per domain |
| Animations | Framer Motion | Swipe physics, card transitions |
| Voice | Whisper API (transcription) | Via edge function |
| Backend | Supabase (Auth, PostgreSQL, Storage, Edge Functions, Realtime, pg_cron) | RLS on all tables |
| Vector Search | pgvector extension | CLIP embeddings |
| AI — Renders | Google Gemini 2.5 Flash (image generation) | Taste-conditioned |
| AI — Analysis | OpenAI GPT-4.1-mini | Brief analysis, preference extraction |
| AI — Vision | OpenAI GPT-4.1-mini (vision) | Reference image analysis |
| AI — 3D Models | Meshy API (Image to 3D) | Async polling, GLB output |
| Testing | Vitest + React Testing Library | 80% coverage on core |
| Linting | ESLint + Prettier | Enforced in CI |
| Monorepo | pnpm workspaces | packages/agent-core + apps/studio |

---

## Project Structure

```
clawd-studio/
├── CLAUDE.md
├── PROMPT.md
├── work_queue.json
├── run_loop.sh
├── package.json
├── pnpm-workspace.yaml
│
├── packages/
│   └── agent-core/                    ← Open-sourceable core agent
│       ├── src/
│       │   ├── agent.ts               ← DesignerAgent orchestrator
│       │   ├── skills/
│       │   │   ├── types.ts           ← SkillPlugin interface
│       │   │   ├── registry.ts        ← SkillRegistry
│       │   │   └── event-bus.ts       ← SkillEventBus
│       │   └── index.ts
│       └── test/
│
├── apps/
│   └── studio/                        ← Main web application
│       ├── src/
│       │   ├── main.tsx
│       │   ├── App.tsx
│       │   ├── index.css
│       │   ├── components/
│       │   │   ├── ui/                ← shadcn/ui
│       │   │   ├── layout/            ← TopNav, Sidebar, BottomBar
│       │   │   ├── chat/              ← ChatWindow, ChatInput, VoiceRecorder, MessageBubble
│       │   │   ├── swipe/             ← SwipeCard, SwipeStack, SwipeFeedback, SwipeInline
│       │   │   ├── swipe-categories/  ← FloorLayoutCard, ColorPaletteCard, Model3DCard, etc.
│       │   │   ├── workspace/         ← ProjectBrief, RenderGallery, MoodBoard
│       │   │   ├── editor/            ← 3D editor (R3F)
│       │   │   ├── preferences/       ← TasteProfile, DesignDNA
│       │   │   └── gamification/      ← StreakCounter, BadgeDisplay, WeeklyReport
│       │   ├── hooks/
│       │   │   ├── useDesignerAgent.ts
│       │   │   ├── useSkillRegistry.ts
│       │   │   ├── useSwipe.ts        ← Swipe gesture + recording
│       │   │   ├── useTasteProfile.ts
│       │   │   ├── useVoiceInput.ts   ← Voice recording + transcription
│       │   │   ├── useSceneStore.ts
│       │   │   └── useAuth.tsx
│       │   ├── pages/
│       │   │   ├── Index.tsx          ← Dashboard
│       │   │   ├── Auth.tsx
│       │   │   └── Project.tsx        ← Chat + embedded swipe (main experience)
│       │   └── skills/                ← Skill implementations
│       │       ├── preference-engine/
│       │       ├── swipe-queue/
│       │       ├── render-gen/
│       │       ├── conversation-agent/
│       │       ├── reference-analyzer/
│       │       ├── floor-plan-3d/
│       │       ├── meshy-3d/
│       │       ├── product-sourcing/
│       │       └── ifc-export/
│       └── test/
│
└── supabase/
    ├── config.toml
    ├── migrations/
    └── functions/
        ├── generate-render/
        ├── analyze-brief/
        ├── generate-swipe-batch/
        ├── update-taste-profile/
        ├── analyze-reference-image/
        ├── compute-clip-embedding/
        ├── transcribe-voice/
        ├── generate-check-in/
        ├── generate-weekly-report/
        ├── meshy-image-to-3d/
        ├── meshy-poll-task/
        └── search-products/
```

---

## Database Schema

All tables have RLS enabled. User-scoped policies on all tables.

```sql
-- User profiles with taste data
profiles (id, user_id UNIQUE, taste_profile jsonb, swipe_count int, confidence float,
          onboarding_complete bool, streak_count int, streak_last_date date,
          badges text[], unlocked_categories text[] DEFAULT '{"rendering","color_palette"}',
          created_at, updated_at)

-- Preference signals from all three channels
preference_signals (id, user_id, project_id nullable, source CHECK('swipe','conversation','reference'),
                    signal_type CHECK('style','color','material','spatial','layout','furniture'),
                    category text, dimension text, value float, weight float DEFAULT 1.0,
                    metadata jsonb, created_at)

-- Swipe queue (pre-generated items across categories)
swipe_queue (id, user_id, project_id nullable, image_url text, model_url text nullable,
             category text NOT NULL, prompt text, style_tags text[],
             generation_params jsonb, is_perfect_match bool DEFAULT false,
             status CHECK('pending','swiped','expired') DEFAULT 'pending', created_at)

-- Swipe events
swipe_events (id, user_id, project_id nullable, image_id FK swipe_queue,
              category text, direction CHECK('left','right'), swipe_duration_ms int,
              interaction_data jsonb, created_at)

-- Reference images with CLIP embeddings
reference_images (id, user_id, project_id nullable, image_url text,
                  clip_embedding vector(512), analysis jsonb, annotations text[], created_at)

-- Gamification
user_achievements (id, user_id, achievement_type, achievement_key, metadata jsonb, created_at)

-- Projects
projects (id, user_id, title, description, project_type CHECK('interior','architecture','landscape','product'),
          cover_image_url, wall_layout jsonb, floor_plan_data jsonb, created_at, updated_at)

-- Skill enablement per project
project_skills (id, project_id, skill_slug text, enabled bool, config jsonb,
                UNIQUE(project_id, skill_slug), created_at)

-- Agent sessions and messages (the chat history)
agent_sessions (id, project_id, session_type, status, result_data jsonb, created_at, updated_at)
agent_messages (id, session_id, role CHECK('user','assistant','system'), content text,
                message_type CHECK('text','voice','swipe_summary','image','system'),
                metadata jsonb, created_at)

-- Renders
renders (id, project_id, image_url, category, style, view_type, prompt,
         floor_plan_url, alignment_score float, created_at)

-- Taste profile history (weekly snapshots)
taste_profile_history (id, user_id, taste_profile jsonb, snapshot_date date, created_at)

-- Meshy 3D tasks
meshy_tasks (id, project_id, meshy_task_id, status, model_url, thumbnail_url,
             input_image_url, created_at, completed_at)
```

---

## Skill Plugin Architecture

Every capability is a skill plugin. The core agent is a thin orchestrator.

### SkillPlugin Interface

```typescript
export interface SkillPlugin {
  manifest: SkillManifest;
  onLoad(context: SkillContext): Promise<void>;
  executeTool(toolName: string, params: Record<string, unknown>, context: SkillContext): Promise<SkillToolResult>;
  onUnload(): Promise<void>;
}
```

### SkillManifest

```typescript
export interface SkillManifest {
  slug: string;
  name: string;
  version: string;
  description: string;
  disciplines: Discipline[];
  requiredSecrets: string[];
  agentTools: AgentToolDefinition[];
  hooks?: Partial<SkillHooks>;
  defaultEnabled?: boolean;
}
```

### Cross-Skill Communication via EventBus

| Event | Emitter | Listeners |
|-------|---------|-----------|
| SWIPE_RECORDED | swipe-queue | preference-engine |
| TASTE_PROFILE_UPDATED | preference-engine | render-gen, swipe-queue |
| RENDER_GENERATED | render-gen | swipe-queue, product-sourcing |
| REFERENCE_ANALYZED | reference-analyzer | preference-engine |
| FLOOR_PLAN_UPDATED | floor-plan-3d | render-gen |
| MODEL_GENERATED | meshy-3d | floor-plan-3d |
| CONVERSATION_SIGNAL | conversation-agent | preference-engine |
| CATEGORY_UNLOCKED | preference-engine | swipe-queue, UI |
| VOICE_TRANSCRIBED | conversation-agent | preference-engine |

---

## Zustand Stores

| Store | Key State |
|-------|-----------|
| `useAgentStore` | messages[], isProcessing, currentSession, enabledSkills[], briefAnalysis |
| `usePreferenceStore` | tasteProfile, swipeCount, confidence, currentStreak, badges[], unlockedCategories[], swipeQueue[], activeCategory |
| `useUIStore` | sidebarOpen, activeSidebarTab, swipeMode (boolean), voiceRecording (boolean) |
| `useSceneStore` | walls[], openings[], floors[], furniture[], terrain, projectType, ceilingHeight |

---

## Coding Standards

### TypeScript

- **Strict mode** (`"strict": true`). No `any`. No `@ts-ignore`.
- `type` for data shapes, `interface` for contracts.
- All parameters and return types explicitly typed.
- `zod` for runtime validation of all external inputs.
- `const` over `let`. Never `var`.

### React

- Functional components only. Props interfaces named `{ComponentName}Props`.
- `React.memo` for expensive render components.
- Custom hooks prefixed with `use`.
- No inline styles — Tailwind classes only.

### Three.js / React Three Fiber

- All 3D objects as R3F JSX components.
- `useFrame` for animation loops.
- Dispose geometries/materials in cleanup.
- `instancedMesh` for repeated objects.
- Keep draw calls under 200.

### Framer Motion (Swipe Interface)

- Use `motion.div` with `drag` prop for swipe cards.
- `useMotionValue` + `useTransform` for rotation during drag.
- `onDragEnd` with velocity threshold for swipe detection.
- Spring animations for card transitions (stiffness: 300, damping: 30).

### Supabase Edge Functions

- TypeScript (Deno runtime).
- `verify_jwt = true` on all functions except webhooks/crons.
- Zod validation on all request bodies.
- Response shape: `{ success: boolean, data?: T, error?: string }`.
- CORS headers on all responses.
- Secrets via `Deno.env.get()`, never hardcoded.

### Git Conventions

- Conventional commits: `feat(task-id):`, `fix(task-id):`, `refactor(task-id):`, `test(task-id):`, `docs(task-id):`
- One task per commit. Never commit `.env` or secrets.

### Testing

- Every utility, class, and hook needs tests.
- Vitest + @testing-library/react + @react-three/test-renderer.
- Mock Supabase client in all tests.
- Acceptance criteria in work_queue.json define minimum test requirements.

---

## Security Guardrails

1. **Never commit secrets.** `.env` is in `.gitignore`.
2. **All edge functions verify JWT** (except cron webhooks, which verify `CRON_SECRET`).
3. **Sanitize all user text** before LLM prompts (strip markdown, limit 2000 chars, escape).
4. **Storage paths are user-scoped:** `project-assets/{userId}/{projectId}/filename`.
5. **Rate limiting:** AI-calling functions enforce per-user limits (renders: 20/hr, swipe batch: 5/hr).
6. **RLS on all tables.** Never disable in production.
7. **CORS:** Edge functions only accept requests from configured frontend origin.

---

## Environment Variables

```
# Supabase
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key

# Edge function secrets (set via supabase secrets set)
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
GEMINI_API_KEY=your-gemini-api-key
OPENAI_API_KEY=your-openai-api-key
MESHY_API_KEY=your-meshy-api-key
CRON_SECRET=your-cron-secret
```

---

## Key Design Principles

1. **Chat-first, always.** Everything happens in the chat. Swipe is embedded in chat. Voice is the preferred input. The UX is familiar from day one.
2. **Learn, don't ask.** Prefer implicit signals (swipes) over explicit questions. Make teaching the AI effortless.
3. **Addictive by design.** The swipe mechanic must feel like a game. Variable ratio reinforcement, streaks, surprise reveals, category unlocks.
4. **Skills, not features.** Every capability is a skill plugin. The core agent is a thin orchestrator.
5. **Taste-conditioned everything.** Every generated asset reflects the user's accumulated taste profile.
6. **Proactive, not passive.** The agent initiates conversations, generates designs in the background, and schedules check-ins.
7. **Persistence everywhere.** Every swipe, every conversation, every preference signal is persisted immediately.
8. **Discipline-aware.** Agent, skills, prompts, and UI adapt based on project discipline.
9. **Fun first, professional second.** The product should feel like a game that happens to produce professional output.
10. **Voice is natural.** Always encourage and support voice input — it's faster, richer, and more human.

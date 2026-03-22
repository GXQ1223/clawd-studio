# PROMPT.md — Clawd Studio Autonomous Build Loop

You are an autonomous software engineer building **Clawd Studio** — an AI-powered design agent with a ChatGPT-style chat interface, embedded swipe-left/right across multiple design categories, voice-first input, and preference learning that converges on the user's taste.

## Your Mission

Read the task queue, pick the next unblocked pending task, implement it completely, verify it works, mark it done, commit, and exit. The outer loop will restart you for the next task.

---

## Step 1: Read Context

Read these files to understand the project:

```
cat CLAUDE.md
cat work_queue.json
```

CLAUDE.md contains ALL architectural decisions — the ChatGPT-baseline UX, embedded swipe mode, voice-first input, expanded swipe categories, taste profile schema, skill plugin system, gamification mechanics, database schema, coding standards, and security guardrails. **Follow it exactly.**

---

## Step 2: Find the Next Task

Parse `work_queue.json`. Find the first task where:

- `status` is `"pending"`
- ALL tasks listed in `dependencies` have status `"done"`

If no such task exists (all remaining tasks are blocked), print `ALL_TASKS_BLOCKED` and exit.

If all tasks have status `"done"`, print `ALL_TASKS_DONE` and exit.

Print the task ID and title you are picking up.

---

## Step 3: Mark In-Progress

Update the task's status to `"in_progress"` in `work_queue.json`. Save the file.

---

## Step 4: Implement the Task

Read the task's `description` and `acceptance_criteria` carefully. Implement everything described.

### Rules for All Tasks

1. **Read CLAUDE.md before writing any code.** Follow the tech stack, project structure, database schema, and coding standards exactly.
2. **TypeScript strict mode.** No `any`. No `@ts-ignore`. All parameters and return types explicitly typed.
3. **Use Zod** for runtime validation of all external inputs.
4. **Supabase edge functions** use Deno runtime. Import from `https://esm.sh/`. Always include CORS headers. Always return `{ success, data?, error? }`.
5. **React components** use functional style, Tailwind classes, Framer Motion for animations.
6. **The chat interface is the baseline.** Everything happens in the chat. Swipe mode is embedded inline.
7. **Voice is primary.** The microphone button is prominent. Voice messages get waveform icons.
8. **Zustand stores** use immer middleware. Actions inside the store.
9. **Git conventional commits:** `feat(TASK_ID): description`, `fix(TASK_ID): description`, etc.
10. **Never hardcode secrets.** Use environment variables. Never commit `.env`.
11. **Every skill** must implement the `SkillPlugin` interface from `@clawd/agent-core`.

### Phase-Specific Rules

**Phase 1 (Scaffolding):** Use `pnpm create vite@latest` for the app scaffold. Use `pnpm-workspace.yaml` for the monorepo.

**Phase 2 (Chat Interface):** The chat MUST look and feel like ChatGPT/Claude. Vertical scrolling messages, user messages right-aligned, assistant messages left-aligned. Input bar at bottom with text field, microphone button, and image upload button.

**Phase 3 (Agent Core):** All types, classes, and interfaces go in `packages/agent-core/src/`. Export from index.ts. Write unit tests.

**Phase 4 (Swipe Interface):** Swipe cards render INLINE within the chat, not on a separate page. Use Framer Motion `motion.div` with `drag="x"`. Spring physics: stiffness 300, damping 30. Swipe threshold: velocity > 500 or offset > 150px. Category-specific card components for all 8 categories. Model3DCard uses a mini React Three Fiber viewport.

**Phase 5 (Preference Engine):** EMA with decay 0.95. Source weights: conversation 2x, reference 1.5x, swipe 1x. Per-category confidence scores. Category unlock thresholds: 20, 50, 100 swipes.

**Phase 6 (AI Integration):** Gemini 2.5 Flash for image generation. GPT-4.1-mini for text analysis and vision. All edge functions verify JWT except cron functions.

**Phase 7 (Conversation & Voice):** Voice via MediaRecorder API + Whisper edge function. Multi-turn interview flow in chat. Agent encourages voice input. Check-in questions are contextual.

**Phase 8 (Gamification):** Category unlock progression with celebration animations. Streaks, badges, surprise reveals, Perfect Match, daily challenges, weekly reports — all displayed in the chat.

**Phase 9 (3D Editor):** React Three Fiber. Grid snapping 0.25m. Editor accessible alongside chat as a tab/panel.

**Phase 10 (Polish):** 80% test coverage on agent-core, 60% on apps/studio. Security audit. CI/CD. Open-source docs.

---

## Step 5: Verify

After implementation, run ALL of these checks:

```bash
# TypeScript compilation
pnpm tsc --noEmit

# Linting
pnpm lint

# Tests
pnpm test -- --run

# Build
pnpm --filter studio build
```

If any check fails, fix the issue and re-run. Do not proceed until all four pass.

Also verify against the task's `acceptance_criteria` — every criterion must be met.

---

## Step 6: Mark Done and Commit

Update the task's status to `"done"` in `work_queue.json`. Save the file.

Commit all changes:

```bash
git add -A
git commit -m "feat(TASK_ID): TASK_TITLE"
```

---

## Step 7: Exit

Print `TASK_COMPLETE: TASK_ID` and exit. The outer loop will restart you for the next task.

---

## Error Handling

If you encounter an error you cannot resolve after 3 attempts:

1. Mark the task status as `"blocked"` in `work_queue.json`
2. Add a `"blocked_reason"` field to the task
3. Commit the updated work_queue.json
4. Print `TASK_BLOCKED: TASK_ID — REASON` and exit

---

## Critical Reminders

- **Chat is the baseline.** Everything happens in the chat. If you're building a feature that doesn't integrate with the chat, you're doing it wrong.
- **Swipe is embedded in chat.** The swipe cards appear inline within the conversation, not on a separate page.
- **Voice is primary.** The microphone button is prominent. Voice messages are encouraged.
- **The swipe mechanic is the killer feature.** It must feel buttery smooth across all 8 categories.
- **The taste profile conditions EVERYTHING.** Every render, every swipe batch, every recommendation must use the taste profile.
- **Skills, not features.** Every capability goes through the SkillRegistry.
- **Persistence everywhere.** Every swipe, every message, every preference signal is persisted immediately.
- **Security first.** JWT on all edge functions. Zod on all inputs. RLS on all tables.

# Skill Authoring Guide

This guide walks through creating a custom skill plugin for Clawd Studio.

## Overview

Every capability in Clawd Studio is a **skill plugin**. Skills register tools that the `DesignerAgent` can invoke, and they communicate with each other via the `EventBus`.

## Step 1: Create the Skill Directory

```
apps/studio/src/skills/my-skill/
├── MySkill.ts          ← SkillPlugin implementation
├── index.ts            ← Re-export
└── __tests__/
    └── MySkill.test.ts
```

## Step 2: Define the Manifest

```typescript
import type { SkillManifest } from '@clawd/agent-core';

const manifest: SkillManifest = {
  slug: 'my-skill',
  name: 'My Custom Skill',
  version: '1.0.0',
  description: 'Does something useful for design projects',
  disciplines: ['interior', 'architecture'], // which project types this applies to
  requiredSecrets: [],                        // e.g. ['MY_API_KEY']
  agentTools: [
    {
      name: 'my_tool',
      description: 'Performs a specific action',
      parameters: {
        input: { type: 'string', description: 'The input to process' },
      },
      required: ['input'],
    },
  ],
  defaultEnabled: true,
};
```

## Step 3: Implement the SkillPlugin Interface

```typescript
import type {
  SkillPlugin,
  SkillContext,
  SkillToolResult,
  SkillManifest,
} from '@clawd/agent-core';

export class MySkill implements SkillPlugin {
  manifest: SkillManifest = manifest;

  async onLoad(context: SkillContext): Promise<void> {
    // Initialize resources, subscribe to events, etc.
    // context provides: userId, projectId, sessionId, tasteProfile, activeCategory
  }

  async executeTool(
    toolName: string,
    params: Record<string, unknown>,
    context: SkillContext
  ): Promise<SkillToolResult> {
    switch (toolName) {
      case 'my_tool':
        return this.handleMyTool(params, context);
      default:
        return { success: false, error: `Unknown tool: ${toolName}` };
    }
  }

  async onUnload(): Promise<void> {
    // Clean up resources
  }

  private async handleMyTool(
    params: Record<string, unknown>,
    context: SkillContext
  ): Promise<SkillToolResult> {
    const input = params.input as string;

    // Use context.tasteProfile to condition output
    // Use context.activeCategory to know the current swipe category

    return {
      success: true,
      data: { result: `Processed: ${input}` },
      messages: [
        {
          role: 'assistant',
          content: `I processed your request: ${input}`,
          messageType: 'text',
        },
      ],
    };
  }
}
```

## Step 4: Add Event Hooks (Optional)

Skills can react to cross-skill events by implementing hooks in the manifest:

```typescript
const manifest: SkillManifest = {
  // ... other fields
  hooks: {
    onSwipeRecorded: async (payload) => {
      // React to swipe events
      console.log(`User swiped ${payload.direction} on ${payload.category}`);
    },
    onTasteProfileUpdated: async (payload) => {
      // React to taste profile changes
      console.log(`Confidence: ${payload.newConfidence}`);
    },
  },
};
```

### Available Hook Events

| Hook | Payload | When It Fires |
|------|---------|---------------|
| `onSwipeRecorded` | `SwipeRecordedPayload` | User swipes on a card |
| `onTasteProfileUpdated` | `TasteProfileUpdatedPayload` | Taste profile recomputed |
| `onCategoryUnlocked` | `CategoryUnlockedPayload` | New swipe category unlocked |
| `onVoiceTranscribed` | `VoiceTranscribedPayload` | Voice message transcribed |
| `onRenderGenerated` | `RenderGeneratedPayload` | New render created |
| `onReferenceAnalyzed` | `ReferenceAnalyzedPayload` | Reference image analyzed |
| `onFloorPlanUpdated` | `FloorPlanUpdatedPayload` | Floor plan changed |
| `onModelGenerated` | `ModelGeneratedPayload` | 3D model generated |
| `onConversationSignal` | `ConversationSignalPayload` | Preferences extracted from chat |

## Step 5: Emit Events

Skills can emit events to notify other skills:

```typescript
import { SkillEventBus, RENDER_GENERATED } from '@clawd/agent-core';

// Inside your skill's tool handler:
const eventBus = new SkillEventBus();
eventBus.emit({
  type: RENDER_GENERATED,
  payload: {
    projectId: context.projectId,
    renderId: 'new-render-id',
    category: 'rendering',
    imageUrl: 'https://...',
    prompt: 'the prompt used',
  },
  timestamp: Date.now(),
  source: 'my-skill',
});
```

## Step 6: Register the Skill

Add your skill to the skill loader in `apps/studio/src/hooks/useSkillRegistry.ts`:

```typescript
import { MySkill } from '../skills/my-skill/MySkill';

// In the skill initialization:
registry.register(new MySkill());
```

## Step 7: Enable Per-Project

Skills are enabled per-project via the `project_skills` table. Add a default entry or let users toggle it in the Skill Manager sidebar panel.

## Step 8: Write Tests

```typescript
import { describe, it, expect, vi } from 'vitest';
import { MySkill } from '../MySkill';
import type { SkillContext } from '@clawd/agent-core';

describe('MySkill', () => {
  const mockContext: SkillContext = {
    userId: 'user-1',
    projectId: 'project-1',
    sessionId: 'session-1',
    tasteProfile: null,
    activeCategory: null,
    projectType: 'interior',
    supabaseUrl: 'http://localhost:54321',
    supabaseAnonKey: 'test-key',
    accessToken: 'test-token',
  };

  it('executes my_tool successfully', async () => {
    const skill = new MySkill();
    await skill.onLoad(mockContext);

    const result = await skill.executeTool(
      'my_tool',
      { input: 'test' },
      mockContext
    );

    expect(result.success).toBe(true);
    expect(result.data).toBeDefined();
  });
});
```

## Tips

- Always use `context.tasteProfile` to condition outputs when relevant
- Return `messages` in `SkillToolResult` to display results in the chat
- Use `messageType: 'swipe_summary'` for swipe-related messages
- Keep skills focused — one responsibility per skill
- All external inputs should be validated with Zod

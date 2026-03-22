import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SkillRegistry } from '../src/skills/registry.js';
import { SkillEventBus, SWIPE_RECORDED, CATEGORY_UNLOCKED } from '../src/skills/event-bus.js';
import type {
  SkillPlugin,
  SkillManifest,
  SkillContext,
  SkillToolResult,
  SwipeRecordedPayload,
} from '../src/skills/types.js';

// ─── Helpers ────────────────────────────────────────────────────────────────

function createMockContext(overrides?: Partial<SkillContext>): SkillContext {
  return {
    userId: 'user-1',
    projectId: 'proj-1',
    sessionId: 'sess-1',
    tasteProfile: null,
    activeCategory: null,
    projectType: 'interior',
    supabaseUrl: 'https://test.supabase.co',
    supabaseAnonKey: 'test-key',
    accessToken: 'token',
    ...overrides,
  };
}

function createMockSkill(overrides?: {
  slug?: string;
  tools?: SkillManifest['agentTools'];
  hooks?: SkillManifest['hooks'];
  executeToolResult?: SkillToolResult;
}): SkillPlugin {
  const manifest: SkillManifest = {
    slug: overrides?.slug ?? 'test-skill',
    name: 'Test Skill',
    version: '1.0.0',
    description: 'A test skill',
    disciplines: ['interior'],
    requiredSecrets: [],
    agentTools: overrides?.tools ?? [
      {
        name: 'test_tool',
        description: 'A test tool',
        parameters: {},
      },
    ],
    hooks: overrides?.hooks,
    defaultEnabled: true,
  };

  return {
    manifest,
    onLoad: vi.fn().mockResolvedValue(undefined),
    executeTool: vi.fn().mockResolvedValue(
      overrides?.executeToolResult ?? { success: true, data: { result: 'ok' } }
    ),
    onUnload: vi.fn().mockResolvedValue(undefined),
  };
}

// ─── Tests ──────────────────────────────────────────────────────────────────

describe('SkillRegistry', () => {
  let registry: SkillRegistry;
  let eventBus: SkillEventBus;
  let context: SkillContext;

  beforeEach(() => {
    eventBus = new SkillEventBus();
    registry = new SkillRegistry(eventBus);
    context = createMockContext();
  });

  describe('register', () => {
    it('registers a skill and calls onLoad', async () => {
      const skill = createMockSkill();
      await registry.register(skill, context);

      expect(skill.onLoad).toHaveBeenCalledWith(context);
      expect(registry.hasSkill('test-skill')).toBe(true);
      expect(registry.hasTool('test_tool')).toBe(true);
    });

    it('throws on duplicate skill slug', async () => {
      const skill1 = createMockSkill();
      const skill2 = createMockSkill();
      await registry.register(skill1, context);

      await expect(registry.register(skill2, context)).rejects.toThrow(
        'Skill "test-skill" is already registered'
      );
    });

    it('throws on duplicate tool name', async () => {
      const skill1 = createMockSkill({ slug: 'skill-a' });
      const skill2 = createMockSkill({
        slug: 'skill-b',
        tools: [{ name: 'test_tool', description: 'dup', parameters: {} }],
      });
      await registry.register(skill1, context);

      await expect(registry.register(skill2, context)).rejects.toThrow(
        'Tool "test_tool" is already registered by skill "skill-a"'
      );
    });
  });

  describe('unregister', () => {
    it('unregisters a skill and calls onUnload', async () => {
      const skill = createMockSkill();
      await registry.register(skill, context);
      await registry.unregister('test-skill');

      expect(skill.onUnload).toHaveBeenCalled();
      expect(registry.hasSkill('test-skill')).toBe(false);
      expect(registry.hasTool('test_tool')).toBe(false);
    });

    it('throws when unregistering unknown skill', async () => {
      await expect(registry.unregister('nonexistent')).rejects.toThrow(
        'Skill "nonexistent" is not registered'
      );
    });
  });

  describe('executeTool', () => {
    it('routes tool calls to the correct skill', async () => {
      const result: SkillToolResult = { success: true, data: { foo: 'bar' } };
      const skill = createMockSkill({ executeToolResult: result });
      await registry.register(skill, context);

      const actual = await registry.executeTool('test_tool', { a: 1 }, context);
      expect(actual).toEqual(result);
      expect(skill.executeTool).toHaveBeenCalledWith('test_tool', { a: 1 }, context);
    });

    it('returns error for unknown tool', async () => {
      const result = await registry.executeTool('unknown_tool', {}, context);
      expect(result.success).toBe(false);
      expect(result.error).toContain('No skill registered for tool "unknown_tool"');
    });
  });

  describe('fireHook', () => {
    it('broadcasts events through the event bus', async () => {
      const listener = vi.fn();
      eventBus.on(SWIPE_RECORDED, listener);

      const payload: SwipeRecordedPayload = {
        userId: 'user-1',
        imageId: 'img-1',
        category: 'rendering',
        direction: 'right',
        swipeDurationMs: 500,
        styleTags: ['modern'],
      };

      await registry.fireHook(SWIPE_RECORDED, payload, 'test');
      expect(listener).toHaveBeenCalledOnce();
    });

    it('wires skill hooks to event bus on register', async () => {
      const onSwipeRecorded = vi.fn().mockResolvedValue(undefined);
      const skill = createMockSkill({
        hooks: { onSwipeRecorded },
      });

      await registry.register(skill, context);

      await registry.fireHook(SWIPE_RECORDED, {
        userId: 'u', imageId: 'i', category: 'rendering',
        direction: 'right', swipeDurationMs: 300, styleTags: [],
      }, 'test');

      expect(onSwipeRecorded).toHaveBeenCalledOnce();
    });

    it('fires hooks on multiple registered skills', async () => {
      const hook1 = vi.fn().mockResolvedValue(undefined);
      const hook2 = vi.fn().mockResolvedValue(undefined);

      const skill1 = createMockSkill({
        slug: 'skill-a',
        tools: [{ name: 'tool_a', description: 'a', parameters: {} }],
        hooks: { onSwipeRecorded: hook1 },
      });
      const skill2 = createMockSkill({
        slug: 'skill-b',
        tools: [{ name: 'tool_b', description: 'b', parameters: {} }],
        hooks: { onSwipeRecorded: hook2 },
      });

      await registry.register(skill1, context);
      await registry.register(skill2, context);

      await registry.fireHook(SWIPE_RECORDED, {
        userId: 'u', imageId: 'i', category: 'rendering',
        direction: 'left', swipeDurationMs: 200, styleTags: [],
      }, 'test');

      expect(hook1).toHaveBeenCalledOnce();
      expect(hook2).toHaveBeenCalledOnce();
    });

    it('does not fire hooks for events the skill did not subscribe to', async () => {
      const onSwipeRecorded = vi.fn().mockResolvedValue(undefined);
      const skill = createMockSkill({
        hooks: { onSwipeRecorded },
      });

      await registry.register(skill, context);

      await registry.fireHook(CATEGORY_UNLOCKED, {
        userId: 'u', category: 'floor_layout', totalSwipes: 20,
      }, 'test');

      expect(onSwipeRecorded).not.toHaveBeenCalled();
    });
  });

  describe('listing', () => {
    it('listSkills returns all registered skills', async () => {
      const skill1 = createMockSkill({
        slug: 'a',
        tools: [{ name: 'tool_a', description: 'a', parameters: {} }],
      });
      const skill2 = createMockSkill({
        slug: 'b',
        tools: [{ name: 'tool_b', description: 'b', parameters: {} }],
      });

      await registry.register(skill1, context);
      await registry.register(skill2, context);

      expect(registry.listSkills()).toHaveLength(2);
    });

    it('listTools returns tool-to-skill mappings', async () => {
      const skill = createMockSkill({
        tools: [
          { name: 'tool_x', description: 'x', parameters: {} },
          { name: 'tool_y', description: 'y', parameters: {} },
        ],
      });

      await registry.register(skill, context);

      const tools = registry.listTools();
      expect(tools).toHaveLength(2);
      expect(tools).toContainEqual({ toolName: 'tool_x', skillSlug: 'test-skill' });
      expect(tools).toContainEqual({ toolName: 'tool_y', skillSlug: 'test-skill' });
    });

    it('getSkill returns skill by slug', async () => {
      const skill = createMockSkill();
      await registry.register(skill, context);

      expect(registry.getSkill('test-skill')).toBe(skill);
      expect(registry.getSkill('nonexistent')).toBeUndefined();
    });
  });

  describe('creates default event bus when none provided', () => {
    it('has a working event bus', async () => {
      const reg = new SkillRegistry();
      const bus = reg.getEventBus();
      expect(bus).toBeInstanceOf(SkillEventBus);

      const listener = vi.fn();
      bus.on(SWIPE_RECORDED, listener);
      await reg.fireHook(SWIPE_RECORDED, {
        userId: 'u', imageId: 'i', category: 'rendering',
        direction: 'right', swipeDurationMs: 100, styleTags: [],
      }, 'test');

      expect(listener).toHaveBeenCalledOnce();
    });
  });
});

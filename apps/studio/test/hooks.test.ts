import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  DesignerAgent,
  SkillRegistry,
  SkillEventBus,
  generateId,
  type SkillPlugin,
  type SkillContext,
  type SkillToolResult,
  type ProgressEvent,
  type MessagePersistence,
} from '@clawd/agent-core';

// ─── DesignerAgent integration with registry ─────────────────────────────────

describe('DesignerAgent with SkillRegistry', () => {
  let registry: SkillRegistry;
  let eventBus: SkillEventBus;
  let progressEvents: ProgressEvent[];
  let savedMessages: Array<{ id: string; content: string; role: string }>;
  let persistence: MessagePersistence;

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

  beforeEach(() => {
    eventBus = new SkillEventBus();
    registry = new SkillRegistry(eventBus);
    progressEvents = [];
    savedMessages = [];
    persistence = {
      saveMessage: async (msg) => {
        savedMessages.push({ id: msg.id, content: msg.content, role: msg.role });
      },
      loadMessages: async () => [],
    };
  });

  it('should process a user message and emit progress events', async () => {
    const agent = new DesignerAgent({
      registry,
      userId: 'user-1',
      projectId: 'project-1',
      sessionId: 'session-1',
      projectType: 'interior',
      supabaseUrl: 'http://localhost:54321',
      supabaseAnonKey: 'test-key',
      accessToken: 'test-token',
      onProgress: (event) => progressEvents.push(event),
      persistence,
    });

    const responses = await agent.processMessage('Hello, I like minimalist design');

    // Should have emitted processing_started and processing_completed
    const eventTypes = progressEvents.map((e) => e.type);
    expect(eventTypes).toContain('processing_started');
    expect(eventTypes).toContain('processing_completed');

    // Should have at least one response
    expect(responses.length).toBeGreaterThan(0);

    // Should have persisted messages (user + response(s))
    expect(savedMessages.length).toBeGreaterThanOrEqual(2);
    expect(savedMessages[0]?.role).toBe('user');
  });

  it('should enter swipe mode when triggered by keywords', async () => {
    const agent = new DesignerAgent({
      registry,
      userId: 'user-1',
      projectId: 'project-1',
      sessionId: 'session-1',
      projectType: 'interior',
      supabaseUrl: 'http://localhost:54321',
      supabaseAnonKey: 'test-key',
      accessToken: 'test-token',
      onProgress: (event) => progressEvents.push(event),
      persistence,
    });

    await agent.processMessage('show me designs');

    const eventTypes = progressEvents.map((e) => e.type);
    expect(eventTypes).toContain('swipe_mode_entered');
  });

  it('should route tool calls through registered skills', async () => {
    const mockSkill: SkillPlugin = {
      manifest: {
        slug: 'test-skill',
        name: 'Test Skill',
        version: '1.0.0',
        description: 'A test skill',
        disciplines: ['interior'],
        requiredSecrets: [],
        agentTools: [
          {
            name: 'extract_preferences',
            description: 'Extract preferences from text',
            parameters: {
              message: { type: 'string', description: 'User message' },
            },
          },
        ],
      },
      onLoad: vi.fn().mockResolvedValue(undefined),
      executeTool: vi.fn().mockResolvedValue({
        success: true,
        data: { signals: [] },
        messages: [
          {
            role: 'assistant' as const,
            content: 'I noticed you prefer warm tones!',
          },
        ],
      } satisfies SkillToolResult),
      onUnload: vi.fn().mockResolvedValue(undefined),
    };

    await registry.register(mockSkill, mockContext);

    const agent = new DesignerAgent({
      registry,
      userId: 'user-1',
      projectId: 'project-1',
      sessionId: 'session-1',
      projectType: 'interior',
      supabaseUrl: 'http://localhost:54321',
      supabaseAnonKey: 'test-key',
      accessToken: 'test-token',
      onProgress: (event) => progressEvents.push(event),
      persistence,
    });

    const responses = await agent.processMessage('I love warm earthy tones');

    // The skill's extract_preferences should have been called
    expect(mockSkill.executeTool).toHaveBeenCalledWith(
      'extract_preferences',
      expect.objectContaining({ message: 'I love warm earthy tones' }),
      expect.any(Object)
    );

    // The skill's response message should be in the agent responses
    const contents = responses.map((r) => r.content);
    expect(contents).toContain('I noticed you prefer warm tones!');
  });

  it('should update taste profile on the agent', () => {
    const agent = new DesignerAgent({
      registry,
      userId: 'user-1',
      projectId: 'project-1',
      sessionId: 'session-1',
      projectType: 'interior',
      supabaseUrl: 'http://localhost:54321',
      supabaseAnonKey: 'test-key',
      accessToken: 'test-token',
    });

    expect(agent.getTasteProfile()).toBeNull();

    agent.updateTasteProfile({
      version: 3,
      confidence: 0.5,
      style_vector: { minimalist: 0.8 },
      color_preferences: {},
      material_preferences: {},
      spatial_preferences: {},
      layout_preferences: {},
      furniture_preferences: {},
      liked_clip_centroid: [],
      disliked_clip_centroid: [],
      category_confidence: {},
      conversation_keywords: ['minimalist'],
      reference_image_ids: [],
    });

    expect(agent.getTasteProfile()?.confidence).toBe(0.5);
    expect(agent.getTasteProfile()?.style_vector.minimalist).toBe(0.8);
  });

  it('should load message history via persistence', async () => {
    const historyMessages = [
      {
        id: generateId(),
        sessionId: 'session-1',
        role: 'user' as const,
        content: 'Previous message',
        messageType: 'text' as const,
        metadata: null,
        createdAt: '2026-03-20T00:00:00Z',
      },
    ];

    const historyPersistence: MessagePersistence = {
      saveMessage: async () => {},
      loadMessages: async () => historyMessages,
    };

    const agent = new DesignerAgent({
      registry,
      userId: 'user-1',
      projectId: 'project-1',
      sessionId: 'session-1',
      projectType: 'interior',
      supabaseUrl: 'http://localhost:54321',
      supabaseAnonKey: 'test-key',
      accessToken: 'test-token',
      persistence: historyPersistence,
    });

    const loaded = await agent.loadHistory('session-1');
    expect(loaded).toHaveLength(1);
    expect(loaded[0]?.content).toBe('Previous message');
  });
});

// ─── SkillRegistry unit tests (skill manager scenarios) ──────────────────────

describe('SkillRegistry for SkillManager', () => {
  let registry: SkillRegistry;
  let eventBus: SkillEventBus;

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

  function createMockSkill(slug: string, tools: string[] = []): SkillPlugin {
    return {
      manifest: {
        slug,
        name: slug,
        version: '1.0.0',
        description: `Mock ${slug}`,
        disciplines: ['interior'],
        requiredSecrets: [],
        agentTools: tools.map((name) => ({
          name,
          description: `Tool ${name}`,
          parameters: {},
        })),
      },
      onLoad: vi.fn().mockResolvedValue(undefined),
      executeTool: vi.fn().mockResolvedValue({ success: true }),
      onUnload: vi.fn().mockResolvedValue(undefined),
    };
  }

  beforeEach(() => {
    eventBus = new SkillEventBus();
    registry = new SkillRegistry(eventBus);
  });

  it('should list registered skills', async () => {
    const skill1 = createMockSkill('skill-a', ['tool_a']);
    const skill2 = createMockSkill('skill-b', ['tool_b']);

    await registry.register(skill1, mockContext);
    await registry.register(skill2, mockContext);

    const skills = registry.listSkills();
    expect(skills).toHaveLength(2);
    expect(skills.map((s) => s.manifest.slug)).toContain('skill-a');
    expect(skills.map((s) => s.manifest.slug)).toContain('skill-b');
  });

  it('should unregister skills and clean up tools', async () => {
    const skill = createMockSkill('removable', ['my_tool']);
    await registry.register(skill, mockContext);

    expect(registry.hasTool('my_tool')).toBe(true);
    expect(registry.hasSkill('removable')).toBe(true);

    await registry.unregister('removable');

    expect(registry.hasTool('my_tool')).toBe(false);
    expect(registry.hasSkill('removable')).toBe(false);
    expect(skill.onUnload).toHaveBeenCalled();
  });

  it('should list all tools with their skill mappings', async () => {
    const skill = createMockSkill('mapper', ['tool_x', 'tool_y']);
    await registry.register(skill, mockContext);

    const tools = registry.listTools();
    expect(tools).toHaveLength(2);
    expect(tools.every((t) => t.skillSlug === 'mapper')).toBe(true);
  });
});

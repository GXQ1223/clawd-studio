import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DesignerAgent, generateId } from '../src/agent.js';
import type {
  AgentMessage,
  DesignerAgentOptions,
  MessagePersistence,
  ProgressEvent,
  BriefAnalysis,
} from '../src/agent.js';
import { SkillRegistry } from '../src/skills/registry.js';
import { SkillEventBus } from '../src/skills/event-bus.js';
import type {
  SkillPlugin,
  SkillManifest,
  SkillContext,
  SkillToolResult,
  TasteProfile,
} from '../src/skills/types.js';

// ─── Helpers ────────────────────────────────────────────────────────────────

function createMockContext(): Omit<DesignerAgentOptions, 'registry'> {
  return {
    userId: 'user-1',
    projectId: 'proj-1',
    sessionId: 'sess-1',
    projectType: 'interior',
    supabaseUrl: 'https://test.supabase.co',
    supabaseAnonKey: 'test-key',
    accessToken: 'token',
  };
}

function createMockSkill(overrides?: {
  slug?: string;
  tools?: SkillManifest['agentTools'];
  hooks?: SkillManifest['hooks'];
  executeTool?: SkillPlugin['executeTool'];
}): SkillPlugin {
  const manifest: SkillManifest = {
    slug: overrides?.slug ?? 'test-skill',
    name: 'Test Skill',
    version: '1.0.0',
    description: 'A test skill',
    disciplines: ['interior'],
    requiredSecrets: [],
    agentTools: overrides?.tools ?? [
      { name: 'test_tool', description: 'A test tool', parameters: {} },
    ],
    hooks: overrides?.hooks,
    defaultEnabled: true,
  };

  return {
    manifest,
    onLoad: vi.fn().mockResolvedValue(undefined),
    executeTool:
      overrides?.executeTool ??
      vi.fn().mockResolvedValue({ success: true, data: { result: 'ok' } }),
    onUnload: vi.fn().mockResolvedValue(undefined),
  };
}

function createMockTasteProfile(): TasteProfile {
  return {
    version: 3,
    confidence: 0.5,
    style_vector: { minimalist: 0.8, industrial: -0.4 },
    color_preferences: { warm_tones: 0.7 },
    material_preferences: { natural_wood: 0.9 },
    spatial_preferences: { open_plan: 0.6 },
    layout_preferences: { island_kitchen: 0.7 },
    furniture_preferences: { low_profile: 0.6 },
    liked_clip_centroid: [],
    disliked_clip_centroid: [],
    category_confidence: { rendering: 0.8 },
    conversation_keywords: ['warm', 'organic'],
    reference_image_ids: [],
  };
}

function createMockPersistence(): MessagePersistence {
  const messages: AgentMessage[] = [];
  return {
    saveMessage: vi.fn(async (msg: AgentMessage) => {
      messages.push(msg);
    }),
    loadMessages: vi.fn(async () => [...messages]),
  };
}

// ─── Tests ──────────────────────────────────────────────────────────────────

describe('DesignerAgent', () => {
  let registry: SkillRegistry;
  let eventBus: SkillEventBus;
  let agent: DesignerAgent;
  let progressEvents: ProgressEvent[];

  beforeEach(() => {
    eventBus = new SkillEventBus();
    registry = new SkillRegistry(eventBus);
    progressEvents = [];

    agent = new DesignerAgent({
      ...createMockContext(),
      registry,
      onProgress: (event) => progressEvents.push(event),
    });
  });

  describe('constructor and state', () => {
    it('initializes with correct defaults', () => {
      expect(agent.getMessages()).toEqual([]);
      expect(agent.getIsProcessing()).toBe(false);
      expect(agent.getTasteProfile()).toBeNull();
      expect(agent.getActiveCategory()).toBeNull();
      expect(agent.getSessionId()).toBe('sess-1');
    });

    it('accepts initial taste profile', () => {
      const profile = createMockTasteProfile();
      const agentWithProfile = new DesignerAgent({
        ...createMockContext(),
        registry,
        tasteProfile: profile,
        activeCategory: 'rendering',
      });

      expect(agentWithProfile.getTasteProfile()).toEqual(profile);
      expect(agentWithProfile.getActiveCategory()).toBe('rendering');
    });
  });

  describe('message management', () => {
    it('addMessage stores the message and emits progress', async () => {
      const msg: AgentMessage = {
        id: 'msg-1',
        sessionId: 'sess-1',
        role: 'user',
        content: 'Hello',
        messageType: 'text',
        metadata: null,
        createdAt: new Date().toISOString(),
      };

      await agent.addMessage(msg);

      expect(agent.getMessages()).toHaveLength(1);
      expect(agent.getMessages()[0]).toEqual(msg);
      expect(progressEvents).toHaveLength(1);
      expect(progressEvents[0].type).toBe('message_added');
      expect(progressEvents[0].message).toEqual(msg);
    });

    it('addMessage persists when persistence is provided', async () => {
      const persistence = createMockPersistence();
      const agentWithPersistence = new DesignerAgent({
        ...createMockContext(),
        registry,
        persistence,
      });

      const msg: AgentMessage = {
        id: 'msg-1',
        sessionId: 'sess-1',
        role: 'user',
        content: 'Hello',
        messageType: 'text',
        metadata: null,
        createdAt: new Date().toISOString(),
      };

      await agentWithPersistence.addMessage(msg);
      expect(persistence.saveMessage).toHaveBeenCalledWith(msg);
    });

    it('loadHistory loads messages from persistence', async () => {
      const persistence = createMockPersistence();
      const storedMessages: AgentMessage[] = [
        {
          id: 'msg-1',
          sessionId: 'sess-1',
          role: 'user',
          content: 'Hello',
          messageType: 'text',
          metadata: null,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'msg-2',
          sessionId: 'sess-1',
          role: 'assistant',
          content: 'Hi there!',
          messageType: 'text',
          metadata: null,
          createdAt: new Date().toISOString(),
        },
      ];

      (persistence.loadMessages as ReturnType<typeof vi.fn>).mockResolvedValue(storedMessages);

      const agentWithPersistence = new DesignerAgent({
        ...createMockContext(),
        registry,
        persistence,
      });

      const loaded = await agentWithPersistence.loadHistory('sess-1');
      expect(loaded).toHaveLength(2);
      expect(loaded[0].content).toBe('Hello');
      expect(loaded[1].content).toBe('Hi there!');
    });

    it('getMessages returns a copy (not a reference)', async () => {
      const msg: AgentMessage = {
        id: 'msg-1',
        sessionId: 'sess-1',
        role: 'user',
        content: 'Hello',
        messageType: 'text',
        metadata: null,
        createdAt: new Date().toISOString(),
      };

      await agent.addMessage(msg);
      const messages = agent.getMessages();
      messages.pop();
      expect(agent.getMessages()).toHaveLength(1);
    });
  });

  describe('taste profile and category', () => {
    it('updates taste profile', () => {
      const profile = createMockTasteProfile();
      agent.updateTasteProfile(profile);
      expect(agent.getTasteProfile()).toEqual(profile);
    });

    it('sets active category', () => {
      agent.setActiveCategory('floor_layout');
      expect(agent.getActiveCategory()).toBe('floor_layout');
    });

    it('clears active category', () => {
      agent.setActiveCategory('rendering');
      agent.setActiveCategory(null);
      expect(agent.getActiveCategory()).toBeNull();
    });
  });

  describe('processMessage', () => {
    it('adds user message and returns response', async () => {
      const responses = await agent.processMessage('Hello!');

      expect(agent.getMessages().length).toBeGreaterThanOrEqual(2);
      expect(agent.getMessages()[0].role).toBe('user');
      expect(agent.getMessages()[0].content).toBe('Hello!');
      expect(responses.length).toBeGreaterThan(0);
      expect(responses[0].role).toBe('assistant');
    });

    it('emits processing_started and processing_completed', async () => {
      await agent.processMessage('Hello!');

      const types = progressEvents.map((e) => e.type);
      expect(types).toContain('processing_started');
      expect(types).toContain('processing_completed');
    });

    it('enters swipe mode on trigger keywords', async () => {
      const responses = await agent.processMessage('show me designs');

      const types = progressEvents.map((e) => e.type);
      expect(types).toContain('swipe_mode_entered');
      expect(responses[0].content).toContain('Swipe right');
    });

    it('uses extract_preferences tool when available', async () => {
      const extractTool = vi.fn().mockResolvedValue({
        success: true,
        messages: [
          { role: 'assistant' as const, content: 'I noticed you like warm tones!' },
        ],
      });

      const skill = createMockSkill({
        slug: 'pref-engine',
        tools: [
          { name: 'extract_preferences', description: 'Extract prefs', parameters: {} },
        ],
        executeTool: extractTool,
      });

      const ctx: SkillContext = {
        userId: 'user-1',
        projectId: 'proj-1',
        sessionId: 'sess-1',
        tasteProfile: null,
        activeCategory: null,
        projectType: 'interior',
        supabaseUrl: 'https://test.supabase.co',
        supabaseAnonKey: 'test-key',
        accessToken: 'token',
      };

      await registry.register(skill, ctx);

      const responses = await agent.processMessage('I love warm earthy colors');

      expect(extractTool).toHaveBeenCalled();
      expect(responses.some((r) => r.content.includes('warm tones'))).toBe(true);
    });

    it('uses conduct_interview tool as fallback', async () => {
      const interviewTool = vi.fn().mockResolvedValue({
        success: true,
        messages: [
          { role: 'assistant' as const, content: 'What style resonates with you?' },
        ],
      });

      const skill = createMockSkill({
        slug: 'convo-agent',
        tools: [
          { name: 'conduct_interview', description: 'Interview', parameters: {} },
        ],
        executeTool: interviewTool,
      });

      const ctx: SkillContext = {
        userId: 'user-1',
        projectId: 'proj-1',
        sessionId: 'sess-1',
        tasteProfile: null,
        activeCategory: null,
        projectType: 'interior',
        supabaseUrl: 'https://test.supabase.co',
        supabaseAnonKey: 'test-key',
        accessToken: 'token',
      };

      await registry.register(skill, ctx);

      const responses = await agent.processMessage('Hi, I need design help');

      expect(interviewTool).toHaveBeenCalled();
      expect(responses.some((r) => r.content.includes('style resonates'))).toBe(true);
    });

    it('handles voice message type', async () => {
      const responses = await agent.processMessage('I like modern designs', 'voice');

      expect(agent.getMessages()[0].messageType).toBe('voice');
      expect(responses.length).toBeGreaterThan(0);
    });

    it('provides fallback response when no skills available', async () => {
      const responses = await agent.processMessage('Help me design a room');

      expect(responses).toHaveLength(1);
      expect(responses[0].role).toBe('assistant');
      expect(responses[0].content).toContain('share your vision');
    });

    it('handles errors gracefully', async () => {
      const errorTool = vi.fn().mockRejectedValue(new Error('API timeout'));

      const skill = createMockSkill({
        slug: 'error-skill',
        tools: [
          { name: 'extract_preferences', description: 'Extract', parameters: {} },
        ],
        executeTool: errorTool,
      });

      const ctx: SkillContext = {
        userId: 'user-1',
        projectId: 'proj-1',
        sessionId: 'sess-1',
        tasteProfile: null,
        activeCategory: null,
        projectType: 'interior',
        supabaseUrl: 'https://test.supabase.co',
        supabaseAnonKey: 'test-key',
        accessToken: 'token',
      };

      await registry.register(skill, ctx);

      const responses = await agent.processMessage('test error');

      expect(responses).toHaveLength(1);
      expect(responses[0].content).toContain('API timeout');
      const types = progressEvents.map((e) => e.type);
      expect(types).toContain('error');
      expect(types).toContain('processing_completed');
    });

    it('isProcessing is false after completion', async () => {
      await agent.processMessage('Hello');
      expect(agent.getIsProcessing()).toBe(false);
    });
  });

  describe('analyzeBrief', () => {
    it('routes to analyze_brief tool and returns analysis', async () => {
      const analysis: BriefAnalysis = {
        style: 'minimalist',
        colorPalette: ['#fff', '#000'],
        roomType: 'living room',
        budgetRange: '$5k-$10k',
        keyRequirements: ['natural light'],
        executionPlan: ['Generate mood board', 'Create floor plan'],
      };

      const skill = createMockSkill({
        slug: 'brief-analyzer',
        tools: [
          { name: 'analyze_brief', description: 'Analyze', parameters: {} },
        ],
        executeTool: vi.fn().mockResolvedValue({ success: true, data: analysis }),
      });

      const ctx: SkillContext = {
        userId: 'user-1',
        projectId: 'proj-1',
        sessionId: 'sess-1',
        tasteProfile: null,
        activeCategory: null,
        projectType: 'interior',
        supabaseUrl: 'https://test.supabase.co',
        supabaseAnonKey: 'test-key',
        accessToken: 'token',
      };

      await registry.register(skill, ctx);

      const result = await agent.analyzeBrief('I want a minimalist living room');
      expect(result).toEqual(analysis);
    });

    it('throws on failure', async () => {
      const skill = createMockSkill({
        slug: 'brief-analyzer',
        tools: [
          { name: 'analyze_brief', description: 'Analyze', parameters: {} },
        ],
        executeTool: vi.fn().mockResolvedValue({
          success: false,
          error: 'Analysis failed',
        }),
      });

      const ctx: SkillContext = {
        userId: 'user-1',
        projectId: 'proj-1',
        sessionId: 'sess-1',
        tasteProfile: null,
        activeCategory: null,
        projectType: 'interior',
        supabaseUrl: 'https://test.supabase.co',
        supabaseAnonKey: 'test-key',
        accessToken: 'token',
      };

      await registry.register(skill, ctx);

      await expect(agent.analyzeBrief('test')).rejects.toThrow('Analysis failed');
    });
  });

  describe('planExecution', () => {
    it('creates execution steps from analysis', () => {
      const analysis: BriefAnalysis = {
        style: 'minimalist',
        colorPalette: ['#fff'],
        roomType: 'bedroom',
        budgetRange: '$2k-$5k',
        keyRequirements: ['calm ambience'],
        executionPlan: ['Generate minimalist renders', 'Create floor plan'],
      };

      const plan = agent.planExecution(analysis);

      expect(plan.steps).toHaveLength(2);
      expect(plan.steps[0].toolName).toBe('generate_render');
      expect(plan.steps[0].description).toBe('Generate minimalist renders');
      expect(plan.summary).toContain('2 steps');
      expect(plan.summary).toContain('minimalist');
    });

    it('returns empty plan for empty execution plan', () => {
      const analysis: BriefAnalysis = {
        style: 'modern',
        colorPalette: [],
        roomType: 'office',
        budgetRange: '',
        keyRequirements: [],
        executionPlan: [],
      };

      const plan = agent.planExecution(analysis);
      expect(plan.steps).toHaveLength(0);
    });
  });

  describe('runPlan', () => {
    it('executes all steps and collects results', async () => {
      const toolResult: SkillToolResult = {
        success: true,
        data: { imageUrl: 'https://test.com/img.png' },
        messages: [{ role: 'assistant', content: 'Render generated!' }],
      };

      const skill = createMockSkill({
        slug: 'render-gen',
        tools: [
          { name: 'generate_render', description: 'Generate', parameters: {} },
        ],
        executeTool: vi.fn().mockResolvedValue(toolResult),
      });

      const ctx: SkillContext = {
        userId: 'user-1',
        projectId: 'proj-1',
        sessionId: 'sess-1',
        tasteProfile: null,
        activeCategory: null,
        projectType: 'interior',
        supabaseUrl: 'https://test.supabase.co',
        supabaseAnonKey: 'test-key',
        accessToken: 'token',
      };

      await registry.register(skill, ctx);

      const plan = {
        steps: [
          { toolName: 'generate_render', params: { prompt: 'test' }, description: 'Step 1' },
        ],
        summary: 'Test plan',
      };

      const results = await agent.runPlan(plan);

      expect(results).toHaveLength(1);
      expect(results[0].success).toBe(true);

      const types = progressEvents.map((e) => e.type);
      expect(types).toContain('processing_started');
      expect(types).toContain('tool_started');
      expect(types).toContain('tool_completed');
      expect(types).toContain('processing_completed');

      // Check that skill messages were added
      const msgs = agent.getMessages();
      expect(msgs.some((m) => m.content === 'Render generated!')).toBe(true);
    });

    it('sets isProcessing false even on error', async () => {
      const skill = createMockSkill({
        slug: 'fail-skill',
        tools: [
          { name: 'failing_tool', description: 'Fails', parameters: {} },
        ],
        executeTool: vi.fn().mockRejectedValue(new Error('Boom')),
      });

      const ctx: SkillContext = {
        userId: 'user-1',
        projectId: 'proj-1',
        sessionId: 'sess-1',
        tasteProfile: null,
        activeCategory: null,
        projectType: 'interior',
        supabaseUrl: 'https://test.supabase.co',
        supabaseAnonKey: 'test-key',
        accessToken: 'token',
      };

      await registry.register(skill, ctx);

      const plan = {
        steps: [
          { toolName: 'failing_tool', params: {}, description: 'Fail step' },
        ],
        summary: 'Failing plan',
      };

      await expect(agent.runPlan(plan)).rejects.toThrow('Boom');
      expect(agent.getIsProcessing()).toBe(false);
    });
  });

  describe('swipe mode', () => {
    it('detects swipe trigger keywords', async () => {
      const keywords = ['show me designs', 'start swiping', 'let me swipe'];

      for (const keyword of keywords) {
        progressEvents = [];
        const freshAgent = new DesignerAgent({
          ...createMockContext(),
          registry,
          onProgress: (event) => progressEvents.push(event),
        });

        await freshAgent.processMessage(keyword);

        const types = progressEvents.map((e) => e.type);
        expect(types).toContain('swipe_mode_entered');
      }
    });

    it('onSwipeModeExited emits event', () => {
      agent.onSwipeModeExited();

      expect(progressEvents).toHaveLength(1);
      expect(progressEvents[0].type).toBe('swipe_mode_exited');
    });
  });

  describe('context building', () => {
    it('passes taste profile and active category to skill tools', async () => {
      const profile = createMockTasteProfile();
      const executeTool = vi.fn().mockResolvedValue({
        success: true,
        messages: [{ role: 'assistant' as const, content: 'Noted!' }],
      });

      const skill = createMockSkill({
        slug: 'context-check',
        tools: [
          { name: 'extract_preferences', description: 'Extract', parameters: {} },
        ],
        executeTool,
      });

      const ctx: SkillContext = {
        userId: 'user-1',
        projectId: 'proj-1',
        sessionId: 'sess-1',
        tasteProfile: null,
        activeCategory: null,
        projectType: 'interior',
        supabaseUrl: 'https://test.supabase.co',
        supabaseAnonKey: 'test-key',
        accessToken: 'token',
      };

      await registry.register(skill, ctx);

      agent.updateTasteProfile(profile);
      agent.setActiveCategory('material');

      await agent.processMessage('I like oak wood');

      // Verify the context passed to executeTool has taste profile and category
      const callContext = executeTool.mock.calls[0][2] as SkillContext;
      expect(callContext.tasteProfile).toEqual(profile);
      expect(callContext.activeCategory).toBe('material');
    });
  });

  describe('getRegistry', () => {
    it('returns the registry instance', () => {
      expect(agent.getRegistry()).toBe(registry);
    });
  });
});

describe('generateId', () => {
  it('generates unique IDs', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 100; i++) {
      ids.add(generateId());
    }
    expect(ids.size).toBe(100);
  });

  it('generates string IDs', () => {
    const id = generateId();
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
  });
});

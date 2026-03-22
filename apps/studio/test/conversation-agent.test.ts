import { describe, it, expect, vi, beforeEach } from 'vitest';
import type {
  SkillContext,
  TasteProfile,
  VoiceTranscribedPayload,
  ConversationSignalPayload,
} from '@clawd/agent-core';
import { ConversationAgentSkill } from '@/skills/conversation-agent/ConversationAgentSkill';
import type { ConversationEventEmitter } from '@/skills/conversation-agent/ConversationAgentSkill';
import {
  extractPreferencesFromText,
  detectTopicsFromText,
  generateAcknowledgement,
} from '@/skills/conversation-agent/preference-extraction';
import {
  selectNextQuestion,
  getVoiceEncouragement,
  INTERVIEW_QUESTIONS,
} from '@/skills/conversation-agent/interview-questions';
import {
  CONVERSATION_SIGNAL_WEIGHT,
  MIN_INTERVIEW_QUESTIONS,
  MAX_INTERVIEW_QUESTIONS,
} from '@/skills/conversation-agent/types';

// ─── Helpers ────────────────────────────────────────────────────────────────

function createDefaultTasteProfile(): TasteProfile {
  return {
    version: 3,
    confidence: 0,
    style_vector: {},
    color_preferences: {},
    material_preferences: {},
    spatial_preferences: {},
    layout_preferences: {},
    furniture_preferences: {},
    liked_clip_centroid: [],
    disliked_clip_centroid: [],
    category_confidence: {},
    conversation_keywords: [],
    reference_image_ids: [],
  };
}

function createMockContext(overrides?: Partial<SkillContext>): SkillContext {
  return {
    userId: 'user-1',
    projectId: 'project-1',
    sessionId: 'session-1',
    tasteProfile: createDefaultTasteProfile(),
    activeCategory: null,
    projectType: 'interior',
    supabaseUrl: 'https://test.supabase.co',
    supabaseAnonKey: 'test-anon-key',
    accessToken: 'test-access-token',
    ...overrides,
  };
}

function createMockEventEmitter(): ConversationEventEmitter & {
  emitConversationSignal: ReturnType<typeof vi.fn>;
} {
  return {
    emitConversationSignal: vi.fn().mockResolvedValue(undefined),
  };
}

// ─── Preference Extraction Tests ────────────────────────────────────────────

describe('extractPreferencesFromText', () => {
  it('extracts style preferences', () => {
    const prefs = extractPreferencesFromText('I love minimalist and Japanese design');
    expect(prefs.length).toBeGreaterThanOrEqual(2);

    const minimalist = prefs.find((p) => p.dimension === 'minimalist');
    expect(minimalist).toBeDefined();
    expect(minimalist!.value).toBeGreaterThan(0);
    expect(minimalist!.signalType).toBe('style');

    const japanese = prefs.find((p) => p.dimension === 'japanese');
    expect(japanese).toBeDefined();
    expect(japanese!.value).toBeGreaterThan(0);
  });

  it('extracts color preferences', () => {
    const prefs = extractPreferencesFromText('I prefer warm tones and earthy colors');
    const warm = prefs.find((p) => p.dimension === 'warm_tones');
    expect(warm).toBeDefined();
    expect(warm!.signalType).toBe('color');

    const earth = prefs.find((p) => p.dimension === 'earth_tones');
    expect(earth).toBeDefined();
  });

  it('extracts material preferences', () => {
    const prefs = extractPreferencesFromText('I love natural wood and marble finishes');
    const wood = prefs.find((p) => p.dimension === 'natural_wood');
    expect(wood).toBeDefined();
    expect(wood!.signalType).toBe('material');
  });

  it('detects negative preferences', () => {
    const prefs = extractPreferencesFromText("I don't like industrial or concrete at all");
    const industrial = prefs.find((p) => p.dimension === 'industrial');
    expect(industrial).toBeDefined();
    expect(industrial!.value).toBeLessThan(0);

    const concrete = prefs.find((p) => p.dimension === 'concrete');
    expect(concrete).toBeDefined();
    expect(concrete!.value).toBeLessThan(0);
  });

  it('extracts spatial preferences', () => {
    const prefs = extractPreferencesFromText(
      'I want open plan living with high ceilings and lots of natural light',
    );
    expect(prefs.find((p) => p.dimension === 'open_plan')).toBeDefined();
    expect(prefs.find((p) => p.dimension === 'high_ceilings')).toBeDefined();
    expect(prefs.find((p) => p.dimension === 'natural_light')).toBeDefined();
  });

  it('extracts furniture preferences', () => {
    const prefs = extractPreferencesFromText('I like low profile furniture with organic shapes');
    expect(prefs.find((p) => p.dimension === 'low_profile')).toBeDefined();
    expect(prefs.find((p) => p.dimension === 'organic_shapes')).toBeDefined();
  });

  it('returns empty for unrelated text', () => {
    const prefs = extractPreferencesFromText('I went to the grocery store yesterday');
    expect(prefs.length).toBe(0);
  });

  it('does not duplicate dimensions from same message', () => {
    const prefs = extractPreferencesFromText('minimalist, clean, simple design');
    const minimalistPrefs = prefs.filter((p) => p.dimension === 'minimalist');
    expect(minimalistPrefs.length).toBe(1);
  });
});

// ─── Topic Detection Tests ──────────────────────────────────────────────────

describe('detectTopicsFromText', () => {
  it('detects style topics', () => {
    const topics = detectTopicsFromText('I love minimalist modern style');
    expect(topics).toContain('style');
  });

  it('detects color topics', () => {
    const topics = detectTopicsFromText('I prefer warm neutral tones');
    expect(topics).toContain('color');
  });

  it('detects material topics', () => {
    const topics = detectTopicsFromText('I love wood and marble textures');
    expect(topics).toContain('material');
  });

  it('detects multiple topics', () => {
    const topics = detectTopicsFromText(
      'I want a modern style with warm colors and wood materials',
    );
    expect(topics).toContain('style');
    expect(topics).toContain('color');
    expect(topics).toContain('material');
  });

  it('detects budget topics', () => {
    const topics = detectTopicsFromText('My budget is around $50k');
    expect(topics).toContain('budget');
  });

  it('detects lifestyle topics', () => {
    const topics = detectTopicsFromText('We like to entertain and host dinner parties');
    expect(topics).toContain('lifestyle');
  });
});

// ─── Acknowledgement Tests ──────────────────────────────────────────────────

describe('generateAcknowledgement', () => {
  it('generates acknowledgement for positive preferences', () => {
    const ack = generateAcknowledgement([
      { dimension: 'minimalist', value: 0.7, signalType: 'style', confidence: 0.8, keyword: 'minimalist' },
    ]);
    expect(ack).toContain('minimalist');
  });

  it('generates acknowledgement for negative preferences', () => {
    const ack = generateAcknowledgement([
      { dimension: 'industrial', value: -0.7, signalType: 'style', confidence: 0.8, keyword: 'industrial' },
    ]);
    expect(ack).toContain('industrial');
    expect(ack).toContain('steer away');
  });

  it('handles empty preferences', () => {
    const ack = generateAcknowledgement([]);
    expect(ack.length).toBeGreaterThan(0);
  });
});

// ─── Interview Question Selection Tests ─────────────────────────────────────

describe('selectNextQuestion', () => {
  it('returns a question for uncovered topics', () => {
    const question = selectNextQuestion('interior', [], 0);
    expect(question).not.toBeNull();
    expect(question!.question.length).toBeGreaterThan(0);
  });

  it('prioritizes uncovered topics', () => {
    // Style is highest priority — should get style first when nothing covered
    const question = selectNextQuestion('interior', [], 0);
    expect(question).not.toBeNull();
    expect(question!.topic).toBe('style');
  });

  it('moves to next topic when style is covered', () => {
    const question = selectNextQuestion('interior', ['style'], 1);
    expect(question).not.toBeNull();
    expect(question!.topic).not.toBe('style');
  });

  it('filters by discipline', () => {
    // Landscape-specific question should not appear for interior
    const allQuestions = INTERVIEW_QUESTIONS.filter(
      (q) => q.topic === 'spatial' && !q.disciplines.includes('interior'),
    );
    // If there are landscape-only questions, they shouldn't be selected for interior
    if (allQuestions.length > 0) {
      for (let i = 0; i < 20; i++) {
        const question = selectNextQuestion('interior', [], i);
        if (question && question.topic === 'spatial') {
          expect(question.disciplines).toContain('interior');
        }
      }
    }
  });

  it('returns null-safe when all topics covered', () => {
    const allTopics = ['style', 'color', 'material', 'spatial', 'budget', 'lifestyle', 'inspiration'] as const;
    const result = selectNextQuestion('interior', [...allTopics], 100);
    // Should return a follow-up question or null — either is acceptable
    expect(result === null || typeof result.question === 'string').toBe(true);
  });
});

// ─── Voice Encouragement Tests ──────────────────────────────────────────────

describe('getVoiceEncouragement', () => {
  it('returns encouragement on first question', () => {
    const msg = getVoiceEncouragement(0);
    expect(msg.length).toBeGreaterThan(0);
    expect(msg).toContain('🎙️');
  });

  it('returns encouragement on third question', () => {
    const msg = getVoiceEncouragement(2);
    expect(msg.length).toBeGreaterThan(0);
  });

  it('returns empty on other questions', () => {
    const msg = getVoiceEncouragement(1);
    expect(msg).toBe('');
  });
});

// ─── ConversationAgentSkill Tests ───────────────────────────────────────────

describe('ConversationAgentSkill', () => {
  let skill: ConversationAgentSkill;
  let emitter: ReturnType<typeof createMockEventEmitter>;
  let context: SkillContext;

  beforeEach(async () => {
    emitter = createMockEventEmitter();
    skill = new ConversationAgentSkill(emitter);
    context = createMockContext();
    await skill.onLoad(context);
  });

  describe('manifest', () => {
    it('has correct slug', () => {
      expect(skill.manifest.slug).toBe('conversation-agent');
    });

    it('registers three tools', () => {
      expect(skill.manifest.agentTools).toHaveLength(3);
      const toolNames = skill.manifest.agentTools.map((t) => t.name);
      expect(toolNames).toContain('conduct_interview');
      expect(toolNames).toContain('generate_check_in');
      expect(toolNames).toContain('extract_preferences');
    });

    it('has onVoiceTranscribed hook', () => {
      expect(skill.manifest.hooks?.onVoiceTranscribed).toBeDefined();
    });

    it('supports all disciplines', () => {
      expect(skill.manifest.disciplines).toEqual([
        'interior',
        'architecture',
        'landscape',
        'product',
      ]);
    });

    it('is enabled by default', () => {
      expect(skill.manifest.defaultEnabled).toBe(true);
    });
  });

  describe('conduct_interview', () => {
    it('returns a question on first message', async () => {
      const result = await skill.executeTool(
        'conduct_interview',
        { userMessage: 'Hi, I love minimalist design' },
        context,
      );

      expect(result.success).toBe(true);
      expect(result.messages).toBeDefined();
      expect(result.messages!.length).toBeGreaterThan(0);
      expect(result.messages![0].role).toBe('assistant');
    });

    it('extracts preferences from user message', async () => {
      const result = await skill.executeTool(
        'conduct_interview',
        { userMessage: 'I love warm wood tones and Japanese minimalism' },
        context,
      );

      expect(result.success).toBe(true);
      // Should emit conversation signals
      expect(emitter.emitConversationSignal).toHaveBeenCalled();
    });

    it('tracks covered topics', async () => {
      await skill.executeTool(
        'conduct_interview',
        { userMessage: 'I like minimalist modern style' },
        context,
      );

      const state = skill.getState();
      expect(state.topicsCovered).toContain('style');
    });

    it('completes onboarding after enough questions', async () => {
      // Simulate multiple interview rounds covering different topics
      const messages = [
        'I love minimalist Japanese style',
        'Warm earthy tones please, no bold colors',
        'Natural wood and marble materials',
        'Open plan with high ceilings and lots of light',
        'Budget is around $100k, we entertain a lot',
      ];

      let lastResult;
      for (const msg of messages) {
        lastResult = await skill.executeTool(
          'conduct_interview',
          { userMessage: msg },
          context,
        );
      }

      expect(lastResult!.success).toBe(true);
      expect(lastResult!.data).toHaveProperty('onboardingComplete', true);
      expect(lastResult!.data).toHaveProperty('shouldEnterSwipeMode', true);
      expect(skill.isOnboardingComplete()).toBe(true);
    });

    it('encourages voice input', async () => {
      const result = await skill.executeTool(
        'conduct_interview',
        { userMessage: 'Hello, I need help designing my space' },
        context,
      );

      // First question should include voice encouragement
      const messageContent = result.messages?.[0]?.content ?? '';
      expect(messageContent).toContain('🎙️');
    });

    it('emits raw signal values (2x weight applied by preference engine)', async () => {
      await skill.executeTool(
        'conduct_interview',
        { userMessage: 'I love minimalist design' },
        context,
      );

      expect(emitter.emitConversationSignal).toHaveBeenCalled();
      const call = emitter.emitConversationSignal.mock.calls[0][0] as ConversationSignalPayload;
      // Signals should be raw values — 2x weight is applied in profile-computation.ts
      // via SOURCE_WEIGHTS.conversation, not here (avoids double-weighting)
      const signal = call.signals.find((s) => s.dimension === 'minimalist');
      expect(signal).toBeDefined();
      expect(Math.abs(signal!.value)).toBeGreaterThan(0);
      expect(Math.abs(signal!.value)).toBeLessThanOrEqual(1.0);
    });
  });

  describe('generate_check_in', () => {
    it('generates a question for low confidence', async () => {
      const result = await skill.executeTool(
        'generate_check_in',
        { confidence: 0.1 },
        context,
      );

      expect(result.success).toBe(true);
      expect(result.messages).toBeDefined();
      expect(result.messages!.length).toBe(1);
      expect(result.messages![0].content.length).toBeGreaterThan(0);
    });

    it('generates category-specific question when category provided', async () => {
      const result = await skill.executeTool(
        'generate_check_in',
        {
          confidence: 0.5,
          swipeCount: 30,
          recentSwipeCategories: ['rendering'],
        },
        context,
      );

      expect(result.success).toBe(true);
      expect(result.messages).toBeDefined();
    });

    it('generates exploration question for high confidence', async () => {
      const result = await skill.executeTool(
        'generate_check_in',
        { confidence: 0.8 },
        context,
      );

      expect(result.success).toBe(true);
      expect(result.messages!.length).toBe(1);
    });
  });

  describe('extract_preferences', () => {
    it('extracts preferences from text message', async () => {
      const result = await skill.executeTool(
        'extract_preferences',
        { message: 'I want a scandinavian look with warm wood', messageType: 'text' },
        context,
      );

      expect(result.success).toBe(true);
      expect((result.data as Record<string, unknown>)['preferencesExtracted']).toBeGreaterThan(0);
    });

    it('emits signals for extracted preferences', async () => {
      await skill.executeTool(
        'extract_preferences',
        { message: 'I love brass and marble', messageType: 'text' },
        context,
      );

      expect(emitter.emitConversationSignal).toHaveBeenCalled();
    });

    it('returns empty for unrelated text', async () => {
      const result = await skill.executeTool(
        'extract_preferences',
        { message: 'How is the weather today?', messageType: 'text' },
        context,
      );

      expect(result.success).toBe(true);
      expect((result.data as Record<string, unknown>)['preferencesExtracted']).toBe(0);
    });

    it('provides acknowledgement for voice messages with preferences', async () => {
      const result = await skill.executeTool(
        'extract_preferences',
        { message: 'I love minimalist Japanese design with natural wood', messageType: 'voice' },
        context,
      );

      expect(result.success).toBe(true);
      expect(result.messages).toBeDefined();
      expect(result.messages!.length).toBeGreaterThan(0);
    });
  });

  describe('onVoiceTranscribed hook', () => {
    it('extracts preferences from voice transcription', async () => {
      const payload: VoiceTranscribedPayload = {
        userId: 'user-1',
        sessionId: 'session-1',
        transcription: 'I really love warm Scandinavian interiors with lots of natural light',
        audioDurationMs: 5000,
      };

      await skill.manifest.hooks!.onVoiceTranscribed!(payload);
      expect(emitter.emitConversationSignal).toHaveBeenCalled();
    });

    it('does not emit for unrelated transcription', async () => {
      const payload: VoiceTranscribedPayload = {
        userId: 'user-1',
        sessionId: 'session-1',
        transcription: 'Hello how are you',
        audioDurationMs: 2000,
      };

      await skill.manifest.hooks!.onVoiceTranscribed!(payload);
      expect(emitter.emitConversationSignal).not.toHaveBeenCalled();
    });
  });

  describe('unknown tool', () => {
    it('returns error for unknown tool', async () => {
      const result = await skill.executeTool('unknown_tool', {}, context);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Unknown tool');
    });
  });

  describe('onUnload', () => {
    it('resets state on unload', async () => {
      // First, build up some state
      await skill.executeTool(
        'conduct_interview',
        { userMessage: 'I love minimalist design' },
        context,
      );
      expect(skill.getState().questionsAsked).toBeGreaterThan(0);

      await skill.onUnload();
      expect(skill.getState().questionsAsked).toBe(0);
      expect(skill.getState().topicsCovered).toEqual([]);
    });
  });
});

// ─── Constants Tests ────────────────────────────────────────────────────────

describe('constants', () => {
  it('conversation signal weight is 2.0', () => {
    expect(CONVERSATION_SIGNAL_WEIGHT).toBe(2.0);
  });

  it('interview thresholds are reasonable', () => {
    expect(MIN_INTERVIEW_QUESTIONS).toBeLessThanOrEqual(MAX_INTERVIEW_QUESTIONS);
    expect(MIN_INTERVIEW_QUESTIONS).toBeGreaterThan(0);
  });
});

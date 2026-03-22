import { describe, it, expect, vi, beforeEach } from 'vitest';
import type {
  SwipeRecordedPayload,
  ReferenceAnalyzedPayload,
  ConversationSignalPayload,
  TasteProfile,
  SwipeCategory,
  SkillContext,
} from '@clawd/agent-core';
import { PreferenceEngineSkill } from '@/skills/preference-engine/PreferenceEngineSkill';
import type { SupabaseAdapter, EventEmitter } from '@/skills/preference-engine/PreferenceEngineSkill';
import {
  extractSwipeSignals,
  extractReferenceSignals,
  extractConversationSignals,
  computeDurationWeight,
  compute3DInteractionWeight,
} from '@/skills/preference-engine/signal-extraction';
import {
  emaUpdate,
  recomputeTasteProfile,
  computeConsistencyFactor,
  computeUnlockedCategories,
  findNewlyUnlockedCategories,
} from '@/skills/preference-engine/profile-computation';
import {
  EMA_DECAY,
  SOURCE_WEIGHTS,
  CATEGORY_UNLOCK_THRESHOLDS,
} from '@/skills/preference-engine/types';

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

function createMockAdapter(overrides?: Partial<SupabaseAdapter>): SupabaseAdapter {
  return {
    writeSignals: vi.fn().mockResolvedValue(undefined),
    updateTasteProfile: vi.fn().mockResolvedValue(undefined),
    getTasteProfile: vi.fn().mockResolvedValue(createDefaultTasteProfile()),
    getSwipeCount: vi.fn().mockResolvedValue(0),
    getUnlockedCategories: vi.fn().mockResolvedValue(['rendering', 'color_palette']),
    updateUnlockedCategories: vi.fn().mockResolvedValue(undefined),
    getSignals: vi.fn().mockResolvedValue([]),
    ...overrides,
  };
}

function createMockEventEmitter(): EventEmitter & {
  emitCategoryUnlocked: ReturnType<typeof vi.fn>;
  emitTasteProfileUpdated: ReturnType<typeof vi.fn>;
} {
  return {
    emitCategoryUnlocked: vi.fn().mockResolvedValue(undefined),
    emitTasteProfileUpdated: vi.fn().mockResolvedValue(undefined),
  };
}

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

// ─── EMA Computation Tests ──────────────────────────────────────────────────

describe('emaUpdate', () => {
  it('applies EMA with default decay', () => {
    const result = emaUpdate(0, 1.0);
    expect(result).toBeCloseTo(EMA_DECAY * 0 + (1 - EMA_DECAY) * 1.0);
    expect(result).toBeCloseTo(0.05);
  });

  it('preserves existing value with decay', () => {
    const result = emaUpdate(0.5, 1.0);
    expect(result).toBeCloseTo(EMA_DECAY * 0.5 + (1 - EMA_DECAY) * 1.0);
  });

  it('allows custom decay', () => {
    const result = emaUpdate(0.5, 1.0, 0.8);
    expect(result).toBeCloseTo(0.8 * 0.5 + 0.2 * 1.0);
    expect(result).toBeCloseTo(0.6);
  });
});

// ─── Duration Weight Tests ──────────────────────────────────────────────────

describe('computeDurationWeight', () => {
  it('gives max weight for fast swipes (< 500ms)', () => {
    expect(computeDurationWeight(300)).toBe(1.2);
  });

  it('gives normal weight for moderate swipes', () => {
    expect(computeDurationWeight(800)).toBe(1.0);
  });

  it('gives lower weight for slow swipes', () => {
    expect(computeDurationWeight(1500)).toBe(0.8);
    expect(computeDurationWeight(2500)).toBe(0.6);
  });

  it('gives minimum weight for very slow swipes', () => {
    expect(computeDurationWeight(5000)).toBe(0.5);
  });
});

// ─── 3D Interaction Weight Tests ────────────────────────────────────────────

describe('compute3DInteractionWeight', () => {
  it('returns 1.0 for undefined interaction data', () => {
    expect(compute3DInteractionWeight(undefined)).toBe(1.0);
  });

  it('increases weight for significant rotation', () => {
    expect(compute3DInteractionWeight({ rotationAngle: Math.PI })).toBe(1.3);
  });

  it('increases weight for zoom interaction', () => {
    expect(compute3DInteractionWeight({ zoomLevel: 2.0 })).toBe(1.2);
  });

  it('increases weight for extended time', () => {
    expect(compute3DInteractionWeight({ timeSpentMs: 10000 })).toBe(1.3);
  });

  it('combines multiple interaction signals', () => {
    const weight = compute3DInteractionWeight({
      rotationAngle: Math.PI,
      zoomLevel: 2.0,
      timeSpentMs: 10000,
    });
    expect(weight).toBe(1.8);
  });

  it('caps weight at 2.0', () => {
    const weight = compute3DInteractionWeight({
      rotationAngle: Math.PI * 2,
      zoomLevel: 3.0,
      timeSpentMs: 30000,
    });
    // All bonuses: 1.0 + 0.3 + 0.2 + 0.3 = 1.8, under cap
    expect(weight).toBe(1.8);
    expect(weight).toBeLessThanOrEqual(2.0);
  });
});

// ─── Swipe Signal Extraction Tests ──────────────────────────────────────────

describe('extractSwipeSignals', () => {
  it('extracts signals for a rendering swipe right', () => {
    const payload: SwipeRecordedPayload = {
      userId: 'user-1',
      imageId: 'img-1',
      category: 'rendering',
      direction: 'right',
      swipeDurationMs: 800,
      styleTags: ['minimalist'],
    };

    const signals = extractSwipeSignals(payload);

    expect(signals.length).toBeGreaterThan(0);
    expect(signals.every((s) => s.source === 'swipe')).toBe(true);
    expect(signals.every((s) => s.category === 'rendering')).toBe(true);
    expect(signals.every((s) => s.value > 0)).toBe(true); // right swipe = positive
  });

  it('produces negative signals for left swipe', () => {
    const payload: SwipeRecordedPayload = {
      userId: 'user-1',
      imageId: 'img-1',
      category: 'rendering',
      direction: 'left',
      swipeDurationMs: 800,
      styleTags: [],
    };

    const signals = extractSwipeSignals(payload);
    expect(signals.every((s) => s.value < 0)).toBe(true);
  });

  it('applies duration weight to all signals', () => {
    const fastPayload: SwipeRecordedPayload = {
      userId: 'user-1',
      imageId: 'img-1',
      category: 'color_palette',
      direction: 'right',
      swipeDurationMs: 300,
      styleTags: [],
    };

    const slowPayload: SwipeRecordedPayload = {
      ...fastPayload,
      swipeDurationMs: 4000,
    };

    const fastSignals = extractSwipeSignals(fastPayload);
    const slowSignals = extractSwipeSignals(slowPayload);

    expect(fastSignals[0].weight).toBeGreaterThan(slowSignals[0].weight);
  });

  it('extracts signals from style tags', () => {
    const payload: SwipeRecordedPayload = {
      userId: 'user-1',
      imageId: 'img-1',
      category: 'rendering',
      direction: 'right',
      swipeDurationMs: 800,
      styleTags: ['scandinavian', 'warm', 'brass'],
    };

    const signals = extractSwipeSignals(payload);
    const styleTagSignals = signals.filter(
      (s) =>
        s.dimension === 'scandinavian' ||
        s.dimension === 'warm_tones' ||
        s.dimension === 'brass',
    );

    // 3 style tag signals (scandinavian, warm_tones, brass)
    // warm_tones also appears from category dimensions, so filter for unique tags only
    expect(styleTagSignals.length).toBeGreaterThanOrEqual(3);
  });

  it('applies 3D interaction weight for 3d_model category', () => {
    const payload: SwipeRecordedPayload = {
      userId: 'user-1',
      imageId: 'img-1',
      category: '3d_model',
      direction: 'right',
      swipeDurationMs: 800,
      interactionData: { rotationAngle: Math.PI, zoomLevel: 2.0 },
      styleTags: [],
    };

    const signals = extractSwipeSignals(payload);
    // Weight should be > 1.0 due to interaction data
    expect(signals[0].weight).toBeGreaterThan(1.0);
  });

  it('extracts signals for all 8 categories', () => {
    const categories: SwipeCategory[] = [
      'rendering',
      'floor_layout',
      'color_palette',
      'axonometric',
      '3d_model',
      'movement_flow',
      'material',
      'furniture',
    ];

    for (const category of categories) {
      const payload: SwipeRecordedPayload = {
        userId: 'user-1',
        imageId: 'img-1',
        category,
        direction: 'right',
        swipeDurationMs: 800,
        styleTags: [],
      };

      const signals = extractSwipeSignals(payload);
      expect(signals.length).toBeGreaterThan(0);
    }
  });
});

// ─── Reference Signal Extraction Tests ──────────────────────────────────────

describe('extractReferenceSignals', () => {
  it('extracts signals from style keywords', () => {
    const payload: ReferenceAnalyzedPayload = {
      userId: 'user-1',
      projectId: 'proj-1',
      referenceImageId: 'ref-1',
      analysis: {
        style_keywords: ['minimalist', 'scandinavian'],
      },
    };

    const signals = extractReferenceSignals(payload);
    expect(signals.length).toBe(2);
    expect(signals.every((s) => s.source === 'reference')).toBe(true);
    expect(signals.every((s) => s.value > 0)).toBe(true);
  });

  it('extracts signals from materials', () => {
    const payload: ReferenceAnalyzedPayload = {
      userId: 'user-1',
      projectId: 'proj-1',
      referenceImageId: 'ref-1',
      analysis: {
        materials: ['wood', 'marble'],
      },
    };

    const signals = extractReferenceSignals(payload);
    expect(signals.length).toBe(2);
    expect(signals.every((s) => s.signalType === 'material')).toBe(true);
  });

  it('extracts signals from spatial qualities', () => {
    const payload: ReferenceAnalyzedPayload = {
      userId: 'user-1',
      projectId: 'proj-1',
      referenceImageId: 'ref-1',
      analysis: {
        spatial_qualities: ['open-plan', 'cozy'],
      },
    };

    const signals = extractReferenceSignals(payload);
    expect(signals.length).toBe(2);
    expect(signals.every((s) => s.signalType === 'spatial')).toBe(true);
  });

  it('returns empty for unrecognized analysis data', () => {
    const payload: ReferenceAnalyzedPayload = {
      userId: 'user-1',
      projectId: 'proj-1',
      referenceImageId: 'ref-1',
      analysis: {
        style_keywords: ['unknown_style'],
        materials: ['unobtainium'],
      },
    };

    const signals = extractReferenceSignals(payload);
    expect(signals.length).toBe(0);
  });
});

// ─── Conversation Signal Extraction Tests ───────────────────────────────────

describe('extractConversationSignals', () => {
  it('maps conversation signals with conversation source', () => {
    const payload: ConversationSignalPayload = {
      userId: 'user-1',
      sessionId: 'sess-1',
      signals: [
        { dimension: 'minimalist', value: 0.8, signalType: 'style' },
        { dimension: 'warm_tones', value: 0.6, signalType: 'color' },
      ],
    };

    const signals = extractConversationSignals(payload);
    expect(signals.length).toBe(2);
    expect(signals.every((s) => s.source === 'conversation')).toBe(true);
    expect(signals[0].dimension).toBe('minimalist');
    expect(signals[0].value).toBe(0.8);
  });
});

// ─── Source Weights ─────────────────────────────────────────────────────────

describe('SOURCE_WEIGHTS', () => {
  it('has correct weight ratios', () => {
    expect(SOURCE_WEIGHTS.swipe).toBe(1.0);
    expect(SOURCE_WEIGHTS.reference).toBe(1.5);
    expect(SOURCE_WEIGHTS.conversation).toBe(2.0);
  });
});

// ─── Profile Recomputation Tests ────────────────────────────────────────────

describe('recomputeTasteProfile', () => {
  it('updates profile dimensions from signals', () => {
    const profile = createDefaultTasteProfile();
    const signals = [
      {
        source: 'swipe' as const,
        signalType: 'style' as const,
        category: 'rendering' as SwipeCategory,
        dimension: 'minimalist',
        value: 0.5,
        weight: 1.0,
      },
    ];

    const result = recomputeTasteProfile(profile, signals);
    expect(result.style_vector['minimalist']).toBeDefined();
    expect(result.style_vector['minimalist']).toBeGreaterThan(0);
  });

  it('applies source weights correctly', () => {
    const profile = createDefaultTasteProfile();

    const swipeSignals = [
      {
        source: 'swipe' as const,
        signalType: 'style' as const,
        category: null,
        dimension: 'minimalist',
        value: 0.5,
        weight: 1.0,
      },
    ];

    const conversationSignals = [
      {
        source: 'conversation' as const,
        signalType: 'style' as const,
        category: null,
        dimension: 'scandinavian',
        value: 0.5,
        weight: 1.0,
      },
    ];

    const swipeResult = recomputeTasteProfile(profile, swipeSignals);
    const convResult = recomputeTasteProfile(profile, conversationSignals);

    // Conversation signal should have 2x impact
    expect(convResult.style_vector['scandinavian']).toBeGreaterThan(
      swipeResult.style_vector['minimalist'],
    );
  });

  it('updates category confidence', () => {
    const profile = createDefaultTasteProfile();
    const signals = [
      {
        source: 'swipe' as const,
        signalType: 'style' as const,
        category: 'rendering' as SwipeCategory,
        dimension: 'minimalist',
        value: 0.5,
        weight: 1.0,
      },
    ];

    const result = recomputeTasteProfile(profile, signals);
    expect(result.category_confidence['rendering']).toBeDefined();
    expect(result.category_confidence['rendering']!).toBeGreaterThan(0);
  });

  it('does not mutate the original profile', () => {
    const profile = createDefaultTasteProfile();
    const originalConfidence = profile.confidence;

    recomputeTasteProfile(profile, [
      {
        source: 'swipe' as const,
        signalType: 'style' as const,
        category: null,
        dimension: 'minimalist',
        value: 0.5,
        weight: 1.0,
      },
    ]);

    expect(profile.confidence).toBe(originalConfidence);
    expect(profile.style_vector['minimalist']).toBeUndefined();
  });
});

// ─── Consistency Factor Tests ───────────────────────────────────────────────

describe('computeConsistencyFactor', () => {
  it('returns 0.5 for empty profile', () => {
    const profile = createDefaultTasteProfile();
    expect(computeConsistencyFactor(profile)).toBe(0.5);
  });

  it('increases with stronger signals', () => {
    const profile = createDefaultTasteProfile();
    profile.style_vector = { minimalist: 0.8, contemporary: 0.7 };

    const factor = computeConsistencyFactor(profile);
    expect(factor).toBeGreaterThan(0.5);
  });
});

// ─── Category Unlock Tests ──────────────────────────────────────────────────

describe('computeUnlockedCategories', () => {
  it('unlocks rendering and color_palette at 0 swipes', () => {
    const unlocked = computeUnlockedCategories(0, CATEGORY_UNLOCK_THRESHOLDS);
    expect(unlocked).toContain('rendering');
    expect(unlocked).toContain('color_palette');
    expect(unlocked.length).toBe(2);
  });

  it('unlocks floor_layout and material at 20 swipes', () => {
    const unlocked = computeUnlockedCategories(20, CATEGORY_UNLOCK_THRESHOLDS);
    expect(unlocked).toContain('floor_layout');
    expect(unlocked).toContain('material');
    expect(unlocked.length).toBe(4);
  });

  it('unlocks axonometric and furniture at 50 swipes', () => {
    const unlocked = computeUnlockedCategories(50, CATEGORY_UNLOCK_THRESHOLDS);
    expect(unlocked).toContain('axonometric');
    expect(unlocked).toContain('furniture');
    expect(unlocked.length).toBe(6);
  });

  it('unlocks all categories at 100 swipes', () => {
    const unlocked = computeUnlockedCategories(100, CATEGORY_UNLOCK_THRESHOLDS);
    expect(unlocked).toContain('movement_flow');
    expect(unlocked).toContain('3d_model');
    expect(unlocked.length).toBe(8);
  });
});

describe('findNewlyUnlockedCategories', () => {
  it('returns empty when no new categories unlocked', () => {
    const result = findNewlyUnlockedCategories(
      5,
      ['rendering', 'color_palette'],
      CATEGORY_UNLOCK_THRESHOLDS,
    );
    expect(result.length).toBe(0);
  });

  it('returns newly unlocked categories at threshold', () => {
    const result = findNewlyUnlockedCategories(
      20,
      ['rendering', 'color_palette'],
      CATEGORY_UNLOCK_THRESHOLDS,
    );
    expect(result).toContain('floor_layout');
    expect(result).toContain('material');
    expect(result.length).toBe(2);
  });
});

// ─── PreferenceEngineSkill Tests ────────────────────────────────────────────

describe('PreferenceEngineSkill', () => {
  let skill: PreferenceEngineSkill;
  let adapter: ReturnType<typeof createMockAdapter>;
  let emitter: ReturnType<typeof createMockEventEmitter>;
  let context: SkillContext;

  beforeEach(() => {
    emitter = createMockEventEmitter();
    skill = new PreferenceEngineSkill(emitter);
    adapter = createMockAdapter();
    skill.setAdapter(adapter);
    context = createMockContext();
  });

  describe('manifest', () => {
    it('has correct slug', () => {
      expect(skill.manifest.slug).toBe('preference-engine');
    });

    it('registers all three tools', () => {
      const toolNames = skill.manifest.agentTools.map((t) => t.name);
      expect(toolNames).toContain('update_taste_profile');
      expect(toolNames).toContain('get_taste_profile');
      expect(toolNames).toContain('record_preference_signal');
    });

    it('has hooks for swipe, reference, and conversation', () => {
      expect(skill.manifest.hooks?.onSwipeRecorded).toBeDefined();
      expect(skill.manifest.hooks?.onReferenceAnalyzed).toBeDefined();
      expect(skill.manifest.hooks?.onConversationSignal).toBeDefined();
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

  describe('executeTool - get_taste_profile', () => {
    it('returns taste profile for user', async () => {
      const profile = createDefaultTasteProfile();
      profile.confidence = 0.5;
      adapter.getTasteProfile = vi.fn().mockResolvedValue(profile);

      const result = await skill.executeTool('get_taste_profile', { userId: 'user-1' }, context);
      expect(result.success).toBe(true);
      expect(result.data).toEqual(profile);
    });

    it('returns error when no profile found', async () => {
      adapter.getTasteProfile = vi.fn().mockResolvedValue(null);

      const result = await skill.executeTool('get_taste_profile', { userId: 'user-1' }, context);
      expect(result.success).toBe(false);
      expect(result.error).toContain('No taste profile found');
    });
  });

  describe('executeTool - record_preference_signal', () => {
    it('writes signal to database', async () => {
      const result = await skill.executeTool(
        'record_preference_signal',
        {
          userId: 'user-1',
          source: 'conversation',
          signalType: 'style',
          dimension: 'minimalist',
          value: 0.8,
        },
        context,
      );

      expect(result.success).toBe(true);
      expect(adapter.writeSignals).toHaveBeenCalledWith('user-1', 'proj-1', [
        expect.objectContaining({
          source: 'conversation',
          signalType: 'style',
          dimension: 'minimalist',
          value: 0.8,
        }),
      ]);
    });
  });

  describe('executeTool - update_taste_profile', () => {
    it('recomputes and updates profile', async () => {
      const profile = createDefaultTasteProfile();
      adapter.getTasteProfile = vi.fn().mockResolvedValue(profile);
      adapter.getSignals = vi.fn().mockResolvedValue([
        {
          source: 'swipe',
          signalType: 'style',
          category: 'rendering',
          dimension: 'minimalist',
          value: 0.5,
          weight: 1.0,
        },
      ]);

      const result = await skill.executeTool(
        'update_taste_profile',
        { userId: 'user-1' },
        context,
      );

      expect(result.success).toBe(true);
      expect(adapter.updateTasteProfile).toHaveBeenCalled();
      expect(emitter.emitTasteProfileUpdated).toHaveBeenCalled();
    });
  });

  describe('executeTool - unknown tool', () => {
    it('returns error for unknown tool', async () => {
      const result = await skill.executeTool('unknown_tool', {}, context);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Unknown tool');
    });
  });

  describe('hook - onSwipeRecorded', () => {
    it('writes signals from swipe', async () => {
      const payload: SwipeRecordedPayload = {
        userId: 'user-1',
        imageId: 'img-1',
        category: 'rendering',
        direction: 'right',
        swipeDurationMs: 800,
        styleTags: ['minimalist'],
      };

      await skill.manifest.hooks!.onSwipeRecorded!(payload);

      expect(adapter.writeSignals).toHaveBeenCalled();
      const writtenSignals = (adapter.writeSignals as ReturnType<typeof vi.fn>).mock.calls[0][2];
      expect(writtenSignals.length).toBeGreaterThan(0);
      expect(writtenSignals.every((s: { source: string }) => s.source === 'swipe')).toBe(true);
    });

    it('checks for category unlocks', async () => {
      adapter.getSwipeCount = vi.fn().mockResolvedValue(20);
      adapter.getUnlockedCategories = vi.fn().mockResolvedValue(['rendering', 'color_palette']);

      const payload: SwipeRecordedPayload = {
        userId: 'user-1',
        imageId: 'img-1',
        category: 'rendering',
        direction: 'right',
        swipeDurationMs: 800,
        styleTags: [],
      };

      await skill.manifest.hooks!.onSwipeRecorded!(payload);

      expect(adapter.updateUnlockedCategories).toHaveBeenCalled();
      expect(emitter.emitCategoryUnlocked).toHaveBeenCalledTimes(2); // floor_layout + material
    });

    it('does not emit unlock when no new categories', async () => {
      adapter.getSwipeCount = vi.fn().mockResolvedValue(5);
      adapter.getUnlockedCategories = vi.fn().mockResolvedValue(['rendering', 'color_palette']);

      const payload: SwipeRecordedPayload = {
        userId: 'user-1',
        imageId: 'img-1',
        category: 'rendering',
        direction: 'right',
        swipeDurationMs: 800,
        styleTags: [],
      };

      await skill.manifest.hooks!.onSwipeRecorded!(payload);

      expect(emitter.emitCategoryUnlocked).not.toHaveBeenCalled();
    });
  });

  describe('hook - onReferenceAnalyzed', () => {
    it('writes signals from reference analysis', async () => {
      const payload: ReferenceAnalyzedPayload = {
        userId: 'user-1',
        projectId: 'proj-1',
        referenceImageId: 'ref-1',
        analysis: {
          style_keywords: ['minimalist'],
          materials: ['wood'],
        },
      };

      await skill.manifest.hooks!.onReferenceAnalyzed!(payload);

      expect(adapter.writeSignals).toHaveBeenCalled();
      const writtenSignals = (adapter.writeSignals as ReturnType<typeof vi.fn>).mock.calls[0][2];
      expect(writtenSignals.every((s: { source: string }) => s.source === 'reference')).toBe(true);
    });
  });

  describe('hook - onConversationSignal', () => {
    it('writes signals from conversation', async () => {
      const payload: ConversationSignalPayload = {
        userId: 'user-1',
        sessionId: 'sess-1',
        signals: [{ dimension: 'minimalist', value: 0.8, signalType: 'style' }],
      };

      await skill.manifest.hooks!.onConversationSignal!(payload);

      expect(adapter.writeSignals).toHaveBeenCalled();
      const writtenSignals = (adapter.writeSignals as ReturnType<typeof vi.fn>).mock.calls[0][2];
      expect(writtenSignals[0].source).toBe('conversation');
    });
  });
});

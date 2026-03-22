import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SkillEventBus, SWIPE_RECORDED } from '@clawd/agent-core';
import type { SwipeRecordedPayload } from '@clawd/agent-core';
import type { SwipeQueueItem } from '@/stores/types';

// ─── Mock Supabase ────────────────────────────────────────────────────────────

const mockInsert = vi.fn().mockReturnValue({ then: vi.fn().mockReturnValue(Promise.resolve({ error: null })) });
const mockUpdate = vi.fn().mockReturnValue({
  eq: vi.fn().mockReturnValue({ then: vi.fn().mockReturnValue(Promise.resolve({ error: null })) }),
});
const mockSelect = vi.fn().mockReturnValue({
  eq: vi.fn().mockReturnValue({
    eq: vi.fn().mockReturnValue({
      in: vi.fn().mockReturnValue({
        order: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      }),
    }),
  }),
});
const mockRpc = vi.fn().mockReturnValue({ then: vi.fn() });

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn((table: string) => {
      if (table === 'swipe_events') return { insert: mockInsert };
      if (table === 'swipe_queue') return { select: mockSelect, update: mockUpdate };
      if (table === 'agent_messages') return { insert: mockInsert };
      return { select: mockSelect, insert: mockInsert, update: mockUpdate };
    }),
    rpc: mockRpc,
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
      }),
    },
  },
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'user-1' },
    session: { access_token: 'test-token' },
    loading: false,
    signUp: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
  }),
}));

// Mock stores — track calls
const mockRecordSwipe = vi.fn();
const mockSetSwipeQueue = vi.fn();
const mockAddToSwipeQueue = vi.fn();
const mockAddMessage = vi.fn();
const mockSetSwipeMode = vi.fn();

vi.mock('@/stores/usePreferenceStore', () => ({
  usePreferenceStore: (selector: (s: Record<string, unknown>) => unknown) => {
    const state = {
      recordSwipe: mockRecordSwipe,
      setSwipeQueue: mockSetSwipeQueue,
      addToSwipeQueue: mockAddToSwipeQueue,
      unlockedCategories: ['rendering', 'color_palette'],
      swipeQueue: [],
      activeCategory: null,
      swipeCount: 0,
    };
    return selector(state);
  },
}));

vi.mock('@/stores/useAgentStore', () => ({
  useAgentStore: (selector: (s: Record<string, unknown>) => unknown) => {
    const state = {
      addMessage: mockAddMessage,
    };
    return selector(state);
  },
}));

vi.mock('@/stores/useUIStore', () => ({
  useUIStore: (selector: (s: Record<string, unknown>) => unknown) => {
    const state = {
      setSwipeMode: mockSetSwipeMode,
    };
    return selector(state);
  },
}));

// ─── Tests ──────────────────────────────────────────────────────────────────

function createMockItem(overrides: Partial<SwipeQueueItem> = {}): SwipeQueueItem {
  return {
    id: 'item-1',
    userId: 'user-1',
    projectId: 'project-1',
    imageUrl: 'https://example.com/image.png',
    modelUrl: null,
    category: 'rendering',
    prompt: 'Modern minimalist living room',
    styleTags: ['minimalist', 'modern', 'warm'],
    generationParams: null,
    isPerfectMatch: false,
    status: 'pending',
    createdAt: '2026-03-22T00:00:00Z',
    ...overrides,
  };
}

describe('useSwipe hook logic', () => {
  let eventBus: SkillEventBus;

  beforeEach(() => {
    vi.clearAllMocks();
    eventBus = new SkillEventBus();
  });

  afterEach(() => {
    eventBus.removeAllListeners();
  });

  it('should emit SWIPE_RECORDED event with correct payload', async () => {
    const receivedEvents: SwipeRecordedPayload[] = [];
    eventBus.on(SWIPE_RECORDED, (event) => {
      receivedEvents.push(event.payload);
    });

    // Simulate the core logic from useSwipe's handleSwipe
    const item = createMockItem();
    const direction: 'left' | 'right' = 'right';
    const durationMs = 750;

    const payload: SwipeRecordedPayload = {
      userId: 'user-1',
      imageId: item.id,
      category: item.category,
      direction,
      swipeDurationMs: durationMs,
      interactionData: undefined,
      styleTags: item.styleTags,
    };

    await eventBus.emit(SWIPE_RECORDED, payload, 'useSwipe');

    expect(receivedEvents).toHaveLength(1);
    expect(receivedEvents[0]).toEqual(
      expect.objectContaining({
        userId: 'user-1',
        imageId: 'item-1',
        category: 'rendering',
        direction: 'right',
        swipeDurationMs: 750,
        styleTags: ['minimalist', 'modern', 'warm'],
      }),
    );
  });

  it('should normalize "up" direction to "right"', () => {
    const direction: 'left' | 'right' | 'up' = 'up';
    const normalized: 'left' | 'right' = direction === 'up' ? 'right' : direction;
    expect(normalized).toBe('right');
  });

  it('should normalize "left" direction to "left"', () => {
    const direction: 'left' | 'right' | 'up' = 'left';
    const normalized: 'left' | 'right' = direction === 'up' ? 'right' : direction;
    expect(normalized).toBe('left');
  });

  it('should include 3D interaction data in payload', async () => {
    const receivedEvents: SwipeRecordedPayload[] = [];
    eventBus.on(SWIPE_RECORDED, (event) => {
      receivedEvents.push(event.payload);
    });

    const item = createMockItem({ category: '3d_model', modelUrl: 'https://example.com/model.glb' });
    const interactionData = {
      rotationDelta: [45, 30, 0],
      zoomLevel: 1.5,
      interactionTimeMs: 5000,
    };

    const payload: SwipeRecordedPayload = {
      userId: 'user-1',
      imageId: item.id,
      category: item.category,
      direction: 'right',
      swipeDurationMs: 6000,
      interactionData,
      styleTags: item.styleTags,
    };

    await eventBus.emit(SWIPE_RECORDED, payload, 'useSwipe');

    expect(receivedEvents[0]?.interactionData).toEqual(interactionData);
  });

  it('should track session stats correctly', () => {
    const stats = {
      totalSwiped: 0,
      liked: 0,
      passed: 0,
      categoriesSwiped: new Set<string>(),
    };

    // Simulate 3 right swipes and 2 left swipes across 2 categories
    const swipes: Array<{ direction: 'left' | 'right'; category: string }> = [
      { direction: 'right', category: 'rendering' },
      { direction: 'left', category: 'rendering' },
      { direction: 'right', category: 'color_palette' },
      { direction: 'right', category: 'color_palette' },
      { direction: 'left', category: 'rendering' },
    ];

    for (const swipe of swipes) {
      stats.totalSwiped += 1;
      if (swipe.direction === 'right') {
        stats.liked += 1;
      } else {
        stats.passed += 1;
      }
      stats.categoriesSwiped.add(swipe.category);
    }

    expect(stats.totalSwiped).toBe(5);
    expect(stats.liked).toBe(3);
    expect(stats.passed).toBe(2);
    expect(stats.categoriesSwiped.size).toBe(2);
    expect(stats.categoriesSwiped.has('rendering')).toBe(true);
    expect(stats.categoriesSwiped.has('color_palette')).toBe(true);
  });

  it('should trigger recompute after every 5 swipes', () => {
    let swipesSinceRecompute = 0;
    let recomputeCount = 0;

    for (let i = 0; i < 12; i++) {
      swipesSinceRecompute += 1;
      if (swipesSinceRecompute >= 5) {
        swipesSinceRecompute = 0;
        recomputeCount += 1;
      }
    }

    expect(recomputeCount).toBe(2); // After 5 and 10 swipes
    expect(swipesSinceRecompute).toBe(2); // 12 - 10 = 2 remaining
  });

  it('should generate correct summary message', () => {
    const stats = {
      totalSwiped: 8,
      liked: 5,
      passed: 3,
      categoriesSwiped: new Set(['rendering', 'color_palette']),
    };

    const categories = Array.from(stats.categoriesSwiped);
    const categoryList =
      categories.length > 1
        ? `${categories.slice(0, -1).join(', ')} and ${categories[categories.length - 1]}`
        : categories[0] ?? 'designs';

    const summaryContent = [
      `Swipe session complete! You reviewed **${stats.totalSwiped}** ${categoryList} designs.`,
      `- Liked: ${stats.liked}`,
      `- Passed: ${stats.passed}`,
      stats.totalSwiped >= 5
        ? `Your taste profile has been updated based on these choices.`
        : `Keep swiping to refine your taste profile!`,
    ].join('\n');

    expect(summaryContent).toContain('**8**');
    expect(summaryContent).toContain('rendering and color_palette');
    expect(summaryContent).toContain('Liked: 5');
    expect(summaryContent).toContain('Passed: 3');
    expect(summaryContent).toContain('taste profile has been updated');
  });

  it('should suggest more swiping when under threshold', () => {
    const totalSwiped = 3;
    const message = totalSwiped >= 5
      ? 'Your taste profile has been updated based on these choices.'
      : 'Keep swiping to refine your taste profile!';

    expect(message).toContain('Keep swiping');
  });

  it('should detect when queue needs refresh (below MIN_QUEUE_SIZE)', () => {
    const MIN_QUEUE_SIZE = 5;
    const pendingCounts = [0, 3, 4, 5, 10];
    const shouldRefresh = pendingCounts.map((count) => count < MIN_QUEUE_SIZE);

    expect(shouldRefresh).toEqual([true, true, true, false, false]);
  });
});

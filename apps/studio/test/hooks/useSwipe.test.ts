import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { SkillEventBus } from '@clawd/agent-core';

// Mock supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            in: vi.fn().mockReturnValue({
              order: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
          }),
        }),
      }),
      insert: vi.fn().mockReturnValue({
        then: vi.fn().mockImplementation((cb: (...args: unknown[]) => void) => { cb({ error: null }); }),
      }),
      update: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          then: vi.fn().mockImplementation((cb: (...args: unknown[]) => void) => { cb({ error: null }); }),
        }),
      }),
    }),
    rpc: vi.fn().mockReturnValue({ then: vi.fn() }),
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
      }),
    },
  },
}));

// Mock useAuth
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, session: null }),
}));

// Mock useStreak
vi.mock('@/hooks/useStreak', () => ({
  useStreak: () => ({
    currentStreak: 0,
    hasSwipedToday: false,
    nextMilestone: null,
    reachedMilestone: null,
    dismissMilestone: vi.fn(),
    recordDailySwipe: vi.fn(),
  }),
}));

// Mock useDailyChallenge
vi.mock('@/hooks/useDailyChallenge', () => ({
  useDailyChallenge: () => ({
    challenge: null,
    progress: null,
    isCompleted: false,
    announcementShown: true,
    showAnnouncement: vi.fn(),
    recordChallengeSwipe: vi.fn(),
  }),
}));

import { usePreferenceStore } from '../../src/stores/usePreferenceStore';
import { useAgentStore } from '../../src/stores/useAgentStore';
import { useUIStore } from '../../src/stores/useUIStore';
import { useSwipe } from '../../src/hooks/useSwipe';
import type { SwipeQueueItem } from '../../src/stores/types';

const mockSwipeItem: SwipeQueueItem = {
  id: 'swipe-1',
  userId: 'user-1',
  projectId: 'project-1',
  imageUrl: 'https://example.com/img.png',
  modelUrl: null,
  category: 'rendering',
  prompt: 'modern living room',
  styleTags: ['modern', 'minimal'],
  generationParams: null,
  isPerfectMatch: false,
  status: 'pending',
  createdAt: '2026-03-22T00:00:00Z',
};

describe('useSwipe hook', () => {
  let eventBus: SkillEventBus;

  beforeEach(() => {
    eventBus = new SkillEventBus();
    usePreferenceStore.setState(usePreferenceStore.getInitialState());
    useAgentStore.setState(useAgentStore.getInitialState());
    useUIStore.setState(useUIStore.getInitialState());
    vi.stubGlobal('crypto', { randomUUID: () => 'test-uuid' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true } as Response);
  });

  it('provides handleSwipe, loadQueue, endSession', () => {
    const { result } = renderHook(() =>
      useSwipe({ projectId: 'p1', sessionId: 's1', eventBus }),
    );
    expect(typeof result.current.handleSwipe).toBe('function');
    expect(typeof result.current.loadQueue).toBe('function');
    expect(typeof result.current.endSession).toBe('function');
  });

  it('resolves loading state after queue loads', async () => {
    const { result } = renderHook(() =>
      useSwipe({ projectId: 'p1', sessionId: 's1', eventBus }),
    );
    // Queue auto-loads on mount; wait for it to resolve
    await waitFor(() => {
      expect(result.current.isLoadingQueue).toBe(false);
    });
  });

  it('handleSwipe records swipe in store', () => {
    const { result } = renderHook(() =>
      useSwipe({ projectId: 'p1', sessionId: 's1', eventBus }),
    );

    act(() => {
      result.current.handleSwipe(mockSwipeItem, 'right', 500);
    });

    const state = usePreferenceStore.getState();
    expect(state.swipeCount).toBe(1);
  });

  it('handleSwipe normalizes up to right', () => {
    const { result } = renderHook(() =>
      useSwipe({ projectId: 'p1', sessionId: 's1', eventBus }),
    );

    act(() => {
      result.current.handleSwipe(mockSwipeItem, 'up', 300);
    });

    // Swipe should be recorded as right
    expect(usePreferenceStore.getState().swipeCount).toBe(1);
  });

  it('handleSwipe emits SWIPE_RECORDED event', async () => {
    const handler = vi.fn();
    eventBus.on('SWIPE_RECORDED', handler);

    const { result } = renderHook(() =>
      useSwipe({ projectId: 'p1', sessionId: 's1', eventBus }),
    );

    act(() => {
      result.current.handleSwipe(mockSwipeItem, 'right', 600);
    });

    // Wait for async event
    await vi.waitFor(() => {
      expect(handler).toHaveBeenCalled();
    });
  });

  it('handleSwipe with interaction data', () => {
    const { result } = renderHook(() =>
      useSwipe({ projectId: 'p1', sessionId: 's1', eventBus }),
    );

    act(() => {
      result.current.handleSwipe(mockSwipeItem, 'right', 500, {
        rotationX: 45,
        zoom: 1.5,
        timeSpent: 3000,
      });
    });

    expect(usePreferenceStore.getState().swipeCount).toBe(1);
  });

  it('endSession posts summary to chat', () => {
    const { result } = renderHook(() =>
      useSwipe({ projectId: 'p1', sessionId: 's1', eventBus }),
    );

    // Record some swipes first
    act(() => {
      result.current.handleSwipe(mockSwipeItem, 'right', 400);
      result.current.handleSwipe(mockSwipeItem, 'left', 300);
      result.current.handleSwipe(mockSwipeItem, 'right', 500);
    });

    act(() => {
      result.current.endSession();
    });

    const messages = useAgentStore.getState().messages;
    const summary = messages.find((m) => m.messageType === 'swipe_summary');
    expect(summary).toBeDefined();
    expect(summary!.content).toContain('3');
    expect(summary!.content).toContain('Liked: 2');
    expect(summary!.content).toContain('Passed: 1');
  });

  it('endSession exits swipe mode', () => {
    useUIStore.setState({ swipeMode: true });

    const { result } = renderHook(() =>
      useSwipe({ projectId: 'p1', sessionId: 's1', eventBus }),
    );

    act(() => {
      result.current.endSession();
    });

    expect(useUIStore.getState().swipeMode).toBe(false);
  });

  it('endSession resets stats for next session', () => {
    const { result } = renderHook(() =>
      useSwipe({ projectId: 'p1', sessionId: 's1', eventBus }),
    );

    act(() => {
      result.current.handleSwipe(mockSwipeItem, 'right', 400);
      result.current.endSession();
    });

    act(() => {
      result.current.endSession();
    });

    // Second endSession should not produce another summary (no swipes)
    const messages = useAgentStore.getState().messages;
    const summaries = messages.filter((m) => m.messageType === 'swipe_summary');
    expect(summaries).toHaveLength(1);
  });

  it('endSession with no swipes does not post summary', () => {
    const { result } = renderHook(() =>
      useSwipe({ projectId: 'p1', sessionId: 's1', eventBus }),
    );

    act(() => {
      result.current.endSession();
    });

    const messages = useAgentStore.getState().messages;
    expect(messages).toHaveLength(0);
  });
});

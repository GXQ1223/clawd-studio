import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { SkillEventBus, CATEGORY_UNLOCKED } from '@clawd/agent-core';

// Mock supabase - no top-level variables in factory
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      insert: vi.fn().mockReturnValue({
        then: vi.fn().mockImplementation((cb: (...args: unknown[]) => void) => { cb({ error: null }); }),
      }),
      update: vi.fn().mockReturnValue({ eq: vi.fn() }),
    }),
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } }),
    },
  },
}));

// Mock useAuth
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, session: null }),
}));

import { useAgentStore } from '../../src/stores/useAgentStore';
import { usePreferenceStore } from '../../src/stores/usePreferenceStore';
import { useCategoryUnlock } from '../../src/hooks/useCategoryUnlock';

describe('useCategoryUnlock', () => {
  let eventBus: SkillEventBus;

  beforeEach(() => {
    eventBus = new SkillEventBus();
    useAgentStore.setState(useAgentStore.getInitialState());
    usePreferenceStore.setState(usePreferenceStore.getInitialState());
    vi.stubGlobal('crypto', {
      randomUUID: () => 'test-uuid',
    });
  });

  it('starts with no celebrating category', () => {
    const { result } = renderHook(() =>
      useCategoryUnlock({ eventBus, sessionId: 'session-1' }),
    );
    expect(result.current.celebratingCategory).toBeNull();
  });

  it('dismissCelebration clears celebrating category', () => {
    const { result } = renderHook(() =>
      useCategoryUnlock({ eventBus, sessionId: 'session-1' }),
    );
    act(() => {
      result.current.dismissCelebration();
    });
    expect(result.current.celebratingCategory).toBeNull();
  });

  it('responds to CATEGORY_UNLOCKED events', async () => {
    const { result } = renderHook(() =>
      useCategoryUnlock({ eventBus, sessionId: 'session-1' }),
    );

    await act(async () => {
      await eventBus.emit(CATEGORY_UNLOCKED, {
        userId: 'user-1',
        category: 'floor_layout',
        totalSwipes: 20,
      }, 'preference-engine');
    });

    expect(result.current.celebratingCategory).toBe('floor_layout');
  });

  it('adds announcement message to agent store', async () => {
    renderHook(() =>
      useCategoryUnlock({ eventBus, sessionId: 'session-1' }),
    );

    await act(async () => {
      await eventBus.emit(CATEGORY_UNLOCKED, {
        userId: 'user-1',
        category: 'material',
        totalSwipes: 50,
      }, 'preference-engine');
    });

    const messages = useAgentStore.getState().messages;
    const unlockMsg = messages.find((m) => m.content.includes('Materials'));
    expect(unlockMsg).toBeDefined();
    expect(unlockMsg!.content).toContain("You've unlocked");
  });

  it('deduplicates announcements for same category', async () => {
    renderHook(() =>
      useCategoryUnlock({ eventBus, sessionId: 'session-1' }),
    );

    await act(async () => {
      await eventBus.emit(CATEGORY_UNLOCKED, {
        userId: 'user-1',
        category: 'material',
        totalSwipes: 50,
      }, 'preference-engine');
      await eventBus.emit(CATEGORY_UNLOCKED, {
        userId: 'user-1',
        category: 'material',
        totalSwipes: 50,
      }, 'preference-engine');
    });

    const messages = useAgentStore.getState().messages;
    const unlockMsgs = messages.filter((m) => m.content.includes('Materials'));
    expect(unlockMsgs).toHaveLength(1);
  });

  it('handles null eventBus gracefully', () => {
    const { result } = renderHook(() =>
      useCategoryUnlock({ eventBus: null, sessionId: 'session-1' }),
    );
    expect(result.current.celebratingCategory).toBeNull();
  });

  it('detects client-side unlocks from preference store', () => {
    renderHook(() =>
      useCategoryUnlock({ eventBus, sessionId: 'session-1' }),
    );

    act(() => {
      usePreferenceStore.getState().unlockCategory('axonometric');
    });

    const messages = useAgentStore.getState().messages;
    const unlockMsg = messages.find((m) => m.content.includes('Axonometric'));
    expect(unlockMsg).toBeDefined();
  });
});

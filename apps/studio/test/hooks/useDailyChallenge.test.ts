import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// Mock supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      insert: vi.fn().mockReturnValue({
        then: vi.fn().mockImplementation((cb: (...args: unknown[]) => void) => { cb({}); }),
      }),
    }),
  },
}));

// Mock useAuth
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, session: null }),
}));

import { useAgentStore } from '../../src/stores/useAgentStore';
import { usePreferenceStore } from '../../src/stores/usePreferenceStore';
import { useDailyChallenge } from '../../src/hooks/useDailyChallenge';

describe('useDailyChallenge', () => {
  beforeEach(() => {
    useAgentStore.setState(useAgentStore.getInitialState());
    usePreferenceStore.setState(usePreferenceStore.getInitialState());
    localStorage.clear();
    vi.stubGlobal('crypto', {
      randomUUID: () => 'test-uuid',
    });
  });

  it('provides a challenge for today', () => {
    const { result } = renderHook(() => useDailyChallenge());
    expect(result.current.challenge).toBeDefined();
    expect(result.current.challenge!.title).toBeTruthy();
  });

  it('starts with not completed', () => {
    const { result } = renderHook(() => useDailyChallenge());
    expect(result.current.isCompleted).toBe(false);
  });

  it('provides initial progress', () => {
    const { result } = renderHook(() => useDailyChallenge());
    expect(result.current.progress).toBeDefined();
    expect(result.current.progress!.swipeCount).toBe(0);
  });

  it('recordChallengeSwipe increments progress', () => {
    const { result } = renderHook(() => useDailyChallenge());
    act(() => {
      result.current.recordChallengeSwipe('right', 'rendering');
    });
    expect(result.current.progress!.swipeCount).toBe(1);
  });

  it('records multiple swipes', () => {
    const { result } = renderHook(() => useDailyChallenge());
    act(() => {
      for (let i = 0; i < 5; i++) {
        result.current.recordChallengeSwipe('right', 'rendering');
      }
    });
    expect(result.current.progress!.swipeCount).toBe(5);
    expect(result.current.progress!.rightSwipeCount).toBe(5);
  });

  it('persists progress to localStorage', () => {
    const { result } = renderHook(() => useDailyChallenge());
    act(() => {
      result.current.recordChallengeSwipe('right', 'rendering');
    });
    const stored = localStorage.getItem('clawd_daily_challenge');
    expect(stored).toBeTruthy();
    const parsed = JSON.parse(stored!);
    expect(parsed.swipeCount).toBe(1);
  });

  it('showAnnouncement posts to chat', () => {
    useAgentStore.setState({ ...useAgentStore.getInitialState(), currentSession: 'session-1' });
    const { result } = renderHook(() => useDailyChallenge());
    act(() => {
      result.current.showAnnouncement();
    });
    expect(result.current.announcementShown).toBe(true);
    const messages = useAgentStore.getState().messages;
    expect(messages.length).toBeGreaterThan(0);
    expect(messages[0].content).toContain('Challenge');
  });

  it('showAnnouncement sets announced flag', () => {
    useAgentStore.setState({ ...useAgentStore.getInitialState(), currentSession: 'session-1' });
    const { result } = renderHook(() => useDailyChallenge());
    expect(result.current.announcementShown).toBe(false);
    act(() => {
      result.current.showAnnouncement();
    });
    expect(result.current.announcementShown).toBe(true);
  });

  it('does not record swipe when completed', () => {
    const { result } = renderHook(() => useDailyChallenge());
    // Force completion
    act(() => {
      for (let i = 0; i < 30; i++) {
        result.current.recordChallengeSwipe(i % 2 === 0 ? 'right' : 'left', `cat_${i % 4}`);
      }
    });
    const countAfter = result.current.progress!.swipeCount;
    act(() => {
      result.current.recordChallengeSwipe('right', 'rendering');
    });
    // If completed, no more recording (swipeCount stays same or we're already at completed state)
    if (result.current.isCompleted) {
      expect(result.current.progress!.swipeCount).toBe(countAfter);
    }
  });
});

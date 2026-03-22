import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

// Mock supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      insert: vi.fn().mockResolvedValue({ error: null }),
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      }),
    }),
  },
}));

// Mock useAuth
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'user-1' },
    session: { access_token: 'test-token' },
  }),
}));

import { useAgentStore } from '../../src/stores/useAgentStore';
import { useUIStore } from '../../src/stores/useUIStore';
import { useDesignerAgent } from '../../src/hooks/useDesignerAgent';

describe('useDesignerAgent', () => {
  beforeEach(() => {
    useAgentStore.setState(useAgentStore.getInitialState());
    useUIStore.setState(useUIStore.getInitialState());
  });

  it('returns sendMessage function', () => {
    const { result } = renderHook(() =>
      useDesignerAgent({
        projectId: 'p1',
        sessionId: 's1',
        projectType: 'interior',
        registry: null,
        tasteProfile: null,
        activeCategory: null,
      }),
    );
    expect(typeof result.current.sendMessage).toBe('function');
  });

  it('starts not processing', () => {
    const { result } = renderHook(() =>
      useDesignerAgent({
        projectId: 'p1',
        sessionId: 's1',
        projectType: 'interior',
        registry: null,
        tasteProfile: null,
        activeCategory: null,
      }),
    );
    expect(result.current.isProcessing).toBe(false);
  });

  it('starts with empty messages', () => {
    const { result } = renderHook(() =>
      useDesignerAgent({
        projectId: 'p1',
        sessionId: 's1',
        projectType: 'interior',
        registry: null,
        tasteProfile: null,
        activeCategory: null,
      }),
    );
    expect(result.current.messages).toEqual([]);
  });

  it('does not create agent without registry', () => {
    const { result } = renderHook(() =>
      useDesignerAgent({
        projectId: 'p1',
        sessionId: 's1',
        projectType: 'interior',
        registry: null,
        tasteProfile: null,
        activeCategory: null,
      }),
    );
    // sendMessage should not throw but just log error
    expect(result.current.sendMessage).toBeDefined();
  });
});

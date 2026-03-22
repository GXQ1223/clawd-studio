import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

// Mock supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ data: [], error: null }),
      }),
      upsert: vi.fn().mockResolvedValue({ error: null }),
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
import { useSkillRegistry } from '../../src/hooks/useSkillRegistry';

describe('useSkillRegistry', () => {
  beforeEach(() => {
    useAgentStore.setState(useAgentStore.getInitialState());
  });

  it('starts with loading state', () => {
    const { result } = renderHook(() =>
      useSkillRegistry({
        projectId: 'p1',
        projectType: 'interior',
        sessionId: 's1',
        tasteProfile: null,
        activeCategory: null,
      }),
    );
    expect(result.current.isLoading).toBe(true);
  });

  it('provides toggleSkill function', () => {
    const { result } = renderHook(() =>
      useSkillRegistry({
        projectId: 'p1',
        projectType: 'interior',
        sessionId: 's1',
        tasteProfile: null,
        activeCategory: null,
      }),
    );
    expect(typeof result.current.toggleSkill).toBe('function');
  });

  it('provides reloadSkills function', () => {
    const { result } = renderHook(() =>
      useSkillRegistry({
        projectId: 'p1',
        projectType: 'interior',
        sessionId: 's1',
        tasteProfile: null,
        activeCategory: null,
      }),
    );
    expect(typeof result.current.reloadSkills).toBe('function');
  });

  it('initializes with null registry before loading', () => {
    const { result } = renderHook(() =>
      useSkillRegistry({
        projectId: 'p1',
        projectType: 'interior',
        sessionId: 's1',
        tasteProfile: null,
        activeCategory: null,
      }),
    );
    // Initially null since loading hasn't completed
    expect(result.current.enabledSlugs).toEqual([]);
  });

  it('has no error initially', () => {
    const { result } = renderHook(() =>
      useSkillRegistry({
        projectId: 'p1',
        projectType: 'interior',
        sessionId: 's1',
        tasteProfile: null,
        activeCategory: null,
      }),
    );
    expect(result.current.error).toBeNull();
  });
});

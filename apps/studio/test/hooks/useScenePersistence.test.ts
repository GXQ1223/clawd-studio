import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

// Mock supabase - no top-level variables
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              floor_plan_data: {
                version: 1,
                walls: [],
                openings: [],
                floors: [],
                ceilings: [],
                furniture: [],
                terrain: null,
                projectType: 'interior',
                ceilingHeight: 2.7,
                unit: 'metric',
                renderMode: 'solid',
              },
            },
            error: null,
          }),
        }),
      }),
      update: vi.fn().mockReturnValue({ eq: vi.fn() }),
    }),
  },
}));

import { useSceneStore } from '../../src/stores/useSceneStore';
import { useScenePersistence } from '../../src/hooks/useScenePersistence';

describe('useScenePersistence', () => {
  beforeEach(() => {
    useSceneStore.setState(useSceneStore.getInitialState());
  });

  it('returns saveNow function', () => {
    const { result } = renderHook(() => useScenePersistence('project-1'));
    expect(typeof result.current.saveNow).toBe('function');
  });

  it('handles null projectId', () => {
    const { result } = renderHook(() => useScenePersistence(null));
    expect(result.current.saveNow).toBeDefined();
  });

  it('provides isLoaded property', () => {
    const { result } = renderHook(() => useScenePersistence('project-1'));
    expect(typeof result.current.isLoaded).toBe('boolean');
  });
});

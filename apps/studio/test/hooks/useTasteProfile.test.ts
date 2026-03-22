import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

// Mock supabase - no top-level variables
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({
        data: {
          taste_profile: {
            version: 3,
            confidence: 0.5,
            style_vector: { minimalist: 0.8 },
            color_preferences: { warm_tones: 0.6 },
            material_preferences: {},
            spatial_preferences: {},
            layout_preferences: {},
            furniture_preferences: {},
            liked_clip_centroid: [],
            disliked_clip_centroid: [],
            category_confidence: {},
            conversation_keywords: ['warm'],
            reference_image_ids: [],
          },
          confidence: 0.5,
          swipe_count: 25,
          streak_count: 3,
          badges: ['minimalist_master'],
          unlocked_categories: ['rendering', 'color_palette', 'floor_layout'],
        },
        error: null,
      }),
    }),
    channel: vi.fn().mockReturnValue({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn(),
    }),
    removeChannel: vi.fn(),
  },
}));

// Mock useAuth
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, session: null }),
}));

import { usePreferenceStore } from '../../src/stores/usePreferenceStore';
import { useTasteProfile } from '../../src/hooks/useTasteProfile';

describe('useTasteProfile', () => {
  beforeEach(() => {
    usePreferenceStore.setState(usePreferenceStore.getInitialState());
  });

  it('returns default taste profile values', () => {
    const { result } = renderHook(() => useTasteProfile());
    expect(result.current.tasteProfile).toBeDefined();
    expect(result.current.confidence).toBeGreaterThanOrEqual(0);
  });

  it('returns swipe count from store', () => {
    usePreferenceStore.setState({ swipeCount: 42 });
    const { result } = renderHook(() => useTasteProfile());
    expect(result.current.swipeCount).toBe(42);
  });

  it('returns badges from store', () => {
    usePreferenceStore.setState({ badges: ['color_explorer'] });
    const { result } = renderHook(() => useTasteProfile());
    expect(result.current.badges).toEqual(['color_explorer']);
  });

  it('returns unlocked categories from store', () => {
    usePreferenceStore.setState({
      unlockedCategories: ['rendering', 'color_palette', 'material'],
    });
    const { result } = renderHook(() => useTasteProfile());
    expect(result.current.unlockedCategories).toHaveLength(3);
  });

  it('returns isLoading from store', () => {
    usePreferenceStore.setState({ isLoadingProfile: true });
    const { result } = renderHook(() => useTasteProfile());
    expect(result.current.isLoading).toBe(true);
  });

  it('provides reload function', () => {
    const { result } = renderHook(() => useTasteProfile());
    expect(typeof result.current.reload).toBe('function');
  });
});

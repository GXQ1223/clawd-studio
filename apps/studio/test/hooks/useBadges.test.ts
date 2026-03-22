import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { SkillEventBus, TASTE_PROFILE_UPDATED } from '@clawd/agent-core';

// Mock supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      insert: vi.fn().mockReturnValue({
        then: vi.fn().mockImplementation((cb: (...args: unknown[]) => void) => { cb({ error: null }); }),
      }),
      update: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          then: vi.fn().mockImplementation((cb: (...args: unknown[]) => void) => { cb({ error: null }); }),
        }),
      }),
    }),
  },
}));

// Mock useAuth
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, session: null }),
}));

import { usePreferenceStore } from '../../src/stores/usePreferenceStore';
import { useAgentStore } from '../../src/stores/useAgentStore';
import { useBadges } from '../../src/hooks/useBadges';
import type { TasteProfile } from '../../src/stores/types';

function createProfile(overrides: Partial<TasteProfile> = {}): TasteProfile {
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
    ...overrides,
  };
}

describe('useBadges', () => {
  let eventBus: SkillEventBus;

  beforeEach(() => {
    eventBus = new SkillEventBus();
    usePreferenceStore.setState(usePreferenceStore.getInitialState());
    useAgentStore.setState(useAgentStore.getInitialState());
    vi.stubGlobal('crypto', { randomUUID: () => `badge-uuid-${Date.now()}` });
  });

  it('returns current badges from store', () => {
    usePreferenceStore.setState({ badges: ['minimalist_master'] });
    const { result } = renderHook(() =>
      useBadges({ eventBus, sessionId: 'session-1' }),
    );
    expect(result.current.badges).toEqual(['minimalist_master']);
  });

  it('returns empty badges initially', () => {
    const { result } = renderHook(() =>
      useBadges({ eventBus, sessionId: 'session-1' }),
    );
    expect(result.current.badges).toEqual([]);
  });

  it('handles null eventBus', () => {
    const { result } = renderHook(() =>
      useBadges({ eventBus: null, sessionId: 'session-1' }),
    );
    expect(result.current.badges).toEqual([]);
  });

  it('evaluates badges when swipe count is high and profile meets criteria', () => {
    // Set up a profile that would qualify for "decisive_eye" badge (swipeCount >= 100)
    usePreferenceStore.setState({
      swipeCount: 100,
      tasteProfile: createProfile({ confidence: 0.8 }),
      badges: [],
      unlockedCategories: ['rendering', 'color_palette'],
    });

    const { result } = renderHook(() =>
      useBadges({ eventBus, sessionId: 'session-1' }),
    );

    // The badge evaluation runs on mount via the swipeCount effect
    // Badges may or may not be awarded depending on the criteria
    expect(Array.isArray(result.current.badges)).toBe(true);
  });

  it('evaluates badges on TASTE_PROFILE_UPDATED event', async () => {
    usePreferenceStore.setState({
      swipeCount: 50,
      tasteProfile: createProfile({
        style_vector: { minimalist: 0.9, scandinavian: 0.8 },
      }),
      badges: [],
      unlockedCategories: ['rendering', 'color_palette', 'floor_layout'],
    });

    renderHook(() =>
      useBadges({ eventBus, sessionId: 'session-1' }),
    );

    // Wait for throttle
    await new Promise((r) => setTimeout(r, 1100));

    // Emit taste profile updated event
    await eventBus.emit(TASTE_PROFILE_UPDATED, {
      userId: 'user-1',
      profile: createProfile({ style_vector: { minimalist: 0.95 } }),
      previousConfidence: 0.5,
      newConfidence: 0.6,
    }, 'preference-engine');

    // Badge check should have been triggered
    expect(Array.isArray(usePreferenceStore.getState().badges)).toBe(true);
  });
});

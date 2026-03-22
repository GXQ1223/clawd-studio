import { describe, it, expect } from 'vitest';
import {
  evaluateBadges,
  getBadgeDefinition,
  generateDesignInsight,
  BADGE_DEFINITIONS,
} from '../../src/lib/badges';
import type { TasteProfile, SwipeCategory } from '../../src/stores/types';

function makeProfile(overrides: Partial<TasteProfile> = {}): TasteProfile {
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

describe('Badge Definitions', () => {
  it('should have 9 badge definitions', () => {
    expect(BADGE_DEFINITIONS).toHaveLength(9);
  });

  it('should have unique keys', () => {
    const keys = BADGE_DEFINITIONS.map((b) => b.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('evaluateBadges', () => {
  it('returns empty array when no criteria met', () => {
    const profile = makeProfile();
    const result = evaluateBadges(profile, 0, ['rendering', 'color_palette'], []);
    expect(result).toEqual([]);
  });

  it('awards minimalist_master when minimalist >= 0.7', () => {
    const profile = makeProfile({ style_vector: { minimalist: 0.75 } });
    const result = evaluateBadges(profile, 0, ['rendering'], []);
    expect(result).toContain('minimalist_master');
  });

  it('does not award minimalist_master when minimalist < 0.7', () => {
    const profile = makeProfile({ style_vector: { minimalist: 0.5 } });
    const result = evaluateBadges(profile, 0, ['rendering'], []);
    expect(result).not.toContain('minimalist_master');
  });

  it('awards color_explorer when 3+ color dimensions are strong', () => {
    const profile = makeProfile({
      color_preferences: {
        warm_tones: 0.6,
        cool_tones: -0.7,
        earth_tones: 0.55,
      },
    });
    const result = evaluateBadges(profile, 0, ['rendering'], []);
    expect(result).toContain('color_explorer');
  });

  it('awards material_maven when 3+ material dimensions are strong', () => {
    const profile = makeProfile({
      material_preferences: {
        natural_wood: 0.8,
        marble: -0.6,
        brass: 0.55,
      },
    });
    const result = evaluateBadges(profile, 0, ['rendering'], []);
    expect(result).toContain('material_maven');
  });

  it('awards globe_trotter for diverse style appreciation', () => {
    const profile = makeProfile({
      style_vector: {
        japanese: 0.5,
        scandinavian: 0.6,
        mid_century_modern: 0.45,
      },
    });
    const result = evaluateBadges(profile, 0, ['rendering'], []);
    expect(result).toContain('globe_trotter');
  });

  it('awards decisive_eye when confidence >= 0.75', () => {
    const profile = makeProfile({ confidence: 0.8 });
    const result = evaluateBadges(profile, 0, ['rendering'], []);
    expect(result).toContain('decisive_eye');
  });

  it('awards curator when swipeCount >= 100', () => {
    const profile = makeProfile();
    const result = evaluateBadges(profile, 100, ['rendering'], []);
    expect(result).toContain('curator');
  });

  it('awards tastemaker when 8+ dimensions are strong', () => {
    const profile = makeProfile({
      style_vector: {
        minimalist: 0.7,
        scandinavian: 0.65,
        contemporary: 0.8,
        biophilic: 0.6,
      },
      color_preferences: {
        warm_tones: 0.65,
        earth_tones: 0.7,
      },
      material_preferences: {
        natural_wood: 0.8,
        fabric_linen: 0.65,
      },
    });
    const result = evaluateBadges(profile, 0, ['rendering'], []);
    expect(result).toContain('tastemaker');
  });

  it('awards space_planner when spatial + layout are strong', () => {
    const profile = makeProfile({
      spatial_preferences: {
        open_plan: 0.6,
        natural_light: 0.7,
      },
      layout_preferences: {
        open_flow: 0.55,
        island_kitchen: 0.6,
      },
    });
    const result = evaluateBadges(profile, 0, ['rendering'], []);
    expect(result).toContain('space_planner');
  });

  it('awards 3d_visionary when 3d_model unlocked and has confidence', () => {
    const profile = makeProfile({
      category_confidence: { '3d_model': 0.4 },
    });
    const cats: SwipeCategory[] = ['rendering', 'color_palette', '3d_model'];
    const result = evaluateBadges(profile, 100, cats, []);
    expect(result).toContain('3d_visionary');
  });

  it('does not re-award existing badges', () => {
    const profile = makeProfile({ confidence: 0.9 });
    const result = evaluateBadges(profile, 150, ['rendering'], ['decisive_eye', 'curator']);
    expect(result).not.toContain('decisive_eye');
    expect(result).not.toContain('curator');
  });

  it('awards multiple badges at once', () => {
    const profile = makeProfile({
      confidence: 0.8,
      style_vector: { minimalist: 0.75 },
    });
    const result = evaluateBadges(profile, 100, ['rendering'], []);
    expect(result).toContain('minimalist_master');
    expect(result).toContain('decisive_eye');
    expect(result).toContain('curator');
  });
});

describe('getBadgeDefinition', () => {
  it('returns definition for known key', () => {
    const def = getBadgeDefinition('minimalist_master');
    expect(def).toBeDefined();
    expect(def!.name).toBe('Minimalist Master');
  });

  it('returns undefined for unknown key', () => {
    expect(getBadgeDefinition('nonexistent')).toBeUndefined();
  });
});

describe('generateDesignInsight', () => {
  it('returns null for empty profile', () => {
    const profile = makeProfile();
    // All templates need values >= 0.3 or confidence >= 0.5
    const insight = generateDesignInsight(profile);
    expect(insight).toBeNull();
  });

  it('returns an insight for a profile with strong style', () => {
    const profile = makeProfile({
      style_vector: { minimalist: 0.8 },
      confidence: 0.6,
    });
    const insight = generateDesignInsight(profile);
    expect(insight).not.toBeNull();
    expect(insight!.title).toBeTruthy();
    expect(insight!.message).toBeTruthy();
  });

  it('returns insight about color preferences', () => {
    const profile = makeProfile({
      color_preferences: { warm_tones: 0.9 },
    });
    const insight = generateDesignInsight(profile);
    expect(insight).not.toBeNull();
  });

  it('returns insight about materials', () => {
    const profile = makeProfile({
      material_preferences: { natural_wood: 0.7 },
    });
    const insight = generateDesignInsight(profile);
    expect(insight).not.toBeNull();
  });
});

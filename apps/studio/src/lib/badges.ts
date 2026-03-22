import type { TasteProfile, SwipeCategory } from '@/stores/types';

// ─── Badge Definitions ──────────────────────────────────────────────────────

export interface BadgeDefinition {
  key: string;
  name: string;
  description: string;
  icon: string;
  evaluate: (profile: TasteProfile, swipeCount: number, unlockedCategories: SwipeCategory[]) => boolean;
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    key: 'minimalist_master',
    name: 'Minimalist Master',
    description: 'Your taste strongly favors minimalist design',
    icon: '✨',
    evaluate: (profile) =>
      (profile.style_vector['minimalist'] ?? 0) >= 0.7,
  },
  {
    key: 'color_explorer',
    name: 'Color Explorer',
    description: 'You\'ve developed strong color preferences across multiple dimensions',
    icon: '🎨',
    evaluate: (profile) => {
      const prefs = profile.color_preferences;
      const strongPrefs = Object.values(prefs).filter((v) => Math.abs(v) >= 0.5);
      return strongPrefs.length >= 3;
    },
  },
  {
    key: 'material_maven',
    name: 'Material Maven',
    description: 'You have a refined sense for materials and textures',
    icon: '🪨',
    evaluate: (profile) => {
      const prefs = profile.material_preferences;
      const strongPrefs = Object.values(prefs).filter((v) => Math.abs(v) >= 0.5);
      return strongPrefs.length >= 3;
    },
  },
  {
    key: 'globe_trotter',
    name: 'Globe Trotter',
    description: 'You appreciate diverse design styles from around the world',
    icon: '🌍',
    evaluate: (profile) => {
      const worldStyles = ['japanese', 'scandinavian', 'mid_century_modern', 'art_deco', 'biophilic'];
      const appreciated = worldStyles.filter(
        (s) => (profile.style_vector[s] ?? 0) >= 0.4,
      );
      return appreciated.length >= 3;
    },
  },
  {
    key: 'decisive_eye',
    name: 'Decisive Eye',
    description: 'You know what you like — high confidence across the board',
    icon: '👁️',
    evaluate: (profile) => profile.confidence >= 0.75,
  },
  {
    key: 'curator',
    name: 'Curator',
    description: 'You\'ve swiped through 100+ designs to curate your taste',
    icon: '🖼️',
    evaluate: (_profile, swipeCount) => swipeCount >= 100,
  },
  {
    key: 'tastemaker',
    name: 'Tastemaker',
    description: 'Your taste profile is exceptionally defined',
    icon: '👑',
    evaluate: (profile) => {
      const allDimensions = [
        ...Object.values(profile.style_vector),
        ...Object.values(profile.color_preferences),
        ...Object.values(profile.material_preferences),
      ];
      const strong = allDimensions.filter((v) => Math.abs(v) >= 0.6);
      return strong.length >= 8;
    },
  },
  {
    key: 'space_planner',
    name: 'Space Planner',
    description: 'You have clear spatial and layout preferences',
    icon: '📐',
    evaluate: (profile) => {
      const spatialStrong = Object.values(profile.spatial_preferences).filter(
        (v) => Math.abs(v) >= 0.5,
      );
      const layoutStrong = Object.values(profile.layout_preferences).filter(
        (v) => Math.abs(v) >= 0.5,
      );
      return spatialStrong.length >= 2 && layoutStrong.length >= 2;
    },
  },
  {
    key: '3d_visionary',
    name: '3D Visionary',
    description: 'You\'ve unlocked and explored the 3D model category',
    icon: '🧊',
    evaluate: (_profile, _swipeCount, unlockedCategories) =>
      unlockedCategories.includes('3d_model') &&
      (_profile.category_confidence['3d_model'] ?? 0) >= 0.3,
  },
];

// ─── Evaluation ─────────────────────────────────────────────────────────────

export function evaluateBadges(
  profile: TasteProfile,
  swipeCount: number,
  unlockedCategories: SwipeCategory[],
  existingBadges: string[],
): string[] {
  const newBadges: string[] = [];

  for (const badge of BADGE_DEFINITIONS) {
    if (existingBadges.includes(badge.key)) continue;

    if (badge.evaluate(profile, swipeCount, unlockedCategories)) {
      newBadges.push(badge.key);
    }
  }

  return newBadges;
}

export function getBadgeDefinition(key: string): BadgeDefinition | undefined {
  return BADGE_DEFINITIONS.find((b) => b.key === key);
}

// ─── Design Insights for Surprise Reveals ───────────────────────────────────

export interface DesignInsight {
  title: string;
  message: string;
}

const INSIGHT_TEMPLATES: ((profile: TasteProfile) => DesignInsight | null)[] = [
  (profile) => {
    const topStyle = Object.entries(profile.style_vector)
      .sort(([, a], [, b]) => b - a)[0];
    if (!topStyle || topStyle[1] < 0.3) return null;
    return {
      title: 'Style DNA',
      message: `Your strongest design affinity is **${topStyle[0].replace(/_/g, ' ')}** — it shows up in ${Math.round(topStyle[1] * 100)}% of your liked designs.`,
    };
  },
  (profile) => {
    const topColor = Object.entries(profile.color_preferences)
      .sort(([, a], [, b]) => b - a)[0];
    if (!topColor || topColor[1] < 0.3) return null;
    return {
      title: 'Color Instinct',
      message: `You gravitate towards **${topColor[0].replace(/_/g, ' ')}** — this color sense is shaping your unique design language.`,
    };
  },
  (profile) => {
    const topMaterial = Object.entries(profile.material_preferences)
      .sort(([, a], [, b]) => b - a)[0];
    if (!topMaterial || topMaterial[1] < 0.3) return null;
    return {
      title: 'Material Connection',
      message: `**${topMaterial[0].replace(/_/g, ' ')}** keeps drawing you in — there's something about its texture and warmth that resonates with your taste.`,
    };
  },
  (profile) => {
    const topSpatial = Object.entries(profile.spatial_preferences)
      .sort(([, a], [, b]) => b - a)[0];
    if (!topSpatial || topSpatial[1] < 0.3) return null;
    return {
      title: 'Space Sense',
      message: `You're drawn to spaces with **${topSpatial[0].replace(/_/g, ' ')}** — this spatial preference is a key part of your design identity.`,
    };
  },
  (profile) => {
    if (profile.confidence < 0.5) return null;
    return {
      title: 'Taste Evolution',
      message: `Your design taste is ${Math.round(profile.confidence * 100)}% defined. Every swipe brings you closer to your perfect space.`,
    };
  },
];

export function generateDesignInsight(profile: TasteProfile): DesignInsight | null {
  // Shuffle and try each template
  const shuffled = [...INSIGHT_TEMPLATES].sort(() => Math.random() - 0.5);
  for (const template of shuffled) {
    const insight = template(profile);
    if (insight) return insight;
  }
  return null;
}

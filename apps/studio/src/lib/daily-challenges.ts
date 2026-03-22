import type { SwipeCategory } from '@/stores/types';

// ─── Daily Challenge Definitions ────────────────────────────────────────────

export type ChallengeType =
  | 'style_safari'
  | 'speed_round'
  | 'contrast_day'
  | 'designers_choice'
  | 'category_deep_dive';

export interface DailyChallenge {
  type: ChallengeType;
  title: string;
  description: string;
  icon: string;
  targetSwipes: number;
  category: SwipeCategory | null;
  requirements: ChallengeRequirements;
}

interface ChallengeRequirements {
  minSwipes: number;
  timeLimitSeconds: number | null;
  specificCategory: SwipeCategory | null;
  requireAlternating: boolean;
}

// ─── Challenge Templates ────────────────────────────────────────────────────

const CHALLENGE_TEMPLATES: DailyChallenge[] = [
  {
    type: 'style_safari',
    title: 'Style Safari',
    description: 'Explore designs across 3 different categories today. Broaden your horizons!',
    icon: '🦁',
    targetSwipes: 15,
    category: null,
    requirements: {
      minSwipes: 15,
      timeLimitSeconds: null,
      specificCategory: null,
      requireAlternating: false,
    },
  },
  {
    type: 'speed_round',
    title: 'Speed Round',
    description: 'Trust your gut! Swipe through 10 designs in under 2 minutes.',
    icon: '⚡',
    targetSwipes: 10,
    category: null,
    requirements: {
      minSwipes: 10,
      timeLimitSeconds: 120,
      specificCategory: null,
      requireAlternating: false,
    },
  },
  {
    type: 'contrast_day',
    title: 'Contrast Day',
    description: 'Alternate between liking and passing — discover what defines your boundaries.',
    icon: '🎭',
    targetSwipes: 10,
    category: null,
    requirements: {
      minSwipes: 10,
      timeLimitSeconds: null,
      specificCategory: null,
      requireAlternating: true,
    },
  },
  {
    type: 'designers_choice',
    title: "Designer's Choice",
    description: 'Curate your top 5 — swipe right on exactly 5 designs you love.',
    icon: '✨',
    targetSwipes: 20,
    category: null,
    requirements: {
      minSwipes: 20,
      timeLimitSeconds: null,
      specificCategory: null,
      requireAlternating: false,
    },
  },
  {
    type: 'category_deep_dive',
    title: 'Category Deep Dive',
    description: 'Focus on a single category — 10 swipes to refine your taste.',
    icon: '🔍',
    targetSwipes: 10,
    category: 'rendering',
    requirements: {
      minSwipes: 10,
      timeLimitSeconds: null,
      specificCategory: 'rendering',
      requireAlternating: false,
    },
  },
];

// ─── Deep Dive Category Variants ────────────────────────────────────────────

const DEEP_DIVE_CATEGORIES: SwipeCategory[] = [
  'rendering',
  'color_palette',
  'floor_layout',
  'material',
  'axonometric',
  'furniture',
];

// ─── Challenge Selection ────────────────────────────────────────────────────

/**
 * Returns the daily challenge for a given date.
 * Uses the date to deterministically pick a challenge so all users
 * see the same challenge on the same day.
 */
export function getDailyChallengeForDate(
  date: Date,
  unlockedCategories: SwipeCategory[],
): DailyChallenge {
  const dayOfYear = Math.floor(
    (date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) /
      (1000 * 60 * 60 * 24),
  );

  const challengeIndex = dayOfYear % CHALLENGE_TEMPLATES.length;
  const challenge = { ...CHALLENGE_TEMPLATES[challengeIndex] };

  // For deep dive, pick a category the user has unlocked
  if (challenge.type === 'category_deep_dive') {
    const availableCategories = DEEP_DIVE_CATEGORIES.filter((c) =>
      unlockedCategories.includes(c),
    );
    if (availableCategories.length > 0) {
      const catIndex = dayOfYear % availableCategories.length;
      const category = availableCategories[catIndex];
      challenge.category = category;
      challenge.requirements = {
        ...challenge.requirements,
        specificCategory: category,
      };
      const label = category.replace(/_/g, ' ');
      challenge.description = `Focus on ${label} — 10 swipes to refine your taste in this category.`;
    }
  }

  return challenge;
}

// ─── Challenge Progress Tracking ────────────────────────────────────────────

export interface ChallengeProgress {
  challengeType: ChallengeType;
  date: string;
  swipeCount: number;
  rightSwipeCount: number;
  categoriesSwiped: Set<string>;
  startTime: number | null;
  completed: boolean;
  alternatingCount: number;
  lastDirection: 'left' | 'right' | null;
}

export function createChallengeProgress(challenge: DailyChallenge, date: string): ChallengeProgress {
  return {
    challengeType: challenge.type,
    date,
    swipeCount: 0,
    rightSwipeCount: 0,
    categoriesSwiped: new Set(),
    startTime: null,
    completed: false,
    alternatingCount: 0,
    lastDirection: null,
  };
}

export function updateChallengeProgress(
  progress: ChallengeProgress,
  challenge: DailyChallenge,
  direction: 'left' | 'right',
  category: string,
): ChallengeProgress {
  const updated = { ...progress };

  if (updated.startTime === null) {
    updated.startTime = Date.now();
  }

  updated.swipeCount += 1;
  updated.categoriesSwiped = new Set(progress.categoriesSwiped);
  updated.categoriesSwiped.add(category);

  if (direction === 'right') {
    updated.rightSwipeCount += 1;
  }

  // Track alternating for Contrast Day
  if (updated.lastDirection !== null && updated.lastDirection !== direction) {
    updated.alternatingCount += 1;
  }
  updated.lastDirection = direction;

  // Check completion
  updated.completed = isChallengeComplete(updated, challenge);

  return updated;
}

function isChallengeComplete(
  progress: ChallengeProgress,
  challenge: DailyChallenge,
): boolean {
  const { requirements } = challenge;

  if (progress.swipeCount < requirements.minSwipes) return false;

  // Speed round: check time limit
  if (requirements.timeLimitSeconds !== null && progress.startTime !== null) {
    const elapsed = (Date.now() - progress.startTime) / 1000;
    if (elapsed > requirements.timeLimitSeconds) return false;
  }

  // Style safari: need 3+ categories
  if (challenge.type === 'style_safari' && progress.categoriesSwiped.size < 3) {
    return false;
  }

  // Contrast day: need alternating pattern for at least half
  if (requirements.requireAlternating) {
    const minAlternating = Math.floor(requirements.minSwipes / 2);
    if (progress.alternatingCount < minAlternating) return false;
  }

  // Designer's choice: need exactly 5 right swipes out of 20
  if (challenge.type === 'designers_choice') {
    return progress.swipeCount >= 20 && progress.rightSwipeCount === 5;
  }

  return true;
}

/**
 * Format a challenge completion message for the chat.
 */
export function formatChallengeCompletionMessage(challenge: DailyChallenge): string {
  return `${challenge.icon} **Challenge Complete: ${challenge.title}!** Great work exploring new design territory today.`;
}

/**
 * Format a challenge announcement message for the chat.
 */
export function formatChallengeAnnouncement(challenge: DailyChallenge): string {
  return `${challenge.icon} **Today's Challenge: ${challenge.title}**\n\n${challenge.description}\n\nGoal: ${challenge.targetSwipes} swipes. Ready?`;
}

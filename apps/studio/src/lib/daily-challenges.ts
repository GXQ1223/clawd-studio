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
  /** One-line explanation of what the user will learn from this session */
  purpose: string;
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
    description: 'Swipe across renders, layouts, and materials to help us learn which design categories resonate most with you.',
    purpose: 'Helps us understand your taste across different design dimensions',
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
    description: 'Quick-fire swipes to capture your instinctive reactions — your gut feelings reveal your true aesthetic preferences.',
    purpose: 'Captures your instinctive design preferences before you overthink',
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
    description: 'By alternating between designs you love and ones you pass on, we pinpoint exactly where your style boundaries are.',
    purpose: 'Sharpens the boundary between what you love and what you don\'t',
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
    description: 'Pick your top 5 favorites out of 20 designs — being selective teaches us what truly stands out to you.',
    purpose: 'Identifies the designs that truly stand out to you',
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
    description: 'Focus on a single design category to build a detailed picture of your preferences in that area.',
    purpose: 'Deepens your taste profile in one specific area',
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
      challenge.description = `Focus on ${label} to build a detailed picture of your preferences in this area.`;
      challenge.purpose = `Deepens your taste profile specifically for ${label}`;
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
  return `${challenge.icon} **Today's Challenge: ${challenge.title}**\n\n${challenge.description}\n\n**Why:** ${challenge.purpose}.\n\nGoal: ${challenge.targetSwipes} swipes. Ready?`;
}

import { describe, it, expect } from 'vitest';
import {
  getDailyChallengeForDate,
  createChallengeProgress,
  updateChallengeProgress,
  formatChallengeCompletionMessage,
  formatChallengeAnnouncement,
} from '../../src/lib/daily-challenges';
import type { DailyChallenge } from '../../src/lib/daily-challenges';
import type { SwipeCategory } from '../../src/stores/types';

const DEFAULT_CATEGORIES: SwipeCategory[] = ['rendering', 'color_palette'];
const ALL_CATEGORIES: SwipeCategory[] = [
  'rendering', 'color_palette', 'floor_layout', 'material', 'axonometric', 'furniture',
];

describe('getDailyChallengeForDate', () => {
  it('returns a challenge for any date', () => {
    const challenge = getDailyChallengeForDate(new Date('2026-03-22'), DEFAULT_CATEGORIES);
    expect(challenge).toBeDefined();
    expect(challenge.title).toBeTruthy();
    expect(challenge.type).toBeTruthy();
    expect(challenge.targetSwipes).toBeGreaterThan(0);
  });

  it('returns deterministic challenge for same date', () => {
    const c1 = getDailyChallengeForDate(new Date('2026-03-22'), DEFAULT_CATEGORIES);
    const c2 = getDailyChallengeForDate(new Date('2026-03-22'), DEFAULT_CATEGORIES);
    expect(c1.type).toBe(c2.type);
  });

  it('different dates can produce different challenges', () => {
    const types = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const date = new Date(2026, 0, i + 1);
      types.add(getDailyChallengeForDate(date, ALL_CATEGORIES).type);
    }
    expect(types.size).toBeGreaterThan(1);
  });

  it('category_deep_dive picks from unlocked categories', () => {
    // Find a date that produces a category_deep_dive
    let deepDiveChallenge: DailyChallenge | null = null;
    for (let i = 0; i < 365; i++) {
      const date = new Date(2026, 0, i + 1);
      const c = getDailyChallengeForDate(date, ALL_CATEGORIES);
      if (c.type === 'category_deep_dive') {
        deepDiveChallenge = c;
        break;
      }
    }

    if (deepDiveChallenge) {
      expect(deepDiveChallenge.category).not.toBeNull();
      expect(ALL_CATEGORIES).toContain(deepDiveChallenge.category);
      expect(deepDiveChallenge.requirements.specificCategory).toBe(deepDiveChallenge.category);
    }
  });
});

describe('createChallengeProgress', () => {
  it('creates initial progress for a challenge', () => {
    const challenge = getDailyChallengeForDate(new Date('2026-03-22'), DEFAULT_CATEGORIES);
    const progress = createChallengeProgress(challenge, '2026-03-22');
    expect(progress.challengeType).toBe(challenge.type);
    expect(progress.date).toBe('2026-03-22');
    expect(progress.swipeCount).toBe(0);
    expect(progress.rightSwipeCount).toBe(0);
    expect(progress.categoriesSwiped.size).toBe(0);
    expect(progress.startTime).toBeNull();
    expect(progress.completed).toBe(false);
    expect(progress.lastDirection).toBeNull();
  });
});

describe('updateChallengeProgress', () => {
  it('increments swipe count', () => {
    const challenge = getDailyChallengeForDate(new Date('2026-01-01'), DEFAULT_CATEGORIES);
    let progress = createChallengeProgress(challenge, '2026-01-01');
    progress = updateChallengeProgress(progress, challenge, 'right', 'rendering');
    expect(progress.swipeCount).toBe(1);
    expect(progress.rightSwipeCount).toBe(1);
  });

  it('tracks left swipes without incrementing rightSwipeCount', () => {
    const challenge = getDailyChallengeForDate(new Date('2026-01-01'), DEFAULT_CATEGORIES);
    let progress = createChallengeProgress(challenge, '2026-01-01');
    progress = updateChallengeProgress(progress, challenge, 'left', 'rendering');
    expect(progress.swipeCount).toBe(1);
    expect(progress.rightSwipeCount).toBe(0);
  });

  it('records start time on first swipe', () => {
    const challenge = getDailyChallengeForDate(new Date('2026-01-01'), DEFAULT_CATEGORIES);
    let progress = createChallengeProgress(challenge, '2026-01-01');
    progress = updateChallengeProgress(progress, challenge, 'right', 'rendering');
    expect(progress.startTime).not.toBeNull();
    expect(progress.startTime).toBeGreaterThan(0);
  });

  it('tracks categories swiped', () => {
    const challenge = getDailyChallengeForDate(new Date('2026-01-01'), DEFAULT_CATEGORIES);
    let progress = createChallengeProgress(challenge, '2026-01-01');
    progress = updateChallengeProgress(progress, challenge, 'right', 'rendering');
    progress = updateChallengeProgress(progress, challenge, 'right', 'color_palette');
    expect(progress.categoriesSwiped.size).toBe(2);
    expect(progress.categoriesSwiped.has('rendering')).toBe(true);
    expect(progress.categoriesSwiped.has('color_palette')).toBe(true);
  });

  it('tracks alternating swipes for contrast day', () => {
    const challenge: DailyChallenge = {
      type: 'contrast_day',
      title: 'Contrast Day',
      description: 'Alternate!',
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
    };

    let progress = createChallengeProgress(challenge, '2026-01-01');
    // Alternate: right, left, right, left...
    for (let i = 0; i < 10; i++) {
      progress = updateChallengeProgress(progress, challenge, i % 2 === 0 ? 'right' : 'left', 'rendering');
    }
    expect(progress.alternatingCount).toBe(9);
    expect(progress.completed).toBe(true);
  });

  it('style_safari requires 3+ categories', () => {
    const challenge: DailyChallenge = {
      type: 'style_safari',
      title: 'Style Safari',
      description: 'Explore!',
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
    };

    let progress = createChallengeProgress(challenge, '2026-01-01');
    // 15 swipes in only 2 categories — not complete
    for (let i = 0; i < 15; i++) {
      progress = updateChallengeProgress(progress, challenge, 'right', i < 8 ? 'rendering' : 'color_palette');
    }
    expect(progress.completed).toBe(false);

    // Add one more in a 3rd category
    progress = updateChallengeProgress(progress, challenge, 'right', 'material');
    expect(progress.completed).toBe(true);
  });

  it('designers_choice requires exactly 5 right swipes in 20', () => {
    const challenge: DailyChallenge = {
      type: 'designers_choice',
      title: "Designer's Choice",
      description: 'Curate top 5!',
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
    };

    let progress = createChallengeProgress(challenge, '2026-01-01');
    // 5 right, 15 left
    for (let i = 0; i < 5; i++) {
      progress = updateChallengeProgress(progress, challenge, 'right', 'rendering');
    }
    for (let i = 0; i < 15; i++) {
      progress = updateChallengeProgress(progress, challenge, 'left', 'rendering');
    }
    expect(progress.completed).toBe(true);
  });
});

describe('formatting functions', () => {
  it('formatChallengeCompletionMessage includes title', () => {
    const challenge = getDailyChallengeForDate(new Date('2026-03-22'), DEFAULT_CATEGORIES);
    const msg = formatChallengeCompletionMessage(challenge);
    expect(msg).toContain(challenge.title);
    expect(msg).toContain('Challenge Complete');
  });

  it('formatChallengeAnnouncement includes description', () => {
    const challenge = getDailyChallengeForDate(new Date('2026-03-22'), DEFAULT_CATEGORIES);
    const msg = formatChallengeAnnouncement(challenge);
    expect(msg).toContain(challenge.title);
    expect(msg).toContain(challenge.description);
    expect(msg).toContain(String(challenge.targetSwipes));
  });
});

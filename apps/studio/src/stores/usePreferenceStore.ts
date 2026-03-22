import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { SwipeCategory, SwipeQueueItem, TasteProfile } from './types';

const DEFAULT_TASTE_PROFILE: TasteProfile = {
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
};

const CATEGORY_UNLOCK_THRESHOLDS: { threshold: number; categories: SwipeCategory[] }[] = [
  { threshold: 0, categories: ['rendering', 'color_palette'] },
  { threshold: 20, categories: ['floor_layout', 'material'] },
  { threshold: 50, categories: ['axonometric', 'furniture'] },
  { threshold: 100, categories: ['movement_flow', '3d_model'] },
];

interface PreferenceState {
  tasteProfile: TasteProfile;
  swipeCount: number;
  confidence: number;
  currentStreak: number;
  badges: string[];
  unlockedCategories: SwipeCategory[];
  swipeQueue: SwipeQueueItem[];
  activeCategory: SwipeCategory | null;
  isLoadingProfile: boolean;
}

interface PreferenceActions {
  recordSwipe: (item: SwipeQueueItem, direction: 'left' | 'right') => void;
  updateProfile: (profile: TasteProfile) => void;
  loadProfile: (profile: TasteProfile, swipeCount: number, streak: number, badges: string[], unlockedCategories: SwipeCategory[]) => void;
  incrementStreak: () => void;
  setStreak: (count: number) => void;
  unlockCategory: (category: SwipeCategory) => void;
  setSwipeQueue: (queue: SwipeQueueItem[]) => void;
  addToSwipeQueue: (items: SwipeQueueItem[]) => void;
  removeFromSwipeQueue: (itemId: string) => void;
  setActiveCategory: (category: SwipeCategory | null) => void;
  setIsLoadingProfile: (loading: boolean) => void;
  addBadge: (badge: string) => void;
}

export type PreferenceStore = PreferenceState & PreferenceActions;

function computeUnlockedCategories(swipeCount: number): SwipeCategory[] {
  const unlocked: SwipeCategory[] = [];
  for (const tier of CATEGORY_UNLOCK_THRESHOLDS) {
    if (swipeCount >= tier.threshold) {
      unlocked.push(...tier.categories);
    }
  }
  return unlocked;
}

export const usePreferenceStore = create<PreferenceStore>()(
  immer((set) => ({
    tasteProfile: DEFAULT_TASTE_PROFILE,
    swipeCount: 0,
    confidence: 0,
    currentStreak: 0,
    badges: [],
    unlockedCategories: ['rendering', 'color_palette'],
    swipeQueue: [],
    activeCategory: null,
    isLoadingProfile: false,

    recordSwipe: (item, direction) =>
      set((state) => {
        state.swipeCount += 1;

        // Mark item as swiped in queue
        const queueItem = state.swipeQueue.find((q) => q.id === item.id);
        if (queueItem) {
          queueItem.status = 'swiped';
        }

        // Check for category unlocks
        const newUnlocked = computeUnlockedCategories(state.swipeCount);
        const previouslyLocked = newUnlocked.filter(
          (cat) => !state.unlockedCategories.includes(cat),
        );
        if (previouslyLocked.length > 0) {
          state.unlockedCategories = newUnlocked;
        }

        // Update confidence based on direction signal
        if (direction === 'right') {
          state.confidence = Math.min(1.0, state.confidence + 0.01);
        }
      }),

    updateProfile: (profile) =>
      set((state) => {
        state.tasteProfile = profile;
        state.confidence = profile.confidence;
      }),

    loadProfile: (profile, swipeCount, streak, badges, unlockedCategories) =>
      set((state) => {
        state.tasteProfile = profile;
        state.swipeCount = swipeCount;
        state.confidence = profile.confidence;
        state.currentStreak = streak;
        state.badges = badges;
        state.unlockedCategories = unlockedCategories.length > 0
          ? unlockedCategories
          : ['rendering', 'color_palette'];
        state.isLoadingProfile = false;
      }),

    incrementStreak: () =>
      set((state) => {
        state.currentStreak += 1;
      }),

    setStreak: (count) =>
      set((state) => {
        state.currentStreak = count;
      }),

    unlockCategory: (category) =>
      set((state) => {
        if (!state.unlockedCategories.includes(category)) {
          state.unlockedCategories.push(category);
        }
      }),

    setSwipeQueue: (queue) =>
      set((state) => {
        state.swipeQueue = queue;
      }),

    addToSwipeQueue: (items) =>
      set((state) => {
        state.swipeQueue.push(...items);
      }),

    removeFromSwipeQueue: (itemId) =>
      set((state) => {
        const index = state.swipeQueue.findIndex((q) => q.id === itemId);
        if (index >= 0) {
          state.swipeQueue.splice(index, 1);
        }
      }),

    setActiveCategory: (category) =>
      set((state) => {
        state.activeCategory = category;
      }),

    setIsLoadingProfile: (loading) =>
      set((state) => {
        state.isLoadingProfile = loading;
      }),

    addBadge: (badge) =>
      set((state) => {
        if (!state.badges.includes(badge)) {
          state.badges.push(badge);
        }
      }),
  })),
);

export { DEFAULT_TASTE_PROFILE, CATEGORY_UNLOCK_THRESHOLDS, computeUnlockedCategories };

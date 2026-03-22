import type { TasteProfile, SwipeCategory } from '@clawd/agent-core';
import type { PreferenceSignal, SignalType } from './types';
import { EMA_DECAY, SOURCE_WEIGHTS } from './types';

// ─── Signal Type → Profile Key Mapping ──────────────────────────────────────

const SIGNAL_TYPE_TO_PROFILE_KEY: Record<SignalType, keyof TasteProfile> = {
  style: 'style_vector',
  color: 'color_preferences',
  material: 'material_preferences',
  spatial: 'spatial_preferences',
  layout: 'layout_preferences',
  furniture: 'furniture_preferences',
};

// ─── EMA Update ─────────────────────────────────────────────────────────────

export function emaUpdate(
  currentValue: number,
  newSignal: number,
  decay: number = EMA_DECAY,
): number {
  return decay * currentValue + (1 - decay) * newSignal;
}

// ─── Compute Taste Profile from Signals ─────────────────────────────────────

export function recomputeTasteProfile(
  currentProfile: TasteProfile,
  signals: PreferenceSignal[],
): TasteProfile {
  const profile = structuredClone(currentProfile);

  for (const signal of signals) {
    const profileKey = SIGNAL_TYPE_TO_PROFILE_KEY[signal.signalType];
    if (!profileKey) continue;

    const preferences = profile[profileKey] as Record<string, number>;
    const currentValue = preferences[signal.dimension] ?? 0;
    const weightedSignal = signal.value * signal.weight * SOURCE_WEIGHTS[signal.source];

    preferences[signal.dimension] = emaUpdate(currentValue, weightedSignal);
  }

  // Recompute per-category confidence
  const categorySignalCounts = new Map<SwipeCategory, number>();
  for (const signal of signals) {
    if (signal.category) {
      const count = categorySignalCounts.get(signal.category) ?? 0;
      categorySignalCounts.set(signal.category, count + 1);
    }
  }

  for (const [category, count] of categorySignalCounts) {
    const currentConfidence = profile.category_confidence[category] ?? 0;
    const signalConfidence = Math.min(1.0, count / 20);
    profile.category_confidence[category] = emaUpdate(currentConfidence, signalConfidence);
  }

  // Recompute overall confidence
  const totalSignals = signals.length;
  const consistencyFactor = computeConsistencyFactor(profile);
  profile.confidence = Math.min(1.0, (totalSignals / 100)) * consistencyFactor;

  return profile;
}

// ─── Apply Single Signal Batch (incremental) ────────────────────────────────

export function applySignalsToProfile(
  currentProfile: TasteProfile,
  signals: PreferenceSignal[],
): TasteProfile {
  return recomputeTasteProfile(currentProfile, signals);
}

// ─── Consistency Factor ─────────────────────────────────────────────────────

export function computeConsistencyFactor(profile: TasteProfile): number {
  const allDimensions: number[] = [
    ...Object.values(profile.style_vector),
    ...Object.values(profile.color_preferences),
    ...Object.values(profile.material_preferences),
    ...Object.values(profile.spatial_preferences),
    ...Object.values(profile.layout_preferences),
    ...Object.values(profile.furniture_preferences),
  ];

  if (allDimensions.length === 0) return 0.5;

  // Higher absolute values = more consistent (stronger signal)
  const avgAbsValue =
    allDimensions.reduce((sum, v) => sum + Math.abs(v), 0) / allDimensions.length;

  // Scale to 0.5-1.0 range
  return Math.min(1.0, 0.5 + avgAbsValue);
}

// ─── Compute Unlocked Categories ────────────────────────────────────────────

export function computeUnlockedCategories(
  swipeCount: number,
  thresholds: { threshold: number; categories: SwipeCategory[] }[],
): SwipeCategory[] {
  const unlocked: SwipeCategory[] = [];
  for (const tier of thresholds) {
    if (swipeCount >= tier.threshold) {
      unlocked.push(...tier.categories);
    }
  }
  return unlocked;
}

// ─── Check for New Unlocks ──────────────────────────────────────────────────

export function findNewlyUnlockedCategories(
  swipeCount: number,
  currentUnlocked: SwipeCategory[],
  thresholds: { threshold: number; categories: SwipeCategory[] }[],
): SwipeCategory[] {
  const allUnlocked = computeUnlockedCategories(swipeCount, thresholds);
  return allUnlocked.filter((cat) => !currentUnlocked.includes(cat));
}

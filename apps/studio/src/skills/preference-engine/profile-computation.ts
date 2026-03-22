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

// ─── Adaptive EMA Decay ─────────────────────────────────────────────────────
// Early signals should move the profile aggressively so users see visible change
// after just a few swipes/interview answers. As more data accumulates, slow down.

const EARLY_EMA_DECAY = 0.7;   // signals < 20: new signal contributes 30%
const MID_EMA_DECAY = 0.85;    // signals 20-50: new signal contributes 15%
// EMA_DECAY (0.95) used for signals > 50: new signal contributes 5%

export function getAdaptiveDecay(signalCount: number): number {
  if (signalCount < 20) return EARLY_EMA_DECAY;
  if (signalCount < 50) return MID_EMA_DECAY;
  return EMA_DECAY;
}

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

  const decay = getAdaptiveDecay(signals.length);

  for (const signal of signals) {
    const profileKey = SIGNAL_TYPE_TO_PROFILE_KEY[signal.signalType];
    if (!profileKey) continue;

    const preferences = profile[profileKey] as Record<string, number>;
    const currentValue = preferences[signal.dimension] ?? 0;
    const weightedSignal = signal.value * signal.weight * SOURCE_WEIGHTS[signal.source];

    preferences[signal.dimension] = emaUpdate(currentValue, weightedSignal, decay);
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
  // Denominator of 30 means users reach meaningful confidence faster:
  // 15 signals → 50% raw, 30 signals → 100% raw (before consistency)
  const totalSignals = signals.length;
  const consistencyFactor = computeConsistencyFactor(profile);
  profile.confidence = Math.min(1.0, (totalSignals / 30)) * consistencyFactor;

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

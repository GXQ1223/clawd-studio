export { PreferenceEngineSkill } from './PreferenceEngineSkill';
export type { SupabaseAdapter, EventEmitter } from './PreferenceEngineSkill';
export {
  extractSwipeSignals,
  extractReferenceSignals,
  extractConversationSignals,
  computeDurationWeight,
  compute3DInteractionWeight,
} from './signal-extraction';
export {
  recomputeTasteProfile,
  applySignalsToProfile,
  emaUpdate,
  computeConsistencyFactor,
  computeUnlockedCategories,
  findNewlyUnlockedCategories,
} from './profile-computation';
export type {
  PreferenceSignal,
  SignalSource,
  SignalType,
  DimensionMapping,
} from './types';
export {
  SOURCE_WEIGHTS,
  EMA_DECAY,
  CATEGORY_UNLOCK_THRESHOLDS,
  CATEGORY_DIMENSION_MAP,
  STYLE_TAG_DIMENSION_MAP,
} from './types';

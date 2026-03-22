import type { SwipeCategory } from '@clawd/agent-core';

// ─── Preference Signal ─────────────────────────────────────────────────────

export type SignalSource = 'swipe' | 'conversation' | 'reference';

export type SignalType =
  | 'style'
  | 'color'
  | 'material'
  | 'spatial'
  | 'layout'
  | 'furniture';

export interface PreferenceSignal {
  source: SignalSource;
  signalType: SignalType;
  category: SwipeCategory | null;
  dimension: string;
  value: number;
  weight: number;
}

// ─── Source Weights ─────────────────────────────────────────────────────────

export const SOURCE_WEIGHTS: Record<SignalSource, number> = {
  swipe: 1.0,
  reference: 1.5,
  conversation: 2.0,
};

// ─── EMA Decay ──────────────────────────────────────────────────────────────

export const EMA_DECAY = 0.95;

// ─── Category Unlock Thresholds ─────────────────────────────────────────────

export const CATEGORY_UNLOCK_THRESHOLDS: {
  threshold: number;
  categories: SwipeCategory[];
}[] = [
  { threshold: 0, categories: ['rendering', 'color_palette'] },
  { threshold: 20, categories: ['floor_layout', 'material'] },
  { threshold: 50, categories: ['axonometric', 'furniture'] },
  { threshold: 100, categories: ['movement_flow', '3d_model'] },
];

// ─── Category → Dimension Mapping ───────────────────────────────────────────

export type DimensionMapping = {
  signalType: SignalType;
  dimension: string;
  baseValue: number;
};

export const CATEGORY_DIMENSION_MAP: Record<SwipeCategory, DimensionMapping[]> = {
  rendering: [
    { signalType: 'style', dimension: 'minimalist', baseValue: 0.3 },
    { signalType: 'style', dimension: 'contemporary', baseValue: 0.3 },
    { signalType: 'color', dimension: 'warm_tones', baseValue: 0.2 },
    { signalType: 'color', dimension: 'cool_tones', baseValue: 0.2 },
    { signalType: 'spatial', dimension: 'natural_light', baseValue: 0.3 },
    { signalType: 'material', dimension: 'natural_wood', baseValue: 0.2 },
  ],
  floor_layout: [
    { signalType: 'layout', dimension: 'open_flow', baseValue: 0.4 },
    { signalType: 'layout', dimension: 'island_kitchen', baseValue: 0.3 },
    { signalType: 'layout', dimension: 'defined_rooms', baseValue: 0.3 },
    { signalType: 'spatial', dimension: 'open_plan', baseValue: 0.4 },
    { signalType: 'spatial', dimension: 'symmetrical', baseValue: 0.2 },
  ],
  color_palette: [
    { signalType: 'color', dimension: 'warm_tones', baseValue: 0.4 },
    { signalType: 'color', dimension: 'cool_tones', baseValue: 0.4 },
    { signalType: 'color', dimension: 'neutrals', baseValue: 0.3 },
    { signalType: 'color', dimension: 'earth_tones', baseValue: 0.3 },
    { signalType: 'color', dimension: 'pastels', baseValue: 0.2 },
    { signalType: 'color', dimension: 'bold_accents', baseValue: 0.2 },
  ],
  axonometric: [
    { signalType: 'style', dimension: 'minimalist', baseValue: 0.3 },
    { signalType: 'style', dimension: 'contemporary', baseValue: 0.3 },
    { signalType: 'spatial', dimension: 'high_ceilings', baseValue: 0.3 },
    { signalType: 'spatial', dimension: 'open_plan', baseValue: 0.3 },
    { signalType: 'layout', dimension: 'open_flow', baseValue: 0.2 },
  ],
  '3d_model': [
    { signalType: 'style', dimension: 'minimalist', baseValue: 0.2 },
    { signalType: 'material', dimension: 'natural_wood', baseValue: 0.3 },
    { signalType: 'material', dimension: 'concrete', baseValue: 0.2 },
    { signalType: 'material', dimension: 'glass', baseValue: 0.2 },
    { signalType: 'furniture', dimension: 'organic_shapes', baseValue: 0.3 },
  ],
  movement_flow: [
    { signalType: 'spatial', dimension: 'open_plan', baseValue: 0.4 },
    { signalType: 'layout', dimension: 'open_flow', baseValue: 0.5 },
    { signalType: 'layout', dimension: 'central_courtyard', baseValue: 0.3 },
    { signalType: 'spatial', dimension: 'cozy_intimate', baseValue: 0.3 },
  ],
  material: [
    { signalType: 'material', dimension: 'natural_wood', baseValue: 0.4 },
    { signalType: 'material', dimension: 'concrete', baseValue: 0.3 },
    { signalType: 'material', dimension: 'marble', baseValue: 0.3 },
    { signalType: 'material', dimension: 'brass', baseValue: 0.2 },
    { signalType: 'material', dimension: 'fabric_linen', baseValue: 0.3 },
    { signalType: 'material', dimension: 'glass', baseValue: 0.2 },
    { signalType: 'material', dimension: 'steel', baseValue: 0.2 },
  ],
  furniture: [
    { signalType: 'furniture', dimension: 'low_profile', baseValue: 0.3 },
    { signalType: 'furniture', dimension: 'organic_shapes', baseValue: 0.3 },
    { signalType: 'furniture', dimension: 'modular', baseValue: 0.3 },
    { signalType: 'furniture', dimension: 'statement_pieces', baseValue: 0.2 },
    { signalType: 'furniture', dimension: 'built_in', baseValue: 0.3 },
    { signalType: 'spatial', dimension: 'cozy_intimate', baseValue: 0.2 },
  ],
};

// ─── Style Tag → Dimension Mapping ──────────────────────────────────────────

export const STYLE_TAG_DIMENSION_MAP: Record<string, { signalType: SignalType; dimension: string }> = {
  minimalist: { signalType: 'style', dimension: 'minimalist' },
  industrial: { signalType: 'style', dimension: 'industrial' },
  'mid-century': { signalType: 'style', dimension: 'mid_century_modern' },
  'mid_century_modern': { signalType: 'style', dimension: 'mid_century_modern' },
  scandinavian: { signalType: 'style', dimension: 'scandinavian' },
  maximalist: { signalType: 'style', dimension: 'maximalist' },
  japanese: { signalType: 'style', dimension: 'japanese' },
  'art_deco': { signalType: 'style', dimension: 'art_deco' },
  'art-deco': { signalType: 'style', dimension: 'art_deco' },
  rustic: { signalType: 'style', dimension: 'rustic' },
  contemporary: { signalType: 'style', dimension: 'contemporary' },
  biophilic: { signalType: 'style', dimension: 'biophilic' },
  warm: { signalType: 'color', dimension: 'warm_tones' },
  cool: { signalType: 'color', dimension: 'cool_tones' },
  neutral: { signalType: 'color', dimension: 'neutrals' },
  earthy: { signalType: 'color', dimension: 'earth_tones' },
  pastel: { signalType: 'color', dimension: 'pastels' },
  bold: { signalType: 'color', dimension: 'bold_accents' },
  wood: { signalType: 'material', dimension: 'natural_wood' },
  concrete: { signalType: 'material', dimension: 'concrete' },
  marble: { signalType: 'material', dimension: 'marble' },
  brass: { signalType: 'material', dimension: 'brass' },
  linen: { signalType: 'material', dimension: 'fabric_linen' },
  glass: { signalType: 'material', dimension: 'glass' },
  steel: { signalType: 'material', dimension: 'steel' },
  'open-plan': { signalType: 'spatial', dimension: 'open_plan' },
  'high-ceiling': { signalType: 'spatial', dimension: 'high_ceilings' },
  cozy: { signalType: 'spatial', dimension: 'cozy_intimate' },
};

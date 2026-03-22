import type { SwipeRecordedPayload, ReferenceAnalyzedPayload, ConversationSignalPayload } from '@clawd/agent-core';
import type { PreferenceSignal, SignalType } from './types';
import { CATEGORY_DIMENSION_MAP, STYLE_TAG_DIMENSION_MAP } from './types';

// ─── Duration Weight ────────────────────────────────────────────────────────

export function computeDurationWeight(swipeDurationMs: number): number {
  // Fast swipes (< 500ms) = stronger signal (decisive)
  // Slow swipes (> 3000ms) = weaker signal (uncertain)
  if (swipeDurationMs < 500) return 1.2;
  if (swipeDurationMs < 1000) return 1.0;
  if (swipeDurationMs < 2000) return 0.8;
  if (swipeDurationMs < 3000) return 0.6;
  return 0.5;
}

// ─── 3D Interaction Weight ──────────────────────────────────────────────────

export function compute3DInteractionWeight(
  interactionData: Record<string, unknown> | undefined,
): number {
  if (!interactionData) return 1.0;

  let weight = 1.0;

  // More rotation = more engagement = stronger signal
  const rotationAngle = interactionData['rotationAngle'] as number | undefined;
  if (rotationAngle !== undefined && rotationAngle > Math.PI / 2) {
    weight += 0.3;
  }

  // Zoom interaction = detailed inspection = stronger signal
  const zoomLevel = interactionData['zoomLevel'] as number | undefined;
  if (zoomLevel !== undefined && zoomLevel !== 1.0) {
    weight += 0.2;
  }

  // Time spent on 3D model (seconds)
  const timeSpentMs = interactionData['timeSpentMs'] as number | undefined;
  if (timeSpentMs !== undefined && timeSpentMs > 5000) {
    weight += 0.3;
  }

  return Math.min(2.0, weight);
}

// ─── Extract Signals from Swipe ─────────────────────────────────────────────

export function extractSwipeSignals(payload: SwipeRecordedPayload): PreferenceSignal[] {
  const signals: PreferenceSignal[] = [];
  const direction = payload.direction === 'right' ? 1 : -1;
  const durationWeight = computeDurationWeight(payload.swipeDurationMs);
  const interactionWeight =
    payload.category === '3d_model'
      ? compute3DInteractionWeight(payload.interactionData)
      : 1.0;
  const combinedWeight = durationWeight * interactionWeight;

  // Extract category-specific dimension signals
  const dimensionMappings = CATEGORY_DIMENSION_MAP[payload.category];
  if (dimensionMappings) {
    for (const mapping of dimensionMappings) {
      signals.push({
        source: 'swipe',
        signalType: mapping.signalType,
        category: payload.category,
        dimension: mapping.dimension,
        value: direction * mapping.baseValue,
        weight: combinedWeight,
      });
    }
  }

  // Extract signals from style tags
  for (const tag of payload.styleTags) {
    const tagLower = tag.toLowerCase();
    const tagMapping = STYLE_TAG_DIMENSION_MAP[tagLower];
    if (tagMapping) {
      signals.push({
        source: 'swipe',
        signalType: tagMapping.signalType,
        category: payload.category,
        dimension: tagMapping.dimension,
        value: direction * 0.5,
        weight: combinedWeight,
      });
    }
  }

  return signals;
}

// ─── Extract Signals from Reference Image Analysis ──────────────────────────

export function extractReferenceSignals(
  payload: ReferenceAnalyzedPayload,
): PreferenceSignal[] {
  const signals: PreferenceSignal[] = [];
  const analysis = payload.analysis;

  // Extract style keywords
  const styleKeywords = analysis['style_keywords'] as string[] | undefined;
  if (styleKeywords) {
    for (const keyword of styleKeywords) {
      const tagMapping = STYLE_TAG_DIMENSION_MAP[keyword.toLowerCase()];
      if (tagMapping) {
        signals.push({
          source: 'reference',
          signalType: tagMapping.signalType,
          category: null,
          dimension: tagMapping.dimension,
          value: 0.6,
          weight: 1.0,
        });
      }
    }
  }

  // Extract materials
  const materials = analysis['materials'] as string[] | undefined;
  if (materials) {
    for (const material of materials) {
      const tagMapping = STYLE_TAG_DIMENSION_MAP[material.toLowerCase()];
      if (tagMapping) {
        signals.push({
          source: 'reference',
          signalType: 'material',
          category: null,
          dimension: tagMapping.dimension,
          value: 0.5,
          weight: 1.0,
        });
      }
    }
  }

  // Extract spatial qualities
  const spatialQualities = analysis['spatial_qualities'] as string[] | undefined;
  if (spatialQualities) {
    for (const quality of spatialQualities) {
      const tagMapping = STYLE_TAG_DIMENSION_MAP[quality.toLowerCase()];
      if (tagMapping && tagMapping.signalType === 'spatial') {
        signals.push({
          source: 'reference',
          signalType: 'spatial',
          category: null,
          dimension: tagMapping.dimension,
          value: 0.5,
          weight: 1.0,
        });
      }
    }
  }

  // Extract dominant colors
  const dominantColors = analysis['dominant_colors'] as string[] | undefined;
  if (dominantColors) {
    for (const color of dominantColors) {
      const tagMapping = STYLE_TAG_DIMENSION_MAP[color.toLowerCase()];
      if (tagMapping && tagMapping.signalType === 'color') {
        signals.push({
          source: 'reference',
          signalType: 'color',
          category: null,
          dimension: tagMapping.dimension,
          value: 0.5,
          weight: 1.0,
        });
      }
    }
  }

  // Extract furniture style
  const furnitureStyle = analysis['furniture_style'] as string | undefined;
  if (furnitureStyle) {
    const tagMapping = STYLE_TAG_DIMENSION_MAP[furnitureStyle.toLowerCase()];
    if (tagMapping) {
      signals.push({
        source: 'reference',
        signalType: tagMapping.signalType,
        category: null,
        dimension: tagMapping.dimension,
        value: 0.5,
        weight: 1.0,
      });
    }
  }

  return signals;
}

// ─── Extract Signals from Conversation ──────────────────────────────────────

export function extractConversationSignals(
  payload: ConversationSignalPayload,
): PreferenceSignal[] {
  return payload.signals.map((signal) => ({
    source: 'conversation' as const,
    signalType: signal.signalType as SignalType,
    category: null,
    dimension: signal.dimension,
    value: signal.value,
    weight: 1.0,
  }));
}

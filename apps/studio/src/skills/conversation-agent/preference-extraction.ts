import type { ExtractedPreference, KeywordMapping, InterviewTopic } from './types';

// ─── Keyword → Preference Mappings ─────────────────────────────────────────

const KEYWORD_MAPPINGS: KeywordMapping[] = [
  // Style
  { keywords: ['minimalist', 'minimal', 'clean', 'simple', 'less is more'], dimension: 'minimalist', signalType: 'style', value: 0.7 },
  { keywords: ['industrial', 'warehouse', 'loft', 'exposed', 'raw'], dimension: 'industrial', signalType: 'style', value: 0.7 },
  { keywords: ['mid-century', 'mid century', 'mcm', 'retro', '60s', '50s', 'eames'], dimension: 'mid_century_modern', signalType: 'style', value: 0.7 },
  { keywords: ['scandinavian', 'scandi', 'nordic', 'hygge'], dimension: 'scandinavian', signalType: 'style', value: 0.7 },
  { keywords: ['maximalist', 'eclectic', 'bold', 'layered', 'mixed'], dimension: 'maximalist', signalType: 'style', value: 0.7 },
  { keywords: ['japanese', 'zen', 'wabi-sabi', 'wabi sabi', 'japandi'], dimension: 'japanese', signalType: 'style', value: 0.7 },
  { keywords: ['art deco', 'art-deco', 'deco', 'gatsby', 'geometric'], dimension: 'art_deco', signalType: 'style', value: 0.7 },
  { keywords: ['rustic', 'farmhouse', 'country', 'cottage'], dimension: 'rustic', signalType: 'style', value: 0.7 },
  { keywords: ['contemporary', 'modern', 'current', 'sleek'], dimension: 'contemporary', signalType: 'style', value: 0.7 },
  { keywords: ['biophilic', 'nature', 'plant', 'green', 'organic', 'natural'], dimension: 'biophilic', signalType: 'style', value: 0.7 },

  // Color
  { keywords: ['warm', 'terracotta', 'amber', 'blush', 'coral', 'orange', 'red', 'gold'], dimension: 'warm_tones', signalType: 'color', value: 0.6 },
  { keywords: ['cool', 'slate', 'navy', 'sage', 'blue', 'teal', 'lavender'], dimension: 'cool_tones', signalType: 'color', value: 0.6 },
  { keywords: ['neutral', 'beige', 'cream', 'taupe', 'gray', 'grey', 'white', 'off-white'], dimension: 'neutrals', signalType: 'color', value: 0.6 },
  { keywords: ['earth', 'earthy', 'olive', 'ochre', 'sienna', 'clay', 'sand', 'tan'], dimension: 'earth_tones', signalType: 'color', value: 0.6 },
  { keywords: ['pastel', 'soft', 'muted', 'dusty', 'pale'], dimension: 'pastels', signalType: 'color', value: 0.6 },
  { keywords: ['bold', 'accent', 'pop', 'vibrant', 'saturated', 'bright'], dimension: 'bold_accents', signalType: 'color', value: 0.6 },
  { keywords: ['monochromatic', 'monochrome', 'tonal', 'one color'], dimension: 'neutrals', signalType: 'color', value: 0.5 },

  // Material
  { keywords: ['wood', 'timber', 'oak', 'walnut', 'cedar', 'pine', 'teak'], dimension: 'natural_wood', signalType: 'material', value: 0.6 },
  { keywords: ['concrete', 'cement', 'brutalist'], dimension: 'concrete', signalType: 'material', value: 0.6 },
  { keywords: ['marble', 'stone', 'granite', 'travertine', 'limestone'], dimension: 'marble', signalType: 'material', value: 0.6 },
  { keywords: ['brass', 'copper', 'bronze', 'gold hardware', 'metallic'], dimension: 'brass', signalType: 'material', value: 0.6 },
  { keywords: ['linen', 'cotton', 'fabric', 'textile', 'upholstered', 'velvet'], dimension: 'fabric_linen', signalType: 'material', value: 0.6 },
  { keywords: ['glass', 'transparent', 'translucent', 'crystal'], dimension: 'glass', signalType: 'material', value: 0.6 },
  { keywords: ['steel', 'iron', 'metal', 'chrome', 'stainless'], dimension: 'steel', signalType: 'material', value: 0.6 },

  // Spatial
  { keywords: ['open plan', 'open-plan', 'open concept', 'open layout', 'connected'], dimension: 'open_plan', signalType: 'spatial', value: 0.6 },
  { keywords: ['high ceiling', 'tall ceiling', 'double height', 'vaulted', 'cathedral'], dimension: 'high_ceilings', signalType: 'spatial', value: 0.6 },
  { keywords: ['natural light', 'sunlight', 'bright', 'windows', 'floor-to-ceiling', 'skylights'], dimension: 'natural_light', signalType: 'spatial', value: 0.6 },
  { keywords: ['cozy', 'intimate', 'snug', 'enclosed', 'nook', 'cocoon'], dimension: 'cozy_intimate', signalType: 'spatial', value: 0.6 },
  { keywords: ['symmetric', 'symmetry', 'balanced', 'formal'], dimension: 'symmetrical', signalType: 'spatial', value: 0.5 },

  // Layout
  { keywords: ['island', 'kitchen island', 'center island'], dimension: 'island_kitchen', signalType: 'layout', value: 0.6 },
  { keywords: ['l-shaped', 'l shaped', 'l shape'], dimension: 'l_shaped', signalType: 'layout', value: 0.5 },
  { keywords: ['open flow', 'flowing', 'connected rooms', 'flow between'], dimension: 'open_flow', signalType: 'layout', value: 0.6 },
  { keywords: ['defined rooms', 'separate rooms', 'distinct rooms', 'closed rooms'], dimension: 'defined_rooms', signalType: 'layout', value: 0.6 },
  { keywords: ['courtyard', 'atrium', 'central garden', 'inner garden'], dimension: 'central_courtyard', signalType: 'layout', value: 0.6 },

  // Furniture
  { keywords: ['low profile', 'low-profile', 'low furniture', 'platform', 'floor level'], dimension: 'low_profile', signalType: 'furniture', value: 0.6 },
  { keywords: ['organic', 'curved', 'rounded', 'flowing shapes'], dimension: 'organic_shapes', signalType: 'furniture', value: 0.6 },
  { keywords: ['modular', 'sectional', 'configurable', 'rearrangeable'], dimension: 'modular', signalType: 'furniture', value: 0.6 },
  { keywords: ['statement', 'statement piece', 'centerpiece', 'focal point', 'hero piece'], dimension: 'statement_pieces', signalType: 'furniture', value: 0.6 },
  { keywords: ['built-in', 'built in', 'custom storage', 'wall unit', 'integrated'], dimension: 'built_in', signalType: 'furniture', value: 0.6 },
];

// ─── Negative Signal Keywords ──────────────────────────────────────────────

const NEGATIVE_MARKERS = [
  'don\'t like', 'hate', 'dislike', 'avoid', 'not', 'no', 'never',
  'don\'t want', 'stay away', 'too much', 'not a fan', 'can\'t stand',
];

// ─── Extract Preferences from Text ─────────────────────────────────────────

export function extractPreferencesFromText(text: string): ExtractedPreference[] {
  const preferences: ExtractedPreference[] = [];
  const lower = text.toLowerCase();
  const seenDimensions = new Set<string>();

  for (const mapping of KEYWORD_MAPPINGS) {
    for (const keyword of mapping.keywords) {
      const keywordIndex = lower.indexOf(keyword);
      if (keywordIndex === -1) continue;

      // Avoid duplicate dimensions from same message
      if (seenDimensions.has(mapping.dimension)) continue;
      seenDimensions.add(mapping.dimension);

      // Check surrounding context for negation (40 chars before the keyword)
      const contextStart = Math.max(0, keywordIndex - 40);
      const context = lower.substring(contextStart, keywordIndex);
      const isNegative = NEGATIVE_MARKERS.some((marker) => context.includes(marker));

      preferences.push({
        dimension: mapping.dimension,
        value: isNegative ? -mapping.value : mapping.value,
        signalType: mapping.signalType,
        confidence: 0.8,
        keyword,
      });

      break; // Only match first keyword per mapping
    }
  }

  return preferences;
}

// ─── Detect Topics from Text ───────────────────────────────────────────────

const TOPIC_KEYWORDS: Record<InterviewTopic, string[]> = {
  style: ['style', 'minimalist', 'modern', 'rustic', 'industrial', 'scandinavian', 'japanese', 'contemporary', 'mid-century', 'art deco', 'eclectic', 'traditional'],
  color: ['color', 'tone', 'warm', 'cool', 'neutral', 'palette', 'earth', 'pastel', 'bold', 'monochrome', 'accent'],
  material: ['material', 'wood', 'concrete', 'marble', 'brass', 'linen', 'glass', 'steel', 'stone', 'fabric', 'texture'],
  spatial: ['space', 'open', 'cozy', 'ceiling', 'light', 'window', 'room', 'layout', 'flow', 'plan'],
  budget: ['budget', 'cost', 'price', 'afford', 'expensive', 'cheap', 'range', 'spend'],
  lifestyle: ['use', 'entertain', 'family', 'work', 'cook', 'relax', 'read', 'host', 'kids', 'pets'],
  inspiration: ['inspire', 'pinterest', 'magazine', 'reference', 'designer', 'architect', 'brand', 'seen'],
};

export function detectTopicsFromText(text: string): InterviewTopic[] {
  const lower = text.toLowerCase();
  const topics: InterviewTopic[] = [];

  for (const [topic, keywords] of Object.entries(TOPIC_KEYWORDS)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      topics.push(topic as InterviewTopic);
    }
  }

  return topics;
}

// ─── Generate Conversational Acknowledgement ───────────────────────────────

export function generateAcknowledgement(preferences: ExtractedPreference[]): string {
  if (preferences.length === 0) {
    return "Got it! That's really helpful context.";
  }

  const positive = preferences.filter((p) => p.value > 0);
  const negative = preferences.filter((p) => p.value < 0);

  const parts: string[] = [];

  if (positive.length > 0) {
    const keywords = positive.slice(0, 3).map((p) => p.keyword);
    if (keywords.length === 1) {
      parts.push(`I love that you're drawn to ${keywords[0]}`);
    } else {
      const last = keywords.pop();
      parts.push(`I can see you're drawn to ${keywords.join(', ')} and ${last}`);
    }
  }

  if (negative.length > 0) {
    const keywords = negative.slice(0, 2).map((p) => p.keyword);
    parts.push(`and I'll make sure to steer away from ${keywords.join(' and ')}`);
  }

  if (parts.length > 0) {
    return `${parts.join(' — ')}. That gives me a much clearer picture of your taste!`;
  }

  return "Great, that's helpful! I'm building a clearer picture of your preferences.";
}

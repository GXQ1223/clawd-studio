import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import { z } from 'https://esm.sh/zod@3.22.4';
import { corsHeaders } from '../_shared/cors.ts';

// ─── Constants ─────────────────────────────────────────────────────────────

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const GEMINI_CONCURRENCY = 3; // Max parallel Gemini calls

// ─── Zod Schemas ───────────────────────────────────────────────────────────

const TasteProfileSchema = z.object({
  version: z.number().optional(),
  confidence: z.number().min(0).max(1).optional().default(0),
  style_vector: z.record(z.string(), z.number()).optional().default({}),
  color_preferences: z.record(z.string(), z.number()).optional().default({}),
  material_preferences: z.record(z.string(), z.number()).optional().default({}),
  spatial_preferences: z.record(z.string(), z.number()).optional().default({}),
  layout_preferences: z.record(z.string(), z.number()).optional().default({}),
  furniture_preferences: z.record(z.string(), z.number()).optional().default({}),
  category_confidence: z.record(z.string(), z.number()).optional().default({}),
  conversation_keywords: z.array(z.string()).optional().default([]),
  reference_image_ids: z.array(z.string()).optional().default([]),
});

type TasteProfile = z.infer<typeof TasteProfileSchema>;

const VALID_CATEGORIES = [
  'rendering',
  'floor_layout',
  'color_palette',
  'axonometric',
  '3d_model',
  'movement_flow',
  'material',
  'furniture',
] as const;

type Category = (typeof VALID_CATEGORIES)[number];

const RequestSchema = z.object({
  userId: z.string().uuid(),
  tasteProfile: TasteProfileSchema,
  unlockedCategories: z.array(z.enum(VALID_CATEGORIES)).min(1),
  count: z.number().int().min(1).max(20).default(10),
  projectId: z.string().uuid().optional(),
});

// ─── Taste Profile Helpers ─────────────────────────────────────────────────

function getTopDimensions(
  prefs: Record<string, number>,
  count: number,
  positive: boolean,
): string[] {
  return Object.entries(prefs)
    .filter(([, v]) => (positive ? v > 0 : v < 0))
    .sort((a, b) => (positive ? b[1] - a[1] : a[1] - b[1]))
    .slice(0, count)
    .map(([key]) => key.replace(/_/g, ' '));
}

function buildTasteConditioningPrompt(profile: TasteProfile, category: Category): string {
  const parts: string[] = [];

  // Top 5 positive style keywords
  const positiveStyles = getTopDimensions(profile.style_vector ?? {}, 5, true);
  if (positiveStyles.length > 0) {
    parts.push(`Style emphasis: ${positiveStyles.join(', ')}`);
  }

  // Top 3 negative style keywords as avoidance
  const negativeStyles = getTopDimensions(profile.style_vector ?? {}, 3, false);
  if (negativeStyles.length > 0) {
    parts.push(`Avoid: ${negativeStyles.join(', ')}`);
  }

  // Category-specific preferences
  switch (category) {
    case 'color_palette': {
      const positiveColors = getTopDimensions(profile.color_preferences ?? {}, 4, true);
      if (positiveColors.length > 0) {
        parts.push(`Color palette: ${positiveColors.join(', ')}`);
      }
      break;
    }
    case 'material': {
      const positiveMaterials = getTopDimensions(profile.material_preferences ?? {}, 4, true);
      if (positiveMaterials.length > 0) {
        parts.push(`Preferred materials: ${positiveMaterials.join(', ')}`);
      }
      break;
    }
    case 'floor_layout':
    case 'movement_flow': {
      const positiveLayout = getTopDimensions(profile.layout_preferences ?? {}, 3, true);
      const positiveSpatial = getTopDimensions(profile.spatial_preferences ?? {}, 3, true);
      if (positiveLayout.length > 0) {
        parts.push(`Layout preferences: ${positiveLayout.join(', ')}`);
      }
      if (positiveSpatial.length > 0) {
        parts.push(`Spatial qualities: ${positiveSpatial.join(', ')}`);
      }
      break;
    }
    case 'furniture': {
      const positiveFurniture = getTopDimensions(profile.furniture_preferences ?? {}, 4, true);
      if (positiveFurniture.length > 0) {
        parts.push(`Furniture style: ${positiveFurniture.join(', ')}`);
      }
      break;
    }
    default: {
      // For rendering, axonometric, 3d_model — use a broad set of preferences
      const positiveColors = getTopDimensions(profile.color_preferences ?? {}, 3, true);
      const positiveMaterials = getTopDimensions(profile.material_preferences ?? {}, 3, true);
      const positiveSpatial = getTopDimensions(profile.spatial_preferences ?? {}, 3, true);
      if (positiveColors.length > 0) {
        parts.push(`Color palette: ${positiveColors.join(', ')}`);
      }
      if (positiveMaterials.length > 0) {
        parts.push(`Preferred materials: ${positiveMaterials.join(', ')}`);
      }
      if (positiveSpatial.length > 0) {
        parts.push(`Spatial qualities: ${positiveSpatial.join(', ')}`);
      }
      break;
    }
  }

  // Conversation keywords
  if (profile.conversation_keywords && profile.conversation_keywords.length > 0) {
    parts.push(`Key themes: ${profile.conversation_keywords.slice(0, 5).join(', ')}`);
  }

  return parts.join('. ');
}

// ─── Exploration Noise ─────────────────────────────────────────────────────

const EXPLORATION_STYLES = [
  'brutalist',
  'art nouveau',
  'memphis',
  'wabi-sabi',
  'tropical modernism',
  'neo-gothic',
  'postmodern',
  'deconstructivist',
  'organic architecture',
  'parametric',
  'cottagecore',
  'coastal grandmother',
  'grandmillennial',
  'japandi',
  'desert modernism',
];

function getExplorationNoise(confidence: number): string {
  const explorationProbability = 1 - (confidence ?? 0);

  if (Math.random() > explorationProbability) {
    return '';
  }

  const randomStyle =
    EXPLORATION_STYLES[Math.floor(Math.random() * EXPLORATION_STYLES.length)];
  return `With a subtle hint of ${randomStyle} influence`;
}

// ─── Category-Specific Prompt Templates ────────────────────────────────────

const CATEGORY_PROMPT_VARIANTS: Record<Category, string[]> = {
  rendering: [
    'A stunning Architectural Digest–worthy living room with sculptural furniture, layered neutral textures, floor-to-ceiling curtains, and warm afternoon light streaming through tall windows — shot from a low angle emphasizing spatial grandeur',
    'An ultra-luxurious master bedroom with a platform bed, linen headboard wall, indirect cove lighting, a cashmere throw, and a curated nightstand vignette — warm intimate mood, editorial photography',
    'A chef\'s kitchen with fluted marble island, unlacquered brass fixtures, open shelving with ceramics, pendant cluster lights, and a window herb garden — bright, airy, Kinfolk magazine aesthetic',
    'A dramatic double-height living space with a floating staircase, concrete feature wall, designer lounge chairs, and a curated gallery wall — photographed at twilight with interior glow',
    'A serene Japanese-inspired bathroom with hinoki wood soaking tub, river stone floor, shoji screen partition, and a single orchid — soft natural light, spa-like tranquility',
    'A sophisticated home library with floor-to-ceiling walnut shelving, a tufted leather reading chair, brass library ladder, and warm pendant light — rich and moody atmosphere',
    'An open-plan Scandinavian apartment with whitewashed oak floors, a modular sofa, wool rug, ceramic vessels, and abundant plants — clean, luminous, aspirational lifestyle photography',
    'A glamorous art deco dining room with a lacquered round table, velvet chairs, geometric chandelier, and mirrored wall panels — rich jewel tones with gold accents',
    'A cozy minimalist reading nook tucked under a curved window seat with built-in storage, linen cushions, a wool throw, and a single shelf of books — warm golden hour light',
    'A biophilic office with living moss wall, timber desk, rattan pendant light, trailing pothos, and concrete planter — natural and productive, editorial quality',
  ],
  floor_layout: [
    'A beautifully rendered architectural floor plan of an open-concept apartment with defined kitchen, dining, living zones, and a private bedroom wing — clean linework, labeled rooms, furniture drawn to scale',
    'A compact 50sqm studio floor plan with clever zoning using a bookshelf divider, murphy bed, galley kitchen, and a small balcony — efficient and elegant spatial planning',
    'A family home floor plan with a central courtyard garden, wraparound covered corridor, and rooms opening to outdoor space — clear circulation paths shown',
    'An L-shaped apartment floor plan with seamless indoor-outdoor flow to a terrace, island kitchen, and a private master suite — architectural drawing style with dimensions',
    'A loft-style duplex floor plan with mezzanine bedroom, double-height living area, spiral staircase, and open kitchen below — section cut showing vertical relationships',
    'A one-bedroom apartment with split bathroom layout, walk-in closet, open kitchen with breakfast bar, and a reading window seat — precision linework, minimal furniture icons',
  ],
  color_palette: [
    'A curated interior mood board showing a warm desert palette — terracotta walls, sage linen sofa, dried pampas, clay vessels, and warm sand-colored rug — colors isolated as paint swatches below',
    'A moody jewel-tone palette applied to an intimate dining room — deep emerald walls, midnight blue velvet chairs, burnished gold chandelier, and mahogany table — with hex color strip at the bottom',
    'A light Scandinavian palette mood board — snow white walls, pale birch furniture, soft grey linen, a single blush pink accent, and eucalyptus sprigs — fresh and editorial',
    'A Mediterranean color story — sun-warmed ochre stucco, olive green shutters, Majorelle blue ceramic tiles, and whitewashed plaster — applied to a kitchen vignette with color swatches',
    'A sophisticated monochromatic greige palette — five shades from ivory to warm charcoal, shown in a layered bedroom with textural contrast: linen, wool, stone, and matte ceramic',
    'A bold contemporary palette — pure white base with pops of electric cobalt, burnt orange, and chartreuse shown in a playful living room — graphic and confident',
  ],
  axonometric: [
    'A beautifully crafted axonometric cutaway of a two-story townhouse showing interior layout, furniture, and circulation — architectural illustration with soft watercolor shading',
    'An isometric exploded view of a compact apartment revealing floor, walls, furniture, and ceiling as separate layers — clean vector style with pastel accent colors',
    'An axonometric view of a courtyard house with lush landscape, interior rooms visible through removed walls, and human figures for scale — architectural rendering style',
    'An isometric section through a split-level home showing vertical spatial relationships, stairways connecting zones, and daylight penetration — technical yet beautiful',
    'An axonometric drawing of a co-working space showing open desks, phone booths, lounge area, and kitchen — color-coded zones with clean linework',
  ],
  '3d_model': [
    'A photorealistic 3D render of a sculptural lounge chair with organic flowing form, walnut frame, and cream leather upholstery — studio lighting on neutral background',
    'A 3D architectural model of a cantilevered hillside residence with glass walls, timber cladding, and a green roof — dramatic perspective with landscape context',
    'A 3D visualization of a modular shelving system in matte black steel and natural oak — showing three different configurations side by side',
    'A 3D render of a statement dining table with live-edge slab top, blackened steel legs, and visible wood grain — beauty shot with soft shadows',
    'A 3D model of a minimal concrete pavilion with translucent polycarbonate panels and timber ceiling — environmental rendering with trees and sky',
  ],
  movement_flow: [
    'A beautifully designed residential circulation diagram with gradient color paths showing public-to-private zone transitions — primary routes in coral, secondary in soft blue, overlaid on a clean floor plan',
    'A retail space customer journey diagram with flowing paths, dwell zones highlighted, and entry-to-checkout sequence — infographic quality with clear hierarchy',
    'A gallery circulation plan with a sequential spiral path through exhibition rooms — elegant linework with numbered stations and sight-line indicators',
    'A restaurant flow diagram showing front-of-house guest path and back-of-house service path — color-coded with clear separation and crossover points marked',
    'An open-plan office movement diagram showing collaboration hubs, quiet zones, and transit corridors — heatmap-style visualization overlaid on floor plan',
  ],
  material: [
    'A Pinterest-worthy material board flat lay — live-edge walnut sample, raw linen swatch, brushed brass strip, a sprig of dried eucalyptus, and a hand-thrown ceramic chip — shot on warm concrete',
    'A moody material palette arranged on dark slate — blackened steel, saddle leather, raw concrete chip, smoked oak veneer, and a single matte black tile — editorial product photography',
    'A sustainable material collection — reclaimed barn wood, recycled terrazzo chip, natural cork, hemp textile, and river stone — bright daylight, white background, clean shadows',
    'A luxurious material board — book-matched Calacatta marble slab, cream bouclé fabric, polished nickel hardware, silk velvet swatch in dusty rose — shot on fluted plaster',
    'A coastal material palette — bleached teak, woven seagrass, matte white ceramic, ocean-blue handmade tile, and natural rope — soft diffused light, sand-colored backdrop',
    'A warm minimal palette — white oak, warm white plaster, matte brass, Belgian linen in oatmeal, and hand-glazed ceramic in bone — clean and serene composition',
  ],
  furniture: [
    'An editorial-quality living room furniture arrangement — curved bouclé sofa, pair of sculptural accent chairs, marble coffee table, and a statement floor lamp — conversational layout on a textured rug',
    'A dining room with a 10-seat oval walnut table, mixed chair styles (upholstered heads, cane sides), a low-hanging linear chandelier, and a sideboard with curated objects — dinner party ready',
    'A serene bedroom layout with a low platform bed, matching nightstands with ceramic lamps, a bench at the foot, and a reading chair by the window — balanced and calming',
    'A home office arrangement with a designer desk, ergonomic task chair, credenza with books, a lounge reading corner, and a statement rug — productive yet beautiful',
    'A compact apartment living area with a modular sectional, nesting side tables, wall-mounted shelving, and a dining table that doubles as a workspace — smart multifunctional design',
  ],
};

function getCategoryPrompt(category: Category): string {
  const variants = CATEGORY_PROMPT_VARIANTS[category];
  return variants[Math.floor(Math.random() * variants.length)];
}

const QUALITY_PREAMBLE = 'You are generating images for a premium design app. Every image must be stunning, aspirational, and worthy of Architectural Digest, Dezeen, or Pinterest\'s top boards. Use professional composition, cinematic lighting, rich textures, and a clear editorial point of view. The image should make someone stop scrolling.';

function buildCategorySpecificPrompt(category: Category, basePrompt: string): string {
  switch (category) {
    case 'rendering':
      return `${QUALITY_PREAMBLE}\n\nCreate a photorealistic interior/architectural rendering:\n${basePrompt}\n\nStyle: Shot like a professional interior photographer (think Haris Kenjar, Shade Degges). Natural lighting with depth, visible material textures, subtle lens characteristics. 4:3 aspect ratio, warm color grading, shallow depth of field on key details.`;

    case 'floor_layout':
      return `${QUALITY_PREAMBLE}\n\nCreate a clean, beautiful architectural floor plan:\n${basePrompt}\n\nStyle: Precise vector-quality linework on a warm white background. Furniture icons at correct scale, room labels in a clean sans-serif font, subtle material fills (wood grain for floors, tile pattern for bathrooms). Refined and publication-ready.`;

    case 'color_palette':
      return `${QUALITY_PREAMBLE}\n\nCreate a design color palette mood board:\n${basePrompt}\n\nStyle: Show the palette applied to a beautifully styled interior vignette, with a strip of 5 isolated color swatches at the bottom. Editorial photography quality. The colors should feel cohesive, intentional, and evocative of a specific mood.`;

    case 'axonometric':
      return `${QUALITY_PREAMBLE}\n\nCreate an axonometric/isometric architectural illustration:\n${basePrompt}\n\nStyle: Clean architectural illustration with soft watercolor or pastel shading. Show furniture, people for scale, and landscape elements. The drawing should feel both technically precise and artistically beautiful.`;

    case '3d_model':
      return `${QUALITY_PREAMBLE}\n\nCreate a 3D product/architecture visualization:\n${basePrompt}\n\nStyle: Studio-quality 3D render with soft HDRI lighting, subtle ground shadows, and a neutral background. Materials should look physically accurate — show grain, reflections, and surface imperfections. Beauty shot composition.`;

    case 'movement_flow':
      return `${QUALITY_PREAMBLE}\n\nCreate a circulation and movement flow diagram:\n${basePrompt}\n\nStyle: Elegant infographic quality. Flowing gradient paths overlaid on a simplified floor plan. Clear visual hierarchy with primary routes bold and secondary routes lighter. Modern, clean, Dezeen-quality graphic design.`;

    case 'material':
      return `${QUALITY_PREAMBLE}\n\nCreate a material palette flat lay photograph:\n${basePrompt}\n\nStyle: Overhead product photography on a textured surface. Each material sample should be beautifully lit to show texture and finish. Arrange with editorial precision — asymmetric balance, a botanical accent, soft natural shadows. Pinterest-worthy.`;

    case 'furniture':
      return `${QUALITY_PREAMBLE}\n\nCreate a furniture arrangement visualization:\n${basePrompt}\n\nStyle: Shot like an interiors editorial spread. Show the furniture in a styled room context with props, art, and lighting. Emphasize the spatial relationship between pieces, the quality of materials, and the overall mood of the arrangement.`;

    default:
      return `${QUALITY_PREAMBLE}\n\nCreate a design visualization:\n${basePrompt}\n\nStyle: Professional editorial quality, stunning composition, rich textures and lighting.`;
  }
}

// ─── Extract Style Tags from Profile ───────────────────────────────────────

function extractStyleTags(profile: TasteProfile, category: Category): string[] {
  const tags: string[] = [];

  // Add top positive style dimensions
  const topStyles = getTopDimensions(profile.style_vector ?? {}, 3, true);
  tags.push(...topStyles);

  // Add category-specific tags
  switch (category) {
    case 'color_palette': {
      const colors = getTopDimensions(profile.color_preferences ?? {}, 2, true);
      tags.push(...colors);
      break;
    }
    case 'material': {
      const materials = getTopDimensions(profile.material_preferences ?? {}, 2, true);
      tags.push(...materials);
      break;
    }
    case 'furniture': {
      const furniture = getTopDimensions(profile.furniture_preferences ?? {}, 2, true);
      tags.push(...furniture);
      break;
    }
    case 'floor_layout':
    case 'movement_flow': {
      const layout = getTopDimensions(profile.layout_preferences ?? {}, 2, true);
      tags.push(...layout);
      break;
    }
    default: {
      const spatial = getTopDimensions(profile.spatial_preferences ?? {}, 2, true);
      tags.push(...spatial);
      break;
    }
  }

  return tags.slice(0, 5);
}

// ─── Compute Alignment Score ───────────────────────────────────────────────

function computeAlignmentScore(
  prompt: string,
  tasteProfile: TasteProfile,
  category: Category,
): number {
  const styleVector = tasteProfile.style_vector ?? {};

  // Compute style alignment: average of positive style scores present in prompt
  const positiveStyles = Object.entries(styleVector)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);

  let styleScore = 0;
  if (positiveStyles.length > 0) {
    const promptLower = prompt.toLowerCase();
    let matches = 0;
    let totalWeight = 0;
    for (const [key, val] of positiveStyles.slice(0, 5)) {
      const readableKey = key.replace(/_/g, ' ');
      totalWeight += Math.abs(val);
      if (promptLower.includes(readableKey)) {
        matches += Math.abs(val);
      }
    }
    styleScore = totalWeight > 0 ? matches / totalWeight : 0;
  }

  // Category confidence as a factor
  const categoryConfidence = tasteProfile.category_confidence?.[category] ?? 0;

  // Keyword match score
  const keywords = tasteProfile.conversation_keywords ?? [];
  const promptLower = prompt.toLowerCase();
  const keywordMatches = keywords.filter((kw) =>
    promptLower.includes(kw.toLowerCase()),
  ).length;
  const keywordScore = keywords.length > 0 ? keywordMatches / keywords.length : 0;

  // Weighted combination
  const score = 0.4 * ((styleScore + 1) / 2) + 0.3 * categoryConfidence + 0.3 * keywordScore;
  return Math.min(1.0, Math.max(0, score));
}

// ─── Distribute Items Across Categories ────────────────────────────────────

function distributeCategoryCounts(
  categories: Category[],
  totalCount: number,
): Map<Category, number> {
  const distribution = new Map<Category, number>();

  if (categories.length === 0) return distribution;

  // Base count per category
  const baseCount = Math.floor(totalCount / categories.length);
  let remainder = totalCount - baseCount * categories.length;

  for (const cat of categories) {
    distribution.set(cat, baseCount);
  }

  // Distribute remainder round-robin (shuffled for variety)
  const shuffled = [...categories].sort(() => Math.random() - 0.5);
  for (const cat of shuffled) {
    if (remainder <= 0) break;
    distribution.set(cat, (distribution.get(cat) ?? 0) + 1);
    remainder--;
  }

  return distribution;
}

// ─── Gemini API Call ───────────────────────────────────────────────────────

async function generateImageWithGemini(
  prompt: string,
  apiKey: string,
): Promise<Uint8Array> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${apiKey}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        responseModalities: ['IMAGE', 'TEXT'],
        responseMimeType: 'image/png',
      },
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errorBody}`);
  }

  const data = await response.json();

  const candidates = data.candidates;
  if (!candidates || candidates.length === 0) {
    throw new Error('No candidates returned from Gemini');
  }

  const parts = candidates[0].content?.parts;
  if (!parts || parts.length === 0) {
    throw new Error('No parts returned from Gemini');
  }

  for (const part of parts) {
    if (part.inlineData) {
      const base64Data = part.inlineData.data;
      const binaryString = atob(base64Data);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      return bytes;
    }
  }

  throw new Error('No image data found in Gemini response');
}

// ─── Parallel Execution with Concurrency Limit ────────────────────────────

async function parallelMap<T, R>(
  items: T[],
  fn: (item: T) => Promise<R>,
  concurrency: number,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let index = 0;

  async function worker(): Promise<void> {
    while (index < items.length) {
      const currentIndex = index++;
      try {
        const value = await fn(items[currentIndex]);
        results[currentIndex] = { status: 'fulfilled', value };
      } catch (reason) {
        results[currentIndex] = { status: 'rejected', reason };
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

// ─── Types ─────────────────────────────────────────────────────────────────

interface SwipeBatchItem {
  category: Category;
  prompt: string;
  styleTags: string[];
}

interface SwipeBatchResult {
  id: string;
  category: Category;
  image_url: string;
  style_tags: string[];
  is_perfect_match: boolean;
  alignment_score: number;
}

// ─── Edge Function Handler ─────────────────────────────────────────────────

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // ─── Auth: verify CRON_SECRET (cron-triggered) ────────────────────
    const cronSecret = Deno.env.get('CRON_SECRET') ?? '';
    const authHeader = req.headers.get('Authorization');

    // Accept either CRON_SECRET bearer token or a valid JWT
    let userId: string | undefined;
    let isServiceCall = false;

    if (authHeader === `Bearer ${cronSecret}` && cronSecret) {
      isServiceCall = true;
    } else if (authHeader) {
      // Fall back to JWT verification for non-cron callers
      const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
      const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
      const authClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      });

      const {
        data: { user },
        error: authError,
      } = await authClient.auth.getUser();

      if (authError || !user) {
        return new Response(
          JSON.stringify({ success: false, error: 'Unauthorized' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
      userId = user.id;
    } else {
      return new Response(
        JSON.stringify({ success: false, error: 'Missing authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Parse and validate request body
    const body = await req.json();
    const parseResult = RequestSchema.safeParse(body);

    if (!parseResult.success) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Validation error: ${parseResult.error.issues.map((i) => i.message).join(', ')}`,
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const { userId: requestUserId, tasteProfile, unlockedCategories, count, projectId } =
      parseResult.data;

    // Non-service callers can only generate for themselves
    if (!isServiceCall && userId && userId !== requestUserId) {
      return new Response(
        JSON.stringify({ success: false, error: 'Cannot generate batches for other users' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY') ?? '';

    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'Gemini API key not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

    // ─── Rate Limiting: 5 batch generations per hour per user ─────────

    const oneHourAgo = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();

    const { count: recentBatchCount, error: countError } = await adminClient
      .from('swipe_queue')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', requestUserId)
      .gte('created_at', oneHourAgo);

    if (countError) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Failed to check rate limit: ${countError.message}`,
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Rate limit based on recent items (5 batches * ~10 items = ~50 items/hr)
    const maxItemsPerHour = RATE_LIMIT_MAX * 10;
    if ((recentBatchCount ?? 0) >= maxItemsPerHour) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Rate limit exceeded: maximum ${RATE_LIMIT_MAX} batch generations per hour. Try again later.`,
        }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ─── Distribute items across unlocked categories ──────────────────

    const categoryDistribution = distributeCategoryCounts(
      unlockedCategories as Category[],
      count,
    );

    // Build batch items
    const batchItems: SwipeBatchItem[] = [];
    for (const [category, itemCount] of categoryDistribution) {
      for (let i = 0; i < itemCount; i++) {
        const basePrompt = getCategoryPrompt(category);
        const tasteConditioning = buildTasteConditioningPrompt(tasteProfile, category);
        const noise = getExplorationNoise(tasteProfile.confidence ?? 0);
        const styleTags = extractStyleTags(tasteProfile, category);

        const promptParts: string[] = [
          buildCategorySpecificPrompt(category, basePrompt),
        ];

        if (tasteConditioning) {
          promptParts.push(tasteConditioning);
        }
        if (noise) {
          promptParts.push(noise);
        }

        batchItems.push({
          category,
          prompt: promptParts.join('\n\n'),
          styleTags,
        });
      }
    }

    // ─── Generate images in parallel with concurrency limit ───────────

    const generationResults = await parallelMap(
      batchItems,
      async (item) => {
        const imageBytes = await generateImageWithGemini(item.prompt, geminiApiKey);

        // Upload to storage
        const fileName = `${crypto.randomUUID()}.png`;
        const storagePath = `project-assets/${requestUserId}/swipe-queue/${fileName}`;

        const { error: uploadError } = await adminClient.storage
          .from('renders')
          .upload(storagePath, imageBytes, {
            contentType: 'image/png',
            upsert: false,
          });

        if (uploadError) {
          throw new Error(`Upload failed: ${uploadError.message}`);
        }

        const {
          data: { publicUrl },
        } = adminClient.storage.from('renders').getPublicUrl(storagePath);

        return { publicUrl, item };
      },
      GEMINI_CONCURRENCY,
    );

    // ─── Insert successful items into swipe_queue ─────────────────────

    const successfulItems: SwipeBatchResult[] = [];
    const errors: string[] = [];

    for (const result of generationResults) {
      if (result.status === 'rejected') {
        const reason = result.reason instanceof Error ? result.reason.message : String(result.reason);
        errors.push(reason);
        continue;
      }

      const { publicUrl, item } = result.value;

      // Compute alignment score
      const alignmentScore = computeAlignmentScore(
        item.prompt,
        tasteProfile,
        item.category,
      );
      const isPerfectMatch = alignmentScore > 0.95;

      const { data: inserted, error: insertError } = await adminClient
        .from('swipe_queue')
        .insert({
          user_id: requestUserId,
          project_id: projectId ?? null,
          image_url: publicUrl,
          model_url: null,
          category: item.category,
          prompt: item.prompt,
          style_tags: item.styleTags,
          generation_params: {
            taste_confidence: tasteProfile.confidence ?? 0,
            category_confidence: tasteProfile.category_confidence?.[item.category] ?? 0,
          },
          is_perfect_match: isPerfectMatch,
          status: 'pending',
        })
        .select('id, category, image_url, style_tags, is_perfect_match')
        .single();

      if (insertError) {
        errors.push(`DB insert failed for ${item.category}: ${insertError.message}`);
        continue;
      }

      successfulItems.push({
        id: inserted.id,
        category: inserted.category,
        image_url: inserted.image_url,
        style_tags: inserted.style_tags,
        is_perfect_match: inserted.is_perfect_match,
        alignment_score: alignmentScore,
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          generated: successfulItems.length,
          failed: errors.length,
          items: successfulItems,
          errors: errors.length > 0 ? errors : undefined,
          category_distribution: Object.fromEntries(categoryDistribution),
        },
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return new Response(
      JSON.stringify({ success: false, error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});

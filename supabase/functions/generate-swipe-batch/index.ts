import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import { z } from 'https://esm.sh/zod@3.22.4';

// ─── CORS Headers ──────────────────────────────────────────────────────────

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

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
    'A photorealistic interior rendering of a modern living room with dramatic natural lighting',
    'A warm, inviting bedroom design with layered textures and ambient lighting',
    'A sleek kitchen design with island and pendant lighting, photographed at golden hour',
    'An open-plan dining and living area with floor-to-ceiling windows',
    'A cozy reading nook with built-in shelving and warm materials',
    'A luxurious bathroom with freestanding tub and natural stone',
    'A home office with designer furniture and curated art wall',
    'An entryway with statement lighting and textured wall treatment',
  ],
  floor_layout: [
    'An open-concept floor plan with defined kitchen, dining, and living zones',
    'A compact studio layout maximizing space with clever zoning',
    'A family home floor plan with central courtyard and connected rooms',
    'An L-shaped layout with seamless indoor-outdoor flow',
    'A loft-style floor plan with mezzanine and double-height space',
    'A two-bedroom apartment with efficient circulation and storage',
  ],
  color_palette: [
    'A warm earth-tone palette with terracotta, sage, and cream accents',
    'A moody, sophisticated palette with deep blues, charcoal, and gold',
    'A light and airy palette with whites, pale woods, and soft greens',
    'A bold, contemporary palette with contrasting dark and bright accents',
    'A Mediterranean-inspired palette with warm ochre, olive, and sky blue',
    'A minimalist monochromatic palette with subtle tonal variations',
  ],
  axonometric: [
    'An axonometric view of a multi-level residence showing spatial flow',
    'An isometric cutaway of an apartment revealing interior layout',
    'An exploded axonometric of a house showing structural layers',
    'An axonometric drawing of a courtyard house with landscape',
    'An isometric view of a retail space with customer flow paths',
  ],
  '3d_model': [
    'A 3D model of a minimalist coffee table with organic curves',
    'A 3D architectural model of a two-story residence with cantilever',
    'A 3D model of a modular shelving system with varied configurations',
    'A 3D model of a contemporary chair with sculpted form',
    'A 3D rendering of a pavilion structure with translucent panels',
  ],
  movement_flow: [
    'A circulation diagram for an open-plan office with primary and secondary routes',
    'A residential movement flow showing public-to-private zone transitions',
    'A retail space flow diagram with customer journey paths highlighted',
    'A gallery circulation plan with sequential exhibition flow',
    'A restaurant flow diagram showing front-of-house and back-of-house',
  ],
  material: [
    'A material board featuring natural oak, linen, and brushed brass',
    'A material palette of concrete, blackened steel, and warm leather',
    'A selection of sustainable materials: reclaimed wood, recycled glass, natural stone',
    'A luxurious material board with marble, velvet, and polished chrome',
    'A textured material palette with terrazzo, bouclé, and matte ceramics',
    'A coastal-inspired material board with whitewashed wood, rope, and sea glass',
  ],
  furniture: [
    'A living room furniture arrangement with conversational seating layout',
    'A dining room setup with statement table and mixed seating',
    'A bedroom furniture layout with reading area and storage integration',
    'A home office arrangement with ergonomic desk and lounge corner',
    'A compact apartment furniture plan with multifunctional pieces',
  ],
};

function getCategoryPrompt(category: Category): string {
  const variants = CATEGORY_PROMPT_VARIANTS[category];
  return variants[Math.floor(Math.random() * variants.length)];
}

function buildCategorySpecificPrompt(category: Category, basePrompt: string): string {
  switch (category) {
    case 'rendering':
      return `Create a photorealistic architectural rendering: ${basePrompt}. High quality, professional photography style, detailed textures and lighting.`;

    case 'floor_layout':
      return `Create a clean, professional top-down floor plan layout: ${basePrompt}. Include room labels, dimensions, and furniture placement. Architectural drawing style with clear line work.`;

    case 'color_palette':
      return `Create a design mood board featuring a cohesive color palette: ${basePrompt}. Show the palette applied to an interior space with swatches visible. Professional design presentation.`;

    case 'axonometric':
      return `Create an axonometric/isometric architectural drawing: ${basePrompt}. Clean line work, subtle shading, architectural illustration style. Show spatial relationships clearly.`;

    case '3d_model':
      return `Create a 3D visualization: ${basePrompt}. Clean 3D render suitable for interactive viewing. Show form, materials, and spatial qualities clearly.`;

    case 'movement_flow':
      return `Create a circulation and movement flow diagram: ${basePrompt}. Show primary and secondary circulation paths with arrows and zones. Architectural diagram style with color-coded flows.`;

    case 'material':
      return `Create a material sample board: ${basePrompt}. Show material textures, finishes, and how they work together. Close-up detail shots with labels. Professional material presentation.`;

    case 'furniture':
      return `Create a furniture layout visualization: ${basePrompt}. Highlight furniture pieces, their arrangement, and spatial relationships. Show scale and proportion.`;

    default:
      return `Create a design visualization: ${basePrompt}. Professional quality.`;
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

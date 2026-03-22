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

const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour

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

const RoomMetadataSchema = z.object({
  roomType: z.string().optional(),
  dimensions: z.string().optional(),
  existingFeatures: z.array(z.string()).optional(),
  budget: z.string().optional(),
});

const RequestSchema = z.object({
  prompt: z.string().min(1).max(2000),
  category: z.enum([
    'rendering',
    'floor_layout',
    'color_palette',
    'axonometric',
    '3d_model',
    'movement_flow',
    'material',
    'furniture',
  ]),
  style: z.string().min(1).max(200),
  projectType: z.enum(['interior', 'architecture', 'landscape', 'product']),
  viewType: z.string().min(1).max(100),
  tasteProfile: TasteProfileSchema,
  floorPlanUrl: z.string().url().optional(),
  roomMetadata: RoomMetadataSchema.optional(),
  projectId: z.string().uuid(),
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

function buildTasteConditioningPrompt(profile: TasteProfile): string {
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

  // Color preferences
  const positiveColors = getTopDimensions(profile.color_preferences ?? {}, 3, true);
  if (positiveColors.length > 0) {
    parts.push(`Color palette: ${positiveColors.join(', ')}`);
  }

  // Material preferences
  const positiveMaterials = getTopDimensions(profile.material_preferences ?? {}, 3, true);
  if (positiveMaterials.length > 0) {
    parts.push(`Preferred materials: ${positiveMaterials.join(', ')}`);
  }

  // Spatial preferences
  const positiveSpatial = getTopDimensions(profile.spatial_preferences ?? {}, 3, true);
  if (positiveSpatial.length > 0) {
    parts.push(`Spatial qualities: ${positiveSpatial.join(', ')}`);
  }

  // Layout preferences
  const positiveLayout = getTopDimensions(profile.layout_preferences ?? {}, 3, true);
  if (positiveLayout.length > 0) {
    parts.push(`Layout preferences: ${positiveLayout.join(', ')}`);
  }

  // Furniture preferences
  const positiveFurniture = getTopDimensions(profile.furniture_preferences ?? {}, 3, true);
  if (positiveFurniture.length > 0) {
    parts.push(`Furniture style: ${positiveFurniture.join(', ')}`);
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
  // Higher confidence = less exploration
  const explorationProbability = 1 - (confidence ?? 0);

  if (Math.random() > explorationProbability) {
    return '';
  }

  const randomStyle =
    EXPLORATION_STYLES[Math.floor(Math.random() * EXPLORATION_STYLES.length)];
  return `With a subtle hint of ${randomStyle} influence`;
}

// ─── Category-Specific Prompt Templates ────────────────────────────────────

function getCategoryPrompt(
  category: string,
  basePrompt: string,
  viewType: string,
): string {
  switch (category) {
    case 'rendering':
      return `Create a photorealistic architectural rendering: ${basePrompt}. View type: ${viewType}. High quality, professional photography style, detailed textures and lighting.`;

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
      return `Create a furniture layout visualization: ${basePrompt}. View type: ${viewType}. Highlight furniture pieces, their arrangement, and spatial relationships. Show scale and proportion.`;

    default:
      return `Create a design visualization: ${basePrompt}. View type: ${viewType}. Professional quality.`;
  }
}

// ─── Discipline-Specific Prompt Modifiers ──────────────────────────────────

function getDisciplineModifier(projectType: string): string {
  switch (projectType) {
    case 'interior':
      return 'Interior design focus: emphasize materials, finishes, furniture, lighting, and spatial atmosphere. Residential or commercial interior space.';

    case 'architecture':
      return 'Architectural design focus: emphasize building form, structure, facade, spatial volume, and relationship to context. Show architectural qualities.';

    case 'landscape':
      return 'Landscape design focus: emphasize planting, hardscape, water features, outdoor spaces, and natural elements. Show landscape architecture qualities.';

    case 'product':
      return 'Product/industrial design focus: emphasize form, materiality, craftsmanship, and detail. Show the object in context with attention to ergonomics and aesthetics.';

    default:
      return '';
  }
}

// ─── Build Final Prompt ────────────────────────────────────────────────────

function buildFinalPrompt(
  prompt: string,
  category: string,
  style: string,
  projectType: string,
  viewType: string,
  tasteProfile: TasteProfile,
  floorPlanUrl?: string,
  roomMetadata?: z.infer<typeof RoomMetadataSchema>,
): string {
  const parts: string[] = [];

  // Category-specific base prompt
  parts.push(getCategoryPrompt(category, prompt, viewType));

  // Style
  parts.push(`Design style: ${style}.`);

  // Discipline modifier
  const disciplineModifier = getDisciplineModifier(projectType);
  if (disciplineModifier) {
    parts.push(disciplineModifier);
  }

  // Taste conditioning
  const tasteConditioning = buildTasteConditioningPrompt(tasteProfile);
  if (tasteConditioning) {
    parts.push(tasteConditioning);
  }

  // Exploration noise
  const noise = getExplorationNoise(tasteProfile.confidence ?? 0);
  if (noise) {
    parts.push(noise);
  }

  // Room metadata
  if (roomMetadata) {
    if (roomMetadata.roomType) {
      parts.push(`Room type: ${roomMetadata.roomType}`);
    }
    if (roomMetadata.dimensions) {
      parts.push(`Room dimensions: ${roomMetadata.dimensions}`);
    }
    if (roomMetadata.existingFeatures && roomMetadata.existingFeatures.length > 0) {
      parts.push(`Existing features: ${roomMetadata.existingFeatures.join(', ')}`);
    }
  }

  // Floor plan reference
  if (floorPlanUrl) {
    parts.push('Base the design on the provided floor plan layout.');
  }

  return parts.join('\n\n');
}

// ─── Gemini API Call ───────────────────────────────────────────────────────

interface GeminiImageResponse {
  imageUrl: string;
  mimeType: string;
  imageBytes: Uint8Array;
}

async function generateImageWithGemini(
  prompt: string,
  apiKey: string,
): Promise<GeminiImageResponse> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${apiKey}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: prompt,
            },
          ],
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

  // Extract image from response
  const candidates = data.candidates;
  if (!candidates || candidates.length === 0) {
    throw new Error('No candidates returned from Gemini');
  }

  const parts = candidates[0].content?.parts;
  if (!parts || parts.length === 0) {
    throw new Error('No parts returned from Gemini');
  }

  // Find the inline_data part with the image
  for (const part of parts) {
    if (part.inlineData) {
      const base64Data = part.inlineData.data;
      const mimeType = part.inlineData.mimeType || 'image/png';
      const binaryString = atob(base64Data);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      return { imageUrl: '', mimeType, imageBytes: bytes };
    }
  }

  throw new Error('No image data found in Gemini response');
}

// ─── Compute Alignment Score ───────────────────────────────────────────────

function computeAlignmentScore(
  prompt: string,
  style: string,
  tasteProfile: TasteProfile,
): number {
  const styleVector = tasteProfile.style_vector ?? {};
  const styleLower = style.toLowerCase().replace(/\s+/g, '_');

  // Check if the style aligns with positive preferences
  const styleScore = styleVector[styleLower] ?? 0;

  // Check prompt keywords against conversation keywords
  const keywords = tasteProfile.conversation_keywords ?? [];
  const promptLower = prompt.toLowerCase();
  const keywordMatches = keywords.filter((kw) =>
    promptLower.includes(kw.toLowerCase()),
  ).length;
  const keywordScore = keywords.length > 0 ? keywordMatches / keywords.length : 0;

  // Weighted combination: style alignment + keyword relevance
  const score = 0.6 * ((styleScore + 1) / 2) + 0.4 * keywordScore;
  return Math.min(1.0, Math.max(0, score));
}

// ─── Edge Function Handler ─────────────────────────────────────────────────

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Verify JWT
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, error: 'Missing authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY') ?? '';

    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'Gemini API key not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Create authenticated client to verify JWT and get user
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

    const {
      prompt,
      category,
      style,
      projectType,
      viewType,
      tasteProfile,
      floorPlanUrl,
      roomMetadata,
      projectId,
    } = parseResult.data;

    // Use service role client for DB operations
    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

    // ─── Rate Limiting: 20 renders per hour per user ─────────────────────

    const oneHourAgo = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();

    const { count: recentRenderCount, error: countError } = await adminClient
      .from('renders')
      .select('id', { count: 'exact', head: true })
      .eq('project_id', projectId)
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

    // Verify project belongs to user
    const { data: project, error: projectError } = await adminClient
      .from('projects')
      .select('id, user_id')
      .eq('id', projectId)
      .single();

    if (projectError || !project) {
      return new Response(
        JSON.stringify({ success: false, error: 'Project not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (project.user_id !== user.id) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized: project does not belong to user' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Check rate limit across all user projects
    const { count: userRenderCount, error: userCountError } = await adminClient
      .from('renders')
      .select('id', { count: 'exact', head: true })
      .in(
        'project_id',
        (
          await adminClient.from('projects').select('id').eq('user_id', user.id)
        ).data?.map((p: { id: string }) => p.id) ?? [],
      )
      .gte('created_at', oneHourAgo);

    if (userCountError) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Failed to check user rate limit: ${userCountError.message}`,
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if ((userRenderCount ?? 0) >= RATE_LIMIT_MAX) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Rate limit exceeded: maximum ${RATE_LIMIT_MAX} renders per hour. Try again later.`,
        }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ─── Build the generation prompt ─────────────────────────────────────

    // Sanitize user prompt: strip markdown, limit length, escape
    const sanitizedPrompt = prompt
      .replace(/[#*_~`>|]/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .slice(0, 2000)
      .trim();

    const finalPrompt = buildFinalPrompt(
      sanitizedPrompt,
      category,
      style,
      projectType,
      viewType,
      tasteProfile,
      floorPlanUrl,
      roomMetadata,
    );

    // ─── Generate image with Gemini ──────────────────────────────────────

    const geminiResult = await generateImageWithGemini(finalPrompt, geminiApiKey);

    // ─── Upload to Supabase Storage ──────────────────────────────────────

    const fileName = `${crypto.randomUUID()}.png`;
    const storagePath = `project-assets/${user.id}/${projectId}/${fileName}`;

    const { error: uploadError } = await adminClient.storage
      .from('renders')
      .upload(storagePath, geminiResult.imageBytes, {
        contentType: geminiResult.mimeType,
        upsert: false,
      });

    if (uploadError) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Failed to upload image: ${uploadError.message}`,
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Get public URL
    const {
      data: { publicUrl },
    } = adminClient.storage.from('renders').getPublicUrl(storagePath);

    // ─── Compute alignment score ─────────────────────────────────────────

    const alignmentScore = computeAlignmentScore(sanitizedPrompt, style, tasteProfile);

    // ─── Insert into renders table ───────────────────────────────────────

    const { data: render, error: insertError } = await adminClient
      .from('renders')
      .insert({
        project_id: projectId,
        image_url: publicUrl,
        category,
        style,
        view_type: viewType,
        prompt: finalPrompt,
        floor_plan_url: floorPlanUrl ?? null,
        alignment_score: alignmentScore,
      })
      .select('id, image_url, category, style, view_type, alignment_score, created_at')
      .single();

    if (insertError) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Failed to save render: ${insertError.message}`,
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          render,
          remaining_renders: RATE_LIMIT_MAX - ((userRenderCount ?? 0) + 1),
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

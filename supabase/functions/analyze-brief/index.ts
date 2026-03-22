import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import { z } from 'https://esm.sh/zod@3.22.4';

// ─── CORS Headers ──────────────────────────────────────────────────────────

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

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

const RequestSchema = z.object({
  briefText: z.string().min(1).max(2000),
  projectType: z.enum(['interior', 'architecture', 'landscape', 'product']),
  tasteProfile: TasteProfileSchema.optional(),
  projectId: z.string().uuid(),
});

// ─── Response Schema ─────────────────────────────────────────────────────────

const BriefAnalysisSchema = z.object({
  style: z.string(),
  colorPalette: z.array(z.string()),
  roomType: z.string(),
  budgetRange: z.string(),
  keyRequirements: z.array(z.string()),
  executionPlan: z.array(z.string()),
});

type BriefAnalysis = z.infer<typeof BriefAnalysisSchema>;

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

function buildTasteContext(profile: TasteProfile): string {
  const parts: string[] = [];

  const positiveStyles = getTopDimensions(profile.style_vector ?? {}, 5, true);
  if (positiveStyles.length > 0) {
    parts.push(`Preferred styles: ${positiveStyles.join(', ')}`);
  }

  const negativeStyles = getTopDimensions(profile.style_vector ?? {}, 3, false);
  if (negativeStyles.length > 0) {
    parts.push(`Styles to avoid: ${negativeStyles.join(', ')}`);
  }

  const positiveColors = getTopDimensions(profile.color_preferences ?? {}, 3, true);
  if (positiveColors.length > 0) {
    parts.push(`Color preferences: ${positiveColors.join(', ')}`);
  }

  const positiveMaterials = getTopDimensions(profile.material_preferences ?? {}, 3, true);
  if (positiveMaterials.length > 0) {
    parts.push(`Material preferences: ${positiveMaterials.join(', ')}`);
  }

  const positiveSpatial = getTopDimensions(profile.spatial_preferences ?? {}, 3, true);
  if (positiveSpatial.length > 0) {
    parts.push(`Spatial preferences: ${positiveSpatial.join(', ')}`);
  }

  const keywords = profile.conversation_keywords ?? [];
  if (keywords.length > 0) {
    parts.push(`Key themes from conversations: ${keywords.slice(0, 5).join(', ')}`);
  }

  return parts.length > 0 ? `\n\nUser's taste profile context:\n${parts.join('\n')}` : '';
}

// ─── Sanitize User Input ───────────────────────────────────────────────────

function sanitizeText(text: string): string {
  return text
    .replace(/[#*_~`>|]/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .slice(0, 2000)
    .trim();
}

// ─── GPT-4.1-mini API Call ─────────────────────────────────────────────────

async function callGPT4Mini(
  systemPrompt: string,
  userPrompt: string,
  apiKey: string,
): Promise<string> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4.1-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errorBody}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('No content returned from GPT-4.1-mini');
  }

  return content;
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
    const openaiApiKey = Deno.env.get('OPENAI_API_KEY') ?? '';

    if (!openaiApiKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'OpenAI API key not configured' }),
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

    const { briefText, projectType, tasteProfile, projectId } = parseResult.data;

    // Verify project belongs to user
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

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

    // Sanitize the brief text
    const sanitizedBrief = sanitizeText(briefText);

    // Build taste context string
    const tasteContext = tasteProfile ? buildTasteContext(tasteProfile) : '';

    // Build the system prompt
    const systemPrompt = `You are an expert ${projectType} design consultant analyzing a design brief.
Return a JSON object with exactly these fields:
- "style": A single primary design style (e.g., "mid-century modern", "minimalist", "industrial", "scandinavian")
- "colorPalette": An array of 5-7 color names or hex codes that suit the brief
- "roomType": The type of space described (e.g., "living room", "open office", "garden", "product")
- "budgetRange": Estimated budget range (e.g., "moderate ($10k-25k)", "high ($50k-100k)")
- "keyRequirements": An array of 3-7 key requirements extracted from the brief
- "executionPlan": An array of 5-8 ordered execution steps to realize this design

Consider the user's known taste preferences when making recommendations.
Be specific and actionable. Match the discipline: ${projectType} design.`;

    const userPrompt = `Analyze this design brief and provide recommendations:

"${sanitizedBrief}"${tasteContext}`;

    // Call GPT-4.1-mini
    const responseContent = await callGPT4Mini(systemPrompt, userPrompt, openaiApiKey);

    // Parse and validate the response
    let analysis: BriefAnalysis;
    try {
      const parsed = JSON.parse(responseContent);
      const validationResult = BriefAnalysisSchema.safeParse(parsed);
      if (!validationResult.success) {
        // Try to extract what we can with defaults
        analysis = {
          style: parsed.style ?? 'contemporary',
          colorPalette: Array.isArray(parsed.colorPalette) ? parsed.colorPalette : [],
          roomType: parsed.roomType ?? 'general space',
          budgetRange: parsed.budgetRange ?? 'not specified',
          keyRequirements: Array.isArray(parsed.keyRequirements) ? parsed.keyRequirements : [],
          executionPlan: Array.isArray(parsed.executionPlan) ? parsed.executionPlan : [],
        };
      } else {
        analysis = validationResult.data;
      }
    } catch {
      throw new Error('Failed to parse GPT-4.1-mini response as JSON');
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: analysis,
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

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import { z } from 'https://esm.sh/zod@3.22.4';
import { corsHeaders, jsonHeaders } from '../_shared/cors.ts';
import { checkRateLimit } from '../_shared/rate-limit.ts';

// ─── Constants ──────────────────────────────────────────────────────────────

const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour

// ─── Zod Schemas ───────────────────────────────────────────────────────────

const RequestSchema = z.object({
  imageUrl: z.string().url(),
  projectId: z.string().uuid().optional(),
  annotations: z.array(z.string()).optional().default([]),
});

const ImageAnalysisSchema = z.object({
  dominant_colors: z.array(z.string()),
  materials: z.array(z.string()),
  style_keywords: z.array(z.string()),
  spatial_qualities: z.array(z.string()),
  furniture_style: z.string(),
  lighting_mood: z.string(),
});

type ImageAnalysis = z.infer<typeof ImageAnalysisSchema>;

// ─── GPT-4.1-mini Vision API Call ──────────────────────────────────────────

async function analyzeImageWithVision(
  imageUrl: string,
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
        {
          role: 'system',
          content: `You are an expert design analyst. Analyze the provided image and extract design attributes.
Return a JSON object with exactly these fields:
- "dominant_colors": Array of 3-6 dominant color names (e.g., "warm beige", "charcoal grey", "sage green")
- "materials": Array of 3-6 visible materials (e.g., "natural oak", "brushed brass", "white marble", "linen")
- "style_keywords": Array of 3-5 design style keywords (e.g., "minimalist", "scandinavian", "wabi-sabi", "biophilic")
- "spatial_qualities": Array of 2-4 spatial characteristics (e.g., "open plan", "high ceilings", "natural light", "cozy intimate")
- "furniture_style": A single phrase describing the furniture style (e.g., "mid-century modern with organic shapes")
- "lighting_mood": A single phrase describing the lighting atmosphere (e.g., "warm ambient with natural daylight accents")

Be specific and precise in your analysis. Focus on design-relevant attributes.`,
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Analyze this design reference image and extract the design attributes as JSON.',
            },
            {
              type: 'image_url',
              image_url: {
                url: imageUrl,
                detail: 'high',
              },
            },
          ],
        },
      ],
      temperature: 0.3,
      response_format: { type: 'json_object' },
      max_tokens: 1000,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errorBody}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('No content returned from GPT-4.1-mini vision');
  }

  return content;
}

// ─── Compute CLIP Embedding ────────────────────────────────────────────────

async function computeClipEmbedding(
  imageUrl: string,
  apiKey: string,
): Promise<number[]> {
  // Use OpenAI's embedding API as a CLIP-compatible embedding source
  // For production, a dedicated CLIP endpoint would be used
  // Here we use a text description of the image to generate a 512-dim embedding
  // by first analyzing the image, then embedding the analysis text

  // Analyze image briefly for embedding text
  const analysisResponse = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4.1-mini',
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Describe this image in detail for design embedding purposes. Focus on visual elements, colors, materials, style, spatial qualities, and mood. Keep it under 200 words.',
            },
            {
              type: 'image_url',
              image_url: { url: imageUrl, detail: 'low' },
            },
          ],
        },
      ],
      temperature: 0.1,
      max_tokens: 300,
    }),
  });

  if (!analysisResponse.ok) {
    throw new Error(`Failed to analyze image for embedding: ${analysisResponse.status}`);
  }

  const analysisData = await analysisResponse.json();
  const description = analysisData.choices?.[0]?.message?.content ?? '';

  // Generate embedding from the text description
  const embeddingResponse = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'text-embedding-3-small',
      input: description,
      dimensions: 512,
    }),
  });

  if (!embeddingResponse.ok) {
    const errorBody = await embeddingResponse.text();
    throw new Error(`OpenAI Embedding API error (${embeddingResponse.status}): ${errorBody}`);
  }

  const embeddingData = await embeddingResponse.json();
  const embedding = embeddingData.data?.[0]?.embedding;

  if (!embedding || !Array.isArray(embedding)) {
    throw new Error('No embedding returned from OpenAI');
  }

  return embedding;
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

    const { imageUrl, projectId, annotations } = parseResult.data;

    // Verify project belongs to user if projectId is provided
    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

    if (projectId) {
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
    }

    // ─── Rate Limiting: 10 reference analyses per hour per user ──────
    const rateCheck = await checkRateLimit(adminClient, {
      table: 'reference_images',
      userColumn: 'user_id',
      userId: user.id,
      windowMs: RATE_LIMIT_WINDOW_MS,
      maxRequests: RATE_LIMIT_MAX,
    });

    if (!rateCheck.allowed) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Rate limit exceeded: maximum ${RATE_LIMIT_MAX} reference analyses per hour. Try again later.`,
        }),
        { status: 429, headers: jsonHeaders() },
      );
    }

    // Run image analysis and CLIP embedding computation in parallel
    const [analysisContent, clipEmbedding] = await Promise.all([
      analyzeImageWithVision(imageUrl, openaiApiKey),
      computeClipEmbedding(imageUrl, openaiApiKey),
    ]);

    // Parse and validate the analysis response
    let analysis: ImageAnalysis;
    try {
      const parsed = JSON.parse(analysisContent);
      const validationResult = ImageAnalysisSchema.safeParse(parsed);
      if (!validationResult.success) {
        // Fallback with defaults for any missing fields
        analysis = {
          dominant_colors: Array.isArray(parsed.dominant_colors) ? parsed.dominant_colors : [],
          materials: Array.isArray(parsed.materials) ? parsed.materials : [],
          style_keywords: Array.isArray(parsed.style_keywords) ? parsed.style_keywords : [],
          spatial_qualities: Array.isArray(parsed.spatial_qualities) ? parsed.spatial_qualities : [],
          furniture_style: typeof parsed.furniture_style === 'string' ? parsed.furniture_style : 'not identified',
          lighting_mood: typeof parsed.lighting_mood === 'string' ? parsed.lighting_mood : 'not identified',
        };
      } else {
        analysis = validationResult.data;
      }
    } catch {
      throw new Error('Failed to parse GPT-4.1-mini vision response as JSON');
    }

    // Insert into reference_images table
    const { data: referenceImage, error: insertError } = await adminClient
      .from('reference_images')
      .insert({
        user_id: user.id,
        project_id: projectId ?? null,
        image_url: imageUrl,
        clip_embedding: JSON.stringify(clipEmbedding),
        analysis,
        annotations,
      })
      .select('id, image_url, analysis, annotations, created_at')
      .single();

    if (insertError) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Failed to save reference image: ${insertError.message}`,
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Append the reference image ID to the taste profile's reference_image_ids array
    if (referenceImage) {
      const { data: profileData } = await adminClient
        .from('profiles')
        .select('taste_profile')
        .eq('user_id', user.id)
        .single();

      if (profileData?.taste_profile) {
        const tasteProfile = profileData.taste_profile as Record<string, unknown>;
        const existingIds = Array.isArray(tasteProfile.reference_image_ids)
          ? tasteProfile.reference_image_ids as string[]
          : [];
        tasteProfile.reference_image_ids = [...existingIds, referenceImage.id];

        await adminClient
          .from('profiles')
          .update({ taste_profile: tasteProfile })
          .eq('user_id', user.id);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          referenceImage,
          analysis,
          embeddingDimensions: clipEmbedding.length,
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

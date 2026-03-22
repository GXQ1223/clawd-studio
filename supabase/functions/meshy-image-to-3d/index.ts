import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import { z } from 'https://esm.sh/zod@3.22.4';
import { corsHeaders, jsonHeaders } from '../_shared/cors.ts';
import { checkRateLimit } from '../_shared/rate-limit.ts';

// ─── Constants ──────────────────────────────────────────────────────────────

const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour

// ─── Schema ─────────────────────────────────────────────────────────────────

const RequestSchema = z.object({
  projectId: z.string().uuid(),
  imageUrl: z.string().url(),
});

// ─── Handler ────────────────────────────────────────────────────────────────

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Verify JWT
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, error: 'Missing Authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const meshyApiKey = Deno.env.get('MESHY_API_KEY')!;

    // Verify the user
    const supabaseAuth = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!);
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabaseAuth.auth.getUser(token);

    if (authError || !user) {
      return new Response(
        JSON.stringify({ success: false, error: 'Invalid token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Parse and validate request
    const body = await req.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ success: false, error: parsed.error.message }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const { projectId, imageUrl } = parsed.data;

    // Verify project belongs to user
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { data: project } = await supabase
      .from('projects')
      .select('id')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single();

    if (!project) {
      return new Response(
        JSON.stringify({ success: false, error: 'Project not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ─── Rate Limiting: 10 3D generations per hour per user ────────
    const rateCheck = await checkRateLimit(supabase, {
      table: 'meshy_tasks',
      userColumn: 'project_id',
      userId: projectId,
      windowMs: RATE_LIMIT_WINDOW_MS,
      maxRequests: RATE_LIMIT_MAX,
    });

    if (!rateCheck.allowed) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Rate limit exceeded: maximum ${RATE_LIMIT_MAX} 3D generations per hour. Try again later.`,
        }),
        { status: 429, headers: jsonHeaders() },
      );
    }

    // Call Meshy API — Image to 3D
    const meshyResponse = await fetch('https://api.meshy.ai/v2/image-to-3d', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${meshyApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        image_url: imageUrl,
        enable_pbr: true,
      }),
    });

    if (!meshyResponse.ok) {
      const errBody = await meshyResponse.text();
      return new Response(
        JSON.stringify({ success: false, error: `Meshy API error: ${errBody}` }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const meshyResult = (await meshyResponse.json()) as { result: string };
    const meshyTaskId = meshyResult.result;

    // Insert task record
    const taskId = crypto.randomUUID();
    await supabase.from('meshy_tasks').insert({
      id: taskId,
      project_id: projectId,
      meshy_task_id: meshyTaskId,
      status: 'pending',
      input_image_url: imageUrl,
    });

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          taskId,
          meshyTaskId,
          status: 'pending',
        },
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return new Response(
      JSON.stringify({ success: false, error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import { z } from 'https://esm.sh/zod@3.22.4';

// ─── CORS ───────────────────────────────────────────────────────────────────

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// ─── Schema ─────────────────────────────────────────────────────────────────

const RequestSchema = z.object({
  taskId: z.string().uuid(),
});

// ─── Meshy Status Mapping ───────────────────────────────────────────────────

function mapMeshyStatus(meshyStatus: string): 'pending' | 'processing' | 'completed' | 'failed' {
  switch (meshyStatus) {
    case 'SUCCEEDED':
      return 'completed';
    case 'FAILED':
    case 'EXPIRED':
      return 'failed';
    case 'IN_PROGRESS':
      return 'processing';
    default:
      return 'pending';
  }
}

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

    const supabaseAuth = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!);
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabaseAuth.auth.getUser(token);

    if (authError || !user) {
      return new Response(
        JSON.stringify({ success: false, error: 'Invalid token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Parse request
    const body = await req.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ success: false, error: parsed.error.message }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const { taskId } = parsed.data;

    // Load task from DB
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { data: task, error: taskError } = await supabase
      .from('meshy_tasks')
      .select('*')
      .eq('id', taskId)
      .single();

    if (taskError || !task) {
      return new Response(
        JSON.stringify({ success: false, error: 'Task not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Verify task belongs to user's project
    const { data: project } = await supabase
      .from('projects')
      .select('id')
      .eq('id', task.project_id)
      .eq('user_id', user.id)
      .single();

    if (!project) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // If already completed or failed, return cached status
    if (task.status === 'completed' || task.status === 'failed') {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            taskId: task.id,
            status: task.status,
            modelUrl: task.model_url,
            thumbnailUrl: task.thumbnail_url,
            progress: task.status === 'completed' ? 100 : 0,
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Poll Meshy API
    const meshyResponse = await fetch(
      `https://api.meshy.ai/v2/image-to-3d/${task.meshy_task_id}`,
      {
        headers: { Authorization: `Bearer ${meshyApiKey}` },
      },
    );

    if (!meshyResponse.ok) {
      const errBody = await meshyResponse.text();
      return new Response(
        JSON.stringify({ success: false, error: `Meshy API error: ${errBody}` }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const meshyData = (await meshyResponse.json()) as {
      status: string;
      model_urls?: { glb?: string };
      thumbnail_url?: string;
      progress?: number;
    };

    const newStatus = mapMeshyStatus(meshyData.status);
    const modelUrl = meshyData.model_urls?.glb ?? null;
    const thumbnailUrl = meshyData.thumbnail_url ?? null;
    const progress = meshyData.progress ?? 0;

    // Update task in DB
    const updateData: Record<string, unknown> = { status: newStatus };
    if (modelUrl) updateData['model_url'] = modelUrl;
    if (thumbnailUrl) updateData['thumbnail_url'] = thumbnailUrl;
    if (newStatus === 'completed' || newStatus === 'failed') {
      updateData['completed_at'] = new Date().toISOString();
    }

    await supabase.from('meshy_tasks').update(updateData).eq('id', taskId);

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          taskId: task.id,
          status: newStatus,
          modelUrl,
          thumbnailUrl,
          progress,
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

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

// ─── CORS Headers ──────────────────────────────────────────────────────────

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// ─── Constants ─────────────────────────────────────────────────────────────

/** Users who swiped within the last 24 hours are considered active */
const ACTIVE_WINDOW_HOURS = 24;

/** Minimum pending items before we trigger a refill */
const LOW_QUEUE_THRESHOLD = 5;

/** Number of items to generate per batch */
const BATCH_SIZE = 10;

// ─── Types ─────────────────────────────────────────────────────────────────

interface ActiveUser {
  user_id: string;
  taste_profile: Record<string, unknown>;
  unlocked_categories: string[];
  pending_count: number;
}

// ─── Main Handler ──────────────────────────────────────────────────────────

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // ─── Verify CRON_SECRET ──────────────────────────────────────────
    const cronSecret = Deno.env.get('CRON_SECRET') ?? '';
    const authHeader = req.headers.get('Authorization');

    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseServiceRoleKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'Service role key not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

    // ─── Find active users with low queue ────────────────────────────
    const cutoff = new Date(Date.now() - ACTIVE_WINDOW_HOURS * 60 * 60 * 1000).toISOString();

    // Get users who swiped recently
    const { data: recentSwipers, error: swipeError } = await adminClient
      .from('swipe_events')
      .select('user_id')
      .gte('created_at', cutoff);

    if (swipeError) {
      throw new Error(`Failed to query recent swipers: ${swipeError.message}`);
    }

    const activeUserIds = [...new Set((recentSwipers ?? []).map((s) => s.user_id))];

    if (activeUserIds.length === 0) {
      return new Response(
        JSON.stringify({ success: true, data: { message: 'No active users', processed: 0 } }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Get profiles for active users
    const { data: profiles, error: profileError } = await adminClient
      .from('profiles')
      .select('user_id, taste_profile, unlocked_categories')
      .in('user_id', activeUserIds);

    if (profileError) {
      throw new Error(`Failed to query profiles: ${profileError.message}`);
    }

    // Get pending queue counts per user
    const { data: pendingCounts, error: queueError } = await adminClient
      .from('swipe_queue')
      .select('user_id')
      .in('user_id', activeUserIds)
      .eq('status', 'pending');

    if (queueError) {
      throw new Error(`Failed to query pending queue: ${queueError.message}`);
    }

    // Count pending items per user
    const pendingByUser = new Map<string, number>();
    for (const item of pendingCounts ?? []) {
      pendingByUser.set(item.user_id, (pendingByUser.get(item.user_id) ?? 0) + 1);
    }

    // Build list of users needing refill
    const usersToRefill: ActiveUser[] = (profiles ?? [])
      .map((p) => ({
        user_id: p.user_id,
        taste_profile: (p.taste_profile ?? {}) as Record<string, unknown>,
        unlocked_categories: (p.unlocked_categories ?? ['rendering', 'color_palette']) as string[],
        pending_count: pendingByUser.get(p.user_id) ?? 0,
      }))
      .filter((u) => u.pending_count < LOW_QUEUE_THRESHOLD);

    if (usersToRefill.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          data: { message: 'All active users have sufficient queue', processed: 0 },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ─── Call generate-swipe-batch for each user ─────────────────────
    const results: Array<{ userId: string; success: boolean; error?: string }> = [];

    for (const user of usersToRefill) {
      try {
        const response = await fetch(`${supabaseUrl}/functions/v1/generate-swipe-batch`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cronSecret}`,
          },
          body: JSON.stringify({
            userId: user.user_id,
            tasteProfile: user.taste_profile,
            unlockedCategories: user.unlocked_categories,
            count: BATCH_SIZE,
          }),
        });

        const result = await response.json();
        results.push({
          userId: user.user_id,
          success: result.success ?? false,
          error: result.error,
        });
      } catch (err) {
        results.push({
          userId: user.user_id,
          success: false,
          error: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    }

    const successCount = results.filter((r) => r.success).length;

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          activeUsers: activeUserIds.length,
          usersRefilled: usersToRefill.length,
          successfulBatches: successCount,
          results,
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

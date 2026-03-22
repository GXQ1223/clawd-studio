import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import { z } from 'https://esm.sh/zod@3.22.4';

// ─── CORS Headers ──────────────────────────────────────────────────────────

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// ─── Request Schema ─────────────────────────────────────────────────────────

const RequestSchema = z.object({
  userId: z.string().uuid(),
});

// ─── Types ──────────────────────────────────────────────────────────────────

interface TasteProfile {
  confidence?: number;
  style_vector?: Record<string, number>;
  color_preferences?: Record<string, number>;
  material_preferences?: Record<string, number>;
  spatial_preferences?: Record<string, number>;
  layout_preferences?: Record<string, number>;
  furniture_preferences?: Record<string, number>;
  category_confidence?: Record<string, number>;
}

interface CategoryStats {
  category: string;
  totalSwipes: number;
  likes: number;
  dislikes: number;
  likeRate: number;
}

interface WeeklyReportData {
  totalSwipes: number;
  categoryStats: CategoryStats[];
  topCategory: string | null;
  designOfTheWeek: { imageUrl: string; category: string; prompt: string } | null;
  profileChanges: {
    dimension: string;
    type: string;
    oldValue: number;
    newValue: number;
    delta: number;
  }[];
  confidenceDelta: number;
  newBadges: string[];
  streakDays: number;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatReportMessage(report: WeeklyReportData): string {
  const lines: string[] = [];

  lines.push('**Weekly Taste Report**');
  lines.push('');

  // Swipe summary
  if (report.totalSwipes === 0) {
    lines.push("You didn't swipe this week. Let's get back to discovering your style!");
    return lines.join('\n');
  }

  lines.push(`You swiped **${report.totalSwipes} designs** this week.`);
  lines.push('');

  // Category breakdown
  if (report.categoryStats.length > 0) {
    lines.push('**By category:**');
    for (const stat of report.categoryStats) {
      const label = stat.category.replace(/_/g, ' ');
      lines.push(`- ${label}: ${stat.totalSwipes} swipes (${Math.round(stat.likeRate * 100)}% liked)`);
    }
    lines.push('');
  }

  // Top category
  if (report.topCategory) {
    const topLabel = report.topCategory.replace(/_/g, ' ');
    lines.push(`Your most active category was **${topLabel}**.`);
    lines.push('');
  }

  // Profile evolution
  if (report.profileChanges.length > 0) {
    lines.push('**Taste evolution:**');
    const topChanges = report.profileChanges.slice(0, 3);
    for (const change of topChanges) {
      const dimLabel = change.dimension.replace(/_/g, ' ');
      const direction = change.delta > 0 ? 'stronger' : 'weaker';
      const arrow = change.delta > 0 ? '↑' : '↓';
      lines.push(`- ${dimLabel} grew ${direction} ${arrow} (${change.delta > 0 ? '+' : ''}${(change.delta * 100).toFixed(0)}%)`);
    }
    lines.push('');
  }

  // Confidence
  if (report.confidenceDelta !== 0) {
    const dir = report.confidenceDelta > 0 ? 'up' : 'down';
    lines.push(`Your taste confidence is ${dir} ${Math.abs(Math.round(report.confidenceDelta * 100))}% this week.`);
    lines.push('');
  }

  // Badges
  if (report.newBadges.length > 0) {
    lines.push(`**New badges earned:** ${report.newBadges.join(', ')}`);
    lines.push('');
  }

  // Streak
  if (report.streakDays > 0) {
    lines.push(`Current streak: **${report.streakDays} days**. Keep it up!`);
    lines.push('');
  }

  // Design of the Week
  if (report.designOfTheWeek) {
    const label = report.designOfTheWeek.category.replace(/_/g, ' ');
    lines.push(`**Design of the Week** (${label}): The one that caught your eye the most.`);
  }

  return lines.join('\n');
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

    let body: z.infer<typeof RequestSchema> | null = null;
    try {
      const rawBody = await req.json();
      body = RequestSchema.parse(rawBody);
    } catch {
      // If no body, generate for all users (cron mode)
    }

    // ─── Get users to generate reports for ─────────────────────────
    let userIds: string[];

    if (body) {
      userIds = [body.userId];
    } else {
      const { data: profiles, error } = await adminClient
        .from('profiles')
        .select('user_id')
        .gt('swipe_count', 0);

      if (error) throw new Error(`Failed to query profiles: ${error.message}`);
      userIds = (profiles ?? []).map((p) => p.user_id);
    }

    if (userIds.length === 0) {
      return new Response(
        JSON.stringify({ success: true, data: { message: 'No users to report', processed: 0 } }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ─── Date range: last 7 days ─────────────────────────────────────
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const weekAgoISO = weekAgo.toISOString();

    const results: Array<{ userId: string; success: boolean; error?: string }> = [];

    for (const userId of userIds) {
      try {
        // ─── Fetch user profile ────────────────────────────────────
        const { data: profile } = await adminClient
          .from('profiles')
          .select('taste_profile, swipe_count, streak_count, badges')
          .eq('user_id', userId)
          .single();

        if (!profile) {
          results.push({ userId, success: false, error: 'No profile found' });
          continue;
        }

        const tasteProfile = (profile.taste_profile ?? {}) as TasteProfile;

        // ─── Fetch swipe events from last 7 days ───────────────────
        const { data: swipeEvents } = await adminClient
          .from('swipe_events')
          .select('category, direction, created_at, image_id')
          .eq('user_id', userId)
          .gte('created_at', weekAgoISO)
          .order('created_at', { ascending: false });

        const events = swipeEvents ?? [];

        // ─── Compute category stats ────────────────────────────────
        const catMap = new Map<string, { total: number; likes: number }>();
        for (const ev of events) {
          const cat = ev.category ?? 'rendering';
          const existing = catMap.get(cat) ?? { total: 0, likes: 0 };
          existing.total += 1;
          if (ev.direction === 'right') existing.likes += 1;
          catMap.set(cat, existing);
        }

        const categoryStats: CategoryStats[] = [...catMap.entries()]
          .map(([category, stats]) => ({
            category,
            totalSwipes: stats.total,
            likes: stats.likes,
            dislikes: stats.total - stats.likes,
            likeRate: stats.total > 0 ? stats.likes / stats.total : 0,
          }))
          .sort((a, b) => b.totalSwipes - a.totalSwipes);

        const topCategory = categoryStats.length > 0 ? categoryStats[0].category : null;

        // ─── Design of the Week: most recent right-swiped image ────
        let designOfTheWeek: WeeklyReportData['designOfTheWeek'] = null;
        const likedEvent = events.find((e) => e.direction === 'right');
        if (likedEvent?.image_id) {
          const { data: queueItem } = await adminClient
            .from('swipe_queue')
            .select('image_url, category, prompt')
            .eq('id', likedEvent.image_id)
            .single();

          if (queueItem) {
            designOfTheWeek = {
              imageUrl: queueItem.image_url ?? '',
              category: queueItem.category ?? 'rendering',
              prompt: queueItem.prompt ?? '',
            };
          }
        }

        // ─── Profile changes: compare to last snapshot ─────────────
        const { data: lastSnapshot } = await adminClient
          .from('taste_profile_history')
          .select('taste_profile')
          .eq('user_id', userId)
          .order('snapshot_date', { ascending: false })
          .limit(1)
          .single();

        const profileChanges: WeeklyReportData['profileChanges'] = [];
        let confidenceDelta = 0;

        if (lastSnapshot) {
          const oldProfile = (lastSnapshot.taste_profile ?? {}) as TasteProfile;
          const oldConfidence = oldProfile.confidence ?? 0;
          const newConfidence = tasteProfile.confidence ?? 0;
          confidenceDelta = newConfidence - oldConfidence;

          // Compare style dimensions
          const dimensionSources: Array<{ type: string; current: Record<string, number>; old: Record<string, number> }> = [
            { type: 'style', current: tasteProfile.style_vector ?? {}, old: oldProfile.style_vector ?? {} },
            { type: 'color', current: tasteProfile.color_preferences ?? {}, old: oldProfile.color_preferences ?? {} },
            { type: 'material', current: tasteProfile.material_preferences ?? {}, old: oldProfile.material_preferences ?? {} },
            { type: 'spatial', current: tasteProfile.spatial_preferences ?? {}, old: oldProfile.spatial_preferences ?? {} },
          ];

          for (const source of dimensionSources) {
            const allKeys = new Set([...Object.keys(source.current), ...Object.keys(source.old)]);
            for (const key of allKeys) {
              const newVal = source.current[key] ?? 0;
              const oldVal = source.old[key] ?? 0;
              const delta = newVal - oldVal;
              if (Math.abs(delta) >= 0.05) {
                profileChanges.push({
                  dimension: key,
                  type: source.type,
                  oldValue: oldVal,
                  newValue: newVal,
                  delta,
                });
              }
            }
          }

          // Sort by absolute delta descending
          profileChanges.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
        }

        // ─── New badges earned this week ───────────────────────────
        const { data: weekBadges } = await adminClient
          .from('user_achievements')
          .select('achievement_key')
          .eq('user_id', userId)
          .eq('achievement_type', 'badge')
          .gte('created_at', weekAgoISO);

        const newBadges = (weekBadges ?? []).map((b) => b.achievement_key);

        // ─── Build report ──────────────────────────────────────────
        const reportData: WeeklyReportData = {
          totalSwipes: events.length,
          categoryStats,
          topCategory,
          designOfTheWeek,
          profileChanges,
          confidenceDelta,
          newBadges,
          streakDays: profile.streak_count ?? 0,
        };

        const reportMessage = formatReportMessage(reportData);

        // ─── Save taste profile snapshot ───────────────────────────
        const today = new Date().toISOString().split('T')[0];
        await adminClient.from('taste_profile_history').upsert(
          {
            user_id: userId,
            taste_profile: tasteProfile,
            snapshot_date: today,
          },
          { onConflict: 'user_id,snapshot_date' },
        );

        // ─── Post report to chat ───────────────────────────────────
        const { data: userProjects } = await adminClient
          .from('projects')
          .select('id')
          .eq('user_id', userId)
          .order('updated_at', { ascending: false })
          .limit(1);

        if (!userProjects || userProjects.length === 0) {
          results.push({ userId, success: false, error: 'No projects found' });
          continue;
        }

        const projectId = userProjects[0].id;

        // Find or create session
        const { data: existingSessions } = await adminClient
          .from('agent_sessions')
          .select('id')
          .eq('project_id', projectId)
          .eq('status', 'active')
          .order('updated_at', { ascending: false })
          .limit(1);

        let sessionId: string;

        if (existingSessions && existingSessions.length > 0) {
          sessionId = existingSessions[0].id;
        } else {
          const { data: newSession, error: sessError } = await adminClient
            .from('agent_sessions')
            .insert({ project_id: projectId, session_type: 'weekly_report', status: 'active' })
            .select('id')
            .single();

          if (sessError || !newSession) {
            results.push({ userId, success: false, error: 'Failed to create session' });
            continue;
          }
          sessionId = newSession.id;
        }

        // Insert report message
        const { error: msgError } = await adminClient.from('agent_messages').insert({
          session_id: sessionId,
          role: 'assistant',
          content: reportMessage,
          message_type: 'system',
          metadata: {
            type: 'weekly_report',
            generated_by: 'generate-weekly-report',
            report_data: reportData,
          },
        });

        if (msgError) {
          results.push({ userId, success: false, error: msgError.message });
        } else {
          results.push({ userId, success: true });
        }
      } catch (err) {
        results.push({
          userId,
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
          totalUsers: userIds.length,
          reportsGenerated: successCount,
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

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

// ─── CORS Headers ──────────────────────────────────────────────────────────

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// ─── Streak Reminder Messages ──────────────────────────────────────────────

const STREAK_REMINDERS = [
  "Don't lose your {streak}-day streak! A quick swipe session keeps your design momentum going.",
  "You're on a {streak}-day roll! Swipe through a few designs to keep your streak alive.",
  '{streak} days and counting! Your taste profile is getting sharper with every swipe. Keep it going!',
  "Your {streak}-day streak is at risk! Just a few swipes and you'll keep your design DNA evolving.",
];

const MILESTONE_APPROACHING = [
  "You're just {remaining} days from your {milestone}-day milestone! Don't stop now.",
  'Almost at {milestone} days! Keep swiping to unlock your next reward.',
];

const MILESTONES = [3, 7, 14, 30, 60];

function getStreakReminder(streakCount: number): string {
  // Check if approaching a milestone
  for (const milestone of MILESTONES) {
    const remaining = milestone - streakCount;
    if (remaining > 0 && remaining <= 2) {
      const template =
        MILESTONE_APPROACHING[Math.floor(Math.random() * MILESTONE_APPROACHING.length)];
      return template
        .replace('{remaining}', String(remaining))
        .replace('{milestone}', String(milestone));
    }
  }

  // Regular streak reminder
  const template = STREAK_REMINDERS[Math.floor(Math.random() * STREAK_REMINDERS.length)];
  return template.replace(/{streak}/g, String(streakCount));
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

    // ─── Find users with active streaks who haven't swiped today ────
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

    // Get users with active streaks (streak_count > 0)
    const { data: streakUsers, error: profileError } = await adminClient
      .from('profiles')
      .select('user_id, streak_count, streak_last_date')
      .gt('streak_count', 0);

    if (profileError) {
      throw new Error(`Failed to query profiles: ${profileError.message}`);
    }

    if (!streakUsers || streakUsers.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          data: { message: 'No users with active streaks', processed: 0 },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Filter to users who haven't swiped today (streak_last_date != today)
    const atRiskUsers = streakUsers.filter((u) => {
      const lastDate = u.streak_last_date;
      // If they already swiped today, no reminder needed
      if (lastDate === today) return false;
      // Their streak is at risk — they need to swipe before midnight
      return true;
    });

    if (atRiskUsers.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          data: { message: 'All streak users already swiped today', processed: 0 },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ─── Post reminder messages ─────────────────────────────────────
    const results: Array<{ userId: string; success: boolean; streak: number; error?: string }> = [];

    for (const user of atRiskUsers) {
      try {
        const reminder = getStreakReminder(user.streak_count);

        // Find the user's most recent project
        const { data: userProjects } = await adminClient
          .from('projects')
          .select('id')
          .eq('user_id', user.user_id)
          .order('updated_at', { ascending: false })
          .limit(1);

        if (!userProjects || userProjects.length === 0) {
          results.push({
            userId: user.user_id,
            success: false,
            streak: user.streak_count,
            error: 'No projects found',
          });
          continue;
        }

        const projectId = userProjects[0].id;

        // Find or create an active session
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
            .insert({
              project_id: projectId,
              session_type: 'streak_reminder',
              status: 'active',
            })
            .select('id')
            .single();

          if (sessError || !newSession) {
            results.push({
              userId: user.user_id,
              success: false,
              streak: user.streak_count,
              error: 'Failed to create session',
            });
            continue;
          }
          sessionId = newSession.id;
        }

        // Insert the reminder message
        const { error: msgError } = await adminClient.from('agent_messages').insert({
          session_id: sessionId,
          role: 'assistant',
          content: reminder,
          message_type: 'system',
          metadata: {
            type: 'streak_reminder',
            streak_count: user.streak_count,
            generated_by: 'cron-streak-reminder',
          },
        });

        if (msgError) {
          results.push({
            userId: user.user_id,
            success: false,
            streak: user.streak_count,
            error: msgError.message,
          });
        } else {
          results.push({ userId: user.user_id, success: true, streak: user.streak_count });
        }
      } catch (err) {
        results.push({
          userId: user.user_id,
          success: false,
          streak: user.streak_count,
          error: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    }

    const successCount = results.filter((r) => r.success).length;

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          totalStreakUsers: streakUsers.length,
          atRiskUsers: atRiskUsers.length,
          remindersPosted: successCount,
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

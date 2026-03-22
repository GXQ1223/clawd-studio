import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

// ─── CORS Headers ──────────────────────────────────────────────────────────

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// ─── Constants ─────────────────────────────────────────────────────────────

/** Minimum days since last check-in before sending another */
const CHECK_IN_INTERVAL_DAYS = 3;

// ─── Check-In Question Templates ───────────────────────────────────────────

const LOW_CONFIDENCE_QUESTIONS = [
  "What's the most beautiful space you've been in recently? Tell me what made it special.",
  'Pick three words to describe your dream space — what comes to mind first?',
  'Do you lean more toward cozy and warm, or open and airy? Or somewhere in between?',
  "Is there a specific color that always catches your eye in design? I'd love to know.",
];

const HIGH_CONFIDENCE_QUESTIONS = [
  'Have you ever been surprised by a design you loved that felt outside your usual style?',
  'Is there a design rule you secretly love to break?',
  "If you could steal one room from any hotel, restaurant, or home you've visited — which would it be?",
  'Your taste profile is getting really refined. Are there any new directions you want to explore?',
];

const GENERAL_CHECK_IN_QUESTIONS = [
  'Anything new inspiring you design-wise lately?',
  'Quick pulse check — are the designs getting closer to what you want, or should we shift direction?',
  "I've been learning your preferences. Anything you feel I'm still missing?",
  'Feel free to just talk to me — it\'s the fastest way to share your vision.',
];

const CATEGORY_CHECK_IN_QUESTIONS: Record<string, string[]> = {
  rendering: [
    "You've been exploring a lot of renderings. Is there a particular mood or atmosphere you're zeroing in on?",
    'Are the rendered spaces feeling like places you could actually live in, or still a bit abstract?',
  ],
  floor_layout: [
    'How important is flow between spaces to you? Open plan or more defined rooms?',
    'Any must-have layout features — like a kitchen island or a reading nook?',
  ],
  color_palette: [
    "I've noticed your color preferences evolving. Are you feeling drawn to warmer or cooler tones right now?",
    'Do you prefer your color palette to be subtle and cohesive, or do you like bold accent moments?',
  ],
  material: [
    'When you think about touching surfaces in your ideal space, what textures come to mind?',
    'Natural materials like wood and stone, or more refined materials like marble and brass?',
  ],
  axonometric: [
    'The axonometric views show spatial relationships well. Are the proportions feeling right to you?',
    'Do you prefer seeing spaces from above or at eye level?',
  ],
  furniture: [
    'Are you drawn to furniture with clean lines, or pieces with more character and curves?',
    'Do you prefer a few statement pieces, or a more cohesive, understated furniture palette?',
  ],
  movement_flow: [
    'How do you move through your space day-to-day? Are there any circulation patterns that matter to you?',
    'Do you prefer direct, efficient paths or more meandering, discovery-oriented layouts?',
  ],
  '3d_model': [
    "The 3D models let you really explore the space. What do you notice first when you rotate around?",
    'Seeing designs in 3D — does it change how you feel about certain styles compared to flat images?',
  ],
};

// ─── Helpers ───────────────────────────────────────────────────────────────

interface TasteProfile {
  confidence?: number;
  style_vector?: Record<string, number>;
  color_preferences?: Record<string, number>;
  material_preferences?: Record<string, number>;
  spatial_preferences?: Record<string, number>;
  category_confidence?: Record<string, number>;
  conversation_keywords?: string[];
}

function generateCheckInQuestion(
  tasteProfile: TasteProfile,
  recentCategories: string[],
  swipeCount: number,
): string {
  const confidence = tasteProfile.confidence ?? 0;

  // Low confidence: broad questions
  if (confidence < 0.3) {
    return LOW_CONFIDENCE_QUESTIONS[Math.floor(Math.random() * LOW_CONFIDENCE_QUESTIONS.length)];
  }

  // High swipe count with recent category focus: category-specific
  if (swipeCount >= 20 && recentCategories.length > 0) {
    const topCategory = recentCategories[0];
    const categoryQuestions = CATEGORY_CHECK_IN_QUESTIONS[topCategory];
    if (categoryQuestions && categoryQuestions.length > 0) {
      return categoryQuestions[Math.floor(Math.random() * categoryQuestions.length)];
    }
  }

  // Medium confidence: refinement questions targeting ambiguous dimensions
  if (confidence < 0.7) {
    const allDimensions: Array<{ key: string; value: number; type: string }> = [];
    for (const [key, value] of Object.entries(tasteProfile.style_vector ?? {})) {
      allDimensions.push({ key, value, type: 'style' });
    }
    for (const [key, value] of Object.entries(tasteProfile.color_preferences ?? {})) {
      allDimensions.push({ key, value, type: 'color' });
    }
    for (const [key, value] of Object.entries(tasteProfile.material_preferences ?? {})) {
      allDimensions.push({ key, value, type: 'material' });
    }

    // Find most ambiguous dimension (closest to 0)
    const ambiguous = allDimensions
      .filter((d) => Math.abs(d.value) < 0.3)
      .sort((a, b) => Math.abs(a.value) - Math.abs(b.value));

    if (ambiguous.length > 0) {
      const dim = ambiguous[0];
      const readable = dim.key.replace(/_/g, ' ');
      return `I'm still learning where you stand on ${readable}. Can you tell me more about how you feel about it in design?`;
    }
  }

  // High confidence: exploration
  if (confidence >= 0.7) {
    return HIGH_CONFIDENCE_QUESTIONS[Math.floor(Math.random() * HIGH_CONFIDENCE_QUESTIONS.length)];
  }

  // Fallback
  return GENERAL_CHECK_IN_QUESTIONS[
    Math.floor(Math.random() * GENERAL_CHECK_IN_QUESTIONS.length)
  ];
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

    // ─── Find users due for check-in ────────────────────────────────
    // Get all profiles
    const { data: profiles, error: profileError } = await adminClient
      .from('profiles')
      .select('user_id, taste_profile, swipe_count')
      .gt('swipe_count', 0);

    if (profileError) {
      throw new Error(`Failed to query profiles: ${profileError.message}`);
    }

    if (!profiles || profiles.length === 0) {
      return new Response(
        JSON.stringify({ success: true, data: { message: 'No users with swipes', processed: 0 } }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const cutoffDate = new Date(
      Date.now() - CHECK_IN_INTERVAL_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();

    // Get recent check-in messages to filter out recently checked-in users
    const userIds = profiles.map((p) => p.user_id);
    const { data: recentCheckIns, error: checkInError } = await adminClient
      .from('agent_messages')
      .select('session_id, created_at, metadata')
      .eq('role', 'assistant')
      .eq('message_type', 'system')
      .gte('created_at', cutoffDate);

    if (checkInError) {
      throw new Error(`Failed to query recent check-ins: ${checkInError.message}`);
    }

    // Find session owners to map check-ins to users
    const sessionIds = [...new Set((recentCheckIns ?? []).map((m) => m.session_id))];
    let recentlyCheckedInUsers = new Set<string>();

    if (sessionIds.length > 0) {
      const { data: sessions, error: sessError } = await adminClient
        .from('agent_sessions')
        .select('id, project_id')
        .in('id', sessionIds);

      if (!sessError && sessions) {
        const projectIds = [...new Set(sessions.map((s) => s.project_id))];
        const { data: projects, error: projError } = await adminClient
          .from('projects')
          .select('id, user_id')
          .in('id', projectIds);

        if (!projError && projects) {
          const projectOwners = new Map(projects.map((p) => [p.id, p.user_id]));
          const sessionOwners = new Map(
            sessions.map((s) => [s.id, projectOwners.get(s.project_id)]),
          );

          for (const msg of recentCheckIns ?? []) {
            const metadata = msg.metadata as Record<string, unknown> | null;
            if (metadata?.type === 'check_in') {
              const owner = sessionOwners.get(msg.session_id);
              if (owner) recentlyCheckedInUsers.add(owner);
            }
          }
        }
      }
    }

    // Filter to users who haven't been checked in recently
    const dueUsers = profiles.filter((p) => !recentlyCheckedInUsers.has(p.user_id));

    if (dueUsers.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          data: { message: 'All users recently checked in', processed: 0 },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ─── Generate check-in messages ─────────────────────────────────
    const results: Array<{ userId: string; success: boolean; error?: string }> = [];

    for (const user of dueUsers) {
      try {
        const tasteProfile = (user.taste_profile ?? {}) as TasteProfile;
        const swipeCount = user.swipe_count ?? 0;

        // Get recent swipe categories for this user
        const { data: recentSwipes } = await adminClient
          .from('swipe_events')
          .select('category')
          .eq('user_id', user.user_id)
          .order('created_at', { ascending: false })
          .limit(20);

        // Count category frequencies
        const categoryCount = new Map<string, number>();
        for (const s of recentSwipes ?? []) {
          if (s.category) {
            categoryCount.set(s.category, (categoryCount.get(s.category) ?? 0) + 1);
          }
        }
        const recentCategories = [...categoryCount.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([cat]) => cat);

        const question = generateCheckInQuestion(tasteProfile, recentCategories, swipeCount);

        // Find the user's most recent active session to post the message
        const { data: userProjects } = await adminClient
          .from('projects')
          .select('id')
          .eq('user_id', user.user_id)
          .order('updated_at', { ascending: false })
          .limit(1);

        if (!userProjects || userProjects.length === 0) {
          results.push({ userId: user.user_id, success: false, error: 'No projects found' });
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
            .insert({ project_id: projectId, session_type: 'check_in', status: 'active' })
            .select('id')
            .single();

          if (sessError || !newSession) {
            results.push({
              userId: user.user_id,
              success: false,
              error: 'Failed to create session',
            });
            continue;
          }
          sessionId = newSession.id;
        }

        // Insert the check-in message
        const { error: msgError } = await adminClient.from('agent_messages').insert({
          session_id: sessionId,
          role: 'assistant',
          content: question,
          message_type: 'system',
          metadata: { type: 'check_in', generated_by: 'cron-check-in' },
        });

        if (msgError) {
          results.push({ userId: user.user_id, success: false, error: msgError.message });
        } else {
          results.push({ userId: user.user_id, success: true });
        }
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
          totalUsers: profiles.length,
          dueForCheckIn: dueUsers.length,
          messagesPosted: successCount,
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

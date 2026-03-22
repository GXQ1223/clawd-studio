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

const EMA_DECAY = 0.95;

const SOURCE_WEIGHTS: Record<string, number> = {
  swipe: 1.0,
  reference: 1.5,
  conversation: 2.0,
};

// ─── Zod Schemas ───────────────────────────────────────────────────────────

const RequestSchema = z.object({
  userId: z.string().uuid().optional(),
});

const SignalRowSchema = z.object({
  source: z.enum(['swipe', 'conversation', 'reference']),
  signal_type: z.enum(['style', 'color', 'material', 'spatial', 'layout', 'furniture']),
  category: z.string().nullable(),
  dimension: z.string(),
  value: z.number(),
  weight: z.number(),
  created_at: z.string(),
});

type SignalRow = z.infer<typeof SignalRowSchema>;

// ─── Signal Type → Profile Key Mapping ─────────────────────────────────────

const SIGNAL_TYPE_TO_PROFILE_KEY: Record<string, string> = {
  style: 'style_vector',
  color: 'color_preferences',
  material: 'material_preferences',
  spatial: 'spatial_preferences',
  layout: 'layout_preferences',
  furniture: 'furniture_preferences',
};

// ─── Default Taste Profile ─────────────────────────────────────────────────

interface TasteProfile {
  version: number;
  confidence: number;
  style_vector: Record<string, number>;
  color_preferences: Record<string, number>;
  material_preferences: Record<string, number>;
  spatial_preferences: Record<string, number>;
  layout_preferences: Record<string, number>;
  furniture_preferences: Record<string, number>;
  category_confidence: Record<string, number>;
  conversation_keywords: string[];
  reference_image_ids: string[];
}

function createDefaultProfile(): TasteProfile {
  return {
    version: 3,
    confidence: 0,
    style_vector: {},
    color_preferences: {},
    material_preferences: {},
    spatial_preferences: {},
    layout_preferences: {},
    furniture_preferences: {},
    category_confidence: {},
    conversation_keywords: [],
    reference_image_ids: [],
  };
}

// ─── EMA Update ────────────────────────────────────────────────────────────

function emaUpdate(currentValue: number, newSignal: number): number {
  return EMA_DECAY * currentValue + (1 - EMA_DECAY) * newSignal;
}

// ─── Compute Consistency Factor ────────────────────────────────────────────

function computeConsistencyFactor(profile: TasteProfile): number {
  const allDimensions: number[] = [
    ...Object.values(profile.style_vector),
    ...Object.values(profile.color_preferences),
    ...Object.values(profile.material_preferences),
    ...Object.values(profile.spatial_preferences),
    ...Object.values(profile.layout_preferences),
    ...Object.values(profile.furniture_preferences),
  ];

  if (allDimensions.length === 0) return 0.5;

  const avgAbsValue =
    allDimensions.reduce((sum, v) => sum + Math.abs(v), 0) / allDimensions.length;

  return Math.min(1.0, 0.5 + avgAbsValue);
}

// ─── Recompute Taste Profile ───────────────────────────────────────────────

function recomputeTasteProfile(
  currentProfile: TasteProfile,
  signals: SignalRow[],
): TasteProfile {
  const profile: TasteProfile = JSON.parse(JSON.stringify(currentProfile));

  // Sort signals by created_at ascending so newer signals have more weight
  const sortedSignals = [...signals].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );

  // Apply each signal using EMA
  for (const signal of sortedSignals) {
    const profileKey = SIGNAL_TYPE_TO_PROFILE_KEY[signal.signal_type];
    if (!profileKey) continue;

    const preferences = profile[profileKey as keyof TasteProfile] as Record<string, number>;
    const currentValue = preferences[signal.dimension] ?? 0;
    const sourceWeight = SOURCE_WEIGHTS[signal.source] ?? 1.0;
    const weightedSignal = signal.value * signal.weight * sourceWeight;

    preferences[signal.dimension] = emaUpdate(currentValue, weightedSignal);
  }

  // Compute per-category confidence scores
  const categorySignalCounts = new Map<string, number>();
  for (const signal of sortedSignals) {
    if (signal.category) {
      const count = categorySignalCounts.get(signal.category) ?? 0;
      categorySignalCounts.set(signal.category, count + 1);
    }
  }

  for (const [category, count] of categorySignalCounts) {
    const currentConfidence = profile.category_confidence[category] ?? 0;
    const signalConfidence = Math.min(1.0, count / 20);
    profile.category_confidence[category] = emaUpdate(currentConfidence, signalConfidence);
  }

  // Compute overall confidence: min(1.0, signal_count / 100) * consistency_factor
  const totalSignals = sortedSignals.length;
  const consistencyFactor = computeConsistencyFactor(profile);
  profile.confidence = Math.min(1.0, totalSignals / 100) * consistencyFactor;

  return profile;
}

// ─── Edge Function Handler ─────────────────────────────────────────────────

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Verify JWT by creating an authenticated Supabase client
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
        JSON.stringify({ success: false, error: parseResult.error.message }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Use the authenticated user's ID (ignore any userId in the body for security)
    const userId = user.id;

    // Use service role client for DB operations
    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

    // Fetch all preference signals for this user, ordered by creation time
    const { data: signals, error: signalsError } = await adminClient
      .from('preference_signals')
      .select('source, signal_type, category, dimension, value, weight, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    if (signalsError) {
      return new Response(
        JSON.stringify({ success: false, error: `Failed to fetch signals: ${signalsError.message}` }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Validate signal rows
    const validSignals: SignalRow[] = [];
    for (const row of signals ?? []) {
      const result = SignalRowSchema.safeParse(row);
      if (result.success) {
        validSignals.push(result.data);
      }
    }

    // Fetch current taste profile
    const { data: profileRows, error: profileError } = await adminClient
      .from('profiles')
      .select('taste_profile')
      .eq('user_id', userId)
      .single();

    if (profileError) {
      return new Response(
        JSON.stringify({ success: false, error: `Failed to fetch profile: ${profileError.message}` }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const currentProfile: TasteProfile =
      (profileRows?.taste_profile as TasteProfile) ?? createDefaultProfile();

    // Ensure the profile has all required fields
    const baseProfile: TasteProfile = {
      ...createDefaultProfile(),
      ...currentProfile,
    };

    // Recompute taste profile from all signals
    const updatedProfile = recomputeTasteProfile(baseProfile, validSignals);

    // Update profiles table
    const { error: updateError } = await adminClient
      .from('profiles')
      .update({
        taste_profile: updatedProfile,
        confidence: updatedProfile.confidence,
      })
      .eq('user_id', userId);

    if (updateError) {
      return new Response(
        JSON.stringify({ success: false, error: `Failed to update profile: ${updateError.message}` }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          taste_profile: updatedProfile,
          signal_count: validSignals.length,
          confidence: updatedProfile.confidence,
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

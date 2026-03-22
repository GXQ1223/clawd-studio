import { useCallback, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { usePreferenceStore } from '@/stores/usePreferenceStore';
import type { TasteProfile, SwipeCategory } from '@/stores/types';
import type { Database, Json } from '@/lib/database.types';
import type { RealtimeChannel } from '@supabase/supabase-js';

type ProfileRow = Database['public']['Tables']['profiles']['Row'];

// ─── Types ──────────────────────────────────────────────────────────────────

interface UseTasteProfileReturn {
  tasteProfile: TasteProfile;
  confidence: number;
  swipeCount: number;
  currentStreak: number;
  badges: string[];
  unlockedCategories: SwipeCategory[];
  isLoading: boolean;
  reload: () => Promise<void>;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function parseTasteProfile(raw: Json | null | undefined): TasteProfile | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const obj = raw as Record<string, Json | undefined>;

  return {
    version: typeof obj.version === 'number' ? obj.version : 3,
    confidence: typeof obj.confidence === 'number' ? obj.confidence : 0,
    style_vector: parseNumberRecord(obj.style_vector),
    color_preferences: parseNumberRecord(obj.color_preferences),
    material_preferences: parseNumberRecord(obj.material_preferences),
    spatial_preferences: parseNumberRecord(obj.spatial_preferences),
    layout_preferences: parseNumberRecord(obj.layout_preferences),
    furniture_preferences: parseNumberRecord(obj.furniture_preferences),
    liked_clip_centroid: parseNumberArray(obj.liked_clip_centroid),
    disliked_clip_centroid: parseNumberArray(obj.disliked_clip_centroid),
    category_confidence: parseNumberRecord(obj.category_confidence) as Partial<Record<SwipeCategory, number>>,
    conversation_keywords: parseStringArray(obj.conversation_keywords),
    reference_image_ids: parseStringArray(obj.reference_image_ids),
  };
}

function parseNumberRecord(val: Json | undefined): Record<string, number> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(val)) {
    if (typeof v === 'number') result[k] = v;
  }
  return result;
}

function parseNumberArray(val: Json | undefined): number[] {
  if (!Array.isArray(val)) return [];
  return val.filter((v): v is number => typeof v === 'number');
}

function parseStringArray(val: Json | undefined): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((v): v is string => typeof v === 'string');
}

// ─── Hook ───────────────────────────────────────────────────────────────────

export function useTasteProfile(): UseTasteProfileReturn {
  const { user } = useAuth();
  const channelRef = useRef<RealtimeChannel | null>(null);

  const tasteProfile = usePreferenceStore((s) => s.tasteProfile);
  const confidence = usePreferenceStore((s) => s.confidence);
  const swipeCount = usePreferenceStore((s) => s.swipeCount);
  const currentStreak = usePreferenceStore((s) => s.currentStreak);
  const badges = usePreferenceStore((s) => s.badges);
  const unlockedCategories = usePreferenceStore((s) => s.unlockedCategories);
  const isLoading = usePreferenceStore((s) => s.isLoadingProfile);
  const loadProfile = usePreferenceStore((s) => s.loadProfile);
  const updateProfile = usePreferenceStore((s) => s.updateProfile);
  const setIsLoadingProfile = usePreferenceStore((s) => s.setIsLoadingProfile);

  // ─── Fetch profile from DB ──────────────────────────────────────────────

  const fetchProfile = useCallback(async () => {
    if (!user?.id) return;

    setIsLoadingProfile(true);

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user.id)
        .single();

      if (error) {
        console.error('Failed to load taste profile:', error);
        setIsLoadingProfile(false);
        return;
      }

      if (data) {
        const row = data as ProfileRow;
        const parsed = parseTasteProfile(row.taste_profile as Json);
        const profile = parsed ?? {
          version: 3,
          confidence: row.confidence,
          style_vector: {},
          color_preferences: {},
          material_preferences: {},
          spatial_preferences: {},
          layout_preferences: {},
          furniture_preferences: {},
          liked_clip_centroid: [],
          disliked_clip_centroid: [],
          category_confidence: {},
          conversation_keywords: [],
          reference_image_ids: [],
        };

        loadProfile(
          profile,
          row.swipe_count,
          row.streak_count,
          row.badges ?? [],
          (row.unlocked_categories ?? ['rendering', 'color_palette']) as SwipeCategory[],
        );
      }
    } catch (err) {
      console.error('Failed to fetch taste profile:', err);
      setIsLoadingProfile(false);
    }
  }, [user, loadProfile, setIsLoadingProfile]);

  // ─── Load on mount ──────────────────────────────────────────────────────

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  // ─── Realtime subscription ──────────────────────────────────────────────

  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel(`profile-updates-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const row = payload.new as ProfileRow;
          const parsed = parseTasteProfile(row.taste_profile as Json);
          if (parsed) {
            updateProfile(parsed);
          }
        },
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [user?.id, updateProfile]);

  return {
    tasteProfile,
    confidence,
    swipeCount,
    currentStreak,
    badges,
    unlockedCategories,
    isLoading,
    reload: fetchProfile,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { usePreferenceStore } from '@/stores/usePreferenceStore';

// ─── Types ──────────────────────────────────────────────────────────────────

interface StreakMilestone {
  days: number;
  reward: string;
  label: string;
}

export const STREAK_MILESTONES: StreakMilestone[] = [
  { days: 3, reward: 'design_dna_reveal', label: 'Design DNA Reveal' },
  { days: 7, reward: 'style_pack_unlock', label: 'New Style Pack Unlocked' },
  { days: 14, reward: 'perfect_match', label: 'Perfect Match Generation' },
  { days: 30, reward: 'design_evolution', label: 'Design Evolution Timeline' },
  { days: 60, reward: 'taste_twin', label: 'Taste Twin Found' },
];

interface UseStreakReturn {
  currentStreak: number;
  hasSwipedToday: boolean;
  nextMilestone: StreakMilestone | null;
  reachedMilestone: StreakMilestone | null;
  dismissMilestone: () => void;
  recordDailySwipe: () => Promise<void>;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function getLocalDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getYesterdayDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ─── Hook ───────────────────────────────────────────────────────────────────

export function useStreak(): UseStreakReturn {
  const { user } = useAuth();
  const currentStreak = usePreferenceStore((s) => s.currentStreak);
  const setStreak = usePreferenceStore((s) => s.setStreak);

  const [hasSwipedToday, setHasSwipedToday] = useState(false);
  const [reachedMilestone, setReachedMilestone] = useState<StreakMilestone | null>(null);
  const streakLastDateRef = useRef<string | null>(null);
  const recordedRef = useRef(false);
  const currentStreakRef = useRef(currentStreak);

  useEffect(() => {
    currentStreakRef.current = currentStreak;
  }, [currentStreak]);

  // Load initial streak date from DB
  useEffect(() => {
    if (!user?.id) return;

    supabase
      .from('profiles')
      .select('streak_last_date, streak_count')
      .eq('user_id', user.id)
      .single()
      .then(({ data }) => {
        if (data) {
          const lastDate = data.streak_last_date as string | null;
          streakLastDateRef.current = lastDate;

          const today = getLocalDateString();
          if (lastDate === today) {
            setHasSwipedToday(true);
          }
        }
      });
  }, [user?.id]);

  // Compute next milestone
  const nextMilestone = STREAK_MILESTONES.find((m) => m.days > currentStreak) ?? null;

  // Dismiss milestone notification
  const dismissMilestone = useCallback(() => {
    setReachedMilestone(null);
  }, []);

  // Record a daily swipe — called after each swipe
  const recordDailySwipe = useCallback(async () => {
    if (!user?.id || recordedRef.current) return;

    const today = getLocalDateString();
    const yesterday = getYesterdayDateString();
    const streakLastDate = streakLastDateRef.current;

    // Already recorded today
    if (streakLastDate === today) return;

    recordedRef.current = true;
    setHasSwipedToday(true);

    let newStreak: number;

    if (streakLastDate === yesterday) {
      // Continue streak
      newStreak = currentStreakRef.current + 1;
    } else {
      // Streak broken or first swipe — start at 1
      newStreak = 1;
    }

    // Update local store
    setStreak(newStreak);

    // Persist to DB
    await supabase
      .from('profiles')
      .update({
        streak_count: newStreak,
        streak_last_date: today,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', user.id);

    streakLastDateRef.current = today;

    // Check if we hit a milestone
    const milestone = STREAK_MILESTONES.find((m) => m.days === newStreak);
    if (milestone) {
      setReachedMilestone(milestone);

      // Record achievement in DB
      await supabase.from('user_achievements').insert({
        user_id: user.id,
        achievement_type: 'streak_milestone',
        achievement_key: milestone.reward,
        metadata: { days: milestone.days, label: milestone.label },
      });
    }
  }, [user, setStreak]);

  return {
    currentStreak,
    hasSwipedToday,
    nextMilestone,
    reachedMilestone,
    dismissMilestone,
    recordDailySwipe,
  };
}

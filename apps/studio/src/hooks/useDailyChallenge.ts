import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { usePreferenceStore } from '@/stores/usePreferenceStore';
import { useAgentStore } from '@/stores/useAgentStore';
import {
  getDailyChallengeForDate,
  createChallengeProgress,
  updateChallengeProgress,
  formatChallengeCompletionMessage,
  formatChallengeAnnouncement,
} from '@/lib/daily-challenges';
import type { DailyChallenge, ChallengeProgress } from '@/lib/daily-challenges';

// ─── Types ──────────────────────────────────────────────────────────────────

interface UseDailyChallengeReturn {
  challenge: DailyChallenge | null;
  progress: ChallengeProgress | null;
  isCompleted: boolean;
  announcementShown: boolean;
  showAnnouncement: () => void;
  recordChallengeSwipe: (direction: 'left' | 'right', category: string) => void;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function getLocalDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const CHALLENGE_STORAGE_KEY = 'clawd_daily_challenge';
const CHALLENGE_ANNOUNCED_KEY = 'clawd_challenge_announced';

// ─── Hook ───────────────────────────────────────────────────────────────────

export function useDailyChallenge(): UseDailyChallengeReturn {
  const { user } = useAuth();
  const unlockedCategories = usePreferenceStore((s) => s.unlockedCategories);
  const addMessage = useAgentStore((s) => s.addMessage);
  const currentSession = useAgentStore((s) => s.currentSession);

  const today = getLocalDateString();
  const challenge = getDailyChallengeForDate(new Date(), unlockedCategories);

  const [progress, setProgress] = useState<ChallengeProgress>(() => {
    const stored = localStorage.getItem(CHALLENGE_STORAGE_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as ChallengeProgress & { categoriesSwiped: string[] };
        if (parsed.date === today) {
          return {
            ...parsed,
            categoriesSwiped: new Set(parsed.categoriesSwiped),
          };
        }
      } catch {
        // Ignore parse errors
      }
    }
    return createChallengeProgress(challenge, today);
  });

  const [announcementShown, setAnnouncementShown] = useState(() => {
    return localStorage.getItem(CHALLENGE_ANNOUNCED_KEY) === today;
  });

  const completionPostedRef = useRef(progress.completed);

  // Persist progress to localStorage on changes
  useEffect(() => {
    const serializable = {
      ...progress,
      categoriesSwiped: [...progress.categoriesSwiped],
    };
    localStorage.setItem(CHALLENGE_STORAGE_KEY, JSON.stringify(serializable));
  }, [progress]);

  // Post challenge completion message
  useEffect(() => {
    if (progress.completed && !completionPostedRef.current && user?.id && currentSession) {
      completionPostedRef.current = true;

      const msg = formatChallengeCompletionMessage(challenge);

      addMessage({
        id: crypto.randomUUID(),
        sessionId: currentSession,
        role: 'assistant',
        content: msg,
        messageType: 'system',
        metadata: {
          type: 'daily_challenge_complete',
          challenge_type: challenge.type,
        },
        createdAt: new Date().toISOString(),
      });

      // Record achievement
      supabase.from('user_achievements').insert({
        user_id: user.id,
        achievement_type: 'daily_challenge',
        achievement_key: challenge.type,
        metadata: {
          date: today,
          swipes: progress.swipeCount,
          title: challenge.title,
        },
      }).then(() => {
        // Achievement recorded
      });
    }
  }, [progress.completed, user?.id, currentSession, challenge, addMessage, today, progress.swipeCount]);

  const showAnnouncement = useCallback(() => {
    if (announcementShown || !currentSession) return;

    setAnnouncementShown(true);
    localStorage.setItem(CHALLENGE_ANNOUNCED_KEY, today);

    const msg = formatChallengeAnnouncement(challenge);
    addMessage({
      id: crypto.randomUUID(),
      sessionId: currentSession,
      role: 'assistant',
      content: msg,
      messageType: 'system',
      metadata: {
        type: 'daily_challenge',
        challenge_type: challenge.type,
      },
      createdAt: new Date().toISOString(),
    });
  }, [announcementShown, currentSession, today, challenge, addMessage]);

  const recordChallengeSwipe = useCallback(
    (direction: 'left' | 'right', category: string) => {
      if (progress.completed) return;

      setProgress((prev) => updateChallengeProgress(prev, challenge, direction, category));
    },
    [challenge, progress.completed],
  );

  return {
    challenge,
    progress,
    isCompleted: progress.completed,
    announcementShown,
    showAnnouncement,
    recordChallengeSwipe,
  };
}

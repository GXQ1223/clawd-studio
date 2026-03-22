import { useCallback, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { usePreferenceStore } from '@/stores/usePreferenceStore';
import { useAgentStore } from '@/stores/useAgentStore';
import { useUIStore } from '@/stores/useUIStore';
import { useStreak } from '@/hooks/useStreak';
import { SkillEventBus, SWIPE_RECORDED } from '@clawd/agent-core';
import type { SwipeRecordedPayload, SwipeCategory } from '@clawd/agent-core';
import type { SwipeQueueItem } from '@/stores/types';
import type { Database, Json } from '@/lib/database.types';

type SwipeQueueRow = Database['public']['Tables']['swipe_queue']['Row'];

// ─── Constants ──────────────────────────────────────────────────────────────

const MIN_QUEUE_SIZE = 5;
const RECOMPUTE_INTERVAL = 5;

// ─── Types ──────────────────────────────────────────────────────────────────

interface UseSwipeOptions {
  projectId: string;
  sessionId: string;
  eventBus: SkillEventBus | null;
}

interface SwipeSessionStats {
  totalSwiped: number;
  liked: number;
  passed: number;
  categoriesSwiped: Set<string>;
}

interface UseSwipeReturn {
  handleSwipe: (
    item: SwipeQueueItem,
    direction: 'left' | 'right' | 'up',
    durationMs: number,
    interactionData?: Record<string, unknown>
  ) => void;
  loadQueue: () => Promise<void>;
  endSession: () => void;
  isLoadingQueue: boolean;
}

// ─── Hook ───────────────────────────────────────────────────────────────────

export function useSwipe({
  projectId,
  sessionId,
  eventBus,
}: UseSwipeOptions): UseSwipeReturn {
  const { user } = useAuth();
  const addMessage = useAgentStore((s) => s.addMessage);
  const setSwipeMode = useUIStore((s) => s.setSwipeMode);
  const { recordDailySwipe } = useStreak();

  const recordSwipeInStore = usePreferenceStore((s) => s.recordSwipe);
  const setSwipeQueue = usePreferenceStore((s) => s.setSwipeQueue);
  const unlockedCategories = usePreferenceStore((s) => s.unlockedCategories);
  const swipeQueue = usePreferenceStore((s) => s.swipeQueue);

  const sessionStats = useRef<SwipeSessionStats>({
    totalSwiped: 0,
    liked: 0,
    passed: 0,
    categoriesSwiped: new Set(),
  });
  const swipesSinceRecompute = useRef(0);
  const isLoadingQueueRef = useRef(false);
  const isLoadingQueue = isLoadingQueueRef.current;

  // ─── Load Queue ─────────────────────────────────────────────────────────

  const loadQueue = useCallback(async () => {
    if (!user?.id || isLoadingQueueRef.current) return;
    isLoadingQueueRef.current = true;

    try {
      const { data, error } = await supabase
        .from('swipe_queue')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .in('category', unlockedCategories)
        .order('created_at', { ascending: true })
        .limit(20);

      if (error) {
        console.error('Failed to load swipe queue:', error);
        return;
      }

      if (data) {
        const rows = data as SwipeQueueRow[];
        const mapped: SwipeQueueItem[] = rows.map((row) => ({
          id: row.id,
          userId: row.user_id,
          projectId: row.project_id,
          imageUrl: row.image_url ?? '',
          modelUrl: row.model_url,
          category: row.category as SwipeCategory,
          prompt: row.prompt ?? '',
          styleTags: row.style_tags ?? [],
          generationParams: row.generation_params as Record<string, unknown> | null,
          isPerfectMatch: row.is_perfect_match,
          status: row.status,
          createdAt: row.created_at,
        }));
        setSwipeQueue(mapped);
      }
    } finally {
      isLoadingQueueRef.current = false;
    }
  }, [user?.id, unlockedCategories, setSwipeQueue]);

  // Load queue on mount and when unlocked categories change
  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  // ─── Auto-Refresh ───────────────────────────────────────────────────────

  const maybeRefreshQueue = useCallback(() => {
    const pendingCount = swipeQueue.filter((q) => q.status === 'pending').length;
    if (pendingCount < MIN_QUEUE_SIZE) {
      loadQueue();
    }
  }, [swipeQueue, loadQueue]);

  // ─── Trigger Taste Recomputation ────────────────────────────────────────

  const triggerRecompute = useCallback(async () => {
    if (!user?.id) return;

    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (!supabaseUrl || !accessToken) return;

      await fetch(`${supabaseUrl}/functions/v1/update-taste-profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ userId: user.id }),
      });
    } catch (err) {
      console.error('Failed to trigger taste profile recomputation:', err);
    }
  }, [user?.id]);

  // ─── Record Swipe ──────────────────────────────────────────────────────

  const handleSwipe = useCallback(
    (
      item: SwipeQueueItem,
      direction: 'left' | 'right' | 'up',
      durationMs: number,
      interactionData?: Record<string, unknown>,
    ) => {
      // Normalize 'up' to 'right' (love it = like)
      const normalizedDirection: 'left' | 'right' =
        direction === 'up' ? 'right' : direction;

      // 1. Update local store
      recordSwipeInStore(item, normalizedDirection);

      // 2. Track session stats
      sessionStats.current.totalSwiped += 1;
      if (normalizedDirection === 'right') {
        sessionStats.current.liked += 1;
      } else {
        sessionStats.current.passed += 1;
      }
      sessionStats.current.categoriesSwiped.add(item.category);

      // 3. Persist swipe event to DB
      if (user?.id) {
        supabase
          .from('swipe_events')
          .insert({
            user_id: user.id,
            project_id: projectId || null,
            image_id: item.id,
            category: item.category,
            direction: normalizedDirection,
            swipe_duration_ms: durationMs,
            interaction_data: (interactionData ?? {}) as Json,
          })
          .then(({ error }) => {
            if (error) {
              console.error('Failed to record swipe event:', error);
            }
          });

        // 4. Mark item as swiped in DB
        supabase
          .from('swipe_queue')
          .update({ status: 'swiped' as const })
          .eq('id', item.id)
          .then(({ error }) => {
            if (error) {
              console.error('Failed to update swipe queue item:', error);
            }
          });

        // 5. Update swipe count in profiles
        supabase.rpc('increment_swipe_count' as never, { uid: user.id } as never).then();
      }

      // 6. Emit SWIPE_RECORDED event for preference-engine hook
      if (eventBus && user?.id) {
        const payload: SwipeRecordedPayload = {
          userId: user.id,
          imageId: item.id,
          category: item.category as SwipeCategory,
          direction: normalizedDirection,
          swipeDurationMs: durationMs,
          interactionData,
          styleTags: item.styleTags,
        };
        eventBus.emit(SWIPE_RECORDED, payload, 'useSwipe').catch((err) => {
          console.error('Failed to emit SWIPE_RECORDED:', err);
        });
      }

      // 7. Trigger taste profile recomputation every N swipes
      swipesSinceRecompute.current += 1;
      if (swipesSinceRecompute.current >= RECOMPUTE_INTERVAL) {
        swipesSinceRecompute.current = 0;
        triggerRecompute();
      }

      // 8. Record daily swipe for streak tracking
      recordDailySwipe();

      // 9. Auto-refresh queue if running low
      maybeRefreshQueue();
    },
    [
      recordSwipeInStore,
      user?.id,
      projectId,
      eventBus,
      triggerRecompute,
      maybeRefreshQueue,
      recordDailySwipe,
    ],
  );

  // ─── End Session (post summary to chat) ─────────────────────────────────

  const endSession = useCallback(() => {
    const stats = sessionStats.current;

    if (stats.totalSwiped > 0 && sessionId) {
      const categories = Array.from(stats.categoriesSwiped);
      const categoryList =
        categories.length > 1
          ? `${categories.slice(0, -1).join(', ')} and ${categories[categories.length - 1]}`
          : categories[0] ?? 'designs';

      const summaryContent = [
        `Swipe session complete! You reviewed **${stats.totalSwiped}** ${categoryList} designs.`,
        `- Liked: ${stats.liked}`,
        `- Passed: ${stats.passed}`,
        stats.totalSwiped >= 5
          ? `Your taste profile has been updated based on these choices.`
          : `Keep swiping to refine your taste profile!`,
      ].join('\n');

      const summaryMessage = {
        id: crypto.randomUUID(),
        sessionId,
        role: 'assistant' as const,
        content: summaryContent,
        messageType: 'swipe_summary' as const,
        metadata: {
          totalSwiped: stats.totalSwiped,
          liked: stats.liked,
          passed: stats.passed,
          categories,
        },
        createdAt: new Date().toISOString(),
      };

      addMessage(summaryMessage);

      // Persist summary to DB
      supabase
        .from('agent_messages')
        .insert({
          id: summaryMessage.id,
          session_id: sessionId,
          role: 'assistant',
          content: summaryContent,
          message_type: 'swipe_summary',
          metadata: summaryMessage.metadata,
        })
        .then(({ error }) => {
          if (error) {
            console.error('Failed to persist swipe summary:', error);
          }
        });
    }

    // Reset session stats
    sessionStats.current = {
      totalSwiped: 0,
      liked: 0,
      passed: 0,
      categoriesSwiped: new Set(),
    };

    // Exit swipe mode
    setSwipeMode(false);
  }, [sessionId, addMessage, setSwipeMode]);

  return {
    handleSwipe,
    loadQueue,
    endSession,
    isLoadingQueue,
  };
}

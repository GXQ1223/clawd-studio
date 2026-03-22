import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { usePreferenceStore } from '@/stores/usePreferenceStore';
import { useAgentStore } from '@/stores/useAgentStore';
import { useUIStore } from '@/stores/useUIStore';
import { useStreak } from '@/hooks/useStreak';
import { useDailyChallenge } from '@/hooks/useDailyChallenge';
import { SkillEventBus, SWIPE_RECORDED } from '@clawd/agent-core';
import type { SwipeRecordedPayload, SwipeCategory } from '@clawd/agent-core';
import type { SwipeQueueItem, TasteProfile } from '@/stores/types';
import type { TasteEvolutionData } from '@/components/chat/TasteEvolutionMessage';
import type { Database, Json } from '@/lib/database.types';
import { generateDemoSwipeQueue } from '@/lib/demo-swipe-queue';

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
  isGenerating: boolean;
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
  const { recordChallengeSwipe } = useDailyChallenge();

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
  const profileSnapshot = useRef<TasteProfile | null>(null);
  const swipesSinceRecompute = useRef(0);
  const isLoadingQueueRef = useRef(false);
  const [isLoadingQueue, setIsLoadingQueue] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // ─── Load Queue ─────────────────────────────────────────────────────────

  const generateBatch = useCallback(async (): Promise<SwipeQueueItem[]> => {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken || !user?.id) return [];

    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
    const tasteProfile = usePreferenceStore.getState().tasteProfile;

    const response = await fetch(`${supabaseUrl}/functions/v1/generate-swipe-batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        userId: user.id,
        tasteProfile,
        unlockedCategories,
        count: 10,
      }),
    });

    if (!response.ok) {
      throw new Error(`generate-swipe-batch failed (${response.status})`);
    }

    const result: { success: boolean; data?: { items: SwipeQueueRow[] }; error?: string } =
      await response.json();

    if (!result.success || !result.data?.items) {
      throw new Error(result.error ?? 'Failed to generate designs');
    }

    return result.data.items.map((row) => ({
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
      status: row.status as 'pending',
      createdAt: row.created_at,
    }));
  }, [user?.id, unlockedCategories]);

  const loadQueue = useCallback(async () => {
    if (!user?.id || isLoadingQueueRef.current) return;
    isLoadingQueueRef.current = true;
    setIsLoadingQueue(true);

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
        // DB unavailable — seed with demo designs for local development
        const demoItems = generateDemoSwipeQueue(unlockedCategories);
        if (demoItems.length > 0) {
          setSwipeQueue(demoItems);
        }
        return;
      }

      if (data && data.length > 0) {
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
      } else {
        // Queue is empty — generate a fresh batch via edge function
        setIsGenerating(true);
        try {
          const generated = await generateBatch();
          if (generated.length > 0) {
            setSwipeQueue(generated);
          } else {
            // Edge function returned nothing — fall back to demo designs
            const demoItems = generateDemoSwipeQueue(unlockedCategories);
            if (demoItems.length > 0) {
              setSwipeQueue(demoItems);
            }
          }
        } catch (err) {
          console.error('Failed to generate swipe batch:', err);
          // Fall back to demo designs
          const demoItems = generateDemoSwipeQueue(unlockedCategories);
          if (demoItems.length > 0) {
            setSwipeQueue(demoItems);
          }
        } finally {
          setIsGenerating(false);
        }
      }
    } finally {
      isLoadingQueueRef.current = false;
      setIsLoadingQueue(false);
    }
  }, [user?.id, unlockedCategories, setSwipeQueue, generateBatch]);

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
      const isSuperSave = direction === 'up';

      // 0. Snapshot profile at start of session for taste evolution diff
      if (sessionStats.current.totalSwiped === 0) {
        const currentProfile = usePreferenceStore.getState().tasteProfile;
        profileSnapshot.current = currentProfile
          ? structuredClone(currentProfile)
          : null;
      }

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

        // 5b. Super save — persist to saved_designs collection
        if (isSuperSave) {
          supabase
            .from('saved_designs')
            .insert({
              user_id: user.id,
              project_id: projectId || null,
              swipe_queue_id: item.id,
              image_url: item.imageUrl,
              category: item.category,
              style_tags: item.styleTags,
              prompt: item.prompt,
            })
            .then(({ error }) => {
              if (error) {
                console.error('Failed to save design to collection:', error);
              }
            });
        }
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

      // 8b. Record swipe for daily challenge progress
      recordChallengeSwipe(normalizedDirection, item.category);

      // 9. Periodic taste insight every 10 swipes
      if (sessionStats.current.totalSwiped > 0 && sessionStats.current.totalSwiped % 10 === 0) {
        const currentProfile = usePreferenceStore.getState().tasteProfile;
        if (currentProfile && sessionId) {
          const topPositive = Object.entries(currentProfile.style_vector)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 2)
            .map(([k]) => k.replace(/_/g, ' '));

          const topMaterial = Object.entries(currentProfile.material_preferences)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 1)
            .map(([k]) => k.replace(/_/g, ' '));

          const traits = [...topPositive, ...topMaterial].filter(Boolean);
          if (traits.length > 0) {
            const insightMsg = {
              id: crypto.randomUUID(),
              sessionId,
              role: 'assistant' as const,
              content: `I'm noticing a pattern — you're consistently drawn to **${traits.join('** and **')}**. Your taste profile is ${(currentProfile.confidence * 100).toFixed(0)}% confident now.`,
              messageType: 'system' as const,
              metadata: { type: 'taste_insight', swipeCount: sessionStats.current.totalSwiped },
              createdAt: new Date().toISOString(),
            };
            addMessage(insightMsg);
          }
        }
      }

      // 10. Auto-refresh queue if running low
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
      recordChallengeSwipe,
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

      // Compute taste evolution diff
      let tasteEvolution: TasteEvolutionData | undefined;
      const beforeProfile = profileSnapshot.current;
      const afterProfile = usePreferenceStore.getState().tasteProfile;

      if (beforeProfile && afterProfile && stats.totalSwiped >= 3) {
        const allProfileKeys = [
          'style_vector', 'color_preferences', 'material_preferences',
          'spatial_preferences', 'layout_preferences', 'furniture_preferences',
        ] as const;

        const deltas: TasteEvolutionData['deltas'] = [];

        for (const key of allProfileKeys) {
          const beforeSection = beforeProfile[key] as Record<string, number>;
          const afterSection = afterProfile[key] as Record<string, number>;
          const allDims = new Set([
            ...Object.keys(beforeSection),
            ...Object.keys(afterSection),
          ]);

          for (const dim of allDims) {
            const bVal = beforeSection[dim] ?? 0;
            const aVal = afterSection[dim] ?? 0;
            const delta = aVal - bVal;
            if (Math.abs(delta) > 0.01) {
              deltas.push({
                dimension: dim,
                signalType: key.replace('_preferences', '').replace('_vector', ''),
                before: bVal,
                after: aVal,
                delta,
              });
            }
          }
        }

        if (deltas.length > 0) {
          tasteEvolution = {
            deltas,
            confidenceBefore: beforeProfile.confidence,
            confidenceAfter: afterProfile.confidence,
          };
        }
      }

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
          ...(tasteEvolution ? { tasteEvolution } : {}),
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

    // Reset session stats and profile snapshot
    sessionStats.current = {
      totalSwiped: 0,
      liked: 0,
      passed: 0,
      categoriesSwiped: new Set(),
    };
    profileSnapshot.current = null;

    // Exit swipe mode
    setSwipeMode(false);
  }, [sessionId, addMessage, setSwipeMode]);

  return {
    handleSwipe,
    loadQueue,
    endSession,
    isLoadingQueue,
    isGenerating,
  };
}

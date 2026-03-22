import { useCallback, useEffect, useRef } from 'react';
import { usePreferenceStore } from '@/stores/usePreferenceStore';
import { useAgentStore } from '@/stores/useAgentStore';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { evaluateBadges, getBadgeDefinition } from '@/lib/badges';
import { TASTE_PROFILE_UPDATED, type SkillEventBus } from '@clawd/agent-core';
import type { Json } from '@/lib/database.types';

interface UseBadgesOptions {
  eventBus: SkillEventBus | null;
  sessionId: string;
}

interface UseBadgesReturn {
  badges: string[];
}

export function useBadges({ eventBus, sessionId }: UseBadgesOptions): UseBadgesReturn {
  const { user } = useAuth();
  const badges = usePreferenceStore((s) => s.badges);
  const addBadge = usePreferenceStore((s) => s.addBadge);
  const tasteProfile = usePreferenceStore((s) => s.tasteProfile);
  const swipeCount = usePreferenceStore((s) => s.swipeCount);
  const unlockedCategories = usePreferenceStore((s) => s.unlockedCategories);
  const addMessage = useAgentStore((s) => s.addMessage);

  // Use refs to avoid circular memoization issues — checkBadges reads badges
  // but also triggers addBadge, which would cause a re-render loop
  const lastEvaluatedRef = useRef<number>(0);
  const badgesRef = useRef(badges);
  const sessionIdRef = useRef(sessionId);
  const userIdRef = useRef(user?.id);

  useEffect(() => { badgesRef.current = badges; }, [badges]);
  useEffect(() => { sessionIdRef.current = sessionId; }, [sessionId]);
  useEffect(() => { userIdRef.current = user?.id; }, [user?.id]);

  const checkBadges = useCallback(() => {
    // Throttle: don't evaluate more than once per second
    const now = Date.now();
    if (now - lastEvaluatedRef.current < 1000) return;
    lastEvaluatedRef.current = now;

    const currentBadges = badgesRef.current;
    const newBadges = evaluateBadges(
      tasteProfile,
      swipeCount,
      unlockedCategories,
      currentBadges,
    );

    for (const badgeKey of newBadges) {
      addBadge(badgeKey);

      const def = getBadgeDefinition(badgeKey);
      if (!def) continue;

      // Announce in chat
      const currentSessionId = sessionIdRef.current;
      if (currentSessionId) {
        const content = `${def.icon} **Badge Earned: ${def.name}!** ${def.description}`;
        const msg = {
          id: crypto.randomUUID(),
          sessionId: currentSessionId,
          role: 'assistant' as const,
          content,
          messageType: 'system' as const,
          metadata: { badgeEarned: badgeKey },
          createdAt: new Date().toISOString(),
        };
        addMessage(msg);

        // Persist message
        supabase
          .from('agent_messages')
          .insert({
            id: msg.id,
            session_id: currentSessionId,
            role: msg.role,
            content: msg.content,
            message_type: msg.messageType,
            metadata: (msg.metadata ?? {}) as Json,
          })
          .then(({ error }) => {
            if (error) console.error('Failed to persist badge message:', error);
          });
      }

      // Save to user_achievements
      const currentUserId = userIdRef.current;
      if (currentUserId) {
        supabase
          .from('user_achievements')
          .insert({
            user_id: currentUserId,
            achievement_type: 'badge',
            achievement_key: badgeKey,
            metadata: { name: def.name, description: def.description } as Json,
          })
          .then(({ error }) => {
            if (error) console.error('Failed to persist badge achievement:', error);
          });

        // Update badges array in profiles
        supabase
          .from('profiles')
          .update({ badges: [...currentBadges, badgeKey] })
          .eq('user_id', currentUserId)
          .then(({ error }) => {
            if (error) console.error('Failed to update badges in profile:', error);
          });
      }
    }
  }, [tasteProfile, swipeCount, unlockedCategories, addBadge, addMessage]);

  // Evaluate badges when taste profile updates via event bus
  useEffect(() => {
    if (!eventBus) return;

    const handler = () => {
      checkBadges();
    };

    eventBus.on(TASTE_PROFILE_UPDATED, handler as Parameters<typeof eventBus.on>[1]);

    return () => {
      eventBus.off(TASTE_PROFILE_UPDATED, handler as Parameters<typeof eventBus.off>[1]);
    };
  }, [eventBus, checkBadges]);

  // Also evaluate when swipe count changes (covers local updates)
  useEffect(() => {
    checkBadges();
  }, [swipeCount, checkBadges]);

  return { badges };
}

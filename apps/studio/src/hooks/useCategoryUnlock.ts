import { useCallback, useEffect, useRef, useState } from 'react';
import { usePreferenceStore } from '@/stores/usePreferenceStore';
import { useAgentStore } from '@/stores/useAgentStore';
import { supabase } from '@/lib/supabase';
import { CATEGORY_UNLOCKED, type SkillEventBus, type SkillEvent, type CategoryUnlockedPayload } from '@clawd/agent-core';
import type { SwipeCategory } from '@/stores/types';
import type { Json } from '@/lib/database.types';

const CATEGORY_LABELS: Record<SwipeCategory, string> = {
  rendering: 'Renderings',
  floor_layout: 'Floor Layouts',
  color_palette: 'Color Palettes',
  axonometric: 'Axonometric Views',
  '3d_model': '3D Models',
  movement_flow: 'Movement Flow Diagrams',
  material: 'Materials',
  furniture: 'Furniture Layouts',
};

const CATEGORY_PROMPTS: Record<SwipeCategory, string> = {
  rendering: 'Ready to explore photorealistic renders of your dream space?',
  floor_layout: 'Ready to find your perfect floor plan?',
  color_palette: 'Ready to curate your ideal color palette?',
  axonometric: 'Ready to see your design from new perspectives?',
  '3d_model': 'Ready to interact with 3D models you can spin and explore?',
  movement_flow: 'Ready to optimize how people move through your space?',
  material: 'Ready to discover materials that match your taste?',
  furniture: 'Ready to find the perfect furniture arrangement?',
};

interface UseCategoryUnlockOptions {
  eventBus: SkillEventBus | null;
  sessionId: string;
}

interface UseCategoryUnlockReturn {
  celebratingCategory: SwipeCategory | null;
  dismissCelebration: () => void;
}

export function useCategoryUnlock({
  eventBus,
  sessionId,
}: UseCategoryUnlockOptions): UseCategoryUnlockReturn {
  const [celebratingCategory, setCelebratingCategory] = useState<SwipeCategory | null>(null);
  const addMessage = useAgentStore((s) => s.addMessage);
  const unlockCategory = usePreferenceStore((s) => s.unlockCategory);
  const unlockedCategories = usePreferenceStore((s) => s.unlockedCategories);
  const prevUnlockedRef = useRef<SwipeCategory[]>(unlockedCategories);

  // Track which categories have already been announced to prevent duplicates
  // (both event bus and client-side detection can fire for the same unlock)
  const announcedCategoriesRef = useRef<Set<SwipeCategory>>(new Set());

  const dismissCelebration = useCallback(() => {
    setCelebratingCategory(null);
  }, []);

  // Announce unlock in chat (with deduplication)
  const announceUnlock = useCallback(
    (category: SwipeCategory) => {
      if (!sessionId) return;
      if (announcedCategoriesRef.current.has(category)) return;
      announcedCategoriesRef.current.add(category);

      const label = CATEGORY_LABELS[category];
      const prompt = CATEGORY_PROMPTS[category];
      const content = `You've unlocked **${label}**! ${prompt}`;

      const msg = {
        id: crypto.randomUUID(),
        sessionId,
        role: 'assistant' as const,
        content,
        messageType: 'system' as const,
        metadata: { categoryUnlocked: category },
        createdAt: new Date().toISOString(),
      };

      addMessage(msg);

      // Persist to DB
      supabase
        .from('agent_messages')
        .insert({
          id: msg.id,
          session_id: sessionId,
          role: msg.role,
          content: msg.content,
          message_type: msg.messageType,
          metadata: (msg.metadata ?? {}) as Json,
        })
        .then(({ error }) => {
          if (error) {
            console.error('Failed to persist category unlock message:', error);
          }
        });
    },
    [sessionId, addMessage],
  );

  // Listen to CATEGORY_UNLOCKED events from the event bus (fired by preference-engine)
  useEffect(() => {
    if (!eventBus) return;

    const handler = (event: SkillEvent<unknown>) => {
      const payload = event.payload as CategoryUnlockedPayload;
      const { category } = payload;
      unlockCategory(category);
      setCelebratingCategory(category);
      announceUnlock(category);
    };

    eventBus.on(CATEGORY_UNLOCKED, handler as Parameters<typeof eventBus.on>[1]);

    return () => {
      eventBus.off(CATEGORY_UNLOCKED, handler as Parameters<typeof eventBus.off>[1]);
    };
  }, [eventBus, unlockCategory, announceUnlock]);

  // Also detect client-side unlocks from the preference store
  // (recordSwipe in usePreferenceStore computes unlocks client-side for immediate UI feedback)
  useEffect(() => {
    const newCategories = unlockedCategories.filter(
      (cat) => !prevUnlockedRef.current.includes(cat),
    );

    if (newCategories.length > 0) {
      // Show celebration for the first newly unlocked category
      setCelebratingCategory(newCategories[0]);
      for (const cat of newCategories) {
        announceUnlock(cat);
      }
    }

    prevUnlockedRef.current = unlockedCategories;
  }, [unlockedCategories, announceUnlock]);

  // Update unlocked categories in the DB when they change
  useEffect(() => {
    const updateDb = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      await supabase
        .from('profiles')
        .update({ unlocked_categories: unlockedCategories })
        .eq('user_id', user.id);
    };

    // Only update if we have more than default categories
    if (unlockedCategories.length > 2) {
      updateDb();
    }
  }, [unlockedCategories]);

  return {
    celebratingCategory,
    dismissCelebration,
  };
}

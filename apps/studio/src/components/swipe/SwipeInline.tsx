import { useCallback, useState } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { SwipeStack } from './SwipeStack';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SurpriseReveal } from '@/components/gamification/SurpriseReveal';
import { PerfectMatchReveal } from '@/components/gamification/PerfectMatchReveal';
import { usePreferenceStore } from '@/stores/usePreferenceStore';
import { useAgentStore } from '@/stores/useAgentStore';
import { useSwipe } from '@/hooks/useSwipe';
import { generateDesignInsight, type DesignInsight } from '@/lib/badges';
import { supabase } from '@/lib/supabase';
import type { SwipeQueueItem } from '@/stores/types';
import type { SkillEventBus } from '@clawd/agent-core';
import type { Json } from '@/lib/database.types';

type SwipeDirection = 'left' | 'right' | 'up';

const CATEGORY_LABELS: Record<string, string> = {
  rendering: 'Rendering',
  floor_layout: 'Floor Layout',
  color_palette: 'Color Palette',
  axonometric: 'Axonometric',
  '3d_model': '3D Model',
  movement_flow: 'Movement Flow',
  material: 'Material',
  furniture: 'Furniture',
};

const SURPRISE_REVEAL_CHANCE = 0.1;

interface SwipeInlineProps {
  projectId: string;
  sessionId: string;
  eventBus: SkillEventBus | null;
}

export function SwipeInline({ projectId, sessionId, eventBus }: SwipeInlineProps) {
  const swipeQueue = usePreferenceStore((s) => s.swipeQueue);
  const activeCategory = usePreferenceStore((s) => s.activeCategory);
  const swipeCount = usePreferenceStore((s) => s.swipeCount);
  const tasteProfile = usePreferenceStore((s) => s.tasteProfile);
  const addMessage = useAgentStore((s) => s.addMessage);

  const { handleSwipe, endSession, isGenerating } = useSwipe({
    projectId,
    sessionId,
    eventBus,
  });

  // Surprise reveal state
  const [activeInsight, setActiveInsight] = useState<DesignInsight | null>(null);

  // Perfect match reveal state
  const [perfectMatchAction, setPerfectMatchAction] = useState<'liked' | 'passed' | null>(null);
  const [perfectMatchImageUrl, setPerfectMatchImageUrl] = useState<string | null>(null);

  // Filter queue by active category if set, otherwise show all pending
  const filteredQueue = activeCategory
    ? swipeQueue.filter((item) => item.category === activeCategory && item.status === 'pending')
    : swipeQueue.filter((item) => item.status === 'pending');

  const pendingCount = filteredQueue.length;

  const onSwipe = useCallback(
    (item: SwipeQueueItem, direction: SwipeDirection, durationMs: number) => {
      handleSwipe(item, direction, durationMs);

      const normalizedDirection = direction === 'up' ? 'right' : direction;

      // Check for Perfect Match interactions
      if (item.isPerfectMatch) {
        setPerfectMatchImageUrl(item.imageUrl);
        setPerfectMatchAction(normalizedDirection === 'right' ? 'liked' : 'passed');
        return; // Don't trigger surprise reveal on perfect match
      }

      // Surprise reveal — 10% chance after any swipe
      if (Math.random() < SURPRISE_REVEAL_CHANCE) {
        const insight = generateDesignInsight(tasteProfile);
        if (insight) {
          setActiveInsight(insight);
        }
      }
    },
    [handleSwipe, tasteProfile],
  );

  const handleDismissInsight = useCallback(() => {
    setActiveInsight(null);
  }, []);

  const handleDismissPerfectMatch = useCallback(() => {
    setPerfectMatchAction(null);
    setPerfectMatchImageUrl(null);
  }, []);

  const handleMicroConversation = useCallback(() => {
    if (!sessionId) return;

    const content =
      "I noticed you passed on a Perfect Match! What didn't feel right about that design? Your feedback helps me understand your taste better.";

    const msg = {
      id: crypto.randomUUID(),
      sessionId,
      role: 'assistant' as const,
      content,
      messageType: 'text' as const,
      metadata: { perfectMatchMicroConversation: true },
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
        if (error) console.error('Failed to persist micro-conversation:', error);
      });

    // End swipe mode so user can respond in chat
    endSession();
  }, [sessionId, addMessage, endSession]);

  const handleBackToChat = useCallback(() => {
    endSession();
  }, [endSession]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      className="flex flex-col gap-3 px-4 py-3"
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {activeCategory && (
            <Badge variant="outline" className="text-xs">
              {CATEGORY_LABELS[activeCategory] ?? activeCategory}
            </Badge>
          )}
          <span className="text-xs text-muted-foreground">
            {pendingCount} design{pendingCount !== 1 ? 's' : ''} · {swipeCount} swiped
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleBackToChat}
          className="h-8 gap-1.5 text-xs text-muted-foreground"
        >
          <X className="h-3.5 w-3.5" />
          Back to chat
        </Button>
      </div>

      {/* Swipe area — fills most of the screen */}
      <div className="relative mx-auto w-full max-w-md" style={{ aspectRatio: '3/4' }}>
        <SwipeStack items={filteredQueue} onSwipe={onSwipe} isGenerating={isGenerating} />
      </div>

      {/* Bottom spacer for hints */}
      <div className="h-6" />

      {/* Surprise Reveal overlay */}
      <SurpriseReveal insight={activeInsight} onDismiss={handleDismissInsight} />

      {/* Perfect Match Reveal overlay */}
      <PerfectMatchReveal
        action={perfectMatchAction}
        imageUrl={perfectMatchImageUrl}
        onDismiss={handleDismissPerfectMatch}
        onMicroConversation={handleMicroConversation}
      />
    </motion.div>
  );
}

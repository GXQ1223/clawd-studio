import { useCallback } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { SwipeStack } from './SwipeStack';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { usePreferenceStore } from '@/stores/usePreferenceStore';
import { useSwipe } from '@/hooks/useSwipe';
import type { SwipeQueueItem } from '@/stores/types';
import type { SkillEventBus } from '@clawd/agent-core';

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

interface SwipeInlineProps {
  projectId: string;
  sessionId: string;
  eventBus: SkillEventBus | null;
}

export function SwipeInline({ projectId, sessionId, eventBus }: SwipeInlineProps) {
  const swipeQueue = usePreferenceStore((s) => s.swipeQueue);
  const activeCategory = usePreferenceStore((s) => s.activeCategory);
  const swipeCount = usePreferenceStore((s) => s.swipeCount);

  const { handleSwipe, endSession } = useSwipe({
    projectId,
    sessionId,
    eventBus,
  });

  // Filter queue by active category if set, otherwise show all pending
  const filteredQueue = activeCategory
    ? swipeQueue.filter((item) => item.category === activeCategory && item.status === 'pending')
    : swipeQueue.filter((item) => item.status === 'pending');

  const pendingCount = filteredQueue.length;

  const onSwipe = useCallback(
    (item: SwipeQueueItem, direction: SwipeDirection, durationMs: number) => {
      handleSwipe(item, direction, durationMs);
    },
    [handleSwipe],
  );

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
        <SwipeStack items={filteredQueue} onSwipe={onSwipe} />
      </div>

      {/* Bottom spacer for hints */}
      <div className="h-6" />
    </motion.div>
  );
}

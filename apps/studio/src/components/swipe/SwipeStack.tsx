import { useState, useCallback, useRef } from 'react';
import {
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { SwipeCard } from './SwipeCard';
import { SwipeFeedback } from './SwipeFeedback';
import type { SwipeQueueItem } from '@/stores/types';

type SwipeDirection = 'left' | 'right' | 'up';

interface SwipeStackProps {
  items: SwipeQueueItem[];
  onSwipe: (item: SwipeQueueItem, direction: SwipeDirection, durationMs: number) => void;
  isGenerating?: boolean;
}

const SWIPE_X_THRESHOLD = 150;
const SWIPE_Y_THRESHOLD = 120;
const VELOCITY_THRESHOLD = 500;
const MAX_ROTATION = 15;
const VISIBLE_CARDS = 3;

export function SwipeStack({ items, onSwipe, isGenerating = false }: SwipeStackProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [feedbackDirection, setFeedbackDirection] = useState<'left' | 'right' | 'up' | null>(null);
  const dragStartTime = useRef<number>(0);

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-300, 0, 300], [-MAX_ROTATION, 0, MAX_ROTATION]);
  const opacity = useTransform(
    x,
    [-300, -100, 0, 100, 300],
    [0.5, 1, 1, 1, 0.5],
  );

  const pendingItems = items.filter((item) => item.status === 'pending');
  const visibleItems = pendingItems.slice(currentIndex, currentIndex + VISIBLE_CARDS);

  const handleDragStart = useCallback(() => {
    dragStartTime.current = Date.now();
  }, []);

  const handleDragEnd = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      const durationMs = Date.now() - dragStartTime.current;
      const { offset, velocity } = info;

      let direction: SwipeDirection | null = null;

      // Check up swipe first (save to project)
      if (
        offset.y < -SWIPE_Y_THRESHOLD ||
        velocity.y < -VELOCITY_THRESHOLD
      ) {
        direction = 'up';
      } else if (
        offset.x > SWIPE_X_THRESHOLD ||
        velocity.x > VELOCITY_THRESHOLD
      ) {
        direction = 'right';
      } else if (
        offset.x < -SWIPE_X_THRESHOLD ||
        velocity.x < -VELOCITY_THRESHOLD
      ) {
        direction = 'left';
      }

      if (direction && visibleItems[0]) {
        setFeedbackDirection(direction);

        // Delay advancing to let feedback animation play
        setTimeout(() => {
          onSwipe(visibleItems[0], direction!, durationMs);
          setCurrentIndex((prev) => prev + 1);
          setFeedbackDirection(null);
          x.set(0);
          y.set(0);
        }, 300);
      } else {
        // Snap back
        x.set(0);
        y.set(0);
      }
    },
    [visibleItems, onSwipe, x, y],
  );

  const handleFeedbackComplete = useCallback(() => {
    // Feedback animation is handled by the timeout above
  }, []);

  if (visibleItems.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        {isGenerating ? (
          <>
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">
              Generating designs based on your taste...
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            No more designs to swipe. Check back soon!
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      {/* Render cards in reverse so top card is rendered last (on top) */}
      {visibleItems
        .slice()
        .reverse()
        .map((item, reversedIdx) => {
          const idx = visibleItems.length - 1 - reversedIdx;
          const isTop = idx === 0;

          if (isTop) {
            return (
              <motion.div
                key={item.id}
                className="absolute inset-0 cursor-grab active:cursor-grabbing"
                style={{ x, y, rotate, opacity, zIndex: VISIBLE_CARDS }}
                drag
                dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
                dragElastic={1}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                transition={{
                  type: 'spring',
                  stiffness: 300,
                  damping: 30,
                }}
              >
                <SwipeCard item={item} />
                <SwipeFeedback
                  direction={feedbackDirection}
                  onComplete={handleFeedbackComplete}
                />
              </motion.div>
            );
          }

          // Background cards: slightly scaled down and offset
          const scale = 1 - idx * 0.04;
          const yOffset = idx * 8;

          return (
            <motion.div
              key={item.id}
              className="absolute inset-0"
              style={{ zIndex: VISIBLE_CARDS - idx }}
              initial={false}
              animate={{
                scale,
                y: yOffset,
                opacity: 1 - idx * 0.15,
              }}
              transition={{
                type: 'spring',
                stiffness: 300,
                damping: 30,
              }}
            >
              <SwipeCard item={item} />
            </motion.div>
          );
        })}

      {/* Swipe hints */}
      <div className="absolute -bottom-8 left-0 right-0 flex items-center justify-center gap-6 text-xs text-muted-foreground">
        <span>← Pass</span>
        <span>↑ Love it</span>
        <span>Like →</span>
      </div>
    </div>
  );
}

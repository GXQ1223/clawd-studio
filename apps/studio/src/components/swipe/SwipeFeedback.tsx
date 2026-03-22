import { memo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

type SwipeDirection = 'left' | 'right' | 'up' | null;

interface SwipeFeedbackProps {
  direction: SwipeDirection;
  onComplete: () => void;
}

const FEEDBACK_CONFIG: Record<
  Exclude<SwipeDirection, null>,
  { color: string; label: string }
> = {
  right: { color: 'rgba(34, 197, 94, 0.35)', label: 'Like' },
  left: { color: 'rgba(239, 68, 68, 0.35)', label: 'Pass' },
  up: { color: 'rgba(234, 179, 8, 0.35)', label: 'Love it' },
};

function SwipeFeedbackInner({ direction, onComplete }: SwipeFeedbackProps) {
  return (
    <AnimatePresence>
      {direction && (
        <motion.div
          key={direction}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          onAnimationComplete={onComplete}
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-2xl"
          style={{ backgroundColor: FEEDBACK_CONFIG[direction].color }}
        >
          <motion.span
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 1.2, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 20 }}
            className="text-2xl font-bold text-white drop-shadow-lg"
          >
            {FEEDBACK_CONFIG[direction].label}
          </motion.span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export const SwipeFeedback = memo(SwipeFeedbackInner);

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Flame } from 'lucide-react';
import { useStreak } from '@/hooks/useStreak';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export function StreakCounter() {
  const { currentStreak, nextMilestone, reachedMilestone, dismissMilestone } =
    useStreak();
  const [showMilestone, setShowMilestone] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevMilestoneRef = useRef(reachedMilestone);

  // Detect milestone changes via subscription callback pattern
  useEffect(() => {
    if (!reachedMilestone || reachedMilestone === prevMilestoneRef.current) {
      return;
    }
    prevMilestoneRef.current = reachedMilestone;

    // Use microtask to avoid synchronous setState in effect
    queueMicrotask(() => {
      setShowMilestone(true);
    });

    const timer = setTimeout(() => {
      setShowMilestone(false);
      dismissMilestone();
    }, 4000);
    timerRef.current = timer;

    return () => {
      clearTimeout(timer);
    };
  }, [reachedMilestone, dismissMilestone]);

  const isActive = currentStreak > 0;

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="relative">
            <motion.div
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-sm transition-colors ${
                isActive
                  ? 'bg-orange-500/15 text-orange-400'
                  : 'bg-muted text-muted-foreground'
              }`}
              animate={
                isActive
                  ? { scale: [1, 1.05, 1] }
                  : undefined
              }
              transition={{
                duration: 2,
                repeat: Infinity,
                repeatType: 'loop',
                ease: 'easeInOut',
              }}
            >
              <motion.div
                animate={
                  isActive
                    ? {
                        rotate: [-5, 5, -5],
                        scale: [1, 1.15, 1],
                      }
                    : undefined
                }
                transition={{
                  duration: 1.5,
                  repeat: Infinity,
                  repeatType: 'loop',
                  ease: 'easeInOut',
                }}
              >
                <Flame
                  className={`h-4 w-4 ${
                    isActive ? 'text-orange-400' : 'text-muted-foreground'
                  }`}
                />
              </motion.div>
              <span className="font-semibold tabular-nums">{currentStreak}</span>
            </motion.div>

            {/* Milestone celebration popup */}
            <AnimatePresence>
              {showMilestone && reachedMilestone && (
                <motion.div
                  initial={{ opacity: 0, y: -10, scale: 0.8 }}
                  animate={{ opacity: 1, y: 8, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.8 }}
                  className="absolute left-1/2 top-full z-50 -translate-x-1/2 whitespace-nowrap rounded-lg border border-orange-500/30 bg-orange-500/10 px-4 py-2 text-sm font-medium text-orange-300 shadow-lg backdrop-blur-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-lg">🔥</span>
                    <div>
                      <div className="font-semibold">
                        {reachedMilestone.days}-Day Streak!
                      </div>
                      <div className="text-xs text-orange-400">
                        {reachedMilestone.label}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="text-center">
          <p className="font-medium">
            {isActive
              ? `${currentStreak}-day streak`
              : 'No active streak'}
          </p>
          {nextMilestone && (
            <p className="text-xs text-muted-foreground">
              {nextMilestone.days - currentStreak} days to{' '}
              {nextMilestone.label}
            </p>
          )}
          {!nextMilestone && isActive && (
            <p className="text-xs text-muted-foreground">
              All milestones reached!
            </p>
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

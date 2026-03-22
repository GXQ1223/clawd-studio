import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Target, Check } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { useDailyChallenge } from '@/hooks/useDailyChallenge';

export function DailyChallengeBanner() {
  const {
    challenge,
    progress,
    isCompleted,
    announcementShown,
    showAnnouncement,
  } = useDailyChallenge();

  // Show announcement on first render if not shown yet
  // Use a ref to prevent double-fire in React Strict Mode
  const announcedRef = useRef(false);
  useEffect(() => {
    if (!announcementShown && challenge && !announcedRef.current) {
      announcedRef.current = true;
      showAnnouncement();
    }
  }, [announcementShown, challenge, showAnnouncement]);

  if (!challenge || !progress) return null;

  const progressPercent = Math.min(
    100,
    (progress.swipeCount / challenge.targetSwipes) * 100,
  );

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        className="overflow-hidden"
      >
        <div
          className={`mx-4 mb-2 rounded-xl border p-3 ${
            isCompleted
              ? 'border-green-500/30 bg-green-500/5'
              : 'border-border bg-card/50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-lg">
              {isCompleted ? (
                <Check className="h-4 w-4 text-green-400" />
              ) : (
                <span>{challenge.icon}</span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Target className="h-3 w-3 text-muted-foreground" />
                <span className="text-xs font-medium text-foreground">
                  {challenge.title}
                </span>
                {isCompleted && (
                  <span className="text-xs text-green-400">Complete!</span>
                )}
              </div>

              <p className="mt-0.5 text-[11px] leading-tight text-muted-foreground">
                {challenge.purpose}
              </p>

              <div className="mt-1 flex items-center gap-2">
                <Progress
                  value={progressPercent}
                  className="h-1 flex-1"
                />
                <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                  {progress.swipeCount}/{challenge.targetSwipes}
                </span>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

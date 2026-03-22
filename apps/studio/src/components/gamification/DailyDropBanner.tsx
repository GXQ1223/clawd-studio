import { useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePreferenceStore } from '@/stores/usePreferenceStore';
import { useUIStore } from '@/stores/useUIStore';

interface DailyDropBannerProps {
  onStartSwipe: () => void;
}

const DAILY_DROP_KEY = 'clawd_daily_drop_last_shown';

function getLocalDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function shouldShowBanner(): boolean {
  const today = getLocalDateString();
  const lastShown = localStorage.getItem(DAILY_DROP_KEY);
  return lastShown !== today;
}

export function DailyDropBanner({ onStartSwipe }: DailyDropBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const swipeQueue = usePreferenceStore((s) => s.swipeQueue);
  const swipeMode = useUIStore((s) => s.swipeMode);

  const pendingCount = swipeQueue.filter((q) => q.status === 'pending').length;
  const visible = !dismissed && shouldShowBanner() && pendingCount > 0 && !swipeMode;

  const handleStartSwipe = useCallback(() => {
    const today = getLocalDateString();
    localStorage.setItem(DAILY_DROP_KEY, today);
    setDismissed(true);
    onStartSwipe();
  }, [onStartSwipe]);

  const handleDismiss = useCallback(() => {
    const today = getLocalDateString();
    localStorage.setItem(DAILY_DROP_KEY, today);
    setDismissed(true);
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, height: 0, marginBottom: 0 }}
          animate={{ opacity: 1, height: 'auto', marginBottom: 8 }}
          exit={{ opacity: 0, height: 0, marginBottom: 0 }}
          className="overflow-hidden"
        >
          <div className="relative mx-4 rounded-xl border border-primary/20 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-4">
            <button
              onClick={handleDismiss}
              className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3">
              <motion.div
                animate={{ rotate: [0, 15, -15, 0] }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  repeatType: 'loop',
                  ease: 'easeInOut',
                }}
              >
                <Sparkles className="h-8 w-8 text-primary" />
              </motion.div>

              <div className="flex-1">
                <h3 className="text-sm font-semibold text-foreground">
                  Your daily designs are ready!
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {pendingCount} fresh design{pendingCount !== 1 ? 's' : ''}{' '}
                  waiting for you to explore.
                </p>
              </div>

              <Button
                size="sm"
                onClick={handleStartSwipe}
                className="shrink-0"
              >
                Start Swiping
              </Button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

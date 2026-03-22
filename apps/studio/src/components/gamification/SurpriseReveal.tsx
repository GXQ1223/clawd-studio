import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { DesignInsight } from '@/lib/badges';

interface SurpriseRevealProps {
  insight: DesignInsight | null;
  onDismiss: () => void;
}

export function SurpriseReveal({ insight, onDismiss }: SurpriseRevealProps) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (insight) {
      timerRef.current = setTimeout(onDismiss, 6000);
    }

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [insight, onDismiss]);

  return (
    <AnimatePresence>
      {insight && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
          onClick={onDismiss}
        >
          <motion.div
            initial={{ scale: 0.6, opacity: 0, y: 30 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.8, opacity: 0, y: -20 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="relative mx-4 max-w-sm rounded-2xl border border-amber-500/30 bg-gradient-to-b from-amber-500/10 to-card p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close button */}
            <Button
              variant="ghost"
              size="sm"
              onClick={onDismiss}
              className="absolute right-2 top-2 h-7 w-7 p-0 text-muted-foreground"
            >
              <X className="h-4 w-4" />
            </Button>

            {/* Header */}
            <div className="flex items-center gap-2 mb-3">
              <motion.div
                animate={{ rotate: [0, 15, -15, 0] }}
                transition={{ duration: 0.6, delay: 0.3 }}
              >
                <Sparkles className="h-5 w-5 text-amber-400" />
              </motion.div>
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Design Insight
              </span>
            </div>

            {/* Title */}
            <motion.h3
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2 }}
              className="text-lg font-bold text-foreground mb-2"
            >
              {insight.title}
            </motion.h3>

            {/* Message */}
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="text-sm text-muted-foreground leading-relaxed"
              dangerouslySetInnerHTML={{
                __html: insight.message
                  .replace(/\*\*(.*?)\*\*/g, '<strong class="text-foreground">$1</strong>'),
              }}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

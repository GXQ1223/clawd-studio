import { useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

type PerfectMatchAction = 'liked' | 'passed' | null;

interface PerfectMatchRevealProps {
  action: PerfectMatchAction;
  imageUrl: string | null;
  onDismiss: () => void;
  onMicroConversation?: () => void;
}

// Pre-computed celebration particles
const CELEBRATION_PARTICLES = Array.from({ length: 16 }, (_, i) => {
  const angle = (i / 16) * Math.PI * 2;
  const distanceSeed = ((i * 7 + 3) % 10) / 10;
  const distance = 80 + distanceSeed * 60;
  const x = Math.cos(angle) * distance;
  const y = Math.sin(angle) * distance;
  const size = 3 + ((i * 11 + 7) % 6);
  const colors = ['#f59e0b', '#fbbf24', '#fcd34d', '#f97316', '#fde68a'];
  const color = colors[i % colors.length];
  return { x, y, size, color, delay: i * 0.03 };
});

function CelebrationParticle({ index }: { index: number }) {
  const p = CELEBRATION_PARTICLES[index];
  return (
    <motion.div
      className="absolute left-1/2 top-1/2 rounded-full"
      style={{
        width: p.size,
        height: p.size,
        backgroundColor: p.color,
      }}
      initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
      animate={{ x: p.x, y: p.y, opacity: 0, scale: 0 }}
      transition={{ duration: 1, ease: 'easeOut', delay: p.delay }}
    />
  );
}

const PARTICLE_INDICES = Array.from({ length: 16 }, (_, i) => i);

export function PerfectMatchReveal({
  action,
  imageUrl,
  onDismiss,
  onMicroConversation,
}: PerfectMatchRevealProps) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (action === 'liked') {
      timerRef.current = setTimeout(onDismiss, 4000);
    }
    // 'passed' stays until user interacts

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [action, onDismiss]);

  const content = useMemo(() => {
    if (action === 'liked') {
      return {
        title: 'Perfect Match!',
        subtitle: 'This design was made for you',
        showParticles: true,
      };
    }
    if (action === 'passed') {
      return {
        title: 'You passed on a Perfect Match',
        subtitle: 'Tell me what didn\'t work — it helps me learn your taste even better.',
        showParticles: false,
      };
    }
    return null;
  }, [action]);

  return (
    <AnimatePresence>
      {action && content && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={action === 'liked' ? onDismiss : undefined}
        >
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="relative mx-4 flex max-w-sm flex-col items-center gap-4 rounded-2xl border-2 border-amber-500/50 bg-gradient-to-b from-amber-500/10 to-card p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Celebration particles for liked */}
            {content.showParticles && (
              <div className="pointer-events-none absolute inset-0">
                {PARTICLE_INDICES.map((i) => (
                  <CelebrationParticle key={i} index={i} />
                ))}
              </div>
            )}

            {/* Image thumbnail */}
            {imageUrl && (
              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.1 }}
                className="h-32 w-full overflow-hidden rounded-xl border-2 border-amber-500/30"
              >
                <img
                  src={imageUrl}
                  alt="Perfect Match design"
                  className="h-full w-full object-cover"
                />
              </motion.div>
            )}

            {/* Heart icon for liked */}
            {action === 'liked' && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: [0, 1.3, 1] }}
                transition={{ delay: 0.2, duration: 0.5 }}
              >
                <Heart className="h-10 w-10 fill-amber-400 text-amber-400" />
              </motion.div>
            )}

            {/* Title */}
            <motion.h3
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="text-lg font-bold text-foreground text-center"
            >
              {content.title}
            </motion.h3>

            {/* Subtitle */}
            <motion.p
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="text-sm text-muted-foreground text-center"
            >
              {content.subtitle}
            </motion.p>

            {/* Actions for passed */}
            {action === 'passed' && (
              <motion.div
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="flex gap-2 mt-2"
              >
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => {
                    onMicroConversation?.();
                    onDismiss();
                  }}
                  className="bg-amber-500 hover:bg-amber-600 text-black font-semibold"
                >
                  Tell you why
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onDismiss}
                  className="text-muted-foreground"
                >
                  <X className="mr-1 h-3.5 w-3.5" />
                  Skip
                </Button>
              </motion.div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

import { useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Unlock, Sparkles } from 'lucide-react';
import type { SwipeCategory } from '@/stores/types';

const CATEGORY_INFO: Record<SwipeCategory, { label: string; description: string; emoji: string }> = {
  rendering: { label: 'Rendering', description: 'Photorealistic renders', emoji: '🎨' },
  floor_layout: { label: 'Floor Layout', description: 'Top-down floor plan variations', emoji: '📐' },
  color_palette: { label: 'Color Palette', description: 'Curated color palette cards', emoji: '🌈' },
  axonometric: { label: 'Axonometric', description: 'Axon/isometric drawings', emoji: '📊' },
  '3d_model': { label: '3D Model', description: 'Interactive 3D models', emoji: '🧊' },
  movement_flow: { label: 'Movement Flow', description: 'Circulation diagrams', emoji: '🔄' },
  material: { label: 'Material', description: 'Material sample cards', emoji: '🪨' },
  furniture: { label: 'Furniture', description: 'Room layout variations', emoji: '🛋️' },
};

// Pre-computed particle layout (pure data, no randomness during render)
const PARTICLE_DATA = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * Math.PI * 2;
  // Use deterministic "randomness" based on index
  const distanceSeed = ((i * 7 + 3) % 10) / 10;
  const sizeSeed = ((i * 13 + 5) % 10) / 10;
  const distance = 60 + distanceSeed * 40;
  const size = 4 + sizeSeed * 4;
  const x = Math.cos(angle) * distance;
  const y = Math.sin(angle) * distance;
  const colors = ['#f59e0b', '#8b5cf6', '#ec4899', '#10b981', '#3b82f6'];
  const color = colors[i % colors.length];
  return { x, y, size, color };
});

function Particle({ index }: { index: number }) {
  const data = PARTICLE_DATA[index];

  return (
    <motion.div
      className="absolute left-1/2 top-1/2 rounded-full"
      style={{ width: data.size, height: data.size, backgroundColor: data.color }}
      initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
      animate={{ x: data.x, y: data.y, opacity: 0, scale: 0 }}
      transition={{ duration: 0.8, ease: 'easeOut', delay: index * 0.02 }}
    />
  );
}

const PARTICLE_INDICES = Array.from({ length: 12 }, (_, i) => i);

interface CategoryUnlockProps {
  category: SwipeCategory | null;
  onDismiss: () => void;
}

export function CategoryUnlock({ category, onDismiss }: CategoryUnlockProps) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (category) {
      timerRef.current = setTimeout(() => {
        onDismiss();
      }, 4000);
    }

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [category, onDismiss]);

  const info = useMemo(
    () => (category ? CATEGORY_INFO[category] : null),
    [category],
  );

  return (
    <AnimatePresence>
      {category && info && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={onDismiss}
        >
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="relative flex flex-col items-center gap-4 rounded-2xl border border-primary/30 bg-card p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Particles */}
            <div className="pointer-events-none absolute inset-0">
              {PARTICLE_INDICES.map((i) => (
                <Particle key={i} index={i} />
              ))}
            </div>

            {/* Unlock icon animation */}
            <motion.div
              initial={{ rotate: -10 }}
              animate={{ rotate: 0 }}
              transition={{ type: 'spring', stiffness: 200, damping: 15, delay: 0.2 }}
              className="relative"
            >
              <motion.div
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.1, type: 'spring', stiffness: 300, damping: 20 }}
                className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/20"
              >
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 1, 1] }}
                  transition={{ delay: 0.3, duration: 0.5 }}
                >
                  <Unlock className="h-8 w-8 text-primary" />
                </motion.div>
              </motion.div>

              {/* Sparkle accents */}
              <motion.div
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="absolute -right-2 -top-2"
              >
                <Sparkles className="h-5 w-5 text-amber-400" />
              </motion.div>
            </motion.div>

            {/* Category emoji */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="text-4xl"
            >
              {info.emoji}
            </motion.div>

            {/* Text */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="text-center"
            >
              <h3 className="text-lg font-bold text-foreground">
                Category Unlocked!
              </h3>
              <p className="mt-1 text-sm font-semibold text-primary">
                {info.label}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {info.description}
              </p>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export { CATEGORY_INFO };

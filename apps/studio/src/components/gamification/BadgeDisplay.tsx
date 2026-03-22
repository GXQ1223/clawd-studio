import { motion, AnimatePresence } from 'framer-motion';
import { BADGE_DEFINITIONS, type BadgeDefinition } from '@/lib/badges';
import { usePreferenceStore } from '@/stores/usePreferenceStore';

interface BadgeItemProps {
  badge: BadgeDefinition;
  earned: boolean;
  index: number;
}

function BadgeItem({ badge, earned, index }: BadgeItemProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: index * 0.05, type: 'spring', stiffness: 300, damping: 25 }}
      className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition-colors ${
        earned
          ? 'border-primary/40 bg-primary/5'
          : 'border-border bg-card opacity-40 grayscale'
      }`}
    >
      <span className="text-2xl">{badge.icon}</span>
      <span className="text-xs font-semibold text-foreground leading-tight">
        {badge.name}
      </span>
      {earned && (
        <span className="text-[10px] text-muted-foreground leading-tight">
          {badge.description}
        </span>
      )}
    </motion.div>
  );
}

export function BadgeDisplay() {
  const badges = usePreferenceStore((s) => s.badges);

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-foreground">Style Badges</h3>
      <div className="grid grid-cols-3 gap-2">
        <AnimatePresence initial={false}>
          {BADGE_DEFINITIONS.map((def, idx) => (
            <BadgeItem
              key={def.key}
              badge={def}
              earned={badges.includes(def.key)}
              index={idx}
            />
          ))}
        </AnimatePresence>
      </div>
      <p className="text-[10px] text-muted-foreground">
        {badges.length} of {BADGE_DEFINITIONS.length} earned
      </p>
    </div>
  );
}

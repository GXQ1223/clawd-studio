import { motion } from 'framer-motion';
import { Lock, Check } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { usePreferenceStore } from '@/stores/usePreferenceStore';
import { CATEGORY_UNLOCK_THRESHOLDS } from '@/stores/usePreferenceStore';
import { CATEGORY_INFO } from './CategoryUnlock';
import type { SwipeCategory } from '@/stores/types';

interface CategoryTier {
  threshold: number;
  categories: SwipeCategory[];
}

function TierRow({
  tier,
  unlockedCategories,
  swipeCount,
}: {
  tier: CategoryTier;
  unlockedCategories: SwipeCategory[];
  swipeCount: number;
}) {
  const isUnlocked = swipeCount >= tier.threshold;

  // Compute progress toward this tier
  const prevThresholds = CATEGORY_UNLOCK_THRESHOLDS
    .filter((t) => t.threshold < tier.threshold)
    .map((t) => t.threshold);
  const prevThreshold = prevThresholds.length > 0 ? Math.max(...prevThresholds) : 0;
  const rangeSize = tier.threshold - prevThreshold;
  const progress = isUnlocked
    ? 100
    : rangeSize > 0
      ? Math.min(100, Math.max(0, ((swipeCount - prevThreshold) / rangeSize) * 100))
      : 0;

  return (
    <div className="space-y-2">
      {/* Threshold label */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          {tier.threshold === 0 ? 'Starter' : `${tier.threshold} swipes`}
        </span>
        {isUnlocked ? (
          <Check className="h-3.5 w-3.5 text-green-400" />
        ) : (
          <span className="text-xs tabular-nums text-muted-foreground">
            {swipeCount}/{tier.threshold}
          </span>
        )}
      </div>

      {/* Progress bar (hidden for already unlocked tiers) */}
      {!isUnlocked && tier.threshold > 0 && (
        <Progress value={progress} className="h-1.5" />
      )}

      {/* Category pills */}
      <div className="flex flex-wrap gap-1.5">
        {tier.categories.map((cat) => {
          const info = CATEGORY_INFO[cat];
          const catUnlocked = unlockedCategories.includes(cat);

          return (
            <motion.div
              key={cat}
              initial={false}
              animate={{
                opacity: catUnlocked ? 1 : 0.5,
                scale: catUnlocked ? 1 : 0.95,
              }}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ${
                catUnlocked
                  ? 'border border-primary/30 bg-primary/10 text-foreground'
                  : 'border border-border bg-muted/50 text-muted-foreground'
              }`}
            >
              {catUnlocked ? (
                <span className="text-sm">{info.emoji}</span>
              ) : (
                <Lock className="h-3 w-3" />
              )}
              <span className="font-medium">{info.label}</span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export function CategoryProgress() {
  const swipeCount = usePreferenceStore((s) => s.swipeCount);
  const unlockedCategories = usePreferenceStore((s) => s.unlockedCategories);

  const totalCategories = 8;
  const unlockedCount = unlockedCategories.length;

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">
          Category Progress
        </h3>
        <span className="text-xs text-muted-foreground">
          {unlockedCount}/{totalCategories} unlocked
        </span>
      </div>

      <div className="space-y-4">
        {CATEGORY_UNLOCK_THRESHOLDS.map((tier) => (
          <TierRow
            key={tier.threshold}
            tier={tier}
            unlockedCategories={unlockedCategories}
            swipeCount={swipeCount}
          />
        ))}
      </div>
    </div>
  );
}

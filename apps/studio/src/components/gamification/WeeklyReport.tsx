import { motion } from 'framer-motion';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Trophy,
  Flame,
  Star,
} from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';

// ─── Types ──────────────────────────────────────────────────────────────────

interface CategoryStat {
  category: string;
  totalSwipes: number;
  likes: number;
  dislikes: number;
  likeRate: number;
}

interface ProfileChange {
  dimension: string;
  type: string;
  oldValue: number;
  newValue: number;
  delta: number;
}

interface WeeklyReportData {
  totalSwipes: number;
  categoryStats: CategoryStat[];
  topCategory: string | null;
  designOfTheWeek: { imageUrl: string; category: string; prompt: string } | null;
  profileChanges: ProfileChange[];
  confidenceDelta: number;
  newBadges: string[];
  streakDays: number;
}

interface WeeklyReportProps {
  data: WeeklyReportData;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const CATEGORY_LABELS: Record<string, string> = {
  rendering: 'Rendering',
  floor_layout: 'Floor Layout',
  color_palette: 'Color Palette',
  axonometric: 'Axonometric',
  '3d_model': '3D Model',
  movement_flow: 'Movement Flow',
  material: 'Material',
  furniture: 'Furniture',
};

function getCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category.replace(/_/g, ' ');
}

// ─── Component ──────────────────────────────────────────────────────────────

export function WeeklyReport({ data }: WeeklyReportProps) {
  const {
    totalSwipes,
    categoryStats,
    topCategory,
    profileChanges,
    confidenceDelta,
    newBadges,
    streakDays,
    designOfTheWeek,
  } = data;

  if (totalSwipes === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-4 rounded-xl border border-border bg-card/50 p-4"
      >
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <BarChart3 className="h-4 w-4" />
          <span>No swipes this week. Let&apos;s get back to discovering your style!</span>
        </div>
      </motion.div>
    );
  }

  const maxSwipes = Math.max(...categoryStats.map((s) => s.totalSwipes), 1);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-4 space-y-4 rounded-xl border border-primary/20 bg-gradient-to-b from-primary/5 to-transparent p-5"
    >
      {/* Header */}
      <div className="flex items-center gap-2">
        <BarChart3 className="h-5 w-5 text-primary" />
        <h3 className="text-sm font-semibold text-foreground">
          Weekly Taste Report
        </h3>
      </div>

      {/* Total swipes */}
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-bold tabular-nums text-foreground">
          {totalSwipes}
        </span>
        <span className="text-sm text-muted-foreground">
          designs swiped this week
        </span>
      </div>

      {/* Category breakdown */}
      {categoryStats.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            By Category
          </p>
          {categoryStats.map((stat) => (
            <div key={stat.category} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  {getCategoryLabel(stat.category)}
                </span>
                <span className="tabular-nums text-foreground">
                  {stat.totalSwipes} ({Math.round(stat.likeRate * 100)}% liked)
                </span>
              </div>
              <Progress
                value={(stat.totalSwipes / maxSwipes) * 100}
                className="h-1.5"
              />
            </div>
          ))}
        </div>
      )}

      {/* Top category highlight */}
      {topCategory && (
        <div className="flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-xs">
          <Star className="h-3.5 w-3.5 text-primary" />
          <span className="text-foreground">
            Most active: <strong>{getCategoryLabel(topCategory)}</strong>
          </span>
        </div>
      )}

      {/* Taste evolution */}
      {profileChanges.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Taste Evolution
          </p>
          {profileChanges.slice(0, 3).map((change) => {
            const label = change.dimension.replace(/_/g, ' ');
            const isPositive = change.delta > 0;
            const Icon = isPositive ? TrendingUp : TrendingDown;
            return (
              <div
                key={`${change.type}-${change.dimension}`}
                className="flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-1.5">
                  <Icon
                    className={`h-3 w-3 ${
                      isPositive ? 'text-green-400' : 'text-red-400'
                    }`}
                  />
                  <span className="capitalize text-foreground">{label}</span>
                </div>
                <span
                  className={`tabular-nums ${
                    isPositive ? 'text-green-400' : 'text-red-400'
                  }`}
                >
                  {isPositive ? '+' : ''}
                  {Math.round(change.delta * 100)}%
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Confidence change */}
      {confidenceDelta !== 0 && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {confidenceDelta > 0 ? (
            <TrendingUp className="h-3 w-3 text-green-400" />
          ) : (
            <TrendingDown className="h-3 w-3 text-red-400" />
          )}
          <span>
            Taste confidence{' '}
            <span
              className={
                confidenceDelta > 0 ? 'text-green-400' : 'text-red-400'
              }
            >
              {confidenceDelta > 0 ? '+' : ''}
              {Math.round(confidenceDelta * 100)}%
            </span>{' '}
            this week
          </span>
        </div>
      )}

      {/* New badges */}
      {newBadges.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            New Badges
          </p>
          <div className="flex flex-wrap gap-1.5">
            {newBadges.map((badge) => (
              <Badge key={badge} variant="secondary" className="text-xs">
                <Trophy className="mr-1 h-3 w-3" />
                {badge.replace(/_/g, ' ')}
              </Badge>
            ))}
          </div>
        </div>
      )}

      {/* Streak */}
      {streakDays > 0 && (
        <div className="flex items-center gap-2 text-xs text-orange-400">
          <Flame className="h-3.5 w-3.5" />
          <span>
            Current streak: <strong>{streakDays} days</strong>
          </span>
        </div>
      )}

      {/* Design of the Week */}
      {designOfTheWeek && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Design of the Week
          </p>
          <div className="overflow-hidden rounded-lg border border-border">
            <img
              src={designOfTheWeek.imageUrl}
              alt="Design of the Week"
              className="aspect-video w-full object-cover"
            />
            <div className="bg-card/80 px-3 py-2 text-xs text-muted-foreground">
              {getCategoryLabel(designOfTheWeek.category)}
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}

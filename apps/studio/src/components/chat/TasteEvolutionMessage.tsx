import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, TrendingDown } from 'lucide-react';

// ─── Types ──────────────────────────────────────────────────────────────────

interface DimensionDelta {
  dimension: string;
  signalType: string;
  before: number;
  after: number;
  delta: number;
}

export interface TasteEvolutionData {
  deltas: DimensionDelta[];
  confidenceBefore: number;
  confidenceAfter: number;
}

interface TasteEvolutionMessageProps {
  data: TasteEvolutionData;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const DIMENSION_LABELS: Record<string, string> = {
  minimalist: 'Minimalist',
  industrial: 'Industrial',
  mid_century_modern: 'Mid-Century Modern',
  scandinavian: 'Scandinavian',
  maximalist: 'Maximalist',
  japanese: 'Japanese',
  art_deco: 'Art Deco',
  rustic: 'Rustic',
  contemporary: 'Contemporary',
  biophilic: 'Biophilic',
  warm_tones: 'Warm Tones',
  cool_tones: 'Cool Tones',
  neutrals: 'Neutrals',
  earth_tones: 'Earth Tones',
  pastels: 'Pastels',
  bold_accents: 'Bold Accents',
  natural_wood: 'Natural Wood',
  concrete: 'Concrete',
  marble: 'Marble',
  brass: 'Brass',
  fabric_linen: 'Linen',
  glass: 'Glass',
  steel: 'Steel',
  open_plan: 'Open Plan',
  high_ceilings: 'High Ceilings',
  natural_light: 'Natural Light',
  cozy_intimate: 'Cozy & Intimate',
  symmetrical: 'Symmetrical',
  island_kitchen: 'Island Kitchen',
  l_shaped: 'L-Shaped',
  open_flow: 'Open Flow',
  defined_rooms: 'Defined Rooms',
  central_courtyard: 'Central Courtyard',
  low_profile: 'Low Profile',
  organic_shapes: 'Organic Shapes',
  modular: 'Modular',
  statement_pieces: 'Statement Pieces',
  built_in: 'Built-In',
};

function formatLabel(dimension: string): string {
  return DIMENSION_LABELS[dimension] ?? dimension.replace(/_/g, ' ');
}

// ─── Mini Radar Chart ───────────────────────────────────────────────────────

function MiniRadarChart({ deltas }: { deltas: DimensionDelta[] }) {
  // Show top 6 dimensions by absolute delta for the radar
  const topDims = useMemo(() => {
    return [...deltas]
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .slice(0, 6);
  }, [deltas]);

  if (topDims.length < 3) return null;

  const size = 120;
  const cx = size / 2;
  const cy = size / 2;
  const maxRadius = size / 2 - 16;

  const pointsForValues = (values: number[]) => {
    return values.map((val, i) => {
      const angle = (Math.PI * 2 * i) / values.length - Math.PI / 2;
      const r = Math.max(0, Math.min(1, Math.abs(val))) * maxRadius;
      return {
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle),
      };
    });
  };

  const beforePoints = pointsForValues(topDims.map((d) => d.before));
  const afterPoints = pointsForValues(topDims.map((d) => d.after));

  const toPath = (pts: { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ') + 'Z';

  // Grid lines
  const gridLevels = [0.25, 0.5, 0.75, 1.0];

  return (
    <svg width={size} height={size} className="shrink-0">
      {/* Grid */}
      {gridLevels.map((level) => {
        const pts = topDims.map((_, i) => {
          const angle = (Math.PI * 2 * i) / topDims.length - Math.PI / 2;
          const r = level * maxRadius;
          return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
        });
        return (
          <polygon
            key={level}
            points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="currentColor"
            strokeWidth={0.5}
            className="text-border"
          />
        );
      })}

      {/* Axes */}
      {topDims.map((_, i) => {
        const angle = (Math.PI * 2 * i) / topDims.length - Math.PI / 2;
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={cx + maxRadius * Math.cos(angle)}
            y2={cy + maxRadius * Math.sin(angle)}
            stroke="currentColor"
            strokeWidth={0.5}
            className="text-border"
          />
        );
      })}

      {/* Before shape (faded) */}
      <path
        d={toPath(beforePoints)}
        fill="currentColor"
        fillOpacity={0.08}
        stroke="currentColor"
        strokeWidth={1}
        strokeDasharray="3,3"
        className="text-muted-foreground"
      />

      {/* After shape (solid) */}
      <motion.path
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3, duration: 0.5 }}
        d={toPath(afterPoints)}
        fill="hsl(var(--primary))"
        fillOpacity={0.15}
        stroke="hsl(var(--primary))"
        strokeWidth={1.5}
      />

      {/* Labels */}
      {topDims.map((dim, i) => {
        const angle = (Math.PI * 2 * i) / topDims.length - Math.PI / 2;
        const labelR = maxRadius + 12;
        const x = cx + labelR * Math.cos(angle);
        const y = cy + labelR * Math.sin(angle);
        return (
          <text
            key={dim.dimension}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            className="fill-muted-foreground text-[7px]"
          >
            {formatLabel(dim.dimension).slice(0, 10)}
          </text>
        );
      })}
    </svg>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────

export function TasteEvolutionMessage({ data }: TasteEvolutionMessageProps) {
  const { deltas, confidenceBefore, confidenceAfter } = data;

  // Top 3 deltas by magnitude
  const topChanges = useMemo(() => {
    return [...deltas]
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .slice(0, 3);
  }, [deltas]);

  const confidenceDelta = confidenceAfter - confidenceBefore;
  const hasChanges = topChanges.length > 0 || Math.abs(confidenceDelta) > 0.01;

  if (!hasChanges) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex justify-start px-4 py-1"
    >
      <div className="max-w-[85%] overflow-hidden rounded-2xl border border-primary/20 bg-primary/5">
        <div className="px-4 py-3">
          <p className="mb-2 text-xs font-medium text-foreground">
            Your taste is evolving
          </p>

          <div className="flex items-start gap-3">
            {/* Mini radar chart */}
            {deltas.length >= 3 && <MiniRadarChart deltas={deltas} />}

            {/* Dimension changes */}
            <div className="min-w-0 flex-1 space-y-1.5">
              {topChanges.map((change) => (
                <div
                  key={change.dimension}
                  className="flex items-center gap-2 text-xs"
                >
                  {change.delta > 0 ? (
                    <TrendingUp className="h-3 w-3 shrink-0 text-green-400" />
                  ) : (
                    <TrendingDown className="h-3 w-3 shrink-0 text-orange-400" />
                  )}
                  <span className="truncate text-foreground">
                    {formatLabel(change.dimension)}
                  </span>
                  <span
                    className={
                      change.delta > 0 ? 'text-green-400' : 'text-orange-400'
                    }
                  >
                    {change.delta > 0 ? '+' : ''}
                    {(change.delta * 100).toFixed(0)}%
                  </span>
                </div>
              ))}

              {/* Confidence delta */}
              <div className="mt-2 border-t border-border pt-1.5 text-[11px] text-muted-foreground">
                AI Confidence: {(confidenceBefore * 100).toFixed(0)}%
                {' \u2192 '}
                {(confidenceAfter * 100).toFixed(0)}%
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

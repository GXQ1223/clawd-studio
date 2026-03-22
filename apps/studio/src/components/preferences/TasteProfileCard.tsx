import { memo, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import type { TasteProfile, SwipeCategory } from '@/stores/types';

// ─── Types ──────────────────────────────────────────────────────────────────

interface TasteProfileCardProps {
  profile: TasteProfile;
  swipeCount: number;
  unlockedCategories: SwipeCategory[];
}

// ─── Constants ──────────────────────────────────────────────────────────────

const CATEGORY_LABELS: Record<SwipeCategory, string> = {
  rendering: 'Rendering',
  floor_layout: 'Floor Layout',
  color_palette: 'Color Palette',
  axonometric: 'Axonometric',
  '3d_model': '3D Model',
  movement_flow: 'Movement Flow',
  material: 'Material',
  furniture: 'Furniture',
};

const ALL_CATEGORIES: SwipeCategory[] = [
  'rendering',
  'color_palette',
  'floor_layout',
  'material',
  'axonometric',
  'furniture',
  'movement_flow',
  '3d_model',
];

const COLOR_SWATCH_MAP: Record<string, string> = {
  warm_tones: '#E07A5F',
  cool_tones: '#81B29A',
  neutrals: '#B5B5B5',
  earth_tones: '#8B6F47',
  pastels: '#F2CC8F',
  bold_accents: '#E63946',
};

const MATERIAL_ICONS: Record<string, string> = {
  natural_wood: '🪵',
  concrete: '🧱',
  marble: '🪨',
  brass: '✨',
  fabric_linen: '🧶',
  glass: '🪟',
  steel: '⚙️',
};

// ─── Radar Chart (SVG) ─────────────────────────────────────────────────────

interface RadarChartProps {
  data: Record<string, number>;
}

function RadarChart({ data }: RadarChartProps) {
  const entries = Object.entries(data).filter(([, v]) => v !== 0);
  if (entries.length < 3) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
        Keep swiping to build your style profile
      </div>
    );
  }

  const cx = 120;
  const cy = 120;
  const maxR = 90;
  const levels = 4;
  const count = entries.length;

  const angleStep = (2 * Math.PI) / count;

  const gridPaths: string[] = [];
  for (let l = 1; l <= levels; l++) {
    const r = (maxR / levels) * l;
    const points = Array.from({ length: count }, (_, i) => {
      const angle = angleStep * i - Math.PI / 2;
      return `${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`;
    });
    gridPaths.push(points.join(' '));
  }

  const dataPoints = entries.map(([, value], i) => {
    const normalized = Math.max(0, Math.min(1, (value + 1) / 2));
    const r = normalized * maxR;
    const angle = angleStep * i - Math.PI / 2;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  });

  const dataPath = dataPoints
    .map((p) => `${p.x},${p.y}`)
    .join(' ');

  const labels = entries.map(([key], i) => {
    const angle = angleStep * i - Math.PI / 2;
    const labelR = maxR + 18;
    return {
      x: cx + labelR * Math.cos(angle),
      y: cy + labelR * Math.sin(angle),
      text: key.replace(/_/g, ' '),
      anchor: Math.abs(Math.cos(angle)) < 0.01
        ? 'middle' as const
        : Math.cos(angle) > 0
          ? 'start' as const
          : 'end' as const,
    };
  });

  return (
    <svg viewBox="0 0 240 240" className="mx-auto h-48 w-48">
      {/* Grid lines */}
      {gridPaths.map((points, i) => (
        <polygon
          key={i}
          points={points}
          fill="none"
          stroke="hsl(var(--border))"
          strokeWidth="0.5"
          opacity={0.4}
        />
      ))}

      {/* Axis lines */}
      {entries.map((_, i) => {
        const angle = angleStep * i - Math.PI / 2;
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={cx + maxR * Math.cos(angle)}
            y2={cy + maxR * Math.sin(angle)}
            stroke="hsl(var(--border))"
            strokeWidth="0.5"
            opacity={0.3}
          />
        );
      })}

      {/* Data polygon */}
      <polygon
        points={dataPath}
        fill="hsl(var(--primary))"
        fillOpacity={0.2}
        stroke="hsl(var(--primary))"
        strokeWidth="1.5"
      />

      {/* Data points */}
      {dataPoints.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r="3"
          fill="hsl(var(--primary))"
        />
      ))}

      {/* Labels */}
      {labels.map((label, i) => (
        <text
          key={i}
          x={label.x}
          y={label.y}
          textAnchor={label.anchor}
          dominantBaseline="central"
          className="fill-muted-foreground text-[7px]"
        >
          {label.text}
        </text>
      ))}
    </svg>
  );
}

// ─── Color Swatches ─────────────────────────────────────────────────────────

interface ColorSwatchesProps {
  preferences: Record<string, number>;
}

function ColorSwatches({ preferences }: ColorSwatchesProps) {
  const sorted = useMemo(
    () =>
      Object.entries(preferences)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 6),
    [preferences],
  );

  if (sorted.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No color data yet</p>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {sorted.map(([key, value]) => {
        const color = COLOR_SWATCH_MAP[key] ?? '#888888';
        const opacity = Math.max(0.2, (value + 1) / 2);
        return (
          <div key={key} className="flex flex-col items-center gap-1">
            <div
              className="h-8 w-8 rounded-full border border-border"
              style={{ backgroundColor: color, opacity }}
            />
            <span className="text-[10px] text-muted-foreground">
              {key.replace(/_/g, ' ')}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Material Chips ─────────────────────────────────────────────────────────

interface MaterialChipsProps {
  preferences: Record<string, number>;
}

function MaterialChips({ preferences }: MaterialChipsProps) {
  const positive = useMemo(
    () =>
      Object.entries(preferences)
        .filter(([, v]) => v > 0)
        .sort(([, a], [, b]) => b - a),
    [preferences],
  );

  if (positive.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No material data yet</p>
    );
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {positive.map(([key, value]) => {
        const icon = MATERIAL_ICONS[key] ?? '◆';
        return (
          <Badge
            key={key}
            variant={value > 0.5 ? 'default' : 'secondary'}
            className="gap-1 text-xs"
          >
            <span>{icon}</span>
            {key.replace(/_/g, ' ')}
          </Badge>
        );
      })}
    </div>
  );
}

// ─── Category Confidence Bars ───────────────────────────────────────────────

interface CategoryConfidenceProps {
  categoryConfidence: Partial<Record<SwipeCategory, number>>;
  unlockedCategories: SwipeCategory[];
}

function CategoryConfidence({
  categoryConfidence,
  unlockedCategories,
}: CategoryConfidenceProps) {
  return (
    <div className="space-y-2">
      {ALL_CATEGORIES.map((cat) => {
        const isUnlocked = unlockedCategories.includes(cat);
        const confidence = categoryConfidence[cat] ?? 0;
        const percent = Math.round(confidence * 100);

        return (
          <div key={cat} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span
                className={
                  isUnlocked
                    ? 'text-foreground'
                    : 'text-muted-foreground line-through'
                }
              >
                {CATEGORY_LABELS[cat]}
              </span>
              <span className="text-muted-foreground">
                {isUnlocked ? `${percent}%` : 'Locked'}
              </span>
            </div>
            <Progress
              value={isUnlocked ? percent : 0}
              className="h-1.5"
            />
          </div>
        );
      })}
    </div>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────

function TasteProfileCardInner({
  profile,
  swipeCount,
  unlockedCategories,
}: TasteProfileCardProps) {
  const overallConfidence = Math.round(profile.confidence * 100);

  const topKeywords = useMemo(
    () => profile.conversation_keywords.slice(0, 5),
    [profile.conversation_keywords],
  );

  return (
    <Card className="w-full border-border bg-card">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Taste Profile</CardTitle>
          <Badge variant="outline" className="text-xs">
            {overallConfidence}% confident
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          Based on {swipeCount} swipe{swipeCount !== 1 ? 's' : ''}
        </p>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Style Radar Chart */}
        <div>
          <h4 className="mb-2 text-sm font-medium text-foreground">
            Style Vector
          </h4>
          <RadarChart data={profile.style_vector} />
        </div>

        {/* Color Preferences */}
        <div>
          <h4 className="mb-2 text-sm font-medium text-foreground">
            Color Preferences
          </h4>
          <ColorSwatches preferences={profile.color_preferences} />
        </div>

        {/* Material Preferences */}
        <div>
          <h4 className="mb-2 text-sm font-medium text-foreground">
            Materials
          </h4>
          <MaterialChips preferences={profile.material_preferences} />
        </div>

        {/* Conversation Keywords */}
        {topKeywords.length > 0 && (
          <div>
            <h4 className="mb-2 text-sm font-medium text-foreground">
              Keywords
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {topKeywords.map((kw) => (
                <Badge key={kw} variant="secondary" className="text-xs">
                  {kw}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Category Confidence */}
        <div>
          <h4 className="mb-2 text-sm font-medium text-foreground">
            Category Confidence
          </h4>
          <CategoryConfidence
            categoryConfidence={profile.category_confidence}
            unlockedCategories={unlockedCategories}
          />
        </div>
      </CardContent>
    </Card>
  );
}

export const TasteProfileCard = memo(TasteProfileCardInner);

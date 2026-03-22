import { memo } from 'react';
import { Badge } from '@/components/ui/badge';
import type { SwipeQueueItem, SwipeCategory } from '@/stores/types';
import {
  RenderingCard,
  FloorLayoutCard,
  ColorPaletteCard,
  MaterialCard,
  AxonometricCard,
  FurnitureCard,
  MovementFlowCard,
  Model3DCard,
} from '@/components/swipe-categories';
import type { CategoryCardProps } from '@/components/swipe-categories';

interface SwipeCardProps {
  item: SwipeQueueItem;
}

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

const CATEGORY_CARD_MAP: Record<SwipeCategory, React.ComponentType<CategoryCardProps>> = {
  rendering: RenderingCard,
  floor_layout: FloorLayoutCard,
  color_palette: ColorPaletteCard,
  material: MaterialCard,
  axonometric: AxonometricCard,
  furniture: FurnitureCard,
  movement_flow: MovementFlowCard,
  '3d_model': Model3DCard,
};

function SwipeCardInner({ item }: SwipeCardProps) {
  const categoryLabel = CATEGORY_LABELS[item.category] ?? item.category;
  const CategoryComponent = CATEGORY_CARD_MAP[item.category] ?? RenderingCard;

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden rounded-2xl bg-card border-2 ${
        item.isPerfectMatch
          ? 'border-amber-500/70 shadow-[0_0_20px_rgba(245,158,11,0.15)]'
          : 'border-border'
      }`}
    >
      {/* Category label */}
      <div className="absolute left-3 top-3 z-10">
        <Badge variant="secondary" className="bg-background/80 backdrop-blur-sm text-xs font-medium">
          {categoryLabel}
        </Badge>
      </div>

      {/* Perfect match indicator */}
      {item.isPerfectMatch && (
        <div className="absolute right-3 top-3 z-10">
          <Badge className="bg-yellow-500/90 text-black text-xs font-bold backdrop-blur-sm">
            Perfect Match
          </Badge>
        </div>
      )}

      {/* Category-specific card content */}
      <div className="flex-1 overflow-hidden">
        <CategoryComponent item={item} />
      </div>

      {/* Style tags at bottom */}
      {item.styleTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-t border-border bg-background/80 px-3 py-2.5 backdrop-blur-sm">
          {item.styleTags.slice(0, 5).map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export const SwipeCard = memo(SwipeCardInner);

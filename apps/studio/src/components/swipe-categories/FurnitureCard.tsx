import { memo } from 'react';
import type { CategoryCardProps } from './types';
import { getParam } from './types';

function FurnitureCardInner({ item }: CategoryCardProps) {
  const furnitureNames = getParam<string[]>(item, 'furnitureNames', []);
  const layoutStyle = getParam<string>(item, 'layoutStyle', '');

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Room layout image with furniture highlighted */}
      <div className="flex-1 overflow-hidden">
        <img
          src={item.imageUrl}
          alt={item.prompt}
          className="h-full w-full object-cover"
          draggable={false}
        />
      </div>

      {/* Furniture info */}
      <div className="flex flex-col gap-1.5 bg-muted/50 px-4 py-2.5">
        {layoutStyle && (
          <p className="text-xs font-medium text-foreground">{layoutStyle}</p>
        )}
        {furnitureNames.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {furnitureNames.slice(0, 6).map((name) => (
              <span
                key={name}
                className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] text-primary"
              >
                {name}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export const FurnitureCard = memo(FurnitureCardInner);

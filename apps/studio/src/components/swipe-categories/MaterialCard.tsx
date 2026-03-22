import { memo } from 'react';
import type { CategoryCardProps } from './types';
import { getParam } from './types';

function MaterialCardInner({ item }: CategoryCardProps) {
  const materialName = getParam<string>(item, 'materialName', '');
  const texture = getParam<string>(item, 'texture', '');
  const finish = getParam<string>(item, 'finish', '');
  const origin = getParam<string>(item, 'origin', '');

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Material sample image */}
      <div className="flex-1 overflow-hidden">
        <img
          src={item.imageUrl}
          alt={materialName || item.prompt}
          className="h-full w-full object-cover"
          draggable={false}
        />
      </div>

      {/* Material info */}
      <div className="flex flex-col gap-1 bg-muted/50 px-4 py-3">
        {materialName && (
          <p className="text-sm font-medium text-foreground">{materialName}</p>
        )}
        <div className="flex flex-wrap gap-2">
          {texture && (
            <span className="rounded-full bg-background/80 px-2 py-0.5 text-[10px] text-muted-foreground">
              {texture}
            </span>
          )}
          {finish && (
            <span className="rounded-full bg-background/80 px-2 py-0.5 text-[10px] text-muted-foreground">
              {finish}
            </span>
          )}
          {origin && (
            <span className="rounded-full bg-background/80 px-2 py-0.5 text-[10px] text-muted-foreground">
              {origin}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export const MaterialCard = memo(MaterialCardInner);

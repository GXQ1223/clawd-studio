import { memo } from 'react';
import type { CategoryCardProps } from './types';

function RenderingCardInner({ item }: CategoryCardProps) {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <div className="flex-1 overflow-hidden">
        <img
          src={item.imageUrl}
          alt={item.prompt}
          className="h-full w-full object-cover"
          draggable={false}
        />
      </div>
    </div>
  );
}

export const RenderingCard = memo(RenderingCardInner);

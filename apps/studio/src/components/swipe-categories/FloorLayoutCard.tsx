import { memo } from 'react';
import type { CategoryCardProps, RoomLabel } from './types';
import { getParam } from './types';

function FloorLayoutCardInner({ item }: CategoryCardProps) {
  const roomLabels = getParam<RoomLabel[]>(item, 'roomLabels', []);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      {/* Floor plan image */}
      <div className="relative flex-1 overflow-hidden bg-muted">
        <img
          src={item.imageUrl}
          alt={item.prompt}
          className="h-full w-full object-contain"
          draggable={false}
        />

        {/* Room labels overlay */}
        {roomLabels.map((label) => (
          <div
            key={label.name}
            className="absolute flex items-center justify-center"
            style={{
              left: `${label.x}%`,
              top: `${label.y}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <span className="rounded-md bg-background/85 px-2 py-0.5 text-[10px] font-medium text-foreground backdrop-blur-sm">
              {label.name}
            </span>
          </div>
        ))}
      </div>

      {/* Dimensions bar */}
      <div className="flex items-center gap-3 bg-muted/50 px-3 py-1.5">
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="text-muted-foreground"
        >
          <path d="M21 3H3v18h18V3Z" />
          <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
        </svg>
        <span className="text-[11px] text-muted-foreground">
          Floor Plan
        </span>
      </div>
    </div>
  );
}

export const FloorLayoutCard = memo(FloorLayoutCardInner);

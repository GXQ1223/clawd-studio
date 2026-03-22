import { memo } from 'react';
import type { CategoryCardProps } from './types';

function AxonometricCardInner({ item }: CategoryCardProps) {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Axonometric drawing - use object-contain for technical drawings */}
      <div className="flex-1 overflow-hidden bg-muted/30">
        <img
          src={item.imageUrl}
          alt={item.prompt}
          className="h-full w-full object-contain p-2"
          draggable={false}
        />
      </div>

      {/* Info bar */}
      <div className="flex items-center gap-2 bg-muted/50 px-3 py-1.5">
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="text-muted-foreground"
        >
          <path d="M12 2L2 7l10 5 10-5-10-5Z" />
          <path d="M2 17l10 5 10-5" />
          <path d="M2 12l10 5 10-5" />
        </svg>
        <span className="text-[11px] text-muted-foreground">
          Axonometric View
        </span>
      </div>
    </div>
  );
}

export const AxonometricCard = memo(AxonometricCardInner);

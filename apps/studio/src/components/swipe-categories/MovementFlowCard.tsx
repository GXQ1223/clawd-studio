import { memo } from 'react';
import type { CategoryCardProps, FlowArrow } from './types';
import { getParam } from './types';

function MovementFlowCardInner({ item }: CategoryCardProps) {
  const flowArrows = getParam<FlowArrow[]>(item, 'flowArrows', []);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      {/* Circulation diagram */}
      <div className="relative flex-1 overflow-hidden bg-muted/30">
        <img
          src={item.imageUrl}
          alt={item.prompt}
          className="h-full w-full object-contain p-2"
          draggable={false}
        />

        {/* Flow arrow overlays */}
        {flowArrows.length > 0 && (
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <defs>
              <marker
                id="arrowhead"
                markerWidth="8"
                markerHeight="6"
                refX="8"
                refY="3"
                orient="auto"
              >
                <polygon
                  points="0 0, 8 3, 0 6"
                  fill="currentColor"
                  className="text-primary"
                />
              </marker>
            </defs>
            {flowArrows.map((arrow, i) => (
              <g key={i}>
                <line
                  x1={arrow.x1}
                  y1={arrow.y1}
                  x2={arrow.x2}
                  y2={arrow.y2}
                  stroke="currentColor"
                  strokeWidth="0.5"
                  className="text-primary"
                  markerEnd="url(#arrowhead)"
                  strokeDasharray="2 1"
                />
                {arrow.label && (
                  <text
                    x={(arrow.x1 + arrow.x2) / 2}
                    y={(arrow.y1 + arrow.y2) / 2 - 2}
                    textAnchor="middle"
                    className="fill-primary text-[3px]"
                  >
                    {arrow.label}
                  </text>
                )}
              </g>
            ))}
          </svg>
        )}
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
          <path d="M5 12h14M12 5l7 7-7 7" />
        </svg>
        <span className="text-[11px] text-muted-foreground">
          Movement Flow
        </span>
      </div>
    </div>
  );
}

export const MovementFlowCard = memo(MovementFlowCardInner);

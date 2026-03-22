import { memo } from 'react';
import type { CategoryCardProps, ColorSwatch } from './types';
import { getParam } from './types';

const DEFAULT_SWATCHES: ColorSwatch[] = [
  { hex: '#8B7355', name: 'Warm Oak' },
  { hex: '#D4C5A9', name: 'Sand' },
  { hex: '#2F4F4F', name: 'Slate' },
  { hex: '#F5F5DC', name: 'Cream' },
  { hex: '#BC8F8F', name: 'Rose' },
];

function ColorPaletteCardInner({ item }: CategoryCardProps) {
  const swatches = getParam<ColorSwatch[]>(item, 'swatches', DEFAULT_SWATCHES);
  const paletteName = getParam<string>(item, 'paletteName', item.prompt);
  const displaySwatches = swatches.slice(0, 5);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Preview image if available */}
      {item.imageUrl && (
        <div className="h-2/5 overflow-hidden">
          <img
            src={item.imageUrl}
            alt={paletteName}
            className="h-full w-full object-cover"
            draggable={false}
          />
        </div>
      )}

      {/* Color swatches */}
      <div className="flex flex-1 flex-col justify-center gap-0 px-4 py-3">
        <p className="mb-3 text-center text-xs font-medium text-muted-foreground">
          {paletteName}
        </p>
        <div className="flex gap-2">
          {displaySwatches.map((swatch) => (
            <div key={swatch.hex} className="flex flex-1 flex-col items-center gap-1.5">
              <div
                className="aspect-square w-full rounded-lg border border-border shadow-sm"
                style={{ backgroundColor: swatch.hex }}
              />
              <span className="text-[9px] leading-tight text-muted-foreground text-center">
                {swatch.name}
              </span>
              <span className="text-[8px] font-mono text-muted-foreground/60 uppercase">
                {swatch.hex}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export const ColorPaletteCard = memo(ColorPaletteCardInner);

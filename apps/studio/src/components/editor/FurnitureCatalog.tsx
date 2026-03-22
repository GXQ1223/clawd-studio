import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { FURNITURE_CATALOG, CATEGORY_LABELS } from './furniture-catalog-data';
import type { CatalogEntry } from './furniture-catalog-data';

// Re-export for convenience
export type { CatalogEntry } from './furniture-catalog-data';

// ─── Component ──────────────────────────────────────────────────────────────

interface FurnitureCatalogProps {
  onSelect: (entry: CatalogEntry) => void;
  selectedId: string | null;
}

export function FurnitureCatalog({ onSelect, selectedId }: FurnitureCatalogProps) {
  const grouped = FURNITURE_CATALOG.reduce<Record<string, CatalogEntry[]>>((acc, entry) => {
    const cat = entry.category;
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(entry);
    return acc;
  }, {});

  return (
    <div className="absolute left-3 top-14 z-10 w-56 rounded-lg border border-border bg-background/95 shadow-lg backdrop-blur-sm">
      <div className="border-b border-border px-3 py-2">
        <p className="text-sm font-medium text-foreground">Furniture Catalog</p>
        <p className="text-xs text-muted-foreground">Click to place in scene</p>
      </div>
      <ScrollArea className="h-72">
        <div className="space-y-3 p-2">
          {Object.entries(grouped).map(([category, items]) => (
            <div key={category}>
              <Badge variant="outline" className="mb-1.5 text-[10px]">
                {CATEGORY_LABELS[category as CatalogEntry['category']]}
              </Badge>
              <div className="space-y-0.5">
                {items.map((entry) => (
                  <Button
                    key={entry.id}
                    variant="ghost"
                    size="sm"
                    className={cn(
                      'h-auto w-full justify-start px-2 py-1.5 text-left',
                      selectedId === entry.id && 'bg-primary/10 ring-1 ring-primary',
                    )}
                    onClick={() => onSelect(entry)}
                  >
                    <div
                      className="mr-2 h-4 w-4 rounded-sm border border-border"
                      style={{ backgroundColor: entry.color }}
                    />
                    <div className="flex-1">
                      <p className="text-xs font-medium">{entry.name}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {entry.dimensions[0]}×{entry.dimensions[2]}×{entry.dimensions[1]}m
                      </p>
                    </div>
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}

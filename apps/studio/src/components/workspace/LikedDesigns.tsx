import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, Download, X, Filter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/lib/supabase';
import type { SwipeCategory } from '@/stores/types';

// ─── Types ──────────────────────────────────────────────────────────────────

interface LikedDesign {
  id: string;
  imageUrl: string;
  category: SwipeCategory;
  styleTags: string[];
  prompt: string;
  swipedAt: string;
}

interface LikedDesignsProps {
  userId: string;
  projectId: string;
  onExportMoodBoard?: (designs: LikedDesign[]) => void;
}

// ─── Constants ──────────────────────────────────────────────────────────────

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

// ─── Component ──────────────────────────────────────────────────────────────

export function LikedDesigns({ userId, projectId, onExportMoodBoard }: LikedDesignsProps) {
  const [designs, setDesigns] = useState<LikedDesign[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDesign, setSelectedDesign] = useState<LikedDesign | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<SwipeCategory | null>(null);

  // Fetch liked designs (right-swiped items)
  const fetchLikedDesigns = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('swipe_events')
        .select(`
          id,
          created_at,
          category,
          image_id,
          swipe_queue!inner (
            image_url,
            category,
            style_tags,
            prompt
          )
        `)
        .eq('user_id', userId)
        .eq('direction', 'right')
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) {
        console.error('Failed to fetch liked designs:', error);
        return;
      }

      if (data) {
        const mapped: LikedDesign[] = data
          .filter((row) => {
            const sq = row.swipe_queue as unknown as { image_url: string | null } | null;
            return sq?.image_url;
          })
          .map((row) => {
            const sq = row.swipe_queue as unknown as {
              image_url: string;
              category: string;
              style_tags: string[];
              prompt: string;
            };
            return {
              id: row.id,
              imageUrl: sq.image_url,
              category: (sq.category ?? row.category) as SwipeCategory,
              styleTags: sq.style_tags ?? [],
              prompt: sq.prompt ?? '',
              swipedAt: row.created_at,
            };
          });
        setDesigns(mapped);
      }
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchLikedDesigns();
  }, [fetchLikedDesigns]);

  // Filtered designs
  const filteredDesigns = useMemo(
    () =>
      categoryFilter
        ? designs.filter((d) => d.category === categoryFilter)
        : designs,
    [designs, categoryFilter],
  );

  // Available categories from liked designs
  const availableCategories = useMemo(() => {
    const cats = new Set(designs.map((d) => d.category));
    return Array.from(cats);
  }, [designs]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <div className="flex gap-1.5">
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary [animation-delay:150ms]" />
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary [animation-delay:300ms]" />
        </div>
      </div>
    );
  }

  if (designs.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <Heart className="h-10 w-10 text-muted-foreground/40" />
        <div>
          <p className="text-sm font-medium text-foreground">No liked designs yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Start swiping right on designs you love. They'll appear here so you can revisit and
            export them.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="shrink-0 border-b border-border p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Heart className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">Liked Designs</span>
            <span className="text-xs text-muted-foreground">({designs.length})</span>
          </div>
          {onExportMoodBoard && designs.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 text-xs"
              onClick={() => onExportMoodBoard(filteredDesigns)}
            >
              <Download className="h-3 w-3" />
              Export PDF
            </Button>
          )}
        </div>

        {/* Category filters */}
        {availableCategories.length > 1 && (
          <div className="mt-2 flex flex-wrap gap-1">
            <Badge
              variant={categoryFilter === null ? 'default' : 'outline'}
              className="cursor-pointer text-[10px]"
              onClick={() => setCategoryFilter(null)}
            >
              <Filter className="mr-1 h-2.5 w-2.5" />
              All
            </Badge>
            {availableCategories.map((cat) => (
              <Badge
                key={cat}
                variant={categoryFilter === cat ? 'default' : 'outline'}
                className="cursor-pointer text-[10px]"
                onClick={() => setCategoryFilter(categoryFilter === cat ? null : cat)}
              >
                {CATEGORY_LABELS[cat] ?? cat}
              </Badge>
            ))}
          </div>
        )}
      </div>

      {/* Masonry grid */}
      <div className="flex-1 overflow-y-auto p-3">
        <div className="columns-2 gap-2 space-y-2">
          {filteredDesigns.map((design) => (
            <motion.div
              key={design.id}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="break-inside-avoid cursor-pointer overflow-hidden rounded-lg border border-border bg-card transition-shadow hover:shadow-lg"
              onClick={() => setSelectedDesign(design)}
            >
              <img
                src={design.imageUrl}
                alt={design.prompt || 'Liked design'}
                className="w-full object-cover"
                loading="lazy"
              />
              <div className="p-2">
                <Badge variant="outline" className="text-[9px]">
                  {CATEGORY_LABELS[design.category] ?? design.category}
                </Badge>
                {design.styleTags.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-0.5">
                    {design.styleTags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="text-[9px] text-muted-foreground"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Full-size overlay */}
      <AnimatePresence>
        {selectedDesign && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-background/90 p-4"
          >
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-2 top-2 z-10"
              onClick={() => setSelectedDesign(null)}
            >
              <X className="h-4 w-4" />
            </Button>

            <div className="max-h-full max-w-full overflow-auto">
              <img
                src={selectedDesign.imageUrl}
                alt={selectedDesign.prompt || 'Liked design'}
                className="max-h-[70vh] rounded-lg object-contain"
              />
              <div className="mt-3 space-y-1">
                <div className="flex items-center gap-2">
                  <Badge>{CATEGORY_LABELS[selectedDesign.category] ?? selectedDesign.category}</Badge>
                  {selectedDesign.styleTags.map((tag) => (
                    <Badge key={tag} variant="outline" className="text-xs">
                      {tag}
                    </Badge>
                  ))}
                </div>
                {selectedDesign.prompt && (
                  <p className="text-xs text-muted-foreground">{selectedDesign.prompt}</p>
                )}
                <p className="text-[10px] text-muted-foreground">
                  Liked {new Date(selectedDesign.swipedAt).toLocaleDateString()}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

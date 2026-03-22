import type { SwipeQueueItem, SwipeCategory } from '@/stores/types';

// ─── Demo Swipe Queue ──────────────────────────────────────────────────────
// Curated, high-quality Unsplash images for local development.
// Every image is hand-picked for Pinterest-level aesthetic quality.

interface DemoDesign {
  imageUrl: string;
  category: SwipeCategory;
  prompt: string;
  styleTags: string[];
  isPerfectMatch?: boolean;
}

const DEMO_DESIGNS: DemoDesign[] = [
  // ─── Renderings ────────────────────────────────────────────────────────
  {
    imageUrl: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=1200&q=90&fit=crop',
    category: 'rendering',
    prompt: 'Minimalist Scandinavian living room bathed in golden afternoon light',
    styleTags: ['minimalist', 'scandinavian', 'golden hour'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=1200&q=90&fit=crop',
    category: 'rendering',
    prompt: 'Warm mid-century modern bedroom with walnut furniture and linen textures',
    styleTags: ['mid-century', 'warm tones', 'walnut'],
    isPerfectMatch: true,
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?w=1200&q=90&fit=crop',
    category: 'rendering',
    prompt: 'Dramatic industrial loft with exposed brick, steel beams, and statement lighting',
    styleTags: ['industrial', 'loft', 'dramatic lighting'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=1200&q=90&fit=crop',
    category: 'rendering',
    prompt: 'Biophilic living space with trailing plants, natural wood, and skylights',
    styleTags: ['biophilic', 'natural wood', 'skylight'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200&q=90&fit=crop',
    category: 'rendering',
    prompt: 'Contemporary open kitchen with marble island and brass pendant lights',
    styleTags: ['contemporary', 'marble', 'brass accents'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1631679706909-1844bbd07221?w=1200&q=90&fit=crop',
    category: 'rendering',
    prompt: 'Japandi bathroom with soaking tub, shoji screens, and warm stone',
    styleTags: ['japandi', 'spa', 'warm stone'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1598928506311-c55ez637a745?w=1200&q=90&fit=crop',
    category: 'rendering',
    prompt: 'Luxurious reading nook with floor-to-ceiling bookshelves and velvet daybed',
    styleTags: ['cozy', 'library', 'velvet'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1200&q=90&fit=crop',
    category: 'rendering',
    prompt: 'Airy apartment with double-height ceilings, white oak floors, and arched windows',
    styleTags: ['airy', 'high ceilings', 'arched windows'],
  },

  // ─── Color Palettes ───────────────────────────────────────────────────
  {
    imageUrl: 'https://images.unsplash.com/photo-1615529328331-f8917597711f?w=1200&q=90&fit=crop',
    category: 'color_palette',
    prompt: 'Earthy desert palette — terracotta, sage, warm sand, and dried clay',
    styleTags: ['earth tones', 'terracotta', 'sage'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=1200&q=90&fit=crop',
    category: 'color_palette',
    prompt: 'Moody jewel-tone palette — deep emerald, midnight blue, and burnished gold',
    styleTags: ['jewel tones', 'moody', 'emerald'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?w=1200&q=90&fit=crop',
    category: 'color_palette',
    prompt: 'Soft coastal palette — driftwood grey, ocean blue, and sun-bleached white',
    styleTags: ['coastal', 'soft blues', 'neutral'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1615876234886-fd9a39fda97f?w=1200&q=90&fit=crop',
    category: 'color_palette',
    prompt: 'Warm monochrome — ivory, cream, oatmeal, and honey with textural contrast',
    styleTags: ['monochrome', 'warm neutrals', 'textured'],
  },

  // ─── Materials ────────────────────────────────────────────────────────
  {
    imageUrl: 'https://images.unsplash.com/photo-1558618666-fcd25c85f82e?w=1200&q=90&fit=crop',
    category: 'material',
    prompt: 'Live-edge walnut slab with natural grain, warm oil finish',
    styleTags: ['walnut', 'live edge', 'natural grain'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1604147706283-d7119b5b822c?w=1200&q=90&fit=crop',
    category: 'material',
    prompt: 'Calacatta marble with dramatic grey and gold veining on white',
    styleTags: ['marble', 'calacatta', 'luxury'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1617806118233-18e1de247200?w=1200&q=90&fit=crop',
    category: 'material',
    prompt: 'Raw linen textile with natural slub weave and soft drape',
    styleTags: ['linen', 'textile', 'natural fiber'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1558618666-fcd25c85f82e?w=1200&q=90&fit=crop',
    category: 'material',
    prompt: 'Brushed brass hardware and aged patina metal samples',
    styleTags: ['brass', 'patina', 'metal'],
  },

  // ─── Floor Layouts ────────────────────────────────────────────────────
  {
    imageUrl: 'https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?w=1200&q=90&fit=crop',
    category: 'floor_layout',
    prompt: 'Open-concept loft plan with kitchen island, living zone, and bedroom alcove',
    styleTags: ['open plan', 'loft', 'island kitchen'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?w=1200&q=90&fit=crop',
    category: 'floor_layout',
    prompt: 'Courtyard house plan with rooms wrapping a central garden',
    styleTags: ['courtyard', 'garden', 'indoor-outdoor'],
  },

  // ─── Furniture ────────────────────────────────────────────────────────
  {
    imageUrl: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=1200&q=90&fit=crop',
    category: 'furniture',
    prompt: 'Sculptural curved sofa in olive bouclé with brass legs',
    styleTags: ['curved', 'bouclé', 'sculptural'],
  },
  {
    imageUrl: 'https://images.unsplash.com/photo-1506439773649-6e0eb8cfb237?w=1200&q=90&fit=crop',
    category: 'furniture',
    prompt: 'Minimal dining setup with solid oak table and woven cane chairs',
    styleTags: ['minimal', 'oak', 'cane'],
  },
];

let demoIdCounter = 0;

export function generateDemoSwipeQueue(
  unlockedCategories: SwipeCategory[],
  count = 20,
): SwipeQueueItem[] {
  const available = DEMO_DESIGNS.filter((d) =>
    unlockedCategories.includes(d.category),
  );

  const items: SwipeQueueItem[] = [];
  for (let i = 0; i < count && i < available.length; i++) {
    const design = available[i];
    demoIdCounter += 1;
    items.push({
      id: `demo-${demoIdCounter}-${Date.now()}`,
      userId: 'demo-user',
      projectId: null,
      imageUrl: design.imageUrl,
      modelUrl: null,
      category: design.category,
      prompt: design.prompt,
      styleTags: design.styleTags,
      generationParams: null,
      isPerfectMatch: design.isPerfectMatch ?? false,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
  }

  return items;
}

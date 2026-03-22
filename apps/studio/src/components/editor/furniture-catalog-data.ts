// ─── Catalog Item Type ──────────────────────────────────────────────────────

export interface CatalogEntry {
  id: string;
  name: string;
  category: 'seating' | 'tables' | 'storage' | 'lighting' | 'decor' | 'beds' | 'kitchen' | 'bathroom';
  dimensions: [number, number, number]; // width, height, depth in meters
  color: string;
}

// ─── Built-in Catalog ───────────────────────────────────────────────────────

export const FURNITURE_CATALOG: CatalogEntry[] = [
  // Seating
  { id: 'sofa-3seat', name: '3-Seat Sofa', category: 'seating', dimensions: [2.2, 0.85, 0.9], color: '#8B7355' },
  { id: 'armchair', name: 'Armchair', category: 'seating', dimensions: [0.85, 0.85, 0.85], color: '#8B7355' },
  { id: 'dining-chair', name: 'Dining Chair', category: 'seating', dimensions: [0.45, 0.9, 0.5], color: '#A0522D' },
  { id: 'office-chair', name: 'Office Chair', category: 'seating', dimensions: [0.6, 1.1, 0.6], color: '#333333' },
  { id: 'stool', name: 'Bar Stool', category: 'seating', dimensions: [0.4, 0.75, 0.4], color: '#333333' },

  // Tables
  { id: 'dining-table', name: 'Dining Table', category: 'tables', dimensions: [1.6, 0.75, 0.9], color: '#A0522D' },
  { id: 'coffee-table', name: 'Coffee Table', category: 'tables', dimensions: [1.2, 0.4, 0.6], color: '#8B7355' },
  { id: 'desk', name: 'Work Desk', category: 'tables', dimensions: [1.4, 0.75, 0.7], color: '#8B7355' },
  { id: 'side-table', name: 'Side Table', category: 'tables', dimensions: [0.5, 0.55, 0.5], color: '#A0522D' },
  { id: 'console', name: 'Console Table', category: 'tables', dimensions: [1.2, 0.8, 0.35], color: '#A0522D' },

  // Storage
  { id: 'bookshelf', name: 'Bookshelf', category: 'storage', dimensions: [0.8, 1.8, 0.35], color: '#8B7355' },
  { id: 'wardrobe', name: 'Wardrobe', category: 'storage', dimensions: [1.2, 2.1, 0.6], color: '#A0522D' },
  { id: 'tv-stand', name: 'TV Stand', category: 'storage', dimensions: [1.6, 0.5, 0.4], color: '#333333' },
  { id: 'dresser', name: 'Dresser', category: 'storage', dimensions: [1.0, 0.9, 0.5], color: '#8B7355' },

  // Lighting
  { id: 'floor-lamp', name: 'Floor Lamp', category: 'lighting', dimensions: [0.35, 1.6, 0.35], color: '#DAA520' },
  { id: 'table-lamp', name: 'Table Lamp', category: 'lighting', dimensions: [0.25, 0.5, 0.25], color: '#DAA520' },

  // Beds
  { id: 'queen-bed', name: 'Queen Bed', category: 'beds', dimensions: [1.6, 0.5, 2.0], color: '#F5F5DC' },
  { id: 'single-bed', name: 'Single Bed', category: 'beds', dimensions: [1.0, 0.5, 2.0], color: '#F5F5DC' },
  { id: 'king-bed', name: 'King Bed', category: 'beds', dimensions: [1.9, 0.5, 2.0], color: '#F5F5DC' },

  // Kitchen
  { id: 'kitchen-island', name: 'Kitchen Island', category: 'kitchen', dimensions: [1.5, 0.9, 0.8], color: '#DCDCDC' },
  { id: 'fridge', name: 'Refrigerator', category: 'kitchen', dimensions: [0.7, 1.8, 0.7], color: '#C0C0C0' },

  // Bathroom
  { id: 'bathtub', name: 'Bathtub', category: 'bathroom', dimensions: [1.7, 0.6, 0.75], color: '#F5F5F5' },
  { id: 'vanity', name: 'Vanity', category: 'bathroom', dimensions: [0.9, 0.85, 0.5], color: '#F5F5F5' },

  // Decor
  { id: 'rug-rect', name: 'Area Rug', category: 'decor', dimensions: [2.0, 0.02, 1.4], color: '#8B4513' },
  { id: 'plant-pot', name: 'Plant Pot', category: 'decor', dimensions: [0.35, 0.8, 0.35], color: '#228B22' },
];

export const CATEGORY_LABELS: Record<CatalogEntry['category'], string> = {
  seating: 'Seating',
  tables: 'Tables',
  storage: 'Storage',
  lighting: 'Lighting',
  beds: 'Beds',
  kitchen: 'Kitchen',
  bathroom: 'Bathroom',
  decor: 'Decor',
};

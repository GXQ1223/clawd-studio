import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { SwipeQueueItem } from '../../src/stores/types';
import { getParam } from '../../src/components/swipe-categories/types';

// Mock Model3DCard since it uses Three.js
vi.mock('@/components/swipe-categories/Model3DCard', () => ({
  Model3DCard: ({ item }: { item: SwipeQueueItem }) => (
    <div data-testid="model3d-card">{item.prompt}</div>
  ),
}));

// Import after mocks
import {
  RenderingCard,
  FloorLayoutCard,
  ColorPaletteCard,
  MaterialCard,
  AxonometricCard,
  FurnitureCard,
  MovementFlowCard,
  getModel3DInteractionData,
} from '../../src/components/swipe-categories';

const mockItem: SwipeQueueItem = {
  id: 'test-1',
  userId: 'user-1',
  projectId: 'project-1',
  imageUrl: 'https://example.com/img.png',
  modelUrl: null,
  category: 'rendering',
  prompt: 'modern living room',
  styleTags: ['modern', 'minimal'],
  generationParams: null,
  isPerfectMatch: false,
  status: 'pending',
  createdAt: '2026-01-01',
};

describe('getParam', () => {
  it('returns fallback when generationParams is null', () => {
    expect(getParam(mockItem, 'key', 'default')).toBe('default');
  });

  it('returns param when present', () => {
    const item = { ...mockItem, generationParams: { color: 'red' } };
    expect(getParam(item, 'color', 'blue')).toBe('red');
  });

  it('returns fallback when key not present', () => {
    const item = { ...mockItem, generationParams: { other: 'val' } };
    expect(getParam(item, 'color', 'blue')).toBe('blue');
  });
});

describe('RenderingCard', () => {
  it('renders image', () => {
    render(<RenderingCard item={mockItem} />);
    const img = document.querySelector('img');
    expect(img).toBeTruthy();
    expect(img!.src).toContain('example.com');
  });
});

describe('ColorPaletteCard', () => {
  it('renders color swatches', () => {
    const item = { ...mockItem, category: 'color_palette' as const };
    const { container } = render(<ColorPaletteCard item={item} />);
    // Default swatches should render
    expect(container.querySelectorAll('.aspect-square').length).toBeGreaterThan(0);
  });

  it('renders with custom swatches', () => {
    const item = {
      ...mockItem,
      category: 'color_palette' as const,
      generationParams: {
        swatches: [
          { hex: '#FF0000', name: 'Red' },
          { hex: '#00FF00', name: 'Green' },
        ],
      },
    };
    const { container } = render(<ColorPaletteCard item={item} />);
    expect(container.querySelectorAll('.aspect-square').length).toBeGreaterThan(0);
  });
});

describe('FloorLayoutCard', () => {
  it('renders floor layout image', () => {
    const item = { ...mockItem, category: 'floor_layout' as const };
    render(<FloorLayoutCard item={item} />);
    const img = document.querySelector('img');
    expect(img).toBeTruthy();
  });
});

describe('MaterialCard', () => {
  it('renders material card', () => {
    const item = { ...mockItem, category: 'material' as const };
    const { container } = render(<MaterialCard item={item} />);
    expect(container.firstChild).toBeTruthy();
  });
});

describe('AxonometricCard', () => {
  it('renders axonometric view', () => {
    const item = { ...mockItem, category: 'axonometric' as const };
    render(<AxonometricCard item={item} />);
    const img = document.querySelector('img');
    expect(img).toBeTruthy();
  });
});

describe('FurnitureCard', () => {
  it('renders furniture card', () => {
    const item = { ...mockItem, category: 'furniture' as const };
    const { container } = render(<FurnitureCard item={item} />);
    expect(container.firstChild).toBeTruthy();
  });
});

describe('MovementFlowCard', () => {
  it('renders movement flow diagram', () => {
    const item = { ...mockItem, category: 'movement_flow' as const };
    const { container } = render(<MovementFlowCard item={item} />);
    expect(container.firstChild).toBeTruthy();
  });
});

describe('getModel3DInteractionData', () => {
  it('returns null when no data set', () => {
    const data = getModel3DInteractionData();
    expect(data).toBeNull();
  });
});

// Test the model3d-interaction module directly
import {
  setModel3DInteractionData,
  clearModel3DInteractionData,
} from '../../src/components/swipe-categories/model3d-interaction';

describe('model3d-interaction module', () => {
  it('set and get interaction data', () => {
    setModel3DInteractionData({
      rotationAngles: { azimuth: 45, polar: 30 },
      zoomLevel: 1.5,
      interactionTimeMs: 3000,
      rotationCount: 5,
    });
    const data = getModel3DInteractionData();
    expect(data).not.toBeNull();
    expect(data!.rotationAngles.azimuth).toBe(45);
    expect(data!.zoomLevel).toBe(1.5);
  });

  it('get clears the data', () => {
    setModel3DInteractionData({
      rotationAngles: { azimuth: 10, polar: 20 },
      zoomLevel: 1,
      interactionTimeMs: 1000,
      rotationCount: 2,
    });
    getModel3DInteractionData();
    const secondGet = getModel3DInteractionData();
    expect(secondGet).toBeNull();
  });

  it('clear resets data to null', () => {
    setModel3DInteractionData({
      rotationAngles: { azimuth: 10, polar: 20 },
      zoomLevel: 1,
      interactionTimeMs: 1000,
      rotationCount: 2,
    });
    clearModel3DInteractionData();
    const data = getModel3DInteractionData();
    expect(data).toBeNull();
  });
});

describe('FloorLayoutCard with room labels', () => {
  it('renders room labels from generationParams', () => {
    const item = {
      ...mockItem,
      category: 'floor_layout' as const,
      generationParams: {
        roomLabels: [
          { name: 'Living Room', x: 50, y: 50 },
          { name: 'Kitchen', x: 30, y: 30 },
        ],
      },
    };
    const { container } = render(<FloorLayoutCard item={item} />);
    expect(container.textContent).toContain('Living Room');
    expect(container.textContent).toContain('Kitchen');
  });
});

describe('MaterialCard with params', () => {
  it('renders material info from generationParams', () => {
    const item = {
      ...mockItem,
      category: 'material' as const,
      generationParams: {
        materialName: 'White Oak',
        texture: 'Wood grain',
        finish: 'Matte',
        origin: 'Scandinavia',
      },
    };
    const { container } = render(<MaterialCard item={item} />);
    expect(container.textContent).toContain('White Oak');
    expect(container.textContent).toContain('Wood grain');
    expect(container.textContent).toContain('Matte');
    expect(container.textContent).toContain('Scandinavia');
  });
});

describe('MovementFlowCard with arrows', () => {
  it('renders flow arrows from generationParams', () => {
    const item = {
      ...mockItem,
      category: 'movement_flow' as const,
      generationParams: {
        flowArrows: [
          { x1: 10, y1: 50, x2: 90, y2: 50, label: 'Main flow' },
        ],
      },
    };
    const { container } = render(<MovementFlowCard item={item} />);
    const svg = container.querySelector('svg.pointer-events-none');
    expect(svg).toBeTruthy();
    expect(container.textContent).toContain('Main flow');
  });

  it('renders without arrows', () => {
    const item = { ...mockItem, category: 'movement_flow' as const };
    const { container } = render(<MovementFlowCard item={item} />);
    expect(container.textContent).toContain('Movement Flow');
  });
});

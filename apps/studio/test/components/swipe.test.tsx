import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';

// Mock framer-motion
vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: Record<string, unknown>) => <div {...props}>{children as React.ReactNode}</div>,
    span: ({ children, ...props }: Record<string, unknown>) => <span {...props}>{children as React.ReactNode}</span>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useMotionValue: () => ({ get: () => 0, set: vi.fn() }),
  useTransform: () => ({ get: () => 0 }),
}));

// Mock Model3DCard
vi.mock('@/components/swipe-categories/Model3DCard', () => ({
  Model3DCard: () => <div>3D Model</div>,
}));

import { SwipeCard } from '../../src/components/swipe/SwipeCard';
import { SwipeFeedback } from '../../src/components/swipe/SwipeFeedback';
import type { SwipeQueueItem } from '../../src/stores/types';

const mockItem: SwipeQueueItem = {
  id: 'swipe-1',
  userId: 'user-1',
  projectId: 'project-1',
  imageUrl: 'https://example.com/img.png',
  modelUrl: null,
  category: 'rendering',
  prompt: 'modern room',
  styleTags: ['modern', 'minimal'],
  generationParams: null,
  isPerfectMatch: false,
  status: 'pending',
  createdAt: '2026-01-01',
};

describe('SwipeCard', () => {
  it('renders with category label', () => {
    const { container } = render(<SwipeCard item={mockItem} />);
    expect(container.textContent).toContain('Rendering');
  });

  it('shows Perfect Match badge for perfect matches', () => {
    const item = { ...mockItem, isPerfectMatch: true };
    const { container } = render(<SwipeCard item={item} />);
    expect(container.textContent).toContain('Perfect Match');
  });

  it('does not show Perfect Match badge for normal items', () => {
    const { container } = render(<SwipeCard item={mockItem} />);
    expect(container.textContent).not.toContain('Perfect Match');
  });

  it('renders style tags', () => {
    const { container } = render(<SwipeCard item={mockItem} />);
    expect(container.textContent).toContain('modern');
    expect(container.textContent).toContain('minimal');
  });

  it('renders color_palette category', () => {
    const item = { ...mockItem, category: 'color_palette' as const };
    const { container } = render(<SwipeCard item={item} />);
    expect(container.textContent).toContain('Color Palette');
  });

  it('renders floor_layout category', () => {
    const item = { ...mockItem, category: 'floor_layout' as const };
    const { container } = render(<SwipeCard item={item} />);
    expect(container.textContent).toContain('Floor Layout');
  });
});

describe('SwipeFeedback', () => {
  it('renders nothing when direction is null', () => {
    const { container } = render(
      <SwipeFeedback direction={null} onComplete={vi.fn()} />,
    );
    // AnimatePresence with no children
    expect(container.textContent).toBe('');
  });

  it('renders Like for right swipe', () => {
    const { container } = render(
      <SwipeFeedback direction="right" onComplete={vi.fn()} />,
    );
    expect(container.textContent).toContain('Like');
  });

  it('renders Pass for left swipe', () => {
    const { container } = render(
      <SwipeFeedback direction="left" onComplete={vi.fn()} />,
    );
    expect(container.textContent).toContain('Pass');
  });

  it('renders Love it for up swipe', () => {
    const { container } = render(
      <SwipeFeedback direction="up" onComplete={vi.fn()} />,
    );
    expect(container.textContent).toContain('Love it');
  });
});

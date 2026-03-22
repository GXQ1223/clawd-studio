import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';

// Mock framer-motion
vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: Record<string, unknown>) => <div {...props}>{children as React.ReactNode}</div>,
    span: ({ children, ...props }: Record<string, unknown>) => <span {...props}>{children as React.ReactNode}</span>,
    p: ({ children, ...props }: Record<string, unknown>) => <p {...props}>{children as React.ReactNode}</p>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import { usePreferenceStore } from '../../src/stores/usePreferenceStore';
import { BadgeDisplay } from '../../src/components/gamification/BadgeDisplay';

describe('BadgeDisplay', () => {
  beforeEach(() => {
    usePreferenceStore.setState(usePreferenceStore.getInitialState());
  });

  it('renders all badge definitions', () => {
    const { container } = render(<BadgeDisplay />);
    expect(container.textContent).toContain('Style Badges');
    expect(container.textContent).toContain('0 of');
  });

  it('shows earned count when badges exist', () => {
    usePreferenceStore.setState({ badges: ['minimalist_master', 'color_explorer'] });
    const { container } = render(<BadgeDisplay />);
    expect(container.textContent).toContain('2 of');
  });

  it('renders badge icons and names', () => {
    const { container } = render(<BadgeDisplay />);
    // Should have at least some badge items rendered
    expect(container.querySelectorAll('.rounded-xl').length).toBeGreaterThan(0);
  });
});

describe('WeeklyReport', () => {
  it('module can be imported', async () => {
    const mod = await import('../../src/components/gamification/WeeklyReport');
    expect(mod.WeeklyReport).toBeDefined();
  });
});

describe('PerfectMatchReveal', () => {
  it('module can be imported', async () => {
    const mod = await import('../../src/components/gamification/PerfectMatchReveal');
    expect(mod).toBeDefined();
  });
});

describe('SurpriseReveal', () => {
  it('module can be imported', async () => {
    const mod = await import('../../src/components/gamification/SurpriseReveal');
    expect(mod).toBeDefined();
  });
});

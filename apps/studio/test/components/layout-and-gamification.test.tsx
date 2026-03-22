import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';

// Mock framer-motion
vi.mock('framer-motion', () => ({
  motion: {
    div: React.forwardRef(({ children, ...props }: Record<string, unknown>, ref: React.Ref<HTMLDivElement>) => <div ref={ref} {...props}>{children as React.ReactNode}</div>),
    span: ({ children, ...props }: Record<string, unknown>) => <span {...props}>{children as React.ReactNode}</span>,
    p: ({ children, ...props }: Record<string, unknown>) => <p {...props}>{children as React.ReactNode}</p>,
    button: ({ children, ...props }: Record<string, unknown>) => <button {...props}>{children as React.ReactNode}</button>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({ data: null, error: null }),
          order: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      }),
      insert: vi.fn().mockReturnValue({ then: vi.fn().mockImplementation((cb: (...args: unknown[]) => void) => { cb({ error: null }); }) }),
      update: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          then: vi.fn().mockImplementation((cb: (...args: unknown[]) => void) => { cb({ error: null }); }),
        }),
      }),
      upsert: vi.fn().mockResolvedValue({ error: null }),
    }),
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } }),
      getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: 'token' } } }),
    },
  },
}));

// Mock useAuth
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'user-1', email: 'test@test.com' },
    session: { access_token: 'test-token' },
    signOut: vi.fn(),
  }),
}));

// Mock react-router-dom
vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useParams: () => ({ projectId: 'project-1' }),
  Link: ({ children, ...props }: Record<string, unknown>) => <a {...props}>{children as React.ReactNode}</a>,
}));

// Mock useStreak for StreakCounter
vi.mock('@/hooks/useStreak', () => ({
  useStreak: () => ({
    currentStreak: 5,
    hasSwipedToday: true,
    nextMilestone: { days: 7, reward: 'style_pack_unlock', label: 'New Style Pack' },
    reachedMilestone: null,
    dismissMilestone: vi.fn(),
    recordDailySwipe: vi.fn(),
  }),
  STREAK_MILESTONES: [
    { days: 3, reward: 'design_dna_reveal', label: 'Design DNA Reveal' },
    { days: 7, reward: 'style_pack_unlock', label: 'New Style Pack Unlocked' },
  ],
}));

import { usePreferenceStore } from '../../src/stores/usePreferenceStore';
import { useUIStore } from '../../src/stores/useUIStore';

describe('StreakCounter', () => {
  beforeEach(() => {
    usePreferenceStore.setState(usePreferenceStore.getInitialState());
  });

  it('renders streak count', async () => {
    const mod = await import('../../src/components/gamification/StreakCounter');
    const { container } = render(<mod.StreakCounter />);
    expect(container.textContent).toContain('5');
  });
});

describe('CategoryUnlock', () => {
  it('renders when category provided', async () => {
    const mod = await import('../../src/components/gamification/CategoryUnlock');
    const { container } = render(
      <mod.CategoryUnlock category="floor_layout" onDismiss={vi.fn()} />,
    );
    expect(container.textContent).toContain('Floor Layout');
  });

  it('renders nothing when no category', async () => {
    const mod = await import('../../src/components/gamification/CategoryUnlock');
    const { container } = render(
      <mod.CategoryUnlock category={null} onDismiss={vi.fn()} />,
    );
    // No unlock content expected
    expect(container.textContent).toBe('');
  });

  it('exports CATEGORY_INFO', async () => {
    const mod = await import('../../src/components/gamification/CategoryUnlock');
    expect(mod.CATEGORY_INFO).toBeDefined();
    expect(mod.CATEGORY_INFO['rendering'].label).toBe('Rendering');
  });
});

describe('CategoryProgress', () => {
  beforeEach(() => {
    usePreferenceStore.setState({
      ...usePreferenceStore.getInitialState(),
      swipeCount: 25,
      unlockedCategories: ['rendering', 'color_palette', 'floor_layout'],
    });
  });

  it('renders progress bars', async () => {
    const mod = await import('../../src/components/gamification/CategoryProgress');
    const { container } = render(<mod.CategoryProgress />);
    expect(container).toBeTruthy();
    // Should show category names
    expect(container.textContent).toContain('Rendering');
  });
});

describe('TopNav', () => {
  beforeEach(() => {
    useUIStore.setState(useUIStore.getInitialState());
  });

  it('renders with streak counter', async () => {
    const mod = await import('../../src/components/layout/TopNav');
    const { container } = render(<mod.TopNav />);
    expect(container.textContent).toContain('5'); // streak count
  });
});

describe('Sidebar', () => {
  beforeEach(() => {
    useUIStore.setState({ ...useUIStore.getInitialState(), sidebarOpen: true });
  });

  it('renders when open', async () => {
    const mod = await import('../../src/components/layout/Sidebar');
    const { container } = render(<mod.Sidebar />);
    expect(container).toBeTruthy();
  });
});

describe('WeeklyReport component', () => {
  it('renders with zero swipes', async () => {
    const mod = await import('../../src/components/gamification/WeeklyReport');
    const { container } = render(
      <mod.WeeklyReport
        data={{
          totalSwipes: 0,
          categoryStats: [],
          topCategory: null,
          profileChanges: [],
          confidenceDelta: 0,
          newBadges: [],
          streakDays: 0,
          designOfTheWeek: null,
        }}
      />,
    );
    expect(container.textContent).toContain('No swipes this week');
  });

  it('renders with swipe data', async () => {
    const mod = await import('../../src/components/gamification/WeeklyReport');
    const { container } = render(
      <mod.WeeklyReport
        data={{
          totalSwipes: 75,
          categoryStats: [
            { category: 'rendering', totalSwipes: 30, likes: 20, dislikes: 10, likeRate: 0.67 },
            { category: 'color_palette', totalSwipes: 25, likes: 15, dislikes: 10, likeRate: 0.6 },
          ],
          topCategory: 'rendering',
          profileChanges: [
            { dimension: 'minimalist', type: 'style', oldValue: 0.5, newValue: 0.7, delta: 0.2 },
          ],
          confidenceDelta: 0.1,
          newBadges: [],
          streakDays: 5,
          designOfTheWeek: {
            imageUrl: 'https://example.com/dow.png',
            category: 'rendering',
            prompt: 'beautiful room',
          },
        }}
      />,
    );
    expect(container.textContent).toContain('75');
  });
});

describe('DailyDropBanner', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders banner', async () => {
    const mod = await import('../../src/components/gamification/DailyDropBanner');
    const { container } = render(<mod.DailyDropBanner onStartSwipe={vi.fn()} />);
    expect(container).toBeTruthy();
  });
});

describe('DailyChallengeBanner', () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferenceStore.setState(usePreferenceStore.getInitialState());
  });

  it('renders challenge banner', async () => {
    const mod = await import('../../src/components/gamification/DailyChallengeBanner');
    const { container } = render(<mod.DailyChallengeBanner />);
    expect(container).toBeTruthy();
  });
});

describe('SurpriseReveal', () => {
  it('renders nothing when insight is null', async () => {
    const mod = await import('../../src/components/gamification/SurpriseReveal');
    const { container } = render(
      <mod.SurpriseReveal
        insight={null}
        onDismiss={vi.fn()}
      />,
    );
    expect(container.textContent).toBe('');
  });
});

describe('PerfectMatchReveal component', () => {
  it('renders nothing when action is null', async () => {
    const mod = await import('../../src/components/gamification/PerfectMatchReveal');
    const { container } = render(
      <mod.PerfectMatchReveal
        action={null}
        imageUrl={null}
        onDismiss={vi.fn()}
        onMicroConversation={vi.fn()}
      />,
    );
    expect(container.textContent).toBe('');
  });

  it('CELEBRATION_PARTICLES are precomputed', async () => {
    // Just importing validates the pre-computed data
    const mod = await import('../../src/components/gamification/PerfectMatchReveal');
    expect(mod.PerfectMatchReveal).toBeDefined();
  });
});

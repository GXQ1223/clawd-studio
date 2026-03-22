import { describe, it, expect, vi } from 'vitest';

// Mock supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      then: vi.fn().mockImplementation((cb: (result: { data: unknown }) => void) => {
        cb({ data: null });
        return { catch: vi.fn() };
      }),
    }),
  },
}));

// Mock useAuth
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, session: null }),
}));

// Import after mocks
import { STREAK_MILESTONES } from '../../src/hooks/useStreak';

describe('useStreak', () => {
  describe('STREAK_MILESTONES', () => {
    it('has 5 milestones', () => {
      expect(STREAK_MILESTONES).toHaveLength(5);
    });

    it('milestones are in ascending order', () => {
      for (let i = 1; i < STREAK_MILESTONES.length; i++) {
        expect(STREAK_MILESTONES[i].days).toBeGreaterThan(STREAK_MILESTONES[i - 1].days);
      }
    });

    it('has correct milestone days', () => {
      const days = STREAK_MILESTONES.map((m) => m.days);
      expect(days).toEqual([3, 7, 14, 30, 60]);
    });

    it('has correct rewards', () => {
      expect(STREAK_MILESTONES[0].reward).toBe('design_dna_reveal');
      expect(STREAK_MILESTONES[1].reward).toBe('style_pack_unlock');
      expect(STREAK_MILESTONES[2].reward).toBe('perfect_match');
      expect(STREAK_MILESTONES[3].reward).toBe('design_evolution');
      expect(STREAK_MILESTONES[4].reward).toBe('taste_twin');
    });

    it('each milestone has a label', () => {
      STREAK_MILESTONES.forEach((m) => {
        expect(m.label).toBeTruthy();
        expect(typeof m.label).toBe('string');
      });
    });
  });
});

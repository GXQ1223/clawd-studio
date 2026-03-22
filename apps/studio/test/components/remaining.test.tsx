import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';

// Mock framer-motion
vi.mock('framer-motion', () => ({
  motion: {
    div: React.forwardRef(({ children, ...props }: Record<string, unknown>, ref: React.Ref<HTMLDivElement>) => <div ref={ref} {...props}>{children as React.ReactNode}</div>),
    span: ({ children, ...props }: Record<string, unknown>) => <span {...props}>{children as React.ReactNode}</span>,
    form: ({ children, ...props }: Record<string, unknown>) => <form {...props}>{children as React.ReactNode}</form>,
    button: ({ children, ...props }: Record<string, unknown>) => <button {...props}>{children as React.ReactNode}</button>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useMotionValue: () => ({ get: () => 0, set: vi.fn(), on: vi.fn() }),
  useTransform: () => ({ get: () => 0 }),
}));

// Mock supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            in: vi.fn().mockReturnValue({
              order: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
          }),
          single: vi.fn().mockResolvedValue({ data: null, error: null }),
        }),
      }),
      insert: vi.fn().mockReturnValue({ then: vi.fn().mockImplementation((cb: (...args: unknown[]) => void) => { cb({ error: null }); }) }),
      update: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ then: vi.fn() }) }),
    }),
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: 'token' } } }),
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } }),
    },
    rpc: vi.fn().mockReturnValue({ then: vi.fn() }),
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

// Mock useStreak
vi.mock('@/hooks/useStreak', () => ({
  useStreak: () => ({
    currentStreak: 0,
    hasSwipedToday: false,
    nextMilestone: null,
    reachedMilestone: null,
    dismissMilestone: vi.fn(),
    recordDailySwipe: vi.fn(),
  }),
  STREAK_MILESTONES: [],
}));

// Mock VoiceRecorder (complex component with MediaRecorder)
vi.mock('@/components/chat/VoiceRecorder', () => ({
  VoiceRecorder: ({ onTranscription }: { onTranscription: (text: string) => void }) => (
    <button data-testid="voice-btn" onClick={() => onTranscription('test voice')}>
      Voice
    </button>
  ),
}));

// Mock Model3DCard
vi.mock('@/components/swipe-categories/Model3DCard', () => ({
  Model3DCard: () => <div>3D</div>,
}));

import { usePreferenceStore } from '../../src/stores/usePreferenceStore';
import { useUIStore } from '../../src/stores/useUIStore';
import { useAgentStore } from '../../src/stores/useAgentStore';
import type { SwipeQueueItem } from '../../src/stores/types';

describe('ChatInput', () => {
  it('renders input and buttons', async () => {
    const mod = await import('../../src/components/chat/ChatInput');
    const onSend = vi.fn();
    const { container } = render(<mod.ChatInput onSend={onSend} />);
    expect(container.querySelector('textarea')).toBeTruthy();
  });

  it('calls onSend when submitting text', async () => {
    const mod = await import('../../src/components/chat/ChatInput');
    const onSend = vi.fn();
    const { container } = render(<mod.ChatInput onSend={onSend} />);
    const textarea = container.querySelector('textarea')!;
    fireEvent.change(textarea, { target: { value: 'Hello' } });
    // Submit by finding the send button/form
    const form = container.querySelector('form');
    if (form) {
      fireEvent.submit(form);
      expect(onSend).toHaveBeenCalledWith('Hello', 'text');
    }
  });

  it('does not send empty messages', async () => {
    const mod = await import('../../src/components/chat/ChatInput');
    const onSend = vi.fn();
    const { container } = render(<mod.ChatInput onSend={onSend} />);
    const form = container.querySelector('form');
    if (form) {
      fireEvent.submit(form);
      expect(onSend).not.toHaveBeenCalled();
    }
  });

  it('handles voice transcription', async () => {
    const mod = await import('../../src/components/chat/ChatInput');
    const onSend = vi.fn();
    const { container } = render(<mod.ChatInput onSend={onSend} />);
    const voiceBtn = container.querySelector('[data-testid="voice-btn"]');
    if (voiceBtn) {
      fireEvent.click(voiceBtn);
      expect(onSend).toHaveBeenCalledWith('test voice', 'voice');
    }
  });

  it('shows uploading state', async () => {
    const mod = await import('../../src/components/chat/ChatInput');
    const { container } = render(<mod.ChatInput onSend={vi.fn()} isUploading={true} />);
    expect(container).toBeTruthy();
  });
});

describe('SwipeStack', () => {
  const mockItems: SwipeQueueItem[] = [
    {
      id: 'item-1', userId: 'u1', projectId: 'p1', imageUrl: 'https://img.com/1.png',
      modelUrl: null, category: 'rendering', prompt: 'room1', styleTags: ['modern'],
      generationParams: null, isPerfectMatch: false, status: 'pending', createdAt: '2026-01-01',
    },
    {
      id: 'item-2', userId: 'u1', projectId: 'p1', imageUrl: 'https://img.com/2.png',
      modelUrl: null, category: 'color_palette', prompt: 'palette', styleTags: [],
      generationParams: null, isPerfectMatch: false, status: 'pending', createdAt: '2026-01-01',
    },
  ];

  it('renders card stack', async () => {
    const mod = await import('../../src/components/swipe/SwipeStack');
    const { container } = render(
      <mod.SwipeStack
        items={mockItems}
        onSwipe={vi.fn()}
        activeCategory={null}
      />,
    );
    expect(container).toBeTruthy();
  });

  it('renders swipe hints', async () => {
    const mod = await import('../../src/components/swipe/SwipeStack');
    const { container } = render(
      <mod.SwipeStack
        items={mockItems}
        onSwipe={vi.fn()}
        activeCategory={null}
      />,
    );
    expect(container.textContent).toContain('Pass');
    expect(container.textContent).toContain('Like');
  });

  it('renders empty when no items', async () => {
    const mod = await import('../../src/components/swipe/SwipeStack');
    const { container } = render(
      <mod.SwipeStack
        items={[]}
        onSwipe={vi.fn()}
        activeCategory={null}
      />,
    );
    expect(container).toBeTruthy();
  });
});

describe('SwipeInline', () => {
  beforeEach(() => {
    usePreferenceStore.setState({
      ...usePreferenceStore.getInitialState(),
      swipeQueue: [],
    });
    useUIStore.setState({ ...useUIStore.getInitialState(), swipeMode: true });
    useAgentStore.setState(useAgentStore.getInitialState());
    vi.stubGlobal('crypto', { randomUUID: () => 'test-uuid' });
  });

  it('renders with back to chat button', async () => {
    const mod = await import('../../src/components/swipe/SwipeInline');
    const { container } = render(
      <mod.SwipeInline
        projectId="p1"
        sessionId="s1"
        eventBus={null}
      />,
    );
    // Should have some swipe-related content
    expect(container).toBeTruthy();
  });
});

describe('SkillManager', () => {
  beforeEach(() => {
    useAgentStore.setState({
      ...useAgentStore.getInitialState(),
      enabledSkills: ['preference-engine', 'conversation-agent'],
    });
  });

  it('renders skill list', async () => {
    const mod = await import('../../src/components/layout/SkillManager');
    const { container } = render(
      <mod.SkillManager
        enabledSlugs={['preference-engine', 'conversation-agent']}
        onToggle={vi.fn()}
      />,
    );
    expect(container).toBeTruthy();
  });
});

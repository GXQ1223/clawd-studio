import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';

// Mock framer-motion
vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: Record<string, unknown>) => <div {...props}>{children as React.ReactNode}</div>,
    span: ({ children, ...props }: Record<string, unknown>) => <span {...props}>{children as React.ReactNode}</span>,
    form: ({ children, ...props }: Record<string, unknown>) => <form {...props}>{children as React.ReactNode}</form>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn().mockReturnValue({
      insert: vi.fn().mockReturnValue({
        then: vi.fn().mockImplementation((cb: (...args: unknown[]) => void) => { cb({ error: null }); }),
      }),
      update: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          then: vi.fn().mockImplementation((cb: (...args: unknown[]) => void) => { cb({ error: null }); }),
        }),
      }),
    }),
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } }),
    },
  },
}));

// Mock useAuth
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, session: null }),
}));

// Mock WeeklyReport (complex component)
vi.mock('@/components/gamification/WeeklyReport', () => ({
  WeeklyReport: () => <div>Weekly Report</div>,
}));

import type { AgentMessage } from '../../src/stores/types';
import { MessageBubble } from '../../src/components/chat/MessageBubble';

describe('MessageBubble', () => {
  const userMessage: AgentMessage = {
    id: 'msg-1',
    sessionId: 's1',
    role: 'user',
    content: 'Test message',
    messageType: 'text',
    metadata: null,
    createdAt: '2026-01-01T12:00:00Z',
  };

  const assistantMessage: AgentMessage = {
    id: 'msg-2',
    sessionId: 's1',
    role: 'assistant',
    content: 'Agent response with **bold** text',
    messageType: 'text',
    metadata: null,
    createdAt: '2026-01-01T12:00:01Z',
  };

  it('renders user message right-aligned', () => {
    const { container } = render(<MessageBubble message={userMessage} />);
    expect(container.textContent).toContain('Test message');
    expect(container.querySelector('.justify-end')).toBeTruthy();
  });

  it('renders assistant message left-aligned', () => {
    const { container } = render(<MessageBubble message={assistantMessage} />);
    expect(container.textContent).toContain('Agent response');
    expect(container.querySelector('.justify-start')).toBeTruthy();
  });

  it('renders voice message with voice icon label', () => {
    const voiceMsg: AgentMessage = {
      ...userMessage,
      messageType: 'voice',
    };
    const { container } = render(<MessageBubble message={voiceMsg} />);
    expect(container.textContent).toContain('Voice message');
  });

  it('renders image message with icon label', () => {
    const imgMsg: AgentMessage = {
      ...userMessage,
      messageType: 'image',
      metadata: { imageUrl: 'https://example.com/ref.jpg' },
    };
    const { container } = render(<MessageBubble message={imgMsg} />);
    expect(container.textContent).toContain('Reference image');
    const img = container.querySelector('img');
    expect(img).toBeTruthy();
    expect(img!.src).toContain('example.com');
  });

  it('renders system message centered', () => {
    const sysMsg: AgentMessage = {
      ...assistantMessage,
      role: 'system',
      content: 'System notification',
    };
    const { container } = render(<MessageBubble message={sysMsg} />);
    expect(container.textContent).toContain('System notification');
    expect(container.querySelector('.justify-center')).toBeTruthy();
  });

  it('renders time stamp', () => {
    const { container } = render(<MessageBubble message={userMessage} />);
    // Should have a time display element
    expect(container.querySelector('.text-\\[10px\\]')).toBeTruthy();
  });

  it('renders weekly report for weekly_report metadata type', () => {
    const reportMsg: AgentMessage = {
      id: 'msg-3',
      sessionId: 's1',
      role: 'assistant',
      content: 'Your weekly report',
      messageType: 'system',
      metadata: {
        type: 'weekly_report',
        report_data: {
          weekStartDate: '2026-03-16',
          weekEndDate: '2026-03-22',
          totalSwipes: 100,
          categoryBreakdown: [],
          profileChanges: [],
          newBadges: [],
          streakDays: 5,
        },
      },
      createdAt: '2026-03-22T10:00:00Z',
    };
    const { container } = render(<MessageBubble message={reportMsg} />);
    expect(container.textContent).toContain('Weekly Report');
  });
});

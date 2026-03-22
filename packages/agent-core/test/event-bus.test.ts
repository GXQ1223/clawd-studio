import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  SkillEventBus,
  SWIPE_RECORDED,
  TASTE_PROFILE_UPDATED,
  RENDER_GENERATED,
  REFERENCE_ANALYZED,
  FLOOR_PLAN_UPDATED,
  MODEL_GENERATED,
  CONVERSATION_SIGNAL,
  CATEGORY_UNLOCKED,
  VOICE_TRANSCRIBED,
} from '../src/skills/event-bus.js';
import type { SkillEvent, SwipeRecordedPayload } from '../src/skills/types.js';

describe('SkillEventBus', () => {
  let bus: SkillEventBus;

  beforeEach(() => {
    bus = new SkillEventBus();
  });

  it('exports all standard event constants', () => {
    expect(SWIPE_RECORDED).toBe('SWIPE_RECORDED');
    expect(TASTE_PROFILE_UPDATED).toBe('TASTE_PROFILE_UPDATED');
    expect(RENDER_GENERATED).toBe('RENDER_GENERATED');
    expect(REFERENCE_ANALYZED).toBe('REFERENCE_ANALYZED');
    expect(FLOOR_PLAN_UPDATED).toBe('FLOOR_PLAN_UPDATED');
    expect(MODEL_GENERATED).toBe('MODEL_GENERATED');
    expect(CONVERSATION_SIGNAL).toBe('CONVERSATION_SIGNAL');
    expect(CATEGORY_UNLOCKED).toBe('CATEGORY_UNLOCKED');
    expect(VOICE_TRANSCRIBED).toBe('VOICE_TRANSCRIBED');
  });

  it('calls listener when event is emitted', async () => {
    const listener = vi.fn();
    bus.on(SWIPE_RECORDED, listener);

    const payload: SwipeRecordedPayload = {
      userId: 'user-1',
      imageId: 'img-1',
      category: 'rendering',
      direction: 'right',
      swipeDurationMs: 500,
      styleTags: ['minimalist'],
    };

    await bus.emit(SWIPE_RECORDED, payload, 'test');

    expect(listener).toHaveBeenCalledOnce();
    const event: SkillEvent<SwipeRecordedPayload> = listener.mock.calls[0][0];
    expect(event.type).toBe('SWIPE_RECORDED');
    expect(event.payload).toEqual(payload);
    expect(event.source).toBe('test');
    expect(event.timestamp).toBeGreaterThan(0);
  });

  it('supports multiple listeners for the same event', async () => {
    const listener1 = vi.fn();
    const listener2 = vi.fn();
    bus.on(SWIPE_RECORDED, listener1);
    bus.on(SWIPE_RECORDED, listener2);

    await bus.emit(SWIPE_RECORDED, {
      userId: 'u', imageId: 'i', category: 'rendering',
      direction: 'left', swipeDurationMs: 300, styleTags: [],
    }, 'test');

    expect(listener1).toHaveBeenCalledOnce();
    expect(listener2).toHaveBeenCalledOnce();
  });

  it('removes listener with off()', async () => {
    const listener = vi.fn();
    bus.on(SWIPE_RECORDED, listener);
    bus.off(SWIPE_RECORDED, listener);

    await bus.emit(SWIPE_RECORDED, {
      userId: 'u', imageId: 'i', category: 'rendering',
      direction: 'left', swipeDurationMs: 300, styleTags: [],
    }, 'test');

    expect(listener).not.toHaveBeenCalled();
  });

  it('does not throw when emitting with no listeners', async () => {
    await expect(
      bus.emit(CATEGORY_UNLOCKED, {
        userId: 'u', category: 'floor_layout', totalSwipes: 20,
      }, 'test')
    ).resolves.toBeUndefined();
  });

  it('awaits async listeners', async () => {
    const order: number[] = [];
    bus.on(VOICE_TRANSCRIBED, async () => {
      await new Promise((r) => setTimeout(r, 10));
      order.push(1);
    });
    bus.on(VOICE_TRANSCRIBED, async () => {
      order.push(2);
    });

    await bus.emit(VOICE_TRANSCRIBED, {
      userId: 'u', sessionId: 's', transcription: 'hello', audioDurationMs: 1000,
    }, 'test');

    expect(order).toContain(1);
    expect(order).toContain(2);
  });

  it('reports listener count correctly', () => {
    expect(bus.listenerCount(SWIPE_RECORDED)).toBe(0);

    const listener = vi.fn();
    bus.on(SWIPE_RECORDED, listener);
    expect(bus.listenerCount(SWIPE_RECORDED)).toBe(1);

    bus.off(SWIPE_RECORDED, listener);
    expect(bus.listenerCount(SWIPE_RECORDED)).toBe(0);
  });

  it('removeAllListeners clears specific event', () => {
    bus.on(SWIPE_RECORDED, vi.fn());
    bus.on(SWIPE_RECORDED, vi.fn());
    bus.on(CATEGORY_UNLOCKED, vi.fn());

    bus.removeAllListeners(SWIPE_RECORDED);
    expect(bus.listenerCount(SWIPE_RECORDED)).toBe(0);
    expect(bus.listenerCount(CATEGORY_UNLOCKED)).toBe(1);
  });

  it('removeAllListeners with no arg clears everything', () => {
    bus.on(SWIPE_RECORDED, vi.fn());
    bus.on(CATEGORY_UNLOCKED, vi.fn());

    bus.removeAllListeners();
    expect(bus.listenerCount(SWIPE_RECORDED)).toBe(0);
    expect(bus.listenerCount(CATEGORY_UNLOCKED)).toBe(0);
  });

  it('does not call listeners for different event types', async () => {
    const listener = vi.fn();
    bus.on(SWIPE_RECORDED, listener);

    await bus.emit(CATEGORY_UNLOCKED, {
      userId: 'u', category: 'floor_layout', totalSwipes: 20,
    }, 'test');

    expect(listener).not.toHaveBeenCalled();
  });
});

import type {
  SkillEvent,
  SkillEventType,
  SwipeRecordedPayload,
  TasteProfileUpdatedPayload,
  RenderGeneratedPayload,
  ReferenceAnalyzedPayload,
  FloorPlanUpdatedPayload,
  ModelGeneratedPayload,
  ConversationSignalPayload,
  CategoryUnlockedPayload,
  VoiceTranscribedPayload,
} from './types.js';

// ─── Standard Event Constants ───────────────────────────────────────────────

export const SWIPE_RECORDED: SkillEventType = 'SWIPE_RECORDED';
export const TASTE_PROFILE_UPDATED: SkillEventType = 'TASTE_PROFILE_UPDATED';
export const RENDER_GENERATED: SkillEventType = 'RENDER_GENERATED';
export const REFERENCE_ANALYZED: SkillEventType = 'REFERENCE_ANALYZED';
export const FLOOR_PLAN_UPDATED: SkillEventType = 'FLOOR_PLAN_UPDATED';
export const MODEL_GENERATED: SkillEventType = 'MODEL_GENERATED';
export const CONVERSATION_SIGNAL: SkillEventType = 'CONVERSATION_SIGNAL';
export const CATEGORY_UNLOCKED: SkillEventType = 'CATEGORY_UNLOCKED';
export const VOICE_TRANSCRIBED: SkillEventType = 'VOICE_TRANSCRIBED';

// ─── Event Payload Map ──────────────────────────────────────────────────────

export interface SkillEventPayloadMap {
  SWIPE_RECORDED: SwipeRecordedPayload;
  TASTE_PROFILE_UPDATED: TasteProfileUpdatedPayload;
  RENDER_GENERATED: RenderGeneratedPayload;
  REFERENCE_ANALYZED: ReferenceAnalyzedPayload;
  FLOOR_PLAN_UPDATED: FloorPlanUpdatedPayload;
  MODEL_GENERATED: ModelGeneratedPayload;
  CONVERSATION_SIGNAL: ConversationSignalPayload;
  CATEGORY_UNLOCKED: CategoryUnlockedPayload;
  VOICE_TRANSCRIBED: VoiceTranscribedPayload;
}

// ─── Listener Type ──────────────────────────────────────────────────────────

type EventListener<T = unknown> = (event: SkillEvent<T>) => void | Promise<void>;

// ─── SkillEventBus ──────────────────────────────────────────────────────────

export class SkillEventBus {
  private listeners = new Map<SkillEventType, Set<EventListener>>();

  on<K extends SkillEventType>(
    eventType: K,
    listener: EventListener<SkillEventPayloadMap[K]>
  ): void {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set());
    }
    this.listeners.get(eventType)!.add(listener as EventListener);
  }

  off<K extends SkillEventType>(
    eventType: K,
    listener: EventListener<SkillEventPayloadMap[K]>
  ): void {
    const set = this.listeners.get(eventType);
    if (set) {
      set.delete(listener as EventListener);
      if (set.size === 0) {
        this.listeners.delete(eventType);
      }
    }
  }

  async emit<K extends SkillEventType>(
    eventType: K,
    payload: SkillEventPayloadMap[K],
    source: string
  ): Promise<void> {
    const event: SkillEvent<SkillEventPayloadMap[K]> = {
      type: eventType,
      payload,
      timestamp: Date.now(),
      source,
    };

    const set = this.listeners.get(eventType);
    if (!set) return;

    const promises: Promise<void>[] = [];
    for (const listener of set) {
      const result = (listener as EventListener<SkillEventPayloadMap[K]>)(event);
      if (result instanceof Promise) {
        promises.push(result);
      }
    }

    if (promises.length > 0) {
      await Promise.all(promises);
    }
  }

  listenerCount(eventType: SkillEventType): number {
    return this.listeners.get(eventType)?.size ?? 0;
  }

  removeAllListeners(eventType?: SkillEventType): void {
    if (eventType) {
      this.listeners.delete(eventType);
    } else {
      this.listeners.clear();
    }
  }
}

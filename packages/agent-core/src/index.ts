// @clawd/agent-core — Core agent types and classes

export type {
  Discipline,
  SwipeCategory,
  TasteProfile,
  AgentToolDefinition,
  AgentToolParameter,
  SwipeRecordedPayload,
  TasteProfileUpdatedPayload,
  CategoryUnlockedPayload,
  VoiceTranscribedPayload,
  RenderGeneratedPayload,
  ReferenceAnalyzedPayload,
  FloorPlanUpdatedPayload,
  ModelGeneratedPayload,
  ConversationSignalPayload,
  SkillHooks,
  SkillManifest,
  SkillContext,
  SkillToolResult,
  SkillMessage,
  SkillEventType,
  SkillEvent,
  SkillPlugin,
} from './skills/types.js';

export {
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
} from './skills/event-bus.js';

export type { SkillEventPayloadMap } from './skills/event-bus.js';

export { SkillRegistry } from './skills/registry.js';

export { DesignerAgent, generateId } from './agent.js';
export type {
  AgentMessage,
  ExecutionStep,
  ExecutionPlan,
  BriefAnalysis,
  ProgressEventType,
  ProgressEvent,
  OnProgressCallback,
  MessagePersistence,
  DesignerAgentOptions,
} from './agent.js';

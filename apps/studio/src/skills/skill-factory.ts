/**
 * Skill Factory — Creates skill plugin instances and wires their event emitters
 * to the shared SkillEventBus so cross-skill communication works end-to-end.
 */
import type { SkillPlugin, SkillEventBus } from '@clawd/agent-core';
import {
  TASTE_PROFILE_UPDATED,
  CATEGORY_UNLOCKED,
  CONVERSATION_SIGNAL,
  REFERENCE_ANALYZED,
  FLOOR_PLAN_UPDATED,
  MODEL_GENERATED,
} from '@clawd/agent-core';

import { PreferenceEngineSkill } from './preference-engine';
import type { EventEmitter as PreferenceEventEmitter } from './preference-engine';
import { ConversationAgentSkill } from './conversation-agent';
import type { ConversationEventEmitter } from './conversation-agent';
import { ReferenceAnalyzerSkill } from './reference-analyzer';
import type { ReferenceEventEmitter } from './reference-analyzer';
import { FloorPlan3DSkill } from './floor-plan-3d';
import type { FloorPlanEventEmitter } from './floor-plan-3d';
import { Meshy3DSkill } from './meshy-3d';
import type { MeshyEventEmitter } from './meshy-3d';

// ─── Event Emitter Adapters ───────────────────────────────────────────────────
// Bridge each skill's typed EventEmitter interface to the shared SkillEventBus.

function createPreferenceEventEmitter(eventBus: SkillEventBus): PreferenceEventEmitter {
  return {
    async emitCategoryUnlocked(userId, category, totalSwipes) {
      await eventBus.emit(CATEGORY_UNLOCKED, { userId, category, totalSwipes }, 'preference-engine');
    },
    async emitTasteProfileUpdated(userId, profile, previousConfidence, newConfidence) {
      await eventBus.emit(TASTE_PROFILE_UPDATED, {
        userId,
        profile,
        previousConfidence,
        newConfidence,
      }, 'preference-engine');
    },
  };
}

function createConversationEventEmitter(eventBus: SkillEventBus): ConversationEventEmitter {
  return {
    async emitConversationSignal(payload) {
      await eventBus.emit(CONVERSATION_SIGNAL, payload, 'conversation-agent');
    },
  };
}

function createReferenceEventEmitter(eventBus: SkillEventBus): ReferenceEventEmitter {
  return {
    async emitReferenceAnalyzed(payload) {
      await eventBus.emit(REFERENCE_ANALYZED, payload, 'reference-analyzer');
    },
  };
}

function createFloorPlanEventEmitter(eventBus: SkillEventBus): FloorPlanEventEmitter {
  return {
    async emitFloorPlanUpdated(payload) {
      await eventBus.emit(FLOOR_PLAN_UPDATED, payload, 'floor-plan-3d');
    },
  };
}

function createMeshyEventEmitter(eventBus: SkillEventBus): MeshyEventEmitter {
  return {
    async emitModelGenerated(payload) {
      await eventBus.emit(MODEL_GENERATED, payload, 'meshy-3d');
    },
  };
}

// ─── Skill Factory ────────────────────────────────────────────────────────────

/**
 * All available skill slugs and their factory functions.
 */
const SKILL_FACTORIES: Record<string, (eventBus: SkillEventBus) => SkillPlugin> = {
  'preference-engine': (eventBus) => {
    const emitter = createPreferenceEventEmitter(eventBus);
    return new PreferenceEngineSkill(emitter);
  },
  'conversation-agent': (eventBus) => {
    const emitter = createConversationEventEmitter(eventBus);
    return new ConversationAgentSkill(emitter);
  },
  'reference-analyzer': (eventBus) => {
    const emitter = createReferenceEventEmitter(eventBus);
    return new ReferenceAnalyzerSkill(emitter);
  },
  'floor-plan-3d': (eventBus) => {
    const emitter = createFloorPlanEventEmitter(eventBus);
    return new FloorPlan3DSkill(emitter);
  },
  'meshy-3d': (eventBus) => {
    const emitter = createMeshyEventEmitter(eventBus);
    return new Meshy3DSkill(emitter);
  },
};

/**
 * Creates a skill plugin instance for the given slug with its event emitter
 * wired to the provided SkillEventBus.
 *
 * Returns null if the slug is not recognized.
 */
export function createSkillInstance(slug: string, eventBus: SkillEventBus): SkillPlugin | null {
  const factory = SKILL_FACTORIES[slug];
  if (!factory) {
    console.warn(`Unknown skill slug: "${slug}". Skipping registration.`);
    return null;
  }
  return factory(eventBus);
}

/**
 * Returns the list of all available skill slugs.
 */
export function getAvailableSkillSlugs(): string[] {
  return Object.keys(SKILL_FACTORIES);
}

/**
 * Returns slugs of skills that have `defaultEnabled: true` in their manifest.
 * Useful for initializing a new project with default skills.
 */
export function getDefaultEnabledSlugs(eventBus: SkillEventBus): string[] {
  const defaults: string[] = [];
  for (const [slug, factory] of Object.entries(SKILL_FACTORIES)) {
    const instance = factory(eventBus);
    if (instance.manifest.defaultEnabled) {
      defaults.push(slug);
    }
  }
  return defaults;
}

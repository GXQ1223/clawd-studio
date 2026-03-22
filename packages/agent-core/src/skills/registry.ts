import type {
  SkillPlugin,
  SkillContext,
  SkillToolResult,
  SkillHooks,
  SkillEventType,
} from './types.js';
import { SkillEventBus } from './event-bus.js';
import type { SkillEventPayloadMap } from './event-bus.js';

// ─── Hook-to-Event Mapping ─────────────────────────────────────────────────

const HOOK_EVENT_MAP: Record<string, SkillEventType> = {
  onSwipeRecorded: 'SWIPE_RECORDED',
  onTasteProfileUpdated: 'TASTE_PROFILE_UPDATED',
  onRenderGenerated: 'RENDER_GENERATED',
  onReferenceAnalyzed: 'REFERENCE_ANALYZED',
  onFloorPlanUpdated: 'FLOOR_PLAN_UPDATED',
  onModelGenerated: 'MODEL_GENERATED',
  onConversationSignal: 'CONVERSATION_SIGNAL',
  onCategoryUnlocked: 'CATEGORY_UNLOCKED',
  onVoiceTranscribed: 'VOICE_TRANSCRIBED',
} as const;

// ─── SkillRegistry ──────────────────────────────────────────────────────────

export class SkillRegistry {
  private skills = new Map<string, SkillPlugin>();
  private toolToSkill = new Map<string, string>();
  private eventBus: SkillEventBus;

  constructor(eventBus?: SkillEventBus) {
    this.eventBus = eventBus ?? new SkillEventBus();
  }

  getEventBus(): SkillEventBus {
    return this.eventBus;
  }

  async register(skill: SkillPlugin, context: SkillContext): Promise<void> {
    const { slug } = skill.manifest;

    if (this.skills.has(slug)) {
      throw new Error(`Skill "${slug}" is already registered`);
    }

    // Register tool-to-skill mappings
    for (const tool of skill.manifest.agentTools) {
      if (this.toolToSkill.has(tool.name)) {
        throw new Error(
          `Tool "${tool.name}" is already registered by skill "${this.toolToSkill.get(tool.name)}"`
        );
      }
      this.toolToSkill.set(tool.name, slug);
    }

    // Wire up hooks to event bus
    const hooks = skill.manifest.hooks;
    if (hooks) {
      for (const [hookName, eventType] of Object.entries(HOOK_EVENT_MAP)) {
        const hookFn = hooks[hookName as keyof SkillHooks];
        if (hookFn) {
          this.eventBus.on(eventType, (event) => {
            return (hookFn as (payload: unknown) => Promise<void>)(event.payload);
          });
        }
      }
    }

    this.skills.set(slug, skill);
    await skill.onLoad(context);
  }

  async unregister(slug: string): Promise<void> {
    const skill = this.skills.get(slug);
    if (!skill) {
      throw new Error(`Skill "${slug}" is not registered`);
    }

    // Remove tool mappings
    for (const tool of skill.manifest.agentTools) {
      this.toolToSkill.delete(tool.name);
    }

    await skill.onUnload();
    this.skills.delete(slug);
  }

  async executeTool(
    toolName: string,
    params: Record<string, unknown>,
    context: SkillContext
  ): Promise<SkillToolResult> {
    const skillSlug = this.toolToSkill.get(toolName);
    if (!skillSlug) {
      return { success: false, error: `No skill registered for tool "${toolName}"` };
    }

    const skill = this.skills.get(skillSlug);
    if (!skill) {
      return { success: false, error: `Skill "${skillSlug}" not found` };
    }

    return skill.executeTool(toolName, params, context);
  }

  async fireHook<K extends SkillEventType>(
    eventType: K,
    payload: SkillEventPayloadMap[K],
    source: string
  ): Promise<void> {
    await this.eventBus.emit(eventType, payload, source);
  }

  getSkill(slug: string): SkillPlugin | undefined {
    return this.skills.get(slug);
  }

  listSkills(): SkillPlugin[] {
    return Array.from(this.skills.values());
  }

  listTools(): Array<{ toolName: string; skillSlug: string }> {
    return Array.from(this.toolToSkill.entries()).map(([toolName, skillSlug]) => ({
      toolName,
      skillSlug,
    }));
  }

  hasSkill(slug: string): boolean {
    return this.skills.has(slug);
  }

  hasTool(toolName: string): boolean {
    return this.toolToSkill.has(toolName);
  }
}

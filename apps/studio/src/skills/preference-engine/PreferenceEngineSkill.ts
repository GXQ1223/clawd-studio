import type {
  SkillPlugin,
  SkillManifest,
  SkillContext,
  SkillToolResult,
  TasteProfile,
  SwipeRecordedPayload,
  ReferenceAnalyzedPayload,
  ConversationSignalPayload,
  SwipeCategory,
} from '@clawd/agent-core';
import { CATEGORY_UNLOCK_THRESHOLDS } from './types';
import type { PreferenceSignal } from './types';
import { applySignalsToProfile, findNewlyUnlockedCategories } from './profile-computation';
import {
  extractSwipeSignals,
  extractReferenceSignals,
  extractConversationSignals,
} from './signal-extraction';

// ─── Supabase Helper ────────────────────────────────────────────────────────

interface SupabaseAdapter {
  writeSignals(userId: string, projectId: string | null, signals: PreferenceSignal[]): Promise<void>;
  updateTasteProfile(userId: string, profile: TasteProfile): Promise<void>;
  getTasteProfile(userId: string): Promise<TasteProfile | null>;
  getSwipeCount(userId: string): Promise<number>;
  getUnlockedCategories(userId: string): Promise<SwipeCategory[]>;
  updateUnlockedCategories(userId: string, categories: SwipeCategory[]): Promise<void>;
  getSignals(userId: string, limit?: number): Promise<PreferenceSignal[]>;
}

// ─── Default Supabase Adapter (uses edge function via fetch) ────────────────

function createSupabaseAdapter(supabaseUrl: string, accessToken: string): SupabaseAdapter {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${accessToken}`,
  };

  return {
    async writeSignals(userId, projectId, signals) {
      const rows = signals.map((s) => ({
        user_id: userId,
        project_id: projectId,
        source: s.source,
        signal_type: s.signalType,
        category: s.category,
        dimension: s.dimension,
        value: s.value,
        weight: s.weight,
        metadata: {},
      }));

      const response = await fetch(`${supabaseUrl}/rest/v1/preference_signals`, {
        method: 'POST',
        headers: {
          ...headers,
          apikey: accessToken,
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(rows),
      });

      if (!response.ok) {
        throw new Error(`Failed to write signals: ${response.statusText}`);
      }
    },

    async updateTasteProfile(userId, profile) {
      const response = await fetch(
        `${supabaseUrl}/rest/v1/profiles?user_id=eq.${userId}`,
        {
          method: 'PATCH',
          headers: {
            ...headers,
            apikey: accessToken,
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            taste_profile: profile,
            confidence: profile.confidence,
          }),
        },
      );

      if (!response.ok) {
        throw new Error(`Failed to update taste profile: ${response.statusText}`);
      }
    },

    async getTasteProfile(userId) {
      const response = await fetch(
        `${supabaseUrl}/rest/v1/profiles?user_id=eq.${userId}&select=taste_profile`,
        {
          headers: { ...headers, apikey: accessToken },
        },
      );

      if (!response.ok) return null;

      const data = (await response.json()) as Array<{ taste_profile: TasteProfile | null }>;
      return data[0]?.taste_profile ?? null;
    },

    async getSwipeCount(userId) {
      const response = await fetch(
        `${supabaseUrl}/rest/v1/profiles?user_id=eq.${userId}&select=swipe_count`,
        {
          headers: { ...headers, apikey: accessToken },
        },
      );

      if (!response.ok) return 0;

      const data = (await response.json()) as Array<{ swipe_count: number }>;
      return data[0]?.swipe_count ?? 0;
    },

    async getUnlockedCategories(userId) {
      const response = await fetch(
        `${supabaseUrl}/rest/v1/profiles?user_id=eq.${userId}&select=unlocked_categories`,
        {
          headers: { ...headers, apikey: accessToken },
        },
      );

      if (!response.ok) return ['rendering', 'color_palette'] as SwipeCategory[];

      const data = (await response.json()) as Array<{ unlocked_categories: SwipeCategory[] }>;
      return data[0]?.unlocked_categories ?? ['rendering', 'color_palette'];
    },

    async updateUnlockedCategories(userId, categories) {
      const response = await fetch(
        `${supabaseUrl}/rest/v1/profiles?user_id=eq.${userId}`,
        {
          method: 'PATCH',
          headers: {
            ...headers,
            apikey: accessToken,
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({ unlocked_categories: categories }),
        },
      );

      if (!response.ok) {
        throw new Error(`Failed to update unlocked categories: ${response.statusText}`);
      }
    },

    async getSignals(userId, limit = 200) {
      const response = await fetch(
        `${supabaseUrl}/rest/v1/preference_signals?user_id=eq.${userId}&order=created_at.desc&limit=${limit}`,
        {
          headers: { ...headers, apikey: accessToken },
        },
      );

      if (!response.ok) return [];

      const data = (await response.json()) as Array<{
        source: 'swipe' | 'conversation' | 'reference';
        signal_type: string;
        category: string | null;
        dimension: string;
        value: number;
        weight: number;
      }>;

      return data.map((row) => ({
        source: row.source,
        signalType: row.signal_type as PreferenceSignal['signalType'],
        category: (row.category as SwipeCategory) ?? null,
        dimension: row.dimension,
        value: row.value,
        weight: row.weight,
      }));
    },
  };
}

// ─── Event Emitter Interface ────────────────────────────────────────────────

export interface EventEmitter {
  emitCategoryUnlocked(userId: string, category: SwipeCategory, totalSwipes: number): Promise<void>;
  emitTasteProfileUpdated(
    userId: string,
    profile: TasteProfile,
    previousConfidence: number,
    newConfidence: number,
  ): Promise<void>;
}

// ─── PreferenceEngineSkill ──────────────────────────────────────────────────

export class PreferenceEngineSkill implements SkillPlugin {
  private adapter: SupabaseAdapter | null = null;
  private eventEmitter: EventEmitter | null = null;

  manifest: SkillManifest = {
    slug: 'preference-engine',
    name: 'Preference Engine',
    version: '1.0.0',
    description:
      'Processes preference signals from swipes, conversations, and reference images. Maintains the user taste profile with EMA-based updates and manages category unlock progression.',
    disciplines: ['interior', 'architecture', 'landscape', 'product'],
    requiredSecrets: [],
    agentTools: [
      {
        name: 'update_taste_profile',
        description: 'Recompute the user taste profile from accumulated preference signals',
        parameters: {
          userId: { type: 'string', description: 'The user ID' },
        },
        required: ['userId'],
      },
      {
        name: 'get_taste_profile',
        description: 'Retrieve the current taste profile for a user',
        parameters: {
          userId: { type: 'string', description: 'The user ID' },
        },
        required: ['userId'],
      },
      {
        name: 'record_preference_signal',
        description: 'Record a manual preference signal',
        parameters: {
          userId: { type: 'string', description: 'The user ID' },
          source: {
            type: 'string',
            description: 'Signal source',
            enum: ['swipe', 'conversation', 'reference'],
          },
          signalType: {
            type: 'string',
            description: 'Type of preference signal',
            enum: ['style', 'color', 'material', 'spatial', 'layout', 'furniture'],
          },
          dimension: { type: 'string', description: 'The preference dimension key' },
          value: { type: 'number', description: 'Signal value (-1 to 1)' },
          category: { type: 'string', description: 'Optional swipe category' },
        },
        required: ['userId', 'source', 'signalType', 'dimension', 'value'],
      },
    ],
    hooks: {
      onSwipeRecorded: (payload: SwipeRecordedPayload) => this.handleSwipeRecorded(payload),
      onReferenceAnalyzed: (payload: ReferenceAnalyzedPayload) =>
        this.handleReferenceAnalyzed(payload),
      onConversationSignal: (payload: ConversationSignalPayload) =>
        this.handleConversationSignal(payload),
    },
    defaultEnabled: true,
  };

  constructor(eventEmitter?: EventEmitter) {
    this.eventEmitter = eventEmitter ?? null;
  }

  setEventEmitter(emitter: EventEmitter): void {
    this.eventEmitter = emitter;
  }

  setAdapter(adapter: SupabaseAdapter): void {
    this.adapter = adapter;
  }

  async onLoad(context: SkillContext): Promise<void> {
    this.adapter = createSupabaseAdapter(context.supabaseUrl, context.accessToken);
  }

  async onUnload(): Promise<void> {
    this.adapter = null;
  }

  async executeTool(
    toolName: string,
    params: Record<string, unknown>,
    context: SkillContext,
  ): Promise<SkillToolResult> {
    switch (toolName) {
      case 'update_taste_profile':
        return this.toolUpdateTasteProfile(params, context);
      case 'get_taste_profile':
        return this.toolGetTasteProfile(params, context);
      case 'record_preference_signal':
        return this.toolRecordPreferenceSignal(params, context);
      default:
        return { success: false, error: `Unknown tool: ${toolName}` };
    }
  }

  // ─── Tool Implementations ───────────────────────────────────────────────

  private async toolUpdateTasteProfile(
    params: Record<string, unknown>,
    context: SkillContext,
  ): Promise<SkillToolResult> {
    const userId = (params['userId'] as string) ?? context.userId;

    if (!this.adapter) {
      return { success: false, error: 'Adapter not initialized' };
    }

    const currentProfile = await this.adapter.getTasteProfile(userId);
    if (!currentProfile) {
      return { success: false, error: 'No taste profile found' };
    }

    const signals = await this.adapter.getSignals(userId);
    const previousConfidence = currentProfile.confidence;
    const updatedProfile = applySignalsToProfile(currentProfile, signals);

    await this.adapter.updateTasteProfile(userId, updatedProfile);

    if (this.eventEmitter) {
      await this.eventEmitter.emitTasteProfileUpdated(
        userId,
        updatedProfile,
        previousConfidence,
        updatedProfile.confidence,
      );
    }

    return {
      success: true,
      data: updatedProfile,
      messages: [
        {
          role: 'system',
          content: `Taste profile updated. Confidence: ${(updatedProfile.confidence * 100).toFixed(0)}%`,
          messageType: 'system',
        },
      ],
    };
  }

  private async toolGetTasteProfile(
    params: Record<string, unknown>,
    context: SkillContext,
  ): Promise<SkillToolResult> {
    const userId = (params['userId'] as string) ?? context.userId;

    if (!this.adapter) {
      return { success: false, error: 'Adapter not initialized' };
    }

    const profile = await this.adapter.getTasteProfile(userId);
    if (!profile) {
      return { success: false, error: 'No taste profile found' };
    }

    return { success: true, data: profile };
  }

  private async toolRecordPreferenceSignal(
    params: Record<string, unknown>,
    context: SkillContext,
  ): Promise<SkillToolResult> {
    const userId = (params['userId'] as string) ?? context.userId;

    if (!this.adapter) {
      return { success: false, error: 'Adapter not initialized' };
    }

    const signal: PreferenceSignal = {
      source: params['source'] as PreferenceSignal['source'],
      signalType: params['signalType'] as PreferenceSignal['signalType'],
      category: (params['category'] as SwipeCategory) ?? null,
      dimension: params['dimension'] as string,
      value: params['value'] as number,
      weight: 1.0,
    };

    await this.adapter.writeSignals(userId, context.projectId, [signal]);

    return {
      success: true,
      data: signal,
    };
  }

  // ─── Hook Implementations ───────────────────────────────────────────────

  private async handleSwipeRecorded(payload: SwipeRecordedPayload): Promise<void> {
    if (!this.adapter) return;

    const signals = extractSwipeSignals(payload);
    await this.adapter.writeSignals(payload.userId, null, signals);

    // Check for category unlocks
    const swipeCount = await this.adapter.getSwipeCount(payload.userId);
    const currentUnlocked = await this.adapter.getUnlockedCategories(payload.userId);
    const newlyUnlocked = findNewlyUnlockedCategories(
      swipeCount,
      currentUnlocked,
      CATEGORY_UNLOCK_THRESHOLDS,
    );

    if (newlyUnlocked.length > 0) {
      const allUnlocked = [...currentUnlocked, ...newlyUnlocked];
      await this.adapter.updateUnlockedCategories(payload.userId, allUnlocked);

      if (this.eventEmitter) {
        for (const category of newlyUnlocked) {
          await this.eventEmitter.emitCategoryUnlocked(
            payload.userId,
            category,
            swipeCount,
          );
        }
      }
    }
  }

  private async handleReferenceAnalyzed(payload: ReferenceAnalyzedPayload): Promise<void> {
    if (!this.adapter) return;

    const signals = extractReferenceSignals(payload);
    await this.adapter.writeSignals(payload.userId, payload.projectId, signals);
  }

  private async handleConversationSignal(payload: ConversationSignalPayload): Promise<void> {
    if (!this.adapter) return;

    const signals = extractConversationSignals(payload);
    await this.adapter.writeSignals(payload.userId, null, signals);

    // Immediately recompute taste profile so interview responses are reflected
    // in the UI in real time — users see their radar chart move as they talk
    const currentProfile = await this.adapter.getTasteProfile(payload.userId);
    if (currentProfile) {
      const allSignals = await this.adapter.getSignals(payload.userId);
      const previousConfidence = currentProfile.confidence;
      const updatedProfile = applySignalsToProfile(currentProfile, allSignals);

      await this.adapter.updateTasteProfile(payload.userId, updatedProfile);

      if (this.eventEmitter) {
        await this.eventEmitter.emitTasteProfileUpdated(
          payload.userId,
          updatedProfile,
          previousConfidence,
          updatedProfile.confidence,
        );
      }
    }
  }
}

export { createSupabaseAdapter };
export type { SupabaseAdapter };

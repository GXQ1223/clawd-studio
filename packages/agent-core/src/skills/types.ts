// ─── Discipline ───────────────────────────────────────────────────────────────

export type Discipline =
  | 'interior'
  | 'architecture'
  | 'landscape'
  | 'product';

// ─── Swipe Categories ────────────────────────────────────────────────────────

export type SwipeCategory =
  | 'rendering'
  | 'floor_layout'
  | 'color_palette'
  | 'axonometric'
  | '3d_model'
  | 'movement_flow'
  | 'material'
  | 'furniture';

// ─── Taste Profile ───────────────────────────────────────────────────────────

export interface TasteProfile {
  version: number;
  confidence: number;
  style_vector: Record<string, number>;
  color_preferences: Record<string, number>;
  material_preferences: Record<string, number>;
  spatial_preferences: Record<string, number>;
  layout_preferences: Record<string, number>;
  furniture_preferences: Record<string, number>;
  liked_clip_centroid: number[];
  disliked_clip_centroid: number[];
  category_confidence: Partial<Record<SwipeCategory, number>>;
  conversation_keywords: string[];
  reference_image_ids: string[];
}

// ─── Agent Tool Definition ───────────────────────────────────────────────────

export interface AgentToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, AgentToolParameter>;
  required?: string[];
}

export interface AgentToolParameter {
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  description: string;
  enum?: string[];
  items?: AgentToolParameter;
  properties?: Record<string, AgentToolParameter>;
}

// ─── Skill Hooks ─────────────────────────────────────────────────────────────

export interface SwipeRecordedPayload {
  userId: string;
  imageId: string;
  category: SwipeCategory;
  direction: 'left' | 'right';
  swipeDurationMs: number;
  interactionData?: Record<string, unknown>;
  styleTags: string[];
}

export interface TasteProfileUpdatedPayload {
  userId: string;
  profile: TasteProfile;
  previousConfidence: number;
  newConfidence: number;
}

export interface CategoryUnlockedPayload {
  userId: string;
  category: SwipeCategory;
  totalSwipes: number;
}

export interface VoiceTranscribedPayload {
  userId: string;
  sessionId: string;
  transcription: string;
  audioDurationMs: number;
}

export interface RenderGeneratedPayload {
  projectId: string;
  renderId: string;
  category: SwipeCategory;
  imageUrl: string;
  prompt: string;
}

export interface ReferenceAnalyzedPayload {
  userId: string;
  projectId: string;
  referenceImageId: string;
  analysis: Record<string, unknown>;
}

export interface FloorPlanUpdatedPayload {
  projectId: string;
  floorPlanUrl: string;
}

export interface ModelGeneratedPayload {
  projectId: string;
  taskId: string;
  modelUrl: string;
}

export interface ConversationSignalPayload {
  userId: string;
  sessionId: string;
  signals: Array<{
    dimension: string;
    value: number;
    signalType: string;
  }>;
}

export interface SkillHooks {
  onSwipeRecorded(payload: SwipeRecordedPayload): Promise<void>;
  onTasteProfileUpdated(payload: TasteProfileUpdatedPayload): Promise<void>;
  onCategoryUnlocked(payload: CategoryUnlockedPayload): Promise<void>;
  onVoiceTranscribed(payload: VoiceTranscribedPayload): Promise<void>;
  onRenderGenerated(payload: RenderGeneratedPayload): Promise<void>;
  onReferenceAnalyzed(payload: ReferenceAnalyzedPayload): Promise<void>;
  onFloorPlanUpdated(payload: FloorPlanUpdatedPayload): Promise<void>;
  onModelGenerated(payload: ModelGeneratedPayload): Promise<void>;
  onConversationSignal(payload: ConversationSignalPayload): Promise<void>;
}

// ─── Skill Manifest ──────────────────────────────────────────────────────────

export interface SkillManifest {
  slug: string;
  name: string;
  version: string;
  description: string;
  disciplines: Discipline[];
  requiredSecrets: string[];
  agentTools: AgentToolDefinition[];
  hooks?: Partial<SkillHooks>;
  defaultEnabled?: boolean;
}

// ─── Skill Context ───────────────────────────────────────────────────────────

export interface SkillContext {
  userId: string;
  projectId: string;
  sessionId: string;
  tasteProfile: TasteProfile | null;
  activeCategory: SwipeCategory | null;
  projectType: Discipline;
  supabaseUrl: string;
  supabaseAnonKey: string;
  accessToken: string;
}

// ─── Skill Tool Result ───────────────────────────────────────────────────────

export interface SkillToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
  messages?: SkillMessage[];
}

export interface SkillMessage {
  role: 'assistant' | 'system';
  content: string;
  messageType?: 'text' | 'swipe_summary' | 'system';
}

// ─── Skill Event ─────────────────────────────────────────────────────────────

export type SkillEventType =
  | 'SWIPE_RECORDED'
  | 'TASTE_PROFILE_UPDATED'
  | 'RENDER_GENERATED'
  | 'REFERENCE_ANALYZED'
  | 'FLOOR_PLAN_UPDATED'
  | 'MODEL_GENERATED'
  | 'CONVERSATION_SIGNAL'
  | 'CATEGORY_UNLOCKED'
  | 'VOICE_TRANSCRIBED';

export interface SkillEvent<T = unknown> {
  type: SkillEventType;
  payload: T;
  timestamp: number;
  source: string;
}

// ─── Skill Plugin Interface ──────────────────────────────────────────────────

export interface SkillPlugin {
  manifest: SkillManifest;
  onLoad(context: SkillContext): Promise<void>;
  executeTool(
    toolName: string,
    params: Record<string, unknown>,
    context: SkillContext
  ): Promise<SkillToolResult>;
  onUnload(): Promise<void>;
}

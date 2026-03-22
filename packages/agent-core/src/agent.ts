import type {
  SkillContext,
  SkillToolResult,
  TasteProfile,
  SwipeCategory,
  Discipline,
} from './skills/types.js';
import { SkillRegistry } from './skills/registry.js';

// ─── Agent Message ──────────────────────────────────────────────────────────

export interface AgentMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  messageType: 'text' | 'voice' | 'swipe_summary' | 'image' | 'system';
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

// ─── Execution Plan ─────────────────────────────────────────────────────────

export interface ExecutionStep {
  toolName: string;
  params: Record<string, unknown>;
  description: string;
}

export interface ExecutionPlan {
  steps: ExecutionStep[];
  summary: string;
}

// ─── Brief Analysis ─────────────────────────────────────────────────────────

export interface BriefAnalysis {
  style: string;
  colorPalette: string[];
  roomType: string;
  budgetRange: string;
  keyRequirements: string[];
  executionPlan: string[];
}

// ─── Progress Callback ──────────────────────────────────────────────────────

export type ProgressEventType =
  | 'message_added'
  | 'processing_started'
  | 'processing_completed'
  | 'tool_started'
  | 'tool_completed'
  | 'swipe_mode_entered'
  | 'swipe_mode_exited'
  | 'error';

export interface ProgressEvent {
  type: ProgressEventType;
  message?: AgentMessage;
  toolName?: string;
  toolResult?: SkillToolResult;
  error?: string;
}

export type OnProgressCallback = (event: ProgressEvent) => void;

// ─── Message Persistence ────────────────────────────────────────────────────

export interface MessagePersistence {
  saveMessage(message: AgentMessage): Promise<void>;
  loadMessages(sessionId: string): Promise<AgentMessage[]>;
}

// ─── Agent Options ──────────────────────────────────────────────────────────

export interface DesignerAgentOptions {
  registry: SkillRegistry;
  userId: string;
  projectId: string;
  sessionId: string;
  projectType: Discipline;
  supabaseUrl: string;
  supabaseAnonKey: string;
  accessToken: string;
  tasteProfile?: TasteProfile | null;
  activeCategory?: SwipeCategory | null;
  onboardingComplete?: boolean;
  onProgress?: OnProgressCallback;
  persistence?: MessagePersistence;
}

// ─── Swipe Mode Transition ──────────────────────────────────────────────────

const SWIPE_TRIGGER_KEYWORDS = [
  'show me designs',
  'start swiping',
  'show options',
  'let me swipe',
  'show me some',
  'what do you have',
  'ready to swipe',
  'show designs',
  'start the speed round',
  'start speed round',
  'speed round',
  'start the challenge',
  'start challenge',
  'daily challenge',
  'start the daily',
  'begin challenge',
  'begin the challenge',
  'start style safari',
  'start contrast day',
  'start category deep dive',
  "start designer's choice",
  'start designers choice',
];

const INTERVIEW_COMPLETE_THRESHOLD = 5;

// ─── DesignerAgent ──────────────────────────────────────────────────────────

export class DesignerAgent {
  private registry: SkillRegistry;
  private messages: AgentMessage[] = [];
  private userId: string;
  private projectId: string;
  private sessionId: string;
  private projectType: Discipline;
  private supabaseUrl: string;
  private supabaseAnonKey: string;
  private accessToken: string;
  private tasteProfile: TasteProfile | null;
  private activeCategory: SwipeCategory | null;
  private onProgress: OnProgressCallback | null;
  private persistence: MessagePersistence | null;
  private isProcessing = false;
  private interviewQuestionCount = 0;
  private onboardingComplete: boolean;

  constructor(options: DesignerAgentOptions) {
    this.registry = options.registry;
    this.userId = options.userId;
    this.projectId = options.projectId;
    this.sessionId = options.sessionId;
    this.projectType = options.projectType;
    this.supabaseUrl = options.supabaseUrl;
    this.supabaseAnonKey = options.supabaseAnonKey;
    this.accessToken = options.accessToken;
    this.tasteProfile = options.tasteProfile ?? null;
    this.activeCategory = options.activeCategory ?? null;
    this.onboardingComplete = options.onboardingComplete ?? false;
    this.onProgress = options.onProgress ?? null;
    this.persistence = options.persistence ?? null;
  }

  // ─── Start Session (proactive welcome for new users) ──────────────────────

  async startSession(): Promise<AgentMessage[]> {
    // Only greet new users who haven't been onboarded and have no messages yet
    if (this.onboardingComplete || this.messages.length > 0) {
      return [];
    }

    const messages: AgentMessage[] = [];

    const welcomeMsg = this.createMessage(
      'assistant',
      "Welcome to Clawd Studio! I'm your design agent — I'll learn your taste and generate designs you'll love.\n\nLet's start with a few quick questions so I can understand your style. Feel free to use voice — it's the fastest way to share your vision.",
      'text',
    );
    await this.addMessage(welcomeMsg);
    messages.push(welcomeMsg);

    // Trigger the first interview question
    if (this.registry.hasTool('conduct_interview')) {
      const context = this.buildContext();
      const result = await this.registry.executeTool(
        'conduct_interview',
        {
          userMessage: '__init__',
          messageHistory: [],
          tasteProfile: this.tasteProfile,
        },
        context,
      );

      if (result.success && result.messages) {
        for (const msg of result.messages) {
          const assistantMsg = this.createMessage(
            msg.role,
            msg.content,
            msg.messageType ?? 'text',
          );
          await this.addMessage(assistantMsg);
          messages.push(assistantMsg);
        }
      }
    }

    return messages;
  }

  setOnboardingComplete(value: boolean): void {
    this.onboardingComplete = value;
  }

  // ─── Context ────────────────────────────────────────────────────────────

  private buildContext(): SkillContext {
    return {
      userId: this.userId,
      projectId: this.projectId,
      sessionId: this.sessionId,
      tasteProfile: this.tasteProfile,
      activeCategory: this.activeCategory,
      projectType: this.projectType,
      supabaseUrl: this.supabaseUrl,
      supabaseAnonKey: this.supabaseAnonKey,
      accessToken: this.accessToken,
    };
  }

  // ─── Message Management ─────────────────────────────────────────────────

  async addMessage(message: AgentMessage): Promise<void> {
    this.messages.push(message);

    if (this.persistence) {
      await this.persistence.saveMessage(message);
    }

    this.emitProgress({ type: 'message_added', message });
  }

  async loadHistory(sessionId: string): Promise<AgentMessage[]> {
    if (this.persistence) {
      this.messages = await this.persistence.loadMessages(sessionId);
    }
    this.sessionId = sessionId;
    return [...this.messages];
  }

  getMessages(): AgentMessage[] {
    return [...this.messages];
  }

  // ─── Taste Profile & Category ───────────────────────────────────────────

  updateTasteProfile(profile: TasteProfile): void {
    this.tasteProfile = profile;
  }

  setActiveCategory(category: SwipeCategory | null): void {
    this.activeCategory = category;
  }

  getTasteProfile(): TasteProfile | null {
    return this.tasteProfile;
  }

  getActiveCategory(): SwipeCategory | null {
    return this.activeCategory;
  }

  // ─── Brief Analysis ─────────────────────────────────────────────────────

  async analyzeBrief(briefText: string): Promise<BriefAnalysis> {
    const context = this.buildContext();
    const result = await this.registry.executeTool(
      'analyze_brief',
      { text: briefText, tasteProfile: this.tasteProfile },
      context
    );

    if (!result.success) {
      throw new Error(result.error ?? 'Failed to analyze brief');
    }

    return result.data as BriefAnalysis;
  }

  // ─── Execution Planning ─────────────────────────────────────────────────

  planExecution(analysis: BriefAnalysis): ExecutionPlan {
    const steps: ExecutionStep[] = [];

    if (analysis.executionPlan.length > 0) {
      for (const planStep of analysis.executionPlan) {
        steps.push({
          toolName: 'generate_render',
          params: {
            prompt: planStep,
            category: 'rendering',
            style: analysis.style,
            projectType: this.projectType,
            tasteProfile: this.tasteProfile,
          },
          description: planStep,
        });
      }
    }

    return {
      steps,
      summary: `Execution plan with ${steps.length} steps for ${analysis.style} ${analysis.roomType} design`,
    };
  }

  // ─── Run Plan ───────────────────────────────────────────────────────────

  async runPlan(plan: ExecutionPlan): Promise<SkillToolResult[]> {
    const results: SkillToolResult[] = [];
    const context = this.buildContext();

    this.isProcessing = true;
    this.emitProgress({ type: 'processing_started' });

    try {
      for (const step of plan.steps) {
        this.emitProgress({ type: 'tool_started', toolName: step.toolName });

        const result = await this.registry.executeTool(
          step.toolName,
          step.params,
          context
        );

        results.push(result);
        this.emitProgress({
          type: 'tool_completed',
          toolName: step.toolName,
          toolResult: result,
        });

        if (result.messages) {
          for (const msg of result.messages) {
            await this.addAssistantMessage(msg.content, msg.messageType ?? 'text');
          }
        }
      }
    } finally {
      this.isProcessing = false;
      this.emitProgress({ type: 'processing_completed' });
    }

    return results;
  }

  // ─── Process User Message ───────────────────────────────────────────────

  async processMessage(
    content: string,
    messageType: 'text' | 'voice' | 'image' = 'text'
  ): Promise<AgentMessage[]> {
    const userMessage = this.createMessage('user', content, messageType);
    await this.addMessage(userMessage);

    this.isProcessing = true;
    this.emitProgress({ type: 'processing_started' });

    const responseMessages: AgentMessage[] = [];

    try {
      const context = this.buildContext();

      // Check if user wants to enter swipe mode
      if (this.shouldEnterSwipeMode(content)) {
        this.emitProgress({ type: 'swipe_mode_entered' });

        const responseText = this.isChallengeTriggered(content)
          ? "⚡ Let's go! The clock starts on your first swipe. Trust your gut — swipe right on designs you love, left to skip. Good luck!"
          : "Great! Let me pull up some designs for you. Swipe right on ones you love, left to skip. Swipe up to save your favorites!";

        const swipeMessage = this.createMessage(
          'assistant',
          responseText,
          'text'
        );
        await this.addMessage(swipeMessage);
        responseMessages.push(swipeMessage);
        return responseMessages;
      }

      // ─── PRIMARY PATH: Interview for non-onboarded users ────────────────
      // When the user hasn't completed onboarding, the interview is the main
      // experience — not a fallback. This ensures every new user gets guided.
      if (!this.onboardingComplete && this.registry.hasTool('conduct_interview')) {
        const interviewResult = await this.registry.executeTool(
          'conduct_interview',
          {
            userMessage: content,
            messageHistory: this.messages.map((m) => ({
              role: m.role,
              content: m.content,
            })),
            tasteProfile: this.tasteProfile,
          },
          context
        );

        if (interviewResult.success && interviewResult.messages) {
          for (const msg of interviewResult.messages) {
            const assistantMsg = this.createMessage(
              msg.role,
              msg.content,
              msg.messageType ?? 'text'
            );
            await this.addMessage(assistantMsg);
            responseMessages.push(assistantMsg);
          }
        }

        // If interview says onboarding is complete, transition to swipe mode
        if (interviewResult.data && (interviewResult.data as Record<string, unknown>)['shouldEnterSwipeMode']) {
          this.onboardingComplete = true;
          this.emitProgress({ type: 'swipe_mode_entered' });
        }

        return responseMessages;
      }

      // ─── POST-ONBOARDING PATH: Extract preferences + respond ────────────
      if (this.registry.hasTool('extract_preferences')) {
        const extractResult = await this.registry.executeTool(
          'extract_preferences',
          { message: content, messageType },
          context
        );

        if (extractResult.success && extractResult.messages) {
          for (const msg of extractResult.messages) {
            const assistantMsg = this.createMessage(
              msg.role,
              msg.content,
              msg.messageType ?? 'text'
            );
            await this.addMessage(assistantMsg);
            responseMessages.push(assistantMsg);
          }
        }
      }

      // Track interview progress
      if (messageType === 'voice' || messageType === 'text') {
        const userMessages = this.messages.filter((m) => m.role === 'user');
        this.interviewQuestionCount = userMessages.length;
      }

      // If no skill-generated responses, use conversation agent
      if (responseMessages.length === 0 && this.registry.hasTool('conduct_interview')) {
        const interviewResult = await this.registry.executeTool(
          'conduct_interview',
          {
            userMessage: content,
            messageHistory: this.messages.map((m) => ({
              role: m.role,
              content: m.content,
            })),
            tasteProfile: this.tasteProfile,
          },
          context
        );

        if (interviewResult.success && interviewResult.messages) {
          for (const msg of interviewResult.messages) {
            const assistantMsg = this.createMessage(
              msg.role,
              msg.content,
              msg.messageType ?? 'text'
            );
            await this.addMessage(assistantMsg);
            responseMessages.push(assistantMsg);
          }
        }
      }

      // Fallback if still no response
      if (responseMessages.length === 0) {
        const fallback = this.createMessage(
          'assistant',
          "I hear you! Let me think about the best way to help with that. Feel free to just talk to me — it's the fastest way to share your vision.",
          'text'
        );
        await this.addMessage(fallback);
        responseMessages.push(fallback);
      }
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'An unexpected error occurred';
      this.emitProgress({ type: 'error', error: errorMessage });

      const errorMsg = this.createMessage(
        'assistant',
        `I ran into an issue: ${errorMessage}. Let's try a different approach.`,
        'text'
      );
      await this.addMessage(errorMsg);
      responseMessages.push(errorMsg);
    } finally {
      this.isProcessing = false;
      this.emitProgress({ type: 'processing_completed' });
    }

    return responseMessages;
  }

  // ─── Swipe Mode Detection ──────────────────────────────────────────────

  private shouldEnterSwipeMode(message: string): boolean {
    const lower = message.toLowerCase().trim();
    return SWIPE_TRIGGER_KEYWORDS.some((keyword) => lower.includes(keyword));
  }

  private isChallengeTriggered(message: string): boolean {
    const lower = message.toLowerCase().trim();
    const challengeKeywords = [
      'speed round', 'challenge', 'style safari',
      'contrast day', 'category deep dive', "designer's choice",
      'designers choice', 'daily challenge',
    ];
    return challengeKeywords.some((keyword) => lower.includes(keyword));
  }

  onSwipeModeExited(): void {
    this.emitProgress({ type: 'swipe_mode_exited' });
  }

  // ─── State ──────────────────────────────────────────────────────────────

  getIsProcessing(): boolean {
    return this.isProcessing;
  }

  getSessionId(): string {
    return this.sessionId;
  }

  getRegistry(): SkillRegistry {
    return this.registry;
  }

  // ─── Helpers ────────────────────────────────────────────────────────────

  private createMessage(
    role: AgentMessage['role'],
    content: string,
    messageType: AgentMessage['messageType'] = 'text'
  ): AgentMessage {
    return {
      id: generateId(),
      sessionId: this.sessionId,
      role,
      content,
      messageType,
      metadata: null,
      createdAt: new Date().toISOString(),
    };
  }

  private async addAssistantMessage(
    content: string,
    messageType: AgentMessage['messageType'] = 'text'
  ): Promise<AgentMessage> {
    const message = this.createMessage('assistant', content, messageType);
    await this.addMessage(message);
    return message;
  }

  private emitProgress(event: ProgressEvent): void {
    if (this.onProgress) {
      this.onProgress(event);
    }
  }
}

// ─── Utilities ──────────────────────────────────────────────────────────────

let idCounter = 0;

export function generateId(): string {
  idCounter += 1;
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `${timestamp}-${random}-${idCounter}`;
}

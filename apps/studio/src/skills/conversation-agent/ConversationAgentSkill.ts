import type {
  SkillPlugin,
  SkillManifest,
  SkillContext,
  SkillToolResult,
  SkillMessage,
  TasteProfile,
  VoiceTranscribedPayload,
  ConversationSignalPayload,
} from '@clawd/agent-core';
import type {
  ConversationState,
  ExtractedPreference,
  CheckInContext,
} from './types';
import {
  MIN_INTERVIEW_QUESTIONS,
  MAX_INTERVIEW_QUESTIONS,
} from './types';
import {
  selectNextQuestion,
  getVoiceEncouragement,
} from './interview-questions';
import {
  extractPreferencesFromText,
  detectTopicsFromText,
  generateAcknowledgement,
} from './preference-extraction';

// ─── Event Emitter Interface ────────────────────────────────────────────────

export interface ConversationEventEmitter {
  emitConversationSignal(payload: ConversationSignalPayload): Promise<void>;
}

// ─── ConversationAgentSkill ─────────────────────────────────────────────────

export class ConversationAgentSkill implements SkillPlugin {
  private state: ConversationState = {
    questionsAsked: 0,
    topicsCovered: [],
    extractedPreferences: [],
    isOnboardingComplete: false,
  };
  private eventEmitter: ConversationEventEmitter | null = null;

  manifest: SkillManifest = {
    slug: 'conversation-agent',
    name: 'Conversation Agent',
    version: '1.0.0',
    description:
      'Conducts voice/text interviews to learn user preferences. Extracts preference signals from conversation with 2x weight. Generates contextual check-in questions based on taste profile and swipe patterns.',
    disciplines: ['interior', 'architecture', 'landscape', 'product'],
    requiredSecrets: [],
    agentTools: [
      {
        name: 'conduct_interview',
        description:
          'Process a user message during the onboarding interview and return the next question. Extracts preferences from the user response.',
        parameters: {
          userMessage: { type: 'string', description: 'The user message to process' },
          messageHistory: {
            type: 'array',
            description: 'Recent message history for context',
            items: {
              type: 'object',
              description: 'A message in the conversation history',
              properties: {
                role: { type: 'string', description: 'Message role' },
                content: { type: 'string', description: 'Message content' },
              },
            },
          },
          tasteProfile: {
            type: 'object',
            description: 'Current taste profile (may be null for new users)',
          },
        },
        required: ['userMessage'],
      },
      {
        name: 'generate_check_in',
        description:
          'Generate a contextual preference check-in question based on taste profile and recent swipe patterns.',
        parameters: {
          tasteProfile: {
            type: 'object',
            description: 'Current taste profile',
          },
          recentSwipeCategories: {
            type: 'array',
            description: 'Categories of recent swipes',
            items: { type: 'string', description: 'Category name' },
          },
          daysSinceLastCheckIn: {
            type: 'number',
            description: 'Days since last check-in',
          },
          swipeCount: {
            type: 'number',
            description: 'Total swipe count',
          },
          confidence: {
            type: 'number',
            description: 'Current taste profile confidence (0-1)',
          },
        },
        required: ['confidence'],
      },
      {
        name: 'extract_preferences',
        description:
          'Parse a user message and extract preference signals. Each signal receives 2x weight as a conversation source.',
        parameters: {
          message: { type: 'string', description: 'The user message to analyze' },
          messageType: {
            type: 'string',
            description: 'Type of message',
            enum: ['text', 'voice'],
          },
        },
        required: ['message'],
      },
    ],
    hooks: {
      onVoiceTranscribed: (payload: VoiceTranscribedPayload) =>
        this.handleVoiceTranscribed(payload),
    },
    defaultEnabled: true,
  };

  constructor(eventEmitter?: ConversationEventEmitter) {
    this.eventEmitter = eventEmitter ?? null;
  }

  setEventEmitter(emitter: ConversationEventEmitter): void {
    this.eventEmitter = emitter;
  }

  async onLoad(context: SkillContext): Promise<void> {
    // Reset conversation state for new session
    void context;
    this.state = {
      questionsAsked: 0,
      topicsCovered: [],
      extractedPreferences: [],
      isOnboardingComplete: false,
    };
  }

  async onUnload(): Promise<void> {
    this.state = {
      questionsAsked: 0,
      topicsCovered: [],
      extractedPreferences: [],
      isOnboardingComplete: false,
    };
  }

  async executeTool(
    toolName: string,
    params: Record<string, unknown>,
    context: SkillContext,
  ): Promise<SkillToolResult> {
    switch (toolName) {
      case 'conduct_interview':
        return this.toolConductInterview(params, context);
      case 'generate_check_in':
        return this.toolGenerateCheckIn(params, context);
      case 'extract_preferences':
        return this.toolExtractPreferences(params, context);
      default:
        return { success: false, error: `Unknown tool: ${toolName}` };
    }
  }

  // ─── Tool: conduct_interview ───────────────────────────────────────────

  private async toolConductInterview(
    params: Record<string, unknown>,
    context: SkillContext,
  ): Promise<SkillToolResult> {
    const userMessage = params['userMessage'] as string;
    const tasteProfile = (params['tasteProfile'] as TasteProfile | null) ?? context.tasteProfile;
    const messages: SkillMessage[] = [];

    // Extract preferences from the user's response
    const preferences = extractPreferencesFromText(userMessage);
    const detectedTopics = detectTopicsFromText(userMessage);

    // Track covered topics
    for (const topic of detectedTopics) {
      if (!this.state.topicsCovered.includes(topic)) {
        this.state.topicsCovered.push(topic);
      }
    }

    // Store extracted preferences
    this.state.extractedPreferences.push(...preferences);

    // Emit conversation signals with 2x weight
    if (preferences.length > 0) {
      await this.emitSignals(preferences, context);
    }

    // Generate acknowledgement
    const acknowledgement = generateAcknowledgement(preferences);

    // Check if onboarding is complete
    const questionIndex = this.state.questionsAsked;
    this.state.questionsAsked += 1;
    const hasEnoughData =
      this.state.topicsCovered.length >= 3 &&
      this.state.questionsAsked >= MIN_INTERVIEW_QUESTIONS;
    const reachedMax = this.state.questionsAsked >= MAX_INTERVIEW_QUESTIONS;

    if (hasEnoughData || reachedMax) {
      this.state.isOnboardingComplete = true;

      const confidence = tasteProfile?.confidence ?? 0;
      let transitionMessage: string;

      if (confidence > 0.3) {
        transitionMessage = `${acknowledgement}\n\nI'm getting a great sense of your style! I've prepared some designs for you to swipe through — it's the fastest way to fine-tune your preferences. Ready to see what I've got?`;
      } else {
        transitionMessage = `${acknowledgement}\n\nThanks for sharing all of that! I have a solid foundation now. Let me show you some designs — swipe right on the ones that resonate and left on the ones that don't. This is where it gets fun!`;
      }

      messages.push({
        role: 'assistant',
        content: transitionMessage,
        messageType: 'text',
      });

      return {
        success: true,
        data: {
          onboardingComplete: true,
          questionsAsked: this.state.questionsAsked,
          topicsCovered: this.state.topicsCovered,
          totalPreferences: this.state.extractedPreferences.length,
          shouldEnterSwipeMode: true,
        },
        messages,
      };
    }

    // Select next question
    const nextQuestion = selectNextQuestion(
      context.projectType,
      this.state.topicsCovered,
      this.state.questionsAsked,
    );

    if (nextQuestion) {
      const voiceEncouragement = getVoiceEncouragement(questionIndex);
      const questionText = `${acknowledgement}\n\n${nextQuestion.question}${voiceEncouragement}`;

      messages.push({
        role: 'assistant',
        content: questionText,
        messageType: 'text',
      });
    } else {
      // Fallback if no question available
      messages.push({
        role: 'assistant',
        content: `${acknowledgement}\n\nTell me more about what you're envisioning — any details help me understand your taste better.`,
        messageType: 'text',
      });
    }

    return {
      success: true,
      data: {
        onboardingComplete: false,
        questionsAsked: this.state.questionsAsked,
        topicsCovered: this.state.topicsCovered,
        preferencesExtracted: preferences.length,
      },
      messages,
    };
  }

  // ─── Tool: generate_check_in ───────────────────────────────────────────

  private async toolGenerateCheckIn(
    params: Record<string, unknown>,
    context: SkillContext,
  ): Promise<SkillToolResult> {
    void context;
    const checkInContext: CheckInContext = {
      tasteProfile: (params['tasteProfile'] as TasteProfile | null) ?? null,
      recentSwipeCategories: (params['recentSwipeCategories'] as string[]) ?? [],
      daysSinceLastCheckIn: (params['daysSinceLastCheckIn'] as number) ?? 3,
      swipeCount: (params['swipeCount'] as number) ?? 0,
      confidence: (params['confidence'] as number) ?? 0,
    };

    const question = generateCheckInQuestion(checkInContext);

    const messages: SkillMessage[] = [
      {
        role: 'assistant',
        content: question,
        messageType: 'text',
      },
    ];

    return {
      success: true,
      data: { checkInGenerated: true },
      messages,
    };
  }

  // ─── Tool: extract_preferences ─────────────────────────────────────────

  private async toolExtractPreferences(
    params: Record<string, unknown>,
    context: SkillContext,
  ): Promise<SkillToolResult> {
    const message = params['message'] as string;
    const messageType = (params['messageType'] as string) ?? 'text';

    const preferences = extractPreferencesFromText(message);

    if (preferences.length === 0) {
      return {
        success: true,
        data: { preferencesExtracted: 0, preferences: [] },
      };
    }

    // Emit conversation signals
    await this.emitSignals(preferences, context);

    // Track topics
    const detectedTopics = detectTopicsFromText(message);
    for (const topic of detectedTopics) {
      if (!this.state.topicsCovered.includes(topic)) {
        this.state.topicsCovered.push(topic);
      }
    }

    // Voice messages are richer — note in metadata
    const isVoice = messageType === 'voice';
    const acknowledgement = generateAcknowledgement(preferences);

    const messages: SkillMessage[] = [];
    if (isVoice && preferences.length > 0) {
      messages.push({
        role: 'assistant',
        content: acknowledgement,
        messageType: 'text',
      });
    }

    return {
      success: true,
      data: {
        preferencesExtracted: preferences.length,
        preferences: preferences.map((p) => ({
          dimension: p.dimension,
          value: p.value,
          signalType: p.signalType,
          keyword: p.keyword,
        })),
        isVoiceInput: isVoice,
      },
      messages: messages.length > 0 ? messages : undefined,
    };
  }

  // ─── Hook: onVoiceTranscribed ──────────────────────────────────────────

  private async handleVoiceTranscribed(payload: VoiceTranscribedPayload): Promise<void> {
    const preferences = extractPreferencesFromText(payload.transcription);

    if (preferences.length > 0) {
      const signals = preferences.map((p) => ({
        dimension: p.dimension,
        value: p.value,
        signalType: p.signalType,
      }));

      if (this.eventEmitter) {
        await this.eventEmitter.emitConversationSignal({
          userId: payload.userId,
          sessionId: payload.sessionId,
          signals,
        });
      }
    }
  }

  // ─── Signal Emission ───────────────────────────────────────────────────

  private async emitSignals(
    preferences: ExtractedPreference[],
    context: SkillContext,
  ): Promise<void> {
    if (!this.eventEmitter || preferences.length === 0) return;

    // Note: conversation source weight (2x) is applied in profile-computation.ts
    // via SOURCE_WEIGHTS — do NOT multiply here to avoid double-weighting
    const signals = preferences.map((p) => ({
      dimension: p.dimension,
      value: p.value,
      signalType: p.signalType,
    }));

    await this.eventEmitter.emitConversationSignal({
      userId: context.userId,
      sessionId: context.sessionId,
      signals,
    });
  }

  // ─── State Access ──────────────────────────────────────────────────────

  getState(): ConversationState {
    return { ...this.state };
  }

  isOnboardingComplete(): boolean {
    return this.state.isOnboardingComplete;
  }
}

// ─── Check-In Question Generation ──────────────────────────────────────────

function generateCheckInQuestion(ctx: CheckInContext): string {
  const { tasteProfile, recentSwipeCategories, swipeCount, confidence } = ctx;

  // Low confidence — ask broad preference questions
  if (confidence < 0.3) {
    return pickRandom(LOW_CONFIDENCE_QUESTIONS);
  }

  // High swipe count with specific category focus — ask about that category
  if (recentSwipeCategories.length > 0 && swipeCount > 20) {
    const topCategory = recentSwipeCategories[0];
    const categoryQuestion = CATEGORY_CHECK_IN_QUESTIONS[topCategory];
    if (categoryQuestion) {
      return categoryQuestion;
    }
  }

  // Medium confidence — refine specific dimensions
  if (tasteProfile && confidence >= 0.3 && confidence < 0.7) {
    return generateRefinementQuestion(tasteProfile);
  }

  // High confidence — explore edges
  if (confidence >= 0.7) {
    return pickRandom(HIGH_CONFIDENCE_QUESTIONS);
  }

  return pickRandom(GENERAL_CHECK_IN_QUESTIONS);
}

function generateRefinementQuestion(profile: TasteProfile): string {
  // Find dimensions with moderate values (not strongly positive or negative)
  const ambiguous: Array<{ dimension: string; type: string }> = [];

  for (const [dim, val] of Object.entries(profile.style_vector)) {
    if (Math.abs(val) < 0.3) {
      ambiguous.push({ dimension: dim, type: 'style' });
    }
  }

  for (const [dim, val] of Object.entries(profile.material_preferences)) {
    if (Math.abs(val) < 0.3) {
      ambiguous.push({ dimension: dim, type: 'material' });
    }
  }

  if (ambiguous.length > 0) {
    const pick = ambiguous[Math.floor(Math.random() * ambiguous.length)];
    const readable = pick.dimension.replace(/_/g, ' ');
    return `I'm still learning where you stand on ${readable}. Can you tell me more about how you feel about it in design? Do you lean toward it or away from it?`;
  }

  return pickRandom(GENERAL_CHECK_IN_QUESTIONS);
}

function pickRandom(arr: string[]): string {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ─── Check-In Question Banks ───────────────────────────────────────────────

const LOW_CONFIDENCE_QUESTIONS: string[] = [
  "I'd love to get to know your taste better. What's the most beautiful space you've been in recently — and what made it stand out?",
  "Quick one for you: if you had to pick three words to describe your dream space, what would they be?",
  "I'm still learning your style. Can you describe your favorite room in your home — what do you love about it?",
  "Here's a fun one — are you more drawn to spaces that feel energizing and vibrant, or calm and serene?",
];

const HIGH_CONFIDENCE_QUESTIONS: string[] = [
  "I know your core style well now, but let me push the boundaries a little. Have you ever been surprised by a design you loved that felt 'outside your type'?",
  "Your taste is really coming together! Is there a design rule you secretly love to break?",
  "I'm curious — is there a part of your space that feels unresolved? A corner or room that doesn't quite match the rest?",
  "Now that I know your style, would you like me to generate some designs that push slightly outside your comfort zone? Sometimes the best finds are the unexpected ones.",
];

const GENERAL_CHECK_IN_QUESTIONS: string[] = [
  "Hey! Anything new inspiring you lately? A hotel you visited, a restaurant interior, or even something on social media?",
  "How are you feeling about the direction we've been going? Anything you want to adjust or explore differently?",
  "Quick pulse check — are the designs I've been showing you getting closer to what you want, or should we shift direction?",
  "Have your preferences shifted at all recently? Sometimes taste evolves — it's totally natural!",
];

const CATEGORY_CHECK_IN_QUESTIONS: Record<string, string> = {
  rendering:
    "You've been swiping a lot of renderings lately. Is there a particular style or mood you're zeroing in on? I can fine-tune the next batch.",
  floor_layout:
    "I see you've been exploring floor layouts. What's most important to you — flow between rooms, having distinct zones, or something else?",
  color_palette:
    "You've been swiping through color palettes. Are you feeling more settled on your palette, or still exploring?",
  material:
    "Materials have been catching your eye lately. Is there a specific texture or material combination you want to see more of?",
  axonometric:
    "The axonometric views seem to interest you. Is there a particular spatial quality or perspective you're drawn to?",
  furniture:
    "You've been exploring furniture arrangements. What matters most — comfort, aesthetics, or how pieces flow together?",
  movement_flow:
    "Circulation and flow seem important to you. Do you prefer a more structured path through spaces, or organic, intuitive movement?",
  '3d_model':
    "The 3D models have been getting your attention! Is it the overall form you're evaluating, or more about materials and details?",
};

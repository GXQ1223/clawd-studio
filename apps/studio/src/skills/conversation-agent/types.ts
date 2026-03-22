import type { Discipline, TasteProfile } from '@clawd/agent-core';

// ─── Interview Question ────────────────────────────────────────────────────

export type InterviewTopic =
  | 'style'
  | 'color'
  | 'material'
  | 'spatial'
  | 'budget'
  | 'lifestyle'
  | 'inspiration';

export interface InterviewQuestion {
  topic: InterviewTopic;
  question: string;
  followUp?: string;
  disciplines: Discipline[];
}

// ─── Extracted Preference ──────────────────────────────────────────────────

export interface ExtractedPreference {
  dimension: string;
  value: number;
  signalType: 'style' | 'color' | 'material' | 'spatial' | 'layout' | 'furniture';
  confidence: number;
  keyword: string;
}

// ─── Conversation State ────────────────────────────────────────────────────

export interface ConversationState {
  questionsAsked: number;
  topicsCovered: InterviewTopic[];
  extractedPreferences: ExtractedPreference[];
  isOnboardingComplete: boolean;
}

// ─── Check-In Context ──────────────────────────────────────────────────────

export interface CheckInContext {
  tasteProfile: TasteProfile | null;
  recentSwipeCategories: string[];
  daysSinceLastCheckIn: number;
  swipeCount: number;
  confidence: number;
}

// ─── Keyword → Preference Mapping ──────────────────────────────────────────

export interface KeywordMapping {
  keywords: string[];
  dimension: string;
  signalType: ExtractedPreference['signalType'];
  value: number;
}

// ─── Conversation Weight (2x for conversation source) ──────────────────────

export const CONVERSATION_SIGNAL_WEIGHT = 2.0;

// ─── Interview Thresholds ──────────────────────────────────────────────────

export const MIN_INTERVIEW_QUESTIONS = 3;
export const MAX_INTERVIEW_QUESTIONS = 7;
export const ONBOARDING_COMPLETE_THRESHOLD = 5;

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { AgentMessage, BriefAnalysis } from './types';

interface AgentState {
  messages: AgentMessage[];
  isProcessing: boolean;
  currentSession: string | null;
  enabledSkills: string[];
  briefAnalysis: BriefAnalysis | null;
}

interface AgentActions {
  addMessage: (message: AgentMessage) => void;
  setMessages: (messages: AgentMessage[]) => void;
  clearMessages: () => void;
  setIsProcessing: (processing: boolean) => void;
  setCurrentSession: (sessionId: string | null) => void;
  setEnabledSkills: (skills: string[]) => void;
  toggleSkill: (skillSlug: string) => void;
  setBriefAnalysis: (analysis: BriefAnalysis | null) => void;
}

export type AgentStore = AgentState & AgentActions;

export const useAgentStore = create<AgentStore>()(
  immer((set) => ({
    messages: [],
    isProcessing: false,
    currentSession: null,
    enabledSkills: [],
    briefAnalysis: null,

    addMessage: (message) =>
      set((state) => {
        state.messages.push(message);
      }),

    setMessages: (messages) =>
      set((state) => {
        state.messages = messages;
      }),

    clearMessages: () =>
      set((state) => {
        state.messages = [];
      }),

    setIsProcessing: (processing) =>
      set((state) => {
        state.isProcessing = processing;
      }),

    setCurrentSession: (sessionId) =>
      set((state) => {
        state.currentSession = sessionId;
      }),

    setEnabledSkills: (skills) =>
      set((state) => {
        state.enabledSkills = skills;
      }),

    toggleSkill: (skillSlug) =>
      set((state) => {
        const index = state.enabledSkills.indexOf(skillSlug);
        if (index >= 0) {
          state.enabledSkills.splice(index, 1);
        } else {
          state.enabledSkills.push(skillSlug);
        }
      }),

    setBriefAnalysis: (analysis) =>
      set((state) => {
        state.briefAnalysis = analysis;
      }),
  })),
);

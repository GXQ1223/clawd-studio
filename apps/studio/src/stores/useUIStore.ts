import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { SidebarTab, ToolMode } from './types';

interface UIState {
  sidebarOpen: boolean;
  activeSidebarTab: SidebarTab;
  swipeMode: boolean;
  voiceRecording: boolean;
  selectedObjectId: string | null;
  toolMode: ToolMode;
}

interface UIActions {
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setActiveSidebarTab: (tab: SidebarTab) => void;
  setSwipeMode: (active: boolean) => void;
  toggleSwipeMode: () => void;
  setVoiceRecording: (recording: boolean) => void;
  setSelectedObjectId: (id: string | null) => void;
  setToolMode: (mode: ToolMode) => void;
}

export type UIStore = UIState & UIActions;

export const useUIStore = create<UIStore>()(
  immer((set) => ({
    sidebarOpen: false,
    activeSidebarTab: 'skills',
    swipeMode: false,
    voiceRecording: false,
    selectedObjectId: null,
    toolMode: 'select',

    setSidebarOpen: (open) =>
      set((state) => {
        state.sidebarOpen = open;
      }),

    toggleSidebar: () =>
      set((state) => {
        state.sidebarOpen = !state.sidebarOpen;
      }),

    setActiveSidebarTab: (tab) =>
      set((state) => {
        state.activeSidebarTab = tab;
      }),

    setSwipeMode: (active) =>
      set((state) => {
        state.swipeMode = active;
      }),

    toggleSwipeMode: () =>
      set((state) => {
        state.swipeMode = !state.swipeMode;
      }),

    setVoiceRecording: (recording) =>
      set((state) => {
        state.voiceRecording = recording;
      }),

    setSelectedObjectId: (id) =>
      set((state) => {
        state.selectedObjectId = id;
      }),

    setToolMode: (mode) =>
      set((state) => {
        state.toolMode = mode;
      }),
  })),
);

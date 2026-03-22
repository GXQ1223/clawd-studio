import { describe, it, expect, beforeEach } from 'vitest';
import { useAgentStore } from '@/stores/useAgentStore';
import { usePreferenceStore, computeUnlockedCategories } from '@/stores/usePreferenceStore';
import { useUIStore } from '@/stores/useUIStore';
import { useSceneStore } from '@/stores/useSceneStore';
import type { AgentMessage, SwipeQueueItem, TasteProfile, Wall, FurnitureItem } from '@/stores/types';

// Helper to reset stores between tests
function resetStores() {
  useAgentStore.setState(useAgentStore.getInitialState());
  usePreferenceStore.setState(usePreferenceStore.getInitialState());
  useUIStore.setState(useUIStore.getInitialState());
  useSceneStore.setState(useSceneStore.getInitialState());
}

const mockMessage: AgentMessage = {
  id: 'msg-1',
  sessionId: 'session-1',
  role: 'user',
  content: 'Hello',
  messageType: 'text',
  metadata: null,
  createdAt: '2026-03-22T00:00:00Z',
};

const mockSwipeItem: SwipeQueueItem = {
  id: 'swipe-1',
  userId: 'user-1',
  projectId: 'project-1',
  imageUrl: 'https://example.com/img.png',
  modelUrl: null,
  category: 'rendering',
  prompt: 'modern living room',
  styleTags: ['modern', 'minimal'],
  generationParams: null,
  isPerfectMatch: false,
  status: 'pending',
  createdAt: '2026-03-22T00:00:00Z',
};

// --- useAgentStore ---
describe('useAgentStore', () => {
  beforeEach(resetStores);

  it('starts with empty state', () => {
    const state = useAgentStore.getState();
    expect(state.messages).toEqual([]);
    expect(state.isProcessing).toBe(false);
    expect(state.currentSession).toBeNull();
    expect(state.enabledSkills).toEqual([]);
    expect(state.briefAnalysis).toBeNull();
  });

  it('adds a message', () => {
    useAgentStore.getState().addMessage(mockMessage);
    expect(useAgentStore.getState().messages).toHaveLength(1);
    expect(useAgentStore.getState().messages[0]!.content).toBe('Hello');
  });

  it('sets and clears messages', () => {
    useAgentStore.getState().setMessages([mockMessage]);
    expect(useAgentStore.getState().messages).toHaveLength(1);
    useAgentStore.getState().clearMessages();
    expect(useAgentStore.getState().messages).toEqual([]);
  });

  it('sets processing state', () => {
    useAgentStore.getState().setIsProcessing(true);
    expect(useAgentStore.getState().isProcessing).toBe(true);
  });

  it('sets current session', () => {
    useAgentStore.getState().setCurrentSession('session-abc');
    expect(useAgentStore.getState().currentSession).toBe('session-abc');
  });

  it('toggles skills', () => {
    const store = useAgentStore.getState();
    store.setEnabledSkills(['render-gen']);
    expect(useAgentStore.getState().enabledSkills).toEqual(['render-gen']);

    useAgentStore.getState().toggleSkill('preference-engine');
    expect(useAgentStore.getState().enabledSkills).toContain('preference-engine');

    useAgentStore.getState().toggleSkill('preference-engine');
    expect(useAgentStore.getState().enabledSkills).not.toContain('preference-engine');
  });

  it('sets brief analysis', () => {
    const analysis = {
      style: 'modern',
      colorPalette: ['#fff'],
      roomType: 'living',
      budgetRange: 'mid',
      keyRequirements: ['open plan'],
      executionPlan: ['step 1'],
    };
    useAgentStore.getState().setBriefAnalysis(analysis);
    expect(useAgentStore.getState().briefAnalysis).toEqual(analysis);
  });
});

// --- usePreferenceStore ---
describe('usePreferenceStore', () => {
  beforeEach(resetStores);

  it('starts with default state', () => {
    const state = usePreferenceStore.getState();
    expect(state.swipeCount).toBe(0);
    expect(state.confidence).toBe(0);
    expect(state.currentStreak).toBe(0);
    expect(state.badges).toEqual([]);
    expect(state.unlockedCategories).toEqual(['rendering', 'color_palette']);
    expect(state.swipeQueue).toEqual([]);
    expect(state.activeCategory).toBeNull();
    expect(state.isLoadingProfile).toBe(false);
  });

  it('records a swipe and increments count', () => {
    usePreferenceStore.getState().setSwipeQueue([mockSwipeItem]);
    usePreferenceStore.getState().recordSwipe(mockSwipeItem, 'right');
    const state = usePreferenceStore.getState();
    expect(state.swipeCount).toBe(1);
    expect(state.swipeQueue[0]!.status).toBe('swiped');
  });

  it('unlocks categories at threshold', () => {
    // Simulate 20 swipes
    for (let i = 0; i < 20; i++) {
      const item = { ...mockSwipeItem, id: `swipe-${i}` };
      usePreferenceStore.getState().addToSwipeQueue([item]);
      usePreferenceStore.getState().recordSwipe(item, 'right');
    }
    const state = usePreferenceStore.getState();
    expect(state.unlockedCategories).toContain('floor_layout');
    expect(state.unlockedCategories).toContain('material');
  });

  it('computes unlocked categories correctly', () => {
    expect(computeUnlockedCategories(0)).toEqual(['rendering', 'color_palette']);
    expect(computeUnlockedCategories(20)).toEqual([
      'rendering', 'color_palette', 'floor_layout', 'material',
    ]);
    expect(computeUnlockedCategories(50)).toEqual([
      'rendering', 'color_palette', 'floor_layout', 'material', 'axonometric', 'furniture',
    ]);
    expect(computeUnlockedCategories(100)).toEqual([
      'rendering', 'color_palette', 'floor_layout', 'material',
      'axonometric', 'furniture', 'movement_flow', '3d_model',
    ]);
  });

  it('updates and loads profile', () => {
    const profile: TasteProfile = {
      version: 3,
      confidence: 0.8,
      style_vector: { minimalist: 0.9 },
      color_preferences: {},
      material_preferences: {},
      spatial_preferences: {},
      layout_preferences: {},
      furniture_preferences: {},
      liked_clip_centroid: [],
      disliked_clip_centroid: [],
      category_confidence: { rendering: 0.85 },
      conversation_keywords: ['warm'],
      reference_image_ids: [],
    };

    usePreferenceStore.getState().updateProfile(profile);
    expect(usePreferenceStore.getState().confidence).toBe(0.8);

    usePreferenceStore.getState().loadProfile(profile, 42, 5, ['curator'], ['rendering', 'color_palette', 'material']);
    const state = usePreferenceStore.getState();
    expect(state.swipeCount).toBe(42);
    expect(state.currentStreak).toBe(5);
    expect(state.badges).toEqual(['curator']);
    expect(state.unlockedCategories).toContain('material');
  });

  it('increments streak', () => {
    usePreferenceStore.getState().incrementStreak();
    expect(usePreferenceStore.getState().currentStreak).toBe(1);
  });

  it('manages swipe queue', () => {
    usePreferenceStore.getState().setSwipeQueue([mockSwipeItem]);
    expect(usePreferenceStore.getState().swipeQueue).toHaveLength(1);

    usePreferenceStore.getState().removeFromSwipeQueue('swipe-1');
    expect(usePreferenceStore.getState().swipeQueue).toHaveLength(0);
  });

  it('adds badges without duplicates', () => {
    usePreferenceStore.getState().addBadge('curator');
    usePreferenceStore.getState().addBadge('curator');
    expect(usePreferenceStore.getState().badges).toEqual(['curator']);
  });

  it('unlocks category manually', () => {
    usePreferenceStore.getState().unlockCategory('axonometric');
    expect(usePreferenceStore.getState().unlockedCategories).toContain('axonometric');
    // No duplicates
    usePreferenceStore.getState().unlockCategory('axonometric');
    expect(usePreferenceStore.getState().unlockedCategories.filter((c) => c === 'axonometric')).toHaveLength(1);
  });
});

// --- useUIStore ---
describe('useUIStore', () => {
  beforeEach(resetStores);

  it('starts with default state', () => {
    const state = useUIStore.getState();
    expect(state.sidebarOpen).toBe(false);
    expect(state.activeSidebarTab).toBe('skills');
    expect(state.swipeMode).toBe(false);
    expect(state.voiceRecording).toBe(false);
    expect(state.selectedObjectId).toBeNull();
    expect(state.toolMode).toBe('select');
  });

  it('toggles sidebar', () => {
    useUIStore.getState().toggleSidebar();
    expect(useUIStore.getState().sidebarOpen).toBe(true);
    useUIStore.getState().toggleSidebar();
    expect(useUIStore.getState().sidebarOpen).toBe(false);
  });

  it('sets sidebar tab', () => {
    useUIStore.getState().setActiveSidebarTab('profile');
    expect(useUIStore.getState().activeSidebarTab).toBe('profile');
  });

  it('toggles swipe mode', () => {
    useUIStore.getState().toggleSwipeMode();
    expect(useUIStore.getState().swipeMode).toBe(true);
    useUIStore.getState().setSwipeMode(false);
    expect(useUIStore.getState().swipeMode).toBe(false);
  });

  it('sets voice recording', () => {
    useUIStore.getState().setVoiceRecording(true);
    expect(useUIStore.getState().voiceRecording).toBe(true);
  });

  it('sets tool mode', () => {
    useUIStore.getState().setToolMode('wall');
    expect(useUIStore.getState().toolMode).toBe('wall');
  });

  it('sets selected object', () => {
    useUIStore.getState().setSelectedObjectId('obj-1');
    expect(useUIStore.getState().selectedObjectId).toBe('obj-1');
  });
});

// --- useSceneStore ---
describe('useSceneStore', () => {
  beforeEach(resetStores);

  const mockWall: Wall = {
    id: 'wall-1',
    start: [0, 0, 0],
    end: [5, 0, 0],
    height: 2.7,
    thickness: 0.15,
  };

  const mockFurniture: FurnitureItem = {
    id: 'furn-1',
    catalogId: 'sofa-001',
    name: 'Modern Sofa',
    position: [2, 0, 3],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  };

  it('starts with default state', () => {
    const state = useSceneStore.getState();
    expect(state.walls).toEqual([]);
    expect(state.openings).toEqual([]);
    expect(state.floors).toEqual([]);
    expect(state.ceilings).toEqual([]);
    expect(state.furniture).toEqual([]);
    expect(state.terrain).toBeNull();
    expect(state.projectType).toBe('interior');
    expect(state.ceilingHeight).toBe(2.7);
    expect(state.unit).toBe('metric');
    expect(state.renderMode).toBe('solid');
  });

  it('adds and removes walls', () => {
    useSceneStore.getState().addWall(mockWall);
    expect(useSceneStore.getState().walls).toHaveLength(1);

    useSceneStore.getState().removeWall('wall-1');
    expect(useSceneStore.getState().walls).toHaveLength(0);
  });

  it('updates a wall', () => {
    useSceneStore.getState().addWall(mockWall);
    useSceneStore.getState().updateWall('wall-1', { height: 3.0 });
    expect(useSceneStore.getState().walls[0]!.height).toBe(3.0);
  });

  it('removes openings when wall is removed', () => {
    useSceneStore.getState().addWall(mockWall);
    useSceneStore.getState().addOpening({
      id: 'open-1',
      wallId: 'wall-1',
      type: 'door',
      position: 0.5,
      width: 0.9,
      height: 2.1,
      sillHeight: 0,
    });
    expect(useSceneStore.getState().openings).toHaveLength(1);

    useSceneStore.getState().removeWall('wall-1');
    expect(useSceneStore.getState().openings).toHaveLength(0);
  });

  it('adds and updates furniture', () => {
    useSceneStore.getState().addFurniture(mockFurniture);
    expect(useSceneStore.getState().furniture).toHaveLength(1);

    useSceneStore.getState().updateFurniture('furn-1', { position: [3, 0, 4] });
    expect(useSceneStore.getState().furniture[0]!.position).toEqual([3, 0, 4]);

    useSceneStore.getState().removeFurniture('furn-1');
    expect(useSceneStore.getState().furniture).toHaveLength(0);
  });

  it('sets project properties', () => {
    useSceneStore.getState().setProjectType('landscape');
    expect(useSceneStore.getState().projectType).toBe('landscape');

    useSceneStore.getState().setCeilingHeight(3.5);
    expect(useSceneStore.getState().ceilingHeight).toBe(3.5);

    useSceneStore.getState().setUnit('imperial');
    expect(useSceneStore.getState().unit).toBe('imperial');

    useSceneStore.getState().setRenderMode('wireframe');
    expect(useSceneStore.getState().renderMode).toBe('wireframe');
  });

  it('sets terrain', () => {
    useSceneStore.getState().setTerrain({ type: 'flat', elevation: 0, data: null });
    expect(useSceneStore.getState().terrain).toEqual({ type: 'flat', elevation: 0, data: null });
  });

  it('clears scene', () => {
    useSceneStore.getState().addWall(mockWall);
    useSceneStore.getState().addFurniture(mockFurniture);
    useSceneStore.getState().setCeilingHeight(5);
    useSceneStore.getState().clearScene();
    const state = useSceneStore.getState();
    expect(state.walls).toEqual([]);
    expect(state.furniture).toEqual([]);
    expect(state.ceilingHeight).toBe(2.7);
  });

  it('loads partial scene', () => {
    useSceneStore.getState().loadScene({
      walls: [mockWall],
      projectType: 'architecture',
      ceilingHeight: 4.0,
    });
    const state = useSceneStore.getState();
    expect(state.walls).toHaveLength(1);
    expect(state.projectType).toBe('architecture');
    expect(state.ceilingHeight).toBe(4.0);
    expect(state.furniture).toEqual([]); // unchanged
  });
});

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type {
  Ceiling,
  Floor,
  FurnitureItem,
  Opening,
  ProjectType,
  RenderMode,
  Terrain,
  Unit,
  Wall,
} from './types';

interface SceneState {
  walls: Wall[];
  openings: Opening[];
  floors: Floor[];
  ceilings: Ceiling[];
  furniture: FurnitureItem[];
  terrain: Terrain | null;
  projectType: ProjectType;
  ceilingHeight: number;
  unit: Unit;
  renderMode: RenderMode;
}

interface SceneActions {
  addWall: (wall: Wall) => void;
  updateWall: (id: string, updates: Partial<Wall>) => void;
  removeWall: (id: string) => void;
  addOpening: (opening: Opening) => void;
  updateOpening: (id: string, updates: Partial<Opening>) => void;
  removeOpening: (id: string) => void;
  addFloor: (floor: Floor) => void;
  removeFloor: (id: string) => void;
  addCeiling: (ceiling: Ceiling) => void;
  removeCeiling: (id: string) => void;
  addFurniture: (item: FurnitureItem) => void;
  updateFurniture: (id: string, updates: Partial<FurnitureItem>) => void;
  removeFurniture: (id: string) => void;
  setTerrain: (terrain: Terrain | null) => void;
  setProjectType: (type: ProjectType) => void;
  setCeilingHeight: (height: number) => void;
  setUnit: (unit: Unit) => void;
  setRenderMode: (mode: RenderMode) => void;
  clearScene: () => void;
  loadScene: (scene: Partial<SceneState>) => void;
}

export type SceneStore = SceneState & SceneActions;

const INITIAL_STATE: SceneState = {
  walls: [],
  openings: [],
  floors: [],
  ceilings: [],
  furniture: [],
  terrain: null,
  projectType: 'interior',
  ceilingHeight: 2.7,
  unit: 'metric',
  renderMode: 'solid',
};

export const useSceneStore = create<SceneStore>()(
  immer((set) => ({
    ...INITIAL_STATE,

    addWall: (wall) =>
      set((state) => {
        state.walls.push(wall);
      }),

    updateWall: (id, updates) =>
      set((state) => {
        const wall = state.walls.find((w) => w.id === id);
        if (wall) {
          Object.assign(wall, updates);
        }
      }),

    removeWall: (id) =>
      set((state) => {
        state.walls = state.walls.filter((w) => w.id !== id);
        state.openings = state.openings.filter((o) => o.wallId !== id);
      }),

    addOpening: (opening) =>
      set((state) => {
        state.openings.push(opening);
      }),

    updateOpening: (id, updates) =>
      set((state) => {
        const opening = state.openings.find((o) => o.id === id);
        if (opening) {
          Object.assign(opening, updates);
        }
      }),

    removeOpening: (id) =>
      set((state) => {
        state.openings = state.openings.filter((o) => o.id !== id);
      }),

    addFloor: (floor) =>
      set((state) => {
        state.floors.push(floor);
      }),

    removeFloor: (id) =>
      set((state) => {
        state.floors = state.floors.filter((f) => f.id !== id);
      }),

    addCeiling: (ceiling) =>
      set((state) => {
        state.ceilings.push(ceiling);
      }),

    removeCeiling: (id) =>
      set((state) => {
        state.ceilings = state.ceilings.filter((c) => c.id !== id);
      }),

    addFurniture: (item) =>
      set((state) => {
        state.furniture.push(item);
      }),

    updateFurniture: (id, updates) =>
      set((state) => {
        const item = state.furniture.find((f) => f.id === id);
        if (item) {
          Object.assign(item, updates);
        }
      }),

    removeFurniture: (id) =>
      set((state) => {
        state.furniture = state.furniture.filter((f) => f.id !== id);
      }),

    setTerrain: (terrain) =>
      set((state) => {
        state.terrain = terrain;
      }),

    setProjectType: (type) =>
      set((state) => {
        state.projectType = type;
      }),

    setCeilingHeight: (height) =>
      set((state) => {
        state.ceilingHeight = height;
      }),

    setUnit: (unit) =>
      set((state) => {
        state.unit = unit;
      }),

    setRenderMode: (mode) =>
      set((state) => {
        state.renderMode = mode;
      }),

    clearScene: () =>
      set((state) => {
        Object.assign(state, INITIAL_STATE);
      }),

    loadScene: (scene) =>
      set((state) => {
        if (scene.walls) state.walls = scene.walls;
        if (scene.openings) state.openings = scene.openings;
        if (scene.floors) state.floors = scene.floors;
        if (scene.ceilings) state.ceilings = scene.ceilings;
        if (scene.furniture) state.furniture = scene.furniture;
        if (scene.terrain !== undefined) state.terrain = scene.terrain;
        if (scene.projectType) state.projectType = scene.projectType;
        if (scene.ceilingHeight !== undefined) state.ceilingHeight = scene.ceilingHeight;
        if (scene.unit) state.unit = scene.unit;
        if (scene.renderMode) state.renderMode = scene.renderMode;
      }),
  })),
);

import { useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useSceneStore } from '@/stores/useSceneStore';
import type {
  Wall,
  Opening,
  Floor,
  Ceiling,
  FurnitureItem,
  Terrain,
  ProjectType,
  Unit,
  RenderMode,
} from '@/stores/types';

// ─── Persisted Scene Data Shape ─────────────────────────────────────────────

interface PersistedSceneData {
  version: number;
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

const CURRENT_VERSION = 1;
const SAVE_DEBOUNCE_MS = 1500;

// ─── Hook ───────────────────────────────────────────────────────────────────

export function useScenePersistence(projectId: string | null) {
  const loadScene = useSceneStore((s) => s.loadScene);
  const walls = useSceneStore((s) => s.walls);
  const openings = useSceneStore((s) => s.openings);
  const floors = useSceneStore((s) => s.floors);
  const ceilings = useSceneStore((s) => s.ceilings);
  const furniture = useSceneStore((s) => s.furniture);
  const terrain = useSceneStore((s) => s.terrain);
  const projectType = useSceneStore((s) => s.projectType);
  const ceilingHeight = useSceneStore((s) => s.ceilingHeight);
  const unit = useSceneStore((s) => s.unit);
  const renderMode = useSceneStore((s) => s.renderMode);

  const isLoadedRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSavingRef = useRef(false);

  // ─── Load scene from DB on mount ───────────────────────────────────────

  useEffect(() => {
    if (!projectId) return;
    isLoadedRef.current = false;

    async function loadFromDB() {
      const { data, error } = await supabase
        .from('projects')
        .select('floor_plan_data')
        .eq('id', projectId!)
        .single();

      if (error || !data?.floor_plan_data) {
        isLoadedRef.current = true;
        return;
      }

      const saved = data.floor_plan_data as unknown as PersistedSceneData;
      if (saved && typeof saved === 'object' && saved.version) {
        loadScene({
          walls: saved.walls ?? [],
          openings: saved.openings ?? [],
          floors: saved.floors ?? [],
          ceilings: saved.ceilings ?? [],
          furniture: saved.furniture ?? [],
          terrain: saved.terrain ?? null,
          projectType: saved.projectType ?? 'interior',
          ceilingHeight: saved.ceilingHeight ?? 2.7,
          unit: saved.unit ?? 'metric',
          renderMode: saved.renderMode ?? 'solid',
        });
      }

      isLoadedRef.current = true;
    }

    void loadFromDB();
  }, [projectId, loadScene]);

  // ─── Save scene to DB (debounced) ─────────────────────────────────────

  const saveToDb = useCallback(
    async (sceneData: PersistedSceneData) => {
      if (!projectId || isSavingRef.current) return;
      isSavingRef.current = true;

      try {
        await supabase
          .from('projects')
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .update({ floor_plan_data: sceneData as any })
          .eq('id', projectId);
      } finally {
        isSavingRef.current = false;
      }
    },
    [projectId],
  );

  // Watch for scene changes and auto-save
  useEffect(() => {
    if (!projectId || !isLoadedRef.current) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      const sceneData: PersistedSceneData = {
        version: CURRENT_VERSION,
        walls,
        openings,
        floors,
        ceilings,
        furniture,
        terrain,
        projectType,
        ceilingHeight,
        unit,
        renderMode,
      };
      void saveToDb(sceneData);
    }, SAVE_DEBOUNCE_MS);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, [
    projectId,
    walls,
    openings,
    floors,
    ceilings,
    furniture,
    terrain,
    projectType,
    ceilingHeight,
    unit,
    renderMode,
    saveToDb,
  ]);

  // ─── Manual save (for export/explicit save) ───────────────────────────

  const saveNow = useCallback(async () => {
    if (!projectId) return;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const sceneData: PersistedSceneData = {
      version: CURRENT_VERSION,
      walls,
      openings,
      floors,
      ceilings,
      furniture,
      terrain,
      projectType,
      ceilingHeight,
      unit,
      renderMode,
    };
    await saveToDb(sceneData);
  }, [
    projectId,
    walls,
    openings,
    floors,
    ceilings,
    furniture,
    terrain,
    projectType,
    ceilingHeight,
    unit,
    renderMode,
    saveToDb,
  ]);

  return { saveNow, isLoaded: isLoadedRef.current };
}

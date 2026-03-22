import { useEffect, useRef, useCallback, useState } from 'react';
import {
  SkillRegistry,
  SkillEventBus,
  type SkillPlugin,
  type SkillContext,
  type Discipline,
  type TasteProfile,
  type SwipeCategory,
} from '@clawd/agent-core';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useAgentStore } from '@/stores/useAgentStore';

interface SkillRegistryState {
  registry: SkillRegistry | null;
  eventBus: SkillEventBus | null;
  isLoading: boolean;
  error: string | null;
  enabledSlugs: string[];
}

interface UseSkillRegistryOptions {
  projectId: string;
  projectType: Discipline;
  sessionId: string;
  tasteProfile: TasteProfile | null;
  activeCategory: SwipeCategory | null;
}

export function useSkillRegistry(options: UseSkillRegistryOptions): SkillRegistryState & {
  toggleSkill: (slug: string, enabled: boolean) => Promise<void>;
  reloadSkills: () => Promise<void>;
} {
  const { projectId, projectType, sessionId, tasteProfile, activeCategory } = options;
  const { user, session } = useAuth();
  const setEnabledSkills = useAgentStore((s) => s.setEnabledSkills);

  const [state, setState] = useState<SkillRegistryState>({
    registry: null,
    eventBus: null,
    isLoading: true,
    error: null,
    enabledSlugs: [],
  });

  const registryRef = useRef<SkillRegistry | null>(null);
  const eventBusRef = useRef<SkillEventBus | null>(null);

  const buildContext = useCallback((): SkillContext => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string ?? 'http://localhost:54321';
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string ?? 'placeholder';

    return {
      userId: user?.id ?? '',
      projectId,
      sessionId,
      tasteProfile,
      activeCategory,
      projectType,
      supabaseUrl,
      supabaseAnonKey,
      accessToken: session?.access_token ?? '',
    };
  }, [user?.id, projectId, sessionId, tasteProfile, activeCategory, projectType, session?.access_token]);

  const loadSkills = useCallback(async () => {
    if (!user?.id || !projectId) return;

    setState((prev) => ({ ...prev, isLoading: true, error: null }));

    try {
      // Create event bus and registry if not already created
      if (!eventBusRef.current) {
        eventBusRef.current = new SkillEventBus();
      }
      if (!registryRef.current) {
        registryRef.current = new SkillRegistry(eventBusRef.current);
      }

      // Load enabled skills from project_skills table
      const { data: projectSkills, error: dbError } = await supabase
        .from('project_skills')
        .select('skill_slug, enabled, config')
        .eq('project_id', projectId);

      if (dbError) {
        throw new Error(`Failed to load skills: ${dbError.message}`);
      }

      const enabledSlugs = (projectSkills ?? [])
        .filter((ps) => ps.enabled)
        .map((ps) => ps.skill_slug);

      setEnabledSkills(enabledSlugs);

      setState({
        registry: registryRef.current,
        eventBus: eventBusRef.current,
        isLoading: false,
        error: null,
        enabledSlugs,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error loading skills';
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: message,
      }));
    }
  }, [user?.id, projectId, setEnabledSkills]);

  // Load on mount and when projectId changes
  useEffect(() => {
    loadSkills();

    return () => {
      // Cleanup: unregister all skills on unmount
      if (registryRef.current) {
        const skills = registryRef.current.listSkills();
        for (const skill of skills) {
          registryRef.current.unregister(skill.manifest.slug).catch(console.error);
        }
      }
      if (eventBusRef.current) {
        eventBusRef.current.removeAllListeners();
      }
    };
  }, [loadSkills]);

  const toggleSkill = useCallback(
    async (slug: string, enabled: boolean) => {
      if (!projectId) return;

      // Upsert project_skills row
      const { error: dbError } = await supabase
        .from('project_skills')
        .upsert(
          { project_id: projectId, skill_slug: slug, enabled },
          { onConflict: 'project_id,skill_slug' }
        );

      if (dbError) {
        console.error('Failed to toggle skill:', dbError);
        return;
      }

      // If disabling, unregister from registry
      if (!enabled && registryRef.current?.hasSkill(slug)) {
        await registryRef.current.unregister(slug);
      }

      // Reload skill state
      await loadSkills();
    },
    [projectId, loadSkills]
  );

  const registerSkill = useCallback(
    async (skill: SkillPlugin) => {
      if (!registryRef.current) return;
      const context = buildContext();
      await registryRef.current.register(skill, context);
    },
    [buildContext]
  );

  // Expose registerSkill through the registry ref for external use
  // The actual skill instances will be registered when skill implementations are available
  void registerSkill;

  return {
    ...state,
    toggleSkill,
    reloadSkills: loadSkills,
  };
}

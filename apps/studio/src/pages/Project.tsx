import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ChatWindow } from '@/components/chat/ChatWindow';
import { ChatInput } from '@/components/chat/ChatInput';
import { SkillManager } from '@/components/layout/SkillManager';
import { useAgentStore } from '@/stores/useAgentStore';
import { usePreferenceStore } from '@/stores/usePreferenceStore';
import { useUIStore } from '@/stores/useUIStore';
import { useAuth } from '@/hooks/useAuth';
import { useSkillRegistry } from '@/hooks/useSkillRegistry';
import { useDesignerAgent } from '@/hooks/useDesignerAgent';
import { supabase } from '@/lib/supabase';
import type { AgentMessage } from '@/stores/types';
import type { Database } from '@/lib/database.types';
import type { Discipline } from '@clawd/agent-core';

type AgentMessageRow = Database['public']['Tables']['agent_messages']['Row'];

export default function Project() {
  const { projectId } = useParams<{ projectId: string }>();
  const { user } = useAuth();
  const { setMessages, setCurrentSession, currentSession, isProcessing } =
    useAgentStore();
  const tasteProfile = usePreferenceStore((s) => s.tasteProfile);
  const activeCategory = usePreferenceStore((s) => s.activeCategory);
  const sidebarOpen = useUIStore((s) => s.sidebarOpen);
  const activeSidebarTab = useUIStore((s) => s.activeSidebarTab);

  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [projectType, setProjectType] = useState<Discipline>('interior');

  // Load or create session and messages
  useEffect(() => {
    if (!projectId || !user) return;

    let cancelled = false;

    async function loadSession() {
      // Load project type
      const { data: project } = await supabase
        .from('projects')
        .select('project_type')
        .eq('id', projectId!)
        .single();

      if (!cancelled && project?.project_type) {
        setProjectType(project.project_type as Discipline);
      }

      // Find existing active session or create one
      const { data: existing } = await supabase
        .from('agent_sessions')
        .select('id')
        .eq('project_id', projectId!)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (cancelled) return;

      let sessionId: string;

      if (existing) {
        sessionId = existing.id;
      } else {
        const { data: created, error } = await supabase
          .from('agent_sessions')
          .insert({
            project_id: projectId!,
            session_type: 'chat',
            status: 'active',
          })
          .select('id')
          .single();

        if (error || !created) {
          console.error('Failed to create session:', error);
          return;
        }
        sessionId = created.id;
      }

      setCurrentSession(sessionId);

      // Load messages for this session
      const { data: msgs } = await supabase
        .from('agent_messages')
        .select('*')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true });

      if (cancelled) return;

      if (msgs && msgs.length > 0) {
        const mapped: AgentMessage[] = (msgs as AgentMessageRow[]).map((m) => ({
          id: m.id,
          sessionId: m.session_id,
          role: m.role,
          content: m.content,
          messageType: m.message_type,
          metadata: m.metadata as Record<string, unknown> | null,
          createdAt: m.created_at,
        }));
        setMessages(mapped);
      } else {
        setMessages([]);
      }

      setSessionLoaded(true);
    }

    loadSession();

    return () => {
      cancelled = true;
    };
  }, [projectId, user, setCurrentSession, setMessages]);

  // Initialize skill registry
  const {
    registry,
    eventBus,
    enabledSlugs,
    isLoading: skillsLoading,
    toggleSkill,
  } = useSkillRegistry({
    projectId: projectId ?? '',
    projectType,
    sessionId: currentSession ?? '',
    tasteProfile,
    activeCategory,
  });

  // Initialize designer agent
  const { sendMessage } = useDesignerAgent({
    projectId: projectId ?? '',
    sessionId: currentSession ?? '',
    projectType,
    registry,
    tasteProfile,
    activeCategory,
  });

  const handleSend = useCallback(
    async (content: string, messageType: 'text' | 'voice' = 'text') => {
      if (!currentSession) return;
      await sendMessage(content, messageType);
    },
    [currentSession, sendMessage]
  );

  const handleToggleSkill = useCallback(
    async (slug: string, enabled: boolean) => {
      await toggleSkill(slug, enabled);
    },
    [toggleSkill]
  );

  if (!sessionLoaded) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex gap-1.5">
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary [animation-delay:150ms]" />
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary [animation-delay:300ms]" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      <div className="flex flex-1 flex-col">
        <ChatWindow
          projectId={projectId ?? ''}
          sessionId={currentSession ?? ''}
          eventBus={eventBus}
        />
        <ChatInput onSend={handleSend} disabled={isProcessing} />
      </div>

      {/* Skill Manager panel in sidebar area */}
      {sidebarOpen && activeSidebarTab === 'skills' && (
        <div className="w-72 shrink-0 border-l border-border bg-background">
          <SkillManager
            enabledSlugs={enabledSlugs}
            onToggle={handleToggleSkill}
            isLoading={skillsLoading}
          />
        </div>
      )}
    </div>
  );
}

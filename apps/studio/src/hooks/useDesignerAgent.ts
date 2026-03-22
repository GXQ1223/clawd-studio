import { useEffect, useRef, useCallback, useMemo } from 'react';
import {
  DesignerAgent,
  type SkillRegistry,
  type ProgressEvent,
  type MessagePersistence,
  type Discipline,
  type TasteProfile,
  type SwipeCategory,
} from '@clawd/agent-core';
import type { AgentMessage } from '@clawd/agent-core';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useAgentStore } from '@/stores/useAgentStore';
import { useUIStore } from '@/stores/useUIStore';
import type { Database, Json } from '@/lib/database.types';

type AgentMessageRow = Database['public']['Tables']['agent_messages']['Row'];

interface UseDesignerAgentOptions {
  projectId: string;
  sessionId: string;
  projectType: Discipline;
  registry: SkillRegistry | null;
  tasteProfile: TasteProfile | null;
  activeCategory: SwipeCategory | null;
  onboardingComplete?: boolean;
}

interface UseDesignerAgentReturn {
  sendMessage: (content: string, messageType?: 'text' | 'voice' | 'image') => Promise<void>;
  isProcessing: boolean;
  messages: AgentMessage[];
}

function mapAgentMessageToStore(msg: AgentMessage): import('@/stores/types').AgentMessage {
  return {
    id: msg.id,
    sessionId: msg.sessionId,
    role: msg.role,
    content: msg.content,
    messageType: msg.messageType,
    metadata: msg.metadata,
    createdAt: msg.createdAt,
  };
}

export function useDesignerAgent(options: UseDesignerAgentOptions): UseDesignerAgentReturn {
  const { projectId, sessionId, projectType, registry, tasteProfile, activeCategory, onboardingComplete } = options;
  const { user, session } = useAuth();
  const {
    messages,
    addMessage,
    setIsProcessing,
    isProcessing,
  } = useAgentStore();
  const setSwipeMode = useUIStore((s) => s.setSwipeMode);

  const agentRef = useRef<DesignerAgent | null>(null);

  // Create persistence adapter for Supabase
  const persistence = useMemo((): MessagePersistence => ({
    async saveMessage(msg: AgentMessage): Promise<void> {
      const { error } = await supabase.from('agent_messages').insert({
        id: msg.id,
        session_id: msg.sessionId,
        role: msg.role,
        content: msg.content,
        message_type: msg.messageType,
        metadata: (msg.metadata ?? {}) as Json,
      });
      if (error) {
        console.error('Failed to persist message:', error);
      }
    },
    async loadMessages(sid: string): Promise<AgentMessage[]> {
      const { data, error } = await supabase
        .from('agent_messages')
        .select('*')
        .eq('session_id', sid)
        .order('created_at', { ascending: true });

      if (error) {
        console.error('Failed to load messages:', error);
        return [];
      }

      return ((data ?? []) as AgentMessageRow[]).map((row) => ({
        id: row.id,
        sessionId: row.session_id,
        role: row.role as AgentMessage['role'],
        content: row.content,
        messageType: row.message_type as AgentMessage['messageType'],
        metadata: row.metadata as Record<string, unknown> | null,
        createdAt: row.created_at,
      }));
    },
  }), []);

  // Progress callback — updates store state in real time
  const onProgress = useCallback(
    (event: ProgressEvent) => {
      switch (event.type) {
        case 'processing_started':
          setIsProcessing(true);
          break;
        case 'processing_completed':
          setIsProcessing(false);
          break;
        case 'message_added':
          if (event.message) {
            addMessage(mapAgentMessageToStore(event.message));
          }
          break;
        case 'swipe_mode_entered':
          setSwipeMode(true);
          break;
        case 'swipe_mode_exited':
          setSwipeMode(false);
          break;
        case 'error':
          setIsProcessing(false);
          console.error('Agent error:', event.error);
          break;
      }
    },
    [addMessage, setIsProcessing, setSwipeMode]
  );

  // Initialize or recreate the agent when key dependencies change
  useEffect(() => {
    if (!user?.id || !sessionId || !registry) {
      agentRef.current = null;
      return;
    }

    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string ?? 'http://localhost:54321';
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string ?? 'placeholder';

    const newAgent = new DesignerAgent({
      registry,
      userId: user.id,
      projectId,
      sessionId,
      projectType,
      supabaseUrl,
      supabaseAnonKey,
      accessToken: session?.access_token ?? '',
      tasteProfile,
      activeCategory,
      onboardingComplete,
      onProgress,
      persistence,
    });

    agentRef.current = newAgent;

    // Auto-start interview for new users
    newAgent.startSession().catch((err) => {
      console.error('Failed to start session:', err);
    });
  }, [
    user?.id,
    session?.access_token,
    projectId,
    sessionId,
    projectType,
    registry,
    tasteProfile,
    activeCategory,
    onboardingComplete,
    onProgress,
    persistence,
  ]);

  // Keep the agent's taste profile and category in sync
  useEffect(() => {
    if (agentRef.current && tasteProfile) {
      agentRef.current.updateTasteProfile(tasteProfile);
    }
  }, [tasteProfile]);

  useEffect(() => {
    if (agentRef.current) {
      agentRef.current.setActiveCategory(activeCategory);
    }
  }, [activeCategory]);

  const sendMessage = useCallback(
    async (content: string, messageType: 'text' | 'voice' | 'image' = 'text') => {
      const agent = agentRef.current;
      if (!agent) {
        console.error('Agent not initialized');
        return;
      }

      // processMessage handles adding messages to the agent's internal state,
      // persisting them, and emitting progress events that update the store
      await agent.processMessage(content, messageType);
    },
    []
  );

  return {
    sendMessage,
    isProcessing,
    messages: messages as unknown as AgentMessage[],
  };
}

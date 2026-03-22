import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { MessageSquare, Box } from 'lucide-react';
import { ChatWindow } from '@/components/chat/ChatWindow';
import { ChatInput } from '@/components/chat/ChatInput';
import { EditorCanvas } from '@/components/editor/EditorCanvas';
import { SkillManager } from '@/components/layout/SkillManager';
import { MoodBoard } from '@/components/workspace/MoodBoard';
import { LikedDesigns } from '@/components/workspace/LikedDesigns';
import { exportMoodBoardPDF } from '@/lib/pdf-export';
import { CategoryProgress } from '@/components/gamification/CategoryProgress';
import { BadgeDisplay } from '@/components/gamification/BadgeDisplay';
import { Button } from '@/components/ui/button';
import { useAgentStore } from '@/stores/useAgentStore';
import { usePreferenceStore } from '@/stores/usePreferenceStore';
import { useUIStore } from '@/stores/useUIStore';
import { useAuth } from '@/hooks/useAuth';
import { useTasteProfile } from '@/hooks/useTasteProfile';
import { useSkillRegistry } from '@/hooks/useSkillRegistry';
import { useDesignerAgent } from '@/hooks/useDesignerAgent';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import type { AgentMessage } from '@/stores/types';
import type { Database, Json } from '@/lib/database.types';
import type { Discipline } from '@clawd/agent-core';

type AgentMessageRow = Database['public']['Tables']['agent_messages']['Row'];

export default function Project() {
  const { projectId } = useParams<{ projectId: string }>();
  const { user, session } = useAuth();

  // Load taste profile from DB and subscribe to realtime updates
  useTasteProfile();

  const { setMessages, setCurrentSession, addMessage, currentSession, isProcessing } =
    useAgentStore();
  const tasteProfile = usePreferenceStore((s) => s.tasteProfile);
  const activeCategory = usePreferenceStore((s) => s.activeCategory);
  const sidebarOpen = useUIStore((s) => s.sidebarOpen);
  const activeSidebarTab = useUIStore((s) => s.activeSidebarTab);

  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [projectType, setProjectType] = useState<Discipline>('interior');
  const [isUploading, setIsUploading] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'editor'>('chat');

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

  const swipeCount = usePreferenceStore((s) => s.swipeCount);

  // Initialize designer agent
  const { sendMessage } = useDesignerAgent({
    projectId: projectId ?? '',
    sessionId: currentSession ?? '',
    projectType,
    registry,
    tasteProfile,
    activeCategory,
    onboardingComplete: swipeCount > 0 || (tasteProfile?.confidence ?? 0) > 0.1,
  });

  const handleSend = useCallback(
    async (content: string, messageType: 'text' | 'voice' = 'text') => {
      if (!currentSession) return;
      await sendMessage(content, messageType);
    },
    [currentSession, sendMessage]
  );

  const handleImageUpload = useCallback(
    async (file: File) => {
      if (!user || !projectId || !currentSession || !session?.access_token) return;

      setIsUploading(true);

      try {
        // Upload image to Supabase Storage
        const fileExt = file.name.split('.').pop() ?? 'png';
        const fileName = `${crypto.randomUUID()}.${fileExt}`;
        const storagePath = `project-assets/${user.id}/${projectId}/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('reference-images')
          .upload(storagePath, file, {
            contentType: file.type,
            upsert: false,
          });

        if (uploadError) {
          console.error('Upload failed:', uploadError);
          setIsUploading(false);
          return;
        }

        // Get public URL
        const { data: urlData } = supabase.storage
          .from('reference-images')
          .getPublicUrl(storagePath);

        const imageUrl = urlData.publicUrl;

        // Add user message showing the uploaded image
        const userMsg: AgentMessage = {
          id: crypto.randomUUID(),
          sessionId: currentSession,
          role: 'user',
          content: 'I uploaded a reference image for inspiration.',
          messageType: 'image',
          metadata: { imageUrl },
          createdAt: new Date().toISOString(),
        };

        addMessage(userMsg);

        // Persist the user message
        await supabase.from('agent_messages').insert({
          id: userMsg.id,
          session_id: userMsg.sessionId,
          role: userMsg.role,
          content: userMsg.content,
          message_type: userMsg.messageType,
          metadata: (userMsg.metadata ?? {}) as Json,
        });

        // Call the analyze-reference-image edge function
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string ?? 'http://localhost:54321';

        const analyzeResponse = await fetch(
          `${supabaseUrl}/functions/v1/analyze-reference-image`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
              imageUrl,
              projectId,
            }),
          },
        );

        if (!analyzeResponse.ok) {
          const errorText = await analyzeResponse.text();
          console.error('Analysis failed:', errorText);

          const errorMsg: AgentMessage = {
            id: crypto.randomUUID(),
            sessionId: currentSession,
            role: 'assistant',
            content: "I couldn't analyze that image right now. Please try again.",
            messageType: 'text',
            metadata: null,
            createdAt: new Date().toISOString(),
          };
          addMessage(errorMsg);
          await supabase.from('agent_messages').insert({
            id: errorMsg.id,
            session_id: errorMsg.sessionId,
            role: errorMsg.role,
            content: errorMsg.content,
            message_type: errorMsg.messageType,
            metadata: {} as Json,
          });
          setIsUploading(false);
          return;
        }

        const analyzeResult = await analyzeResponse.json();

        if (analyzeResult.success && analyzeResult.data) {
          const analysis = analyzeResult.data.analysis;

          // Build analysis response message
          const lines: string[] = [
            "Here's what I see in your reference image:",
            '',
          ];
          if (analysis.style_keywords?.length > 0) {
            lines.push(`**Style:** ${analysis.style_keywords.join(', ')}`);
          }
          if (analysis.dominant_colors?.length > 0) {
            lines.push(`**Colors:** ${analysis.dominant_colors.join(', ')}`);
          }
          if (analysis.materials?.length > 0) {
            lines.push(`**Materials:** ${analysis.materials.join(', ')}`);
          }
          if (analysis.spatial_qualities?.length > 0) {
            lines.push(`**Spatial qualities:** ${analysis.spatial_qualities.join(', ')}`);
          }
          if (analysis.furniture_style) {
            lines.push(`**Furniture:** ${analysis.furniture_style}`);
          }
          if (analysis.lighting_mood) {
            lines.push(`**Lighting:** ${analysis.lighting_mood}`);
          }
          lines.push('');
          lines.push(
            "I've added these insights to your taste profile. Keep sharing references — each one helps me understand your vision better!",
          );

          const analysisMsg: AgentMessage = {
            id: crypto.randomUUID(),
            sessionId: currentSession,
            role: 'assistant',
            content: lines.join('\n'),
            messageType: 'text',
            metadata: {
              referenceImageId: analyzeResult.data.referenceImage?.id,
              analysis,
            },
            createdAt: new Date().toISOString(),
          };
          addMessage(analysisMsg);
          await supabase.from('agent_messages').insert({
            id: analysisMsg.id,
            session_id: analysisMsg.sessionId,
            role: analysisMsg.role,
            content: analysisMsg.content,
            message_type: analysisMsg.messageType,
            metadata: (analysisMsg.metadata ?? {}) as Json,
          });

          // Emit REFERENCE_ANALYZED event so preference-engine picks up signals
          if (eventBus) {
            await eventBus.emit(
              'REFERENCE_ANALYZED',
              {
                userId: user.id,
                projectId,
                referenceImageId: analyzeResult.data.referenceImage?.id ?? '',
                analysis: analysis as Record<string, unknown>,
              },
              'reference-analyzer',
            );
          }
        }
      } catch (err) {
        console.error('Image upload error:', err);
      } finally {
        setIsUploading(false);
      }
    },
    [user, projectId, currentSession, session?.access_token, addMessage, eventBus],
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
        {/* Tab switcher: Chat | Editor */}
        <div className="flex items-center gap-1 border-b border-border bg-background/80 px-3 py-1">
          <Button
            variant={activeTab === 'chat' ? 'secondary' : 'ghost'}
            size="sm"
            className={cn('gap-1.5 text-xs', activeTab === 'chat' && 'ring-1 ring-primary')}
            onClick={() => setActiveTab('chat')}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Chat
          </Button>
          <Button
            variant={activeTab === 'editor' ? 'secondary' : 'ghost'}
            size="sm"
            className={cn('gap-1.5 text-xs', activeTab === 'editor' && 'ring-1 ring-primary')}
            onClick={() => setActiveTab('editor')}
          >
            <Box className="h-3.5 w-3.5" />
            3D Editor
          </Button>
        </div>

        {activeTab === 'chat' ? (
          <>
            <ChatWindow
              projectId={projectId ?? ''}
              sessionId={currentSession ?? ''}
              eventBus={eventBus}
            />
            <ChatInput
              onSend={handleSend}
              onImageUpload={handleImageUpload}
              disabled={isProcessing}
              isUploading={isUploading}
            />
          </>
        ) : (
          <EditorCanvas />
        )}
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

      {/* Profile panel with Category Progress in sidebar area */}
      {sidebarOpen && activeSidebarTab === 'profile' && (
        <div className="w-72 shrink-0 space-y-4 overflow-y-auto border-l border-border bg-background p-4">
          <CategoryProgress />
          <BadgeDisplay />
        </div>
      )}

      {/* Mood Board panel in sidebar area */}
      {sidebarOpen && activeSidebarTab === 'moodboard' && user && (
        <div className="relative w-72 shrink-0 border-l border-border bg-background">
          <MoodBoard
            projectId={projectId ?? ''}
            userId={user.id}
          />
        </div>
      )}

      {/* Liked Designs panel in sidebar area */}
      {sidebarOpen && activeSidebarTab === 'liked' && user && (
        <div className="relative w-72 shrink-0 border-l border-border bg-background">
          <LikedDesigns
            userId={user.id}
            projectId={projectId ?? ''}
            onExportMoodBoard={(designs) => {
              exportMoodBoardPDF({
                projectName: `Project ${projectId?.slice(0, 8) ?? ''}`,
                designs,
                tasteProfile: tasteProfile ?? undefined,
              });
            }}
          />
        </div>
      )}
    </div>
  );
}

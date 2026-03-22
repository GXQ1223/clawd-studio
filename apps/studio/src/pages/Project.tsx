import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ChatWindow } from '@/components/chat/ChatWindow'
import { ChatInput } from '@/components/chat/ChatInput'
import { useAgentStore } from '@/stores/useAgentStore'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import type { AgentMessage } from '@/stores/types'
import type { Database, Json } from '@/lib/database.types'

type AgentMessageRow = Database['public']['Tables']['agent_messages']['Row']

export default function Project() {
  const { projectId } = useParams<{ projectId: string }>()
  const { user } = useAuth()
  const {
    addMessage,
    setMessages,
    setCurrentSession,
    currentSession,
    isProcessing,
    setIsProcessing,
  } = useAgentStore()
  const [sessionLoaded, setSessionLoaded] = useState(false)

  // Load or create session and messages
  useEffect(() => {
    if (!projectId || !user) return

    let cancelled = false

    async function loadSession() {
      // Find existing active session or create one
      const { data: existing } = await supabase
        .from('agent_sessions')
        .select('id')
        .eq('project_id', projectId!)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1)
        .single()

      if (cancelled) return

      let sessionId: string

      if (existing) {
        sessionId = existing.id
      } else {
        const { data: created, error } = await supabase
          .from('agent_sessions')
          .insert({
            project_id: projectId!,
            session_type: 'chat',
            status: 'active',
          })
          .select('id')
          .single()

        if (error || !created) {
          console.error('Failed to create session:', error)
          return
        }
        sessionId = created.id
      }

      setCurrentSession(sessionId)

      // Load messages for this session
      const { data: msgs } = await supabase
        .from('agent_messages')
        .select('*')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true })

      if (cancelled) return

      if (msgs && msgs.length > 0) {
        const mapped: AgentMessage[] = (msgs as AgentMessageRow[]).map((m) => ({
          id: m.id,
          sessionId: m.session_id,
          role: m.role,
          content: m.content,
          messageType: m.message_type,
          metadata: m.metadata as Record<string, unknown> | null,
          createdAt: m.created_at,
        }))
        setMessages(mapped)
      } else {
        setMessages([])
      }

      setSessionLoaded(true)
    }

    loadSession()

    return () => {
      cancelled = true
    }
  }, [projectId, user, setCurrentSession, setMessages])

  const persistMessage = useCallback(
    async (msg: AgentMessage) => {
      await supabase.from('agent_messages').insert({
        id: msg.id,
        session_id: msg.sessionId,
        role: msg.role,
        content: msg.content,
        message_type: msg.messageType,
        metadata: (msg.metadata ?? {}) as Json,
      })
    },
    []
  )

  const handleSend = useCallback(
    async (content: string) => {
      if (!currentSession) return

      const userMessage: AgentMessage = {
        id: crypto.randomUUID(),
        sessionId: currentSession,
        role: 'user',
        content,
        messageType: 'text',
        metadata: null,
        createdAt: new Date().toISOString(),
      }

      addMessage(userMessage)
      await persistMessage(userMessage)

      // Simulate assistant response (will be replaced by real agent in task 3.4)
      setIsProcessing(true)

      await new Promise((resolve) => setTimeout(resolve, 1000))

      const assistantMessage: AgentMessage = {
        id: crypto.randomUUID(),
        sessionId: currentSession,
        role: 'assistant',
        content: getPlaceholderResponse(content),
        messageType: 'text',
        metadata: null,
        createdAt: new Date().toISOString(),
      }

      addMessage(assistantMessage)
      await persistMessage(assistantMessage)
      setIsProcessing(false)
    },
    [currentSession, addMessage, persistMessage, setIsProcessing]
  )

  if (!sessionLoaded) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="flex gap-1.5">
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary [animation-delay:150ms]" />
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary [animation-delay:300ms]" />
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col bg-background">
      <ChatWindow />
      <ChatInput onSend={handleSend} disabled={isProcessing} />
    </div>
  )
}

function getPlaceholderResponse(input: string): string {
  const lower = input.toLowerCase()
  if (lower.includes('hello') || lower.includes('hi') || lower.includes('hey')) {
    return "Hey! I'm your design agent. Tell me about the space you're envisioning — or just talk to me. Feel free to use the microphone, it's the fastest way to share your vision."
  }
  if (lower.includes('style') || lower.includes('design')) {
    return "Great — let's explore your style! Once we have a few signals, I'll start showing you designs to swipe through. Each swipe teaches me more about your taste."
  }
  return "Got it! I'm building up your taste profile as we talk. Soon I'll have enough to show you some designs — you'll be able to swipe through them right here in our chat."
}

import { useCallback, useEffect, useRef } from 'react'
import { AnimatePresence } from 'framer-motion'
import { MessageBubble } from './MessageBubble'
import { SwipeInline } from '@/components/swipe/SwipeInline'
import { DailyDropBanner } from '@/components/gamification/DailyDropBanner'
import { DailyChallengeBanner } from '@/components/gamification/DailyChallengeBanner'
import { CategoryUnlock } from '@/components/gamification/CategoryUnlock'
import { useAgentStore } from '@/stores/useAgentStore'
import { useUIStore } from '@/stores/useUIStore'
import { useCategoryUnlock } from '@/hooks/useCategoryUnlock'
import { useBadges } from '@/hooks/useBadges'
import { ScrollArea } from '@/components/ui/scroll-area'
import type { SkillEventBus } from '@clawd/agent-core'

interface ChatWindowProps {
  projectId: string
  sessionId: string
  eventBus: SkillEventBus | null
}

export function ChatWindow({ projectId, sessionId, eventBus }: ChatWindowProps) {
  const messages = useAgentStore((s) => s.messages)
  const isProcessing = useAgentStore((s) => s.isProcessing)
  const swipeMode = useUIStore((s) => s.swipeMode)
  const setSwipeMode = useUIStore((s) => s.setSwipeMode)
  const bottomRef = useRef<HTMLDivElement>(null)

  const { celebratingCategory, dismissCelebration } = useCategoryUnlock({
    eventBus,
    sessionId,
  })

  // Badge evaluation — listens for taste profile updates
  useBadges({ eventBus, sessionId })

  const handleStartSwipe = useCallback(() => {
    setSwipeMode(true)
  }, [setSwipeMode])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, swipeMode])

  return (
    <ScrollArea className="flex-1">
      <div className="mx-auto flex max-w-2xl flex-col gap-1 pb-4 pt-6">
        {/* Daily design drop banner */}
        {!swipeMode && (
          <DailyDropBanner onStartSwipe={handleStartSwipe} />
        )}

        {/* Daily challenge progress */}
        {!swipeMode && <DailyChallengeBanner />}

        {messages.length === 0 && !swipeMode && (
          <div className="flex flex-col items-center justify-center gap-3 px-4 py-20 text-center">
            <h2 className="text-xl font-semibold text-foreground">
              Welcome to Clawd Studio
            </h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              Tell me about your dream space — or just talk to me. Voice is the
              fastest way to share your vision.
            </p>
          </div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <MessageBubble key={msg.id} message={msg} />
          ))}
        </AnimatePresence>

        {/* Inline swipe mode — embedded within the chat flow */}
        <AnimatePresence>
          {swipeMode && (
            <SwipeInline
              projectId={projectId}
              sessionId={sessionId}
              eventBus={eventBus}
            />
          )}
        </AnimatePresence>

        {isProcessing && !swipeMode && (
          <div className="flex justify-start px-4 py-1">
            <div className="flex gap-1.5 rounded-2xl border border-border bg-card px-4 py-3">
              <span className="h-2 w-2 animate-pulse rounded-full bg-muted-foreground" />
              <span className="h-2 w-2 animate-pulse rounded-full bg-muted-foreground [animation-delay:150ms]" />
              <span className="h-2 w-2 animate-pulse rounded-full bg-muted-foreground [animation-delay:300ms]" />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Category unlock celebration overlay */}
      <CategoryUnlock
        category={celebratingCategory}
        onDismiss={dismissCelebration}
      />
    </ScrollArea>
  )
}

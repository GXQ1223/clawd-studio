import { memo } from 'react'
import { motion } from 'framer-motion'
import { Mic, ImageIcon } from 'lucide-react'
import Markdown from 'react-markdown'
import type { AgentMessage } from '@/stores/types'
import { cn } from '@/lib/utils'
import { WeeklyReport } from '@/components/gamification/WeeklyReport'
import { TasteEvolutionMessage, type TasteEvolutionData } from './TasteEvolutionMessage'

interface MessageBubbleProps {
  message: AgentMessage
}

function formatTime(dateString: string): string {
  const date = new Date(dateString)
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function MessageBubbleInner({ message }: MessageBubbleProps) {
  const { role, content, messageType, metadata, createdAt } = message

  if (role === 'system') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex justify-center px-4 py-1"
      >
        <div className="max-w-md rounded-lg bg-muted/50 px-4 py-2 text-center text-xs text-muted-foreground">
          {content}
        </div>
      </motion.div>
    )
  }

  const isUser = role === 'user'
  const isVoice = messageType === 'voice'
  const isImage = messageType === 'image'
  const imageUrl = metadata?.imageUrl as string | undefined
  const metadataType = (metadata?.type as string) ?? ''

  // Taste evolution — render radar chart diff after swipe sessions
  if (messageType === 'swipe_summary' && metadata?.tasteEvolution) {
    const evolutionData = metadata.tasteEvolution as TasteEvolutionData
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="py-1"
      >
        {/* Standard summary text */}
        <div className="flex justify-start px-4 py-1">
          <div className="max-w-[80%] rounded-2xl border border-border bg-card px-4 py-2.5 text-sm leading-relaxed text-card-foreground">
            <div className="prose prose-sm prose-invert max-w-none [&>p]:m-0 [&>p]:whitespace-pre-wrap">
              <Markdown>{content}</Markdown>
            </div>
          </div>
        </div>
        {/* Taste evolution card */}
        <TasteEvolutionMessage data={evolutionData} />
        <p className="mt-1 px-4 text-[10px] text-muted-foreground">
          {formatTime(createdAt)}
        </p>
      </motion.div>
    )
  }

  // Weekly report — render rich component instead of plain text
  if (metadataType === 'weekly_report' && metadata?.report_data) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="py-1"
      >
        <WeeklyReport data={metadata.report_data as Parameters<typeof WeeklyReport>[0]['data']} />
        <p className="mt-1 px-4 text-[10px] text-muted-foreground">
          {formatTime(createdAt)}
        </p>
      </motion.div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn('flex px-4 py-1', isUser ? 'justify-end' : 'justify-start')}
    >
      <div
        className={cn(
          'max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
          isUser
            ? 'bg-primary text-primary-foreground'
            : 'bg-card text-card-foreground border border-border'
        )}
      >
        {isVoice && (
          <div className="mb-1 flex items-center gap-1.5 text-xs opacity-70">
            <Mic className="h-3 w-3" />
            <span>Voice message</span>
          </div>
        )}
        {isImage && (
          <div className="mb-1 flex items-center gap-1.5 text-xs opacity-70">
            <ImageIcon className="h-3 w-3" />
            <span>Reference image</span>
          </div>
        )}
        {isImage && imageUrl && (
          <div className="mb-2 overflow-hidden rounded-lg">
            <img
              src={imageUrl}
              alt="Reference image"
              className="max-h-64 w-full object-cover"
              loading="lazy"
            />
          </div>
        )}
        <div className="prose prose-sm prose-invert max-w-none [&>p]:m-0 [&>p]:whitespace-pre-wrap">
          <Markdown>{content}</Markdown>
        </div>
        <p
          className={cn(
            'mt-1 text-[10px]',
            isUser ? 'text-primary-foreground/60' : 'text-muted-foreground'
          )}
        >
          {formatTime(createdAt)}
        </p>
      </div>
    </motion.div>
  )
}

export const MessageBubble = memo(MessageBubbleInner)

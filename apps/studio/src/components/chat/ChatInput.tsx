import { useState, useCallback, type FormEvent, type KeyboardEvent } from 'react'
import { Send, ImagePlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { VoiceRecorder } from './VoiceRecorder'

interface ChatInputProps {
  onSend: (content: string, messageType?: 'text' | 'voice') => void
  disabled?: boolean
}

export function ChatInput({ onSend, disabled = false }: ChatInputProps) {
  const [value, setValue] = useState('')

  const handleSubmit = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault()
      const trimmed = value.trim()
      if (!trimmed || disabled) return
      onSend(trimmed, 'text')
      setValue('')
    },
    [value, disabled, onSend]
  )

  const handleVoiceTranscription = useCallback(
    (text: string) => {
      if (!text.trim() || disabled) return
      onSend(text.trim(), 'voice')
    },
    [disabled, onSend]
  )

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        handleSubmit()
      }
    },
    [handleSubmit]
  )

  return (
    <div className="border-t border-border bg-background px-4 pb-4 pt-3">
      <form
        onSubmit={handleSubmit}
        className="mx-auto flex max-w-2xl items-end gap-2"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0 text-muted-foreground hover:text-foreground"
          aria-label="Upload image"
        >
          <ImagePlus className="h-5 w-5" />
        </Button>

        <div className="relative flex-1">
          <textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe your dream space..."
            disabled={disabled}
            rows={1}
            className={cn(
              'w-full resize-none rounded-xl border border-border bg-card px-4 py-3 pr-12 text-sm text-foreground',
              'placeholder:text-muted-foreground',
              'focus:outline-none focus:ring-2 focus:ring-ring',
              'disabled:cursor-not-allowed disabled:opacity-50',
              'max-h-32 min-h-[44px]'
            )}
            style={{
              height: 'auto',
              overflow: value.split('\n').length > 3 ? 'auto' : 'hidden',
            }}
            ref={(el) => {
              if (el) {
                el.style.height = 'auto'
                el.style.height = `${Math.min(el.scrollHeight, 128)}px`
              }
            }}
          />
        </div>

        <VoiceRecorder
          onTranscription={handleVoiceTranscription}
          disabled={disabled}
        />

        <Button
          type="submit"
          size="icon"
          disabled={disabled || !value.trim()}
          className="shrink-0"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  )
}

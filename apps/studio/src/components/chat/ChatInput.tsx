import { useState, useCallback, useRef, type FormEvent, type KeyboardEvent, type ChangeEvent } from 'react'
import { Send, ImagePlus, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { VoiceRecorder } from './VoiceRecorder'

interface ChatInputProps {
  onSend: (content: string, messageType?: 'text' | 'voice') => void
  onImageUpload?: (file: File) => Promise<void>
  disabled?: boolean
  isUploading?: boolean
}

export function ChatInput({ onSend, onImageUpload, disabled = false, isUploading = false }: ChatInputProps) {
  const [value, setValue] = useState('')
  const [isVoiceActive, setIsVoiceActive] = useState(false)
  const [interimText, setInterimText] = useState('')
  const textBeforeVoiceRef = useRef('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleSubmit = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault()
      const trimmed = value.trim()
      if (!trimmed || disabled) return
      onSend(trimmed, isVoiceActive ? 'voice' : 'text')
      setValue('')
      setInterimText('')
    },
    [value, disabled, onSend, isVoiceActive]
  )

  const handleVoiceTranscription = useCallback(
    (text: string) => {
      if (!text.trim() || disabled) return
      // Replace the interim text with the final transcription
      const prefix = textBeforeVoiceRef.current
      setValue(prefix ? `${prefix} ${text.trim()}` : text.trim())
      setInterimText('')
    },
    [disabled]
  )

  const handleInterimResult = useCallback(
    (text: string) => {
      setInterimText(text)
    },
    []
  )

  const handleRecordingChange = useCallback(
    (recording: boolean) => {
      setIsVoiceActive(recording)
      if (recording) {
        // Remember any text that was already in the box before recording started
        textBeforeVoiceRef.current = value
        setInterimText('')
      } else {
        setInterimText('')
      }
    },
    [value]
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

  const handleImageClick = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  const handleFileChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file || !onImageUpload) return

      // Validate file type
      if (!file.type.startsWith('image/')) return

      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) return

      await onImageUpload(file)

      // Reset input so the same file can be selected again
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    },
    [onImageUpload]
  )

  // Show interim text while recording, or the committed value
  const displayValue = isVoiceActive && interimText
    ? (textBeforeVoiceRef.current ? `${textBeforeVoiceRef.current} ${interimText}` : interimText)
    : value

  const placeholder = isVoiceActive
    ? 'Listening...'
    : 'Describe your dream space...'

  return (
    <div className="border-t border-border bg-background px-4 pb-4 pt-3">
      <form
        onSubmit={handleSubmit}
        className="mx-auto flex max-w-2xl items-end gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0 text-muted-foreground hover:text-foreground"
          aria-label="Upload image"
          onClick={handleImageClick}
          disabled={disabled || isUploading}
        >
          {isUploading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <ImagePlus className="h-5 w-5" />
          )}
        </Button>

        <div className="relative flex-1">
          <textarea
            value={displayValue}
            onChange={(e) => {
              if (!isVoiceActive) {
                setValue(e.target.value)
              }
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            disabled={disabled}
            readOnly={isVoiceActive}
            rows={1}
            className={cn(
              'w-full resize-none rounded-xl border border-border bg-card px-4 py-3 pr-12 text-sm text-foreground',
              'placeholder:text-muted-foreground',
              'focus:outline-none focus:ring-2 focus:ring-ring',
              'disabled:cursor-not-allowed disabled:opacity-50',
              'max-h-32 min-h-[44px]',
              isVoiceActive && 'border-destructive/50 bg-destructive/5'
            )}
            style={{
              height: 'auto',
              overflow: displayValue.split('\n').length > 3 ? 'auto' : 'hidden',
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
          onInterimResult={handleInterimResult}
          onRecordingChange={handleRecordingChange}
          disabled={disabled}
        />

        <Button
          type="submit"
          size="icon"
          disabled={disabled || !displayValue.trim()}
          className="shrink-0"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  )
}

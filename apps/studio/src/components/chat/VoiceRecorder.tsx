import { useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, X, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { useUIStore } from '@/stores';

interface VoiceRecorderProps {
  onTranscription: (text: string) => void;
  disabled?: boolean;
}

export function VoiceRecorder({ onTranscription, disabled = false }: VoiceRecorderProps) {
  const setVoiceRecording = useUIStore((s) => s.setVoiceRecording);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHoldingRef = useRef(false);

  const handleTranscription = useCallback(
    (text: string) => {
      onTranscription(text);
    },
    [onTranscription],
  );

  const handleError = useCallback(
    (error: string) => {
      console.error('[VoiceRecorder]', error);
      setVoiceRecording(false);
    },
    [setVoiceRecording],
  );

  const { isRecording, isTranscribing, audioLevel, startRecording, stopRecording, cancelRecording } =
    useVoiceInput({
      onTranscription: handleTranscription,
      onError: handleError,
    });

  const handlePointerDown = useCallback(() => {
    if (disabled || isTranscribing) return;
    isHoldingRef.current = true;

    // Start recording after a short delay to distinguish tap from hold
    holdTimerRef.current = setTimeout(() => {
      if (isHoldingRef.current) {
        setVoiceRecording(true);
        startRecording();
      }
    }, 150);
  }, [disabled, isTranscribing, startRecording, setVoiceRecording]);

  const handlePointerUp = useCallback(() => {
    isHoldingRef.current = false;

    if (holdTimerRef.current !== null) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    if (isRecording) {
      setVoiceRecording(false);
      stopRecording();
    }
  }, [isRecording, stopRecording, setVoiceRecording]);

  const handleCancel = useCallback(() => {
    isHoldingRef.current = false;
    if (holdTimerRef.current !== null) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setVoiceRecording(false);
    cancelRecording();
  }, [cancelRecording, setVoiceRecording]);

  // Generate waveform bars from audio level
  const barCount = 5;
  const bars = Array.from({ length: barCount }, (_, i) => {
    const center = (barCount - 1) / 2;
    const dist = Math.abs(i - center) / center;
    const height = Math.max(0.15, audioLevel * (1 - dist * 0.5));
    return height;
  });

  if (isTranscribing) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled
        className="shrink-0 text-primary"
        aria-label="Transcribing voice"
      >
        <Loader2 className="h-5 w-5 animate-spin" />
      </Button>
    );
  }

  return (
    <div className="relative shrink-0">
      <AnimatePresence>
        {isRecording && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="absolute -top-14 left-1/2 -translate-x-1/2"
          >
            <div className="flex items-center gap-2 rounded-full bg-destructive/10 px-3 py-1.5">
              {/* Waveform bars */}
              <div className="flex items-center gap-0.5">
                {bars.map((height, i) => (
                  <motion.div
                    key={i}
                    className="w-0.5 rounded-full bg-destructive"
                    animate={{ height: `${height * 20}px` }}
                    transition={{ duration: 0.1 }}
                  />
                ))}
              </div>
              <span className="text-xs font-medium text-destructive">Recording</span>
              <button
                type="button"
                onClick={handleCancel}
                className="ml-1 rounded-full p-0.5 hover:bg-destructive/20"
                aria-label="Cancel recording"
              >
                <X className="h-3 w-3 text-destructive" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={cn(
          'shrink-0 touch-none select-none',
          isRecording
            ? 'text-destructive hover:text-destructive'
            : 'text-primary hover:text-primary/80',
        )}
        aria-label={isRecording ? 'Release to send voice message' : 'Hold to record voice message'}
      >
        <motion.div
          animate={
            isRecording
              ? { scale: [1, 1.2, 1], transition: { repeat: Infinity, duration: 1.5 } }
              : { scale: 1 }
          }
        >
          <Mic className="h-5 w-5" />
        </motion.div>
      </Button>
    </div>
  );
}

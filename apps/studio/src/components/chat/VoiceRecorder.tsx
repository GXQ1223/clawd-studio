import { useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { useUIStore } from '@/stores';
import { toast } from 'sonner';

interface VoiceRecorderProps {
  onTranscription: (text: string) => void;
  onInterimResult?: (text: string) => void;
  onRecordingChange?: (recording: boolean) => void;
  disabled?: boolean;
}

export function VoiceRecorder({
  onTranscription,
  onInterimResult,
  onRecordingChange,
  disabled = false,
}: VoiceRecorderProps) {
  const setVoiceRecording = useUIStore((s) => s.setVoiceRecording);

  const handleTranscription = useCallback(
    (text: string) => {
      onTranscription(text);
    },
    [onTranscription],
  );

  const handleError = useCallback(
    (error: string) => {
      console.error('[VoiceRecorder]', error);
      toast.error(error);
      setVoiceRecording(false);
      onRecordingChange?.(false);
    },
    [setVoiceRecording, onRecordingChange],
  );

  const { isRecording, isTranscribing, audioLevel, startRecording, stopRecording, cancelRecording } =
    useVoiceInput({
      onTranscription: handleTranscription,
      onInterimResult,
      onError: handleError,
    });

  // Click to toggle recording
  const handleClick = useCallback(() => {
    if (disabled || isTranscribing) return;

    if (isRecording) {
      setVoiceRecording(false);
      onRecordingChange?.(false);
      stopRecording();
    } else {
      setVoiceRecording(true);
      onRecordingChange?.(true);
      startRecording();
    }
  }, [disabled, isTranscribing, isRecording, startRecording, stopRecording, setVoiceRecording, onRecordingChange]);

  const handleCancel = useCallback(() => {
    setVoiceRecording(false);
    onRecordingChange?.(false);
    cancelRecording();
  }, [cancelRecording, setVoiceRecording, onRecordingChange]);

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
                <MicOff className="h-3 w-3 text-destructive" />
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
        onClick={handleClick}
        className={cn(
          'shrink-0',
          isRecording
            ? 'text-destructive hover:text-destructive'
            : 'text-primary hover:text-primary/80',
        )}
        aria-label={isRecording ? 'Click to stop recording' : 'Click to start recording'}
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

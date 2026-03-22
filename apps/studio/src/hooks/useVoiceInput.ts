import { useState, useRef, useCallback, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

// ─── Web Speech API types ──────────────────────────────────────────────────

interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  }
}

// ─── Types ─────────────────────────────────────────────────────────────────

export interface UseVoiceInputOptions {
  onTranscription?: (text: string) => void;
  onInterimResult?: (text: string) => void;
  onError?: (error: string) => void;
  language?: string;
}

export interface UseVoiceInputReturn {
  isRecording: boolean;
  isTranscribing: boolean;
  audioLevel: number;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<string | null>;
  cancelRecording: () => void;
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function getSpeechRecognitionConstructor(): (new () => SpeechRecognitionInstance) | null {
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

async function transcribeViaWhisper(
  audioBlob: Blob,
  language: string | undefined,
): Promise<string> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (!accessToken) {
    throw new Error('Not authenticated');
  }

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
  const formData = new FormData();

  const ext = audioBlob.type.includes('mp4') ? 'mp4' : 'webm';
  formData.append('audio', audioBlob, `recording.${ext}`);

  if (language) {
    formData.append('language', language);
  }

  const response = await fetch(
    `${supabaseUrl}/functions/v1/transcribe-voice`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: formData,
    },
  );

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Transcription failed' }));
    throw new Error(
      (errorData as { error?: string }).error ?? `Transcription failed (${response.status})`,
    );
  }

  const result: { success: boolean; data?: { text: string; empty: boolean }; error?: string } =
    await response.json();

  if (!result.success || !result.data) {
    throw new Error(result.error ?? 'Transcription failed');
  }

  if (result.data.empty) {
    throw new Error('No speech detected');
  }

  return result.data.text;
}

// ─── Hook ──────────────────────────────────────────────────────────────────

export function useVoiceInput(options: UseVoiceInputOptions = {}): UseVoiceInputReturn {
  const { onTranscription, onInterimResult, onError, language } = options;

  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  // Browser speech recognition running in parallel
  const speechRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const finalizedTextRef = useRef<string>('');
  const cancelledRef = useRef(false);

  // Keep callbacks in refs to avoid re-creating speech recognition
  const onInterimResultRef = useRef(onInterimResult);
  onInterimResultRef.current = onInterimResult;

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (speechRecRef.current) {
        speechRecRef.current.abort();
      }
    };
  }, []);

  const updateAudioLevel = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(dataArray);

    let sum = 0;
    for (let i = 0; i < dataArray.length; i++) {
      sum += dataArray[i] * dataArray[i];
    }
    const rms = Math.sqrt(sum / dataArray.length) / 255;
    setAudioLevel(rms);

    animationFrameRef.current = requestAnimationFrame(updateAudioLevel);
  }, []);

  const startRecording = useCallback(async () => {
    cancelledRef.current = false;
    finalizedTextRef.current = '';

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000,
        },
      });
      streamRef.current = stream;

      // Set up audio analyser for waveform visualization
      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.8;
      source.connect(analyser);
      analyserRef.current = analyser;

      // Determine supported MIME type
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : 'audio/webm';

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      mediaRecorder.start(100);
      setIsRecording(true);

      // Start audio level monitoring
      animationFrameRef.current = requestAnimationFrame(updateAudioLevel);

      // Start browser SpeechRecognition with interim results for live text
      const SpeechRecognition = getSpeechRecognitionConstructor();
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = language ?? 'en-US';
        recognition.onresult = (event: SpeechRecognitionEvent) => {
          let finalized = '';
          let interim = '';

          for (let i = 0; i < event.results.length; i++) {
            const result = event.results[i];
            if (result.isFinal) {
              finalized += result[0].transcript;
            } else {
              interim += result[0].transcript;
            }
          }

          finalizedTextRef.current = finalized;

          // Emit the combined finalized + interim text for live display
          const liveText = (finalized + interim).trim();
          if (liveText) {
            onInterimResultRef.current?.(liveText);
          }
        };
        recognition.onerror = () => {
          // Browser speech recognition failed — Whisper may still work
        };
        speechRecRef.current = recognition;
        recognition.start();
      }
    } catch (err) {
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone access denied. Please allow microphone access to use voice input.'
          : err instanceof Error
            ? err.message
            : 'Failed to start recording';
      onError?.(message);
    }
  }, [onError, updateAudioLevel, language]);

  const cleanup = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    analyserRef.current = null;
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setAudioLevel(0);
  }, []);

  const stopRecording = useCallback(async (): Promise<string | null> => {
    if (cancelledRef.current) {
      cleanup();
      return null;
    }

    // Stop browser speech recognition and wait for final results
    const recognition = speechRecRef.current;
    const browserTextPromise = new Promise<string>((resolve) => {
      if (!recognition) {
        resolve('');
        return;
      }
      recognition.onend = () => {
        resolve(finalizedTextRef.current.trim());
      };
      const prevOnResult = recognition.onresult;
      recognition.onresult = (event: SpeechRecognitionEvent) => {
        if (prevOnResult) prevOnResult(event);
      };
      recognition.stop();
      speechRecRef.current = null;
      // Safety timeout in case onend never fires
      setTimeout(() => resolve(finalizedTextRef.current.trim()), 1500);
    });

    const mediaRecorder = mediaRecorderRef.current;
    if (!mediaRecorder || mediaRecorder.state === 'inactive') {
      cleanup();
      const browserText = await browserTextPromise;
      if (browserText) {
        onTranscription?.(browserText);
        return browserText;
      }
      return null;
    }

    // Wait for the recorder to stop and flush remaining data
    const audioBlob = await new Promise<Blob>((resolve) => {
      mediaRecorder.onstop = () => {
        const mime = mediaRecorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        resolve(blob);
      };
      mediaRecorder.stop();
    });

    cleanup();

    if (audioBlob.size === 0) {
      const browserText = await browserTextPromise;
      if (browserText) {
        onTranscription?.(browserText);
        return browserText;
      }
      return null;
    }

    // Try Whisper API first, fall back to browser speech recognition result
    setIsTranscribing(true);
    try {
      const text = await transcribeViaWhisper(audioBlob, language);
      onTranscription?.(text);
      return text;
    } catch {
      // Whisper failed — use browser speech recognition result as fallback
      const browserText = await browserTextPromise;
      if (browserText) {
        onTranscription?.(browserText);
        return browserText;
      }
      onError?.('Voice transcription unavailable. Please check your API configuration or try typing instead.');
      return null;
    } finally {
      setIsTranscribing(false);
    }
  }, [cleanup, language, onTranscription, onError]);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    const mediaRecorder = mediaRecorderRef.current;
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
    }
    if (speechRecRef.current) {
      speechRecRef.current.abort();
      speechRecRef.current = null;
    }
    chunksRef.current = [];
    finalizedTextRef.current = '';
    cleanup();
  }, [cleanup]);

  return {
    isRecording,
    isTranscribing,
    audioLevel,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// Mock supabase
const mockGetSession = vi.fn().mockResolvedValue({
  data: { session: { access_token: 'test-token' } },
});

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: () => mockGetSession(),
    },
  },
}));

import { useVoiceInput } from '../../src/hooks/useVoiceInput';

// Mock MediaRecorder
class MockMediaRecorder {
  state: string = 'inactive';
  mimeType: string = 'audio/webm';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start = vi.fn().mockImplementation(() => {
    this.state = 'recording';
  });
  stop = vi.fn().mockImplementation(() => {
    this.state = 'inactive';
    if (this.onstop) this.onstop();
  });
  static isTypeSupported = vi.fn().mockReturnValue(true);
}

// Mock AudioContext
class MockAudioContext {
  createMediaStreamSource = vi.fn().mockReturnValue({
    connect: vi.fn(),
  });
  createAnalyser = vi.fn().mockReturnValue({
    fftSize: 0,
    smoothingTimeConstant: 0,
    frequencyBinCount: 128,
    getByteFrequencyData: vi.fn(),
  });
  close = vi.fn();
}

describe('useVoiceInput', () => {
  beforeEach(() => {
    vi.stubGlobal('MediaRecorder', MockMediaRecorder);
    vi.stubGlobal('AudioContext', MockAudioContext);
    vi.stubGlobal('requestAnimationFrame', vi.fn().mockReturnValue(1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn() }],
        }),
      },
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts with default state', () => {
    const { result } = renderHook(() => useVoiceInput());
    expect(result.current.isRecording).toBe(false);
    expect(result.current.isTranscribing).toBe(false);
    expect(result.current.audioLevel).toBe(0);
  });

  it('startRecording requests media and starts recording', async () => {
    const { result } = renderHook(() => useVoiceInput());
    await act(async () => {
      await result.current.startRecording();
    });
    expect(result.current.isRecording).toBe(true);
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalled();
  });

  it('calls onError when microphone access denied', async () => {
    const onError = vi.fn();
    const domError = new DOMException('Denied', 'NotAllowedError');
    vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockRejectedValueOnce(domError);

    const { result } = renderHook(() => useVoiceInput({ onError }));
    await act(async () => {
      await result.current.startRecording();
    });

    expect(onError).toHaveBeenCalledWith(
      expect.stringContaining('Microphone access denied'),
    );
  });

  it('cancelRecording resets state', async () => {
    const { result } = renderHook(() => useVoiceInput());
    await act(async () => {
      await result.current.startRecording();
    });
    expect(result.current.isRecording).toBe(true);

    act(() => {
      result.current.cancelRecording();
    });
    expect(result.current.isRecording).toBe(false);
    expect(result.current.audioLevel).toBe(0);
  });

  it('stopRecording returns null when not recording', async () => {
    const { result } = renderHook(() => useVoiceInput());
    let text: string | null = null;
    await act(async () => {
      text = await result.current.stopRecording();
    });
    expect(text).toBeNull();
  });
});

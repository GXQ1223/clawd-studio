import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import { z } from 'https://esm.sh/zod@3.22.4';
import { corsHeaders, jsonHeaders } from '../_shared/cors.ts';

// ─── Constants ──────────────────────────────────────────────────────────────

const MAX_AUDIO_SIZE = 25 * 1024 * 1024; // 25 MB (Whisper limit)
const ALLOWED_MIME_TYPES = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/flac',
  'audio/x-m4a',
];

// ─── Zod Schema for form fields ─────────────────────────────────────────────

const FormFieldsSchema = z.object({
  language: z.string().min(2).max(10).optional(),
});

// ─── Edge Function Handler ─────────────────────────────────────────────────

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Verify JWT
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, error: 'Missing authorization header' }),
        { status: 401, headers: jsonHeaders() },
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const openaiApiKey = Deno.env.get('OPENAI_API_KEY') ?? '';

    if (!openaiApiKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'OpenAI API key not configured' }),
        { status: 500, headers: jsonHeaders() },
      );
    }

    // Create authenticated client to verify JWT and get user
    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized' }),
        { status: 401, headers: jsonHeaders() },
      );
    }

    // Parse multipart form data
    const contentType = req.headers.get('content-type') ?? '';
    if (!contentType.includes('multipart/form-data')) {
      return new Response(
        JSON.stringify({ success: false, error: 'Expected multipart/form-data with audio file' }),
        { status: 400, headers: jsonHeaders() },
      );
    }

    const formData = await req.formData();
    const audioFile = formData.get('audio');

    if (!audioFile || !(audioFile instanceof File)) {
      return new Response(
        JSON.stringify({ success: false, error: 'Missing audio file in form data' }),
        { status: 400, headers: jsonHeaders() },
      );
    }

    // Validate file size
    if (audioFile.size > MAX_AUDIO_SIZE) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Audio file too large. Maximum size is ${MAX_AUDIO_SIZE / 1024 / 1024}MB`,
        }),
        { status: 400, headers: jsonHeaders() },
      );
    }

    // Validate MIME type
    const mimeType = audioFile.type || 'audio/webm';
    if (!ALLOWED_MIME_TYPES.some((t) => mimeType.startsWith(t.split('/')[0]))) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Unsupported audio format: ${mimeType}. Supported: ${ALLOWED_MIME_TYPES.join(', ')}`,
        }),
        { status: 400, headers: jsonHeaders() },
      );
    }

    // Validate optional language field with Zod
    const rawLanguage = formData.get('language');
    const formFields = FormFieldsSchema.safeParse({
      language: rawLanguage && typeof rawLanguage === 'string' ? rawLanguage : undefined,
    });

    if (!formFields.success) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Validation error: ${formFields.error.issues.map((i) => i.message).join(', ')}`,
        }),
        { status: 400, headers: jsonHeaders() },
      );
    }

    const { language } = formFields.data;

    // Build Whisper API request
    const whisperForm = new FormData();
    whisperForm.append('file', audioFile, audioFile.name || 'recording.webm');
    whisperForm.append('model', 'whisper-1');
    whisperForm.append('response_format', 'json');

    if (language) {
      whisperForm.append('language', language);
    }

    // Call OpenAI Whisper API
    const whisperResponse = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${openaiApiKey}`,
      },
      body: whisperForm,
    });

    if (!whisperResponse.ok) {
      const errorBody = await whisperResponse.text();
      throw new Error(`Whisper API error (${whisperResponse.status}): ${errorBody}`);
    }

    const whisperResult: { text: string } = await whisperResponse.json();
    const transcription = whisperResult.text?.trim() ?? '';

    if (!transcription) {
      return new Response(
        JSON.stringify({
          success: true,
          data: { text: '', empty: true },
        }),
        { status: 200, headers: jsonHeaders() },
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          text: transcription,
          empty: false,
        },
      }),
      { status: 200, headers: jsonHeaders() },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return new Response(
      JSON.stringify({ success: false, error: message }),
      { status: 500, headers: jsonHeaders() },
    );
  }
});

/**
 * Shared CORS configuration for all edge functions.
 * Uses ALLOWED_ORIGIN env var when set, falls back to '*' for development.
 */

const allowedOrigin = Deno.env.get('ALLOWED_ORIGIN') || '*';

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': allowedOrigin,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/** Standard preflight response */
export function handleCorsPreflightResponse(): Response {
  return new Response('ok', { headers: corsHeaders });
}

/** Merge CORS headers with Content-Type JSON */
export function jsonHeaders(): Record<string, string> {
  return { ...corsHeaders, 'Content-Type': 'application/json' };
}

/**
 * Sanitize user-provided text before sending to LLM prompts.
 * Strips markdown, limits length, removes control characters.
 */
export function sanitizeText(text: string, maxLength = 2000): string {
  return text
    // Strip markdown formatting
    .replace(/[#*_~`>|]/g, '')
    // Strip markdown links but keep text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    // Remove control characters (except newlines)
    .replace(/[\x00-\x09\x0B\x0C\x0E-\x1F\x7F]/g, '')
    // Collapse excessive whitespace
    .replace(/\n{3,}/g, '\n\n')
    // Trim and limit length
    .trim()
    .slice(0, maxLength);
}

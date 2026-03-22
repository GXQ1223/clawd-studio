import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

/**
 * Check rate limit by counting recent rows in a table scoped to a user.
 * Returns { allowed: boolean, count: number, limit: number }.
 */
export async function checkRateLimit(
  adminClient: ReturnType<typeof createClient>,
  opts: {
    table: string;
    userColumn: string;
    userId: string;
    windowMs: number;
    maxRequests: number;
    /** Optional: filter by a specific column (e.g., project_id) */
    filterColumn?: string;
    filterValue?: string;
  },
): Promise<{ allowed: boolean; count: number; limit: number }> {
  const since = new Date(Date.now() - opts.windowMs).toISOString();

  let query = adminClient
    .from(opts.table)
    .select('id', { count: 'exact', head: true })
    .eq(opts.userColumn, opts.userId)
    .gte('created_at', since);

  if (opts.filterColumn && opts.filterValue) {
    query = query.eq(opts.filterColumn, opts.filterValue);
  }

  const { count, error } = await query;

  if (error) {
    throw new Error(`Rate limit check failed: ${error.message}`);
  }

  const currentCount = count ?? 0;
  return {
    allowed: currentCount < opts.maxRequests,
    count: currentCount,
    limit: opts.maxRequests,
  };
}

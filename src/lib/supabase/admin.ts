import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database.types'
import { fetchWithRetry } from './fetch'

/**
 * Admin client for use in background tasks, scripts, or server-side logic
 * where Next.js request context (cookies) is not available or needed.
 */
export function createAdminClient() {
    return createClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        {
            global: { fetch: fetchWithRetry as typeof fetch },
        }
    )
}

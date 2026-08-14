import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/types/database.types'
import { fetchWithRetry } from './fetch'

export async function createClient() {
    const cookieStore = await cookies()

    return createServerClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            global: { fetch: fetchWithRetry as typeof fetch },
            cookies: {
                getAll() {
                    return cookieStore.getAll()
                },
                setAll(cookiesToSet) {
                    try {
                        cookiesToSet.forEach(({ name, value, options }) =>
                            cookieStore.set(name, value, options)
                        )
                    } catch {
                        // Ignored in Server Components — proxy handles session refresh
                    }
                },
            },
        }
    )
}

export async function createAdminClient() {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    return createServerClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        key,
        {
            global: { fetch: fetchWithRetry as typeof fetch },
            cookies: {
                getAll() {
                    return []
                },
                setAll() {
                    // No cookies needed for admin client
                },
            },
        }
    )
}

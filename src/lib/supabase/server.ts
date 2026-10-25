import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/types/database.types'
import { fetchWithRetry } from './fetch'

export async function createClient() {
    const cookieStore = await cookies()
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://fgiiiaaladescndihyqn.supabase.co";
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZnaWlpYWFsYWRlc2NuZGloeXFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAwMzQzMjAsImV4cCI6MjA4NTYxMDMyMH0.mmqINwKirQgMBMt7U_jUDqYOrltS3lKYe_GI70LlBnE";

    return createServerClient<Database>(
        url,
        anonKey,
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
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://fgiiiaaladescndihyqn.supabase.co";
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZnaWlpYWFsYWRlc2NuZGloeXFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAwMzQzMjAsImV4cCI6MjA4NTYxMDMyMH0.mmqINwKirQgMBMt7U_jUDqYOrltS3lKYe_GI70LlBnE";
    return createServerClient<Database>(
        url,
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

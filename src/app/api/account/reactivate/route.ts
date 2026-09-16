import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function POST(req: NextRequest) {
    try {
        const cookieStore = await cookies();
        const supabase = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
                cookies: {
                    getAll() {
                        return cookieStore.getAll();
                    },
                    setAll(cookiesToSet) {
                        try {
                            cookiesToSet.forEach(({ name, value, options }) =>
                                cookieStore.set(name, value, options)
                            );
                        } catch {
                            // Ignored — proxy will handle cookie refresh
                        }
                    },
                },
            }
        );

        // Get currently logged-in user
        const { data: { user }, error: authError } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        // Check if mode is 'start_fresh'
        let mode = 'reactivate';
        try {
            const body = await req.json();
            if (body?.mode) mode = body.mode;
        } catch {
            // body is optional, defaults to reactivate
        }

        const supabaseAdmin = await createAdminClient();

        if (mode === 'start_fresh') {
            // Leave / detach any old companies so user can start with a fresh company
            await supabaseAdmin
                .from('company_members')
                .delete()
                .eq('user_id', user.id);

            // Restore public.users with is_active: true, is_deleted: false, and reset user_state
            const { error: updateError } = await supabaseAdmin
                .from('users')
                .update({ 
                    is_active: true, 
                    is_deleted: false,
                    user_state: 'Pending_Profile',
                    updated_at: new Date().toISOString()
                } as any)
                .eq('id', user.id);

            if (updateError) {
                console.error('Failed to reset public.users for fresh start:', updateError);
                throw new Error(`Failed to reset profile: ${updateError.message}`);
            }

            // Update auth.users metadata: set is_deleted: false and is_onboarded: false
            const { error: metaError } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
                user_metadata: { is_deleted: false, is_onboarded: false }
            });

            if (metaError) {
                console.error('Failed to update auth metadata for fresh start:', metaError);
                throw new Error(`Failed to refresh session access: ${metaError.message}`);
            }

            return NextResponse.json({ success: true, redirectUrl: '/onboarding/step-1' });
        }

        // Default: Restore public.users
        const { error: updateError } = await supabaseAdmin
            .from('users')
            .update({ is_active: true, is_deleted: false } as any)
            .eq('id', user.id);

        if (updateError) {
            console.error('Failed to reactivate public.users:', updateError);
            throw new Error(`Failed to restore profile: ${updateError.message}`);
        }

        // Update auth.users metadata
        const { error: metaError } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
            user_metadata: { is_deleted: false }
        });

        if (metaError) {
            console.error('Failed to update auth metadata:', metaError);
            throw new Error(`Failed to refresh session access: ${metaError.message}`);
        }

        return NextResponse.json({ success: true, redirectUrl: '/app' });
    } catch (err: any) {
        console.error('Account reactivation failed:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

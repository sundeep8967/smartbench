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

        const supabaseAdmin = await createAdminClient();

        // Restore public.users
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

        return NextResponse.json({ success: true });
    } catch (err: any) {
        console.error('Account reactivation failed:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

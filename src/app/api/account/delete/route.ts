import { createClient, createAdminClient } from '@/lib/supabase/server';
import { stripe } from '@/lib/stripe';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
    const supabaseSession = await createClient();
    const { data: { user }, error: userError } = await supabaseSession.auth.getUser();

    if (userError || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = user.id;

    try {
        // Initialize Supabase Admin client (service_role) to bypass RLS
        const supabaseAdmin = await createAdminClient();

        // ──────────────────────────────────────────────────────────
        // MVP: Soft Delete
        // Update the public.users record to disable the account
        // ──────────────────────────────────────────────────────────
        const { error: updateError } = await supabaseAdmin
            .from('users')
            .update({ is_active: false, is_deleted: true } as any)
            .eq('id', userId);

        if (updateError) {
            console.error('Failed to soft delete user:', updateError);
            throw new Error(`Failed to deactivate account: ${updateError.message}`);
        }

        // Fetch existing auth metadata to merge properly
        const { data: authUserData } = await supabaseAdmin.auth.admin.getUserById(userId);
        const existingMeta = authUserData?.user?.user_metadata || {};

        const { error: metaError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
            user_metadata: { ...existingMeta, is_deleted: true }
        });

        if (metaError) {
            console.error('Failed to update auth metadata for soft delete:', metaError);
        }

        return NextResponse.json({ success: true, message: 'Account deactivated successfully.' });
    } catch (err: any) {
        console.error('Account deactivation failed:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

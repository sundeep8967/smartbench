
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { NextRequest, NextResponse } from 'next/server';
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function POST(req: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const member = await getTenantContext(supabase, user.id);

        if (!member) {
            return NextResponse.json({ error: 'Company not found' }, { status: 404 });
        }

        const admin = await createAdminClient();
        const { error: updateError } = await admin
            .from('companies')
            .update({ kyb_status: 'verified' })
            .eq('id', member.company_id);

        if (updateError) {
            console.error('[onboarding/step2] Failed to update kyb_status:', updateError);
            return NextResponse.json({ error: updateError.message }, { status: 500 });
        }

        return NextResponse.json({ success: true });
    } catch (err: any) {
        console.error(err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

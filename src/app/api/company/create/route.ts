import { createClient, createAdminClient } from '@/lib/supabase/server';
import { NextRequest, NextResponse } from 'next/server';
import tzlookup from 'tz-lookup';

export async function POST(req: NextRequest) {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Must be onboarded (agreed to terms during initial onboarding)
    if (user.user_metadata?.is_onboarded !== true) {
        return NextResponse.json(
            { error: 'You must complete onboarding before creating a company.' },
            { status: 403 }
        );
    }

    const adminDb = await createAdminClient();

    // Idempotency guard: user must NOT already have an active company membership
    const { data: existingMember } = await adminDb
        .from('company_members')
        .select('id, company_id')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (existingMember) {
        return NextResponse.json(
            { error: 'You are already a member of a company. Please leave your current company first.' },
            { status: 409 }
        );
    }

    try {
        const body = await req.json();
        const { companyName, address, city, state, zipCode, contactPhone, lat, lng } = body;

        if (!companyName?.trim()) {
            return NextResponse.json({ error: 'Company name is required.' }, { status: 400 });
        }

        // Enforce unique name (case-insensitive)
        const { data: nameConflict } = await adminDb
            .from('companies')
            .select('id')
            .ilike('name', companyName.trim())
            .maybeSingle();

        if (nameConflict) {
            return NextResponse.json(
                { error: 'A company with this name already exists. Please choose a different name.' },
                { status: 409 }
            );
        }

        // Derive timezone from coordinates
        let timezone = 'America/Chicago';
        if (lat && lng) {
            try {
                timezone = tzlookup(lat, lng);
            } catch {
                // fall back to default
            }
        }

        // Create the company
        const { data: company, error: companyError } = await adminDb
            .from('companies')
            .insert({
                name: companyName.trim(),
                address: address ?? null,
                city: city ?? null,
                state: state ?? null,
                zip_code: zipCode ?? null,
                contact_phone: contactPhone ?? null,
                kyb_status: 'pending',
                lat: lat ?? null,
                lng: lng ?? null,
                timezone,
            })
            .select('id')
            .single();

        if (companyError) {
            console.error('[company/create] Company insert failed:', companyError);
            return NextResponse.json({ error: companyError.message }, { status: 500 });
        }

        // Link user as admin + superadmin
        const { error: memberError } = await adminDb
            .from('company_members')
            .insert({
                company_id: company.id,
                user_id: user.id,
                roles: ['superadmin', 'admin'],
                status: 'Active',
            });

        if (memberError) {
            console.error('[company/create] Member insert failed:', memberError);
            // Roll back the company so we don't create an orphan
            await adminDb.from('companies').delete().eq('id', company.id);
            return NextResponse.json({ error: memberError.message }, { status: 500 });
        }

        // Also reset is_deleted = false in case the user was previously deactivated
        // and is now starting fresh
        await adminDb
            .from('users')
            .update({ is_active: true, is_deleted: false } as any)
            .eq('id', user.id);

        return NextResponse.json({ success: true, companyId: company.id });
    } catch (err: any) {
        console.error('[company/create] Unexpected error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

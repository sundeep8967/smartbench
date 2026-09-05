import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export async function GET() {
    try {
        const adminSupabase = await createAdminClient();

        // Fetch active trades
        const { data: trades, error: tradesErr } = await adminSupabase
            .from('trades')
            .select('id, name, is_favorite')
            .eq('is_active', true)
            .order('is_favorite', { ascending: false })
            .order('name', { ascending: true });

        if (tradesErr) throw tradesErr;

        // Fetch active roles
        const { data: roles, error: rolesErr } = await adminSupabase
            .from('roles')
            .select('id, name, trade_id')
            .eq('is_active', true)
            .order('display_order', { ascending: true, nullsFirst: false });

        if (rolesErr) throw rolesErr;

        // Fetch active specialties
        const { data: specialties, error: specErr } = await adminSupabase
            .from('specialties')
            .select('id, name, trade_id, role_id')
            .eq('is_active', true)
            .order('display_order', { ascending: true, nullsFirst: false });

        if (specErr) throw specErr;

        // Fetch active system certifications — include credential_type, trade_id, role_id so UI can filter per section and scope to user roles
        const { data: certifications, error: certErr } = await adminSupabase
            .from('system_certifications')
            .select('id, name, credential_type, trade_id, role_id')
            .eq('is_active', true)
            .order('name', { ascending: true });

        if (certErr) throw certErr;

        // Fetch role→certification mappings so the frontend can suggest credentials
        // based on the worker's selected Primary Role (no tier column — all linked certs are equal weight)
        const { data: roleCertifications, error: rcErr } = await adminSupabase
            .from('role_certifications')
            .select('role_id, system_certification_id');

        if (rcErr) throw rcErr;

        return NextResponse.json({ 
            trades: trades || [],
            roles: roles || [],
            specialties: specialties || [],
            certifications: certifications || [],
            roleCertifications: roleCertifications || [],
        });
    } catch (error: any) {
        console.error("Error fetching catalog:", error);
        return NextResponse.json({ error: error.message || "Failed to fetch catalog" }, { status: 500 });
    }
}

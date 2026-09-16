import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get("companyId");

    if (!companyId) return NextResponse.json({ error: "Missing companyId" }, { status: 400 });

    // Ensure the caller is an active member of the requested company
    const { data: member } = await supabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', user.id)
        .eq('company_id', companyId)
        .eq('status', 'Active')
        .maybeSingle();

    if (!member) {
        return NextResponse.json([]);
    }

    const { data, error } = await supabase
        .from('projects')
        .select('id, name, address, lat, lng, daily_start_time, zip')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    console.log('[DEBUG projects/list] returned projects:', JSON.stringify(data, null, 2));

    return NextResponse.json(data);
}

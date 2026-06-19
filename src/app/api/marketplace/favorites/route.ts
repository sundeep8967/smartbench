import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

// GET /api/marketplace/favorites — get current user's favorites
export async function GET() {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: favorites, error } = await adminSupabase
        .from('favorites')
        .select('worker_id')
        .eq('user_id', user.id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const workerIds = (favorites || []).map(f => f.worker_id);
    return NextResponse.json({ favorites: workerIds });
}

// POST /api/marketplace/favorites — toggle a favorite
export async function POST(request: NextRequest) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: member } = await supabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    const { worker_id } = await request.json();
    if (!worker_id) return NextResponse.json({ error: "Missing worker_id" }, { status: 400 });

    // Check if already favorited
    const { data: existing } = await adminSupabase
        .from('favorites')
        .select('id')
        .eq('user_id', user.id)
        .eq('worker_id', worker_id)
        .maybeSingle();

    if (existing) {
        // Un-favorite
        await adminSupabase.from('favorites').delete().eq('id', existing.id);
        return NextResponse.json({ favorited: false });
    } else {
        // Favorite
        await adminSupabase.from('favorites').insert({
            user_id: user.id,
            company_id: member.company_id,
            worker_id,
        });
        return NextResponse.json({ favorited: true });
    }
}

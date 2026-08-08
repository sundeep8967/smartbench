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

        // Fetch active specialties
        const { data: specialties, error: specErr } = await adminSupabase
            .from('specialties')
            .select('id, name, trade_id')
            .eq('is_active', true)
            .order('display_order', { ascending: true });

        if (specErr) throw specErr;

        return NextResponse.json({ 
            trades: trades || [], 
            specialties: specialties || [] 
        });
    } catch (error: any) {
        console.error("Error fetching catalog:", error);
        return NextResponse.json({ error: error.message || "Failed to fetch catalog" }, { status: 500 });
    }
}

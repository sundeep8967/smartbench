import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user }, error: authErr } = await supabase.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json({ success: true });
        }

        // On explicit logout, set users.updated_at to 10 minutes in the past
        // so any active presence indicators immediately mark them as offline/inactive
        const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();

        await supabase
            .from("users")
            .update({ updated_at: tenMinutesAgo })
            .eq("id", user.id);

        return NextResponse.json({ success: true });
    } catch (err: any) {
        console.error("[Logout Presence] Error:", err);
        return NextResponse.json({ success: true });
    }
}


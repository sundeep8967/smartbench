import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
    const adminSupabase = await createAdminClient();
    try {
        const body = await req.json();
        const { email, notify_on_error, notify_on_degraded } = body;

        if (!email || !email.includes("@")) {
            return NextResponse.json({ error: "Valid email address is required" }, { status: 400 });
        }

        const { data, error } = await adminSupabase
            .from('health_alert_settings' as any)
            .insert({
                email,
                notify_on_error: notify_on_error ?? true,
                notify_on_degraded: notify_on_degraded ?? false,
                updated_at: new Date().toISOString()
            } as any)
            .select()
            .single();

        if (error) throw error;

        return NextResponse.json({ success: true, settings: data });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

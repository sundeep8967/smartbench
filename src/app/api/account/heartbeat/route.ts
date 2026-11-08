import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Throttle threshold: Only update updated_at if last update was > 60 seconds ago
const THROTTLE_MS = 60 * 1000;

// In-memory cache to avoid redundant database writes across concurrent or rapid requests
const lastHeartbeatMap = new Map<string, number>();

export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user }, error: authErr } = await supabase.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const now = Date.now();
        const lastPing = lastHeartbeatMap.get(user.id) || 0;

        if (now - lastPing < THROTTLE_MS) {
            return NextResponse.json({ success: true, throttled: true });
        }

        const nowIso = new Date(now).toISOString();

        // Update public.users.updated_at
        // User has RLS policy: "Users can update own profile" ON public.users FOR UPDATE USING ((id = auth.uid()))
        const { error: updateErr } = await supabase
            .from("users")
            .update({ updated_at: nowIso })
            .eq("id", user.id);

        if (updateErr) {
            console.error("[Heartbeat] Error updating users.updated_at:", updateErr.message);
            return NextResponse.json({ error: updateErr.message }, { status: 500 });
        }

        lastHeartbeatMap.set(user.id, now);

        // Keep map bounded
        if (lastHeartbeatMap.size > 5000) {
            const cutoff = now - 3600000; // 1 hour ago
            for (const [uid, timestamp] of lastHeartbeatMap.entries()) {
                if (timestamp < cutoff) {
                    lastHeartbeatMap.delete(uid);
                }
            }
        }

        return NextResponse.json({ success: true, timestamp: nowIso });
    } catch (err: any) {
        console.error("[Heartbeat] Unhandled error:", err);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}

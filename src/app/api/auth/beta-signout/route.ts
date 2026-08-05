import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/auth/beta-signout
 * Called by middleware redirect when a currently-logged-in user
 * is not on the beta whitelist. This runs in Node runtime (not Edge),
 * so it can call supabase.auth.signOut() properly, then redirect to /login.
 */
export async function GET(req: NextRequest) {
    const supabase = await createClient();
    await supabase.auth.signOut();

    const origin = new URL(req.url).origin;
    const response = NextResponse.redirect(new URL(`/beta-access`, origin));

    return response;
}

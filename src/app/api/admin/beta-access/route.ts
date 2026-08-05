import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

async function verifySuperAdmin(supabase: any) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: memberData } = await supabase
        .from("company_members")
        .select("roles")
        .eq("user_id", user.id)
        .eq("status", "Active")
        .maybeSingle();

    const roles: string[] = (memberData as any)?.roles || [];
    const rolesLower = roles.map(r => r.toLowerCase());
    const isSuperAdmin = rolesLower.some(r => ["superadmin", "super_admin"].includes(r));
    const isDevAdmin = user.email?.endsWith("@smartbench.com") || user.email?.startsWith("sundeep8967") || false;

    if (!isSuperAdmin && !isDevAdmin) return null;
    return user;
}

export async function GET() {
    const supabase = await createClient();
    const user = await verifySuperAdmin(supabase);
    if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const adminDb = createAdminClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { data: rows, error } = await adminDb
        .from("system_settings")
        .select("key, value")
        .in("key", ["beta_access_enabled", "beta_allowed_emails"]);

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    let enabled = true;
    let allowedEmails: string[] = ["sundeep8967@gmail.com", "peter.wegier@gmail.com"];

    (rows || []).forEach(row => {
        if (row.key === "beta_access_enabled") {
            enabled = typeof row.value === "boolean" ? row.value : row.value === true || row.value === "true";
        }
        if (row.key === "beta_allowed_emails") {
            if (Array.isArray(row.value)) {
                allowedEmails = row.value;
            } else if (typeof row.value === "string") {
                try { allowedEmails = JSON.parse(row.value); } catch {}
            }
        }
    });

    return NextResponse.json({ enabled, allowedEmails });
}

export async function POST(req: NextRequest) {
    const supabase = await createClient();
    const user = await verifySuperAdmin(supabase);
    if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const { enabled, allowedEmails } = await req.json();

    if (typeof enabled !== "boolean" || !Array.isArray(allowedEmails)) {
        return NextResponse.json({ error: "Invalid parameters" }, { status: 400 });
    }

    const adminDb = createAdminClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // Clean emails list
    const cleanedEmails = allowedEmails.map((e: string) => e.trim().toLowerCase()).filter(Boolean);

    const { error: error1 } = await adminDb.from("system_settings").upsert({
        key: "beta_access_enabled",
        value: enabled,
        updated_at: new Date().toISOString(),
        updated_by: user.id,
    });

    const { error: error2 } = await adminDb.from("system_settings").upsert({
        key: "beta_allowed_emails",
        value: cleanedEmails,
        updated_at: new Date().toISOString(),
        updated_by: user.id,
    });

    if (error1 || error2) {
        return NextResponse.json({ error: (error1 || error2)?.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, enabled, allowedEmails: cleanedEmails });
}

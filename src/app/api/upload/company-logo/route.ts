import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();

        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const tenantContext = await getTenantContext(supabase, user.id);
        if (!tenantContext?.company_id) {
            return NextResponse.json({ error: "No active company found" }, { status: 400 });
        }

        const rawRoles: any = tenantContext.roles;
        const roles: string[] = Array.isArray(rawRoles) ? rawRoles : [];
        const isManagerOrAdmin = roles.some(
            (r) => typeof r === "string" && ["superadmin", "admin", "manager"].includes(r.toLowerCase())
        );

        if (!isManagerOrAdmin) {
            return NextResponse.json(
                { error: "Forbidden: Only managers and admins can update the company logo" },
                { status: 403 }
            );
        }

        const formData = await req.formData();
        const file = formData.get("file") as File | null;

        if (!file) {
            return NextResponse.json({ error: "No file provided" }, { status: 400 });
        }

        // Validate MIME type
        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/svg+xml",
            "image/gif",
        ];
        if (!allowedTypes.includes(file.type)) {
            return NextResponse.json(
                { error: "Invalid file type. Please upload a JPG, PNG, WebP, SVG, or GIF image." },
                { status: 400 }
            );
        }

        // Max 5MB
        if (file.size > 5 * 1024 * 1024) {
            return NextResponse.json({ error: "Image size must be 5MB or less." }, { status: 400 });
        }

        const safeOriginalName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_");
        const fileName = `companies/${tenantContext.company_id}/${Date.now()}_${safeOriginalName}`;

        const arrayBuffer = await file.arrayBuffer();
        const buffer = new Uint8Array(arrayBuffer);

        let uploadError: any = null;
        let bucket = "company_logos";

        const { error: e1 } = await adminSupabase.storage
            .from(bucket)
            .upload(fileName, buffer, { contentType: file.type, upsert: true });

        if (e1) {
            // Fall back to project_photos if company_logos bucket encountered an issue
            bucket = "project_photos";
            const { error: e2 } = await adminSupabase.storage
                .from(bucket)
                .upload(fileName, buffer, { contentType: file.type, upsert: true });
            uploadError = e2;
        }

        if (uploadError) {
            return NextResponse.json({ error: `Storage upload failed: ${uploadError.message}` }, { status: 500 });
        }

        const { data: urlData } = adminSupabase.storage.from(bucket).getPublicUrl(fileName);
        const publicUrl = urlData.publicUrl;

        // Persist logo_url in companies table using admin client
        const { error: dbError } = await (adminSupabase.from("companies") as any)
            .update({
                logo_url: publicUrl,
                updated_at: new Date().toISOString(),
            })
            .eq("id", tenantContext.company_id);

        if (dbError) {
            console.warn("[upload/company-logo] Database update error (schema may need migration):", dbError.message);
        }

        return NextResponse.json({ success: true, url: publicUrl });
    } catch (err: any) {
        console.error("[upload/company-logo] Error:", err);
        return NextResponse.json({ error: err.message || "Upload failed" }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();

        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const tenantContext = await getTenantContext(supabase, user.id);
        if (!tenantContext?.company_id) {
            return NextResponse.json({ error: "No active company found" }, { status: 400 });
        }

        const rawRoles: any = tenantContext.roles;
        const roles: string[] = Array.isArray(rawRoles) ? rawRoles : [];
        const isManagerOrAdmin = roles.some(
            (r) => typeof r === "string" && ["superadmin", "admin", "manager"].includes(r.toLowerCase())
        );

        if (!isManagerOrAdmin) {
            return NextResponse.json(
                { error: "Forbidden: Only managers and admins can remove the company logo" },
                { status: 403 }
            );
        }

        // Clear logo_url in companies table
        const { error: dbError } = await (adminSupabase.from("companies") as any)
            .update({
                logo_url: null,
                updated_at: new Date().toISOString(),
            })
            .eq("id", tenantContext.company_id);

        if (dbError) {
            console.warn("[upload/company-logo] Error clearing logo_url:", dbError.message);
        }

        return NextResponse.json({ success: true });
    } catch (err: any) {
        console.error("[upload/company-logo] Error on DELETE:", err);
        return NextResponse.json({ error: err.message || "Removal failed" }, { status: 500 });
    }
}

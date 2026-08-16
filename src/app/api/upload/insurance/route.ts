import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { data: member } = await supabase
            .from('company_members')
            .select('company_id, roles')
            .eq('user_id', user.id)
            .eq('status', 'Active')
            .maybeSingle();

        if (!member) {
            return NextResponse.json({ error: "No active company membership found" }, { status: 403 });
        }

        const userRoles = Array.isArray(member.roles) ? (member.roles as any[]).map((r: any) => String(r).toLowerCase()) : [];
        const isAuthorized = userRoles.some((r: string) => ['superadmin', 'admin', 'manager', 'supervisor'].includes(r));
        if (!isAuthorized) {
            return NextResponse.json({ error: "Only managers and admins can manage company insurance" }, { status: 403 });
        }

        const formData = await req.formData();
        const file = formData.get("file") as File | null;
        const insuranceType = formData.get("insurance_type") as string;
        const expirationDate = formData.get("expiration_date") as string;
        const isSelfCertified = formData.get("is_self_certified") === "true";
        const isWcExempt = formData.get("is_wc_exempt") === "true";

        if (!insuranceType || !["General_Liability", "Workers_Compensation"].includes(insuranceType)) {
            return NextResponse.json({ error: "Valid insurance_type is required" }, { status: 400 });
        }

        let publicUrl: string | null = null;
        let finalExpirationDate = expirationDate;

        if (!(insuranceType === "Workers_Compensation" && isWcExempt)) {
            if (!file) {
                return NextResponse.json({ error: "Insurance PDF file is required" }, { status: 400 });
            }
            if (!expirationDate) {
                return NextResponse.json({ error: "Expiration date is required" }, { status: 400 });
            }

            const safeFileName = `${member.company_id}/${insuranceType}_${Date.now()}.pdf`;
            const arrayBuffer = await file.arrayBuffer();
            const buffer = new Uint8Array(arrayBuffer);

            // Attempt upload to insurance-docs bucket, fallback to documents if not found
            let uploadError: any = null;
            let bucket = "insurance-docs";

            const { error: e1 } = await adminSupabase.storage
                .from(bucket)
                .upload(safeFileName, buffer, { contentType: "application/pdf", upsert: true });

            if (e1) {
                bucket = "documents";
                const { error: e2 } = await adminSupabase.storage
                    .from(bucket)
                    .upload(safeFileName, buffer, { contentType: "application/pdf", upsert: true });
                uploadError = e2;
            }

            if (uploadError) {
                return NextResponse.json({ error: `Storage upload failed: ${uploadError.message}` }, { status: 500 });
            }

            const { data: urlData } = adminSupabase.storage.from(bucket).getPublicUrl(safeFileName);
            publicUrl = urlData.publicUrl;
        } else {
            finalExpirationDate = "2099-12-31";
        }

        // Deactivate existing active policies of this type for this company
        await adminSupabase
            .from('insurance_policies')
            .update({ is_active: false })
            .eq('company_id', member.company_id)
            .eq('insurance_type', insuranceType)
            .eq('is_active', true);

        // Insert newly active policy
        const { data: inserted, error: dbError } = await adminSupabase
            .from('insurance_policies')
            .insert({
                company_id: member.company_id,
                insurance_type: insuranceType,
                expiration_date: finalExpirationDate,
                document_url: publicUrl,
                is_active: true,
                is_self_certified_by_lender: (insuranceType === "Workers_Compensation" && isWcExempt) ? isSelfCertified : false,
            })
            .select()
            .single();

        if (dbError) {
            return NextResponse.json({ error: `Database insert failed: ${dbError.message}` }, { status: 500 });
        }

        return NextResponse.json({ success: true, policy: inserted });

    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Upload failed" }, { status: 500 });
    }
}

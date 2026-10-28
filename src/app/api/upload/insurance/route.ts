import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

async function evaluateAndSaveCompanyCompliance(companyId: string, adminSupabase: any) {
    const { data: activePolicies } = await adminSupabase
        .from('insurance_policies')
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true);

    let complianceStatus = 'pending';

    if (activePolicies && activePolicies.length > 0) {
        // Support canonical names and aliases
        const cgl = activePolicies.find((p: any) => 
            p.insurance_type === 'General_Liability' || 
            p.insurance_type === 'General Liability' || 
            p.insurance_type === 'CGL'
        );
        const wc = activePolicies.find((p: any) => 
            p.insurance_type === 'Workers_Compensation' || 
            p.insurance_type === 'Workers Compensation' || 
            p.insurance_type === "Workers' Compensation" || 
            p.insurance_type === 'Workers Comp' || 
            p.insurance_type === 'WC'
        );
        const auto = activePolicies.find((p: any) => 
            p.insurance_type === 'Automobile_Liability' || 
            p.insurance_type === 'Automobile Liability' || 
            p.insurance_type === 'Commercial_Auto' || 
            p.insurance_type === 'Commercial Auto' || 
            p.insurance_type === 'Auto_Liability' || 
            p.insurance_type === 'Auto'
        );

        if (!cgl || !wc || !auto) {
            complianceStatus = 'action_required'; // Missing one or more policies
        } else {
            const getDaysLeft = (dateStr: string) => {
                if (!dateStr) return 0;
                const cleanStr = dateStr.includes("T") ? dateStr.split("T")[0] : dateStr.trim();
                const parts = cleanStr.split("-");
                let expStart: number;
                if (parts.length === 3) {
                    const y = parseInt(parts[0], 10);
                    const m = parseInt(parts[1], 10) - 1;
                    const d = parseInt(parts[2], 10);
                    expStart = new Date(y, m, d).getTime();
                } else {
                    const parsed = new Date(dateStr);
                    expStart = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
                }
                const now = new Date();
                const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
                return Math.round((expStart - todayStart) / (1000 * 60 * 60 * 24));
            };
            
            const cglValid = cgl.expiration_date ? getDaysLeft(cgl.expiration_date) > 3 : false;
            const wcValid = wc.expiration_date ? getDaysLeft(wc.expiration_date) > 3 : false;
            const autoValid = auto.expiration_date ? getDaysLeft(auto.expiration_date) > 3 : false;

            if (!cglValid || !wcValid || !autoValid) {
                complianceStatus = 'action_required';
            } else {
                const cglAI = (cgl as any).additional_insured_type;
                const wcAEE = (wc as any).aee_coverage_type;

                // Explicit 'none' means action_required
                if (cglAI === 'none' || wcAEE === 'none') {
                    complianceStatus = 'action_required';
                } else if (cglAI === 'per_booking_fallback' || wcAEE === 'per_booking_fallback') {
                    complianceStatus = 'verified_restricted';
                } else {
                    // blanket, Blanket_AI, Full_AEE, or standard self-certified/verified active policy
                    complianceStatus = 'verified_unrestricted';
                }
            }
        }
    } else {
        complianceStatus = 'action_required';
    }

    // Update company compliance status
    await (adminSupabase
        .from('companies') as any)
        .update({ insurance_compliance_status: complianceStatus })
        .eq('id', companyId);

    return complianceStatus;
}

export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const member = await getTenantContext(supabase, user.id);

        if (!member) {
            return NextResponse.json({ error: "No active company membership found" }, { status: 403 });
        }

        const userRoles = Array.isArray(member.roles) ? (member.roles as any[]).map((r: any) => String(r).toLowerCase()) : [];
        const isAuthorized = userRoles.some((r: string) => ['superadmin', 'admin', 'manager'].includes(r));
        if (!isAuthorized) {
            return NextResponse.json({ error: "Only managers and admins can manage company insurance" }, { status: 403 });
        }

        const formData = await req.formData();
        const file = formData.get("file") as File | null;
        const insuranceType = formData.get("insurance_type") as string;
        const expirationDate = formData.get("expiration_date") as string;
        const isSelfCertified = formData.get("is_self_certified") === "true";

        // Shared new fields — Legal.md §5
        const carrierName = formData.get("carrier_name") as string | null;
        const policyNumber = formData.get("policy_number") as string | null;
        const blanketWaiver = formData.get("blanket_waiver_of_subrogation") === "true";

        // CGL-specific
        const perOccurrenceLimit = formData.get("per_occurrence_limit");
        const generalAggregateLimit = formData.get("general_aggregate_limit");
        const additionalInsuredType = formData.get("additional_insured_type") as string | null;

        // WC-specific
        const wcPart1Type = formData.get("wc_part1_type") as string | null;
        const wcPart2Limit = formData.get("wc_part2_employer_liability_limit");
        const wcPart3States = formData.get("wc_part3_other_states") as string | null;
        const wcSpecificStatesRaw = formData.get("wc_specific_states") as string | null;
        const wcSpecificStates = wcSpecificStatesRaw ? JSON.parse(wcSpecificStatesRaw) : null;
        const aeeCoverageType = formData.get("aee_coverage_type") as string | null;

        // Auto-specific
        const autoCoveredAutosRaw = formData.get("auto_covered_autos") as string | null;
        const autoCoveredAutos = autoCoveredAutosRaw ? JSON.parse(autoCoveredAutosRaw) : null;
        const autoCslLimit = formData.get("auto_csl_limit");
        const autoAdditionalInsured = formData.get("auto_additional_insured") === "true";

        const VALID_TYPES = ["General_Liability", "Workers_Compensation", "Automobile_Liability"];
        if (!insuranceType || !VALID_TYPES.includes(insuranceType)) {
            return NextResponse.json({ error: "Valid insurance_type is required (General_Liability, Workers_Compensation, or Automobile_Liability)" }, { status: 400 });
        }

        // Validate expiry > 3 days (Legal.md §5)
        if (expirationDate) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const daysLeft = Math.ceil((new Date(expirationDate).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
            if (daysLeft <= 3) {
                return NextResponse.json({ error: "Expiration date must be more than 3 days in the future" }, { status: 400 });
            }
        }

        let publicUrl: string | null = null;

        if (!file) {
            return NextResponse.json({ error: "Insurance certificate PDF file is required" }, { status: 400 });
        }

        if (!expirationDate) {
            return NextResponse.json({ error: "Expiration date is required" }, { status: 400 });
        }

        const safeFileName = `${member.company_id}/${insuranceType}_${Date.now()}.pdf`;
        const arrayBuffer = await file.arrayBuffer();
        const buffer = new Uint8Array(arrayBuffer);

            let bucket = "insurance-docs";
            const { error: e1 } = await adminSupabase.storage
                .from(bucket)
                .upload(safeFileName, buffer, { contentType: "application/pdf", upsert: true });

            if (e1) {
                bucket = "documents";
                const { error: e2 } = await adminSupabase.storage
                    .from(bucket)
                    .upload(safeFileName, buffer, { contentType: "application/pdf", upsert: true });
                if (e2) {
                    return NextResponse.json({ error: `Storage upload failed: ${e2.message}` }, { status: 500 });
                }
            }

            const { data: urlData } = adminSupabase.storage.from(bucket).getPublicUrl(safeFileName);
            publicUrl = urlData.publicUrl;

        // Deactivate existing active policies of this type for this company
        await adminSupabase
            .from('insurance_policies')
            .update({ is_active: false })
            .eq('company_id', member.company_id)
            .eq('insurance_type', insuranceType)
            .eq('is_active', true);

        // Build insert payload with type-specific fields
        const insertPayload: Record<string, any> = {
            company_id: member.company_id,
            insurance_type: insuranceType,
            expiration_date: expirationDate,
            document_url: publicUrl,
            is_active: true,
            is_self_certified_by_lender: isSelfCertified,
            carrier_name: carrierName || null,
            policy_number: policyNumber || null,
            blanket_waiver_of_subrogation: blanketWaiver,
        };

        if (insuranceType === "General_Liability") {
            insertPayload.per_occurrence_limit = perOccurrenceLimit ? parseFloat(perOccurrenceLimit as string) : null;
            insertPayload.general_aggregate_limit = generalAggregateLimit ? parseFloat(generalAggregateLimit as string) : null;
            insertPayload.additional_insured_type = additionalInsuredType || null;
        }

        if (insuranceType === "Workers_Compensation") {
            insertPayload.wc_part1_type = wcPart1Type || null;
            insertPayload.wc_part2_employer_liability_limit = wcPart2Limit ? parseFloat(wcPart2Limit as string) : null;
            insertPayload.wc_part3_other_states = wcPart3States || null;
            insertPayload.wc_specific_states = wcSpecificStates || null;
            insertPayload.aee_coverage_type = aeeCoverageType || null;
        }

        if (insuranceType === "Automobile_Liability") {
            insertPayload.auto_covered_autos = autoCoveredAutos || null;
            insertPayload.auto_csl_limit = autoCslLimit ? parseFloat(autoCslLimit as string) : null;
            insertPayload.auto_additional_insured = autoAdditionalInsured;
            if (additionalInsuredType) {
                insertPayload.additional_insured_type = additionalInsuredType;
            }
        }

        // Insert newly active policy
        const { data: inserted, error: dbError } = await (adminSupabase
            .from('insurance_policies') as any)
            .insert(insertPayload)
            .select()
            .single();

        if (dbError) {
            return NextResponse.json({ error: `Database insert failed: ${dbError.message}` }, { status: 500 });
        }

        // Evaluate and update company compliance status
        const complianceStatus = await evaluateAndSaveCompanyCompliance(member.company_id, adminSupabase);

        // Section 7.4: Secondary Approval Workflow Trigger
        // If this company has fallback bookings awaiting secondary insurance verification, notify lender admins/delegates
        try {
            const { data: pendingBookings } = await adminSupabase
                .from('bookings')
                .select(`
                    id,
                    lender_company_id,
                    start_date,
                    worker:users!bookings_worker_id_fkey(full_name),
                    lender_company:companies!bookings_lender_company_id_fkey(name, company_rep_delegation_id)
                `)
                .eq('borrower_company_id', member.company_id)
                .eq('insurance_status', 'Pending_Verification');

            for (const b of (pendingBookings || [])) {
                const lender = (b as any).lender_company;
                let recipientId: string | null = null;

                if (lender?.company_rep_delegation_id) {
                    const { data: delegate } = await adminSupabase
                        .from('company_members')
                        .select('user_id')
                        .eq('id', lender.company_rep_delegation_id)
                        .eq('status', 'Active')
                        .maybeSingle();
                    if (delegate) recipientId = delegate.user_id;
                }

                if (!recipientId) {
                    const { data: admins } = await adminSupabase
                        .from('company_members')
                        .select('user_id, roles')
                        .eq('company_id', b.lender_company_id)
                        .eq('status', 'Active');
                    const admin = (admins || []).find((a: any) =>
                        (a.roles as string[])?.map((r: string) => r.toLowerCase())
                            .some(r => ['admin', 'superadmin', 'manager'].includes(r))
                    );
                    if (admin) recipientId = admin.user_id;
                }

                if (recipientId) {
                    await adminSupabase.from('notifications').insert({
                        user_id: recipientId,
                        title: '📋 Secondary Insurance Verification Required',
                        message: `Borrower has uploaded required insurance documents for booking #${b.id.slice(0, 8)} (${(b as any).worker?.full_name || 'Worker'}, ${b.start_date}). Please verify and approve before the shift starts to permit clock-in.`,
                        type: 'info',
                        read: false,
                        action_url: '/app/bookings',
                    });
                }
            }
        } catch (notifErr) {
            console.error('[Insurance Upload] Failed to trigger secondary approval notifications:', notifErr);
        }
        // ------------------------------------------

        return NextResponse.json({ success: true, policy: inserted, compliance_status: complianceStatus });

    } catch (err: any) {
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

        const member = await getTenantContext(supabase, user.id);
        if (!member) {
            return NextResponse.json({ error: "No active company membership found" }, { status: 403 });
        }

        const userRoles = Array.isArray(member.roles) ? (member.roles as any[]).map((r: any) => String(r).toLowerCase()) : [];
        const isAuthorized = userRoles.some((r: string) => ['superadmin', 'admin', 'manager'].includes(r));
        if (!isAuthorized) {
            return NextResponse.json({ error: "Only managers and admins can delete company insurance" }, { status: 403 });
        }

        const { searchParams } = new URL(req.url);
        const policyId = searchParams.get("id");

        if (!policyId) {
            return NextResponse.json({ error: "Policy ID is required" }, { status: 400 });
        }

        // Verify policy belongs to tenant
        const { data: policy, error: fetchErr } = await adminSupabase
            .from('insurance_policies')
            .select('id, company_id')
            .eq('id', policyId)
            .eq('company_id', member.company_id)
            .maybeSingle();

        if (fetchErr || !policy) {
            return NextResponse.json({ error: "Policy not found or unauthorized" }, { status: 404 });
        }

        // Soft-delete by setting is_active = false
        const { error: updateErr } = await (adminSupabase
            .from('insurance_policies') as any)
            .update({ is_active: false })
            .eq('id', policyId);

        if (updateErr) {
            return NextResponse.json({ error: `Delete failed: ${updateErr.message}` }, { status: 500 });
        }

        // Recompute company compliance status
        const complianceStatus = await evaluateAndSaveCompanyCompliance(member.company_id, adminSupabase);

        return NextResponse.json({ success: true, compliance_status: complianceStatus });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Delete failed" }, { status: 500 });
    }
}

export async function PATCH(req: NextRequest) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const member = await getTenantContext(supabase, user.id);
        if (!member) {
            return NextResponse.json({ error: "No active company membership found" }, { status: 403 });
        }

        const userRoles = Array.isArray(member.roles) ? (member.roles as any[]).map((r: any) => String(r).toLowerCase()) : [];
        const isAuthorized = userRoles.some((r: string) => ['superadmin', 'admin', 'manager'].includes(r));
        if (!isAuthorized) {
            return NextResponse.json({ error: "Only managers and admins can edit company insurance" }, { status: 403 });
        }

        const contentType = req.headers.get("content-type") || "";
        let policyId: string | null = null;
        let updates: Record<string, any> = {};
        let file: File | null = null;

        if (contentType.includes("multipart/form-data")) {
            const formData = await req.formData();
            policyId = formData.get("policy_id") as string | null;
            file = formData.get("file") as File | null;
            
            const entries = Array.from(formData.entries());
            for (const [key, val] of entries) {
                if (key !== "policy_id" && key !== "file") {
                    if (key === "blanket_waiver_of_subrogation" || key === "auto_additional_insured") {
                        updates[key] = val === "true";
                    } else if (key === "per_occurrence_limit" || key === "general_aggregate_limit" || key === "wc_part2_employer_liability_limit" || key === "auto_csl_limit") {
                        updates[key] = val ? parseFloat(val as string) : null;
                    } else if (key === "wc_specific_states" || key === "auto_covered_autos") {
                        try { updates[key] = JSON.parse(val as string); } catch { updates[key] = []; }
                    } else {
                        updates[key] = val;
                    }
                }
            }
        } else {
            const body = await req.json();
            const { policy_id, ...rest } = body;
            policyId = policy_id;
            updates = rest;
        }

        if (!policyId) {
            return NextResponse.json({ error: "policy_id is required" }, { status: 400 });
        }

        // Verify policy belongs to tenant
        const { data: policy, error: fetchErr } = await adminSupabase
            .from('insurance_policies')
            .select('*')
            .eq('id', policyId)
            .eq('company_id', member.company_id)
            .maybeSingle();

        if (fetchErr || !policy) {
            return NextResponse.json({ error: "Policy not found or unauthorized" }, { status: 404 });
        }

        // Handle file replacement if provided
        if (file) {
            const safeFileName = `${member.company_id}/${policy.insurance_type}_${Date.now()}.pdf`;
            const arrayBuffer = await file.arrayBuffer();
            const buffer = new Uint8Array(arrayBuffer);

            let bucket = "insurance-docs";
            const { error: e1 } = await adminSupabase.storage
                .from(bucket)
                .upload(safeFileName, buffer, { contentType: "application/pdf", upsert: true });

            if (e1) {
                bucket = "documents";
                const { error: e2 } = await adminSupabase.storage
                    .from(bucket)
                    .upload(safeFileName, buffer, { contentType: "application/pdf", upsert: true });
                if (e2) {
                    return NextResponse.json({ error: `Storage upload failed: ${e2.message}` }, { status: 500 });
                }
            }

            const { data: urlData } = adminSupabase.storage.from(bucket).getPublicUrl(safeFileName);
            updates.document_url = urlData.publicUrl;
        }

        // Validate expiration date if updated
        if (updates.expiration_date) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const daysLeft = Math.ceil((new Date(updates.expiration_date).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
            if (daysLeft <= 3) {
                return NextResponse.json({ error: "Expiration date must be more than 3 days in the future" }, { status: 400 });
            }
        }

        const allowedKeys = [
            'carrier_name',
            'policy_number',
            'expiration_date',
            'blanket_waiver_of_subrogation',
            'per_occurrence_limit',
            'general_aggregate_limit',
            'additional_insured_type',
            'wc_part1_type',
            'wc_part2_employer_liability_limit',
            'wc_part3_other_states',
            'wc_specific_states',
            'aee_coverage_type',
            'auto_covered_autos',
            'auto_csl_limit',
            'auto_additional_insured',
            'is_self_certified_by_lender',
            'document_url',
        ];

        const safeUpdates: Record<string, any> = {};
        for (const key of allowedKeys) {
            if (updates[key] !== undefined) {
                safeUpdates[key] = updates[key];
            }
        }

        const { data: updated, error: updateErr } = await (adminSupabase
            .from('insurance_policies') as any)
            .update(safeUpdates)
            .eq('id', policyId)
            .select()
            .single();

        if (updateErr) {
            return NextResponse.json({ error: `Update failed: ${updateErr.message}` }, { status: 500 });
        }

        // Recompute company compliance status
        const complianceStatus = await evaluateAndSaveCompanyCompliance(member.company_id, adminSupabase);

        return NextResponse.json({ success: true, policy: updated, compliance_status: complianceStatus });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Update failed" }, { status: 500 });
    }
}

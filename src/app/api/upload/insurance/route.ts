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

        const member = await getTenantContext(supabase, user.id);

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

        if (file) {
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
        }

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

        // --- Legal.md §5 Compliance Evaluation ---
        // Fetch all active policies for the company to evaluate compliance
        const { data: activePolicies } = await adminSupabase
            .from('insurance_policies')
            .select('*')
            .eq('company_id', member.company_id)
            .eq('is_active', true);

        let complianceStatus = 'pending';
        
        if (activePolicies && activePolicies.length > 0) {
            const cgl = activePolicies.find(p => p.insurance_type === 'General_Liability');
            const wc = activePolicies.find(p => p.insurance_type === 'Workers_Compensation');
            const auto = activePolicies.find(p => p.insurance_type === 'Automobile_Liability');

            if (!cgl || !wc || !auto) {
                complianceStatus = 'action_required'; // Missing one or more policies
            } else {
                // Check expirations (must be > 3 days)
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                
                const getDaysLeft = (dateStr: string) => Math.ceil((new Date(dateStr).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                
                const cglValid = getDaysLeft(cgl.expiration_date) > 3;
                const wcValid = getDaysLeft(wc.expiration_date) > 3;
                const autoValid = getDaysLeft(auto.expiration_date) > 3;

                if (!cglValid || !wcValid || !autoValid) {
                    complianceStatus = 'action_required';
                } else {
                    const isBlanketAI = (cgl as any).additional_insured_type === 'blanket';
                    const isBlanketAEE = (wc as any).aee_coverage_type === 'blanket';
                    const isPerBookingAI = (cgl as any).additional_insured_type === 'per_booking_fallback';
                    const isPerBookingAEE = (wc as any).aee_coverage_type === 'per_booking_fallback';

                    if (isBlanketAI && isBlanketAEE) {
                        complianceStatus = 'verified_unrestricted';
                    } else if (isPerBookingAI || isPerBookingAEE) {
                        complianceStatus = 'verified_restricted';
                    } else {
                        // 'none' selected for either AI or AEE
                        complianceStatus = 'action_required';
                    }
                }
            }
        }

        // Update company compliance status
        await (adminSupabase
            .from('companies') as any)
            .update({ insurance_compliance_status: complianceStatus })
            .eq('id', member.company_id);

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

        return NextResponse.json({ success: true, policy: inserted });

    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Upload failed" }, { status: 500 });
    }
}

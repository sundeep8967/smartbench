"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { DEFAULT_SAME_DAY_SLA_TEXT, DEFAULT_LONG_TERM_SLA_TEXT, computeSignatureHash, computeDocumentHash } from "@/lib/services/agreements";

async function resolveTargetWorker(supabase: any, user: any, targetWorkerId?: string) {
    if (!targetWorkerId || targetWorkerId === user.id) {
        return user.id;
    }
    const tenantContext = await getTenantContext(supabase, user.id);
    if (!tenantContext) throw new Error("No active company");

    const userRoles: string[] = Array.isArray(tenantContext.roles)
        ? tenantContext.roles.map((r: any) => String(r).toLowerCase())
        : [];
    const isAuthorized = userRoles.some(r => ['superadmin', 'admin', 'manager', 'supervisor'].includes(r));
    if (!isAuthorized) throw new Error("Forbidden: insufficient permissions to edit employee");

    const { data: targetMember } = await supabase
        .from('company_members')
        .select('id')
        .eq('user_id', targetWorkerId)
        .eq('company_id', tenantContext.company_id)
        .maybeSingle();

    if (!targetMember) throw new Error("Target employee does not belong to your company");

    return targetWorkerId;
}

export async function getSameDaySlaTemplateAction() {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    const { data, error } = await (adminSupabase
        .from("agreement_templates" as any) as any)
        .select("id, agreement_key, display_name, body_text, version, available_variables, updated_at")
        .eq("agreement_key", "SD")
        .maybeSingle();

    if (error) {
        console.error("Error fetching SD template:", error);
    }

    const template: any = data || {
        id: "default-sd",
        agreement_key: "SD",
        display_name: "Same-Day Booking SLA",
        body_text: "",
        version: "1.0",
        available_variables: ["booking_id", "lender_company", "borrower_company"],
        updated_at: new Date().toISOString(),
    };

    // Fetch authenticated user's registered legal name for signature verification
    const { data: userRecord } = await (adminSupabase
        .from("users" as any) as any)
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle();

    const expectedSignerName = (userRecord?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || "").trim();

    return {
        ...template,
        expectedSignerName,
        body_text: template.body_text && template.body_text.trim().length > 0
            ? template.body_text
            : DEFAULT_SAME_DAY_SLA_TEXT,
    };
}

export async function getSameDaySlaStatusAction(targetUserId?: string, companyId?: string) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { workerAccepted: false, companyAccepted: false };

    const effectiveUserId = targetUserId || user.id;

    // Check worker acceptance
    const { data: workerLog } = await (adminSupabase
        .from("user_agreements" as any) as any)
        .select("id, timestamp, document_version, typed_name")
        .eq("user_id", effectiveUserId)
        .eq("agreement_type", "SLA_SameDay_Worker")
        .order("timestamp", { ascending: false })
        .limit(1)
        .maybeSingle();

    // Check company acceptance if companyId provided or from user's tenant context
    let effectiveCompanyId = companyId;
    if (!effectiveCompanyId) {
        const tenant = await getTenantContext(adminSupabase, effectiveUserId);
        effectiveCompanyId = tenant?.company_id;
    }

    let companyLog = null;
    let companySameDayOptIn = false;
    if (effectiveCompanyId) {
        const { data: compLog } = await (adminSupabase
            .from("user_agreements" as any) as any)
            .select("id, timestamp, document_version, typed_name")
            .eq("agreement_type", "SLA_SameDay_Company")
            .or(`company_id.eq.${effectiveCompanyId},user_id.eq.${effectiveUserId}`)
            .order("timestamp", { ascending: false })
            .limit(1)
            .maybeSingle();
        companyLog = compLog;

        const { data: companyRec } = await (adminSupabase
            .from("companies" as any) as any)
            .select("same_day_opt_in, updated_at")
            .eq("id", effectiveCompanyId)
            .maybeSingle();

        companySameDayOptIn = Boolean(companyRec?.same_day_opt_in);
    }

    return {
        workerAccepted: !!workerLog,
        workerAcceptedAt: workerLog?.timestamp || null,
        workerVersion: workerLog?.document_version || null,
        workerTypedName: workerLog?.typed_name || null,
        companyAccepted: companySameDayOptIn,
        companyAcceptedAt: companyLog?.timestamp || null,
        companyVersion: companyLog?.document_version || null,
        companyTypedName: companyLog?.typed_name || null,
    };
}

export async function acceptSameDaySlaAction(data: {
    typedName?: string;
    role: 'WORKER' | 'COMPANY';
    workerId?: string;
    companyId?: string;
}) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    // Resolve signer name from users table, metadata, or email
    const { data: userRecord } = await (adminSupabase
        .from("users" as any) as any)
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle();

    const expectedSignerName = (userRecord?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || user.email || "Authorized Signer").trim();
    const typedName = (data.typedName?.trim()) || expectedSignerName;

    // Validate that typed signature matches registered legal name if explicitly typed
    if (data.typedName && expectedSignerName) {
        const normalizedTyped = data.typedName.trim().toLowerCase().replace(/\s+/g, ' ');
        const normalizedExpected = expectedSignerName.toLowerCase().replace(/\s+/g, ' ');
        if (normalizedTyped !== normalizedExpected) {
            throw new Error(`The signature ("${data.typedName}") does not match your registered name ("${expectedSignerName}").`);
        }
    }

    // Get current template version
    const template = await getSameDaySlaTemplateAction();
    const agreementType = data.role === 'COMPANY' ? 'SLA_SameDay_Company' : 'SLA_SameDay_Worker';
    const timestamp = new Date().toISOString();

    const headerList = await headers();
    const ipAddress = headerList.get("x-forwarded-for") || headerList.get("x-real-ip") || "unknown";
    const userAgent = headerList.get("user-agent") || "unknown";

    let targetWorkerUserId = user.id;
    if (data.role === 'WORKER') {
        targetWorkerUserId = await resolveTargetWorker(supabase, user, data.workerId);
    }

    let targetCompanyId = data.companyId;
    if (data.role === 'COMPANY' && !targetCompanyId) {
        const tenant = await getTenantContext(supabase, user.id);
        targetCompanyId = tenant?.company_id;
    }

    const signatureHash = computeSignatureHash({
        userId: user.id,
        agreementType,
        documentVersion: template.version,
        typedName,
        timestamp,
    });

    const documentHash = computeDocumentHash(template.body_text);

    // Record formal acceptance in user_agreements
    const logPayload: any = {
        user_id: user.id,
        signer_email: user.email || null,          // WHO — email
        agreement_type: agreementType,
        document_version: template.version,
        document_hash: documentHash,               // WHAT — SHA-256 of exact text shown
        typed_name: typedName,
        signature_hash: signatureHash,
        signer_role: data.role,
        ip_address: ipAddress,
        user_agent: userAgent,
        timestamp: timestamp,
    };

    if (targetCompanyId) {
        logPayload.company_id = targetCompanyId;
    }

    const { error: insertError } = await (adminSupabase
        .from("user_agreements" as any) as any)
        .insert(logPayload);

    if (insertError) {
        console.error("Failed to record SLA acceptance in user_agreements:", insertError);
        throw new Error(`Failed to record agreement acceptance: ${insertError.message}`);
    }

    // Apply opt-in flag in database
    if (data.role === 'WORKER') {
        const { data: existingWp } = await adminSupabase
            .from("worker_profiles")
            .select("id")
            .eq("user_id", targetWorkerUserId)
            .maybeSingle();

        let workerUpdateErr;
        if (existingWp) {
            const res = await adminSupabase
                .from("worker_profiles")
                .update({ same_day_opt_in: true, updated_at: timestamp })
                .eq("user_id", targetWorkerUserId);
            workerUpdateErr = res.error;
        } else {
            const res = await adminSupabase
                .from("worker_profiles")
                .insert({ user_id: targetWorkerUserId, same_day_opt_in: true, updated_at: timestamp });
            workerUpdateErr = res.error;
        }

        if (workerUpdateErr) {
            console.error("Failed to set worker same_day_opt_in:", workerUpdateErr);
        }
    } else if (data.role === 'COMPANY' && targetCompanyId) {
        const { error: companyUpdateErr } = await adminSupabase
            .from("companies")
            .update({ same_day_opt_in: true, updated_at: timestamp })
            .eq("id", targetCompanyId);

        if (companyUpdateErr) {
            console.error("Failed to set company same_day_opt_in:", companyUpdateErr);
        }
    }

    revalidatePath("/app/profile");
    revalidatePath("/app/settings");
    revalidatePath("/app/marketplace");

    return {
        success: true,
        version: template.version,
        acceptedAt: timestamp,
        typedName,
    };
}

export async function getLongTermSlaTemplateAction() {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    const { data, error } = await (adminSupabase
        .from("agreement_templates" as any) as any)
        .select("id, agreement_key, display_name, body_text, version, available_variables, updated_at")
        .eq("agreement_key", "LT")
        .maybeSingle();

    if (error) {
        console.error("Error fetching LT template:", error);
    }

    const template: any = data || {
        id: "default-lt",
        agreement_key: "LT",
        display_name: "Long-Term Booking SLA",
        body_text: "",
        version: "1.0",
        available_variables: ["booking_id", "lender_company", "borrower_company"],
        updated_at: new Date().toISOString(),
    };

    // Fetch authenticated user's registered legal name for signature verification
    const { data: userRecord } = await (adminSupabase
        .from("users" as any) as any)
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle();

    const expectedSignerName = (userRecord?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || "").trim();

    return {
        ...template,
        expectedSignerName,
        body_text: template.body_text && template.body_text.trim().length > 0
            ? template.body_text
            : DEFAULT_LONG_TERM_SLA_TEXT,
    };
}

export async function getLongTermSlaStatusAction(targetUserId?: string, companyId?: string) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { workerAccepted: false, companyAccepted: false };

    const effectiveUserId = targetUserId || user.id;

    // Check worker acceptance
    const { data: workerLog } = await (adminSupabase
        .from("user_agreements" as any) as any)
        .select("id, timestamp, document_version, typed_name")
        .eq("user_id", effectiveUserId)
        .eq("agreement_type", "SLA_LongTerm_Worker")
        .order("timestamp", { ascending: false })
        .limit(1)
        .maybeSingle();

    // Check company acceptance if companyId provided or from user's tenant context
    let effectiveCompanyId = companyId;
    if (!effectiveCompanyId) {
        const tenant = await getTenantContext(adminSupabase, effectiveUserId);
        effectiveCompanyId = tenant?.company_id;
    }

    let companyLog = null;
    let companyRecallDays = 3;
    let companyLongTermOptIn = false;
    if (effectiveCompanyId) {
        const { data: compLog } = await (adminSupabase
            .from("user_agreements" as any) as any)
            .select("id, timestamp, document_version, typed_name")
            .eq("agreement_type", "SLA_LongTerm_Company")
            .or(`company_id.eq.${effectiveCompanyId},user_id.eq.${effectiveUserId}`)
            .order("timestamp", { ascending: false })
            .limit(1)
            .maybeSingle();
        companyLog = compLog;

        const { data: companyRec } = await (adminSupabase
            .from("companies" as any) as any)
            .select("recall_notice_days, long_term_opt_in, updated_at")
            .eq("id", effectiveCompanyId)
            .maybeSingle();

        if (companyRec) {
            companyRecallDays = Math.max(3, Number(companyRec.recall_notice_days) || 3);
            companyLongTermOptIn = Boolean(companyRec.long_term_opt_in);
        }
    }

    return {
        workerAccepted: !!workerLog,
        workerAcceptedAt: workerLog?.timestamp || null,
        workerVersion: workerLog?.document_version || null,
        workerTypedName: workerLog?.typed_name || null,
        companyAccepted: companyLongTermOptIn,
        companyAcceptedAt: companyLog?.timestamp || null,
        companyVersion: companyLog?.document_version || null,
        companyTypedName: companyLog?.typed_name || null,
        companyRecallDays,
    };
}

export async function acceptLongTermSlaAction(data: {
    typedName: string;
    role: 'WORKER' | 'COMPANY';
    workerId?: string;
    companyId?: string;
    recallNoticeDays?: number;
}) {
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    const typedName = data.typedName?.trim();
    if (!typedName) {
        throw new Error("Please type your full legal name to sign and accept the SLA.");
    }

    // Validate that typed signature matches registered legal name (no arbitrary gibberish)
    const { data: userRecord } = await (adminSupabase
        .from("users" as any) as any)
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle();

    const expectedSignerName = (userRecord?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || "").trim();
    if (expectedSignerName) {
        const normalizedTyped = typedName.toLowerCase().replace(/\s+/g, ' ');
        const normalizedExpected = expectedSignerName.toLowerCase().replace(/\s+/g, ' ');
        if (normalizedTyped !== normalizedExpected) {
            throw new Error(`The typed signature ("${typedName}") does not match your registered legal name ("${expectedSignerName}"). Please enter your exact registered full name to sign.`);
        }
    }

    // Get current template version
    const template = await getLongTermSlaTemplateAction();
    const agreementType = data.role === 'COMPANY' ? 'SLA_LongTerm_Company' : 'SLA_LongTerm_Worker';
    const timestamp = new Date().toISOString();

    const headerList = await headers();
    const ipAddress = headerList.get("x-forwarded-for") || headerList.get("x-real-ip") || "unknown";
    const userAgent = headerList.get("user-agent") || "unknown";

    let targetWorkerUserId = user.id;
    if (data.role === 'WORKER') {
        targetWorkerUserId = await resolveTargetWorker(supabase, user, data.workerId);
    }

    let targetCompanyId = data.companyId;
    if (data.role === 'COMPANY' && !targetCompanyId) {
        const tenant = await getTenantContext(supabase, user.id);
        targetCompanyId = tenant?.company_id;
    }

    const signatureHash = computeSignatureHash({
        userId: user.id,
        agreementType,
        documentVersion: template.version,
        typedName,
        timestamp,
    });

    const documentHash = computeDocumentHash(template.body_text);

    // Record formal acceptance in user_agreements
    const logPayload: any = {
        user_id: user.id,
        signer_email: user.email || null,          // WHO — email
        agreement_type: agreementType,
        document_version: template.version,
        document_hash: documentHash,               // WHAT — SHA-256 of exact text shown
        typed_name: typedName,
        signature_hash: signatureHash,
        signer_role: data.role,
        ip_address: ipAddress,
        user_agent: userAgent,
        timestamp: timestamp,
    };

    if (targetCompanyId) {
        logPayload.company_id = targetCompanyId;
    }

    const { error: insertError } = await (adminSupabase
        .from("user_agreements" as any) as any)
        .insert(logPayload);

    if (insertError) {
        console.error("Failed to record Long-Term SLA acceptance in user_agreements:", insertError);
        throw new Error(`Failed to record agreement acceptance: ${insertError.message}`);
    }

    // Apply opt-in flag and recall notice in database
    if (data.role === 'WORKER') {
        const { data: existingWp } = await adminSupabase
            .from("worker_profiles")
            .select("id")
            .eq("user_id", targetWorkerUserId)
            .maybeSingle();

        let workerUpdateErr;
        if (existingWp) {
            const res = await adminSupabase
                .from("worker_profiles")
                .update({ long_term_eligible: true, updated_at: timestamp })
                .eq("user_id", targetWorkerUserId);
            workerUpdateErr = res.error;
        } else {
            const res = await adminSupabase
                .from("worker_profiles")
                .insert({ user_id: targetWorkerUserId, long_term_eligible: true, updated_at: timestamp });
            workerUpdateErr = res.error;
        }

        if (workerUpdateErr) {
            console.error("Failed to set worker long_term_eligible:", workerUpdateErr);
        }
    } else if (data.role === 'COMPANY' && targetCompanyId) {
        const companyUpdates: Record<string, any> = {
            long_term_opt_in: true,
            updated_at: timestamp,
        };
        // Enforce minimum 3 days recall notice
        if (data.recallNoticeDays !== undefined) {
            const enforcedDays = Math.max(3, Number(data.recallNoticeDays) || 3);
            companyUpdates.recall_notice_days = enforcedDays;
            companyUpdates.long_term_recall_notice_days = enforcedDays;
        }

        const { error: companyUpdateErr } = await adminSupabase
            .from("companies")
            .update(companyUpdates)
            .eq("id", targetCompanyId);

        if (companyUpdateErr) {
            console.error("Failed to set company long_term_opt_in:", companyUpdateErr);
        }
    }

    revalidatePath("/app/profile");
    revalidatePath("/app/settings");
    revalidatePath("/app/marketplace");

    return {
        success: true,
        version: template.version,
        acceptedAt: timestamp,
        typedName,
    };
}

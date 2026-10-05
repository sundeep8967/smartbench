import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";
import { revalidatePath } from "next/cache";

export async function POST(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const body = await request.json();

        // Verify User is Admin
        const member = await getTenantContext(supabase, user.id);

        if (!member) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const roles = (member.roles as string[]).map(r => r.toLowerCase());
        if (!roles.includes("admin") && !roles.includes("superadmin")) {
            return NextResponse.json({ error: "Forbidden: Only company admins can modify company policies" }, { status: 403 });
        }

        // Validation (basic)
        if (!body.break_policy_type || !body.lunch_policy_type) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const updates: Record<string, any> = {
            updated_at: new Date().toISOString()
        };

        if (body.break_policy_type !== undefined) updates.break_policy_type = body.break_policy_type;
        if (body.break_duration_minutes !== undefined) updates.break_duration_minutes = body.break_duration_minutes;
        if (body.break_required_after_hours !== undefined) updates.break_required_after_hours = body.break_required_after_hours;
        if (body.break_policy_details !== undefined) updates.break_policy_details = body.break_policy_details;
        if (body.lunch_policy_type !== undefined) updates.lunch_policy_type = body.lunch_policy_type;
        if (body.lunch_duration_minutes !== undefined) updates.lunch_duration_minutes = body.lunch_duration_minutes;
        if (body.lunch_required_after_hours !== undefined) updates.lunch_required_after_hours = body.lunch_required_after_hours;
        if (body.ot_rate_type !== undefined) updates.ot_rate_type = body.ot_rate_type;
        if (body.ot_rule_daily !== undefined) updates.ot_rule_daily = body.ot_rule_daily;
        if (body.ot_rule_weekly !== undefined) updates.ot_rule_weekly = body.ot_rule_weekly;
        if (body.ot_rule_weekend !== undefined) updates.ot_rule_weekend = body.ot_rule_weekend;
        if (body.trial_policy !== undefined) updates.trial_policy = body.trial_policy;
        if (body.no_show_fee_hours !== undefined) {
            const rawHours = Number(body.no_show_fee_hours);
            if (isNaN(rawHours) || rawHours < 1 || rawHours > 8) {
                return NextResponse.json({ error: "No-Show Fee must be between 1 and 8 hours" }, { status: 400 });
            }
            updates.no_show_fee_hours = rawHours;
        }
        if (body.long_term_recall_notice_days !== undefined) {
            const rawNotice = parseInt(body.long_term_recall_notice_days, 10);
            if (isNaN(rawNotice) || rawNotice < 3) {
                return NextResponse.json({ error: "Recall notice cannot be less than 3 days" }, { status: 400 });
            }
            updates.long_term_recall_notice_days = rawNotice;
        }
        if (body.minimum_shift_length_hours !== undefined) updates.minimum_shift_length_hours = Number(body.minimum_shift_length_hours);
        // Legal.md §5: Insurance fallback policy toggle
        if (body.allow_fallback_borrower_extra_time !== undefined) updates.allow_fallback_borrower_extra_time = Boolean(body.allow_fallback_borrower_extra_time);
        if (body.acord_fallback_penalty_hours !== undefined) {
            const rawPenaltyHours = Number(body.acord_fallback_penalty_hours);
            if (isNaN(rawPenaltyHours) || rawPenaltyHours < 1 || rawPenaltyHours > 8) {
                return NextResponse.json({ error: "ACORD Certificate Penalty must be between 1 and 8 hours" }, { status: 400 });
            }
            updates.acord_fallback_penalty_hours = Math.round(rawPenaltyHours);
        }
        if (body.cancellation_tier_id !== undefined) updates.cancellation_tier_id = body.cancellation_tier_id;
        if (body.notification_hours_start !== undefined) updates.notification_hours_start = body.notification_hours_start;
        if (body.notification_hours_end !== undefined) updates.notification_hours_end = body.notification_hours_end;

        const adminSupabase = await createAdminClient();
        const targetCompanyId = body.companyId || member.company_id;
        
        let { error: updateError } = await adminSupabase
            .from("companies")
            .update(updates)
            .eq("id", targetCompanyId);

        // If the remote DB table schema hasn't received the migration yet, retry with base columns
        if (updateError && (updateError.message?.includes("cancellation_tier_id") || updateError.message?.includes("schema cache"))) {
            const fallbackUpdates = { ...updates };
            delete fallbackUpdates.cancellation_tier_id;
            delete fallbackUpdates.notification_hours_start;
            delete fallbackUpdates.notification_hours_end;

            const retryResult = await adminSupabase
                .from("companies")
                .update(fallbackUpdates)
                .eq("id", targetCompanyId);

            if (retryResult.error) {
                throw retryResult.error;
            }
            updateError = null;
        } else if (updateError) {
            throw updateError;
        }

        revalidatePath("/app/settings");
        return NextResponse.json({ success: true });


    } catch (error: any) {
        console.error("Error saving policies:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

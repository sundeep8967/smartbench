import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ bookingId: string }> }
) {
    const supabase = await createClient();
    const supabaseAdmin = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const { bookingId } = await context.params;
        if (!bookingId) {
            return NextResponse.json({ error: "Booking ID is required" }, { status: 400 });
        }

        // Fetch booking to verify user has rights (is lender member or the dispatched worker)
        const { data: booking, error: bookingErr } = await supabaseAdmin
            .from('bookings')
            .select(`
                id,
                borrower_company_id,
                lender_company_id,
                worker_id,
                borrower_company:companies!bookings_borrower_company_id_fkey(id, name, logo_url, address, city, state, zip_code)
            `)
            .eq('id', bookingId)
            .single();

        if (bookingErr || !booking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }

        // Verify membership in lender or is worker
        const isDispatchedWorker = booking.worker_id === user.id;
        const { data: membership } = await supabaseAdmin
            .from('company_members')
            .select('id, roles, status')
            .eq('user_id', user.id)
            .eq('company_id', booking.lender_company_id)
            .eq('status', 'Active')
            .maybeSingle();

        const isLenderMember = Boolean(membership);

        if (!isDispatchedWorker && !isLenderMember) {
            return NextResponse.json({ error: "Forbidden: Not authorized to view insurance for this booking" }, { status: 403 });
        }

        // Fetch active insurance policies for the BORROWER company
        const { data: rawPolicies, error: policiesErr } = await (supabaseAdmin
            .from('insurance_policies') as any)
            .select(`
                id,
                company_id,
                insurance_type,
                expiration_date,
                document_url,
                is_self_certified_by_lender,
                is_active,
                carrier_name,
                policy_number,
                blanket_waiver_of_subrogation,
                per_occurrence_limit,
                general_aggregate_limit,
                additional_insured_type,
                wc_part1_type,
                wc_part2_employer_liability_limit,
                wc_part3_other_states,
                wc_specific_states,
                aee_coverage_type,
                auto_covered_autos,
                auto_csl_limit,
                auto_additional_insured
            `)
            .eq('company_id', booking.borrower_company_id)
            .eq('is_active', true);

        if (policiesErr) {
            console.error("Error fetching borrower insurance policies:", policiesErr);
            return NextResponse.json({ error: policiesErr.message }, { status: 500 });
        }

        const policies: any[] = rawPolicies || [];

        // Generate signed URLs for document_url if present
        for (let i = 0; i < policies.length; i++) {
            if (policies[i].document_url && !policies[i].is_self_certified_by_lender) {
                let path = policies[i].document_url as string;
                if (path.includes('/object/public/insurance-docs/')) {
                    path = path.split('/object/public/insurance-docs/')[1];
                }
                const { data } = await supabaseAdmin.storage
                    .from('insurance-docs')
                    .createSignedUrl(path, 3600); // 1 hour expiry

                if (data?.signedUrl) {
                    policies[i].document_url = data.signedUrl;
                }
            }
        }

        return NextResponse.json({
            borrowerCompany: booking.borrower_company,
            policies
        });
    } catch (err: any) {
        console.error("Unhandled error in /api/bookings/[id]/insurance:", err);
        return NextResponse.json({ error: err.message || "Failed to fetch insurance" }, { status: 500 });
    }
}

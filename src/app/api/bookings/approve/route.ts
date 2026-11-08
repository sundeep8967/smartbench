import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import Stripe from "stripe";
import { computeArtMinutes, SlaConfig } from "@/lib/services/sla";
import { getStatutoryRider } from "@/lib/services/agreements";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2023-10-16' as any,
});

export async function POST(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const { bookingId, signatureRole } = await request.json();
        if (!bookingId) {
            return NextResponse.json({ error: "Booking ID is required" }, { status: 400 });
        }
        if (!signatureRole || (signatureRole !== 'LENDER_ADMIN' && signatureRole !== 'WORKER')) {
            return NextResponse.json({ error: "signatureRole (LENDER_ADMIN or WORKER) is required to separate signatures" }, { status: 400 });
        }

        // Fetch booking with lender company settings and project state
        const { data: booking, error: bookingErr } = await supabase
            .from('bookings')
            .select(`
                *,
                lender_company:companies!bookings_lender_company_id_fkey(
                    id, name, company_rep_delegation_id,
                    timezone, business_hours_start, business_hours_end, quiet_hours_start, quiet_hours_end
                ),
                projects(state)
            `)
            .eq('id', bookingId)
            .single();

        if (bookingErr || !booking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }

        const currentStatus = booking.status?.toLowerCase();
        const now = new Date();

        // Check SLA expiration: A pending booking past its SLA deadline cannot be approved
        const slaDeadline = (booking as any).sla_deadline_at;
        if (currentStatus === 'pending' && slaDeadline) {
            const deadlineTime = new Date(slaDeadline).getTime();
            if (now.getTime() >= deadlineTime) {
                // Defensive atomic cleanup: Cancel expired booking and release authorization hold
                const adminSupabase = await createAdminClient();
                await adminSupabase
                    .from('bookings')
                    .update({
                        status: 'Cancelled',
                        sla_timed_out: true,
                        updated_at: now.toISOString(),
                    })
                    .eq('id', booking.id);

                if (booking.stripe_payment_intent_id) {
                    try {
                        await stripe.paymentIntents.cancel(booking.stripe_payment_intent_id);
                    } catch {
                        // Ignore if already cancelled or released
                    }
                }

                const lenderCompany = (booking as any).lender_company;
                const formattedDeadline = new Date(slaDeadline).toLocaleTimeString('en-US', {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                    timeZone: lenderCompany?.timezone || 'America/Chicago',
                });

                return NextResponse.json(
                    { error: `The SLA approval deadline (${formattedDeadline}) for this booking has expired. The booking can no longer be approved.` },
                    { status: 400 }
                );
            }
        }

        // Issue 2 fix: Role-specific status gates
        if (signatureRole === 'LENDER_ADMIN') {
            // Lender Admin (Row 9) must act on a Pending booking
            if (currentStatus !== 'pending') {
                return NextResponse.json(
                    { error: currentStatus === 'confirmed' ? "Booking is already confirmed" : "Only Pending bookings can be approved by the Lender" },
                    { status: currentStatus === 'confirmed' ? 409 : 400 }
                );
            }
        } else if (signatureRole === 'WORKER') {
            // Worker (Row 10) can sign during Pending or Confirmed state as part of the 3-party agreement
            if (currentStatus !== 'pending' && currentStatus !== 'confirmed') {
                return NextResponse.json(
                    { error: "Booking is not in an active or pending state for dispatch acceptance" },
                    { status: 400 }
                );
            }
        }

        const lenderCompany = (booking as any).lender_company;

        // Verify authorization:
        // Allowed: active lender admin/manager/superadmin, OR the designated company representative.
        const { data: membership } = await supabase
            .from('company_members')
            .select('id, roles, status')
            .eq('user_id', user.id)
            .eq('company_id', booking.lender_company_id)
            .maybeSingle();

        const rolesArray = membership && membership.roles 
            ? (membership.roles as string[]).map(r => r.toLowerCase()) 
            : [];
        const isLenderAdmin = membership?.status === 'Active' &&
            (rolesArray.includes('admin') || rolesArray.includes('superadmin') || rolesArray.includes('manager'));

        // Check if caller is the designated company representative (Legal.md §4)
        const delegateId = lenderCompany?.company_rep_delegation_id;
        const isCompanyDelegate = Boolean(delegateId && membership?.id === delegateId);

        const isWorker = booking.worker_id === user.id;

        if (signatureRole === 'LENDER_ADMIN' && !isLenderAdmin && !isCompanyDelegate) {
            return NextResponse.json({ error: "Forbidden: Only active Lender Admins or the Designated Company Representative can approve bookings" }, { status: 403 });
        }
        if (signatureRole === 'WORKER' && !isWorker) {
            return NextResponse.json({ error: "Forbidden: Only the dispatched worker can sign the worker acceptance" }, { status: 403 });
        }

        // lending_approver_is_dispatched_worker flag (Legal.md §1 Row 9 Note)
        const lenderApproverIsDispatchedWorker = signatureRole === 'LENDER_ADMIN' && isWorker;

        const adminSupabase = await createAdminClient();

        // Check existing agreements to evaluate dual-acceptance
        const { data: existingAgreements } = await adminSupabase
            .from('user_agreements')
            .select('signer_role, agreement_type')
            .eq('booking_id', bookingId);

        const priorWorkerSigned = (existingAgreements || []).some(
            (a: any) => a.signer_role === 'WORKER' || a.signer_role === 'LENDER_ADMIN_DUAL_CAPACITY' || String(a.agreement_type || '').toLowerCase().includes('worker_acceptance')
        );
        const priorCompanySigned = Boolean((booking as any).coi_verified_at) || (existingAgreements || []).some(
            (a: any) => a.signer_role === 'LENDER_ADMIN' || a.signer_role === 'LENDER_ADMIN_COI' || a.signer_role === 'LENDER_ADMIN_DUAL_CAPACITY' || String(a.agreement_type || '').toLowerCase().includes('lender_approval')
        );

        const willBeWorkerSigned = priorWorkerSigned || signatureRole === 'WORKER' || lenderApproverIsDispatchedWorker;
        const willBeCompanySigned = priorCompanySigned || signatureRole === 'LENDER_ADMIN';
        const willBeFullyConfirmed = willBeWorkerSigned && willBeCompanySigned;

        // --- LENDER ADMIN PATH (Row 9): Verify insurance & update response stats ---
        if (signatureRole === 'LENDER_ADMIN') {
            // General Compliance: 3-Day Expiration Block on Booking Approval / Confirmation
            const { data: lenderPolicies } = await adminSupabase
                .from('insurance_policies')
                .select('insurance_type, expiration_date, is_self_certified_by_lender')
                .eq('company_id', booking.lender_company_id)
                .eq('is_active', true);

            const minValidDate = new Date();
            minValidDate.setDate(minValidDate.getDate() + 3);
            const minValidDateStr = minValidDate.toISOString().split('T')[0];

            const hasValidGL = lenderPolicies?.some(p =>
                (p.insurance_type === 'General Liability' || p.insurance_type === 'General_Liability') &&
                p.expiration_date > minValidDateStr
            );
            const hasValidWC = lenderPolicies?.some(p =>
                (p.insurance_type === 'Workers Compensation' || p.insurance_type === 'Workers_Compensation') &&
                (p.is_self_certified_by_lender || p.expiration_date > minValidDateStr)
            );
            const hasValidAuto = lenderPolicies?.some(p =>
                (p.insurance_type === 'Automobile Liability' || p.insurance_type === 'Automobile_Liability') &&
                p.expiration_date > minValidDateStr
            );

            if (!hasValidGL || !hasValidWC || !hasValidAuto) {
                return NextResponse.json({
                    error: "Cannot approve booking: Lender company must maintain active General Liability, Workers' Compensation, and Automobile Liability insurance policies valid for at least 3 days in the future."
                }, { status: 403 });
            }

            // Update worker avg_response_time_minutes + total_requests (Spec §4.1 — quiet-hours-aware)
            try {
                const createdAt = new Date(booking.created_at ?? Date.now());
                const lc = (booking as any).lender_company;
                const slaConfig: SlaConfig = {
                    businessHoursStart: lc?.business_hours_start?.slice(0,5) ?? '05:00',
                    businessHoursEnd:   lc?.business_hours_end?.slice(0,5)   ?? '16:00',
                    quietHoursStart:    lc?.quiet_hours_start?.slice(0,5)    ?? '20:00',
                    quietHoursEnd:      lc?.quiet_hours_end?.slice(0,5)      ?? '05:00',
                    timezone:           lc?.timezone ?? 'America/Chicago',
                };
                const responseMinutes = computeArtMinutes(slaConfig, createdAt, now);
                const { data: workerStats } = await (adminSupabase as any)
                    .from('worker_profiles')
                    .select('total_requests, avg_response_time_minutes')
                    .eq('user_id', booking.worker_id)
                    .maybeSingle();
                if (workerStats) {
                    const ws = workerStats as any;
                    const oldTotal = ws.total_requests || 0;
                    const oldAvg = ws.avg_response_time_minutes;
                    const newTotal = oldTotal + 1;
                    const newAvg = oldAvg != null
                        ? ((oldAvg * oldTotal) + responseMinutes) / newTotal
                        : responseMinutes;
                    await (adminSupabase.from('worker_profiles') as any).update({
                        total_requests: newTotal,
                        avg_response_time_minutes: newAvg.toFixed(1),
                    }).eq('user_id', booking.worker_id);
                }
            } catch (statsErr) {
                console.error('Failed to update worker response stats:', statsErr);
            }
        }

        // --- FULL CONFIRMATION & STRIPE CAPTURE (Only when BOTH Lender and Worker have approved) ---
        if (willBeFullyConfirmed) {
            if (booking.stripe_payment_intent_id) {
                try {
                    // Check all sibling bookings sharing this PaymentIntent
                    const { data: siblings } = await adminSupabase
                        .from('bookings')
                        .select('id, status, total_amount')
                        .eq('stripe_payment_intent_id', booking.stripe_payment_intent_id);

                    const siblingList = (siblings || []) as any[];
                    const hasPendingSiblings = siblingList.some(
                        (b: any) => b.id !== bookingId && b.status?.toLowerCase() === 'pending'
                    );

                    if (hasPendingSiblings) {
                        const approvedTotalCents = siblingList
                            .filter((b: any) => b.id === bookingId || b.status?.toLowerCase() === 'confirmed' || b.status?.toLowerCase() === 'active')
                            .reduce((sum: number, b: any) => sum + (Number(b.total_amount) || 0), 0);

                        if (approvedTotalCents > 0) {
                            await stripe.paymentIntents.capture(booking.stripe_payment_intent_id, {
                                amount_to_capture: approvedTotalCents,
                            });
                        }
                    } else {
                        await stripe.paymentIntents.capture(booking.stripe_payment_intent_id);
                    }
                } catch (stripeErr: any) {
                    if (!stripeErr.message?.includes('already captured')) {
                        console.error("Stripe capture error:", stripeErr);
                        return NextResponse.json({ error: `Failed to capture payment: ${stripeErr.message}` }, { status: 400 });
                    }
                }
            }

            // Confirm booking
            const { error: updateErr } = await adminSupabase
                .from('bookings')
                .update({ status: 'Confirmed', updated_at: now.toISOString() })
                .eq('id', bookingId);
            if (updateErr) throw updateErr;
        } else {
            // Partial approval: Touch updated_at but leave status as Pending so SLA and Financials stay consistent
            await adminSupabase
                .from('bookings')
                .update({ updated_at: now.toISOString() })
                .eq('id', bookingId);
        }

        // --- Legal.md §1 Matrix: Rows 9 and 10 (Approvals) ---
        const ipAddress = request.headers.get("x-forwarded-for") || (request as any).ip || "unknown";
        const userAgent = request.headers.get("user-agent") || "unknown";
        const agreementLogs: {
            user_id: string;
            agreement_type: string;
            ip_address: string;
            user_agent: string;
            booking_id: string;
            company_id?: string;
            signer_role?: string;
            signature_hash?: string;
            document_version?: string;
            designee_name?: string;
        }[] = [];

        // Determine state-specific addendum prefix (Danek vs Seaman)
        const projState = (booking as any).projects?.state;
        const statutory = getStatutoryRider(projState);
        const swoPrefix = statutory.stateCode === 'MN' ? 'SWO_MN_Danek' : statutory.stateCode === 'WI' ? 'SWO_WI_Seaman' : 'SWO';

        if (signatureRole === 'LENDER_ADMIN' && (isLenderAdmin || isCompanyDelegate)) {
            // Row 9: Lending Company Approval — full commercial SWO accepted
            agreementLogs.push({
                user_id: user.id,
                agreement_type: `${swoPrefix}_Lender_Approval_Booking_${bookingId}`,
                ip_address: ipAddress,
                user_agent: userAgent,
                booking_id: bookingId,
                company_id: booking.lender_company_id,
                signer_role: lenderApproverIsDispatchedWorker ? 'LENDER_ADMIN_DUAL_CAPACITY' : 'LENDER_ADMIN',
                signature_hash: Buffer.from(`${user.id}:${bookingId}:LENDER_ADMIN:${Date.now()}`).toString('base64'),
                document_version: swoPrefix,
            });

            if (lenderApproverIsDispatchedWorker) {
                // Row 10: Worker Dispatch Acceptance automatically captured under dual capacity
                agreementLogs.push({
                    user_id: user.id,
                    agreement_type: `${swoPrefix}_Worker_Acceptance_Booking_${bookingId}`,
                    ip_address: ipAddress,
                    user_agent: userAgent,
                    booking_id: bookingId,
                    company_id: booking.lender_company_id,
                    signer_role: 'WORKER',
                    signature_hash: Buffer.from(`${user.id}:${bookingId}:WORKER:${Date.now()}`).toString('base64'),
                    document_version: swoPrefix,
                });
            }
        }
        
        if (signatureRole === 'WORKER' && isWorker) {
            // Row 10: Worker Dispatch Acceptance — operational-only subset (NO financial data)
            agreementLogs.push({
                user_id: user.id,
                agreement_type: `${swoPrefix}_Worker_Acceptance_Booking_${bookingId}`,
                ip_address: ipAddress,
                user_agent: userAgent,
                booking_id: bookingId,
                company_id: booking.lender_company_id,
                signer_role: 'WORKER',
                signature_hash: Buffer.from(`${user.id}:${bookingId}:WORKER:${Date.now()}`).toString('base64'),
                document_version: swoPrefix,
            });

            // Row 3: Worker's first dispatch to a new Borrowing Company
            // Reaffirms WToU §2A Special Employer clause (once per Lender→Worker→Borrower relationship)
            const { data: priorBookings } = await (adminSupabase
                .from('bookings') as any)
                .select('id')
                .eq('worker_id', user.id)
                .eq('borrower_company_id', booking.borrower_company_id)
                .in('status', ['Confirmed', 'Active', 'Completed'])
                .neq('id', bookingId)
                .limit(1);

            if (!priorBookings || priorBookings.length === 0) {
                agreementLogs.push({
                    user_id: user.id,
                    agreement_type: `WToU_Special_Employer_Reaffirmation_Borrower_${booking.borrower_company_id}`,
                    ip_address: ipAddress,
                    user_agent: userAgent,
                    booking_id: bookingId,
                    company_id: booking.lender_company_id,
                    signer_role: 'WORKER_REAFFIRMATION',
                    signature_hash: Buffer.from(`${user.id}:${bookingId}:REAFFIRMATION:${Date.now()}`).toString('base64'),
                });
            }
        }

        if (agreementLogs.length > 0) {
            const { error: logErr } = await adminSupabase.from('user_agreements').insert(agreementLogs);
            if (logErr) console.error("Failed to log Legal.md agreements:", logErr);
        }

        // Insert Audit Log (only for Lender Admin approval — that's the Confirmed state transition)
        if (signatureRole === 'LENDER_ADMIN') {
            // @ts-ignore: audit_logs might not be in database.types.ts yet
            await adminSupabase.from('audit_logs').insert({
                user_id: user.id,
                action: 'BOOKING_LENDER_APPROVED',
                entity_type: 'booking',
                entity_id: bookingId,
                details: { previous_status: 'Pending', new_status: 'Confirmed' }
            });

            // Notify Borrower Company Admins
            try {
                const { data: lenderCompanyData } = await adminSupabase
                    .from('companies')
                    .select('name')
                    .eq('id', booking.lender_company_id)
                    .maybeSingle();

                const { data: borrowerAdmins } = await adminSupabase
                    .from('company_members')
                    .select('user_id, roles')
                    .eq('company_id', booking.borrower_company_id)
                    .eq('status', 'Active');

                const admins = (borrowerAdmins || []).filter(
                    (m: any) => (m.roles as string[]).map((r: string) => r.toLowerCase()).includes('admin')
                );

                for (const admin of admins) {
                    await adminSupabase.from('notifications').insert({
                        user_id: admin.user_id,
                        title: 'Booking Approved! ✅',
                        message: `${lenderCompanyData?.name || 'The lending company'} has approved your booking request.`,
                        type: 'success',
                        read: false,
                        action_url: '/app/bookings'
                    });
                }
            } catch (notifErr) {
                console.error('Failed to send booking approval notification:', notifErr);
            }
        }

        return NextResponse.json({ success: true, bookingId });
    } catch (error: any) {
        console.error("Booking approval error:", error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}

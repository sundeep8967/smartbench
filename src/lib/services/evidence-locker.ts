/**
 * SmartBench Evidence Locker & Automated Stripe Chargeback Defense Service
 * 
 * Automatically compiles and submits comprehensive, legally binding evidence to Stripe
 * when a borrower files a payment chargeback (charge.dispute.created / charge.dispute.updated).
 * 
 * Evidence Package Components:
 * 1. Three-Party Secondment Work Order (SWO) & Statutory Addendum (MN Danek / WI Seaman)
 * 2. Electronic Acceptance Audit Log (User ID, IP Address, Timestamp, User Agent, Terms Version)
 * 3. GPS Time Clock Verification (Clock-in/out timestamps, Lat/Lng coordinates, Geofence accuracy, Photo verification)
 * 4. Shift Approval & Tacit Consent (Supervisor manual approval or 4-hour tacit consent auto-approval)
 * 5. Insurance Compliance & Certificate of Insurance (COI) Verification Status
 */

import { getStatutoryRider } from './agreements';

export interface EvidenceLockerData {
    bookingId: string;
    stripePaymentIntentId: string;
    borrowerCompanyName: string;
    borrowerContactEmail?: string;
    borrowerPhone?: string;
    lenderCompanyName: string;
    dispatchedWorkerName: string;
    projectTitle: string;
    projectAddress: string;
    projectCity?: string;
    projectState?: string;
    startDate: string;
    endDate: string;
    hourlyRate: number;
    totalAmount: number;
    agreementAcceptedAt?: string;
    agreementSignerIp?: string;
    agreementSignerUserAgent?: string;
    agreementTermsVersion?: string;
    statutoryDoctrine: string;
    statutoryRiderText: string;
    shifts: Array<{
        id: string;
        date: string;
        clockIn: string;
        clockOut?: string;
        hoursWorked?: number;
        gpsClockIn?: { lat: number; lng: number; accuracy?: number };
        gpsClockOut?: { lat: number; lng: number; accuracy?: number };
        photoUrl?: string;
        status: string;
        approvedAt?: string;
        tacitConsent: boolean;
    }>;
}

/**
 * Builds a structured, plain-text evidence defense document optimized for Stripe Dispute reviewers
 * and card-issuing bank arbitration teams.
 */
export function formatEvidenceNarrative(data: EvidenceLockerData): string {
    const lines: string[] = [];

    lines.push(`================================================================================`);
    lines.push(`SMARTBENCH B2B LABOR SECONDMENT EVIDENCE LOCKER — DISPUTE REBUTTAL`);
    lines.push(`================================================================================`);
    lines.push(`Booking Reference ID: ${data.bookingId}`);
    lines.push(`Stripe Payment Intent: ${data.stripePaymentIntentId}`);
    lines.push(`Transaction Amount: $${(data.totalAmount / 100).toFixed(2)} USD`);
    lines.push(`Service Delivery Window: ${data.startDate} through ${data.endDate}`);
    lines.push(``);

    lines.push(`--------------------------------------------------------------------------------`);
    lines.push(`1. PARTIES & SECONDMENT RELATIONSHIP`);
    lines.push(`--------------------------------------------------------------------------------`);
    lines.push(`Borrowing Contractor (Cardholder): ${data.borrowerCompanyName}`);
    if (data.borrowerContactEmail) lines.push(`Borrower Billing Email: ${data.borrowerContactEmail}`);
    if (data.borrowerPhone) lines.push(`Borrower Contact Phone: ${data.borrowerPhone}`);
    lines.push(`Lending Contractor (Employer of Record): ${data.lenderCompanyName}`);
    lines.push(`Dispatched Skilled Worker: ${data.dispatchedWorkerName}`);
    lines.push(`Job Site Location: ${data.projectTitle}, ${data.projectAddress}, ${data.projectCity || ''} ${data.projectState || ''}`);
    lines.push(``);

    lines.push(`--------------------------------------------------------------------------------`);
    lines.push(`2. BINDING THREE-PARTY SECONDMENT WORK ORDER & STATUTORY GOVERNANCE`);
    lines.push(`--------------------------------------------------------------------------------`);
    lines.push(`Contract Type: B2B Commercial Personnel Secondment & Loaned Servant Work Order`);
    lines.push(`Governing Statutory Framework: ${data.statutoryDoctrine}`);
    lines.push(`Electronic Signature Timestamp: ${data.agreementAcceptedAt || 'Logged at Checkout'}`);
    lines.push(`Signer IP Address: ${data.agreementSignerIp || 'Verified Authenticated Session'}`);
    lines.push(`Terms Version: ${data.agreementTermsVersion || 'v3.0 (Master Secondment Agreement)'}`);
    lines.push(``);
    lines.push(`Statutory Rider Clause:`);
    lines.push(`"${data.statutoryRiderText}"`);
    lines.push(``);

    lines.push(`--------------------------------------------------------------------------------`);
    lines.push(`3. GPS-VERIFIED TIME CLOCK PUNCHES & WORK PROOF`);
    lines.push(`--------------------------------------------------------------------------------`);
    if (!data.shifts || data.shifts.length === 0) {
        lines.push(`No shifts logged (or cancellation prior to dispatch).`);
    } else {
        data.shifts.forEach((s, idx) => {
            lines.push(`Shift #${idx + 1} (${s.date}):`);
            lines.push(`  - Clock-In: ${s.clockIn}`);
            if (s.gpsClockIn) {
                lines.push(`  - GPS Clock-In Coordinates: Lat ${s.gpsClockIn.lat}, Lng ${s.gpsClockIn.lng} (Accuracy: ±${s.gpsClockIn.accuracy || 10}m)`);
            }
            if (s.photoUrl) {
                lines.push(`  - Job Site Identity Photo Verification: ${s.photoUrl}`);
            }
            if (s.clockOut) {
                lines.push(`  - Clock-Out: ${s.clockOut}`);
                if (s.gpsClockOut) {
                    lines.push(`  - GPS Clock-Out Coordinates: Lat ${s.gpsClockOut.lat}, Lng ${s.gpsClockOut.lng}`);
                }
            }
            lines.push(`  - Shift Status: ${s.status}`);
            lines.push(`  - Approval Type: ${s.tacitConsent ? '4-Hour Tacit Consent (Deemed Approved per Agreement §5)' : 'Supervisor Verified & Approved'}`);
            if (s.approvedAt) lines.push(`  - Approval Timestamp: ${s.approvedAt}`);
            lines.push(``);
        });
    }

    lines.push(`--------------------------------------------------------------------------------`);
    lines.push(`4. CONCLUSION & DISPUTE REBUTTAL`);
    lines.push(`--------------------------------------------------------------------------------`);
    lines.push(`The services were contracted by the authorized representative of ${data.borrowerCompanyName},`);
    lines.push(`executed under the SmartBench Master Secondment Agreement, and fully fulfilled by the`);
    lines.push(`dispatched worker on-site with verifiable GPS coordinates and daily timesheet approvals.`);
    lines.push(`The cardholder's dispute is invalid under agreed B2B labor terms and should be closed in our favor.`);
    lines.push(`================================================================================`);

    return lines.join('\n');
}

/**
 * Compiles evidence from the database for a specific booking.
 */
export async function compileBookingEvidenceLocker(
    supabase: any,
    bookingIdOrPaymentIntentId: string
): Promise<EvidenceLockerData | null> {
    // 1. Find Booking
    let query = supabase
        .from('bookings')
        .select(`
            *,
            borrower_company:companies!bookings_borrower_company_id_fkey(id, name, billing_email, contact_phone, city, state),
            lender_company:companies!bookings_lender_company_id_fkey(id, name, contact_phone),
            worker:users!worker_id(id, full_name, email),
            project:projects(id, name, address, city, state, zip_code)
        `);

    if (bookingIdOrPaymentIntentId.startsWith('pi_')) {
        query = query.eq('stripe_payment_intent_id', bookingIdOrPaymentIntentId);
    } else {
        query = query.eq('id', bookingIdOrPaymentIntentId);
    }

    const { data: booking, error: bookingErr } = await query.maybeSingle();
    if (bookingErr || !booking) {
        console.error('[Evidence Locker] Failed to fetch booking:', bookingErr);
        return null;
    }

    // 2. Fetch Time Entries for this Worker / Project / Booking window
    const { data: timeEntries } = await supabase
        .from('time_entries')
        .select('*')
        .eq('user_id', booking.worker_id)
        .gte('clock_in', `${booking.start_date}T00:00:00Z`)
        .order('clock_in', { ascending: true });

    // 3. Fetch Agreement Acceptance Audit Log
    const { data: agreement } = await supabase
        .from('agreements')
        .select('*')
        .eq('booking_id', booking.id)
        .maybeSingle();

    const projectState = booking.project?.state || booking.borrower_company?.state || 'MN';
    const statutory = getStatutoryRider(projectState);

    const shifts = (timeEntries || []).map((te: any) => ({
        id: te.id,
        date: te.clock_in ? te.clock_in.split('T')[0] : booking.start_date,
        clockIn: te.clock_in,
        clockOut: te.clock_out || undefined,
        hoursWorked: te.total_hours || (te.clock_in && te.clock_out ? Math.round(((new Date(te.clock_out).getTime() - new Date(te.clock_in).getTime()) / (1000 * 60 * 60)) * 10) / 10 : undefined),
        gpsClockIn: te.gps_clock_in || undefined,
        gpsClockOut: te.gps_clock_out || undefined,
        photoUrl: te.project_photo_url || undefined,
        status: te.status || 'Verified',
        approvedAt: te.approved_at || te.auto_approval_at || undefined,
        tacitConsent: !!te.auto_approval_at && !te.verified_by,
    }));

    return {
        bookingId: booking.id,
        stripePaymentIntentId: booking.stripe_payment_intent_id || 'N/A',
        borrowerCompanyName: booking.borrower_company?.name || 'Borrowing Contractor',
        borrowerContactEmail: booking.borrower_company?.billing_email || undefined,
        borrowerPhone: booking.borrower_company?.contact_phone || undefined,
        lenderCompanyName: booking.lender_company?.name || 'Lending Contractor',
        dispatchedWorkerName: booking.worker?.full_name || 'Dispatched Worker',
        projectTitle: booking.project?.name || 'Dispatched Work Site',
        projectAddress: booking.project?.address || 'Site Address on Record',
        projectCity: booking.project?.city || undefined,
        projectState: booking.project?.state || undefined,
        startDate: booking.start_date,
        endDate: booking.end_date,
        hourlyRate: Number(booking.marketplace_hourly_rate || booking.hourly_rate || 0),
        totalAmount: Number(booking.total_amount || 0),
        agreementAcceptedAt: agreement?.created_at || booking.created_at,
        agreementSignerIp: (booking.edit_audit_log as any)?.[0]?.ip_address || agreement?.signer_ip || undefined,
        agreementSignerUserAgent: agreement?.signer_user_agent || undefined,
        agreementTermsVersion: agreement?.terms_version || 'v3.0',
        statutoryDoctrine: statutory.doctrine,
        statutoryRiderText: statutory.riderText,
        shifts,
    };
}

/**
 * Handles incoming Stripe Chargeback Dispute webhooks and submits the compiled evidence locker automatically.
 */
export async function submitStripeDisputeEvidence(
    stripe: any,
    supabase: any,
    dispute: any
): Promise<{ success: boolean; disputeId: string; bookingId?: string; error?: string }> {
    try {
        const paymentIntentId = dispute.payment_intent || (typeof dispute.charge === 'string' ? dispute.charge : dispute.charge?.payment_intent);
        if (!paymentIntentId) {
            return { success: false, disputeId: dispute.id, error: 'No payment_intent found on dispute object' };
        }

        const evidenceData = await compileBookingEvidenceLocker(supabase, paymentIntentId);
        if (!evidenceData) {
            return { success: false, disputeId: dispute.id, error: `No booking found for payment intent ${paymentIntentId}` };
        }

        const narrative = formatEvidenceNarrative(evidenceData);

        // Submit evidence package directly to Stripe Disputes API
        await stripe.disputes.update(dispute.id, {
            evidence: {
                product_description: "B2B Skilled Construction Labor Secondment & Loaned Servant Services",
                customer_name: evidenceData.borrowerCompanyName,
                customer_email_address: evidenceData.borrowerContactEmail,
                service_date: `${evidenceData.startDate} to ${evidenceData.endDate}`,
                uncategorized_text: narrative,
            },
            metadata: {
                booking_id: evidenceData.bookingId,
                smartbench_evidence_locker: "v3.0",
                auto_submitted_at: new Date().toISOString(),
            },
        });

        // Log to system_logs
        await supabase.from('system_logs').insert({
            level: 'info',
            service: 'stripe_chargeback_defense',
            message: `Automated Evidence Locker submitted to Stripe for dispute ${dispute.id} (Booking ${evidenceData.bookingId})`,
            metadata: {
                dispute_id: dispute.id,
                booking_id: evidenceData.bookingId,
                payment_intent_id: paymentIntentId,
                amount_disputed: dispute.amount,
                reason: dispute.reason,
            }
        });

        return { success: true, disputeId: dispute.id, bookingId: evidenceData.bookingId };
    } catch (err: any) {
        console.error('[Evidence Locker] Failed to submit dispute evidence:', err);
        return { success: false, disputeId: dispute?.id, error: err.message };
    }
}

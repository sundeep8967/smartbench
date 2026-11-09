import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export const dynamic = 'force-dynamic';

function getCheckinDateStr(d: Date = new Date()) {
    return d.toISOString().split('T')[0];
}

/**
 * POST /api/worker/early-start
 * Handles two actions:
 * 1. action='request' (Supervisor initiates "Start Shift Early")
 * 2. action='accept'  (Worker accepts "Start Shift Early", immediately creating/activating the shift in State D)
 */
export async function POST(request: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const member = await getTenantContext(supabase, user.id);
        if (!member) {
            return NextResponse.json({ error: "No active company" }, { status: 403 });
        }

        const body = await request.json().catch(() => ({}));
        const { booking_id, action } = body;

        if (!booking_id) {
            return NextResponse.json({ error: "booking_id is required" }, { status: 400 });
        }

        const adminSupabase = await createAdminClient();
        const todayDateStr = getCheckinDateStr();

        const { data: booking, error: bErr } = await (adminSupabase
            .from('bookings' as any) as any)
            .select('id, worker_id, project_id, borrower_company_id, lender_company_id, shift_start_time, status')
            .eq('id', booking_id)
            .single();

        if (bErr || !booking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }

        const ipAddress = request.headers.get("x-forwarded-for") || "unknown";
        const userAgent = request.headers.get("user-agent") || "unknown";

        // ── Action 1: Supervisor Requests Early Start ──
        if (action === 'request') {
            const memberRoles: string[] = Array.isArray((member as any).roles) ? (member as any).roles : [];
            const rolesLower = memberRoles.map(r => r.toLowerCase());
            const isSupervisorOrAdmin = rolesLower.some(r => ['supervisor', 'admin', 'superadmin', 'manager'].includes(r));

            if (!isSupervisorOrAdmin) {
                return NextResponse.json({ error: "Only supervisors or managers can request early shift start" }, { status: 403 });
            }

            const agreementType = `Early_Start_Request_${todayDateStr}`;

            const metadata = {
                requested_by_user_id: user.id,
                requested_at: new Date().toISOString(),
                booking_id: booking.id,
            };

            const { data, error } = await (adminSupabase.from('user_agreements' as any) as any).insert({
                user_id: user.id,
                company_id: member.company_id,
                booking_id: booking.id,
                agreement_type: agreementType,
                signer_role: 'SUPERVISOR_EARLY_START',
                ip_address: ipAddress,
                user_agent: userAgent,
                signature_hash: Buffer.from(JSON.stringify(metadata)).toString('base64'),
            }).select().single();

            if (error) {
                return NextResponse.json({ error: error.message }, { status: 500 });
            }

            return NextResponse.json({
                success: true,
                requested_at: metadata.requested_at,
                record_id: data.id,
            });
        }

        // ── Action 2: Worker Accepts Early Start ──
        if (action === 'accept') {
            if (booking.worker_id !== user.id) {
                return NextResponse.json({ error: "Only the assigned worker can accept early start" }, { status: 403 });
            }

            const agreementType = `Early_Start_Accept_${todayDateStr}`;
            const nowIso = new Date().toISOString();

            // 1. Fetch checkin photo if available
            const checkinAgreementType = `Worker_On_Site_Checkin_${todayDateStr}`;
            const { data: checkinAg } = await (adminSupabase
                .from('user_agreements' as any) as any)
                .select('signature_hash')
                .eq('user_id', user.id)
                .eq('booking_id', booking.id)
                .eq('agreement_type', checkinAgreementType)
                .order('timestamp', { ascending: false })
                .limit(1)
                .maybeSingle();

            let photoUrl = null;
            let gps = null;
            if (checkinAg?.signature_hash) {
                try {
                    const parsed = JSON.parse(Buffer.from(checkinAg.signature_hash, 'base64').toString('utf8'));
                    photoUrl = parsed.photo_url || null;
                    gps = parsed.gps || null;
                } catch {
                    // Ignore parsing error
                }
            }

            // 2. Check no existing active shift
            const { data: existingActive } = await adminSupabase
                .from('time_entries')
                .select('id')
                .eq('user_id', user.id)
                .eq('status', 'Active')
                .is('clock_out', null)
                .maybeSingle();

            let timeEntry = existingActive;
            if (!existingActive) {
                // Create active time entry with clock_in = nowIso
                const { data: created, error: createErr } = await adminSupabase
                    .from('time_entries')
                    .insert({
                        user_id: user.id,
                        company_id: member.company_id,
                        booking_id: booking.id,
                        project_id: booking.project_id || null,
                        clock_in: nowIso,
                        status: 'Active',
                        project_photo_url: photoUrl,
                        gps_clock_in: gps,
                        notes: `[Early Start Approved] Worker & Supervisor mutually approved starting shift early at ${new Date(nowIso).toLocaleTimeString()}.`,
                    } as any)
                    .select()
                    .single();

                if (createErr) {
                    return NextResponse.json({ error: createErr.message }, { status: 500 });
                }
                timeEntry = created;
            }

            // 3. Log worker mutual approval in user_agreements
            await (adminSupabase.from('user_agreements' as any) as any).insert({
                user_id: user.id,
                company_id: member.company_id,
                booking_id: booking.id,
                agreement_type: agreementType,
                signer_role: 'WORKER_EARLY_START',
                ip_address: ipAddress,
                user_agent: userAgent,
                signature_hash: Buffer.from(JSON.stringify({
                    accepted_at: nowIso,
                    time_entry_id: timeEntry?.id,
                })).toString('base64'),
            });

            return NextResponse.json({
                success: true,
                clock_in: nowIso,
                time_entry_id: timeEntry?.id,
            });
        }

        return NextResponse.json({ error: "Invalid action. Expected 'request' or 'accept'." }, { status: 400 });
    } catch (err: any) {
        console.error("Early start error:", err);
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}

/**
 * GET /api/worker/early-start?booking_id=...
 * Returns early start status:
 * - requested: boolean (has supervisor initiated early start today?)
 * - requested_at: string | null
 * - accepted: boolean (has worker accepted?)
 */
export async function GET(request: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const bookingId = searchParams.get("booking_id");

        if (!bookingId) {
            return NextResponse.json({ error: "booking_id is required" }, { status: 400 });
        }

        const adminSupabase = await createAdminClient();
        const todayDateStr = getCheckinDateStr();

        const requestType = `Early_Start_Request_${todayDateStr}`;
        const acceptType = `Early_Start_Accept_${todayDateStr}`;

        const [reqRes, accRes] = await Promise.all([
            adminSupabase
                .from('user_agreements')
                .select('id, timestamp, user_id, user:users!user_agreements_user_id_fkey(full_name)')
                .eq('booking_id', bookingId)
                .eq('agreement_type', requestType)
                .order('timestamp', { ascending: false })
                .limit(1)
                .maybeSingle(),
            adminSupabase
                .from('user_agreements')
                .select('id, timestamp')
                .eq('booking_id', bookingId)
                .eq('agreement_type', acceptType)
                .order('timestamp', { ascending: false })
                .limit(1)
                .maybeSingle(),
        ]);

        return NextResponse.json({
            requested: !!reqRes.data,
            requested_at: reqRes.data?.timestamp || null,
            requested_by: (reqRes.data as any)?.user?.full_name || "Supervisor",
            accepted: !!accRes.data,
            accepted_at: accRes.data?.timestamp || null,
        });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}


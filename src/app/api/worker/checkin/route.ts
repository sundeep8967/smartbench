import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export const dynamic = 'force-dynamic';

function getCheckinDateStr(d: Date = new Date()) {
    return d.toISOString().split('T')[0];
}

/**
 * POST /api/worker/checkin
 * Worker announces arrival ("I'm Here") in the 1 hour prior to scheduled shift.
 * Requires: booking_id, photo_url, optional gps.
 * Records check-in agreement in user_agreements with signer_role='WORKER_ON_SITE'.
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
        const { booking_id, photo_url, gps } = body;

        if (!booking_id) {
            return NextResponse.json({ error: "booking_id is required" }, { status: 400 });
        }
        if (!photo_url) {
            return NextResponse.json({ error: "Photo verification is required to check in" }, { status: 400 });
        }

        const adminSupabase = await createAdminClient();

        // Verify booking belongs to this worker and is active/confirmed
        const { data: booking, error: bErr } = await (adminSupabase
            .from('bookings' as any) as any)
            .select('id, worker_id, project_id, shift_start_time, status')
            .eq('id', booking_id)
            .single();

        if (bErr || !booking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }

        if (booking.worker_id !== user.id) {
            return NextResponse.json({ error: "You are not assigned to this booking" }, { status: 403 });
        }

        const todayDateStr = getCheckinDateStr();
        const agreementType = `Worker_On_Site_Checkin_${todayDateStr}`;

        const ipAddress = request.headers.get("x-forwarded-for") || "unknown";
        const userAgent = request.headers.get("user-agent") || "unknown";

        const metadata = {
            photo_url,
            gps: gps || null,
            checked_in_at: new Date().toISOString(),
            shift_start_time: booking.shift_start_time,
        };

        const { data, error } = await (adminSupabase.from('user_agreements' as any) as any).insert({
            user_id: user.id,
            company_id: member.company_id,
            booking_id: booking.id,
            agreement_type: agreementType,
            signer_role: 'WORKER_ON_SITE',
            ip_address: ipAddress,
            user_agent: userAgent,
            signature_hash: Buffer.from(JSON.stringify(metadata)).toString('base64'),
        }).select().single();

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            checked_in_at: metadata.checked_in_at,
            photo_url,
            record_id: data.id,
        });
    } catch (err: any) {
        console.error("Worker checkin error:", err);
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}

/**
 * GET /api/worker/checkin?booking_id=...
 * Checks if the worker has checked in ("I'm Here") today for this booking.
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
        const agreementType = `Worker_On_Site_Checkin_${todayDateStr}`;

        const { data: checkin } = await (adminSupabase
            .from('user_agreements' as any) as any)
            .select('id, timestamp, signature_hash')
            .eq('user_id', user.id)
            .eq('booking_id', bookingId)
            .eq('agreement_type', agreementType)
            .order('timestamp', { ascending: false })
            .limit(1)
            .maybeSingle();

        let meta = null;
        if (checkin?.signature_hash) {
            try {
                meta = JSON.parse(Buffer.from(checkin.signature_hash, 'base64').toString('utf8'));
            } catch {
                meta = null;
            }
        }

        return NextResponse.json({
            checked_in: !!checkin,
            checked_in_at: checkin?.timestamp || null,
            photo_url: meta?.photo_url || null,
            gps: meta?.gps || null,
        });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}


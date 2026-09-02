import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const body = await request.json();
        const { bookingId } = body;

        if (!bookingId) {
            return NextResponse.json({ error: "Booking ID is required" }, { status: 400 });
        }

        // Verify booking exists and user is involved (Worker or Host Borrowing Co. Supervisor / Lender)
        const { data: booking, error: bookingErr } = await adminSupabase
            .from('bookings')
            .select('worker_id, borrower_company_id, lender_company_id, projects(state, address)')
            .eq('id', bookingId)
            .single();

        if (bookingErr || !booking) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }

        const isWorker = booking.worker_id === user.id;

        // Host Borrowing Company on-site supervisor/manager/admin — or lending company admin.
        // Strictly requires a supervisory role; a worker role on the lender side does NOT qualify.
        const SUPERVISOR_ROLES = ['admin', 'superadmin', 'manager', 'supervisor'];
        let isSupervisor = false;
        if (!isWorker) {
            const { data: member } = await adminSupabase
                .from('company_members')
                .select('id, roles')
                .eq('user_id', user.id)
                .in('company_id', [booking.borrower_company_id, booking.lender_company_id])
                .eq('status', 'Active')
                .maybeSingle();
            if (member) {
                const roles = ((member.roles as string[]) || []).map(r => r.toLowerCase());
                isSupervisor = roles.some(r => SUPERVISOR_ROLES.includes(r));
            }
        }

        if (!isWorker && !isSupervisor) {
            return NextResponse.json({ error: "Forbidden: Only the dispatched worker or an on-site supervisor/admin can confirm safety orientation" }, { status: 403 });
        }

        // --- Legal.md §1 Matrix: Row 11 (Safety Orientation) ---
        const ipAddress = request.headers.get("x-forwarded-for") || (request as any).ip || "unknown";
        const userAgent = request.headers.get("user-agent") || "unknown";

        const { error: logErr } = await adminSupabase.from('user_agreements').insert({
            user_id: user.id,
            agreement_type: `Safety_Orientation_Booking_${bookingId}_${isWorker ? 'Worker' : 'Supervisor'}`,
            ip_address: ipAddress,
            user_agent: userAgent,
            booking_id: bookingId,
            company_id: isWorker ? booking.lender_company_id : booking.borrower_company_id,
            signer_role: isWorker ? 'WORKER_SAFETY' : 'SUPERVISOR_SAFETY',
            signature_hash: Buffer.from(`${user.id}:${bookingId}:SAFETY:${Date.now()}`).toString('base64'),
        });

        if (logErr) throw new Error(`Failed to log orientation: ${logErr.message}`);

        // Mark booking safety orientation confirmed once BOTH parties have signed.
        // We detect this by checking if both a Worker and a Supervisor row now exist.
        const { data: existingRows } = await adminSupabase
            .from('user_agreements')
            .select('signer_role')
            .eq('booking_id', bookingId)
            .like('agreement_type', `Safety_Orientation_Booking_${bookingId}_%`);

        const roles = (existingRows || []).map((r: any) => r.signer_role);
        const bothConfirmed = roles.includes('WORKER_SAFETY') && roles.includes('SUPERVISOR_SAFETY');

        if (bothConfirmed) {
            await (adminSupabase
                .from('bookings') as any)
                .update({ safety_orientation_confirmed: true })
                .eq('id', bookingId);
        }

        return NextResponse.json({ success: true, bothConfirmed });
    } catch (err: any) {
        console.error("Safety orientation logging error:", err);
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}

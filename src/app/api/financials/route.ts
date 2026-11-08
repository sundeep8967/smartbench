import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const member = await getTenantContext(supabase, user.id);

    if (!member) return NextResponse.json({ error: "No active company" }, { status: 403 });

    // Get bookings as borrower (money out — labor costs)
    const { data: borrowerBookings } = await (supabase
        .from('bookings') as any)
        .select(`
            id, status, total_amount, service_fee_amount, worker_payout_amount,
            start_date, end_date, created_at, coi_verified_at,
            worker:users!bookings_worker_id_fkey(full_name),
            project:projects(name)
        `)
        .eq('borrower_company_id', member.company_id)
        .order('created_at', { ascending: false })
        .limit(20);

    // Get bookings as lender (money in — lending revenue)
    const { data: lenderBookings } = await (supabase
        .from('bookings') as any)
        .select(`
            id, status, total_amount, service_fee_amount, worker_payout_amount,
            start_date, end_date, created_at, coi_verified_at,
            worker:users!bookings_worker_id_fkey(full_name),
            project:projects(name)
        `)
        .eq('lender_company_id', member.company_id)
        .order('created_at', { ascending: false })
        .limit(20);

    // Fetch user agreements to check worker acceptance status
    const allBookings = [...((borrowerBookings || []) as any[]), ...((lenderBookings || []) as any[])];
    const bookingIds = allBookings.map((b: any) => b.id);
    const workerSignedIds = new Set<string>();

    if (bookingIds.length > 0) {
        const { data: agreements } = await (supabase
            .from('user_agreements') as any)
            .select('booking_id, agreement_type, signer_role')
            .in('booking_id', bookingIds);

        (agreements || []).forEach((a: any) => {
            if (!a.booking_id) return;
            const role = String(a.signer_role || '');
            const type = String(a.agreement_type || '');
            if (role === 'WORKER' || role === 'LENDER_ADMIN_DUAL_CAPACITY' || type.toLowerCase().includes('worker_acceptance')) {
                workerSignedIds.add(a.booking_id);
            }
        });
    }

    // Helper: is a booking fully confirmed (both company and worker have accepted)
    const isFullyConfirmed = (b: any) => {
        const s = (b.status || '').toLowerCase();
        if (['active', 'completed'].includes(s)) return true;
        if (s === 'confirmed') {
            // Must have worker acceptance
            return workerSignedIds.has(b.id);
        }
        return false;
    };

    // Calculate summary metrics
    const moneyIn = ((lenderBookings || []) as any[])
        .filter((b: any) => isFullyConfirmed(b))
        .reduce((sum: number, b: any) => sum + (Number(b.worker_payout_amount) || 0), 0);

    const moneyOut = ((borrowerBookings || []) as any[])
        .filter((b: any) => isFullyConfirmed(b))
        .reduce((sum: number, b: any) => sum + (Number(b.total_amount) || 0), 0);

    // Build transactions list (combine both directions)
    const transactions = [
        ...((lenderBookings || []) as any[]).map((b: any) => {
            const fullyConfirmed = isFullyConfirmed(b);
            const displayStatus = fullyConfirmed ? b.status : (b.status === 'Confirmed' ? 'Company Approved' : b.status);
            return {
                id: b.id,
                date: b.created_at,
                description: `Lending Revenue — ${(b.worker as any)?.full_name || 'Employee'}`,
                subtext: (b.project as any)?.name || 'Project',
                type: 'Incoming' as const,
                amount: (Number(b.worker_payout_amount) || 0) / 100,
                status: displayStatus,
            };
        }),
        ...((borrowerBookings || []) as any[]).map((b: any) => {
            const fullyConfirmed = isFullyConfirmed(b);
            const displayStatus = fullyConfirmed ? b.status : (b.status === 'Confirmed' ? 'Company Approved' : b.status);
            return {
                id: b.id,
                date: b.created_at,
                description: `Labor Cost — ${(b.worker as any)?.full_name || 'Employee'}`,
                subtext: (b.project as any)?.name || 'Project',
                type: 'Outgoing' as const,
                amount: (Number(b.total_amount) || 0) / 100,
                status: displayStatus,
            };
        }),
    ].sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

    return NextResponse.json({
        balance: (moneyIn - moneyOut) / 100, // amounts stored in cents
        moneyIn: moneyIn / 100,
        moneyOut: moneyOut / 100,
        transactions,
    });
}

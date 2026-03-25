import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ workerId: string }> }
) {
    const { workerId } = await params;
    const supabase = await createClient();
    const adminSupabase = await createAdminClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Get the requesting user's company
    const { data: requesterMember } = await supabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (!requesterMember) return NextResponse.json({ error: "No active company" }, { status: 403 });

    // Get the target employee's membership at the same company
    const { data: member, error } = await supabase
        .from('company_members')
        .select(`
            id,
            user_id,
            roles,
            status,
            user:users!inner(full_name, email, user_state)
        `)
        .eq('user_id', workerId)
        .eq('company_id', requesterMember.company_id)
        .maybeSingle();

    if (error || !member) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

    // Get worker profile using admin client
    const { data: profile } = await adminSupabase
        .from('worker_profiles')
        .select('trade, skills, photo_url, home_zip_code')
        .eq('user_id', workerId)
        .maybeSingle();

    // Get hourly rate for this company using admin client
    const { data: rate } = await adminSupabase
        .from('worker_rates')
        .select('hourly_rate')
        .eq('worker_id', workerId)
        .eq('company_id', requesterMember.company_id)
        .maybeSingle();

    // Get deployment status using admin client
    const { data: booking } = await adminSupabase
        .from('bookings')
        .select('id')
        .or(`borrower_company_id.eq.${requesterMember.company_id},lender_company_id.eq.${requesterMember.company_id}`)
        .eq('worker_id', workerId)
        .in('status', ['Active', 'Confirmed'])
        .maybeSingle();

    const { data: availability } = await adminSupabase
        .from('worker_availability')
        .select('id')
        .eq('worker_id', workerId)
        .eq('company_id', requesterMember.company_id)
        .eq('is_active', true)
        .maybeSingle();

    let deploymentStatus = 'Available';
    if (booking) deploymentStatus = 'Hired';
    else if (availability) deploymentStatus = 'Listed';

    const employee = {
        id: member.id,
        user_id: member.user_id,
        name: (member.user as any)?.full_name || 'Unknown',
        email: (member.user as any)?.email || '',
        user_state: (member.user as any)?.user_state || 'Pending_Profile',
        roles: member.roles,
        status: member.status,
        deployment_status: deploymentStatus,
        trade: profile?.trade || null,
        skills: profile?.skills || [],
        photo_url: profile?.photo_url || null,
        hourly_rate: rate?.hourly_rate || null,
        home_zip_code: profile?.home_zip_code || null,
    };

    return NextResponse.json({ employee });
}

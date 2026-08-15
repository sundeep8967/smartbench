"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function updateGeneralProfileAction(data: {
    full_name: string;
    phone?: string;
    avatar_url?: string;
    languages?: Array<{ name: string; proficiency: string }>;
    home_city?: string;
    home_state?: string;
    home_zip_code?: string;
    lat?: number;
    lng?: number;
}) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    // 1. Update public.users
    const userUpdates: Record<string, any> = {
        full_name: data.full_name,
        updated_at: new Date().toISOString(),
    };
    if (data.phone !== undefined) {
        userUpdates.mobile_number = data.phone;
    }
    const avatarValue = data.avatar_url ? data.avatar_url : null;
    if (data.avatar_url !== undefined) {
        userUpdates.avatar_url = avatarValue;
    }

    const { error: userError } = await supabase
        .from('users')
        .update(userUpdates)
        .eq('id', user.id);

    if (userError) throw new Error(`Failed to update user profile: ${userError.message}`);

    // 2. Update Supabase Auth user_metadata
    await supabase.auth.updateUser({
        data: {
            full_name: data.full_name,
            phone: data.phone,
            avatar_url: avatarValue,
        }
    });

    // 3. Upsert worker_profiles record with address & languages
    const workerUpdates: Record<string, any> = {
        user_id: user.id,
        updated_at: new Date().toISOString(),
    };
    if (data.languages !== undefined) workerUpdates.languages = data.languages;
    if (data.home_city !== undefined) workerUpdates.home_city = data.home_city || null;
    if (data.home_state !== undefined) workerUpdates.home_state = data.home_state || null;
    if (data.home_zip_code !== undefined) workerUpdates.home_zip_code = data.home_zip_code || null;
    if (data.lat !== undefined) workerUpdates.lat = data.lat || null;
    if (data.lng !== undefined) workerUpdates.lng = data.lng || null;
    if (data.avatar_url !== undefined) workerUpdates.photo_url = avatarValue;

    const { error: workerError } = await (supabase
        .from('worker_profiles') as any)
        .upsert(workerUpdates, { onConflict: 'user_id' });

    if (workerError) throw new Error(`Failed to update worker profile: ${workerError.message}`);

    revalidatePath("/app/profile");
    revalidatePath("/app/settings");
    return { success: true };
}

export async function removeAvatarAction() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    await (supabase.from('users') as any).update({ avatar_url: null, updated_at: new Date().toISOString() }).eq('id', user.id);
    await (supabase.from('worker_profiles') as any).update({ photo_url: null, updated_at: new Date().toISOString() }).eq('user_id', user.id);
    await supabase.auth.updateUser({
        data: { avatar_url: null }
    });

    revalidatePath("/app/profile");
    return { success: true };
}

export async function updateJobProfileAction(data: {
    trade: string;
    skills: Array<{ name: string; yearsExp: number }>;
    certifications: Array<{ name: string }>;
}) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    const { error } = await supabase
        .from('worker_profiles')
        .upsert({
            user_id: user.id,
            trade: data.trade,
            skills: data.skills,
            certifications: data.certifications,
            updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' });

    if (error) throw new Error(`Failed to update job profile: ${error.message}`);

    revalidatePath("/app/profile");
    return { success: true };
}

export async function updateMarketplacePreferencesAction(data: {
    travel_radius_miles: number;
    earliest_start_time: string;
    latest_end_time: string;
    tools_equipment?: string;
}) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    const { error } = await supabase
        .from('worker_profiles')
        .upsert({
            user_id: user.id,
            travel_radius_miles: data.travel_radius_miles,
            earliest_start_time: data.earliest_start_time,
            latest_end_time: data.latest_end_time,
            tools_equipment: data.tools_equipment || null,
            updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' });

    if (error) throw new Error(`Failed to update marketplace preferences: ${error.message}`);

    revalidatePath("/app/profile");
    return { success: true };
}

export async function updateWorkerProfileAction(formData: {
    travel_radius_miles: number;
    earliest_start_time: string;
    latest_end_time: string;
    home_zip_code: string;
    home_city?: string;
    home_state?: string;
    home_timezone?: string;
    lat?: number;
    lng?: number;
    allow_public_testimonials?: boolean;
}) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    const { error } = await supabase
        .from('worker_profiles')
        .upsert({
            user_id: user.id,
            travel_radius_miles: formData.travel_radius_miles,
            earliest_start_time: formData.earliest_start_time,
            latest_end_time: formData.latest_end_time,
            home_zip_code: formData.home_zip_code,
            home_city: formData.home_city || null,
            home_state: formData.home_state || null,
            home_timezone: formData.home_timezone || null,
            lat: formData.lat || null,
            lng: formData.lng || null,
            updated_at: new Date().toISOString()
        }, {
            onConflict: 'user_id'
        });

    if (error) throw new Error(error.message);

    if (formData.allow_public_testimonials !== undefined) {
        const { error: userError } = await supabase
            .from('users')
            // @ts-ignore - Supabase type regeneration is offline locally
            .update({ allow_public_testimonials: formData.allow_public_testimonials })
            .eq('id', user.id);

        if (userError) throw new Error(userError.message);
    }

    revalidatePath("/app/settings");
    return { success: true };
}

export async function updateCompanyProfileAction(companyId: string, data: {
    name?: string;
    ein?: string;
    website?: string;
    contact_phone?: string;
    minimum_shift_length_hours?: number;
}) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    // Verify company member
    const { data: member } = await supabase
        .from('company_members')
        .select('roles')
        .eq('user_id', user.id)
        .eq('company_id', companyId)
        .eq('status', 'Active')
        .single();

    if (!member) throw new Error("Forbidden");

    const roles = (member.roles as string[]).map(r => r.toLowerCase());
    if (!roles.includes('admin') && !roles.includes('manager') && !roles.includes('owner')) {
        throw new Error("Insufficient permissions");
    }

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (data.name !== undefined) updates.name = data.name;
    if (data.ein !== undefined) updates.ein = data.ein;
    if (data.website !== undefined) updates.website = data.website;
    if (data.contact_phone !== undefined) updates.contact_phone = data.contact_phone;
    if (data.minimum_shift_length_hours !== undefined) updates.minimum_shift_length_hours = data.minimum_shift_length_hours;

    const { error } = await supabase
        .from('companies')
        .update(updates)
        .eq('id', companyId);

    if (error) throw new Error(error.message);

    revalidatePath("/app/settings");
    return { success: true };
}

export async function updateTeamMemberRoleAction(memberId: string, newRole: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    // Fetch the target member to find their company
    const { data: targetMember, error: targetError } = await supabase
        .from('company_members')
        .select('company_id, user_id')
        .eq('id', memberId)
        .single();

    if (targetError || !targetMember) throw new Error("Member not found");

    // Verify caller is admin/owner of this company
    const { data: callerMember } = await supabase
        .from('company_members')
        .select('roles')
        .eq('user_id', user.id)
        .eq('company_id', targetMember.company_id)
        .eq('status', 'Active')
        .single();

    if (!callerMember) throw new Error("Forbidden");

    const callerRoles = (callerMember.roles as string[]).map(r => r.toLowerCase());
    if (!callerRoles.includes('admin') && !callerRoles.includes('manager') && !callerRoles.includes('owner')) {
        throw new Error("Insufficient permissions to change member roles");
    }

    const { error: updateError } = await supabase
        .from('company_members')
        .update({
            roles: [newRole],
            updated_at: new Date().toISOString()
        })
        .eq('id', memberId);

    if (updateError) throw new Error(updateError.message);

    revalidatePath("/app/settings");
    return { success: true };
}

export async function removeTeamMemberAction(memberId: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    // Fetch the target member
    const { data: targetMember, error: targetError } = await supabase
        .from('company_members')
        .select('company_id, user_id')
        .eq('id', memberId)
        .single();

    if (targetError || !targetMember) throw new Error("Member not found");

    if (targetMember.user_id === user.id) {
        throw new Error("You cannot remove yourself from the company");
    }

    // Verify caller is admin/owner
    const { data: callerMember } = await supabase
        .from('company_members')
        .select('roles')
        .eq('user_id', user.id)
        .eq('company_id', targetMember.company_id)
        .eq('status', 'Active')
        .single();

    if (!callerMember) throw new Error("Forbidden");

    const callerRoles = (callerMember.roles as string[]).map(r => r.toLowerCase());
    if (!callerRoles.includes('admin') && !callerRoles.includes('owner')) {
        throw new Error("Only an Admin or Owner can remove team members");
    }

    const { error: updateError } = await supabase
        .from('company_members')
        .update({
            status: 'Inactive',
            updated_at: new Date().toISOString()
        })
        .eq('id', memberId);

    if (updateError) throw new Error(updateError.message);

    revalidatePath("/app/settings");
    return { success: true };
}


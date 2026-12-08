"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import tzlookup from "tz-lookup";
import { getTenantContext } from "@/lib/auth/get-tenant-context";

export async function createProjectAction(formData: any) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    const member = await getTenantContext(supabase, user.id);

    if (!member) throw new Error("Forbidden");

    // Check Role
    const roles = (member.roles as string[]).map(r => r.toLowerCase());
    if (!roles.includes('admin') && !roles.includes('manager') && !roles.includes('superadmin')) {
        throw new Error("Insufficient permissions");
    }

    // MVP geo-restriction: Minnesota only
    const stateInput = (formData.state || "").toLowerCase();
    if (stateInput && stateInput !== "minnesota" && stateInput !== "mn") {
        throw new Error("SmartBench is currently only available in Minnesota.");
    }

    // Auto-derive timezone from project coordinates
    const timezone = (formData.lat && formData.lng)
        ? tzlookup(formData.lat, formData.lng)
        : "America/Chicago"; // fallback for MVP

    const { data, error } = await supabase
        .from('projects')
        .insert({
            company_id: member.company_id,
            name: formData.name,
            project_description: formData.project_description,
            address: formData.address,
            city: formData.city || null,
            state: formData.state || null,
            zip: formData.zip || null,
            lat: formData.lat,
            lng: formData.lng,
            timezone,
            daily_start_time: formData.daily_start_time,
            meeting_instructions: formData.meeting_instructions,
            geofence_radius_feet: Math.min(5280, Math.max(100, Number(formData.geofence_radius_feet) || 500)),
        })
        .select()
        .single();

    if (error) throw new Error(error.message);

    revalidatePath("/app/projects");
    return data;
}

export async function deleteProjectAction(projectId: string): Promise<{ success?: boolean; error?: string }> {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) return { error: "Unauthorized" };

        // Verify company relation
        const member = await getTenantContext(supabase, user.id);

        if (!member) return { error: "Forbidden" };

        // Check Role
        const roles = (member.roles as string[]).map(r => r.toLowerCase());
        if (!roles.includes('admin') && !roles.includes('superadmin')) {
            return { error: "Only admins can delete projects" };
        }

        if (!projectId) {
            return { error: "Missing project ID" };
        }

        const { data: deleted, error } = await supabase
            .from('projects')
            .delete()
            .eq('id', projectId)
            .eq('company_id', member.company_id)
            .select('id');

        if (error) {
            if (error.code === '23503') {
                if (error.message?.includes('cart_items')) {
                    return { error: "Cannot delete this project because it is currently selected in your Cart. Please remove the item from your Cart first." };
                }
                return { error: "Cannot delete this project because it has existing bookings, work orders, or time entries." };
            }
            return { error: error.message };
        }

        if (!deleted || deleted.length === 0) {
            return { error: "Project not found or already deleted." };
        }

        revalidatePath("/app/projects");
        return { success: true };
    } catch (err: any) {
        return { error: err?.message || "Failed to delete project" };
    }
}

export async function updateProjectAction(projectId: string, formData: any) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    const member = await getTenantContext(supabase, user.id);

    if (!member) throw new Error("Forbidden");

    // Check Role
    const roles = (member.roles as string[]).map(r => r.toLowerCase());
    if (!roles.includes('admin') && !roles.includes('manager') && !roles.includes('superadmin')) {
        throw new Error("Insufficient permissions");
    }

    // MVP geo-restriction: Minnesota only
    const stateInput = (formData.state || "").toLowerCase();
    if (stateInput && stateInput !== "minnesota" && stateInput !== "mn") {
        throw new Error("SmartBench is currently only available in Minnesota.");
    }

    // Auto-derive timezone from project coordinates
    const timezone = (formData.lat && formData.lng)
        ? tzlookup(formData.lat, formData.lng)
        : "America/Chicago"; // fallback for MVP

    const { data, error } = await supabase
        .from('projects')
        .update({
            name: formData.name,
            project_description: formData.project_description,
            address: formData.address,
            city: formData.city || null,
            state: formData.state || null,
            zip: formData.zip || null,
            lat: formData.lat,
            lng: formData.lng,
            timezone,
            daily_start_time: formData.daily_start_time,
            meeting_instructions: formData.meeting_instructions,
            geofence_radius_feet: Math.min(5280, Math.max(100, Number(formData.geofence_radius_feet) || 500)),
        })
        .eq('id', projectId)
        .eq('company_id', member.company_id)
        .select()
        .single();

    if (error) throw new Error(error.message);

    revalidatePath(`/app/projects/${projectId}`);
    revalidatePath("/app/projects");
    return data;
}

export async function bulkDeleteProjectsAction(projectIds: string[]): Promise<{ success?: boolean; error?: string }> {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) return { error: "Unauthorized" };

        const member = await getTenantContext(supabase, user.id);

        if (!member) return { error: "Forbidden" };

        // Check Role
        const roles = (member.roles as string[]).map(r => r.toLowerCase());
        if (!roles.includes('admin') && !roles.includes('superadmin')) {
            return { error: "Only admins can delete projects" };
        }

        if (!Array.isArray(projectIds) || projectIds.length === 0) {
            return { error: "No projects selected for deletion." };
        }

        const { data: deleted, error } = await supabase
            .from('projects')
            .delete()
            .in('id', projectIds)
            .eq('company_id', member.company_id)
            .select('id');

        if (error) {
            if (error.code === '23503') {
                if (error.message?.includes('cart_items')) {
                    return { error: "One or more selected projects are currently in your Cart. Please remove them from your Cart first." };
                }
                return { error: "One or more selected projects have existing bookings, work orders, or time entries and cannot be deleted." };
            }
            return { error: error.message };
        }

        if (!deleted || deleted.length === 0) {
            return { error: "No matching projects found to delete." };
        }

        revalidatePath("/app/projects");
        return { success: true };
    } catch (err: any) {
        return { error: err?.message || "Failed to delete projects" };
    }
}

export async function bulkImportProjectsAction(projectsData: any[]) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) throw new Error("Unauthorized");

    const member = await getTenantContext(supabase, user.id);

    if (!member) throw new Error("Forbidden");

    // Check Role
    const roles = (member.roles as string[]).map(r => r.toLowerCase());
    if (!roles.includes('admin') && !roles.includes('manager') && !roles.includes('superadmin')) {
        throw new Error("Insufficient permissions");
    }

    // Attach company_id to all projects
    const payload = projectsData.map(p => ({
        ...p,
        company_id: member.company_id
    }));

    const { data, error } = await supabase
        .from('projects')
        .insert(payload)
        .select();

    if (error) throw new Error(error.message);

    revalidatePath("/app/projects");
    return data;
}

import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import SupervisorClient from "./SupervisorClient";

const ALLOWED_ROLES = new Set(["supervisor", "manager", "admin", "superadmin"]);

export default async function SupervisorPage() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
        redirect("/login");
    }

    const admin = await createAdminClient();
    const { data: memberships } = await admin
        .from("company_members")
        .select("company_id, roles")
        .eq("user_id", user.id)
        .eq("status", "Active");

    const allowedCompanyIds = (memberships || [])
        .filter((m: any) => Array.isArray(m.roles) && m.roles.some((r: string) => ALLOWED_ROLES.has(r.toLowerCase())))
        .map((m: any) => m.company_id);

    if (allowedCompanyIds.length === 0) {
        redirect("/app/time-clock");
    }

    const { data: projects } = await (admin
        .from("projects") as any)
        .select("id, name, address, lat, lng, geofence_radius_feet")
        .in("company_id", allowedCompanyIds)
        .order("name", { ascending: true });

    return (
        <div className="max-w-5xl mx-auto px-4 py-6">
            <SupervisorClient
                userId={user.id}
                projects={projects || []}
            />
        </div>
    );
}

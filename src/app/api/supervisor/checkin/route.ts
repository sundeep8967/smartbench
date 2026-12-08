import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { evaluateGeofence, type GpsReading } from "@/lib/utils/geofence";

const ALLOWED_ROLES = new Set(["supervisor", "manager", "admin", "superadmin"]);

export async function GET(req: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const projectId = req.nextUrl.searchParams.get("project_id");
        const admin = await createAdminClient();

        const todayStr = new Date().toISOString().split("T")[0];
        const agreementType = `Supervisor_Jobsite_Checkin_${todayStr}`;

        let query = (admin as any)
            .from("user_agreements")
            .select("id, project_id, gps_coords, gps_accuracy_m, gps_status, photo_url, timestamp")
            .eq("user_id", user.id)
            .eq("agreement_type", agreementType)
            .order("timestamp", { ascending: false })
            .limit(1);

        if (projectId) {
            query = query.eq("project_id", projectId);
        }

        const { data, error } = await query;
        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        const checkin = data?.[0] ?? null;
        return NextResponse.json({ checked_in: Boolean(checkin), checkin });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const admin = await createAdminClient();
        const { data: memberships } = await admin
            .from("company_members")
            .select("company_id, roles")
            .eq("user_id", user.id)
            .eq("status", "Active");

        const authorizedCompanyIds = (memberships || [])
            .filter((m: any) => Array.isArray(m.roles) && m.roles.some((r: string) => ALLOWED_ROLES.has(r.toLowerCase())))
            .map((m: any) => m.company_id);

        if (authorizedCompanyIds.length === 0) {
            return NextResponse.json({ error: "Forbidden: supervisor role required" }, { status: 403 });
        }

        const body = await req.json();
        const { project_id, gps_lat, gps_lng, gps_accuracy_m, photo_url, attestation_reason } = body || {};
        if (!project_id) {
            return NextResponse.json({ error: "project_id is required" }, { status: 400 });
        }

        const { data: project, error: projErr } = await (admin
            .from("projects") as any)
            .select("id, name, company_id, lat, lng, geofence_radius_feet")
            .eq("id", project_id)
            .single();

        if (projErr || !project) {
            return NextResponse.json({ error: "Project not found" }, { status: 404 });
        }
        if (!authorizedCompanyIds.includes(project.company_id)) {
            return NextResponse.json({ error: "Forbidden: project not in your company" }, { status: 403 });
        }

        const reading: GpsReading =
            gps_lat != null && gps_lng != null
                ? {
                      status: "ok",
                      lat: Number(gps_lat),
                      lng: Number(gps_lng),
                      accuracyMeters: gps_accuracy_m != null ? Number(gps_accuracy_m) : undefined,
                      capturedAt: new Date().toISOString(),
                  }
                : { status: "unavailable", capturedAt: new Date().toISOString() };

        const geo = evaluateGeofence(
            reading,
            project.lat ?? null,
            project.lng ?? null,
            project.geofence_radius_feet ?? 500
        );

        const needsAttestation =
            geo.verdict === "outside_geofence" ||
            geo.verdict === "low_accuracy" ||
            geo.verdict === "permission_denied" ||
            geo.verdict === "unavailable";

        if (needsAttestation && (!photo_url || !attestation_reason?.trim())) {
            return NextResponse.json(
                {
                    error:
                        geo.verdict === "outside_geofence"
                            ? `You are ${geo.distanceFeet ?? "?"} ft from ${project.name} (limit ${geo.radiusFeet} ft).`
                            : "GPS could not be verified. Please attest on-site with a photo and reason.",
                    requires_attestation: true,
                    geofence: geo,
                },
                { status: 400 }
            );
        }

        const todayStr = new Date().toISOString().split("T")[0];
        const { data: inserted, error: insertErr } = await (admin as any)
            .from("user_agreements")
            .insert({
                user_id: user.id,
                agreement_type: `Supervisor_Jobsite_Checkin_${todayStr}`,
                project_id: project.id,
                gps_coords: gps_lat != null && gps_lng != null ? { lat: Number(gps_lat), lng: Number(gps_lng) } : null,
                gps_accuracy_m: gps_accuracy_m ?? null,
                gps_status: geo.verdict,
                photo_url: photo_url ?? null,
                timestamp: new Date().toISOString(),
            })
            .select("id, project_id, gps_status, timestamp")
            .single();

        if (insertErr) {
            return NextResponse.json({ error: insertErr.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, checkin: inserted, geofence: geo });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
    }
}

import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const adminSupabase = await createAdminClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const formData = await req.formData();
        const file = formData.get("file") as File | null;
        const workerId = (formData.get("worker_id") as string) || user.id;
        
        // Authorization: User can upload for themselves, or Admin/Manager can upload for workers in their company
        if (workerId !== user.id) {
            const { data: requesterMember } = await supabase
                .from('company_members')
                .select('company_id, roles')
                .eq('user_id', user.id)
                .eq('status', 'Active')
                .maybeSingle();

            const rawRoles: any = requesterMember?.roles;
            const roles: string[] = Array.isArray(rawRoles) ? rawRoles : [];
            const isManagerOrAdmin = roles.some(r => typeof r === 'string' && ['superadmin', 'admin', 'manager'].includes(r.toLowerCase()));
            
            if (!isManagerOrAdmin) {
                return NextResponse.json({ error: "Unauthorized to update another user's photo" }, { status: 403 });
            }
        }

        if (!file) {
            return NextResponse.json({ error: "No file provided" }, { status: 400 });
        }

        const safeOriginalName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_");
        const fileName = `profiles/${workerId}/${Date.now()}_${safeOriginalName}`;

        const arrayBuffer = await file.arrayBuffer();
        const buffer = new Uint8Array(arrayBuffer);

        let uploadError: any = null;
        let bucket = "profile_photos";

        const { error: e1 } = await adminSupabase.storage
            .from(bucket)
            .upload(fileName, buffer, { contentType: file.type, upsert: true });

        if (e1) {
            // Fall back to project_photos if profile_photos bucket doesn't exist
            bucket = "project_photos";
            const { error: e2 } = await adminSupabase.storage
                .from(bucket)
                .upload(fileName, buffer, { contentType: file.type, upsert: true });
            uploadError = e2;
        }

        if (uploadError) {
            return NextResponse.json({ error: uploadError.message }, { status: 500 });
        }

        const { data: urlData } = adminSupabase.storage.from(bucket).getPublicUrl(fileName);
        
        // Update profile records across both users and worker_profiles tables using admin client
        const updateProfile = formData.get("update_profile") === "true";
        if (updateProfile) {
            await (adminSupabase.from('worker_profiles') as any).upsert(
                { user_id: workerId, photo_url: urlData.publicUrl, updated_at: new Date().toISOString() },
                { onConflict: 'user_id' }
            );
            await (adminSupabase.from('users') as any).update({ avatar_url: urlData.publicUrl }).eq('id', workerId);
            
            if (workerId === user.id) {
                await adminSupabase.auth.admin.updateUserById(user.id, {
                    user_metadata: { avatar_url: urlData.publicUrl, picture: urlData.publicUrl }
                });
            }
        }

        return NextResponse.json({ url: urlData.publicUrl });

    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Upload failed" }, { status: 500 });
    }
}

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const formData = await req.formData();
        const file = formData.get("file") as File | null;
        const workerId = (formData.get("worker_id") as string) || user.id;
        if (!file) {
            return NextResponse.json({ error: "No file provided" }, { status: 400 });
        }

        // Safely extract the original file name, omitting leading slashes or unsafe chars
        const safeOriginalName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_");
        const fileName = `certs/${workerId}/${Date.now()}_${safeOriginalName}`;

        const arrayBuffer = await file.arrayBuffer();
        const buffer = new Uint8Array(arrayBuffer);

        // Try 'certifications' bucket first, fall back to 'insurance-docs'
        let uploadError: any = null;
        let bucket = "certifications";

        const { error: e1 } = await supabase.storage
            .from(bucket)
            .upload(fileName, buffer, { contentType: file.type, upsert: true });

        if (e1) {
            // Bucket may not exist — fall back to project_photos (which is guaranteed public)
            bucket = "project_photos";
            const { error: e2 } = await supabase.storage
                .from(bucket)
                .upload(fileName, buffer, { contentType: file.type, upsert: true });
            uploadError = e2;
        }

        if (uploadError) {
            return NextResponse.json({ error: uploadError.message }, { status: 500 });
        }

        const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(fileName);
        return NextResponse.json({ url: urlData.publicUrl });

    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Upload failed" }, { status: 500 });
    }
}

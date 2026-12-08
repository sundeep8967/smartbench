import { openDB, type IDBPDatabase } from "idb";

const DB_NAME = "smartbench-time-clock";
const DB_VERSION = 1;

export interface PendingPunchEvent {
    client_event_id: string;
    booking_id: string;
    time_entry_id?: string | null;
    worker_id: string;
    project_id?: string | null;
    actor_user_id: string;
    actor_role: "worker" | "supervisor" | "admin" | "manager" | "superadmin";
    device_source: "worker_pwa" | "supervisor_device";
    event_type: "clock_in" | "break_start" | "break_end" | "clock_out";
    tap_time: string;
    edited_time?: string | null;
    gps_coords?: { lat: number; lng: number } | null;
    gps_accuracy_m?: number | null;
    gps_status: string;
    photo_blob?: Blob | null;
    exception_type?: "Forgot to Clock Out" | "Other" | null;
    exception_reason?: string | null;
    created_at: string;
}

export interface CachedTimeClockContext {
    key: string; // e.g. `worker:${userId}`
    booking: any;
    breakPolicy: any;
    activeShift: any;
    todayTimeEntry: any;
    cachedAt: string;
}

async function getDb(): Promise<IDBPDatabase> {
    return openDB(DB_NAME, DB_VERSION, {
        upgrade(db) {
            if (!db.objectStoreNames.contains("pending_events")) {
                db.createObjectStore("pending_events", {
                    keyPath: "client_event_id",
                });
            }
            if (!db.objectStoreNames.contains("cached_context")) {
                db.createObjectStore("cached_context", { keyPath: "key" });
            }
        },
    });
}

export async function cacheTimeClockContext(
    ctx: CachedTimeClockContext
): Promise<void> {
    if (typeof indexedDB === "undefined") return;
    const db = await getDb();
    await db.put("cached_context", ctx);
}

export async function getCachedTimeClockContext(
    key: string
): Promise<CachedTimeClockContext | null> {
    if (typeof indexedDB === "undefined") return null;
    const db = await getDb();
    return (await db.get("cached_context", key)) || null;
}

export async function savePendingPunchEvent(
    event: PendingPunchEvent
): Promise<void> {
    const db = await getDb();
    await db.put("pending_events", event);
}

export async function listPendingPunchEvents(): Promise<PendingPunchEvent[]> {
    if (typeof indexedDB === "undefined") return [];
    const db = await getDb();
    const all = (await db.getAll("pending_events")) as PendingPunchEvent[];
    return all.sort(
        (a, b) => new Date(a.tap_time).getTime() - new Date(b.tap_time).getTime()
    );
}

export async function removePendingPunchEvent(
    clientEventId: string
): Promise<void> {
    if (typeof indexedDB === "undefined") return;
    const db = await getDb();
    await db.delete("pending_events", clientEventId);
}

export async function compressImageToBlob(
    file: File,
    maxDimension = 1280,
    quality = 0.78
): Promise<Blob> {
    if (typeof document === "undefined") return file;
    return new Promise((resolve) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            URL.revokeObjectURL(url);
            let { width, height } = img;
            if (width > maxDimension || height > maxDimension) {
                if (width > height) {
                    height = Math.round((height * maxDimension) / width);
                    width = maxDimension;
                } else {
                    width = Math.round((width * maxDimension) / height);
                    height = maxDimension;
                }
            }
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
                resolve(file);
                return;
            }
            ctx.drawImage(img, 0, 0, width, height);
            canvas.toBlob(
                (blob) => resolve(blob || file),
                "image/jpeg",
                quality
            );
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(file);
        };
        img.src = url;
    });
}

/**
 * Zip code coordinates service for radius and travel distance calculations.
 * Supports:
 * - Built-in offline coordinates for Minnesota & Twin Cities metro zip codes
 * - In-memory LRU/Map caching
 * - Supabase `public.zip_codes` table persistence & lookup
 * - Public zip geocoding fallback (Zippopotam.us) with automatic DB caching
 */

import { SupabaseClient } from "@supabase/supabase-js";

export interface Coordinates {
    lat: number;
    lng: number;
}

// Built-in cache of common Minnesota and Twin Cities metro zip coordinates (for instant offline resolution)
export const KNOWN_ZIP_COORDINATES: Record<string, Coordinates> = {
    // Twin Cities South & East Metro (Dakota & Washington Counties)
    "55044": { lat: 44.6497, lng: -93.2427 }, // Lakeville
    "55014": { lat: 45.1818, lng: -93.1557 }, // Circle Pines
    "55016": { lat: 44.8291, lng: -92.9372 }, // Cottage Grove
    "55024": { lat: 44.6366, lng: -93.1539 }, // Farmington
    "55025": { lat: 45.2789, lng: -92.9868 }, // Forest Lake
    "55033": { lat: 44.7397, lng: -92.8516 }, // Hastings
    "55068": { lat: 44.7308, lng: -93.0783 }, // Rosemount
    "55075": { lat: 44.8872, lng: -93.0372 }, // South St Paul
    "55076": { lat: 44.8483, lng: -93.0566 }, // Inver Grove Heights
    "55077": { lat: 44.8522, lng: -93.0641 }, // Inver Grove Heights
    "55082": { lat: 45.0561, lng: -92.8088 }, // Stillwater

    // Ramsey County (Saint Paul & East Metro)
    "55101": { lat: 44.9537, lng: -93.0900 }, // Downtown St Paul
    "55102": { lat: 44.9317, lng: -93.1250 }, // West 7th
    "55103": { lat: 44.9587, lng: -93.1190 }, // Capitol area
    "55104": { lat: 44.9537, lng: -93.1670 }, // Midway
    "55105": { lat: 44.9357, lng: -93.1710 }, // Macalester-Groveland
    "55106": { lat: 44.9684, lng: -93.0488 }, // Saint Paul (East Side)
    "55107": { lat: 44.9277, lng: -93.0780 }, // West Side
    "55108": { lat: 44.9817, lng: -93.1760 }, // Como / St Anthony
    "55109": { lat: 45.0167, lng: -93.0130 }, // North St Paul
    "55110": { lat: 45.0687, lng: -93.0030 }, // White Bear Lake
    "55112": { lat: 45.0647, lng: -93.1810 }, // New Brighton
    "55113": { lat: 45.0087, lng: -93.1710 }, // Roseville
    "55114": { lat: 44.9677, lng: -93.2030 }, // St Anthony Park
    "55116": { lat: 44.9087, lng: -93.1750 }, // Highland Park
    "55117": { lat: 44.9927, lng: -93.1090 }, // North End
    "55118": { lat: 44.8987, lng: -93.0980 }, // West St Paul
    "55119": { lat: 44.9112, lng: -92.9931 }, // Maplewood
    "55120": { lat: 44.8767, lng: -93.1410 }, // Mendota Heights
    "55121": { lat: 44.8727, lng: -93.1610 },
    "55122": { lat: 44.8147, lng: -93.1770 }, // Eagan
    "55123": { lat: 44.8127, lng: -93.1550 }, // Eagan
    "55124": { lat: 44.7397, lng: -93.2080 }, // Apple Valley
    "55125": { lat: 44.9217, lng: -92.9360 }, // Woodbury
    "55126": { lat: 45.0747, lng: -93.1360 }, // Shoreview
    "55128": { lat: 44.9897, lng: -92.9460 }, // Oakdale
    "55129": { lat: 44.8877, lng: -92.8950 }, // Woodbury South

    // Hennepin County (Minneapolis & West Metro)
    "55401": { lat: 44.9859, lng: -93.2703 }, // Downtown Minneapolis
    "55402": { lat: 44.9757, lng: -93.2720 },
    "55403": { lat: 44.9697, lng: -93.2870 },
    "55404": { lat: 44.9607, lng: -93.2640 },
    "55405": { lat: 44.9727, lng: -93.3030 },
    "55406": { lat: 44.9317, lng: -93.2240 },
    "55407": { lat: 44.9317, lng: -93.2620 },
    "55408": { lat: 44.9457, lng: -93.2840 }, // Uptown
    "55409": { lat: 44.9247, lng: -93.2920 },
    "55410": { lat: 44.9127, lng: -93.3280 },
    "55411": { lat: 44.9997, lng: -93.3030 },
    "55412": { lat: 45.0297, lng: -93.3070 },
    "55413": { lat: 45.0027, lng: -93.2450 }, // NE Minneapolis
    "55414": { lat: 44.9837, lng: -93.2260 }, // Dinkytown / UMN
    "55415": { lat: 44.9737, lng: -93.2550 },
    "55416": { lat: 44.9465, lng: -93.3439 }, // Edina / St Louis Park
    "55417": { lat: 44.8987, lng: -93.2280 },
    "55418": { lat: 45.0267, lng: -93.2380 },
    "55419": { lat: 44.8987, lng: -93.2840 },
    "55420": { lat: 44.8257, lng: -93.2960 }, // Bloomington
    "55422": { lat: 45.0117, lng: -93.3550 }, // Golden Valley
    "55423": { lat: 44.8767, lng: -93.2780 }, // Richfield
    "55424": { lat: 44.9087, lng: -93.3560 }, // Edina
    "55426": { lat: 44.9607, lng: -93.3740 }, // St Louis Park
    "55427": { lat: 44.9997, lng: -93.3850 }, // Crystal / Golden Valley
    "55428": { lat: 45.0487, lng: -93.3760 }, // New Hope
    "55429": { lat: 45.0687, lng: -93.3550 }, // Brooklyn Center
    "55431": { lat: 44.8347, lng: -93.3280 }, // Bloomington
    "55432": { lat: 45.0997, lng: -93.2580 }, // Fridley
    "55433": { lat: 45.1487, lng: -93.3080 }, // Coon Rapids
    "55434": { lat: 45.1767, lng: -93.2380 }, // Blaine
    "55435": { lat: 44.8767, lng: -93.3420 }, // Edina
    "55436": { lat: 44.8987, lng: -93.3780 }, // Edina
    "55437": { lat: 44.8487, lng: -93.3660 }, // Bloomington
    "55438": { lat: 44.8387, lng: -93.3980 }, // Bloomington
    "55439": { lat: 44.8787, lng: -93.3880 }, // Edina
    "55441": { lat: 45.0067, lng: -93.4540 }, // Plymouth
    "55442": { lat: 45.0287, lng: -93.4840 }, // Plymouth
    "55443": { lat: 45.1097, lng: -93.3780 }, // Brooklyn Park
    "55444": { lat: 45.0787, lng: -93.3480 }, // Brooklyn Park
    "55446": { lat: 45.0547, lng: -93.5280 }, // Plymouth
    "55447": { lat: 45.0097, lng: -93.5180 }, // Plymouth
    "55448": { lat: 45.1787, lng: -93.3180 }, // Coon Rapids
    "55449": { lat: 45.1987, lng: -93.2180 }, // Blaine

    // Central & Greater Minnesota
    "56435": { lat: 46.7296, lng: -94.6857 }, // Backus / Oshawa
    "56477": { lat: 46.4025, lng: -94.6543 }, // Motley
};

// Memory cache to prevent duplicate database and network fetches
const memoryCache = new Map<string, Coordinates>();
for (const [k, v] of Object.entries(KNOWN_ZIP_COORDINATES)) {
    memoryCache.set(k, v);
}

/**
 * Calculates Great-Circle distance in statute miles between two points using the Haversine formula.
 */
export function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 3958.8; // Earth's mean radius in miles
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

/**
 * Resolves latitude and longitude for a 5-digit US zip code.
 * Follows tiered lookup:
 * 1. Memory / built-in cache
 * 2. Supabase `public.zip_codes` table
 * 3. Supabase `projects` or `worker_profiles` table matching zip
 * 4. Zippopotam.us public geocoder (persists to DB on success)
 */
export async function getZipCoordinates(
    zip?: string | null,
    db?: SupabaseClient | any
): Promise<Coordinates | null> {
    if (!zip) return null;
    const cleanZip = String(zip).match(/\b\d{5}\b/)?.[0] || String(zip).replace(/[^\d]/g, "").slice(0, 5);
    if (!cleanZip || cleanZip.length < 5) return null;

    // 1. Memory / Built-in cache
    if (memoryCache.has(cleanZip)) {
        return memoryCache.get(cleanZip)!;
    }

    // 2. Query Supabase public.zip_codes
    if (db) {
        try {
            const { data: row } = await db
                .from("zip_codes")
                .select("latitude, longitude")
                .eq("zip_code", cleanZip)
                .maybeSingle();

            if (row && row.latitude != null && row.longitude != null) {
                const coords: Coordinates = {
                    lat: Number(row.latitude),
                    lng: Number(row.longitude),
                };
                memoryCache.set(cleanZip, coords);
                return coords;
            }
        } catch {
            // Table read issue; proceed to fallbacks
        }

        // 3. Check existing projects with this zip
        try {
            const { data: projRow } = await db
                .from("projects")
                .select("lat, lng")
                .eq("zip", cleanZip)
                .not("lat", "is", null)
                .gt("lat", 0)
                .limit(1)
                .maybeSingle();

            if (projRow?.lat && projRow?.lng) {
                const coords: Coordinates = {
                    lat: Number(projRow.lat),
                    lng: Number(projRow.lng),
                };
                memoryCache.set(cleanZip, coords);
                return coords;
            }
        } catch {
            // Ignore
        }

        // 4. Check existing worker_profiles with this zip
        try {
            const { data: workerRow } = await db
                .from("worker_profiles")
                .select("lat, lng")
                .eq("home_zip_code", cleanZip)
                .not("lat", "is", null)
                .gt("lat", 0)
                .limit(1)
                .maybeSingle();

            if (workerRow?.lat && workerRow?.lng) {
                const coords: Coordinates = {
                    lat: Number(workerRow.lat),
                    lng: Number(workerRow.lng),
                };
                memoryCache.set(cleanZip, coords);
                return coords;
            }
        } catch {
            // Ignore
        }
    }

    // 5. Query Zippopotam.us with a short 2.5s timeout
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2500);
        const res = await fetch(`https://api.zippopotam.us/us/${cleanZip}`, {
            signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (res.ok) {
            const data = await res.json();
            const place = data?.places?.[0];
            if (place?.latitude && place?.longitude) {
                const coords: Coordinates = {
                    lat: parseFloat(place.latitude),
                    lng: parseFloat(place.longitude),
                };
                memoryCache.set(cleanZip, coords);

                // Asynchronously cache in Supabase public.zip_codes table
                if (db) {
                    db.from("zip_codes")
                        .upsert({
                            zip_code: cleanZip,
                            latitude: coords.lat,
                            longitude: coords.lng,
                            city: place["place name"] || null,
                            state: place["state abbreviation"] || place.state || null,
                        })
                        .then(() => {})
                        .catch(() => {});
                }

                return coords;
            }
        }
    } catch {
        // Network timeout / offline fallback
    }

    return null;
}

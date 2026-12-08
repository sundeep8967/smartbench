export type GpsCaptureStatus =
    | "ok"
    | "permission_denied"
    | "unavailable"
    | "timeout";

export type GeofenceVerdict =
    | "inside"
    | "outside_geofence"
    | "low_accuracy"
    | "permission_denied"
    | "unavailable"
    | "no_project_pin";

export interface GpsReading {
    status: GpsCaptureStatus;
    lat?: number;
    lng?: number;
    accuracyMeters?: number;
    capturedAt: string;
}

export interface GeofenceEvaluation {
    verdict: GeofenceVerdict;
    distanceFeet: number | null;
    accuracyFeet: number | null;
    radiusFeet: number;
    effectiveDistanceFeet: number | null;
    reading: GpsReading;
}

const EARTH_RADIUS_FEET = 20_902_231; // 6,371,000 m * 3.28084

export function haversineFeet(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number
): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) *
            Math.cos(toRad(lat2)) *
            Math.sin(dLng / 2) *
            Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return EARTH_RADIUS_FEET * c;
}

export function evaluateGeofence(
    reading: GpsReading,
    projectLat: number | null | undefined,
    projectLng: number | null | undefined,
    radiusFeet = 500,
    maxAcceptableAccuracyFeet = 150
): GeofenceEvaluation {
    const accuracyFeet =
        reading.accuracyMeters != null
            ? Math.round(reading.accuracyMeters * 3.28084)
            : null;

    if (reading.status === "permission_denied") {
        return {
            verdict: "permission_denied",
            distanceFeet: null,
            accuracyFeet,
            radiusFeet,
            effectiveDistanceFeet: null,
            reading,
        };
    }

    if (
        reading.status !== "ok" ||
        typeof reading.lat !== "number" ||
        typeof reading.lng !== "number" ||
        !Number.isFinite(reading.lat) ||
        !Number.isFinite(reading.lng)
    ) {
        return {
            verdict: "unavailable",
            distanceFeet: null,
            accuracyFeet,
            radiusFeet,
            effectiveDistanceFeet: null,
            reading,
        };
    }

    if (
        projectLat == null ||
        projectLng == null ||
        (projectLat === 0 && projectLng === 0)
    ) {
        return {
            verdict: "no_project_pin",
            distanceFeet: null,
            accuracyFeet,
            radiusFeet,
            effectiveDistanceFeet: null,
            reading,
        };
    }

    if (accuracyFeet !== null && accuracyFeet > maxAcceptableAccuracyFeet) {
        const dist = Math.round(
            haversineFeet(reading.lat, reading.lng, projectLat, projectLng)
        );
        return {
            verdict: "low_accuracy",
            distanceFeet: dist,
            accuracyFeet,
            radiusFeet,
            effectiveDistanceFeet: Math.max(0, dist - accuracyFeet),
            reading,
        };
    }

    const distanceFeet = Math.round(
        haversineFeet(reading.lat, reading.lng, projectLat, projectLng)
    );
    const effectiveDistanceFeet = Math.max(
        0,
        distanceFeet - (accuracyFeet ?? 0)
    );

    return {
        verdict:
            effectiveDistanceFeet <= radiusFeet ? "inside" : "outside_geofence",
        distanceFeet,
        accuracyFeet,
        radiusFeet,
        effectiveDistanceFeet,
        reading,
    };
}

export function captureFreshGps(timeoutMs = 8000): Promise<GpsReading> {
    const capturedAt = new Date().toISOString();
    if (typeof navigator === "undefined" || !navigator.geolocation) {
        return Promise.resolve({ status: "unavailable", capturedAt });
    }

    return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                resolve({
                    status: "ok",
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    accuracyMeters: pos.coords.accuracy,
                    capturedAt: new Date().toISOString(),
                });
            },
            (err) => {
                if (err.code === 1) {
                    resolve({ status: "permission_denied", capturedAt });
                } else if (err.code === 3) {
                    resolve({ status: "timeout", capturedAt });
                } else {
                    resolve({ status: "unavailable", capturedAt });
                }
            },
            {
                enableHighAccuracy: true,
                maximumAge: 0,
                timeout: timeoutMs,
            }
        );
    });
}

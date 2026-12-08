import { describe, it, expect } from "vitest";
import { evaluateGeofence, haversineFeet } from "./geofence";

describe("geofence.ts", () => {
    const projectLat = 44.6726;
    const projectLng = -93.2567;

    it("returns inside when distance - accuracy <= radius", () => {
        // ~100 ft away, 10m (~33ft) accuracy, 500ft radius -> inside
        const res = evaluateGeofence(
            { status: "ok", lat: 44.67285, lng: -93.2567, accuracyMeters: 10, capturedAt: new Date().toISOString() },
            projectLat,
            projectLng,
            500
        );
        expect(res.verdict).toBe("inside");
        expect(res.distanceFeet).toBeLessThan(500);
    });

    it("returns outside_geofence when distance - accuracy > radius", () => {
        // ~4.8 km away
        const res = evaluateGeofence(
            { status: "ok", lat: 44.715, lng: -93.2567, accuracyMeters: 10, capturedAt: new Date().toISOString() },
            projectLat,
            projectLng,
            500
        );
        expect(res.verdict).toBe("outside_geofence");
        expect(res.distanceFeet).toBeGreaterThan(500);
    });

    it("returns low_accuracy when accuracyMeters > 150 ft (~46m)", () => {
        const res = evaluateGeofence(
            { status: "ok", lat: projectLat, lng: projectLng, accuracyMeters: 100, capturedAt: new Date().toISOString() },
            projectLat,
            projectLng,
            500
        );
        expect(res.verdict).toBe("low_accuracy");
    });

    it("distinguishes permission_denied and unavailable", () => {
        expect(
            evaluateGeofence({ status: "permission_denied", capturedAt: new Date().toISOString() }, projectLat, projectLng, 500).verdict
        ).toBe("permission_denied");
        expect(
            evaluateGeofence({ status: "unavailable", capturedAt: new Date().toISOString() }, projectLat, projectLng, 500).verdict
        ).toBe("unavailable");
    });

    it("returns no_project_pin when project lat/lng is missing or NaN", () => {
        expect(
            evaluateGeofence(
                { status: "ok", lat: projectLat, lng: projectLng, accuracyMeters: 10, capturedAt: new Date().toISOString() },
                null,
                null,
                500
            ).verdict
        ).toBe("no_project_pin");
        expect(
            evaluateGeofence(
                { status: "ok", lat: NaN, lng: projectLng, accuracyMeters: 10, capturedAt: new Date().toISOString() },
                projectLat,
                projectLng,
                500
            ).verdict
        ).toBe("unavailable");
    });

    it("computes haversineFeet accurately", () => {
        expect(haversineFeet(projectLat, projectLng, projectLat, projectLng)).toBe(0);
    });
});

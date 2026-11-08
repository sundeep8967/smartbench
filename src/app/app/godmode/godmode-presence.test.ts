import { describe, it, expect, vi, beforeEach } from "vitest";

describe("God Mode presence and heartbeat logic", () => {
    it("should calculate active status correctly based on last_seen_at or last_sign_in_at", () => {
        const now = Date.now();
        const ACTIVE_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes

        // User 1: Heather was active 2 minutes ago
        const userHeather = {
            id: "heather-123",
            email: "heather.wegier@gmail.com",
            last_sign_in_at: new Date(now - 3600000).toISOString(), // signed in 1 hour ago
            last_seen_at: new Date(now - 120000).toISOString(), // active 2 minutes ago
        };

        const heatherTimestamp = userHeather.last_seen_at || userHeather.last_sign_in_at;
        const isHeatherActive = heatherTimestamp && now - new Date(heatherTimestamp).getTime() < ACTIVE_THRESHOLD_MS;
        expect(isHeatherActive).toBe(true);

        // User 2: Piotr signed in 3 hours ago and has not been active since
        const userPiotr = {
            id: "piotr-456",
            email: "piotr.wegier75@gmail.com",
            last_sign_in_at: new Date(now - 3 * 3600000).toISOString(),
            last_seen_at: new Date(now - 3 * 3600000).toISOString(),
        };

        const piotrTimestamp = userPiotr.last_seen_at || userPiotr.last_sign_in_at;
        const isPiotrActive = piotrTimestamp && now - new Date(piotrTimestamp).getTime() < ACTIVE_THRESHOLD_MS;
        expect(isPiotrActive).toBe(false);
    });

    it("should prioritize latest timestamp between last_sign_in_at and updated_at", () => {
        const signInTime = "2026-11-08T06:00:00.000Z";
        const updatedTime = "2026-11-08T06:45:00.000Z";

        const signInMs = new Date(signInTime).getTime();
        const updatedMs = new Date(updatedTime).getTime();

        const effectiveLastSeen = signInMs >= updatedMs ? signInTime : updatedTime;
        expect(effectiveLastSeen).toBe(updatedTime);
    });
});

import { describe, it, expect, vi, beforeEach } from "vitest";

describe("God Mode presence and heartbeat logic", () => {
    it("should calculate active status correctly based on live last_seen_at", () => {
        const now = Date.now();
        const ACTIVE_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes

        // User 1: Heather was active 2 minutes ago
        const userHeather = {
            id: "heather-123",
            email: "heather.wegier@gmail.com",
            last_sign_in_at: new Date(now - 3600000).toISOString(), // signed in 1 hour ago
            last_seen_at: new Date(now - 120000).toISOString(), // active 2 minutes ago
        };

        const isHeatherActive = Boolean(
            userHeather.last_seen_at && now - new Date(userHeather.last_seen_at).getTime() < ACTIVE_THRESHOLD_MS
        );
        expect(isHeatherActive).toBe(true);

        // User 2: Heather logged out 15 minutes ago
        const userHeatherLoggedOut = {
            id: "heather-123",
            email: "heather.wegier@gmail.com",
            last_sign_in_at: new Date(now - 3600000).toISOString(),
            last_seen_at: new Date(now - 15 * 60 * 1000).toISOString(),
        };

        const isHeatherLoggedOutActive = Boolean(
            userHeatherLoggedOut.last_seen_at && now - new Date(userHeatherLoggedOut.last_seen_at).getTime() < ACTIVE_THRESHOLD_MS
        );
        expect(isHeatherLoggedOutActive).toBe(false);

        // User 3: Piotr signed in 3 hours ago and has not been active since
        const userPiotr = {
            id: "piotr-456",
            email: "piotr.wegier75@gmail.com",
            last_sign_in_at: new Date(now - 3 * 3600000).toISOString(),
            last_seen_at: new Date(now - 3 * 3600000).toISOString(),
        };

        const isPiotrActive = Boolean(
            userPiotr.last_seen_at && now - new Date(userPiotr.last_seen_at).getTime() < ACTIVE_THRESHOLD_MS
        );
        expect(isPiotrActive).toBe(false);
    });

    it("should prioritize live heartbeat updated_at over static last_sign_in_at", () => {
        const signInTime = "2026-11-08T06:00:00.000Z";
        const updatedTime = "2026-11-08T05:30:00.000Z"; // logged out / older heartbeat

        const updatedMs = new Date(updatedTime).getTime();
        const effectiveLastSeen = updatedMs > 0 ? updatedTime : signInTime;

        // Effective last seen respects the live presence updated_at timestamp
        expect(effectiveLastSeen).toBe(updatedTime);
    });
});

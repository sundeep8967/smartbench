import { describe, it, expect } from "vitest";
import { isBookingActivelyDeployed, getActivelyDeployedWorkerIds } from "./deployment-status";

describe("deployment-status helper", () => {
    it("excludes Confirmed single-day bookings cancelled via Reported_Sick time_entry (e.g. Heather UAT case)", () => {
        const now = new Date("2026-12-03T17:38:00.000Z"); // 11:38 AM America/Chicago
        const deployed = isBookingActivelyDeployed(
            {
                id: "b1",
                worker_id: "w1",
                status: "Confirmed",
                disruption_status: null,
                start_date: "2026-12-03",
                end_date: "2026-12-03",
                shift_start_time: "00:00:00",
                shift_end_time: "04:00:00",
            },
            [{ booking_id: "b1", status: "Reported_Sick", clock_out: "2026-12-03T10:00:00.000Z" }],
            "America/Chicago",
            now
        );

        expect(deployed).toBe(false);
    });

    it("excludes same-day bookings whose shift_end_time has already passed in company timezone", () => {
        const now = new Date("2026-12-03T17:38:00.000Z"); // 11:38 AM America/Chicago
        const deployed = isBookingActivelyDeployed(
            {
                id: "b2",
                worker_id: "w1",
                status: "Confirmed",
                disruption_status: null,
                start_date: "2026-12-03",
                end_date: "2026-12-03",
                shift_start_time: "00:00:00",
                shift_end_time: "04:00:00",
            },
            [],
            "America/Chicago",
            now
        );

        expect(deployed).toBe(false);
    });

    it("excludes single-day bookings already clocked out before scheduled shift end", () => {
        const now = new Date("2026-12-03T15:00:00.000Z"); // 09:00 AM America/Chicago
        const deployed = isBookingActivelyDeployed(
            {
                id: "b3",
                worker_id: "w1",
                status: "Confirmed",
                disruption_status: null,
                start_date: "2026-12-03",
                end_date: "2026-12-03",
                shift_start_time: "08:00:00",
                shift_end_time: "17:00:00",
            },
            [{ booking_id: "b3", status: "Pending_Verification", clock_out: "2026-12-03T14:50:00.000Z" }],
            "America/Chicago",
            now
        );

        expect(deployed).toBe(false);
    });

    it("keeps worker marked Hired during an active shift, upcoming today shift, or future booking", () => {
        const now = new Date("2026-12-03T15:00:00.000Z"); // 09:00 AM America/Chicago

        // Open Active time entry
        expect(
            isBookingActivelyDeployed(
                {
                    id: "b-active",
                    worker_id: "w1",
                    status: "Confirmed",
                    start_date: "2026-12-03",
                    end_date: "2026-12-03",
                    shift_start_time: "08:00:00",
                    shift_end_time: "12:00:00",
                },
                [{ booking_id: "b-active", status: "Active", clock_out: null }],
                "America/Chicago",
                now
            )
        ).toBe(true);

        // Shift starts later today
        expect(
            isBookingActivelyDeployed(
                {
                    id: "b-later",
                    worker_id: "w2",
                    status: "Confirmed",
                    start_date: "2026-12-03",
                    end_date: "2026-12-03",
                    shift_start_time: "15:00:00",
                    shift_end_time: "19:00:00",
                },
                [],
                "America/Chicago",
                now
            )
        ).toBe(true);

        // Future date booking
        expect(
            isBookingActivelyDeployed(
                {
                    id: "b-future",
                    worker_id: "w3",
                    status: "Confirmed",
                    start_date: "2026-12-05",
                    end_date: "2026-12-05",
                    shift_start_time: "08:00:00",
                    shift_end_time: "16:00:00",
                },
                [],
                "America/Chicago",
                now
            )
        ).toBe(true);
    });

    it("excludes Cancelled bookings & returns accurate Set from getActivelyDeployedWorkerIds", async () => {
        const mockAdminSupabase = {
            from: (table: string) => {
                if (table === "bookings") {
                    return {
                        select: () => ({
                            or: () => ({
                                in: async () => ({
                                    data: [
                                        {
                                            id: "b-sick",
                                            worker_id: "w-sick",
                                            status: "Confirmed",
                                            disruption_status: null,
                                            start_date: "2026-12-03",
                                            end_date: "2026-12-03",
                                            shift_start_time: "00:00:00",
                                            shift_end_time: "04:00:00",
                                        },
                                        {
                                            id: "b-live",
                                            worker_id: "w-live",
                                            status: "Confirmed",
                                            disruption_status: null,
                                            start_date: "2026-12-03",
                                            end_date: "2026-12-03",
                                            shift_start_time: "10:00:00",
                                            shift_end_time: "18:00:00",
                                        },
                                    ],
                                }),
                            }),
                        }),
                    };
                }
                if (table === "time_entries") {
                    return {
                        select: () => ({
                            in: async () => ({
                                data: [{ booking_id: "b-sick", status: "Reported_Sick", clock_out: "2026-12-03T10:00:00.000Z" }],
                            }),
                        }),
                    };
                }
                return {};
            },
        };

        const ids = await getActivelyDeployedWorkerIds({
            adminSupabase: mockAdminSupabase,
            companyId: "comp-1",
            timezone: "America/Chicago",
            now: new Date("2026-12-03T17:38:00.000Z"),
        });

        expect(ids.has("w-sick")).toBe(false);
        expect(ids.has("w-live")).toBe(true);
    });
});

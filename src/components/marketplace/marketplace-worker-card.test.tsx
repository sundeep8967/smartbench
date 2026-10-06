import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import React from "react";
import { MarketplaceWorkerCard, WorkerData } from "./marketplace-worker-card";

const mockWorker: WorkerData = {
    id: "w-1",
    user_id: "u-1",
    display_name: "Marcus Doe",
    photo_url: null,
    home_zip_code: "55401",
    lender_city: "Minneapolis",
    lender_state: "MN",
    primary_role: {
        id: "r-1",
        trade_id: "t-1",
        trade_name: "Plumbing",
        role_name: "Master Plumber",
        years_of_experience: 10,
        average_rating: 4.9,
        sectors: ["Commercial", "Residential"],
        project_types: [],
        specialties: [
            { id: "s-1", name: "Sewer & Water" },
            { id: "s-2", name: "Drain Tech" },
        ],
    },
    secondary_roles: [
        {
            id: "r-2",
            trade_id: "t-2",
            trade_name: "Carpentry",
            role_name: "Framing Carpenter",
            years_of_experience: 1,
            average_rating: 4.8,
            sectors: ["Residential"],
            specialties: [{ id: "s-3", name: "Wood Stud Framing" }],
        },
        {
            id: "r-3",
            trade_id: "t-3",
            trade_name: "Painting",
            role_name: "Painter",
            years_of_experience: 1,
            average_rating: 4.5,
        },
    ],
    certifications: [
        { id: "c-1", name: "MN Master Plumber", expiration_date: null, document_url: null },
        { id: "c-2", name: "OSHA 30", expiration_date: null, document_url: null },
    ],
    trade: "Plumber",
    skills: null,
    tools_equipment: null,
    languages: null,
    hourly_rate: 50, // 50 * 1.30 = $65/hr
    shifts_worked: 6,
    on_time_pct: 100,
    overall_rating: "4.9",
    review_count: 12,
    long_term_eligible: true,
    same_day_opt_in: true,
    reliability_score: 98,
    avg_response_time_minutes: 15,
    minimum_shift_length_hours: 4,
    start_date: null,
    end_date: null,
    distance: null,
    lender_company_id: null,
    lender_break_policy: null,
    lender_lunch_policy: null,
    lender_insurances: null,
    fulfillment_score: null,
    reliable_partner: true,
};

describe("MarketplaceWorkerCard Component", () => {
    it("renders DEFAULT CARD with primary role at top and secondary roles at bottom", () => {
        render(
            <MarketplaceWorkerCard
                worker={mockWorker}
                isFav={false}
                isInCart={false}
                searchQuery=""
                onFavorite={() => {}}
                onDm={() => {}}
                onViewProfile={() => {}}
            />
        );

        // Header role: Primary Role
        expect(screen.getByText("Master Plumber")).toBeDefined();
        // Location
        expect(screen.getByText("Minneapolis, MN")).toBeDefined();
        // Stats: 10 yrs, 4.9, 6 Shifts
        expect(screen.getByText("10 yrs")).toBeDefined();
        expect(screen.getByText("6 Shifts")).toBeDefined();

        // Rate
        expect(screen.getByText("$65")).toBeDefined();

        // Bottom section: SECONDARY ROLES title
        expect(screen.getByText("SECONDARY ROLES")).toBeDefined();
        expect(screen.getByText("Framing Carpenter")).toBeDefined();
        expect(screen.getByText("Painter")).toBeDefined();
    });

    it("renders SEARCH MATCHES PRIMARY ROLE with highlighted matched pills", () => {
        render(
            <MarketplaceWorkerCard
                worker={mockWorker}
                isFav={false}
                isInCart={false}
                searchQuery="Residential"
                selectedCertifications={["OSHA 30"]}
                onFavorite={() => {}}
                onDm={() => {}}
                onViewProfile={() => {}}
            />
        );

        // Header: still Master Plumber (Primary role)
        expect(screen.getByText("Master Plumber")).toBeDefined();
        expect(screen.queryByText("(2nd)")).toBeNull();

        // Highlighted pill: Residential with star
        expect(screen.getByText("Residential")).toBeDefined();
        // Highlighted credential: OSHA 30 (acronym preserved)
        expect(screen.getByText("OSHA 30")).toBeDefined();

        // Bottom section: still SECONDARY ROLES
        expect(screen.getByText("SECONDARY ROLES")).toBeDefined();
    });

    it("renders category titles in uppercase but pills in standard capitalization (preserving OSHA)", () => {
        render(
            <MarketplaceWorkerCard
                worker={mockWorker}
                isFav={false}
                isInCart={false}
                searchQuery=""
                onFavorite={() => {}}
                onDm={() => {}}
                onViewProfile={() => {}}
            />
        );

        // Category headers remain capitalized (uppercase)
        expect(screen.getByText("SECTOR & PROJECT TYPE")).toBeDefined();
        expect(screen.getByText("SPECIALTIES")).toBeDefined();
        expect(screen.getByText("CREDENTIALS")).toBeDefined();
        expect(screen.getByText("SECONDARY ROLES")).toBeDefined();

        // Pills have standard capitalization (NOT all-caps)
        expect(screen.getByText("Commercial")).toBeDefined();
        expect(screen.getByText("Residential")).toBeDefined();
        expect(screen.getByText("Sewer & Water")).toBeDefined();
        expect(screen.getByText("Drain Tech")).toBeDefined();

        // Acronyms like OSHA are preserved
        expect(screen.getByText("OSHA 30")).toBeDefined();
    });

    it("renders SEARCH MATCHES SECONDARY ROLE with (2nd) tag and PRIMARY ROLE at bottom", () => {
        render(
            <MarketplaceWorkerCard
                worker={mockWorker}
                isFav={false}
                isInCart={false}
                searchQuery="Framing Carpenter"
                onFavorite={() => {}}
                onDm={() => {}}
                onViewProfile={() => {}}
            />
        );

        // Header: displays Framing Carpenter with (2nd) tag
        expect(screen.getByText("Framing Carpenter")).toBeDefined();
        expect(screen.getByText("(2nd)")).toBeDefined();

        // Bottom section: shows PRIMARY ROLE
        expect(screen.getByText("PRIMARY ROLE")).toBeDefined();
        expect(screen.getByText("Master Plumber")).toBeDefined();
    });

    it("abbreviates full state name to 2-letter abbreviation on card (e.g. Lakeville, Minnesota -> Lakeville, MN)", () => {
        const workerWithFullState: WorkerData = {
            ...mockWorker,
            lender_city: "Lakeville",
            lender_state: "Minnesota",
        };

        render(
            <MarketplaceWorkerCard
                worker={workerWithFullState}
                isFav={false}
                isInCart={false}
                searchQuery=""
                onFavorite={() => {}}
                onDm={() => {}}
                onViewProfile={() => {}}
            />
        );

        expect(screen.getByText("Lakeville, MN")).toBeDefined();
    });

    it("displays distance in miles on card when distance is available", () => {
        const workerWithDistance: WorkerData = {
            ...mockWorker,
            lender_city: "Lakeville",
            lender_state: "MN",
            distance: 23,
        };

        render(
            <MarketplaceWorkerCard
                worker={workerWithDistance}
                isFav={false}
                isInCart={false}
                searchQuery=""
                onFavorite={() => {}}
                onDm={() => {}}
                onViewProfile={() => {}}
            />
        );

        expect(screen.getByText("Lakeville, MN • 23 mi away")).toBeDefined();
    });
});


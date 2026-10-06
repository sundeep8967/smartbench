import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import React from "react";

import { CheckoutStep1Projects } from "./checkout-step-1-projects";
import { CheckoutStep2Insurance } from "./checkout-step-2-insurance";
import { CheckoutStep3Credentials } from "./checkout-step-3-credentials";
import { CheckoutStep4LegalPayment } from "./checkout-step-4-legal-payment";
import { CheckoutStep5Success } from "./checkout-step-5-success";
import { CheckoutOrderSummary } from "./checkout-order-summary";

// Mock next/navigation
vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn() }),
}));

// Mock Stripe Checkout Provider
vi.mock("@/components/checkout/stripe-checkout-form", () => ({
    CheckoutStripeProvider: () => <div data-testid="stripe-provider">Stripe Provider Mock</div>,
}));

describe("Checkout Steps Layout Spacing", () => {
    afterEach(() => {
        cleanup();
        document.body.innerHTML = '';
    });
    const mockCartItems = [
        {
            id: "item-1",
            employee_user: { full_name: "Heather W." },
            role_title: "Journeyman Plumber",
            hourly_rate: 65,
            start_date: "2026-10-10",
            end_date: "2026-10-15",
            borrower_company_id: "comp-1",
        },
    ];

    const mockAssignments = {
        "item-1": {
            projectId: "proj-1",
            projectName: "Downtown Highrise",
            siteAddress: "123 Main St, Minneapolis, MN",
            supervisorName: "John Doe",
            supervisorPhone: "(612) 555-0100",
        },
    };

    it("Step 1 (Projects): renders heading with flex flex-col gap-6 standard spacing container", () => {
        const { container } = render(
            <CheckoutStep1Projects
                cartItems={mockCartItems}
                projects={[{ id: "proj-1", name: "Downtown Highrise" }]}
                assignments={mockAssignments}
                onUpdateAssignment={vi.fn()}
                onNext={vi.fn()}
            />
        );

        const heading = screen.getByRole("heading", { name: /Assign Supervisors to Workers/i });
        expect(heading).toBeInTheDocument();

        // The heading container must be wrapped within a flex flex-col gap-6 layout
        const flexContainer = heading.closest(".flex.flex-col.gap-6");
        expect(flexContainer).not.toBeNull();
    });

    it("Step 2 (Insurance): renders heading with flex flex-col gap-6 standard spacing container", () => {
        const { container } = render(
            <CheckoutStep2Insurance
                cartItems={mockCartItems}
                lenderInsurance={[]}
                insuranceApproved={false}
                onToggleApproval={vi.fn()}
                onNext={vi.fn()}
                onBack={vi.fn()}
            />
        );

        const heading = screen.getByRole("heading", { name: /Review Lending Company Insurance/i });
        expect(heading).toBeInTheDocument();

        const flexContainer = heading.closest(".flex.flex-col.gap-6");
        expect(flexContainer).not.toBeNull();
    });

    it("Step 2 (Insurance): renders all 3 insurance cards with two-column variables and View PDF links", () => {
        render(
            <CheckoutStep2Insurance
                cartItems={mockCartItems}
                lenderInsurance={[
                    {
                        company_id: "comp-1",
                        company_name: "Peter Construction",
                        policies: [
                            {
                                insurance_type: "Automobile_Liability",
                                carrier_name: "Allstate Ins Group",
                                policy_number: "abc123",
                                expiration_date: "2026-10-29",
                                auto_csl_limit: 1111111,
                                auto_covered_autos: ["any_auto"],
                                auto_additional_insured: true,
                                blanket_waiver_of_subrogation: true,
                            },
                            {
                                insurance_type: "Workers_Compensation",
                                carrier_name: "Travelers Ins Co",
                                policy_number: "wc-987",
                                expiration_date: "2026-10-29",
                                aee_coverage_type: "Blanket",
                                wc_part1_type: "Statutory Limits",
                                wc_part2_employer_liability_limit: 1000000,
                                wc_specific_states: ["MN", "WI"],
                                blanket_waiver_of_subrogation: true,
                            },
                            {
                                insurance_type: "General_Liability",
                                carrier_name: "The Hartford",
                                policy_number: "gl-654",
                                expiration_date: "2026-10-29",
                                additional_insured_type: "Blanket",
                                per_occurrence_limit: 1000000,
                                general_aggregate_limit: 2000000,
                                blanket_waiver_of_subrogation: true,
                            },
                        ],
                    },
                ]}
                insuranceApproved={false}
                onToggleApproval={vi.fn()}
                onNext={vi.fn()}
                onBack={vi.fn()}
            />
        );

        // Header: lender name & supplying worker
        expect(screen.getByText(/LENDER 1: Peter Construction/i)).toBeInTheDocument();
        expect(screen.getByText(/Supplying: Heather W\. \(Journeyman Plumber\)/i)).toBeInTheDocument();

        // 3 Insurance Cards
        expect(screen.getByRole("heading", { name: /AUTOMOBILE LIABILITY/i })).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: /WORKERS COMPENSATION/i })).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: /GENERAL LIABILITY/i })).toBeInTheDocument();

        // Auto card variables
        expect(screen.getByText("Allstate Ins Group")).toBeInTheDocument();
        expect(screen.getByText("abc123")).toBeInTheDocument();
        expect(screen.getByText("$1,111,111")).toBeInTheDocument();
        expect(screen.getByText("any_auto")).toBeInTheDocument();

        // WC card variables
        expect(screen.getByText("Travelers Ins Co")).toBeInTheDocument();
        expect(screen.getByText("wc-987")).toBeInTheDocument();

        // GL card variables
        expect(screen.getByText("The Hartford")).toBeInTheDocument();
        expect(screen.getByText("gl-654")).toBeInTheDocument();

        // View PDF links (3 total, one per card)
        const pdfLinks = screen.getAllByRole("link", { name: /View PDF/i });
        expect(pdfLinks).toHaveLength(3);
    });

    it("Step 3 (Credentials): renders heading with flex flex-col gap-6 standard spacing container", () => {
        const { container } = render(
            <CheckoutStep3Credentials
                cartItems={mockCartItems}
                credsApproved={false}
                onToggleApproval={vi.fn()}
                onNext={vi.fn()}
                onBack={vi.fn()}
            />
        );

        const heading = screen.getByRole("heading", { name: /Worker Credentials & Qualifications/i });
        expect(heading).toBeInTheDocument();

        const flexContainer = heading.closest(".flex.flex-col.gap-6");
        expect(flexContainer).not.toBeNull();
    });

    it("Step 4 (Legal & Payment): renders heading with flex flex-col gap-6 standard spacing container", () => {
        const { container } = render(
            <CheckoutStep4LegalPayment
                cartItems={mockCartItems}
                projectAssignments={mockAssignments}
                totalAmount={1500}
                paymentMethodId="pm_123"
                onSelectPaymentMethod={vi.fn()}
                savedPaymentMethods={[]}
                onConfirmBooking={vi.fn()}
                processing={false}
                onBack={vi.fn()}
            />
        );

        const heading = screen.getByRole("heading", { name: /Secondment Work Orders & Payment Authorization/i });
        expect(heading).toBeInTheDocument();

        const flexContainer = heading.closest(".flex.flex-col.gap-6");
        expect(flexContainer).not.toBeNull();
    });

    it("Step 5 (Success): renders with flex flex-col gap-6 standard spacing container", () => {
        const { container } = render(
            <CheckoutStep5Success bookingResults={[]} />
        );

        const heading = screen.getByRole("heading", { name: /Pre-Authorization Placed & Dispatched!/i });
        expect(heading).toBeInTheDocument();

        const flexContainer = heading.closest(".flex.flex-col.gap-6");
        expect(flexContainer).not.toBeNull();
    });

    it("Order Summary: renders with flex flex-col gap-5 container", () => {
        const { container } = render(
            <CheckoutOrderSummary
                cartItems={mockCartItems}
                projectAssignments={mockAssignments}
                step={1}
                totalAmount={1500}
            />
        );

        const heading = screen.getByRole("heading", { name: /Order Summary & Charge Breakdown/i });
        expect(heading).toBeInTheDocument();

        const flexContainer = heading.closest(".flex.flex-col.gap-5");
        expect(flexContainer).not.toBeNull();
    });
});

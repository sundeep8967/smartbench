import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import React from "react";

import { CheckoutStep1Projects } from "./checkout-step-1-projects";
import { CheckoutStep2Insurance } from "./checkout-step-2-insurance";
import { CheckoutStep3Credentials } from "./checkout-step-3-credentials";
import { CheckoutStep4LegalPayment } from "./checkout-step-4-legal-payment";
import { CheckoutStep5Success } from "./checkout-step-5-success";
import { CheckoutOrderSummary } from "./checkout-order-summary";
import { CheckoutProgressBar } from "./checkout-progress-bar";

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

        const heading = screen.getByRole("heading", { name: /^Worker Credentials$/i });
        expect(heading).toBeInTheDocument();
        expect(heading.textContent?.trim()).toBe("Worker Credentials");
        expect(screen.queryByText(/& Qualifications/i)).toBeNull();

        const flexContainer = heading.closest(".flex.flex-col.gap-6");
        expect(flexContainer).not.toBeNull();
    });

    it("Step 3 (Credentials): dynamically categorizes worker credentials without static plumber license", () => {
        const carpWorkerCartItems = [
            {
                id: "item-carp",
                employee_user: { full_name: "Paul Hello" },
                lender_company: { name: "Hello Construction" },
                role_title: "Finish Carpenter",
                employee_profile: { years_of_experience: 11 },
                certifications: [
                    {
                        id: "c-1",
                        name: "Journeyman Carpenter License",
                        credential_type: "license",
                        expiration_date: "2027-08-31",
                        cert_number: "MN-JRN-CARP-7721",
                        document_url: "/docs/carp-license.pdf",
                    },
                    {
                        id: "c-2",
                        name: "OSHA 30-Hour Construction Safety",
                        credential_type: "training_cert",
                        expiration_date: "2028-05-15",
                        cert_number: "OSHA30-MN-49921",
                        document_url: "/docs/osha30.pdf",
                    },
                ],
            },
        ];

        render(
            <CheckoutStep3Credentials
                cartItems={carpWorkerCartItems}
                credsApproved={false}
                onToggleApproval={vi.fn()}
                onNext={vi.fn()}
                onBack={vi.fn()}
            />
        );

        // Header
        expect(screen.getByText(/PAUL HELLO/i)).toBeInTheDocument();
        expect(screen.getByText(/Hello Construction/i)).toBeInTheDocument();

        // Should show "STATE & MUNICIPAL LICENSES" category
        expect(screen.getByText("STATE & MUNICIPAL LICENSES")).toBeInTheDocument();
        expect(screen.getByText("Journeyman Carpenter License")).toBeInTheDocument();

        // Should show "TRAINING CERTIFICATES" category
        expect(screen.getByText("TRAINING CERTIFICATES")).toBeInTheDocument();
        expect(screen.getByText("OSHA 30-Hour Construction Safety")).toBeInTheDocument();

        // Must NOT show the old hardcoded plumber license
        expect(screen.queryByText("State Journeyman Plumber License (MN/WI)")).not.toBeInTheDocument();

        // Since worker has NO employer designation, the notice MUST NOT appear
        expect(screen.queryByText(/Competent Person designations are employer-specific/i)).not.toBeInTheDocument();
    });

    it("Step 3 (Credentials): renders employer designation notice only when designation exists", () => {
        const workerWithDesignation = [
            {
                id: "item-desig",
                employee_user: { full_name: "Alex Smith" },
                lender_company: { name: "SafeWorks LLC" },
                role_title: "Safety Coordinator",
                certifications: [
                    {
                        id: "c-desig-1",
                        name: "Excavation & Trenching Competent Person (29 CFR 1926)",
                        credential_type: "designation",
                        appointing_employer: "SafeWorks LLC",
                        issue_date: "2026-01-15",
                    },
                ],
            },
        ];

        render(
            <CheckoutStep3Credentials
                cartItems={workerWithDesignation}
                credsApproved={false}
                onToggleApproval={vi.fn()}
                onNext={vi.fn()}
                onBack={vi.fn()}
            />
        );

        // Section header
        expect(screen.getByText("EMPLOYER DESIGNATIONS")).toBeInTheDocument();
        expect(screen.getByText("Excavation & Trenching Competent Person (29 CFR 1926)")).toBeInTheDocument();

        // Notice banner MUST be present
        expect(screen.getByText(/Competent Person designations are employer-specific \(OSHA 1926.32\)/i)).toBeInTheDocument();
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

        const heading = screen.getByRole("heading", { name: /^Secondment Work Orders & Payment Authorization$/i });
        expect(heading).toBeInTheDocument();
        expect(heading.textContent?.trim()).toBe("Secondment Work Orders & Payment Authorization");

        // Subtitle and Section A extra labels should be removed
        expect(screen.queryByText(/Review individual worker secondment addendums/i)).toBeNull();
        expect(screen.queryByText(/Orders? Required/i)).toBeNull();
        expect(screen.queryByText(/Individual agreements govern each worker placement/i)).toBeNull();

        // Download PDF link in card header
        expect(screen.getAllByText("Download PDF")[0]).toBeInTheDocument();
        expect(screen.queryByText(/Download Full PDF/i)).toBeNull();
        expect(screen.queryByText(/Governing Law/i)).toBeNull();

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

    it("CheckoutProgressBar: renders symmetric 4-column layout and terminates exactly at Step 4 without overshoot", () => {
        const { container, rerender } = render(<CheckoutProgressBar currentStep={4} />);

        // Verify all 4 step titles rendered
        expect(screen.getByText("Projects")).toBeInTheDocument();
        expect(screen.getByText("Insurance")).toBeInTheDocument();
        expect(screen.getByText("Credentials")).toBeInTheDocument();
        expect(screen.getByText("Legal & Payment")).toBeInTheDocument();

        // Check grid layout has 4 columns
        const grid = container.querySelector(".grid.grid-cols-4");
        expect(grid).not.toBeNull();

        // Background line must strictly span from 12.5% to 12.5% (75% span)
        const bgLine = container.querySelector(".bg-gray-200.top-4");
        expect(bgLine?.className).toContain("left-[12.5%]");
        expect(bgLine?.className).toContain("right-[12.5%]");

        // Active line at Step 4 must be exactly 75% wide (from 12.5% to 87.5%, ending precisely at step 4 circle center with 0 overshoot)
        const activeLine = container.querySelector(".bg-\\[\\#1e3a8a\\].top-4");
        expect(activeLine).not.toBeNull();
        expect((activeLine as HTMLElement).style.width).toBe("75%");

        // Rerender at Step 1: width is 0%
        rerender(<CheckoutProgressBar currentStep={1} />);
        expect((container.querySelector(".bg-\\[\\#1e3a8a\\].top-4") as HTMLElement).style.width).toBe("0%");

        // Rerender at Step 2: width is 25% (1/3 of 75%)
        rerender(<CheckoutProgressBar currentStep={2} />);
        expect((container.querySelector(".bg-\\[\\#1e3a8a\\].top-4") as HTMLElement).style.width).toBe("25%");

        // Rerender at Step 3: width is 50% (2/3 of 75%)
        rerender(<CheckoutProgressBar currentStep={3} />);
        expect((container.querySelector(".bg-\\[\\#1e3a8a\\].top-4") as HTMLElement).style.width).toBe("50%");
    });
});

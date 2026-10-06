import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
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

        const heading = screen.getByRole("heading", { name: /Review Lending Company Insurance Credentials/i });
        expect(heading).toBeInTheDocument();

        const flexContainer = heading.closest(".flex.flex-col.gap-6");
        expect(flexContainer).not.toBeNull();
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

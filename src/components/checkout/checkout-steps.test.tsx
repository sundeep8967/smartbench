import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import React from "react";

import { CheckoutStep1Projects } from "./checkout-step-1-projects";
import { CheckoutStep2Insurance } from "./checkout-step-2-insurance";
import { CheckoutStep3Credentials } from "./checkout-step-3-credentials";
import { CheckoutStep4LegalPayment } from "./checkout-step-4-legal-payment";
import { CheckoutStep5Success } from "./checkout-step-5-success";
import { CheckoutStep6Cancellation } from "./checkout-step-6-cancellation";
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

    it("Step 1 (Projects): renders supervisor options filtered by role", () => {
        const mockSupervisors = [
            { id: "sup-1", name: "Piotr Wegier", phone: "(651) 494-4944", role: "Admin" },
            { id: "sup-2", name: "Sarah Connor", phone: "(651) 555-1234", role: "Field Supervisor" },
        ];

        render(
            <CheckoutStep1Projects
                cartItems={mockCartItems}
                projects={[{ id: "proj-1", name: "Downtown Highrise" }]}
                supervisors={mockSupervisors}
                assignments={mockAssignments}
                onUpdateAssignment={vi.fn()}
                onNext={vi.fn()}
            />
        );

        // Verify trigger renders and placeholder or current supervisor is shown
        expect(screen.getByText("Assign Field Supervisor")).toBeInTheDocument();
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

        // Check links: License should have "View License" and Training Cert should have "View Certificate"
        expect(screen.getByRole("link", { name: /View License/i })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /View Certificate/i })).toBeInTheDocument();
        expect(screen.queryByText(/Digital record on file/i)).not.toBeInTheDocument();

        // Since worker has NO employer designation, the notice MUST NOT appear
        expect(screen.queryByText(/Competent Person designations are employer-specific/i)).not.toBeInTheDocument();
    });

    it("Step 3 (Credentials): shows 'Digital record on file' and hides View License/Certificate links when document_url is missing", () => {
        const workerWithoutDocs = [
            {
                id: "item-no-docs",
                employee_user: { full_name: "Jon Wegier" },
                lender_company: { name: "Hello Construction" },
                role_title: "HVAC Journeyman",
                employee_profile: { years_of_experience: 5 },
                certifications: [
                    {
                        id: "c-lic-null",
                        name: "State Mechanical License",
                        credential_type: "license",
                        cert_number: "MN-abc123",
                        document_url: null,
                    },
                    {
                        id: "c-osha-null",
                        name: "OSHA 30",
                        credential_type: "training_cert",
                        cert_number: "OSHA-13579",
                        document_url: null,
                    },
                ],
            },
        ];

        render(
            <CheckoutStep3Credentials
                cartItems={workerWithoutDocs}
                credsApproved={false}
                onToggleApproval={vi.fn()}
                onNext={vi.fn()}
                onBack={vi.fn()}
            />
        );

        // Header and avatar check
        expect(screen.getByText(/JON WEGIER/i)).toBeInTheDocument();

        // Should NOT render fake sample PDF links
        expect(screen.queryByRole("link", { name: /View License/i })).not.toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /View Certificate/i })).not.toBeInTheDocument();

        // Should display "Digital record on file" for both
        expect(screen.getAllByText(/Digital record on file/i)).toHaveLength(2);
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

    it("Step 6 (Cancellation): verifies recall notice visibility, split standard/late alerts, and weather dependent conditions", () => {
        // Scenario 1: Standard (Short-Term) Booking WITHOUT weather dependency
        const standardCart = [
            {
                id: "item-standard",
                booking_type: "Short-Term",
                weather_dependent: false,
                lender_company: {
                    id: "lender-1",
                    name: "Hello Construction",
                    cancellation_tier_name: "Level 2 (Standard - 100% <12h)",
                    cancellation_tier_id: "tier_level_2",
                    min_notice_hours: 24,
                },
            },
        ];

        const { unmount } = render(
            <CheckoutStep6Cancellation
                cartItems={standardCart}
                cancellationAgreed={false}
                onToggleAgreement={vi.fn()}
                onNext={vi.fn()}
                onBack={vi.fn()}
            />
        );

        // Header check: Subtitle should be gone
        expect(screen.getByRole("heading", { name: /^Cancellation Policy$/i })).toBeInTheDocument();
        expect(screen.queryByText(/Carefully review the cancellation terms/i)).not.toBeInTheDocument();

        // Cancellation policy name check
        expect(screen.getByText(/CANCELLATION POLICY FOR THIS BOOKING:/i)).toBeInTheDocument();
        expect(screen.getByText("Level 2 (Standard - 100% <12h)")).toBeInTheDocument();
        expect(screen.queryByText(/Selected Policy Tier:/i)).not.toBeInTheDocument();

        // Recall notice MUST NOT be shown for standard booking
        expect(screen.queryByText(/Minimum Recall Notice:/i)).not.toBeInTheDocument();

        // Fee schedule heading check
        expect(screen.getByText("CANCELLATION FEE SCHEDULE FOR THIS BOOKING")).toBeInTheDocument();

        // Both Standard and Late Cancellation alerts must exist
        expect(screen.getByText("Standard Cancellations")).toBeInTheDocument();
        expect(screen.getByText("Late Cancellations")).toBeInTheDocument();
        expect(screen.queryByText("Standard Notice Rules")).not.toBeInTheDocument();

        // Weather waiver alert must NOT be present since not weather dependent
        expect(screen.queryByText(/Weather Dependent Booking Conditions/i)).not.toBeInTheDocument();

        unmount();

        // Scenario 2: Ongoing (Long-Term) Booking WITH Weather Dependency
        const ongoingWeatherCart = [
            {
                id: "item-ongoing-weather",
                booking_type: "Long-Term",
                weather_dependent: true,
                weather_condition: "Active Rain or Snow; Feels-Like Temp (Below 20°F)",
                lender_company: {
                    id: "lender-1",
                    name: "Hello Construction",
                    cancellation_tier_name: "Level 2 (Standard - 100% <12h)",
                    cancellation_tier_id: "tier_level_2",
                    min_notice_hours: 24,
                    long_term_recall_notice_days: 3,
                },
            },
        ];

        render(
            <CheckoutStep6Cancellation
                cartItems={ongoingWeatherCart}
                cancellationAgreed={false}
                onToggleAgreement={vi.fn()}
                onNext={vi.fn()}
                onBack={vi.fn()}
            />
        );

        // Recall notice MUST appear for ongoing booking
        expect(screen.getByText(/Minimum Recall Notice: 72 Hours \(3 Days\)/i)).toBeInTheDocument();

        // Weather alert MUST appear with specific conditions
        expect(screen.getByText("Weather Dependent Booking Conditions")).toBeInTheDocument();
        expect(screen.getByText("Active Rain or Snow; Feels-Like Temp (Below 20°F)")).toBeInTheDocument();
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

    it("Order Summary: renders with flex flex-col container and ORDER SUMMARY heading", () => {
        const { container } = render(
            <CheckoutOrderSummary
                cartItems={mockCartItems}
                projectAssignments={mockAssignments}
                step={1}
                totalAmount={1500}
            />
        );

        const heading = screen.getByRole("heading", { name: /^ORDER SUMMARY$/i });
        expect(heading).toBeInTheDocument();

        const flexContainer = heading.closest(".flex.flex-col");
        expect(flexContainer).not.toBeNull();
    });

    it("Order Summary (State 1): Standard Cart (1 Lender, 2 Workers) has zero chevrons, expanded list, and exact formatting", () => {
        const standardCartItems = [
            {
                id: "item-1",
                employee_user: { full_name: "Paul Hello" },
                lender_company: { id: "lender-hello", name: "Hello Construction" },
                hourly_rate: 40, // 40 * 1.30 = $52/hr
                total_hours: 4,
                line_total: 208,
            },
            {
                id: "item-2",
                employee_user: { full_name: "Dave Miller" },
                lender_company: { id: "lender-hello", name: "Hello Construction" },
                hourly_rate: 40,
                total_hours: 4,
                line_total: 208,
            },
        ];

        const { container } = render(
            <CheckoutOrderSummary cartItems={standardCartItems} />
        );

        // Header badge
        expect(screen.getByText("2 Workers")).toBeInTheDocument();

        // State 1: Zero chevrons / buttons
        expect(container.querySelectorAll("button")).toHaveLength(0);

        // Lender Header Row: HELLO CONSTRUCTION + 2 Workers • 8 hrs + $416.00
        expect(screen.getByText(/HELLO CONSTRUCTION/i)).toBeInTheDocument();
        expect(screen.getByText(/2 Workers • 8 hrs/i)).toBeInTheDocument();
        expect(screen.getAllByText("$416.00")).toHaveLength(2); // Lender subtotal + Combined Labor Subtotal

        // Worker Line Items: {Name} • {H} hrs @ ${Rate}/hr ${LineTotal}
        expect(screen.getByText(/Paul Hello • 4 hrs @ \$52\/hr/i)).toBeInTheDocument();
        expect(screen.getByText(/Dave Miller • 4 hrs @ \$52\/hr/i)).toBeInTheDocument();
        expect(screen.getAllByText("$208.00")).toHaveLength(2);

        // Financial rows:
        expect(screen.getByText("Combined Labor Subtotal")).toBeInTheDocument();
        expect(screen.getByText("Payment Processing")).toBeInTheDocument();
        expect(screen.getByText("$12.48")).toBeInTheDocument(); // 416 * 0.03
        expect(screen.getByText("TOTAL PRE-AUTHORIZATION")).toBeInTheDocument();
        expect(screen.getAllByText("$428.48").length).toBeGreaterThanOrEqual(1); // 416 + 12.48
    });

    it("Order Summary (State 3): Multi-Lender Cart (5 Workers, 2 Lenders) has chevrons and progressive disclosure", async () => {
        const multiLenderCartItems = [
            // Hello Construction (3 workers)
            { id: "w-1", employee_user: { full_name: "Paul Hello" }, lender_company: { id: "l-hello", name: "Hello Construction" }, total_hours: 4, hourly_rate: 40, line_total: 208 },
            { id: "w-2", employee_user: { full_name: "Dave Miller" }, lender_company: { id: "l-hello", name: "Hello Construction" }, total_hours: 4, hourly_rate: 40, line_total: 208 },
            { id: "w-3", employee_user: { full_name: "Mark Davis" }, lender_company: { id: "l-hello", name: "Hello Construction" }, total_hours: 4, hourly_rate: 40, line_total: 208 },
            // Peter Construction (2 workers)
            { id: "w-4", employee_user: { full_name: "John Ray" }, lender_company: { id: "l-peter", name: "Peter Construction" }, total_hours: 4, hourly_rate: 40, line_total: 208 },
            { id: "w-5", employee_user: { full_name: "Sam Lee" }, lender_company: { id: "l-peter", name: "Peter Construction" }, total_hours: 4, hourly_rate: 40, line_total: 208 },
        ];

        const { container } = render(
            <CheckoutOrderSummary cartItems={multiLenderCartItems} />
        );

        // Header badge
        expect(screen.getByText("5 Workers")).toBeInTheDocument();

        // Chevrons / buttons exist for lenders
        const lenderButtons = screen.getAllByRole("button");
        expect(lenderButtons).toHaveLength(2);

        // Lender 1 (Hello Construction) should be expanded by default: shows Paul Hello, Dave Miller, Mark Davis
        expect(screen.getByText(/HELLO CONSTRUCTION/i)).toBeInTheDocument();
        expect(screen.getByText(/3 Workers • 12 hrs/i)).toBeInTheDocument();
        expect(screen.getByText(/Paul Hello • 4 hrs @ \$52\/hr/i)).toBeInTheDocument();
        expect(screen.getByText(/Dave Miller • 4 hrs @ \$52\/hr/i)).toBeInTheDocument();
        expect(screen.getByText(/Mark Davis • 4 hrs @ \$52\/hr/i)).toBeInTheDocument();

        // Lender 2 (Peter Construction) should be collapsed by default: workers NOT in document yet
        expect(screen.getByText(/PETER CONSTRUCTION/i)).toBeInTheDocument();
        expect(screen.getByText(/2 Workers • 8 hrs/i)).toBeInTheDocument();
        expect(screen.queryByText(/John Ray/i)).toBeNull();

        // Financial totals:
        // Labor: 624 + 416 = 1040.00
        // Processing fee: 1040 * 0.03 = 31.20
        // Total Pre-Auth: 1071.20
        expect(screen.getByText("$1,040.00")).toBeInTheDocument();
        expect(screen.getByText("$31.20")).toBeInTheDocument();
        expect(screen.getAllByText("$1,071.20").length).toBeGreaterThanOrEqual(1);

        // Click Peter Construction button to expand it
        fireEvent.click(lenderButtons[1]);

        // John Ray should now be visible!
        expect(screen.getByText(/John Ray • 4 hrs @ \$52\/hr/i)).toBeInTheDocument();
    });

    it("Order Summary Pluralization: handles 1 Worker and 1 hr correctly", () => {
        const singleWorkerCart = [
            {
                id: "w-single",
                employee_user: { full_name: "Lone Ranger" },
                lender_company: { id: "l-solo", name: "Solo LLC" },
                total_hours: 1,
                hourly_rate: 50, // 50 * 1.30 = $65/hr
                line_total: 65,
            },
        ];

        render(<CheckoutOrderSummary cartItems={singleWorkerCart} />);

        // Badge: 1 Worker
        expect(screen.getByText("1 Worker")).toBeInTheDocument();

        // Lender header row: 1 Worker • 1 hr
        expect(screen.getByText(/SOLO LLC/i)).toBeInTheDocument();
        expect(screen.getByText(/1 Worker • 1 hr/i)).toBeInTheDocument();

        // Worker line item: 1 hr
        expect(screen.getByText(/Lone Ranger • 1 hr @ \$65\/hr/i)).toBeInTheDocument();
    });

    it("Order Summary (State 2): Multi-Lender Low Density (2 Lenders, 2 Workers) has chevrons and ALL expanded initially", () => {
        const state2Cart = [
            { id: "w-1", employee_user: { full_name: "Worker One" }, lender_company: { id: "l-1", name: "Alpha Co" }, total_hours: 4, hourly_rate: 40, line_total: 208 },
            { id: "w-2", employee_user: { full_name: "Worker Two" }, lender_company: { id: "l-2", name: "Beta Co" }, total_hours: 4, hourly_rate: 40, line_total: 208 },
        ];

        render(<CheckoutOrderSummary cartItems={state2Cart} />);

        // Chevrons exist
        const buttons = screen.getAllByRole("button");
        expect(buttons).toHaveLength(2);

        // Both lenders are expanded initially
        expect(screen.getByText(/Worker One/i)).toBeInTheDocument();
        expect(screen.getByText(/Worker Two/i)).toBeInTheDocument();

        // User can collapse Lender 1
        fireEvent.click(buttons[0]);
        expect(screen.queryByText(/Worker One/i)).toBeNull();
        expect(screen.getByText(/Worker Two/i)).toBeInTheDocument();
    });

    it("Order Summary (State 4): Single Lender Bulk Dispatch (1 Lender, 4 Workers) has chevron and is collapsible", () => {
        const state4Cart = [
            { id: "w-1", employee_user: { full_name: "Worker 1" }, lender_company: { id: "l-1", name: "Mega Co" }, total_hours: 8, hourly_rate: 50, line_total: 520 },
            { id: "w-2", employee_user: { full_name: "Worker 2" }, lender_company: { id: "l-1", name: "Mega Co" }, total_hours: 8, hourly_rate: 50, line_total: 520 },
            { id: "w-3", employee_user: { full_name: "Worker 3" }, lender_company: { id: "l-1", name: "Mega Co" }, total_hours: 8, hourly_rate: 50, line_total: 520 },
            { id: "w-4", employee_user: { full_name: "Worker 4" }, lender_company: { id: "l-1", name: "Mega Co" }, total_hours: 8, hourly_rate: 50, line_total: 520 },
        ];

        render(<CheckoutOrderSummary cartItems={state4Cart} />);

        // 1 chevron toggle button
        const buttons = screen.getAllByRole("button");
        expect(buttons).toHaveLength(1);

        // All 4 workers visible initially
        expect(screen.getByText(/Worker 1/i)).toBeInTheDocument();
        expect(screen.getByText(/Worker 4/i)).toBeInTheDocument();

        // User can collapse the single lender
        fireEvent.click(buttons[0]);
        expect(screen.queryByText(/Worker 1/i)).toBeNull();
        expect(screen.queryByText(/Worker 4/i)).toBeNull();
    });

    it("CheckoutProgressBar: renders 7-step layout with desktop stepper and labels", () => {
        const { container } = render(<CheckoutProgressBar currentStep={7} />);

        // Verify step titles rendered
        expect(screen.getByText("Company")).toBeInTheDocument();
        expect(screen.getByText("Insurance")).toBeInTheDocument();
        expect(screen.getByText("Worker")).toBeInTheDocument();
        expect(screen.getByText("Credentials")).toBeInTheDocument();
        expect(screen.getByText("Supervisor")).toBeInTheDocument();
        expect(screen.getByText("Cancellation")).toBeInTheDocument();
        expect(screen.getAllByText("Legal & Payment").length).toBeGreaterThanOrEqual(1);

        // Check grid layout has 7 columns on desktop
        const grid = container.querySelector(".grid.grid-cols-7");
        expect(grid).not.toBeNull();
    });
});

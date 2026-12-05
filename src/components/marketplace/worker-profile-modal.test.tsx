import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { WorkerProfileModal } from './worker-profile-modal';
import { WorkerData } from './marketplace-worker-card';

vi.mock('@/lib/contexts/AuthContext', () => ({
    useAuth: () => ({
        companyId: 'comp-borrower-1',
    }),
}));

// Mock CartContext and Toast
vi.mock('@/lib/contexts/CartContext', () => ({
    useCart: () => ({
        cartItems: [],
        refreshCart: vi.fn(),
    }),
}));

vi.mock('next/navigation', () => ({
    useRouter: () => ({
        push: vi.fn(),
        replace: vi.fn(),
    }),
    useSearchParams: () => ({
        get: vi.fn().mockReturnValue(null),
    }),
    usePathname: () => '/app/marketplace',
}));

const mockWorker: WorkerData = {
    id: 'w-1',
    user_id: 'u-1',
    display_name: 'Jane Smith',
    photo_url: null,
    home_zip_code: '55401',
    lender_city: 'Saint Paul',
    lender_state: 'MN',
    primary_role: {
        id: 'r-1',
        trade_name: 'Plumbing',
        role_name: 'Master Plumber',
        years_of_experience: 8,
        average_rating: 4.9,
        sectors: ['Commercial', 'Industrial'],
        project_types: ['Remodeling/Retrofit'],
        specialties: [{ id: 's-1', name: 'Pipe Fitting' }],
    },
    secondary_roles: [],
    certifications: [
        { id: 'c-1', name: 'Master Plumbing License', credential_type: 'license', expiration_date: '2029-01-01', document_url: null }
    ],
    trade: 'Plumbing',
    skills: ['Pipes'],
    tools_equipment: 'Wrench',
    languages: [],
    hourly_rate: 60.00,
    shifts_worked: 30,
    on_time_pct: 98,
    overall_rating: '4.9',
    review_count: 24,
    long_term_eligible: true,
    same_day_opt_in: true,
    reliability_score: 99,
    avg_response_time_minutes: 10,
    minimum_shift_length_hours: 6,
    start_date: null,
    end_date: null,
    distance: null,
    lender_company_id: 'comp-1',
    lender_break_policy: 'standard',
    lender_lunch_policy: 'unpaid_30',
    lender_insurances: null,
    fulfillment_score: 100,
    reliable_partner: true,
};

describe('WorkerProfileModal Component', () => {
    beforeEach(() => {
        Element.prototype.scrollIntoView = vi.fn();
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                projects: [
                    { id: 'proj-1', name: 'Downtown Office', address: '123 Main St', zip_code: '55401' },
                ],
            }),
        }));
    });

    const selectFirstProject = async () => {
        const projectTrigger = screen.getAllByRole('combobox')[0];
        fireEvent.click(projectTrigger);
        const projectOption = await screen.findByText(/Downtown Office/);
        fireEvent.click(projectOption);
    };

    it('renders split pane with vetting tabs and progressive sticky booking rail (only Step 1 initially)', async () => {
        render(
            <WorkerProfileModal
                worker={mockWorker}
                isOpen={true}
                onClose={vi.fn()}
            />
        );

        // Left Pane: Name and Vetting Tabs
        expect(screen.getByText('Jane S.')).toBeDefined();
        expect(screen.getByText('Roles & Specialties')).toBeDefined();
        expect(screen.getByText('Credentials (1)')).toBeDefined();
        expect(screen.getByText('Reviews')).toBeDefined();

        // Right Pane: Rate ($60 * 1.30 = $78.00)
        expect(screen.getByText('$78.00')).toBeDefined();
        expect(screen.getAllByText('/ hr').length).toBeGreaterThan(0);

        // Worker's Shift Requirements Card (Title includes worker first name, e.g. "Jane's Shift Requirements")
        expect(screen.getByText("Jane's Shift Requirements")).toBeDefined();
        expect(screen.getByText('Earliest Start Time')).toBeDefined();
        expect(screen.getByText('Latest End Time')).toBeDefined();

        // Initially ONLY 1. Select Project is visible; Steps 2, 3, 4, 5, 6 are hidden
        expect(screen.getByText('1. Select Project')).toBeDefined();
        expect(screen.getByText('Select a project above')).toBeDefined();
        expect(screen.queryByText('2. Select Booking Structure')).toBeNull();
        expect(screen.queryByText('3. Select Dates (Click to add/remove)')).toBeNull();
        expect(screen.queryByText('4. Shift Details')).toBeNull();
        expect(screen.queryByText('5. Select Scope of Work')).toBeNull();
        expect(screen.queryByText('6. Summary')).toBeNull();

        // Selecting a project reveals Step 2 only
        await selectFirstProject();
        expect(screen.getByText('2. Select Booking Structure')).toBeDefined();
        expect(screen.getByText('Select a booking structure above')).toBeDefined();
        expect(screen.queryByText('3. Select Dates (Click to add/remove)')).toBeNull();
        expect(screen.queryByText('4. Shift Details')).toBeNull();
        expect(screen.queryByText('5. Select Scope of Work')).toBeNull();
        expect(screen.queryByText('6. Summary')).toBeNull();
    });

    it('switches between vetting tabs', () => {
        render(
            <WorkerProfileModal
                worker={mockWorker}
                isOpen={true}
                onClose={vi.fn()}
            />
        );

        const credsTab = screen.getByText('Credentials (1)');
        fireEvent.click(credsTab);

        expect(screen.getByText('Master Plumbing License')).toBeDefined();
    });

    it('displays specialty years of experience and toggles secondary roles accordion', () => {
        const workerWithSecondary: WorkerData = {
            ...mockWorker,
            secondary_roles: [
                {
                    id: 'r-2',
                    trade_name: 'Carpentry',
                    role_name: 'Framing Carpenter',
                    years_of_experience: 1,
                    average_rating: 4.8,
                    sectors: ['Residential'],
                    project_types: ['New Construction'],
                    specialties: [{ id: 's-2', name: 'Rough Carpentry' }],
                }
            ]
        };

        render(
            <WorkerProfileModal
                worker={workerWithSecondary}
                isOpen={true}
                onClose={vi.fn()}
            />
        );

        // Primary role specialty shows years of experience in format "Specialty X+ yrs"
        expect(screen.getByText('Pipe Fitting 8+ yrs')).toBeDefined();
        // Sector & Project types also show experience
        expect(screen.getByText('Commercial 8+ yrs')).toBeDefined();
        expect(screen.getByText('Industrial 8+ yrs')).toBeDefined();
        expect(screen.getByText('Renovation 8+ yrs')).toBeDefined();

        // Secondary role header
        expect(screen.getByText('Framing Carpenter')).toBeDefined();

        // Click secondary role to expand accordion
        fireEvent.click(screen.getByText('Framing Carpenter'));

        // Expanded accordion should display secondary role specialty with years of experience
        expect(screen.getByText('Rough Carpentry 1+ yrs')).toBeDefined();
        expect(screen.getByText('Residential 1+ yrs')).toBeDefined();
        expect(screen.getByText('New Construction 1+ yrs')).toBeDefined();
    });

    it('handles Fixed Dates selection, displays Shift Details and reveals Step 5 after date selection', async () => {
        const now = new Date();
        const futureDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);
        const y = futureDate.getFullYear();
        const m = String(futureDate.getMonth() + 1).padStart(2, '0');
        const d = String(futureDate.getDate()).padStart(2, '0');
        const futureStr = `${y}-${m}-${d}`;

        render(
            <WorkerProfileModal
                worker={{ ...mockWorker, available_dates: [futureStr] }}
                isOpen={true}
                onClose={vi.fn()}
            />
        );

        await selectFirstProject();

        // Step 1 Project and Step 2 Booking Structure are visible
        expect(screen.getByText('1. Select Project')).toBeDefined();
        expect(screen.getByText('2. Select Booking Structure')).toBeDefined();
        expect(screen.getByText('Select a booking structure above')).toBeDefined();

        // Click Fixed Dates in Step 2
        const fixedBtn = screen.getAllByText('Fixed Dates')[0];
        fireEvent.click(fixedBtn);

        // Step 3 Calendar becomes visible; Steps 4 & 5 wait until a date is selected
        expect(screen.getByText('3. Select Dates (Click to add/remove)')).toBeDefined();
        expect(screen.queryByText('4. Shift Details')).toBeNull();
        expect(screen.queryByText('5. Select Scope of Work')).toBeNull();

        // Select a date to reveal Step 4 Shift Details (without suggested values or Proposed Shift Details yet)
        const dateBtn = screen.getByTitle(`Available: ${futureStr}`);
        fireEvent.click(dateBtn);
        expect(screen.getByText('4. Shift Details')).toBeDefined();
        expect(screen.queryByText('Proposed Shift Details')).toBeNull();
        expect(screen.queryByText('5. Select Scope of Work')).toBeNull();

        // Select Start Time only -> Proposed Shift Details, Step 5, and Step 6 remain hidden
        const combos = screen.getAllByRole('combobox');
        // combos[0] is Project, combos[1] is Start Time, combos[2] is Shift Length
        fireEvent.click(combos[1]);
        fireEvent.click(await screen.findByText('08:00 AM'));
        expect(screen.queryByText('Proposed Shift Details')).toBeNull();
        expect(screen.queryByText('5. Select Scope of Work')).toBeNull();
        expect(screen.queryByText('6. Summary')).toBeNull();

        // Select Shift Length -> reveals Proposed Shift Details, Step 5, and Step 6
        fireEvent.click(combos[2]);
        fireEvent.click(await screen.findByText('8 Hours'));
        expect(screen.getByText('Proposed Shift Details')).toBeDefined();
        expect(screen.getByText('04:30 PM')).toBeDefined();
        expect(screen.getByText('Paid Break Time')).toBeDefined();
        expect(screen.getByText('Unpaid Break Time')).toBeDefined();
        expect(screen.getByText('5. Select Scope of Work')).toBeDefined();
        expect(screen.getByText('6. Summary')).toBeDefined();

        // Changing Start Time immediately updates Proposed Shift Details and Step 6 Summary
        fireEvent.click(combos[1]);
        fireEvent.click(await screen.findByText('09:00 AM'));
        expect(screen.getByText('05:30 PM')).toBeDefined();
        expect(screen.getByText(/09:00 AM – 05:30 PM/)).toBeDefined();

        // Switching to Ongoing clears selectedDates and collapses Steps 4, 5, 6
        const ongoingBtn = screen.getAllByText('Ongoing')[0];
        fireEvent.click(ongoingBtn);
        expect(screen.getByText('3. Select Start Date')).toBeDefined();
        expect(screen.queryByText('4. Shift Details')).toBeNull();
        expect(screen.queryByText('5. Select Scope of Work')).toBeNull();
        expect(screen.queryByText('6. Summary')).toBeNull();
    });

    it('enforces Ongoing guardrail: requires at least 7 available days out of 10 business days', async () => {
        // Today formatted
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        const todayStr = `${y}-${m}-${d}`;

        // Worker with limited availability (< 7 days available)
        const constrainedWorker: WorkerData = {
            ...mockWorker,
            available_dates: [todayStr], // Only 1 day
        };

        render(
            <WorkerProfileModal
                worker={constrainedWorker}
                isOpen={true}
                onClose={vi.fn()}
            />
        );

        await selectFirstProject();

        // Click Ongoing
        const ongoingBtn = screen.getAllByText('Ongoing')[0];
        fireEvent.click(ongoingBtn);

        expect(screen.getByText('3. Select Start Date')).toBeDefined();
        expect(screen.getByText(/First Day on Site/)).toBeDefined();

        // Select the available today date
        const todayBtn = screen.getByTitle(`Available: ${todayStr}`);
        fireEvent.click(todayBtn);

        // Should display guardrail warning since only 1 available day < 7
        expect(screen.getByText('Schedule Threshold Not Met')).toBeDefined();
        expect(screen.getByText(/minimum 7 required for Ongoing/)).toBeDefined();
    });

    it('renders all calendar days as unavailable (0 available days) when worker has no available_dates', async () => {
        const workerWithNoDates: WorkerData = {
            ...mockWorker,
            available_dates: [],
        };

        render(
            <WorkerProfileModal
                worker={workerWithNoDates}
                isOpen={true}
                onClose={vi.fn()}
            />
        );

        await selectFirstProject();

        // Click Fixed Dates to show calendar
        const fixedBtn = screen.getAllByText('Fixed Dates')[0];
        fireEvent.click(fixedBtn);

        // Ensure 0 days have the "Available: " title and all days have "Not available: "
        const availableButtons = screen.queryAllByTitle(/^Available:/);
        expect(availableButtons.length).toBe(0);

        const notAvailableButtons = screen.getAllByTitle(/^Not available:/);
        expect(notAvailableButtons.length).toBeGreaterThan(0);
    });

    it("abbreviates full state name to 2-letter abbreviation in profile modal (e.g. Lakeville, Minnesota -> Lakeville, MN)", () => {
        const workerWithFullState: WorkerData = {
            ...mockWorker,
            lender_city: "Lakeville",
            lender_state: "Minnesota",
        };

        render(
            <WorkerProfileModal
                worker={workerWithFullState}
                isOpen={true}
                onClose={vi.fn()}
            />
        );

        expect(screen.getByText("Lakeville, MN")).toBeDefined();
    });
});



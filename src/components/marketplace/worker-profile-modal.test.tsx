import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { WorkerProfileModal } from './worker-profile-modal';
import { WorkerData } from './marketplace-worker-card';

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
    }),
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
    it('renders split pane with vetting tabs and sticky booking rail', () => {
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

        // Booking Controls: Step 1 Scope of Work with "Select One" placeholder by default
        expect(screen.getAllByText('1. Select Scope of Work').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Select One').length).toBe(4);

        // Since Scope of Work is not completed yet, prompt is displayed
        expect(screen.getByText('Complete Scope of Work above')).toBeDefined();
        expect(screen.getByText('Complete Scope of Work')).toBeDefined();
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

    it('handles Fixed Dates selection, displays Shift Details and estimates total after Scope of Work is selected', () => {
        render(
            <WorkerProfileModal
                worker={mockWorker}
                isOpen={true}
                onClose={vi.fn()}
            />
        );

        // Select Scope of Work options
        const selectTriggers = screen.getAllByRole('combobox');
        expect(selectTriggers.length).toBeGreaterThanOrEqual(4);

        // Select Role
        fireEvent.click(selectTriggers[0]);
        const roleOption = screen.getByText('Master Plumber (Primary)');
        fireEvent.click(roleOption);

        // Select Specialty
        fireEvent.click(selectTriggers[1]);
        const specOption = screen.getByText('Pipe Fitting');
        fireEvent.click(specOption);

        // Select Sector
        fireEvent.click(selectTriggers[2]);
        const sectorOption = screen.getByText('Commercial');
        fireEvent.click(sectorOption);

        // Select Project Type
        fireEvent.click(selectTriggers[3]);
        const projectOption = screen.getByText('Renovation');
        fireEvent.click(projectOption);

        // Now Step 2 becomes visible
        expect(screen.getByText('2. Select Booking Structure')).toBeDefined();
        expect(screen.getByText('Select a booking structure above')).toBeDefined();

        // Click Fixed Dates
        const fixedBtn = screen.getAllByText('Fixed Dates')[0];
        fireEvent.click(fixedBtn);

        // Steps 3 & 4 become visible
        expect(screen.getByText('3. Shift Details')).toBeDefined();
        expect(screen.getByText('Proposed Shift Details')).toBeDefined();
        expect(screen.getByText('Paid Break Time')).toBeDefined();
        expect(screen.getByText('Unpaid Break Time')).toBeDefined();
        expect(screen.getByText('4. Select Dates (Click to add/remove)')).toBeDefined();
    });

    it('enforces Ongoing guardrail: requires at least 7 available days out of 10 business days', () => {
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

        // Select Scope of Work options
        const selectTriggers = screen.getAllByRole('combobox');
        fireEvent.click(selectTriggers[0]);
        fireEvent.click(screen.getByText('Master Plumber (Primary)'));

        fireEvent.click(selectTriggers[1]);
        fireEvent.click(screen.getByText('Pipe Fitting'));

        fireEvent.click(selectTriggers[2]);
        fireEvent.click(screen.getByText('Commercial'));

        fireEvent.click(selectTriggers[3]);
        fireEvent.click(screen.getByText('Renovation'));

        // Click Ongoing
        const ongoingBtn = screen.getAllByText('Ongoing')[0];
        fireEvent.click(ongoingBtn);

        expect(screen.getByText('4. Select Start Date')).toBeDefined();
        expect(screen.getByText(/First Day on Site/)).toBeDefined();

        // Select the available today date
        const todayBtn = screen.getByTitle(`Available: ${todayStr}`);
        fireEvent.click(todayBtn);

        // Should display guardrail warning since only 1 available day < 7
        expect(screen.getByText('Schedule Threshold Not Met')).toBeDefined();
        expect(screen.getByText(/minimum 7 required for Ongoing/)).toBeDefined();
    });

    it('renders all calendar days as unavailable (0 available days) when worker has no available_dates', () => {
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

        // Select Scope of Work options to open booking steps
        const selectTriggers = screen.getAllByRole('combobox');
        fireEvent.click(selectTriggers[0]);
        fireEvent.click(screen.getByText('Master Plumber (Primary)'));

        fireEvent.click(selectTriggers[1]);
        fireEvent.click(screen.getByText('Pipe Fitting'));

        fireEvent.click(selectTriggers[2]);
        fireEvent.click(screen.getByText('Commercial'));

        fireEvent.click(selectTriggers[3]);
        fireEvent.click(screen.getByText('Renovation'));

        // Click Fixed Dates to show calendar
        const fixedBtn = screen.getAllByText('Fixed Dates')[0];
        fireEvent.click(fixedBtn);

        // Ensure 0 days have the "Available: " title and all days have "Not available: "
        const availableButtons = screen.queryAllByTitle(/^Available:/);
        expect(availableButtons.length).toBe(0);

        const notAvailableButtons = screen.getAllByTitle(/^Not available:/);
        expect(notAvailableButtons.length).toBeGreaterThan(0);
    });
});


import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { SupervisorJobsiteDashboard } from '../time-clock/SupervisorJobsiteDashboard';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const mockToast = vi.fn();
vi.mock('@/components/ui/use-toast', () => ({
    useToast: () => ({ toast: mockToast }),
}));

describe('SupervisorJobsiteDashboard Verbiage & Project Dropdown', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        global.fetch = vi.fn().mockImplementation(() =>
            Promise.resolve({
                ok: true,
                json: async () => ({ success: true }),
            })
        ) as any;
        window.confirm = vi.fn().mockReturnValue(true);
    });

    it('renders "Check Into Project" button when supervisor is NOT on site', () => {
        render(
            <SupervisorJobsiteDashboard
                workers={[]}
                projects={[{ id: 'proj-1', name: 'Main Campus' }]}
                supervisorOnSite={false}
                companyName="Acme Corp"
                hasPersonalBooking={false}
            />
        );

        // Expect new button verbiage
        const checkInBtn = screen.getByRole('button', { name: /Check Into Project/i });
        expect(checkInBtn).toBeInTheDocument();

        // Ensure old verbiage does not exist
        expect(screen.queryByText(/Clock Into Jobsite/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/Clock Out of Jobsite/i)).not.toBeInTheDocument();
    });

    it('renders "Check Out of Project" button when supervisor IS on site', () => {
        render(
            <SupervisorJobsiteDashboard
                workers={[]}
                projects={[{ id: 'proj-1', name: 'Main Campus' }]}
                supervisorOnSite={true}
                companyName="Acme Corp"
                hasPersonalBooking={false}
            />
        );

        // Expect On-Site indicator
        expect(screen.getAllByText('On-Site').length).toBeGreaterThanOrEqual(1);

        // Expect new button verbiage
        const checkOutBtn = screen.getByRole('button', { name: /Check Out of Project/i });
        expect(checkOutBtn).toBeInTheDocument();

        // Ensure old verbiage does not exist
        expect(screen.queryByText(/Clock Into Jobsite/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/Clock Out of Jobsite/i)).not.toBeInTheDocument();
    });

    it('auto-selects and displays the single active project when only 1 project is available', () => {
        render(
            <SupervisorJobsiteDashboard
                workers={[]}
                projects={[{ id: 'proj-single', name: 'Chicago Project' }]}
                supervisorOnSite={false}
                companyName="Acme Corp"
                hasPersonalBooking={false}
            />
        );

        // The trigger should show "Project: Chicago Project"
        expect(screen.getByText('Chicago Project')).toBeInTheDocument();
    });

    it('warns supervisor to select a specific project if multiple projects exist and "All Projects" is selected', () => {
        render(
            <SupervisorJobsiteDashboard
                workers={[]}
                projects={[
                    { id: 'proj-1', name: 'Chicago Project' },
                    { id: 'proj-2', name: 'Coconut Thai On Grand' },
                ]}
                supervisorOnSite={false}
                companyName="Acme Corp"
                hasPersonalBooking={false}
            />
        );

        const checkInBtn = screen.getByRole('button', { name: /Check Into Project/i });
        fireEvent.click(checkInBtn);

        expect(mockToast).toHaveBeenCalledWith(
            expect.objectContaining({
                title: 'Select a Specific Project',
                variant: 'destructive',
            })
        );
        expect(global.fetch).not.toHaveBeenCalled();
    });

    it('checks in successfully when a specific project is selected', async () => {
        render(
            <SupervisorJobsiteDashboard
                workers={[]}
                projects={[{ id: 'proj-single', name: 'Chicago Project' }]}
                supervisorOnSite={false}
                companyName="Acme Corp"
                hasPersonalBooking={false}
            />
        );

        const checkInBtn = screen.getByRole('button', { name: /Check Into Project/i });
        fireEvent.click(checkInBtn);

        await waitFor(() => {
            expect(global.fetch).toHaveBeenCalledWith('/api/supervisor/checkin', expect.objectContaining({
                body: JSON.stringify({ project_id: 'proj-single' }),
            }));
        });
    });

    it('triggers checkout confirmation with updated project verbiage', async () => {
        render(
            <SupervisorJobsiteDashboard
                workers={[]}
                projects={[{ id: 'proj-1', name: 'Main Campus' }]}
                supervisorOnSite={true}
                companyName="Acme Corp"
                hasPersonalBooking={false}
            />
        );

        const checkOutBtn = screen.getByRole('button', { name: /Check Out of Project/i });
        fireEvent.click(checkOutBtn);

        expect(window.confirm).toHaveBeenCalledWith(
            expect.stringContaining('check out of the project')
        );

        await waitFor(() => {
            expect(global.fetch).toHaveBeenCalledWith('/api/supervisor/checkout', expect.any(Object));
        });
    });
});

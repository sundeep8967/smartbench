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

    it('counts worker marked On Site Early as Currently On-Site and NOT Awaiting Arrival', () => {
        const mockWorkerOnSiteEarly: any = {
            bookingId: 'b-1',
            workerId: 'w-1',
            workerName: 'Jon Wegier',
            projectName: 'House Remodel',
            projectId: 'proj-1',
            status: 'Not_Clocked_In',
            workerCheckedInOnSite: true,
            workerCheckedInAt: new Date().toISOString(),
        };

        const mockWorkerAwaiting: any = {
            bookingId: 'b-2',
            workerId: 'w-2',
            workerName: 'Jane Smith',
            projectName: 'House Remodel',
            projectId: 'proj-1',
            status: 'Not_Clocked_In',
            workerCheckedInOnSite: false,
        };

        render(
            <SupervisorJobsiteDashboard
                workers={[mockWorkerOnSiteEarly, mockWorkerAwaiting]}
                projects={[{ id: 'proj-1', name: 'House Remodel' }]}
                supervisorOnSite={false}
                companyName="Hello Construction"
                hasPersonalBooking={false}
            />
        );

        // Header quick stats:
        // Currently On-Site: 1 (Jon Wegier is on site early)
        // Awaiting Arrival: 1 (Jane Smith has not checked in)
        // Total Workers: 2
        const onSiteElement = screen.getByText('Currently On-Site').nextElementSibling;
        const awaitingElement = screen.getByText('Awaiting Arrival').nextElementSibling;

        expect(onSiteElement?.textContent).toBe('1');
        expect(awaitingElement?.textContent).toBe('1');
    });

    it('falls back to worker project when projects prop is empty', () => {
        const mockWorker: any = {
            bookingId: 'b-1',
            workerId: 'w-1',
            workerName: 'Jon Wegier',
            projectName: 'House Remodel',
            projectId: 'proj-fallback-123',
            status: 'Not_Clocked_In',
            workerCheckedInOnSite: true,
        };

        render(
            <SupervisorJobsiteDashboard
                workers={[mockWorker]}
                projects={[]}
                supervisorOnSite={false}
                companyName="Hello Construction"
                hasPersonalBooking={false}
            />
        );

        // The dropdown should display the fallback project name from the worker
        expect(screen.getAllByText('House Remodel').length).toBeGreaterThanOrEqual(1);
        expect(screen.queryByText('No Active Projects')).not.toBeInTheDocument();
    });

    it('hides "Approve Timesheet" button before worker clocks out (Not_Clocked_In and Clocked_In)', () => {
        const mockWorkers: any[] = [
            {
                bookingId: 'b-not-in',
                workerId: 'w-1',
                workerName: 'Not In Worker',
                projectName: 'House Remodel',
                projectId: 'proj-1',
                status: 'Not_Clocked_In',
            },
            {
                bookingId: 'b-clocked-in',
                workerId: 'w-2',
                workerName: 'Active Worker',
                projectName: 'House Remodel',
                projectId: 'proj-1',
                status: 'Clocked_In',
                clockInTime: '2026-12-04T09:00:00Z',
            },
        ];

        render(
            <SupervisorJobsiteDashboard
                workers={mockWorkers}
                projects={[{ id: 'proj-1', name: 'House Remodel' }]}
                supervisorOnSite={true}
                companyName="Hello Construction"
                hasPersonalBooking={false}
            />
        );

        expect(screen.queryByRole('button', { name: /Approve Timesheet/i })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Timesheets$/i })).not.toBeInTheDocument();
    });

    it('shows "Approve Timesheet" button after worker clocks out (Pending_Verification)', () => {
        const mockCompletedWorker: any = {
            bookingId: 'b-done',
            workerId: 'w-3',
            workerName: 'Paul Hello',
            projectName: 'House Remodel',
            projectId: 'proj-1',
            status: 'Pending_Verification',
            clockInTime: '2026-12-04T09:21:00Z',
            clockOutTime: '2026-12-04T13:21:00Z',
        };

        render(
            <SupervisorJobsiteDashboard
                workers={[mockCompletedWorker]}
                projects={[{ id: 'proj-1', name: 'House Remodel' }]}
                supervisorOnSite={true}
                companyName="Hello Construction"
                hasPersonalBooking={false}
            />
        );

        expect(screen.getByRole('button', { name: /Approve Timesheet/i })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Timesheets$/i })).not.toBeInTheDocument();
    });

    it('renders Approve Timesheet modal top section and Shift Details summary cards cleanly', () => {
        const mockCompletedWorker: any = {
            bookingId: 'b-modal-top',
            workerId: 'w-3',
            workerName: 'Paul Hello',
            workerEmail: 'hello.smartbench@gmail.com',
            projectName: 'House Remodel',
            projectId: 'proj-1',
            projectAddress: '17450 Gerdine Path, Lakeville, MN 55044, USA',
            lenderCompanyName: 'Hello Construction',
            shiftStartTime: '09:21:00',
            shiftEndTime: '13:21:00',
            totalBreakMinutes: 16,
            breakPolicy: {
                break_required_after_hours: 4,
                break_duration_minutes: 15,
                break_is_paid: false,
                lunch_required_after_hours: 6,
                lunch_duration_minutes: 30,
                lunch_is_paid: false,
            },
            status: 'Pending_Verification',
            clockInTime: '2026-12-03T15:21:00Z',
            clockOutTime: '2026-12-03T19:21:00Z',
        };

        render(
            <SupervisorJobsiteDashboard
                workers={[mockCompletedWorker]}
                projects={[{ id: 'proj-1', name: 'House Remodel' }]}
                supervisorOnSite={true}
                companyName="Peter Construction"
                hasPersonalBooking={false}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: /Approve Timesheet/i }));

        expect(screen.getByText('Hello Construction')).toBeInTheDocument();
        expect(screen.queryByText('hello.smartbench@gmail.com')).not.toBeInTheDocument();
        expect(screen.queryByText('Perspective')).not.toBeInTheDocument();
        expect(screen.queryByText('Borrowed Worker')).not.toBeInTheDocument();
        expect(screen.queryByText('Lending Contractor')).not.toBeInTheDocument();
        expect(screen.getByText('17450 Gerdine Path')).toBeInTheDocument();
        expect(screen.getByText('Lakeville, MN 55044')).toBeInTheDocument();

        // Shift Details 3 summary cards
        expect(screen.getByText('Shift Schedule')).toBeInTheDocument();
        expect(screen.getByText('Scheduled Hours')).toBeInTheDocument();
        expect(screen.getByText('Actual Hours')).toBeInTheDocument();
        expect(screen.getByText('3.75')).toBeInTheDocument();
        expect(screen.getByText('.25')).toBeInTheDocument();
        expect(screen.getByText('3.73')).toBeInTheDocument();
        expect(screen.getByText('.27')).toBeInTheDocument();
    });

    it('renders Start and End of Shift Photo cards with GPS, Verified On-Site, Open in Maps, and safe fallback for non-URL tokens', () => {
        const mockCompletedWorker: any = {
            bookingId: 'b-photo-cards',
            workerId: 'w-4',
            workerName: 'Paul Hello',
            projectName: 'House Remodel',
            projectId: 'proj-1',
            projectLat: 44.700213,
            projectLng: -93.208748,
            lenderCompanyName: 'Hello Construction',
            shiftStartTime: '09:21:00',
            shiftEndTime: '13:21:00',
            status: 'Pending_Verification',
            clockInTime: '2026-12-03T15:21:00Z',
            clockOutTime: '2026-12-03T19:21:00Z',
            photoUrl: 'on_site_checkin_verified',
            clockOutPhotoUrl: 'https://example.com/clock_out.jpg',
            gpsClockIn: { lat: 44.700213, lng: -93.208748 },
            gpsClockOut: { lat: 44.700213, lng: -93.208748 },
        };

        render(
            <SupervisorJobsiteDashboard
                workers={[mockCompletedWorker]}
                projects={[{ id: 'proj-1', name: 'House Remodel' }]}
                supervisorOnSite={true}
                companyName="Peter Construction"
                hasPersonalBooking={false}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: /Approve Timesheet/i }));

        expect(screen.getByText('Start of Shift Photo')).toBeInTheDocument();
        expect(screen.getByText('End of Shift Photo')).toBeInTheDocument();
        expect(screen.getByText('No photo available')).toBeInTheDocument();
        expect(screen.getByAltText('End of shift proof')).toHaveAttribute('src', 'https://example.com/clock_out.jpg');
        expect(screen.getAllByText(/Latitude: 44\.70021, Longitude: -93\.20875/)).toHaveLength(2);
        expect(screen.getAllByText('Verified On-Site')).toHaveLength(2);
        expect(screen.getAllByRole('link', { name: /Open in Maps/i })).toHaveLength(2);
    });

    it('shows Outside Geofence warning when GPS is > 500m away from project coordinates', () => {
        const mockOffsiteWorker: any = {
            bookingId: 'b-offsite',
            workerId: 'w-offsite',
            workerName: 'Heather W.',
            projectName: 'Hiller Basement',
            projectId: 'proj-hiller',
            projectLat: 44.6982364211546,
            projectLng: -93.2077902392868,
            lenderCompanyName: 'Hello Construction',
            shiftStartTime: '11:26:00',
            shiftEndTime: '15:26:00',
            status: 'Pending_Verification',
            clockInTime: '2026-12-04T17:26:00Z',
            clockOutTime: '2026-12-04T21:28:00Z',
            gpsClockIn: { lat: 44.6726, lng: -93.2567 },
        };

        render(
            <SupervisorJobsiteDashboard
                workers={[mockOffsiteWorker]}
                projects={[{ id: 'proj-hiller', name: 'Hiller Basement' }]}
                supervisorOnSite={true}
                companyName="Peter Construction"
                hasPersonalBooking={false}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: /Approve Timesheet/i }));

        expect(screen.getByText(/Outside Geofence \(4\.8 km away\)/)).toBeInTheDocument();
        expect(screen.queryByText('Verified On-Site')).toBeNull();
    });

    it('sends PATCH /api/timesheets when approving a timesheet from the Supervisor modal', async () => {
        const mockCompletedWorker: any = {
            bookingId: 'b-approve',
            workerId: 'w-5',
            workerName: 'Paul Hello',
            projectName: 'House Remodel',
            projectId: 'proj-1',
            projectLat: 44.700213,
            projectLng: -93.208748,
            lenderCompanyName: 'Hello Construction',
            timeEntryId: 'te-approve-1',
            status: 'Pending_Verification',
            clockInTime: '2026-12-03T15:21:00Z',
            clockOutTime: '2026-12-03T19:21:00Z',
        };

        render(
            <SupervisorJobsiteDashboard
                workers={[mockCompletedWorker]}
                projects={[{ id: 'proj-1', name: 'House Remodel' }]}
                supervisorOnSite={true}
                companyName="Peter Construction"
                hasPersonalBooking={false}
            />
        );

        // Open modal via card button, then click Approve Timesheet inside modal footer
        fireEvent.click(screen.getByRole('button', { name: /Approve Timesheet/i }));
        const approveBtns = screen.getAllByRole('button', { name: /Approve Timesheet/i });
        fireEvent.click(approveBtns[approveBtns.length - 1]);

        await waitFor(() => {
            expect(global.fetch).toHaveBeenCalledWith(
                '/api/timesheets',
                expect.objectContaining({
                    method: 'PATCH',
                    body: JSON.stringify({
                        time_entry_id: 'te-approve-1',
                        action: 'approve',
                    }),
                })
            );
            // Worker card should be removed from Supervisor tab after approval
            expect(screen.queryByText('Paul Hello')).not.toBeInTheDocument();
        });
    });
});

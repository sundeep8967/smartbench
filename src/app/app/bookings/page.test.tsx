import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import BookingsPage from './page';
import useSWR from 'swr';

// Mock SWR to control the fetched data payloads
vi.mock('swr', () => ({
    default: vi.fn(),
}));

vi.mock('@/lib/contexts/AuthContext', () => ({
    useAuth: () => ({
        user: { id: 'test-user' },
        companyId: 'comp-1',
        isWorker: false,
        isManager: false,
        isAdmin: true,
        roles: ['Admin'],
    }),
}));

describe('BookingsPage', () => {

    it('should display the loading state initially', () => {
        (useSWR as any).mockReturnValue({ data: undefined, isLoading: true });

        render(<BookingsPage />);

        expect(screen.getByText('Loading...')).toBeInTheDocument();
        // Should not show an empty state when explicitly loading
        expect(screen.queryByText('No bookings found.')).not.toBeInTheDocument();
    });

    it('should display the empty state when no bookings exist', () => {
        (useSWR as any).mockReturnValue({ data: [], isLoading: false });

        render(<BookingsPage />);

        expect(screen.getByText('No bookings found.')).toBeInTheDocument();
    });

    it('should render a list of bookings correctly mapping data to the UI', () => {
        const mockBookings = [
            {
                id: 'bkg-12345678',
                worker: { full_name: 'Harvey Specter' },
                work_order: { role: 'Senior Plumber' },
                project: { name: 'Hudson Yards', address: 'NYC' },
                start_date: '2024-06-01',
                end_date: '2024-06-05',
                total_amount: 50000, // $500.00
                status: 'Confirmed'
            }
        ];

        (useSWR as any).mockReturnValue({ data: mockBookings, isLoading: false });

        render(<BookingsPage />);

        // Assert the ID slices correctly
        expect(screen.getByText('#bkg-1234')).toBeInTheDocument();

        // Assert the Worker data mounts
        expect(screen.getByText('Harvey Specter')).toBeInTheDocument();

        // Assert the Project data mounts
        expect(screen.getByText('Hudson Yards')).toBeInTheDocument();

        // Assert the Financial conversion ($500.00 from 50000 cents)
        expect(screen.getByText('$500.00')).toBeInTheDocument();

        // Assert Status
        expect(screen.getByText('Confirmed')).toBeInTheDocument();
    });

    it('should display street address and city, state, zip on separate lines under project column', () => {
        const mockBookings = [
            {
                id: 'bkg-addr-1234',
                worker_id: 'w-1',
                worker: { full_name: 'Piotr Wegier' },
                project: {
                    name: 'Wegier Kitchen',
                    address: '17450 Gerdine Path, Lakeville, MN 55044'
                },
                start_date: '2026-11-09',
                end_date: '2026-11-10',
                total_amount: 64000,
                status: 'Pending',
                is_worker: true,
            }
        ];

        (useSWR as any).mockReturnValue({ data: mockBookings, isLoading: false });

        render(<BookingsPage />);

        expect(screen.getByText('Wegier Kitchen')).toBeInTheDocument();
        expect(screen.getByText('17450 Gerdine Path')).toBeInTheDocument();
        expect(screen.getByText('Lakeville, MN 55044')).toBeInTheDocument();
    });

    it('should display "Review & Accept" when user is dispatched worker and not yet signed', () => {
        const mockBookings = [
            {
                id: 'bkg-worker-1234',
                worker_id: 'test-user',
                worker: { full_name: 'Heather Wegier' },
                project: { name: 'Wegier Kitchen', address: '123 Main St' },
                start_date: '2026-10-05',
                end_date: '2026-10-05',
                total_amount: 20000,
                status: 'Confirmed',
                worker_signed: false,
                is_worker: true,
            }
        ];

        (useSWR as any).mockReturnValue({ data: mockBookings, isLoading: false });

        render(<BookingsPage />);

        expect(screen.getByRole('button', { name: /Review & Accept/i })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Accept Dispatch/i })).not.toBeInTheDocument();
    });

    it('should display "Accepted" badge when dispatched worker has already accepted', () => {
        const mockBookings = [
            {
                id: 'bkg-worker-5678',
                worker_id: 'test-user',
                worker: { full_name: 'Heather Wegier' },
                project: { name: 'Wegier Kitchen', address: '123 Main St' },
                start_date: '2026-10-05',
                end_date: '2026-10-05',
                total_amount: 20000,
                status: 'Confirmed',
                worker_signed: true,
                is_worker: true,
            }
        ];

        (useSWR as any).mockReturnValue({ data: mockBookings, isLoading: false });

        render(<BookingsPage />);

        expect(screen.getByText('Accepted')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Accept Dispatch/i })).not.toBeInTheDocument();
    });

    it('should hide "Review & Accept" and display "SLA Expired" badge when SLA deadline has elapsed', () => {
        const mockBookings = [
            {
                id: 'bkg-expired-1234',
                worker_id: 'test-user',
                worker: { full_name: 'Jon Wegier' },
                project: { name: 'New Project', address: '17450 Gerdine Path' },
                start_date: '2026-11-13',
                end_date: '2026-11-13',
                total_amount: 40000,
                status: 'Pending',
                sla_deadline_at: new Date(Date.now() - 3600000).toISOString(), // 1 hour ago
                worker_signed: false,
                is_worker: true,
            }
        ];

        (useSWR as any).mockReturnValue({ data: mockBookings, isLoading: false });

        render(<BookingsPage />);

        expect(screen.getAllByText(/SLA Expired/i).length).toBeGreaterThanOrEqual(1);
        expect(screen.queryByRole('button', { name: /Review & Accept/i })).not.toBeInTheDocument();
    });

    it('should not display the red X reject button in the table actions next to Review & Accept', () => {
        const mockBookings = [
            {
                id: 'bkg-lender-1234',
                worker_id: 'test-user',
                worker: { full_name: 'Jon Wegier' },
                project: { name: 'Peter Construction', address: '17450 Gerdine Path' },
                start_date: '2026-11-13',
                end_date: '2026-11-13',
                total_amount: 40000,
                status: 'Confirmed',
                is_lender: false,
                is_worker: true,
                worker_signed: false,
            }
        ];

        (useSWR as any).mockReturnValue({ data: mockBookings, isLoading: false });

        render(<BookingsPage />);

        // The Review & Accept button should be rendered
        expect(screen.getAllByRole('button', { name: /Review & Accept/i }).length).toBeGreaterThanOrEqual(1);
        // The reject button / title should NOT be present in the table
        expect(screen.queryByTitle(/Reject Booking/i)).not.toBeInTheDocument();
        expect(screen.queryByTitle(/Decline Dispatch Assignment/i)).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Reject/i })).not.toBeInTheDocument();
    });
});

import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CoiVerificationModal } from './coi-verification-modal';

vi.mock('@/components/ui/use-toast', () => ({
    useToast: () => ({
        toast: vi.fn(),
    }),
}));

describe('CoiVerificationModal', () => {
    it('renders same-day 4-hour booking details without Recall Protection and with Shift Schedule', () => {
        const mockBooking = {
            id: 'bkg-same-day-1',
            start_date: '2026-10-05',
            end_date: '2026-10-05',
            worker_name: 'Heather Wegier',
            sla_type: 'SAME_DAY_EMERGENCY',
            sla_deadline_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
            borrower_company_name: 'Piotr Construction LLC',
            booking_type: 'Short-Term',
            shift_start_time: '08:00:00',
            shift_end_time: '12:00:00',
            earliest_start_at: '2026-10-05T10:00:00.000Z',
        };

        render(<CoiVerificationModal booking={mockBooking} />);

        // Assert Host Borrower and Assigned Employee
        expect(screen.getByText('Host Borrower:')).toBeInTheDocument();
        expect(screen.getByText('Piotr Construction LLC')).toBeInTheDocument();
        expect(screen.getByText('Assigned Employee:')).toBeInTheDocument();
        expect(screen.getByText('Heather Wegier')).toBeInTheDocument();

        // Assert Shift Schedule label is used instead of Day 1 Schedule
        expect(screen.getByText('Shift Schedule:')).toBeInTheDocument();
        expect(screen.queryByText('Day 1 Schedule:')).not.toBeInTheDocument();

        // Assert Commute Buffer and 4 hrs are displayed
        expect(screen.getByText(/Commute Buffer Applied.*4 hrs/)).toBeInTheDocument();

        // Assert Recall Protection is NOT present
        expect(screen.queryByText(/Recall Protection/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/3-Business-Day Owner Recall/i)).not.toBeInTheDocument();
    });

    it('renders single-day booking without Recall Protection even if booking_type was Long-Term', () => {
        const mockBooking = {
            id: 'bkg-same-day-legacy',
            start_date: '2026-10-05',
            end_date: '2026-10-05',
            worker_name: 'Heather Wegier',
            sla_type: 'SAME_DAY_EMERGENCY',
            sla_deadline_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
            borrower_company_name: 'Piotr Construction LLC',
            booking_type: 'Long-Term',
            shift_start_time: '08:00:00',
            shift_end_time: '12:00:00',
            earliest_start_at: '2026-10-05T10:00:00.000Z',
        };

        render(<CoiVerificationModal booking={mockBooking} />);

        // Assert Shift Schedule label is used instead of Day 1 Schedule
        expect(screen.getByText('Shift Schedule:')).toBeInTheDocument();
        expect(screen.queryByText('Day 1 Schedule:')).not.toBeInTheDocument();

        // Assert Recall Protection is NOT displayed
        expect(screen.queryByText(/Recall Protection/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/3-Business-Day Owner Recall/i)).not.toBeInTheDocument();
    });

    it('renders ongoing long-term booking with Day 1 Schedule and Recall Protection', () => {
        const mockBooking = {
            id: 'bkg-long-term-1',
            start_date: '2026-10-15',
            end_date: '2026-11-15',
            worker_name: 'Dave Miller',
            sla_type: 'STANDARD_PLANNED',
            sla_deadline_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            borrower_company_name: 'Acme Builders LLC',
            booking_type: 'Long-Term',
            shift_start_time: '07:00:00',
            shift_end_time: '15:30:00',
            recall_notice_days: 3,
        };

        render(<CoiVerificationModal booking={mockBooking} />);

        // Assert Day 1 Schedule is shown for ongoing
        expect(screen.getByText('Day 1 Schedule:')).toBeInTheDocument();
        expect(screen.getByText(/07:00 AM – 03:30 PM/)).toBeInTheDocument();

        // Assert Recall Protection IS present for ongoing
        expect(screen.getByText('Recall Protection:')).toBeInTheDocument();
        expect(screen.getByText('3-Business-Day Owner Recall Active')).toBeInTheDocument();
    });
});

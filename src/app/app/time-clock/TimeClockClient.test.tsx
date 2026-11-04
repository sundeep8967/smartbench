import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import TimeClockClient from './TimeClockClient';
import { timeClockAction } from './actions';
import { useToast } from '@/components/ui/use-toast';

// Mock React's useOptimistic to behave synchronously for standard testing
vi.mock('react', async () => {
    const actual = await vi.importActual('react') as any;
    return {
        ...actual,
        useOptimistic: (initialState: any, updateFn: any) => {
            const [state, setState] = actual.useState(initialState);
            const dispatch = (action: any) => {
                const newState = updateFn(state, action);
                setState(newState);
            };
            return [state, dispatch];
        },
    };
});

vi.mock('./actions', () => ({
    timeClockAction: vi.fn(),
    editTimeEntryFieldAction: vi.fn(),
    submitManualTimesheetForBookingAction: vi.fn(),
}));

vi.mock('@/components/ui/use-toast', () => ({
    useToast: vi.fn(),
}));

vi.mock('@/lib/offline-sync', () => ({
    getPendingActions: vi.fn().mockResolvedValue([]),
    addPendingAction: vi.fn().mockResolvedValue('action-id'),
    removePendingAction: vi.fn().mockResolvedValue(undefined),
    isOnline: vi.fn().mockReturnValue(true),
}));

// Minimal mock booking for tests
const mockBooking = {
    id: 'booking-1',
    start_date: new Date().toISOString().split('T')[0],
    lender_company_name: 'Acme Corp',
    project: { id: 'proj-1', name: 'Downtown Highrise', address: '123 Main St' },
    access_window: null, // no enforced time window in tests
};

const mockActiveShift = {
    id: 'shift-1',
    clock_in: new Date().toISOString(),
    clock_out: null,
    break_start: null,
    break_end: null,
    total_break_minutes: 0,
    status: 'Active',
    project: { name: 'Downtown Highrise' },
    travel_start: null,
    travel_duration_minutes: 0,
};

describe('TimeClockClient', () => {
    const mockToast = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        (useToast as any).mockReturnValue({ toast: mockToast });
    });

    it('should render No Scheduled Shifts state when no booking (State A)', () => {
        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={null}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );
        expect(screen.getByText('No Scheduled Shifts')).toBeInTheDocument();
        expect(screen.getByText('The Time Clock will appear prior to a scheduled shift.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /message thread/i })).not.toBeInTheDocument();
    });

    it('should NOT render Message Thread button in header when in State A (no booking)', () => {
        // Create mock portal element
        const portalDiv = document.createElement('div');
        portalDiv.id = 'header-actions-portal';
        document.body.appendChild(portalDiv);

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={null}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        expect(screen.queryByRole('button', { name: /message thread/i })).not.toBeInTheDocument();
        document.body.removeChild(portalDiv);
    });

    it('should render Message Thread button in header when booking exists (not State A)', () => {
        const portalDiv = document.createElement('div');
        portalDiv.id = 'header-actions-portal';
        document.body.appendChild(portalDiv);

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        expect(screen.getByRole('button', { name: /message thread/i })).toBeInTheDocument();
        document.body.removeChild(portalDiv);
    });

    it('should NOT show Timesheet in State B when shift is > 1 hour away', () => {
        // Mock shift starting 3 hours from current time
        const now = new Date();
        const futureStart = new Date(now.getTime() + 3 * 60 * 60 * 1000);
        const futureEnd = new Date(now.getTime() + 11 * 60 * 60 * 1000);
        const openDate = new Date(futureStart.getTime() - 60 * 60 * 1000); // 2 hours in the future
        const closeDate = new Date(futureEnd.getTime() + 4 * 60 * 60 * 1000);

        const bookingStateB = {
            ...mockBooking,
            shift_start_time: `${String(futureStart.getHours()).padStart(2, '0')}:${String(futureStart.getMinutes()).padStart(2, '0')}`,
            shift_end_time: `${String(futureEnd.getHours()).padStart(2, '0')}:${String(futureEnd.getMinutes()).padStart(2, '0')}`,
            access_window: {
                open: openDate.toISOString(),
                close: closeDate.toISOString()
            }
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={bookingStateB}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        // Timesheet panel should NOT be visible
        expect(screen.queryByText(/today's timesheet/i)).not.toBeInTheDocument();
        // Clock-in button should be disabled
        expect(screen.getByRole('button', { name: /take photo & clock in/i })).toBeDisabled();
        expect(screen.getByText(/the time clock will unlock 1 hour prior/i)).toBeInTheDocument();
    });

    it('should render Ready to Start when booking exists but not clocked in within 1 hour', () => {
        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );
        expect(screen.getByText('Ready to Start?')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /take photo & clock in/i })).not.toBeDisabled();
    });

    it('should UNLOCK clock-in when shift starts in 10 minutes (even if access_window has server UTC skew)', () => {
        // Shift starts 10 minutes in future (e.g. 11:00 PM when now is 10:50 PM)
        const now = new Date();
        const tenMinFuture = new Date(now.getTime() + 10 * 60 * 1000);
        const shiftStartStr = `${String(tenMinFuture.getHours()).padStart(2, '0')}:${String(tenMinFuture.getMinutes()).padStart(2, '0')}`;
        // Suppose server sent a skewed UTC ISO string that is in the future
        const skewedServerUtcOpen = new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString();

        const bookingWithinWindow = {
            ...mockBooking,
            shift_start_time: shiftStartStr,
            shift_end_time: '23:59:00',
            access_window: {
                open: skewedServerUtcOpen,
                close: new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString()
            }
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={bookingWithinWindow}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        // Clock-in button should NOT be disabled
        expect(screen.getByRole('button', { name: /take photo & clock in/i })).not.toBeDisabled();
        // Notice banner should NOT be displayed
        expect(screen.queryByText(/the time clock will unlock 1 hour prior/i)).not.toBeInTheDocument();
    });

    it('should UNLOCK clock-in when shift has already started (e.g. 2 minutes past scheduled start)', () => {
        // Shift started 2 minutes ago (e.g. 10:50 PM when now is 10:52 PM)
        const now = new Date();
        const twoMinAgo = new Date(now.getTime() - 2 * 60 * 1000);
        const shiftStartStr = `${String(twoMinAgo.getHours()).padStart(2, '0')}:${String(twoMinAgo.getMinutes()).padStart(2, '0')}`;
        const skewedServerUtcOpen = new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString();

        const bookingStarted = {
            ...mockBooking,
            shift_start_time: shiftStartStr,
            shift_end_time: '23:59:00',
            access_window: {
                open: skewedServerUtcOpen,
                close: new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString()
            }
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={bookingStarted}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        // Clock-in button should be enabled
        expect(screen.getByRole('button', { name: /take photo & clock in/i })).not.toBeDisabled();
        expect(screen.queryByText(/the time clock will unlock 1 hour prior/i)).not.toBeInTheDocument();
    });

    it('should render Active Shift state if initialized with one', () => {
        render(
            <TimeClockClient
                initialActiveShift={mockActiveShift as any}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={null}
                breakPolicy={null}
                scheduledShiftHours={0}
            />
        );
        expect(screen.getByText('Clocked In')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /clock out/i })).toBeInTheDocument();
    });

    it('should show the booking project name when clocked in', () => {
        render(
            <TimeClockClient
                initialActiveShift={mockActiveShift as any}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );
        expect(screen.getAllByText('Downtown Highrise')[0]).toBeInTheDocument();
    });

    it('should render Overtime Request Banner when there is a pending OT request', () => {
        const mockPendingOt = {
            id: 'ot_1',
            booking_id: 'booking-1',
            worker_id: 'worker-1',
            requested_hours: 2,
            overtime_rate: 60,
            worker_payout_amount_cents: 12000,
            status: 'Pending_Worker_Approval',
            shift_date: new Date().toISOString().split('T')[0],
            requester: { full_name: 'John Supervisor' },
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={null}
                breakPolicy={null}
                todayOvertimeRequests={[mockPendingOt as any]}
            />
        );

        expect(screen.getByText('Overtime Request')).toBeInTheDocument();
        expect(screen.getByText(/John Supervisor requested/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /accept overtime/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /decline/i })).toBeInTheDocument();
    });

    it('should show Shift Completed for Today when worker clocked out and no approved overtime', () => {
        const completedShift = {
            id: 'entry-1',
            clock_in: new Date(Date.now() - 9 * 3600000).toISOString(),
            clock_out: new Date().toISOString(),
            status: 'Pending_Verification',
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={completedShift as any}
                breakPolicy={null}
                todayOvertimeRequests={[]}
                totalHoursWorkedToday={8}
                scheduledShiftHours={8}
            />
        );

        expect(screen.getByText(/Shift Completed for Today/i)).toBeInTheDocument();
        expect(screen.getByText(/Clock-in will unlock automatically if additional hours or overtime are authorized/i)).toBeInTheDocument();
    });

    it('should prevent starting another shift after clock out even if shift was less than 8 hours', () => {
        const partialShift = {
            id: 'entry-partial-1',
            clock_in: new Date(Date.now() - 4 * 3600000).toISOString(),
            clock_out: new Date().toISOString(),
            status: 'Pending_Verification',
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={partialShift as any}
                breakPolicy={null}
                todayOvertimeRequests={[]}
                totalHoursWorkedToday={4}
                scheduledShiftHours={8}
            />
        );

        expect(screen.getByText(/Shift Completed for Today/i)).toBeInTheDocument();
        expect(screen.queryByText('Resume Your Shift')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /take photo & clock in/i })).not.toBeInTheDocument();
    });

    it('should enable Overtime Clock In when an overtime request has been approved', () => {
        const completedShift = {
            id: 'entry-1',
            clock_in: new Date(Date.now() - 9 * 3600000).toISOString(),
            clock_out: new Date().toISOString(),
            status: 'Pending_Verification',
        };

        const approvedOt = {
            id: 'ot_approved_1',
            booking_id: 'booking-1',
            worker_id: 'worker-1',
            requested_hours: 2,
            status: 'Approved',
            shift_date: new Date().toISOString().split('T')[0],
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={completedShift as any}
                breakPolicy={null}
                todayOvertimeRequests={[approvedOt as any]}
                totalHoursWorkedToday={8}
                scheduledShiftHours={8}
            />
        );

        expect(screen.getByText(/Overtime Shift Authorized/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /take photo & clock in \(overtime\)/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /take photo & clock in \(overtime\)/i })).not.toBeDisabled();
    });

    it('should show hours worked and populated timesheet with Pending Verification for completed shift', () => {
        const completedShift = {
            id: 'entry-early-1',
            clock_in: new Date(Date.now() - 3600000).toISOString(),
            clock_out: new Date().toISOString(),
            break_start: null,
            break_end: null,
            total_break_minutes: 0,
            status: 'Pending_Verification',
            notes: null,
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[completedShift as any]}
                activeBooking={mockBooking}
                todayTimeEntry={completedShift as any}
                breakPolicy={null}
                todayOvertimeRequests={[]}
                totalHoursWorkedToday={1}
                scheduledShiftHours={4}
            />
        );

        expect(screen.getByText(/Shift Completed for Today \(1\.0h worked\)/i)).toBeInTheDocument();
        // Today's timesheet should show "Pending Review", NOT "Not Started"
        expect(screen.queryByText(/Not Started/i)).not.toBeInTheDocument();
        expect(screen.getByText(/Pending Review/i)).toBeInTheDocument();
    });

    it('should floor/ceil short shifts (>0 ms) to at least 0.1h rather than 0.0h', () => {
        const shortShift = {
            id: 'entry-short-1',
            clock_in: new Date(Date.now() - 45000).toISOString(), // 45 seconds ago
            clock_out: new Date().toISOString(),
            break_start: null,
            break_end: null,
            total_break_minutes: 0,
            status: 'Pending_Verification',
            notes: null,
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[shortShift as any]}
                activeBooking={mockBooking}
                todayTimeEntry={shortShift as any}
                breakPolicy={null}
                todayOvertimeRequests={[]}
                totalHoursWorkedToday={0}
                scheduledShiftHours={4}
            />
        );

        expect(screen.getByText(/Shift Completed for Today \(0\.1h worked\)/i)).toBeInTheDocument();
        expect(screen.queryByText(/Not Started/i)).not.toBeInTheDocument();
        expect(screen.getByText(/Pending Review/i)).toBeInTheDocument();
    });

    it('should LOCK clock-in and show expired shift notice when scheduled shift has ended', () => {
        // Shift scheduled for earlier today: e.g. ended 2 hours ago
        const now = new Date();
        const pastStart = new Date(now.getTime() - 4 * 60 * 60 * 1000);
        const pastEnd = new Date(now.getTime() - 2 * 60 * 60 * 1000);
        const pad = (n: number) => String(n).padStart(2, '0');

        const expiredBooking = {
            ...mockBooking,
            shift_start_time: `${pad(pastStart.getHours())}:${pad(pastStart.getMinutes())}:00`,
            shift_end_time: `${pad(pastEnd.getHours())}:${pad(pastEnd.getMinutes())}:00`,
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={expiredBooking}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        // Clock-in button should be disabled
        const clockInBtn = screen.getByRole('button', { name: /take photo & clock in/i });
        expect(clockInBtn).toBeDisabled();

        // Expired notice should be visible
        expect(screen.getByText(/Shift Ended at/i)).toBeInTheDocument();
        expect(screen.getByText(/This shift has ended. Clock-in is closed for unstarted past shifts/i)).toBeInTheDocument();

        // Report As Sick button should NOT be shown for an already ended shift
        expect(screen.queryByRole('button', { name: /report as sick/i })).not.toBeInTheDocument();
    });

    it('should open Report Absence dialog when Report As Sick button is clicked', () => {
        // Shift active today, not expired
        const now = new Date();
        const start = new Date(now.getTime() - 30 * 60 * 1000);
        const end = new Date(now.getTime() + 4 * 60 * 60 * 1000);
        const pad = (n: number) => String(n).padStart(2, '0');

        const activeTodayBooking = {
            ...mockBooking,
            shift_start_time: `${pad(start.getHours())}:${pad(start.getMinutes())}:00`,
            shift_end_time: `${pad(end.getHours())}:${pad(end.getMinutes())}:00`,
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={activeTodayBooking}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        const sickBtn = screen.getByRole('button', { name: /report as sick/i });
        expect(sickBtn).toBeInTheDocument();
        fireEvent.click(sickBtn);

        // The modal dialog should open
        expect(screen.getByText(/Report Absence \/ Illness/i)).toBeInTheDocument();
        expect(screen.getByText(/Reporting sick logs your absence for today's shift/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Confirm & Report Sick/i })).toBeInTheDocument();
    });
});
